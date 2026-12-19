import type { Point } from "./types";

export const sous = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const ajoute = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const mul = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
export const scalaire = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
export const vectoriel = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;
export const norme = (a: Point): number => Math.hypot(a.x, a.y);
export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Normale « gauche » (-dy, dx) d'une direction. Pour un polygone d'aire signée positive, elle pointe vers l'intérieur. */
export const normaleGauche = (d: Point): Point => ({ x: -d.y, y: d.x });

export function unitaire(a: Point): Point {
  const n = norme(a);
  return n === 0 ? { x: 0, y: 0 } : { x: a.x / n, y: a.y / n };
}

/** Rotation d'un vecteur, en degrés, dans le repère y vers le bas (sens horaire à l'écran). */
export function tourner(v: Point, degres: number): Point {
  const a = (degres * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

/** Aire signée (formule du lacet). */
export function aireSignee(poly: Point[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    s += p.x * q.y - q.x * p.y;
  }
  return s / 2;
}

export function centroide(poly: Point[]): Point {
  const aire = aireSignee(poly);
  if (Math.abs(aire) < 1e-12) {
    const somme = poly.reduce((acc, p) => ajoute(acc, p), { x: 0, y: 0 });
    return mul(somme, 1 / Math.max(poly.length, 1));
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const f = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  }
  return { x: cx / (6 * aire), y: cy / (6 * aire) };
}

export function pointDansPolygone(p: Point, poly: Point[]): boolean {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans;
  }
  return dedans;
}

/** Distance d'un point à un segment, et position t (0..1) de son projeté. */
export function projeterSurSegment(p: Point, a: Point, b: Point): { d: number; t: number } {
  const ab = sous(b, a);
  const l2 = scalaire(ab, ab);
  if (l2 === 0) return { d: distance(p, a), t: 0 };
  const t = Math.max(0, Math.min(1, scalaire(sous(p, a), ab) / l2));
  return { d: distance(p, ajoute(a, mul(ab, t))), t };
}

/** Intersection propre de deux segments [a,b] et [c,d] (hors extrémités) ; null sinon. */
export function intersectionSegments(a: Point, b: Point, c: Point, d: Point): { t: number; u: number; p: Point } | null {
  const r = sous(b, a);
  const s = sous(d, c);
  const den = vectoriel(r, s);
  if (Math.abs(den) < 1e-12) return null;
  const ac = sous(c, a);
  const t = vectoriel(ac, s) / den;
  const u = vectoriel(ac, r) / den;
  if (t <= 0 || t >= 1 || u <= 0 || u >= 1) return null;
  return { t, u, p: ajoute(a, mul(r, t)) };
}

/** Retire les sommets en double et ceux posés au milieu d'un segment droit. */
export function simplifierPolygone(poly: Point[], tolerance = 1e-6): Point[] {
  let points = poly.filter((p, i) => distance(p, poly[(i + 1) % poly.length]) > tolerance);
  let change = true;
  while (change && points.length > 3) {
    change = false;
    for (let i = 0; i < points.length; i++) {
      const prec = points[(i - 1 + points.length) % points.length];
      const cour = points[i];
      const suiv = points[(i + 1) % points.length];
      const d1 = sous(cour, prec);
      const d2 = sous(suiv, cour);
      const alignes = Math.abs(vectoriel(unitaire(d1), unitaire(d2))) < 1e-9 && scalaire(d1, d2) > 0;
      if (alignes) {
        points = points.filter((_, k) => k !== i);
        change = true;
        break;
      }
    }
  }
  return points;
}

/**
 * Décale vers l'intérieur un polygone d'aire positive, chaque côté de sa propre distance.
 * Sert à passer du contour sur l'axe des murs au contour du sol entre les murs.
 */
export function retrecirPolygone(poly: Point[], distances: number[]): Point[] {
  const n = poly.length;
  const lignes = poly.map((p, i) => {
    const q = poly[(i + 1) % n];
    const dir = unitaire(sous(q, p));
    return { point: ajoute(p, mul(normaleGauche(dir), distances[i])), dir };
  });
  const resultat: Point[] = [];
  for (let i = 0; i < n; i++) {
    const avant = lignes[(i - 1 + n) % n];
    const ici = lignes[i];
    const den = vectoriel(avant.dir, ici.dir);
    if (Math.abs(den) < 1e-9) {
      // Côtés alignés : un décrochement si les épaisseurs diffèrent.
      const decaleAvant = ajoute(poly[i], mul(normaleGauche(avant.dir), distances[(i - 1 + n) % n]));
      const decaleIci = ajoute(poly[i], mul(normaleGauche(ici.dir), distances[i]));
      resultat.push(decaleAvant);
      if (distance(decaleAvant, decaleIci) > 1e-6) resultat.push(decaleIci);
      continue;
    }
    const t = vectoriel(sous(ici.point, avant.point), ici.dir) / den;
    resultat.push(ajoute(avant.point, mul(avant.dir, t)));
  }
  return resultat;
}

/** Un point bien à l'intérieur du polygone, pour y poser une étiquette. */
export function pointEtiquette(poly: Point[]): Point {
  const c = centroide(poly);
  const ys = poly.map((p) => p.y);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  let meilleur: { p: Point; largeur: number } | null = null;
  const pas = 24;
  for (let k = 1; k < pas; k++) {
    const y = minY + ((maxY - minY) * k) / pas;
    const xs: number[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (a.y > y !== b.y > y) xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
    xs.sort((u, v) => u - v);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const largeur = xs[i + 1] - xs[i];
      // Préfère les lignes proches du centre de gravité à largeur égale.
      const score = largeur - Math.abs(y - c.y) * 0.25;
      if (!meilleur || score > meilleur.largeur) meilleur = { p: { x: (xs[i] + xs[i + 1]) / 2, y }, largeur: score };
    }
  }
  if (pointDansPolygone(c, poly)) return c;
  return meilleur?.p ?? c;
}

export function boiteEnglobante(points: Point[]): { minX: number; minY: number; maxX: number; maxY: number } {
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  return {
    minX: Math.min(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
    maxX: Math.max(...points.map((p) => p.x)),
    maxY: Math.max(...points.map((p) => p.y)),
  };
}

export function arrondir(valeur: number, decimales = 2): number {
  const f = 10 ** decimales;
  return Math.round(valeur * f) / f;
}
