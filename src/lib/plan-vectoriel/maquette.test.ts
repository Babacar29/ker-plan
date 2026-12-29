import { describe, expect, it } from "vitest";
import { ajusterNiveaux } from "./etages";
import { EXEMPLE_VILLA_OPENPLAN3D } from "./exemple-villa";
import { importerOpenPlan3D } from "./import-openplan3d";
import { dessinerMaquette, margeTerrain } from "./maquette";

const { plan } = importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D);

describe("margeTerrain", () => {
  it("donne au terrain la surface annoncée", () => {
    const m = margeTerrain(12, 15, 400);
    expect((12 + 2 * m) * (15 + 2 * m)).toBeCloseTo(400);
  });

  it("reste raisonnable sans surface, sur un terrain trop petit ou immense", () => {
    expect(margeTerrain(12, 15)).toBe(3);
    expect(margeTerrain(12, 15, 100)).toBe(0.4);
    expect(margeTerrain(12, 15, 100_000)).toBe(7);
  });
});

describe("dessinerMaquette", () => {
  const svg = dessinerMaquette(plan)!;

  it("dessine un document complet, sans nombre invalide, toujours le même", () => {
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="\d+" height="\d+" viewBox="[-\d ]+">.*<\/svg>$/);
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    expect(dessinerMaquette(plan)).toBe(svg);
  });

  it("agrandit le terrain, pas la maison", () => {
    const largeur = (s: string) => Number(/width="(\d+)"/.exec(s)![1]);
    expect(largeur(dessinerMaquette(plan, { terrainM2: 900 })!)).toBeGreaterThan(largeur(dessinerMaquette(plan, { terrainM2: 250 })!));
  });

  it("montre chaque étage, et rien pour un étage absent", () => {
    for (const n of plan.niveaux) expect(dessinerMaquette(plan, { indexNiveau: n.index })).toContain("<polygon");
    expect(dessinerMaquette(plan, { indexNiveau: 9 })).toBeNull();
  });

  it("monte avec la maison : les étages agrandissent le dessin en hauteur", () => {
    const hauteur = (nb: number) => Number(/height="(\d+)"/.exec(dessinerMaquette(ajusterNiveaux(plan, nb))!)![1]);
    // Avec un ou deux niveaux, les arbres du fond dépassent encore la maison.
    expect(hauteur(4)).toBeGreaterThan(hauteur(1) + 100);
  });
});
