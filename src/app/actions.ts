"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { modeBriquesEnum, standingEnum, typeStructureEnum, typeToitureEnum, users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { creerProjet, supprimerProjet, modifierProjet, dupliquerProjet, ErreurProjet, type CreationProjet } from "@/lib/projets";
import { mettreAJourPrixMateriau, mettreAJourForfaitMainOeuvre, mettreAJourRatio } from "@/lib/params";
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
  redirect(`/projets/${projet.id}?plein-ecran=1`);
}

export async function dupliquerProjetAction(id: number) {
  const session = await getSession();
  if (!session) redirect("/login");

  const copie = await dupliquerProjet(id, session.user.id);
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
  redirect(`/projets/${id}?plein-ecran=1`);
}

export async function mettreAJourPrixMateriauAction(id: number, prixUnitaireFcfa: number) {
  const session = await getSession();
  if (!session) redirect("/login");

  await mettreAJourPrixMateriau(id, prixUnitaireFcfa);
  revalidatePath("/parametres");
  revalidatePath("/projets", "layout");
}

export async function mettreAJourForfaitMainOeuvreAction(id: number, forfaitFcfaM2: number) {
  const session = await getSession();
  if (!session) redirect("/login");

  await mettreAJourForfaitMainOeuvre(id, forfaitFcfaM2);
  revalidatePath("/parametres");
  revalidatePath("/projets", "layout");
}

export async function mettreAJourRatioAction(id: number, valeur: number) {
  const session = await getSession();
  if (!session) redirect("/login");

  await mettreAJourRatio(id, valeur);
  revalidatePath("/parametres");
  revalidatePath("/projets", "layout");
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

  const { token, expiresAt } = await creerSession(user.id);
  await poserCookieSession(token, expiresAt);

  redirect("/");
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  const token = store.get("session_id")?.value;
  if (token) await supprimerSession(token);
  await effacerCookieSession();
  redirect("/login");
}
