import { describe, expect, it } from "vitest";
import { ajusterNiveaux } from "./etages";
import { porteEntree } from "./entree";
import { importerOpenPlan3D } from "./import-openplan3d";
import { dessinerMaquette } from "./maquette";

const mur = (id: string, x1: number, y1: number, x2: number, y2: number) => ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 20, height: 280 });
const porte = (id: string, wallId: string, width: number, position = 0.5, type = "single") => ({ id, wallId, position, width, height: 210, type });
/** Chambre à gauche, salon à droite, cour close derrière. */
const maison = (doors: object[]) =>
  importerOpenPlan3D({
    name: "Maison",
    floors: [
      {
        id: "rdc", name: "RDC", level: 0,
        walls: [mur("nord", 0, 0, 800, 0), mur("ouest", 0, 0, 0, 800), mur("est", 800, 0, 800, 800), mur("sud", 0, 800, 800, 800), mur("fond", 0, 400, 800, 400), mur("cloison", 400, 400, 400, 800)],
        rooms: [
          { id: "ch", name: "Chambre", walls: ["ouest", "sud", "fond", "cloison"] },
          { id: "sa", name: "Salon", walls: ["est", "sud", "fond", "cloison"] },
          { id: "co", name: "Cour", walls: ["nord", "ouest", "est", "fond"] },
        ],
        doors,
      },
    ],
  }).plan;

describe("porteEntree", () => {
  const rue = porte("rue", "sud", 90, 0.75);
  const cour = porte("cour", "fond", 120, 0.75);

  it("choisit la porte sur la rue, même moins large que celle de la cour", () => {
    const e = porteEntree(maison([cour, porte("int", "cloison", 90), rue]))!;
    expect(e.ouverture.id).toBe("rue");
    expect(e.piece.nom).toBe("Salon");
    expect(e.dehors.x).toBeCloseTo(0);
    expect(e.dehors.y).toBeCloseTo(1);
    expect(porteEntree(maison([cour]))!.ouverture.id).toBe("cour");
  });

  it("n'invente pas d'entrée : porte étroite, de chambre, coulissante ou intérieure", () => {
    const autres = [porte("etroite", "sud", 67, 0.75), porte("chambre", "sud", 90, 0.25), porte("baie", "est", 200, 0.75, "sliding"), porte("int", "cloison", 90)];
    expect(porteEntree(maison(autres))).toBeNull();
  });

  it("la montre sur le dessin, étage compris, et seulement si elle existe", () => {
    expect(dessinerMaquette(maison([rue]))).toContain("Entrée</text>");
    expect(dessinerMaquette(ajusterNiveaux(maison([rue]), 2))).toContain("Entrée</text>");
    expect(dessinerMaquette(maison([]))).not.toContain("Entrée</text>");
  });
});
