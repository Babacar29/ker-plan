import { afterAll, describe, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { plansReference } from "@/db/schema";
import { importerOpenPlan3D } from "@/lib/plan-vectoriel/import-openplan3d";
import { EXEMPLE_VILLA_OPENPLAN3D } from "@/lib/plan-vectoriel/exemple-villa";
import { creerPlanReference, listerCatalogue, nomPlanReference, obtenirPlanReference, planVisible, renommerPlanReference, validerPlanReference } from "./banque-plans";

const { plan } = importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D);
const crees: number[] = [];

async function creer() {
  const ligne = await creerPlanReference({ plan, avertissements: ["À vérifier"], source: "test" });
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
