import type { Mur, Niveau, Ouverture, PlanVectoriel, Point } from "./types";
import { ajoute, boiteEnglobante, distance, mul, normaleGauche, projeterSurSegment, sous, unitaire } from "./geometrie";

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
