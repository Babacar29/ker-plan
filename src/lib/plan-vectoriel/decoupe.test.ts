import { describe, expect, it } from "vitest";
import { decouperMur, facesMur, piedsMur, prolongements, prolongementsCaches, type FaceMur } from "./decoupe";
import { EXEMPLE_VILLA_OPENPLAN3D } from "./exemple-villa";
import { ajoute, mul, normaleGauche, scalaire, sous, unitaire } from "./geometrie";
import { importerOpenPlan3D } from "./import-openplan3d";
import type { Mur, Niveau, Ouverture, Point } from "./types";

const mur = (id: string, a: Point, b: Point, epaisseurM = 0.2): Mur => ({ id, a, b, epaisseurM, hauteurM: 2.8, coteGauche: "interieur", coteDroit: "interieur" });
const long = mur("long", { x: 0, y: 0 }, { x: 4, y: 0 });
const perpendiculaire = mur("perp", { x: 2, y: 0 }, { x: 2, y: 3 });
const porte = (centreT: number): Ouverture => ({ id: "p", murId: "long", nature: "porte", variante: "single", centreT, largeurM: 0.9, hauteurM: 2.1, allegeM: 0 });

describe("raccord des murs", () => {
  it("ferme l'angle, sauf quand le mur tombe dans une porte", () => {
    const murs = [long, perpendiculaire];
    expect(prolongements({ murs, ouvertures: [porte(0.15)] }).get("perp")).toEqual({ a: 0.1, b: 0 });
    expect(prolongements({ murs, ouvertures: [porte(0.5)] }).get("perp")).toEqual({ a: 0, b: 0 });
  });

  it("en 3D, cache le bout du mur sous la face du voisin, selon l'épaisseur du voisin", () => {
    const epais = mur("epais", { x: 0, y: 0 }, { x: 4, y: 0 }, 0.3);
    expect(prolongementsCaches({ murs: [epais, perpendiculaire], ouvertures: [] }).get("perp")!.a).toBeCloseTo(0.148);
    expect(prolongementsCaches({ murs: [long, perpendiculaire], ouvertures: [porte(0.5)] }).get("perp")).toEqual({ a: 0, b: 0 });
    const suite = mur("suite", { x: 4, y: 0 }, { x: 6, y: 0 });
    expect(prolongementsCaches({ murs: [long, suite], ouvertures: [] }).get("long")).toEqual({ a: 0, b: 0.002 });
  });
});

/** Face verticale dans le repère du plan : son plan, son étendue, sa matière. */
interface Surface {
  mur: string;
  matiere: string;
  normale: Point;
  plan: number;
  longueur: [number, number];
  hauteur: [number, number];
}

function surfaces(m: Mur, faces: FaceMur[]): Surface[] {
  const u = unitaire(sous(m.b, m.a));
  const n = normaleGauche(u);
  return faces.flatMap(({ face, coins }) => {
    const points = coins.map(([x, , z]) => ajoute(ajoute(m.a, mul(u, x)), mul(n, (z * m.epaisseurM) / 2)));
    const ys = coins.map((c) => c[1]);
    const [bas, haut] = [Math.min(...ys), Math.max(...ys)];
    if (haut - bas < 1e-6) return [];
    const bout = coins.every((c) => c[0] === coins[0][0]);
    const milieu = (Math.min(...faces.flatMap((f) => f.coins.map((c) => c[0]))) + Math.max(...faces.flatMap((f) => f.coins.map((c) => c[0])))) / 2;
    const normale = bout ? mul(u, coins[0][0] > milieu ? 1 : -1) : mul(n, coins[0][2]);
    const le = normaleGauche(normale);
    const l = points.map((p) => scalaire(p, le));
    const matiere = face === "gauche" ? m.coteGauche : face === "droite" ? m.coteDroit : "tranche";
    return [{ mur: m.id, matiere, normale, plan: scalaire(points[0], normale), longueur: [Math.min(...l), Math.max(...l)], hauteur: [bas, haut] }];
  });
}

/** Deux matières différentes, au même endroit et tournées du même côté : elles scintillent quand on bouge. */
function scintillements(toutes: Surface[]): string[] {
  const commun = (a: [number, number], b: [number, number]) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  return toutes.flatMap((a, i) =>
    toutes
      .slice(i + 1)
      .filter((b) => a.mur !== b.mur && a.matiere !== b.matiere && scalaire(a.normale, b.normale) > 0.999 && Math.abs(a.plan - b.plan) < 0.001 && commun(a.longueur, b.longueur) > 0.001 && commun(a.hauteur, b.hauteur) > 0.001)
      .map((b) => `${a.mur}/${a.matiere} et ${b.mur}/${b.matiere}`),
  );
}

describe("murs de la visite", () => {
  const { niveaux } = importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D).plan;
  const peau = (n: Niveau, ext: Map<string, { a: number; b: number }>) =>
    n.murs.flatMap((m) => surfaces(m, facesMur(decouperMur(m, n.ouvertures, ext.get(m.id)!).pleins)));

  it("aucune face ne se superpose à celle d'un autre mur", () => {
    // Le contrôle voit bien le défaut quand les murs se prolongent jusqu'à la face opposée.
    expect(niveaux.flatMap((n) => scintillements(peau(n, prolongements(n)))).length).toBeGreaterThan(0);
    expect(niveaux.flatMap((n) => scintillements(peau(n, prolongementsCaches(n))))).toEqual([]);
  });

  it("un mur percé est une seule peau fermée, sans face entre ses tronçons", () => {
    const { pleins } = decouperMur(long, [porte(0.5)], { a: 0, b: 0 });
    expect(pleins).toHaveLength(3);
    const faces = facesMur(pleins);
    // Chaque arête est partagée par deux faces, parcourue une fois dans chaque sens.
    const aretes = new Map<string, number>();
    for (const { coins } of faces) {
      coins.forEach((c, i) => {
        const [p, q] = [c.join(), coins[(i + 1) % 4].join()];
        aretes.set(p < q ? `${p}|${q}` : `${q}|${p}`, (aretes.get(p < q ? `${p}|${q}` : `${q}|${p}`) ?? 0) + (p < q ? 1 : -1));
      });
    }
    expect([...aretes.values()].every((v) => v === 0)).toBe(true);
    const aire = faces.filter((f) => f.face === "gauche").reduce((s, { coins: [a, b, c] }) => s + (b[0] - a[0]) * (c[1] - b[1]), 0);
    expect(aire).toBeCloseTo(4 * 2.8 - 0.9 * 2.1);
  });

  it("la plinthe court sous les fenêtres et s'arrête aux portes", () => {
    const fenetre: Ouverture = { id: "f", murId: "long", nature: "fenetre", variante: "standard", centreT: 0.8, largeurM: 1, hauteurM: 1.2, allegeM: 0.9 };
    const pieds = piedsMur(decouperMur(long, [porte(0.25), fenetre], { a: 0, b: 0 }).pleins);
    expect(pieds.map((p) => [p.debut, p.fin].map((v) => Math.round(v * 1000) / 1000))).toEqual([[0.002, 0.548], [1.452, 3.998]]);
  });
});
