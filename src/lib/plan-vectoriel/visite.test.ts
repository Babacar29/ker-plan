import { describe, expect, it } from "vitest";
import { EXEMPLE_VILLA_OPENPLAN3D } from "./exemple-villa";
import { pointDansPolygone } from "./geometrie";
import { importerOpenPlan3D } from "./import-openplan3d";
import { Visiteur, capVers } from "./visite";

const { plan } = importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D);

describe("visite guidée", () => {
  it("passe une seule fois par chaque pièce, niveau après niveau", () => {
    const { etapes } = new Visiteur(plan);
    const attendues = plan.niveaux.flatMap((n) => n.pieces.map((p) => p.id));
    expect(etapes.map((e) => e.piece.id).sort()).toEqual([...attendues].sort());
    expect(etapes.map((e) => e.indexNiveau)).toEqual([...etapes.map((e) => e.indexNiveau)].sort());
  });

  it("se tient dans la pièce annoncée, sur un sol praticable", () => {
    const v = new Visiteur(plan);
    for (const e of v.etapes) {
      expect(pointDansPolygone(e.position, e.piece.contourNet), e.piece.nom).toBe(true);
      expect(v.terrains[e.indexNiveau].proche(e.position)).not.toBeNull();
    }
  });

  it("marche de pièce en pièce sans traverser un mur", () => {
    const v = new Visiteur(plan);
    v.automatique = true;
    let marches = 0;
    for (let i = 1; i < v.etapes.length; i++) {
      if (!v.allerA(i)) {
        expect(v.etapes[i].indexNiveau).not.toBe(v.etapes[i - 1].indexNiveau);
        v.poser(i);
        continue;
      }
      marches++;
      let images = 0;
      while (!v.avancer(1 / 30)) {
        expect(v.terrains[v.indexNiveau].praticable(v.position), v.etapes[i].piece.nom).toBe(true);
        expect(++images).toBeLessThan(30 * 60);
      }
      expect(pointDansPolygone(v.position, v.etapes[i].piece.contour)).toBe(true);
    }
    expect(marches).toBeGreaterThan(5);
  });

  it("un mur arrête la marche libre, et un geste coupe la visite automatique", () => {
    const v = new Visiteur(plan);
    v.automatique = true;
    for (let i = 0; i < 600; i++) v.marcher(1, 0, 1 / 30);
    expect(v.automatique).toBe(false);
    expect(v.terrains[0].praticable(v.position)).toBe(true);
    expect(v.allerVers({ x: 999, y: 999 })).toBe(false);
  });

  it("laisse le temps de voir chaque pièce, sans mouvement brusque", () => {
    const v = new Visiteur(plan);
    v.automatique = true;
    v.allerA(2);
    let arret = 0;
    for (let fini = false; !fini; ) {
      const [cap, p] = [v.cap, v.position];
      fini = v.avancer(1 / 30);
      expect(Math.abs(v.cap - cap) * 30).toBeLessThan(0.8);
      expect(Math.hypot(v.position.x - p.x, v.position.y - p.y) * 30).toBeLessThan(1.5);
      if (!v.enMarche) arret += 1 / 30;
    }
    expect(arret).toBeGreaterThan(10);
  });

  it("laisse la personne regarder ailleurs pendant qu'elle marche", () => {
    const v = new Visiteur(plan);
    v.allerA(2);
    v.avancer(0.1);
    v.regarder(1, 0);
    const [cap, depart] = [v.cap, v.position];
    for (let i = 0; i < 15; i++) v.avancer(1 / 30);
    expect(v.cap).toBe(cap);
    expect(v.position).not.toEqual(depart);
  });

  it("oriente le regard comme three.js", () => {
    const o = { x: 0, y: 0 };
    expect(capVers(o, { x: 0, y: -1 })).toBeCloseTo(0);
    expect(capVers(o, { x: -1, y: 0 })).toBeCloseTo(Math.PI / 2);
    expect(capVers(o, { x: 1, y: 0 })).toBeCloseTo(-Math.PI / 2);
  });
});
