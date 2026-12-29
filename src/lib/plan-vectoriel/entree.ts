import type { Mur, Ouverture, Piece, PlanVectoriel, Point } from "./types";
import { ajoute, distance, mul, normaleGauche, pointDansPolygone, sous, unitaire } from "./geometrie";

/** En dessous, c'est une porte de service ou de salle d'eau, pas l'entrée d'une maison. */
const LARGEUR_MIN_M = 0.8;
const PIECES_PRIVEES = new Set<Piece["type"]>(["chambre", "sdb", "wc", "bureau", "rangement", "garage"]);
const AUTRES_PORTES = new Set(["sliding", "french", "pocket", "garage"]);

export interface PorteEntree {
  ouverture: Ouverture;
  mur: Mur;
  centre: Point;
  /** Vecteur unitaire qui sort de la maison. */
  dehors: Point;
  piece: Piece;
}

/** Porte principale du rez-de-chaussée. Nul si aucune porte assez large ne relie une pièce de vie à l'extérieur. */
export function porteEntree(plan: PlanVectoriel): PorteEntree | null {
  const niveau = plan.niveaux[0];
  if (!niveau) return null;
  const trouvees: (PorteEntree & { rang: number })[] = [];
  for (const ouverture of niveau.ouvertures) {
    const mur = niveau.murs.find((m) => m.id === ouverture.murId);
    if (!mur || ouverture.nature !== "porte" || AUTRES_PORTES.has(ouverture.variante) || ouverture.largeurM < LARGEUR_MIN_M - 1e-6) continue;
    const u = unitaire(sous(mur.b, mur.a));
    const n = normaleGauche(u);
    const centre = ajoute(mur.a, mul(u, distance(mur.a, mur.b) * ouverture.centreT));
    const [gauche, droite] = [1, -1].map((s) => niveau.pieces.find((p) => pointDansPolygone(ajoute(centre, mul(n, s * (mur.epaisseurM / 2 + 0.05))), p.contour)));
    const clos = (p?: Piece) => p !== undefined && !p.exterieure;
    if (clos(gauche) === clos(droite)) continue;
    const piece = (clos(gauche) ? gauche : droite)!;
    if (PIECES_PRIVEES.has(piece.type)) continue;
    const devant = clos(gauche) ? droite : gauche;
    // D'abord la porte qui donne sur la rue, puis celle d'une entrée ou d'un salon, puis la plus large.
    const rang = (devant ? 0 : 100) + (piece.type === "circulation" ? 20 : piece.type === "salon" ? 10 : 0) + ouverture.largeurM;
    trouvees.push({ ouverture, mur, centre, dehors: mul(n, clos(gauche) ? -1 : 1), piece, rang });
  }
  if (trouvees.length === 0) return null;
  const { ouverture, mur, centre, dehors, piece } = trouvees.reduce((a, b) => (b.rang > a.rang ? b : a));
  return { ouverture, mur, centre, dehors, piece };
}

export const SANS_ENTREE = "Ce plan n'a pas de porte d'entrée : il ressemble au plan d'un étage. Choisis plutôt un plan de rez-de-chaussée.";
