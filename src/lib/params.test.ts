import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { materiaux, modeBriquesEnum, standingEnum, typeStructureEnum, typeToitureEnum } from "@/db/schema";
import { calculerCout, type ChoixConstruction, type EstimationCout } from "./cost-engine";
import { CHOIX_DEFAUT } from "./format";
import { chargerCatalogues, compterPrixADemander, mettreAJourPrixMateriau } from "./params";
import type { Metre } from "./plan-vectoriel/metre";

const metre: Metre = {
  surfaceMursM2: 300, surfaceSolsM2: 130, surfaceConstruiteM2: 145, surfaceToitureM2: 145, surfaceDallageM2: 145,
  longueurFondationsM: 118, portesInterieures: 8, portesExterieures: 2, surfaceVitreeM2: 14,
};

/** Les prix viennent de la base : une ligne absente compterait un matériau à zéro. */
describe("prix enregistrés", () => {
  it("chaque choix du formulaire change le devis, et chaque poste a un prix", async () => {
    const catalogues = await chargerCatalogues();
    const devis = (choix: Partial<ChoixConstruction>): EstimationCout => calculerCout({ ...CHOIX_DEFAUT, ...choix }, catalogues, metre);
    const total = (e: EstimationCout) => Math.round(e.totalFcfa);
    const groupes = {
      murs: typeStructureEnum.enumValues.map((v) => devis({ typeStructure: v })),
      toiture: typeToitureEnum.enumValues.map((v) => devis({ typeToiture: v })),
      finitions: standingEnum.enumValues.map((v) => devis({ standing: v })),
      parpaings: modeBriquesEnum.enumValues.map((v) => devis({ modeBriques: v })),
    };
    for (const [nom, estimations] of Object.entries(groupes)) {
      expect(new Set(estimations.map(total)).size, nom).toBe(estimations.length);
      const sansPrix = estimations.flatMap((e) => e.postesMateriaux.filter((l) => l.quantite > 0 && !(l.prixUnitaireFcfa > 0)).map((l) => l.cle));
      expect(sansPrix, nom).toEqual([]);
    }
    const [economique, moyen, haut] = groupes.finitions.map(total);
    expect(economique).toBeLessThan(moyen);
    expect(moyen).toBeLessThan(haut);
  });
});

describe("prix à demander", () => {
  it("quitte la liste une fois confirmé, même sans changer, et jamais à zéro", async () => {
    const [ligne] = await db.insert(materiaux).values({ cle: `essai-${Date.now()}`, libelle: "Essai", prixUnitaireFcfa: "100", unite: "m²", aDemanderA: "Essai" }).returning();
    const confirme = async () => (await db.select().from(materiaux).where(eq(materiaux.id, ligne.id)))[0].confirmeLe !== null;
    try {
      expect(await compterPrixADemander()).toBeGreaterThanOrEqual(1);
      await mettreAJourPrixMateriau(ligne.id, 0);
      expect(await confirme()).toBe(false);
      await mettreAJourPrixMateriau(ligne.id, 100);
      expect(await confirme()).toBe(true);
      await mettreAJourPrixMateriau(ligne.id, 100);
      expect(await confirme()).toBe(true);
    } finally {
      await db.delete(materiaux).where(eq(materiaux.id, ligne.id));
    }
  }, 20_000);
});
