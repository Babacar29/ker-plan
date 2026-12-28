import type { Mur, Niveau, Ouverture, Piece, PlanVectoriel } from "./types";
import { emprisePlan } from "./decoupe";
import { ajoute, arrondir, distance, mul, normaleGauche, pointDansPolygone, sous, unitaire } from "./geometrie";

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
  /** Plancher du niveau le plus bas, coulé sur le sol. */
  surfaceDallageM2: number;
  /** Longueur de murs du niveau le plus bas, donc de fondations. */
  longueurFondationsM: number;
  /** Battants de porte entre deux espaces intérieurs. Une porte double en compte deux. */
  portesInterieures: number;
  /** Battants de porte donnant sur l'extérieur, une cour ou un balcon. */
  portesExterieures: number;
  /** Fenêtres et baies vitrées coulissantes. */
  surfaceVitreeM2: number;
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

const estVitree = (o: Ouverture) => o.nature === "fenetre" || o.variante === "sliding";
const estDouble = (o: Ouverture) => o.variante === "double" || o.variante === "french";

/** Vrai si l'ouverture sépare deux pièces closes. Se juge à l'endroit de l'ouverture : un long mur borde souvent les deux. */
function estInterieure(o: Ouverture, mur: Mur, closes: Piece[]): boolean {
  const u = unitaire(sous(mur.b, mur.a));
  const centre = ajoute(mur.a, mul(u, distance(mur.a, mur.b) * o.centreT));
  const ecart = mul(normaleGauche(u), mur.epaisseurM / 2 + 0.05);
  return [ajoute(centre, ecart), sous(centre, ecart)].every((p) => closes.some((c) => pointDansPolygone(p, c.contour)));
}

/** Longueur réelle de maçonnerie : un passage ouvert sur toute la hauteur n'a pas de mur. */
function longueurMurs(n: Niveau): number {
  const vides = n.ouvertures.filter((o) => {
    const mur = n.murs.find((m) => m.id === o.murId);
    return o.nature === "passage" && mur !== undefined && o.hauteurM >= mur.hauteurM - 0.01;
  });
  return somme(n.murs.map((m) => distance(m.a, m.b))) - somme(vides.map((o) => o.largeurM));
}

function compterMenuiseries(n: Niveau): { interieures: number; exterieures: number; vitreeM2: number } {
  const closes = n.pieces.filter((p) => !p.exterieure);
  const total = { interieures: 0, exterieures: 0, vitreeM2: 0 };
  for (const o of n.ouvertures) {
    const mur = n.murs.find((m) => m.id === o.murId);
    if (!mur || o.nature === "passage") continue;
    if (estVitree(o)) total.vitreeM2 += o.largeurM * o.hauteurM;
    else total[estInterieure(o, mur, closes) ? "interieures" : "exterieures"] += estDouble(o) ? 2 : 1;
  }
  return total;
}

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
  const menuiseries = plan.niveaux.map(compterMenuiseries);
  const bas = plan.niveaux[0];
  return {
    surfaceDallageM2: bas ? arrondir(plancherM2(bas)) : 0,
    longueurFondationsM: bas ? arrondir(longueurMurs(bas)) : 0,
    portesInterieures: somme(menuiseries.map((m) => m.interieures)),
    portesExterieures: somme(menuiseries.map((m) => m.exterieures)),
    surfaceVitreeM2: arrondir(somme(menuiseries.map((m) => m.vitreeM2))),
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
