import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/db";
import { plansReference, projets, users } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import { hashMotDePasse } from "./auth";
import { creerPlanReference, supprimerPlanReference, validerPlanReference } from "./banque-plans";
import { importerOpenPlan3D } from "./plan-vectoriel/import-openplan3d";
import { EXEMPLE_VILLA_OPENPLAN3D } from "./plan-vectoriel/exemple-villa";
import { usagesChoisis } from "./plan-vectoriel/etages";
import { estPlanVectoriel } from "./plan-vectoriel/metre";
import { creerProjet, dupliquerProjet, modifierProjet, obtenirProjet, listerProjets, supprimerProjet, type CreationProjet } from "./projets";

const INPUT_BASE: CreationProjet = {
  nom: "Maison test",
  surfaceTerrainM2: 300,
  typeStructure: "parpaing",
  typeToiture: "dalle_beton",
  standing: "moyen",
  modeBriques: "usine",
  planReferenceId: null,
  nbNiveaux: null,
};

const { plan: PLAN } = importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D);
const planIds: number[] = [];

async function planDuCatalogue(valide = true): Promise<number> {
  const { id } = await creerPlanReference({ plan: PLAN, avertissements: [] });
  planIds.push(id);
  if (valide) await validerPlanReference(id);
  return id;
}

let testUserId: number;
const createdProjetIds: number[] = [];

beforeAll(async () => {
  const hash = await hashMotDePasse("test-projets-pwd");
  const [user] = await db
    .insert(users)
    .values({ email: `projets-test-${Date.now()}@kerplan.test`, passwordHash: hash })
    .returning();
  testUserId = user.id;
  INPUT_BASE.planReferenceId = await planDuCatalogue();
});

afterAll(async () => {
  if (createdProjetIds.length > 0) {
    await db.delete(projets).where(inArray(projets.id, createdProjetIds));
  }
  if (planIds.length > 0) await db.delete(plansReference).where(inArray(plansReference.id, planIds));
  await db.delete(users).where(eq(users.id, testUserId));
});

describe("creerProjet", () => {
  it("copie le plan choisi et en déduit surface et niveaux", async () => {
    const projet = await creerProjet(INPUT_BASE, testUserId);
    createdProjetIds.push(projet.id);

    expect(projet.nom).toBe("Maison test");
    expect(projet.userId).toBe(testUserId);
    expect(estPlanVectoriel(projet.planGenere)).toBe(true);
    expect(projet.nbNiveaux).toBe(2);
    expect(Number(projet.surfaceBatieM2)).toBeCloseTo(120, 0);
    // L'image d'origine sert au contrôle du tracé, pas au projet.
    expect(JSON.stringify(projet.planGenere)).not.toContain("imageFond");
  });

  it("ajoute et retire des étages, puis revient au plan du catalogue", async () => {
    const projet = await creerProjet({ ...INPUT_BASE, nbNiveaux: 3 }, testUserId);
    createdProjetIds.push(projet.id);
    const niveaux = async () => {
      const p = (await obtenirProjet(projet.id, testUserId))!;
      return [p.nbNiveaux, estPlanVectoriel(p.planGenere) && p.planGenere.niveaux.length];
    };
    expect(await niveaux()).toEqual([3, 3]);
    await modifierProjet(projet.id, { ...INPUT_BASE, nbNiveaux: 1 }, testUserId);
    expect(await niveaux()).toEqual([1, 1]);
    await modifierProjet(projet.id, { ...INPUT_BASE, nbNiveaux: 2 }, testUserId);
    expect(await niveaux()).toEqual([2, 2]);
    expect((await obtenirProjet(projet.id, testUserId))!.planGenere).toMatchObject({ niveaux: [{}, { nom: PLAN.niveaux[1].nom }] });
  }, 20_000);

  it("garde l'usage choisi pour une pièce d'étage", async () => {
    const piece = PLAN.niveaux[1].pieces.find((p) => !p.exterieure && p.type !== "bureau")!;
    const projet = await creerProjet({ ...INPUT_BASE, usages: { [piece.id]: "bureau" } }, testUserId);
    createdProjetIds.push(projet.id);
    const relu = (await obtenirProjet(projet.id, testUserId))!.planGenere;
    expect(estPlanVectoriel(relu) && usagesChoisis(relu)).toEqual({ [piece.id]: "bureau" });
  }, 20_000);

  it("refuse un projet sans plan, avec un brouillon ou sur un terrain trop petit", async () => {
    await expect(creerProjet({ ...INPUT_BASE, planReferenceId: null }, testUserId)).rejects.toThrow("Choisis un plan");
    const brouillon = await planDuCatalogue(false);
    await expect(creerProjet({ ...INPUT_BASE, planReferenceId: brouillon }, testUserId)).rejects.toThrow("plus disponible");
    await expect(creerProjet({ ...INPUT_BASE, surfaceTerrainM2: 50 }, testUserId)).rejects.toThrow("terrain");
    // 120 m² de plancher, mais 12,2 × 10,2 m hors tout.
    await expect(creerProjet({ ...INPUT_BASE, surfaceTerrainM2: 122 }, testUserId)).rejects.toThrow("terrain");
  });
});

describe("obtenirProjet", () => {
  it("retourne le projet par id et userId", async () => {
    const projet = await creerProjet(INPUT_BASE, testUserId);
    createdProjetIds.push(projet.id);

    const found = await obtenirProjet(projet.id, testUserId);
    expect(found?.id).toBe(projet.id);
  });

  it("retourne undefined pour un userId différent", async () => {
    const projet = await creerProjet(INPUT_BASE, testUserId);
    createdProjetIds.push(projet.id);

    const found = await obtenirProjet(projet.id, testUserId + 99999);
    expect(found).toBeUndefined();
  });
});

describe("listerProjets", () => {
  it("retourne les projets du user triés par date décroissante", async () => {
    const p1 = await creerProjet({ ...INPUT_BASE, nom: "Premier" }, testUserId);
    createdProjetIds.push(p1.id);
    const p2 = await creerProjet({ ...INPUT_BASE, nom: "Deuxième" }, testUserId);
    createdProjetIds.push(p2.id);

    const liste = await listerProjets(testUserId);
    const ids = liste.map((p) => p.id);
    expect(ids.indexOf(p2.id)).toBeLessThan(ids.indexOf(p1.id));
  });
});

describe("dupliquerProjet", () => {
  it("crée une copie avec ' (copie)' dans le nom", async () => {
    const original = await creerProjet(INPUT_BASE, testUserId);
    createdProjetIds.push(original.id);

    const copie = await dupliquerProjet(original.id, testUserId);
    expect(copie).toBeDefined();
    createdProjetIds.push(copie!.id);

    expect(copie!.nom).toBe("Maison test (copie)");
    expect(copie!.id).not.toBe(original.id);
  });

  it("copie tous les champs de construction", async () => {
    const original = await creerProjet(INPUT_BASE, testUserId);
    createdProjetIds.push(original.id);

    const copie = await dupliquerProjet(original.id, testUserId);
    createdProjetIds.push(copie!.id);

    expect(copie!.surfaceTerrainM2).toBe(original.surfaceTerrainM2);
    expect(copie!.surfaceBatieM2).toBe(original.surfaceBatieM2);
    expect(copie!.typeStructure).toBe(original.typeStructure);
    expect(copie!.nbNiveaux).toBe(original.nbNiveaux);
    expect(copie!.typeToiture).toBe(original.typeToiture);
    expect(copie!.standing).toBe(original.standing);
    expect(copie!.modeBriques).toBe(original.modeBriques);
    expect(copie!.planGenere).toEqual(original.planGenere);
  });

  it("retourne undefined si le projet n'existe pas", async () => {
    const copie = await dupliquerProjet(999999, testUserId);
    expect(copie).toBeUndefined();
  });

  it("retourne undefined si le userId ne correspond pas", async () => {
    const original = await creerProjet(INPUT_BASE, testUserId);
    createdProjetIds.push(original.id);

    const copie = await dupliquerProjet(original.id, testUserId + 99999);
    expect(copie).toBeUndefined();
  });
});

describe("supprimerProjet", () => {
  it("supprime le projet", async () => {
    const projet = await creerProjet(INPUT_BASE, testUserId);
    createdProjetIds.push(projet.id);

    await supprimerProjet(projet.id, testUserId);
    const found = await obtenirProjet(projet.id, testUserId);
    expect(found).toBeUndefined();
  });
});

describe("modifierProjet", () => {
  it("garde le plan du projet quand il a été retiré du catalogue", async () => {
    const planId = await planDuCatalogue();
    const projet = await creerProjet({ ...INPUT_BASE, planReferenceId: planId }, testUserId);
    createdProjetIds.push(projet.id);
    await supprimerPlanReference(planId);

    const relu = await obtenirProjet(projet.id, testUserId);
    expect(relu?.planReferenceId).toBeNull();
    const modifie = await modifierProjet(projet.id, { ...INPUT_BASE, nom: "Renommé", planReferenceId: null }, testUserId);
    expect(modifie?.nom).toBe("Renommé");
    expect(modifie?.planGenere).toEqual(projet.planGenere);
  });

  it("ne touche pas au projet d'un autre utilisateur", async () => {
    const projet = await creerProjet(INPUT_BASE, testUserId);
    createdProjetIds.push(projet.id);
    expect(await modifierProjet(projet.id, { ...INPUT_BASE, nom: "Volé" }, testUserId + 99999)).toBeUndefined();
    expect((await obtenirProjet(projet.id, testUserId))?.nom).toBe("Maison test");
  });
});
