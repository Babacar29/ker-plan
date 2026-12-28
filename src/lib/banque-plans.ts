import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { plansReference, type PlanReference } from "@/db/schema";
import { resumerPlan, type ResumePlan } from "@/lib/plan-vectoriel/metre";
import type { PlanVectoriel } from "@/lib/plan-vectoriel/types";

/** Ce que le formulaire de projet montre d'un plan du catalogue. */
export type PlanCatalogue = {
  id: number;
  nom: string;
  imageUrl: string | null;
  resume: ResumePlan;
  plan: PlanVectoriel;
};

export async function creerPlanReference(donnees: {
  plan: PlanVectoriel;
  avertissements: string[];
  imageUrl?: string | null;
  source?: string;
}): Promise<PlanReference> {
  const resume = resumerPlan(donnees.plan);
  const [ligne] = await db
    .insert(plansReference)
    .values({
      nom: donnees.plan.nom,
      source: donnees.source,
      imageUrl: donnees.imageUrl ?? null,
      planVectoriel: donnees.plan,
      avertissements: donnees.avertissements,
      empriseM2: String(resume.empriseM2),
      largeurM: String(resume.largeurM),
      profondeurM: String(resume.profondeurM),
      nbNiveaux: resume.nbNiveaux,
    })
    .returning();
  return ligne;
}

export async function listerPlansReference(): Promise<PlanReference[]> {
  return db.select().from(plansReference).orderBy(desc(plansReference.createdAt));
}

export async function obtenirPlanReference(id: number): Promise<PlanReference | null> {
  if (!Number.isInteger(id)) return null;
  const [plan] = await db.select().from(plansReference).where(eq(plansReference.id, id));
  return plan ?? null;
}

/** Un client ne voit que les plans validés ; un admin voit aussi les brouillons et les anciennes images. */
export function planVisible(ligne: Pick<PlanReference, "statut" | "planVectoriel">, admin: boolean): boolean {
  return admin || (ligne.statut === "valide" && ligne.planVectoriel !== null);
}

/** Un ancien plan, sans plan vectoriel, ne peut pas être validé. */
export async function validerPlanReference(id: number): Promise<void> {
  await db
    .update(plansReference)
    .set({ statut: "valide" })
    .where(and(eq(plansReference.id, id), isNotNull(plansReference.planVectoriel)));
}

/** Change aussi le nom dans le tracé : c'est lui que copient les nouveaux projets. */
export async function renommerPlanReference(id: number, nom: string): Promise<void> {
  await db
    .update(plansReference)
    .set({ nom, planVectoriel: sql`jsonb_set(${plansReference.planVectoriel}, '{nom}', to_jsonb(${nom}::text))` })
    .where(eq(plansReference.id, id));
}

/** Nom actuel d'un plan du catalogue, ou null s'il n'y est plus. */
export async function nomPlanReference(id: number): Promise<string | null> {
  const [ligne] = await db.select({ nom: plansReference.nom }).from(plansReference).where(eq(plansReference.id, id));
  return ligne?.nom ?? null;
}

export async function supprimerPlanReference(id: number): Promise<void> {
  await db.delete(plansReference).where(eq(plansReference.id, id));
}

/** Plans proposés à la création d'un projet : validés et vectoriels. */
export async function listerCatalogue(): Promise<PlanCatalogue[]> {
  const lignes = await db
    .select()
    .from(plansReference)
    .where(and(eq(plansReference.statut, "valide"), isNotNull(plansReference.planVectoriel)))
    .orderBy(desc(plansReference.createdAt));
  return lignes.flatMap((l) =>
    l.planVectoriel
      ? [{ id: l.id, nom: l.nom ?? l.source ?? `Plan ${l.id}`, imageUrl: l.imageUrl, resume: resumerPlan(l.planVectoriel), plan: l.planVectoriel }]
      : [],
  );
}
