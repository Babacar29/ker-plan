import { afterAll, describe, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { plansReference } from "@/db/schema";
import { importerOpenPlan3D } from "@/lib/plan-vectoriel/import-openplan3d";
import { EXEMPLE_VILLA_OPENPLAN3D } from "@/lib/plan-vectoriel/exemple-villa";
import {
  creerPlanReference,
  fichierPlanReference,
  listerCatalogue,
  listerVariantes,
  nomPlanReference,
  obtenirPlanReference,
  planVisible,
  rangerVariantes,
  renommerPlanReference,
  supprimerPlanReference,
  validerPlanReference,
} from "./banque-plans";

const { plan } = importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D);
const crees: number[] = [];

async function creer(options: { fichier?: string; varianteDeId?: number } = {}) {
  const ligne = await creerPlanReference({ plan, avertissements: ["À vérifier"], source: "test", ...options });
  crees.push(ligne.id);
  return ligne;
}

afterAll(async () => {
  if (crees.length > 0) await db.delete(plansReference).where(inArray(plansReference.id, crees));
});

describe("catalogue de plans", () => {
  it("relit le plan tel qu'importé, avec ses dimensions déduites", async () => {
    const { id } = await creer();
    const relu = await obtenirPlanReference(id);
    expect(relu?.planVectoriel).toEqual(JSON.parse(JSON.stringify(plan)));
    expect(relu?.avertissements).toEqual(["À vérifier"]);
    expect(relu?.nbNiveaux).toBe(2);
    expect(Number(relu?.largeurM)).toBeCloseTo(12.2, 2);
    expect(relu?.statut).toBe("brouillon");
  });

  it("ne propose que les plans validés", async () => {
    const brouillon = await creer();
    const valide = await creer();
    await validerPlanReference(valide.id);
    const catalogue = await listerCatalogue();
    const ids = catalogue.map((p) => p.id);
    expect(ids).toContain(valide.id);
    expect(ids).not.toContain(brouillon.id);
    expect(catalogue.find((p) => p.id === valide.id)?.resume.nbChambres).toBe(5);
  });

  it("refuse de valider un ancien plan sans tracé", async () => {
    const [ancien] = await db.insert(plansReference).values({ imageUrl: "https://example.com/p.png" }).returning();
    crees.push(ancien.id);
    await validerPlanReference(ancien.id);
    expect((await obtenirPlanReference(ancien.id))?.statut).toBe("brouillon");
    expect((await listerCatalogue()).map((p) => p.id)).not.toContain(ancien.id);
  });

  it("renomme un seul plan, dans le catalogue et dans le tracé", async () => {
    const cible = await creer();
    const autre = await creer();
    await renommerPlanReference(cible.id, "Villa d'Awa \"R+1\"");
    const relu = await obtenirPlanReference(cible.id);
    expect(relu?.nom).toBe("Villa d'Awa \"R+1\"");
    expect(relu?.planVectoriel).toEqual({ ...JSON.parse(JSON.stringify(plan)), nom: "Villa d'Awa \"R+1\"" });
    expect(await nomPlanReference(cible.id)).toBe("Villa d'Awa \"R+1\"");
    expect(await nomPlanReference(autre.id)).toBe(plan.nom);
  });

  it("renomme aussi un ancien plan sans tracé", async () => {
    const [ancien] = await db.insert(plansReference).values({ imageUrl: "https://example.com/p.png" }).returning();
    crees.push(ancien.id);
    await renommerPlanReference(ancien.id, "Ancien");
    expect(await obtenirPlanReference(ancien.id)).toMatchObject({ nom: "Ancien", planVectoriel: null });
    expect(await nomPlanReference(999999999)).toBeNull();
  });

  it("retourne null pour un identifiant absent ou invalide", async () => {
    expect(await obtenirPlanReference(999999999)).toBeNull();
    expect(await obtenirPlanReference(Number.NaN)).toBeNull();
  });
});

describe("fichier importé", () => {
  it("rend le fichier au caractère près, chacun à son plan", async () => {
    const texte = '{ "name": "Villa d\'été",\n  "floors": [] }\n';
    const avec = await creer({ fichier: texte });
    const autre = await creer({ fichier: "{}" });
    const sans = await creer();
    expect(await fichierPlanReference(avec.id)).toBe(texte);
    expect(await fichierPlanReference(autre.id)).toBe("{}");
    expect(await fichierPlanReference(sans.id)).toBeNull();
    expect(await fichierPlanReference(Number.NaN)).toBeNull();
  });

  it("part avec son plan", async () => {
    const { id } = await creer({ fichier: "{}" });
    await supprimerPlanReference(id);
    expect(await fichierPlanReference(id)).toBeNull();
  });
});

describe("variantes", () => {
  const ids = async (id: number, admin: boolean) => (await listerVariantes((await obtenirPlanReference(id))!, admin)).map((v) => v.id);

  it("montre tout le groupe à l'admin, et seulement les plans validés au client", async () => {
    const origine = await creer();
    const v1 = await creer({ varianteDeId: origine.id });
    const v2 = await creer({ varianteDeId: v1.id });
    const etranger = await creer();
    await validerPlanReference(v2.id);

    // Une variante de variante se rattache au plan d'origine.
    expect(v2.varianteDeId).toBe(origine.id);
    expect(await ids(origine.id, true)).toEqual([v1.id, v2.id]);
    expect(await ids(v2.id, true)).toEqual([origine.id, v1.id]);
    expect(await ids(origine.id, false)).toEqual([v2.id]);
    expect(await ids(v2.id, false)).toEqual([]);
    expect(await ids(etranger.id, true)).toEqual([]);
  });

  it("refuse une variante d'un plan disparu", async () => {
    await expect(creer({ varianteDeId: 999999999 })).rejects.toThrow("n'existe plus");
  });

  it("garde les variantes quand l'origine est supprimée : la plus ancienne la remplace", async () => {
    const origine = await creer();
    const v1 = await creer({ varianteDeId: origine.id });
    const v2 = await creer({ varianteDeId: origine.id });
    await supprimerPlanReference(origine.id);
    expect((await obtenirPlanReference(v1.id))?.varianteDeId).toBeNull();
    expect((await obtenirPlanReference(v2.id))?.varianteDeId).toBe(v1.id);
    await supprimerPlanReference(v2.id);
    expect((await obtenirPlanReference(v1.id))?.varianteDeId).toBeNull();
  });

  it("range chaque variante après son origine, sans perdre celles dont l'origine est cachée", () => {
    const p = (id: number, varianteDeId: number | null = null) => ({ id, varianteDeId });
    const ranges = rangerVariantes([p(9, 2), p(8), p(7, 1), p(6, 2), p(5, 2), p(2)]);
    expect(ranges.map((l) => l.id)).toEqual([2, 5, 6, 9, 8, 7]);
  });
});

describe("planVisible", () => {
  it("cache au client les brouillons et les anciennes images, pas à l'admin", () => {
    const lignes = [
      { statut: "valide", planVectoriel: plan },
      { statut: "brouillon", planVectoriel: plan },
      { statut: "valide", planVectoriel: null },
    ] as const;
    expect(lignes.map((l) => planVisible(l, false))).toEqual([true, false, false]);
    expect(lignes.map((l) => planVisible(l, true))).toEqual([true, true, true]);
  });
});
