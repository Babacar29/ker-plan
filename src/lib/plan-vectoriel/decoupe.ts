import type { Mur, Niveau, Ouverture, PlanVectoriel, Point } from "./types";
import { ajoute, boiteEnglobante, distance, mul, normaleGauche, projeterSurSegment, sous, unitaire, vectoriel } from "./geometrie";

/** Morceau plein d'un mur, dans son repère : abscisse depuis a (m), hauteurs depuis le sol du niveau (m). */
export interface Troncon {
  debut: number;
  fin: number;
  bas: number;
  haut: number;
}

export interface Baie {
  ouverture: Ouverture;
  debut: number;
  fin: number;
}

/**
 * Prolongement de chaque extrémité raccordée à un autre mur (demi-épaisseur),
 * pour que les angles soient fermés en 2D comme en 3D. Aucun prolongement quand
 * l'extrémité tombe dans une ouverture de l'autre mur : il la boucherait.
 */
export function prolongements({ murs, ouvertures }: Pick<Niveau, "murs" | "ouvertures">, tolerance = 0.02): Map<string, { a: number; b: number }> {
  const raccordee = (p: Point, soi: Mur) =>
    murs.some((m) => {
      if (m === soi) return false;
      const { d, t } = projeterSurSegment(p, m.a, m.b);
      if (d > tolerance) return false;
      const longueur = distance(m.a, m.b);
      return !ouvertures.some((o) => o.murId === m.id && Math.abs(t - o.centreT) * longueur < o.largeurM / 2);
    });
  return new Map(
    murs.map((m) => [
      m.id,
      { a: raccordee(m.a, m) ? m.epaisseurM / 2 : 0, b: raccordee(m.b, m) ? m.epaisseurM / 2 : 0 },
    ]),
  );
}

/** Découpe un mur autour de ses ouvertures : parties pleines, allèges, linteaux. */
export function decouperMur(
  mur: Mur,
  ouvertures: Ouverture[],
  prolongement: { a: number; b: number },
  hauteurMax = Infinity,
): { pleins: Troncon[]; baies: Baie[] } {
  const longueur = distance(mur.a, mur.b);
  const hauteur = Math.min(mur.hauteurM, hauteurMax);
  const baies = ouvertures
    .filter((o) => o.murId === mur.id)
    .map((o) => ({ ouverture: o, debut: o.centreT * longueur - o.largeurM / 2, fin: o.centreT * longueur + o.largeurM / 2 }))
    .sort((u, v) => u.debut - v.debut);

  const pleins: Troncon[] = [];
  let curseur = -prolongement.a;
  for (const b of baies) {
    if (b.debut > curseur + 1e-6) pleins.push({ debut: curseur, fin: b.debut, bas: 0, haut: hauteur });
    curseur = Math.max(curseur, b.fin);
    const allege = Math.min(b.ouverture.allegeM, hauteur);
    if (allege > 1e-6) pleins.push({ debut: b.debut, fin: b.fin, bas: 0, haut: allege });
    const dessus = b.ouverture.allegeM + b.ouverture.hauteurM;
    if (dessus < hauteur - 1e-6) pleins.push({ debut: b.debut, fin: b.fin, bas: dessus, haut: hauteur });
  }
  const fin = longueur + prolongement.b;
  if (fin > curseur + 1e-6) pleins.push({ debut: curseur, fin, bas: 0, haut: hauteur });
  return { pleins, baies };
}

/** Deux surfaces dans le même plan scintillent en 3D : l'une s'arrête juste avant l'autre. */
const RETRAIT_M = 0.002;

/**
 * Prolongements pour la 3D. Un mur qui bute sur un autre s'arrête juste sous sa face opposée,
 * un mur qui en continue un autre y entre à peine, pour ne pas laisser de fente : aucun bout ne tombe dans le plan d'une face visible.
 */
export function prolongementsCaches({ murs, ouvertures }: Pick<Niveau, "murs" | "ouvertures">, tolerance = 0.02): Map<string, { a: number; b: number }> {
  const bout = (p: Point, soi: Mur): number => {
    const direction = unitaire(sous(soi.b, soi.a));
    let cache = 0;
    let suite: number | null = null;
    for (const m of murs) {
      if (m === soi) continue;
      const { d, t } = projeterSurSegment(p, m.a, m.b);
      if (d > tolerance) continue;
      const longueur = distance(m.a, m.b);
      if (ouvertures.some((o) => o.murId === m.id && Math.abs(t - o.centreT) * longueur < o.largeurM / 2)) continue;
      const aligne = Math.abs(vectoriel(direction, unitaire(sous(m.b, m.a)))) < 0.05;
      if (aligne) suite = Math.max(suite ?? 0, d + RETRAIT_M);
      else cache = Math.max(cache, m.epaisseurM / 2 - RETRAIT_M);
    }
    return suite ?? cache;
  };
  return new Map(murs.map((m) => [m.id, { a: bout(m.a, m), b: bout(m.b, m) }]));
}

/** Face d'un mur dans son repère : abscisse, hauteur, et côté (+1 gauche, -1 droite) de chaque coin, vus de l'extérieur. */
export interface FaceMur {
  face: "gauche" | "droite" | "tranche";
  coins: [number, number, number][];
}

/**
 * Peau d'un mur entier, sans face interne entre ses tronçons. Les coins voisins sont partagés :
 * pas de fente qui laisserait voir à travers le mur autour des portes et des fenêtres.
 */
export function facesMur(pleins: Troncon[]): FaceMur[] {
  const reperes = (valeurs: number[]) => valeurs.sort((a, b) => a - b).filter((v, i, tous) => i === 0 || v - tous[i - 1] > 1e-6);
  const xs = reperes(pleins.flatMap((t) => [t.debut, t.fin]));
  const ys = reperes(pleins.flatMap((t) => [t.bas, t.haut]));
  const plein = (i: number, j: number) => {
    if (i < 0 || j < 0 || i > xs.length - 2 || j > ys.length - 2) return false;
    const [x, y] = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2];
    return pleins.some((t) => x > t.debut && x < t.fin && y > t.bas && y < t.haut);
  };
  const faces: FaceMur[] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      if (!plein(i, j)) continue;
      const [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
      faces.push({ face: "gauche", coins: [[x0, y0, 1], [x1, y0, 1], [x1, y1, 1], [x0, y1, 1]] });
      faces.push({ face: "droite", coins: [[x1, y0, -1], [x0, y0, -1], [x0, y1, -1], [x1, y1, -1]] });
      if (!plein(i + 1, j)) faces.push({ face: "tranche", coins: [[x1, y0, 1], [x1, y0, -1], [x1, y1, -1], [x1, y1, 1]] });
      if (!plein(i - 1, j)) faces.push({ face: "tranche", coins: [[x0, y0, -1], [x0, y0, 1], [x0, y1, 1], [x0, y1, -1]] });
      if (!plein(i, j + 1)) faces.push({ face: "tranche", coins: [[x0, y1, 1], [x1, y1, 1], [x1, y1, -1], [x0, y1, -1]] });
      if (!plein(i, j - 1)) faces.push({ face: "tranche", coins: [[x0, y0, -1], [x1, y0, -1], [x1, y0, 1], [x0, y0, 1]] });
    }
  }
  return faces;
}

/** Parties du mur qui touchent le sol, d'une porte à l'autre : la plinthe s'arrête juste avant le bord de la porte. */
export function piedsMur(pleins: Troncon[]): { debut: number; fin: number }[] {
  const pieds: { debut: number; fin: number }[] = [];
  for (const t of pleins.filter((t) => t.bas === 0).sort((a, b) => a.debut - b.debut)) {
    const dernier = pieds.at(-1);
    if (dernier && t.debut - dernier.fin < 1e-6) dernier.fin = Math.max(dernier.fin, t.fin);
    else pieds.push({ debut: t.debut, fin: t.fin });
  }
  return pieds.map(({ debut, fin }) => ({ debut: debut + RETRAIT_M, fin: fin - RETRAIT_M }));
}

/** Rectangle d'un tronçon de mur en plan (épaisseur comprise). */
export function rectangleTroncon(mur: Mur, debut: number, fin: number): Point[] {
  const u = unitaire(sous(mur.b, mur.a));
  const n = mul(normaleGauche(u), mur.epaisseurM / 2);
  const p0 = ajoute(mur.a, mul(u, debut));
  const p1 = ajoute(mur.a, mul(u, fin));
  return [ajoute(p0, n), ajoute(p1, n), sous(p1, n), sous(p0, n)];
}

/** Emprise des murs d'un niveau, épaisseurs comprises : les cotes extérieures. */
export function emprise(niveau: Niveau): { minX: number; minY: number; maxX: number; maxY: number } {
  const ext = prolongements(niveau);
  const points = niveau.murs.flatMap((m) => {
    const p = ext.get(m.id) ?? { a: 0, b: 0 };
    return rectangleTroncon(m, -p.a, distance(m.a, m.b) + p.b);
  });
  return boiteEnglobante(points);
}

/** Emprise de tous les niveaux : même cadrage d'un niveau à l'autre. */
export function emprisePlan(plan: PlanVectoriel): { minX: number; minY: number; maxX: number; maxY: number } {
  const boites = plan.niveaux.filter((n) => n.murs.length > 0).map(emprise);
  if (boites.length === 0) return { minX: 0, minY: 0, maxX: 10, maxY: 10 };
  return {
    minX: Math.min(...boites.map((b) => b.minX)),
    minY: Math.min(...boites.map((b) => b.minY)),
    maxX: Math.max(...boites.map((b) => b.maxX)),
    maxY: Math.max(...boites.map((b) => b.maxY)),
  };
}
