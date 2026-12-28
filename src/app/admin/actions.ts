"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { moyenPaiementEnum } from "@/db/schema";
import { exigerAdmin } from "@/lib/acces";
import {
  annulerPaiement,
  attribuerFormule,
  changerRole,
  choisirFormuleParDefaut,
  enregistrerFormule,
  enregistrerPaiement,
  ErreurAdmin,
  journaliser,
  reinitialiserMotDePasse,
  supprimerCompte,
  suspendreCompte,
  type Admin,
} from "@/lib/admin";
import { nombre } from "@/lib/format";
import { mettreAJourForfaitMainOeuvre, mettreAJourPrixMateriau, mettreAJourRatio, type Changement } from "@/lib/params";

/** `secret` ne s'affiche qu'une fois : un mot de passe provisoire. */
export type Resultat = { erreur?: string; secret?: string };

/** Vérifie le rôle, exécute, et rend un refus métier sous forme de message. Le reste remonte. */
async function agir(faire: (admin: Admin) => Promise<string | void>): Promise<Resultat> {
  const admin = await exigerAdmin();
  try {
    const secret = await faire(admin);
    revalidatePath("/admin", "layout");
    return secret ? { secret } : {};
  } catch (e) {
    if (e instanceof ErreurAdmin) return { erreur: e.message };
    if (e instanceof z.ZodError) return { erreur: e.issues[0]?.message ?? "Formulaire invalide." };
    throw e;
  }
}

const Id = z.number().int().positive();
const Montant = (message: string) => z.coerce.number({ message }).int(message).min(0, message).max(1_000_000_000, message);
const IdChoisi = z.coerce.number({ message: "Choisis une formule." }).int().positive("Choisis une formule.");
const champs = (f: FormData) => Object.fromEntries(f);

// Comptes

export async function suspendreCompteAction(id: number, suspendre: boolean): Promise<Resultat> {
  return agir((admin) => suspendreCompte(admin, Id.parse(id), z.boolean().parse(suspendre)));
}

export async function changerRoleAction(id: number, role: "client" | "admin"): Promise<Resultat> {
  return agir((admin) => changerRole(admin, Id.parse(id), z.enum(["client", "admin"]).parse(role)));
}

export async function reinitialiserMotDePasseAction(id: number): Promise<Resultat> {
  return agir((admin) => reinitialiserMotDePasse(admin, Id.parse(id)));
}

export async function supprimerCompteAction(id: number, donnees: FormData): Promise<Resultat> {
  const r = await agir((admin) => supprimerCompte(admin, Id.parse(id), String(donnees.get("confirmation") ?? "")));
  if (r.erreur) return r;
  redirect("/admin/clients");
}

// Formules et paiements

const SchemaAttribution = z.object({
  formuleId: z.union([z.literal("").transform(() => null), IdChoisi]),
  finLe: z.union([z.literal("").transform(() => null), z.iso.date("Date invalide.").transform((d) => new Date(`${d}T23:59:59Z`))]),
});

export async function attribuerFormuleAction(id: number, donnees: FormData): Promise<Resultat> {
  return agir(async (admin) => {
    const d = SchemaAttribution.parse(champs(donnees));
    await attribuerFormule(admin, Id.parse(id), d.formuleId, d.finLe);
  });
}

const SchemaPaiement = z.object({
  formuleId: IdChoisi,
  montantFcfa: Montant("Montant invalide.").min(1, "Montant invalide."),
  moyen: z.enum(moyenPaiementEnum.enumValues, "Choisis un moyen de paiement."),
  mois: z.coerce.number().int().min(1, "Entre 1 et 36 mois.").max(36, "Entre 1 et 36 mois."),
  reference: z.string().trim().max(100, "Référence trop longue.").transform((r) => r || null),
});

export async function enregistrerPaiementAction(id: number, donnees: FormData): Promise<Resultat> {
  return agir((admin) => enregistrerPaiement(admin, Id.parse(id), SchemaPaiement.parse(champs(donnees))));
}

export async function annulerPaiementAction(id: number): Promise<Resultat> {
  return agir(async (admin) => {
    await annulerPaiement(admin, Id.parse(id));
  });
}

const SchemaFormule = z.object({
  nom: z.string().trim().min(1, "Donne un nom à la formule.").max(40, "Nom trop long : 40 caractères au maximum."),
  prixMensuelFcfa: Montant("Prix invalide."),
  maxProjets: z.union([z.literal("").transform(() => null), z.coerce.number({ message: "Nombre de projets invalide." }).int().min(1, "Au moins 1 projet, ou laisse vide pour illimité.")]),
  active: z.literal("on").optional().transform(Boolean),
});

export async function enregistrerFormuleAction(id: number | null, donnees: FormData): Promise<Resultat> {
  return agir((admin) => enregistrerFormule(admin, id === null ? null : Id.parse(id), SchemaFormule.parse(champs(donnees))));
}

export async function choisirFormuleParDefautAction(id: number): Promise<Resultat> {
  return agir((admin) => choisirFormuleParDefaut(admin, Id.parse(id)));
}

// Prix : partagés par tous les devis

async function regler(id: number, valeur: number, mettreAJour: (id: number, valeur: number) => Promise<Changement>): Promise<void> {
  const admin = await exigerAdmin();
  const change = await mettreAJour(Id.parse(id), z.number().min(0).max(1_000_000_000).parse(valeur));
  if (!change) throw new Error("Réglage introuvable");
  if (change.avant !== change.apres) await journaliser(admin, "Prix ou réglage changé", `${change.libelle} : ${nombre(change.avant, 4)} devient ${nombre(change.apres, 4)}`);
  revalidatePath("/admin", "layout");
  revalidatePath("/projets", "layout");
  revalidatePath("/");
}

export async function mettreAJourPrixMateriauAction(id: number, prixUnitaireFcfa: number): Promise<void> {
  await regler(id, prixUnitaireFcfa, mettreAJourPrixMateriau);
}

export async function mettreAJourForfaitMainOeuvreAction(id: number, forfaitFcfaM2: number): Promise<void> {
  await regler(id, forfaitFcfaM2, mettreAJourForfaitMainOeuvre);
}

export async function mettreAJourRatioAction(id: number, valeur: number): Promise<void> {
  await regler(id, valeur, mettreAJourRatio);
}
