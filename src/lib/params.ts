import { db } from "@/db";
import { materiaux, mainOeuvre, ratiosConstruction } from "@/db/schema";
import { and, count, eq, isNotNull, isNull, notInArray } from "drizzle-orm";
import { libelleCorpsMetier } from "./cost-engine";

/** Réglages de l'ancien devis par ratios : ces surfaces sont désormais mesurées sur le plan. */
const RATIOS_SANS_EFFET = ["hauteur_mur_standard_m", "ratio_mur_perimetre_par_m2_batie", "ratio_circulation_par_m2_batie"];

/** Point d'accès unique aux catalogues de paramètres — masque Drizzle aux appelants. */
export async function chargerCatalogues() {
  const [listeMateriaux, listeMainOeuvre, listeRatios] = await Promise.all([
    db.select().from(materiaux),
    db.select().from(mainOeuvre),
    db.select().from(ratiosConstruction).where(notInArray(ratiosConstruction.cle, RATIOS_SANS_EFFET)),
  ]);
  return { materiaux: listeMateriaux, mainOeuvre: listeMainOeuvre, ratios: listeRatios };
}

/** Prix encore estimés, ou inconnus, à demander à un artisan ou un commerçant. */
export async function compterPrixADemander(): Promise<number> {
  const [r] = await db.select({ n: count() }).from(materiaux).where(and(isNotNull(materiaux.aDemanderA), isNull(materiaux.confirmeLe)));
  return r.n;
}

/** Chaque réglage renvoie ce qui a changé, pour le journal ; null si la ligne n'existe plus. */
export type Changement = { libelle: string; avant: number; apres: number } | null;

/** Un prix à demander, une fois saisi ou validé tel quel, est tenu pour confirmé. */
export async function mettreAJourPrixMateriau(id: number, prix: number): Promise<Changement> {
  const [avant] = await db.select().from(materiaux).where(eq(materiaux.id, id));
  if (!avant) return null;
  await db.update(materiaux).set({ prixUnitaireFcfa: String(prix), confirmeLe: avant.aDemanderA && prix > 0 ? new Date() : null }).where(eq(materiaux.id, id));
  return { libelle: avant.libelle, avant: Number(avant.prixUnitaireFcfa), apres: prix };
}

export async function mettreAJourForfaitMainOeuvre(id: number, forfait: number): Promise<Changement> {
  const [avant] = await db.select().from(mainOeuvre).where(eq(mainOeuvre.id, id));
  if (!avant) return null;
  await db.update(mainOeuvre).set({ forfaitFcfaM2: String(forfait) }).where(eq(mainOeuvre.id, id));
  return { libelle: `Main d'œuvre, ${libelleCorpsMetier(avant.corpsMetier).toLowerCase()}`, avant: Number(avant.forfaitFcfaM2), apres: forfait };
}

export async function mettreAJourRatio(id: number, valeur: number): Promise<Changement> {
  const [avant] = await db.select().from(ratiosConstruction).where(eq(ratiosConstruction.id, id));
  if (!avant) return null;
  await db.update(ratiosConstruction).set({ valeur: String(valeur) }).where(eq(ratiosConstruction.id, id));
  return { libelle: avant.libelle, avant: Number(avant.valeur), apres: valeur };
}
