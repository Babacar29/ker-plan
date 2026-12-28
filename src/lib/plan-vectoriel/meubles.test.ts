import { describe, expect, it } from "vitest";
import { EXEMPLE_VILLA_OPENPLAN3D } from "./exemple-villa";
import { ajoute, distance, mul, pointDansPolygone, scalaire, sous } from "./geometrie";
import { importerOpenPlan3D } from "./import-openplan3d";
import { axeLargeur, coinsMeuble, distanceMeuble, meublerNiveau, seChevauchent } from "./meubles";
import { Visiteur, etapesVisite, Terrain } from "./visite";

const { plan } = importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D);
const niveaux = plan.niveaux.map((niveau) => ({ niveau, meubles: meublerNiveau(niveau) }));
const parPiece = niveaux.flatMap(({ niveau, meubles }) => niveau.pieces.map((piece) => ({ piece, types: meubles.filter((m) => m.pieceId === piece.id).map((m) => m.type) })));

describe("meubles de la visite", () => {
  it("met l'essentiel dans chaque pièce", () => {
    const essentiel = { chambre: ["lit", "armoire"], cuisine: ["plan-de-travail", "refrigerateur"], sdb: ["douche", "wc", "lavabo"], wc: ["wc"], salon: ["canape", "television"], bureau: ["bureau"] } as const;
    for (const { piece, types } of parPiece) {
      expect(types, piece.nom).toEqual(expect.arrayContaining([...(essentiel[piece.type as keyof typeof essentiel] ?? [])]));
    }
  });

  it("garde chaque meuble dans sa pièce, sans chevauchement", () => {
    for (const { niveau, meubles } of niveaux) {
      const solides = meubles.filter((m) => m.type !== "tapis");
      for (const m of meubles) {
        const piece = niveau.pieces.find((p) => p.id === m.pieceId)!;
        for (const c of coinsMeuble(m, -0.011)) expect(pointDansPolygone(c, piece.contourNet), `${m.type}, ${piece.nom}`).toBe(true);
      }
      solides.forEach((a, i) => solides.slice(i + 1).forEach((b) => expect(seChevauchent(a, b), `${a.type} et ${b.type}`).toBe(false)));
    }
  });

  it("met le canapé face à la télévision", () => {
    for (const { meubles } of niveaux) {
      for (const tele of meubles.filter((m) => m.type === "television")) {
        const canape = meubles.find((m) => m.type === "canape" && m.pieceId === tele.pieceId)!;
        const v = sous(canape.centre, tele.centre);
        expect(scalaire(v, tele.face)).toBeGreaterThan(2);
        expect(Math.abs(scalaire(v, axeLargeur(tele.face)))).toBeLessThan(0.8);
      }
    }
  });

  it("ne bouche ni porte ni fenêtre", () => {
    for (const { niveau, meubles } of niveaux) {
      for (const o of niveau.ouvertures) {
        const mur = niveau.murs.find((m) => m.id === o.murId)!;
        const centre = ajoute(mur.a, mul(sous(mur.b, mur.a), o.centreT));
        for (const m of meubles.filter((x) => x.type !== "tapis")) {
          if (o.nature === "fenetre" && m.hauteurM <= o.allegeM + 0.02) continue;
          expect(distanceMeuble(centre, m), `${m.type} devant ${o.id}`).toBeGreaterThan(o.nature === "fenetre" ? mur.epaisseurM / 2 + 0.1 : o.largeurM / 2 + 0.1);
        }
      }
    }
  });

  it("laisse accessibles à pied toutes les pièces qui l'étaient à vide", () => {
    const atteintes = (terrains: Terrain[]) => {
      const etapes = etapesVisite(plan, terrains);
      return etapes
        .filter((e) => {
          const depart = etapes.find((x) => x.indexNiveau === e.indexNiveau)!;
          return terrains[e.indexNiveau].depuis(depart.position).vers(terrains[e.indexNiveau].proche(e.position)!) !== null;
        })
        .map((e) => e.piece.id)
        .sort();
    };
    expect(atteintes(new Visiteur(plan).terrains)).toEqual(atteintes(plan.niveaux.map((n) => new Terrain(n))));
  });

  it("ne marche pas à travers un meuble", () => {
    const v = new Visiteur(plan);
    const lit = v.meubles[0].find((m) => m.type === "lit")!;
    expect(v.terrains[0].praticable(lit.centre)).toBe(false);
    expect(distance(v.terrains[0].proche(lit.centre)!, lit.centre)).toBeGreaterThan(lit.largeurM / 2);
  });
});
