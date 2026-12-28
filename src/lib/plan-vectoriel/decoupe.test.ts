import { describe, expect, it } from "vitest";
import { prolongements } from "./decoupe";
import type { Mur, Ouverture, Point } from "./types";

describe("raccord des murs", () => {
  const mur = (id: string, a: Point, b: Point): Mur => ({ id, a, b, epaisseurM: 0.2, hauteurM: 2.8, coteGauche: "interieur", coteDroit: "interieur" });
  const long = mur("long", { x: 0, y: 0 }, { x: 4, y: 0 });
  const perpendiculaire = mur("perp", { x: 2, y: 0 }, { x: 2, y: 3 });
  const porte = (centreT: number): Ouverture => ({ id: "p", murId: "long", nature: "porte", variante: "single", centreT, largeurM: 0.9, hauteurM: 2.1, allegeM: 0 });

  it("ferme l'angle, sauf quand le mur tombe dans une porte", () => {
    const murs = [long, perpendiculaire];
    expect(prolongements({ murs, ouvertures: [porte(0.15)] }).get("perp")).toEqual({ a: 0.1, b: 0 });
    expect(prolongements({ murs, ouvertures: [porte(0.5)] }).get("perp")).toEqual({ a: 0, b: 0 });
  });
});
