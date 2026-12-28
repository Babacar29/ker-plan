import type { Point } from "./types";
import { aireSignee, distance, intersectionSegments, projeterSurSegment } from "./geometrie";

/**
 * Détection des pièces à partir des murs : on fait du réseau de murs un graphe plan
 * (extrémités recollées, murs coupés aux jonctions en T et aux croisements), puis on suit
 * chaque face. Une face d'aire positive est une pièce ; la face d'aire négative est l'extérieur.
 */

export interface SegmentMur {
  murId: string;
  a: Point;
  b: Point;
}

export interface DemiArete {
  de: number;
  vers: number;
  murId: string;
  /** Parcourue dans le sens a→b du mur. */
  memeSens: boolean;
  longueur: number;
  /** Indice de la face à sa gauche dans `faces`, ou -1 pour l'extérieur. */
  face: number;
}

export interface Face {
  sommets: Point[];
  aire: number;
  /** Indices dans `demiAretes`, dans l'ordre du contour. */
  aretes: number[];
  murIds: string[];
}

export interface ResultatFaces {
  sommets: Point[];
  demiAretes: DemiArete[];
  faces: Face[];
}

/** Faces plus petites que ce seuil (m²) : ignorées, comme dans openPlan3D. */
export const AIRE_MIN_PIECE_M2 = 0.1;

export function detecterFaces(segments: SegmentMur[], tolerance = 0.01): ResultatFaces {
  const sommets: Point[] = [];
  const sommet = (p: Point): number => {
    const existant = sommets.findIndex((s) => distance(s, p) <= tolerance);
    if (existant >= 0) return existant;
    sommets.push({ x: p.x, y: p.y });
    return sommets.length - 1;
  };

  const extremites = segments.map((s) => ({ ia: sommet(s.a), ib: sommet(s.b) }));

  // Croisements entre murs : un sommet de plus.
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const x = intersectionSegments(segments[i].a, segments[i].b, segments[j].a, segments[j].b);
      if (x) sommet(x.p);
    }
  }

  // Chaque mur est coupé en arêtes par les sommets posés dessus (jonctions en T, croisements).
  const cles = new Set<string>();
  const aretes: { u: number; v: number; murId: string }[] = [];
  segments.forEach((s, i) => {
    const { ia, ib } = extremites[i];
    if (ia === ib) return;
    const coupes: { t: number; k: number }[] = [
      { t: 0, k: ia },
      { t: 1, k: ib },
    ];
    sommets.forEach((p, k) => {
      if (k === ia || k === ib) return;
      const { d, t } = projeterSurSegment(p, s.a, s.b);
      if (d <= tolerance && t > 0 && t < 1) coupes.push({ t, k });
    });
    coupes.sort((m, n) => m.t - n.t);
    for (let c = 0; c + 1 < coupes.length; c++) {
      const u = coupes[c].k;
      const v = coupes[c + 1].k;
      if (u === v) continue;
      const cle = u < v ? `${u}-${v}` : `${v}-${u}`;
      if (cles.has(cle)) continue; // murs superposés : la première arête suffit
      cles.add(cle);
      aretes.push({ u, v, murId: s.murId });
    }
  });

  // Les murs en impasse (cloison qui ne ferme rien) ne délimitent aucune pièce.
  const actives = aretes.map(() => true);
  let retire = true;
  while (retire) {
    retire = false;
    const degre = new Array(sommets.length).fill(0);
    aretes.forEach((e, i) => {
      if (!actives[i]) return;
      degre[e.u]++;
      degre[e.v]++;
    });
    aretes.forEach((e, i) => {
      if (actives[i] && (degre[e.u] === 1 || degre[e.v] === 1)) {
        actives[i] = false;
        retire = true;
      }
    });
  }

  const demiAretes: DemiArete[] = [];
  const sortantes: number[][] = sommets.map(() => []);
  aretes.forEach((e, i) => {
    if (!actives[i]) return;
    const longueur = distance(sommets[e.u], sommets[e.v]);
    sortantes[e.u].push(demiAretes.length);
    demiAretes.push({ de: e.u, vers: e.v, murId: e.murId, memeSens: true, longueur, face: -1 });
    sortantes[e.v].push(demiAretes.length);
    demiAretes.push({ de: e.v, vers: e.u, murId: e.murId, memeSens: false, longueur, face: -1 });
  });
  const angle = (h: number) => {
    const d = demiAretes[h];
    return Math.atan2(sommets[d.vers].y - sommets[d.de].y, sommets[d.vers].x - sommets[d.de].x);
  };
  sortantes.forEach((liste) => liste.sort((m, n) => angle(m) - angle(n)));
  // La jumelle de h est h ^ 1 (créées par paires).
  const suivante = (h: number): number => {
    const jumelle = h ^ 1;
    const liste = sortantes[demiAretes[h].vers];
    const i = liste.indexOf(jumelle);
    return liste[(i - 1 + liste.length) % liste.length];
  };

  const faces: Face[] = [];
  const vue = new Array(demiAretes.length).fill(false);
  for (let depart = 0; depart < demiAretes.length; depart++) {
    if (vue[depart]) continue;
    const contour: number[] = [];
    let h = depart;
    while (!vue[h]) {
      vue[h] = true;
      contour.push(h);
      h = suivante(h);
    }
    const points = contour.map((k) => sommets[demiAretes[k].de]);
    const aire = aireSignee(points);
    if (aire > AIRE_MIN_PIECE_M2) {
      const indice = faces.length;
      contour.forEach((k) => (demiAretes[k].face = indice));
      faces.push({
        sommets: points,
        aire,
        aretes: contour,
        murIds: [...new Set(contour.map((k) => demiAretes[k].murId))],
      });
    }
  }

  return { sommets, demiAretes, faces };
}
