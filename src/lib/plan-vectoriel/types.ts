/**
 * Plan vectoriel v2 : la seule source de vérité du plan.
 * La 2D, la 3D et (plus tard) le métré en sont dérivés, sans rien réinventer.
 *
 * Unités : mètres. Repère du plan : x vers la droite, y vers le bas
 * (comme l'écran, le SVG et openPlan3D).
 */

export interface Point {
  x: number;
  y: number;
}

export type TypeEspace =
  | "salon"
  | "salle_a_manger"
  | "cuisine"
  | "chambre"
  | "sdb"
  | "wc"
  | "circulation"
  | "bureau"
  | "rangement"
  | "garage"
  | "terrasse"
  | "cour"
  | "autre";

export type CoteMur = "interieur" | "exterieur";

export interface Mur {
  id: string;
  a: Point;
  b: Point;
  epaisseurM: number;
  hauteurM: number;
  /** Ce que voit le côté gauche du mur : celui de la normale (-dy, dx) du vecteur a→b. */
  coteGauche: CoteMur;
  /** Ce que voit le côté droit du mur. */
  coteDroit: CoteMur;
}

export type NatureOuverture = "porte" | "fenetre" | "passage";

export interface Ouverture {
  id: string;
  murId: string;
  nature: NatureOuverture;
  /** Type d'origine : single, double, sliding, garage, standard… */
  variante: string;
  /** Centre de l'ouverture le long du mur : 0 en a, 1 en b. */
  centreT: number;
  largeurM: number;
  hauteurM: number;
  /** Hauteur d'allège (0 pour une porte). */
  allegeM: number;
  /** Porte : côté du mur vers lequel le battant s'ouvre. */
  battantCote?: "gauche" | "droite";
  /** Porte : extrémité de la baie où se trouve la charnière. */
  charniere?: "a" | "b";
}

export interface Piece {
  id: string;
  nom: string;
  type: TypeEspace;
  exterieure: boolean;
  /** Contour sur l'axe des murs. */
  contour: Point[];
  /** Contour intérieur : axe des murs moins leur demi-épaisseur. */
  contourNet: Point[];
  surfaceAxeM2: number;
  /** Surface au sol entre les murs : c'est elle qu'un architecte écrit sur son plan. */
  surfaceNetteM2: number;
  murIds: string[];
  /** Usage changé par le propriétaire du projet, à retrouver quand il le modifie. */
  usageChoisi?: true;
  /** Surface écrite par le fichier source, pour contrôle. */
  surfaceSourceM2?: number;
}

export type FormeEscalier = "droit" | "l" | "u" | "helicoidal" | "balance";

/** Une volée droite, dans le repère du plan. */
export interface VoleeEscalier {
  depart: Point;
  /** Vecteur unitaire dans le sens de la montée. */
  direction: Point;
  largeurM: number;
  longueurM: number;
  contreMarches: number;
  premiereContreMarche: number;
}

export interface PalierEscalier {
  contour: Point[];
  /** Le palier est au niveau du dessus de la contremarche n°aContreMarche. */
  aContreMarche: number;
}

export interface Escalier {
  id: string;
  forme: FormeEscalier;
  sens: "monte" | "descend";
  nbContreMarches: number;
  hauteurM: number;
  /** Altitude du pied de l'escalier, relative au sol du niveau (0 si monte, -hauteur si descend). */
  baseM: number;
  /** Rectangle englobant, dans le repère du plan. */
  emprise: Point[];
  volees: VoleeEscalier[];
  paliers: PalierEscalier[];
  /** Une trémie est découpée dans la dalle du niveau d'arrivée. */
  tremie: boolean;
}

export interface ImageFond {
  url: string;
  centre: Point;
  metresParPixel: number;
  rotationDeg: number;
  opacite: number;
}

export interface Niveau {
  id: string;
  nom: string;
  /** Ordre de bas en haut, à partir de 0. */
  index: number;
  elevationM: number;
  hauteurMursM: number;
  murs: Mur[];
  ouvertures: Ouverture[];
  pieces: Piece[];
  escaliers: Escalier[];
  imageFond?: ImageFond;
}

export interface PlanVectoriel {
  version: 2;
  source: "openplan3d";
  nom: string;
  niveaux: Niveau[];
}

export interface ResultatImport {
  plan: PlanVectoriel;
  avertissements: string[];
}

/** Longueur maximale du nom d'un plan du catalogue. */
export const NOM_PLAN_MAX = 80;
