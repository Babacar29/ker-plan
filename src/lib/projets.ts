import { db } from "@/db";
import { formules, projets, users, type Projet, type NouveauProjet } from "@/db/schema";
import { eq, desc, and, count } from "drizzle-orm";
import { obtenirPlanReference } from "./banque-plans";
import { formuleEffective } from "./formules";
import { ajusterNiveaux, appliquerUsages } from "./plan-vectoriel/etages";
import type { UsagesPieces } from "./plan-vectoriel/types-espace";
import { estPlanVectoriel, resumerPlan } from "./plan-vectoriel/metre";
import type { PlanVectoriel } from "./plan-vectoriel/types";

export type CreationProjet = {
  nom: string;
  surfaceTerrainM2: number;
  typeStructure: NouveauProjet["typeStructure"];
  typeToiture: NouveauProjet["typeToiture"];
  standing: NouveauProjet["standing"];
  modeBriques: NouveauProjet["modeBriques"];
  /** Plan du catalogue. Nul seulement pour garder le plan déjà enregistré d'un projet. */
  planReferenceId: number | null;
  /** Niveaux voulus, rez-de-chaussée compris. Nul : ceux du plan. */
  nbNiveaux: number | null;
  /** Usages choisis pour des pièces d'étage. */
  usages?: UsagesPieces;
};

/** Refus à montrer tel quel à l'utilisateur. */
export class ErreurProjet extends Error {}

/** Le projet garde sa propre copie du plan : supprimer un plan du catalogue ne casse rien. */
function copierPlan(plan: PlanVectoriel): PlanVectoriel {
  return { ...plan, niveaux: plan.niveaux.map((n) => ({ ...n, imageFond: undefined })) };
}

/** Champs déduits du plan choisi : la surface à bâtir vient du plan, jamais d'une saisie. */
async function champsDuPlan(input: CreationProjet, planActuel?: unknown) {
  let plan: PlanVectoriel;
  if (input.planReferenceId !== null) {
    const reference = await obtenirPlanReference(input.planReferenceId);
    if (!reference?.planVectoriel || reference.statut !== "valide") {
      throw new ErreurProjet("Ce plan n'est plus disponible dans le catalogue. Choisis-en un autre.");
    }
    plan = copierPlan(reference.planVectoriel);
  } else if (estPlanVectoriel(planActuel)) {
    plan = planActuel;
  } else {
    throw new ErreurProjet("Choisis un plan du catalogue.");
  }

  if (input.nbNiveaux !== null) plan = ajusterNiveaux(plan, input.nbNiveaux);
  plan = appliquerUsages(plan, input.usages);

  const resume = resumerPlan(plan);
  // Cours et patios compris : ils ne sont pas construits, mais ils occupent le terrain.
  const occupeM2 = resume.largeurM * resume.profondeurM;
  if (occupeM2 > input.surfaceTerrainM2) {
    const m = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
    throw new ErreurProjet(
      `Cette maison occupe ${m(resume.largeurM)} × ${m(resume.profondeurM)} m, soit ${Math.ceil(occupeM2)} m² : plus que la surface du terrain.`,
    );
  }
  return {
    nom: input.nom,
    surfaceTerrainM2: String(input.surfaceTerrainM2),
    surfaceBatieM2: String(resume.empriseM2),
    nbNiveaux: resume.nbNiveaux,
    typeStructure: input.typeStructure,
    typeToiture: input.typeToiture,
    standing: input.standing,
    modeBriques: input.modeBriques,
    reponsesQuestionnaire: { nbChambres: resume.nbChambres },
    planReferenceId: input.planReferenceId,
    planGenere: plan,
  };
}

export async function listerProjets(userId: number): Promise<Projet[]> {
  return db
    .select()
    .from(projets)
    .where(eq(projets.userId, userId))
    .orderBy(desc(projets.createdAt));
}

export async function obtenirProjet(id: number, userId: number): Promise<Projet | undefined> {
  const [projet] = await db
    .select()
    .from(projets)
    .where(and(eq(projets.id, id), eq(projets.userId, userId)));
  return projet;
}

/** Formule en cours d'un client et place qu'il lui reste. Un admin n'a pas de limite. */
export async function droitsProjets(userId: number) {
  const [[client], toutes, [utilises]] = await Promise.all([
    db.select({ role: users.role, formuleId: users.formuleId, formuleFinLe: users.formuleFinLe }).from(users).where(eq(users.id, userId)),
    db.select().from(formules),
    db.select({ n: count() }).from(projets).where(eq(projets.userId, userId)),
  ]);
  const formule = client ? formuleEffective(client, toutes) : null;
  const max = client?.role === "admin" ? null : (formule?.maxProjets ?? null);
  return {
    formule,
    finLe: formule && formule.id === client?.formuleId ? client.formuleFinLe : null,
    max,
    utilises: utilises.n,
    peutCreer: max === null || utilises.n < max,
  };
}

async function exigerPlace(userId: number): Promise<void> {
  const d = await droitsProjets(userId);
  if (d.peutCreer) return;
  throw new ErreurProjet(`Ta formule ${d.formule?.nom ?? ""} permet ${d.max} projet${d.max! > 1 ? "s" : ""}, et tu en as ${d.utilises}. Supprime un projet ou change de formule pour en créer un autre.`);
}

/** Crée un projet à partir d'un plan du catalogue. */
export async function creerProjet(input: CreationProjet, userId: number): Promise<Projet> {
  await exigerPlace(userId);
  const [projet] = await db
    .insert(projets)
    .values({ userId, ...(await champsDuPlan(input)) })
    .returning();
  return projet;
}

export async function dupliquerProjet(id: number, userId: number): Promise<Projet | undefined> {
  const original = await obtenirProjet(id, userId);
  if (!original) return undefined;
  await exigerPlace(userId);

  const [copie] = await db
    .insert(projets)
    .values({
      userId,
      nom: `${original.nom} (copie)`,
      surfaceTerrainM2: original.surfaceTerrainM2,
      surfaceBatieM2: original.surfaceBatieM2,
      typeStructure: original.typeStructure,
      nbNiveaux: original.nbNiveaux,
      typeToiture: original.typeToiture,
      standing: original.standing,
      modeBriques: original.modeBriques,
      reponsesQuestionnaire: original.reponsesQuestionnaire,
      planReferenceId: original.planReferenceId,
      planGenere: original.planGenere,
    })
    .returning();

  return copie;
}

export async function supprimerProjet(id: number, userId: number): Promise<void> {
  await db.delete(projets).where(and(eq(projets.id, id), eq(projets.userId, userId)));
}

/** Met à jour un projet, avec un autre plan du catalogue ou en gardant le sien. */
export async function modifierProjet(
  id: number,
  input: CreationProjet,
  userId: number
): Promise<Projet | undefined> {
  const actuel = await obtenirProjet(id, userId);
  if (!actuel) return undefined;

  const [projet] = await db
    .update(projets)
    .set({ ...(await champsDuPlan(input, actuel.planGenere)), updatedAt: new Date() })
    .where(and(eq(projets.id, id), eq(projets.userId, userId)))
    .returning();
  return projet;
}
