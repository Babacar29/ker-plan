import { and, asc, desc, eq, isNotNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { plansReference, plansReferenceFichiers, type PlanReference } from "@/db/schema";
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

/** Refus à montrer tel quel à l'admin. */
export class ErreurPlan extends Error {}

export async function creerPlanReference(donnees: {
  plan: PlanVectoriel;
  avertissements: string[];
  imageUrl?: string | null;
  source?: string;
  /** Fichier importé, gardé tel quel. */
  fichier?: string;
  /** Plan, ou variante, dont celui-ci est une variante. */
  varianteDeId?: number;
}): Promise<PlanReference> {
  const resume = resumerPlan(donnees.plan);
  let varianteDeId: number | null = null;
  if (donnees.varianteDeId !== undefined) {
    const [parent] = await db
      .select({ id: plansReference.id, varianteDeId: plansReference.varianteDeId })
      .from(plansReference)
      .where(eq(plansReference.id, donnees.varianteDeId));
    if (!parent) throw new ErreurPlan("Le plan d'origine n'existe plus. Importe ce fichier depuis le catalogue.");
    varianteDeId = parent.varianteDeId ?? parent.id;
  }
  const insertion = db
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
      varianteDeId,
    })
    .returning();
  if (donnees.fichier === undefined) return (await insertion)[0];
  // Un lot est une seule transaction : le plan et son fichier arrivent ensemble, ou pas du tout.
  const [[ligne]] = await db.batch([
    insertion,
    db.insert(plansReferenceFichiers).values({
      planReferenceId: sql`currval(pg_get_serial_sequence('plans_reference', 'id'))`,
      contenu: donnees.fichier,
    }),
  ]);
  return ligne;
}

/** Fichier .openplan.json importé, ou null si le plan n'en a pas. */
export async function fichierPlanReference(id: number): Promise<string | null> {
  if (!Number.isInteger(id)) return null;
  const [ligne] = await db
    .select({ contenu: plansReferenceFichiers.contenu })
    .from(plansReferenceFichiers)
    .where(eq(plansReferenceFichiers.planReferenceId, id));
  return ligne?.contenu ?? null;
}

export async function aUnFichier(id: number): Promise<boolean> {
  return (await db.$count(plansReferenceFichiers, eq(plansReferenceFichiers.planReferenceId, id))) > 0;
}

/** Les autres plans du même groupe, l'origine d'abord. Un client ne voit que les plans validés. */
export async function listerVariantes(plan: Pick<PlanReference, "id" | "varianteDeId">, admin: boolean) {
  const origineId = plan.varianteDeId ?? plan.id;
  return db
    .select({ id: plansReference.id, nom: plansReference.nom, source: plansReference.source, statut: plansReference.statut })
    .from(plansReference)
    .where(
      and(
        or(eq(plansReference.id, origineId), eq(plansReference.varianteDeId, origineId)),
        ne(plansReference.id, plan.id),
        admin ? undefined : and(eq(plansReference.statut, "valide"), isNotNull(plansReference.planVectoriel)),
      ),
    )
    .orderBy(sql`${plansReference.varianteDeId} is not null`, asc(plansReference.id));
}

/** Regroupe les variantes derrière leur origine. Un groupe prend la place de son plan le plus haut dans la liste. */
export function rangerVariantes<T extends Pick<PlanReference, "id" | "varianteDeId">>(plans: T[]): T[] {
  const groupes = new Map<number, T[]>();
  for (const p of plans) {
    const origineId = p.varianteDeId ?? p.id;
    groupes.set(origineId, [...(groupes.get(origineId) ?? []), p]);
  }
  return [...groupes.values()].flatMap((g) =>
    g.sort((a, b) => Number(a.varianteDeId !== null) - Number(b.varianteDeId !== null) || a.id - b.id),
  );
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

/** Les variantes restent : la plus ancienne devient l'origine des autres. */
export async function supprimerPlanReference(id: number): Promise<void> {
  await db.batch([
    db
      .update(plansReference)
      .set({ varianteDeId: sql`nullif((select min(v.id) from plans_reference v where v.variante_de_id = ${id}), ${plansReference.id})` })
      .where(eq(plansReference.varianteDeId, id)),
    db.delete(plansReference).where(eq(plansReference.id, id)),
  ]);
}

/** Plans proposés à la création d'un projet : validés et vectoriels. */
export async function listerCatalogue(): Promise<PlanCatalogue[]> {
  const lignes = await db
    .select()
    .from(plansReference)
    .where(and(eq(plansReference.statut, "valide"), isNotNull(plansReference.planVectoriel)))
    .orderBy(desc(plansReference.createdAt));
  return rangerVariantes(lignes).flatMap((l) =>
    l.planVectoriel
      ? [{ id: l.id, nom: l.nom ?? l.source ?? `Plan ${l.id}`, imageUrl: l.imageUrl, resume: resumerPlan(l.planVectoriel), plan: l.planVectoriel }]
      : [],
  );
}
