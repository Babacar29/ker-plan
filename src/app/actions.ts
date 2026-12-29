"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { modeBriquesEnum, sessions, standingEnum, typeStructureEnum, typeToitureEnum, users } from "@/db/schema";
import { and, eq, ne } from "drizzle-orm";
import { NIVEAUX_MAX } from "@/lib/plan-vectoriel/etages";
import { USAGES } from "@/lib/plan-vectoriel/types-espace";
import { exigerSession } from "@/lib/acces";
import { cookies } from "next/headers";
import { creerProjet, supprimerProjet, modifierProjet, dupliquerProjet, ErreurProjet, type CreationProjet } from "@/lib/projets";
import {
  hashMotDePasse,
  verifierMotDePasse,
  creerSession,
  poserCookieSession,
  supprimerSession,
  effacerCookieSession,
  getSession,
} from "@/lib/auth";

const SchemaProjet = z.object({
  nom: z.string().trim().min(1, "Donne un nom à ton projet."),
  surfaceTerrainM2: z.number().positive("Surface du terrain invalide."),
  typeStructure: z.enum(typeStructureEnum.enumValues),
  typeToiture: z.enum(typeToitureEnum.enumValues),
  standing: z.enum(standingEnum.enumValues),
  modeBriques: z.enum(modeBriquesEnum.enumValues),
  planReferenceId: z.number().int().nullable(),
  nbNiveaux: z.number().int().min(1).max(NIVEAUX_MAX).nullable(),
  usages: z.record(z.string().max(200), z.enum(USAGES)).refine((u) => Object.keys(u).length <= 500).optional(),
});

/** Exécute une écriture de projet ; un refus métier devient un message, le reste remonte. */
async function ecrireProjet<T>(
  input: CreationProjet,
  ecrire: (valide: CreationProjet) => Promise<T>
): Promise<{ resultat: T } | { erreur: string }> {
  const parsed = SchemaProjet.safeParse(input);
  if (!parsed.success) return { erreur: parsed.error.issues[0]?.message ?? "Formulaire invalide" };
  try {
    return { resultat: await ecrire(parsed.data) };
  } catch (e) {
    if (e instanceof ErreurProjet) return { erreur: e.message };
    throw e;
  }
}

export async function creerProjetAction(input: CreationProjet): Promise<{ erreur: string }> {
  const session = await getSession();
  if (!session) redirect("/login");

  const r = await ecrireProjet(input, (valide) => creerProjet(valide, session.user.id));
  if ("erreur" in r) return r;
  const projet = r.resultat;
  revalidatePath("/");
  redirect(`/projets/${projet.id}`);
}

export async function dupliquerProjetAction(id: number) {
  const session = await getSession();
  if (!session) redirect("/login");

  let copie;
  try {
    copie = await dupliquerProjet(id, session.user.id);
  } catch (e) {
    if (e instanceof ErreurProjet) return { erreur: e.message };
    throw e;
  }
  if (!copie) redirect("/");

  revalidatePath("/");
  redirect(`/projets/${copie.id}`);
}

export async function supprimerProjetAction(id: number) {
  const session = await getSession();
  if (!session) redirect("/login");

  await supprimerProjet(id, session.user.id);
  revalidatePath("/");
  redirect("/");
}

export async function modifierProjetAction(id: number, input: CreationProjet): Promise<{ erreur: string }> {
  const session = await getSession();
  if (!session) redirect("/login");

  const r = await ecrireProjet(input, (valide) => modifierProjet(id, valide, session.user.id));
  if ("erreur" in r) return r;
  revalidatePath("/");
  revalidatePath(`/projets/${id}`);
  redirect(`/projets/${id}`);
}

const SchemaSignup = z
  .object({
    email: z.string().email("Email invalide"),
    motDePasse: z.string().min(8, "Mot de passe : 8 caractères minimum"),
    confirmationMotDePasse: z.string(),
  })
  .refine((data) => data.motDePasse === data.confirmationMotDePasse, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmationMotDePasse"],
  });

export async function signupAction(
  _prevState: { erreur?: string } | undefined,
  formData: FormData
): Promise<{ erreur?: string }> {
  const parsed = SchemaSignup.safeParse({
    email: formData.get("email"),
    motDePasse: formData.get("motDePasse"),
    confirmationMotDePasse: formData.get("confirmationMotDePasse"),
  });
  if (!parsed.success) {
    return { erreur: parsed.error.issues[0]?.message ?? "Formulaire invalide" };
  }

  const [existant] = await db.select().from(users).where(eq(users.email, parsed.data.email));
  if (existant) {
    return { erreur: "Cet email est déjà utilisé" };
  }

  const passwordHash = await hashMotDePasse(parsed.data.motDePasse);
  const [user] = await db.insert(users).values({ email: parsed.data.email, passwordHash }).returning();

  const { token, expiresAt } = await creerSession(user.id);
  await poserCookieSession(token, expiresAt);

  redirect("/");
}

const SchemaLogin = z.object({
  email: z.string().email("Email invalide"),
  motDePasse: z.string().min(1, "Mot de passe requis"),
});

export async function loginAction(
  _prevState: { erreur?: string } | undefined,
  formData: FormData
): Promise<{ erreur?: string }> {
  const parsed = SchemaLogin.safeParse({
    email: formData.get("email"),
    motDePasse: formData.get("motDePasse"),
  });
  if (!parsed.success) {
    return { erreur: "Email ou mot de passe incorrect" };
  }

  const [user] = await db.select().from(users).where(eq(users.email, parsed.data.email));
  if (!user || !(await verifierMotDePasse(parsed.data.motDePasse, user.passwordHash))) {
    return { erreur: "Email ou mot de passe incorrect" };
  }

  // Dit seulement à qui connaît le mot de passe : un inconnu n'apprend rien sur ce compte.
  if (user.suspenduLe) return { erreur: "Ce compte est suspendu. Contacte-nous pour le réactiver." };

  const { token, expiresAt } = await creerSession(user.id);
  await poserCookieSession(token, expiresAt);

  redirect("/");
}

const SchemaMotDePasse = z
  .object({
    actuel: z.string().min(1, "Indique ton mot de passe actuel."),
    nouveau: z.string().min(8, "Nouveau mot de passe : 8 caractères minimum."),
    confirmation: z.string(),
  })
  .refine((d) => d.nouveau === d.confirmation, { message: "Les deux nouveaux mots de passe ne correspondent pas." });

export async function changerMotDePasseAction(
  _precedent: { erreur?: string; ok?: boolean } | undefined,
  formData: FormData
): Promise<{ erreur?: string; ok?: boolean }> {
  const { id } = await exigerSession();
  const parsed = SchemaMotDePasse.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { erreur: parsed.error.issues[0]?.message ?? "Formulaire invalide" };

  const [user] = await db.select().from(users).where(eq(users.id, id));
  if (!user || !(await verifierMotDePasse(parsed.data.actuel, user.passwordHash))) return { erreur: "Mot de passe actuel incorrect." };

  const passwordHash = await hashMotDePasse(parsed.data.nouveau);
  const token = (await cookies()).get("session_id")?.value ?? "";
  // Les autres appareils devront se reconnecter.
  await db.batch([
    db.update(users).set({ passwordHash }).where(eq(users.id, id)),
    db.delete(sessions).where(and(eq(sessions.userId, id), ne(sessions.id, token))),
  ]);
  return { ok: true };
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  const token = store.get("session_id")?.value;
  if (token) await supprimerSession(token);
  await effacerCookieSession();
  redirect("/login");
}
