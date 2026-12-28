import { describe, expect, it } from "vitest";
import { importerOpenPlan3D } from "./import-openplan3d";
import { EXEMPLE_VILLA_OPENPLAN3D } from "./exemple-villa";
import { convertirEscalier } from "./escaliers";
import { calculerMetre, estPlanVectoriel, resumerPlan } from "./metre";

const mur = (id: string, x1: number, y1: number, x2: number, y2: number) => ({
  id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 20, height: 300,
});

/** 10 × 5 m à l'axe, coupé en deux : une chambre de 6 × 5 et un second espace de 4 × 5. */
function maison(nomDroite: string, nbNiveaux = 1) {
  return importerOpenPlan3D({
    name: "Test",
    floors: Array.from({ length: nbNiveaux }, (_, level) => ({
      id: `f${level}`, name: `N${level}`, level,
      walls: [mur("n", 0, 0, 1000, 0), mur("e", 1000, 0, 1000, 500), mur("s", 1000, 500, 0, 500), mur("o", 0, 500, 0, 0), mur("i", 600, 0, 600, 500)],
      doors: [{ id: "p", wallId: "i", position: 0.5, width: 100, height: 200 }],
      windows: [{ id: "w", wallId: "n", position: 0.2, width: 100, height: 100, sillHeight: 100 }],
      textAnnotations: [{ x: 300, y: 250, text: "Chambre" }, { x: 800, y: 250, text: nomDroite }],
    })),
  }).plan;
}

describe("calculerMetre", () => {
  it("mesure les murs, ouvertures déduites", () => {
    // 35 ml de murs × 3 m = 105 m², moins la porte (2 m²) et la fenêtre (1 m²).
    expect(calculerMetre(maison("Salon")).surfaceMursM2).toBeCloseTo(102, 2);
  });

  it("compte planchers, sols et toiture", () => {
    const m = calculerMetre(maison("Salon"));
    expect(m.surfaceConstruiteM2).toBeCloseTo(50, 2);
    expect(m.surfaceToitureM2).toBeCloseTo(50, 2);
    expect(m.surfaceSolsM2).toBeCloseTo(5.8 * 4.8 + 3.8 * 4.8, 2);
  });

  it("exclut un patio des planchers, des sols et de la toiture", () => {
    const m = calculerMetre(maison("Patio"));
    expect(m.surfaceConstruiteM2).toBeCloseTo(30, 2);
    expect(m.surfaceToitureM2).toBeCloseTo(30, 2);
    expect(m.surfaceSolsM2).toBeCloseTo(5.8 * 4.8, 2);
  });

  it("ne couvre pas un balcon, mais compte son plancher", () => {
    const m = calculerMetre(maison("Balcon"));
    expect(m.surfaceConstruiteM2).toBeCloseTo(50, 2);
    expect(m.surfaceToitureM2).toBeCloseTo(30, 2);
  });

  it("distingue portes intérieures et extérieures à l'endroit de la porte", () => {
    expect(calculerMetre(maison("Salon"))).toMatchObject({ portesInterieures: 1, portesExterieures: 0, surfaceVitreeM2: 1 });
    expect(calculerMetre(maison("Patio"))).toMatchObject({ portesInterieures: 0, portesExterieures: 1 });
  });

  it("ne fonde que le niveau le plus bas", () => {
    const m = calculerMetre(maison("Salon", 2));
    expect(m.longueurFondationsM).toBeCloseTo(35, 2);
    expect(m.surfaceDallageM2).toBeCloseTo(50, 2);
  });

  it("ne compte qu'une toiture pour deux niveaux superposés", () => {
    const m = calculerMetre(maison("Salon", 2));
    expect(m.surfaceConstruiteM2).toBeCloseTo(100, 2);
    expect(m.surfaceToitureM2).toBeCloseTo(50, 2);
  });
});

describe("resumerPlan", () => {
  it("déduit chambres, niveaux, emprise et dimensions hors tout", () => {
    expect(resumerPlan(maison("Patio", 2))).toMatchObject({
      nbNiveaux: 2, nbPieces: 2, nbChambres: 2, empriseM2: 30, largeurM: 10.2, profondeurM: 5.2,
    });
  });

  it("lit la villa d'exemple", () => {
    const r = resumerPlan(importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D).plan);
    expect(r.nbNiveaux).toBe(2);
    expect(r.nbChambres).toBe(5);
  });
});

describe("estPlanVectoriel", () => {
  it("distingue le nouveau format de l'ancien", () => {
    expect(estPlanVectoriel(maison("Salon"))).toBe(true);
    expect(estPlanVectoriel({ niveaux: [{ pieces: [] }] })).toBe(false);
    expect(estPlanVectoriel(null)).toBe(false);
  });
});

describe("escalier en U à volées inégales", () => {
  const base = { id: "e", position: { x: 0, y: 0 }, rotation: 0, width: 200, depth: 300, riserCount: 20, direction: "up" as const, stairType: "u-shaped" };

  it("répartit les marches selon la longueur de chaque volée", () => {
    const { escalier } = convertirEscalier({ ...base, secondRunDepth: 200 }, 3);
    expect(escalier.volees.map((v) => [v.longueurM, v.contreMarches])).toEqual([[3, 12], [2, 8]]);
    expect(escalier.volees[1].premiereContreMarche).toBe(12);
    expect(escalier.paliers[0].aContreMarche).toBe(12);
  });

  it("garde deux volées égales sans indication", () => {
    const { escalier } = convertirEscalier(base, 3);
    expect(escalier.volees.map((v) => [v.longueurM, v.contreMarches])).toEqual([[3, 10], [3, 10]]);
  });
});
