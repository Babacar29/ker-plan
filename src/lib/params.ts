import { db } from "@/db";
import { materiaux, mainOeuvre, ratiosConstruction } from "@/db/schema";
import { eq, notInArray } from "drizzle-orm";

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

export async function mettreAJourPrixMateriau(id: number, prixUnitaireFcfa: number) {
  await db.update(materiaux).set({ prixUnitaireFcfa: String(prixUnitaireFcfa) }).where(eq(materiaux.id, id));
}

export async function mettreAJourForfaitMainOeuvre(id: number, forfaitFcfaM2: number) {
  await db.update(mainOeuvre).set({ forfaitFcfaM2: String(forfaitFcfaM2) }).where(eq(mainOeuvre.id, id));
}

export async function mettreAJourRatio(id: number, valeur: number) {
  await db.update(ratiosConstruction).set({ valeur: String(valeur) }).where(eq(ratiosConstruction.id, id));
}
