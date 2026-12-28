import type { Niveau, Piece, PlanVectoriel } from "./types";
import { emprisePlan } from "./decoupe";
import { arrondir, distance } from "./geometrie";

/** Quantités mesurées sur le plan, pour le devis. */
export interface Metre {
  /** Murs, garde-corps compris, portes et fenêtres déduites. Une seule face comptée. */
  surfaceMursM2: number;
  /** Sols à revêtir : pièces, terrasses et balcons, entre les murs. */
  surfaceSolsM2: number;
  /** Planchers de tous les niveaux, à l'axe des murs, patios et cours exclus. */
  surfaceConstruiteM2: number;
  /** Ce qui reste à couvrir : pièces closes qui n'ont pas de plancher au-dessus. */
  surfaceToitureM2: number;
}

export interface ResumePlan {
  nbNiveaux: number;
  nbPieces: number;
  nbChambres: number;
  /** Plus grand plancher parmi les niveaux : la surface au sol à bâtir. */
  empriseM2: number;
  surfaceHabitableM2: number;
  largeurM: number;
  profondeurM: number;
}

const somme = (valeurs: number[]) => valeurs.reduce((s, v) => s + v, 0);
/** Une cour ou un patio est un vide : ni plancher, ni toiture. */
const estPlancher = (p: Piece) => p.type !== "cour";
const plancherM2 = (n: Niveau) => somme(n.pieces.filter(estPlancher).map((p) => p.surfaceAxeM2));

export function calculerMetre(plan: PlanVectoriel): Metre {
  const murs = somme(
    plan.niveaux.map((n) => {
      const brut = somme(n.murs.map((m) => distance(m.a, m.b) * m.hauteurM));
      const hauteurMur = new Map(n.murs.map((m) => [m.id, m.hauteurM]));
      const baies = somme(
        n.ouvertures.map((o) => {
          const hauteur = hauteurMur.get(o.murId) ?? 0;
          return o.largeurM * Math.max(0, Math.min(o.hauteurM, hauteur - o.allegeM));
        }),
      );
      return Math.max(0, brut - baies);
    }),
  );
  const toiture = somme(
    plan.niveaux.map((n, i) => {
      const clos = somme(n.pieces.filter((p) => !p.exterieure).map((p) => p.surfaceAxeM2));
      const dessus = plan.niveaux[i + 1];
      return Math.max(0, clos - (dessus ? plancherM2(dessus) : 0));
    }),
  );
  return {
    surfaceMursM2: arrondir(murs),
    surfaceSolsM2: arrondir(somme(plan.niveaux.flatMap((n) => n.pieces.filter(estPlancher).map((p) => p.surfaceNetteM2)))),
    surfaceConstruiteM2: arrondir(somme(plan.niveaux.map(plancherM2))),
    surfaceToitureM2: arrondir(toiture),
  };
}

export function resumerPlan(plan: PlanVectoriel): ResumePlan {
  const pieces = plan.niveaux.flatMap((n) => n.pieces);
  const cadre = emprisePlan(plan);
  return {
    nbNiveaux: plan.niveaux.length,
    nbPieces: pieces.filter((p) => !p.exterieure).length,
    nbChambres: pieces.filter((p) => p.type === "chambre").length,
    empriseM2: arrondir(Math.max(0, ...plan.niveaux.map(plancherM2))),
    surfaceHabitableM2: arrondir(somme(pieces.filter((p) => !p.exterieure).map((p) => p.surfaceNetteM2))),
    largeurM: arrondir(cadre.maxX - cadre.minX),
    profondeurM: arrondir(cadre.maxY - cadre.minY),
  };
}

/** Les projets d'avant la refonte stockent un plan en rectangles, sans numéro de version. */
export function estPlanVectoriel(plan: unknown): plan is PlanVectoriel {
  if (typeof plan !== "object" || plan === null) return false;
  const p = plan as Partial<PlanVectoriel>;
  return p.version === 2 && Array.isArray(p.niveaux);
}
