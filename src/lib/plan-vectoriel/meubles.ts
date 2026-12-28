import type { Niveau, Piece, Point } from "./types";
import { ajoute, boiteEnglobante, distance, intersectionSegments, mul, normaleGauche, pointDansPolygone, pointEtiquette, projeterSurSegment, scalaire, sous, unitaire } from "./geometrie";

/**
 * Meubles indicatifs pour la visite : ils donnent l'échelle des pièces, ils ne font pas partie du plan.
 * Chacun tient dans sa pièce, laisse libres les portes et les fenêtres, et on circule toujours autour.
 */

export type TypeMeuble =
  | "lit"
  | "chevet"
  | "armoire"
  | "commode"
  | "canape"
  | "fauteuil"
  | "table-basse"
  | "tapis"
  | "television"
  | "table-repas"
  | "plan-de-travail"
  | "refrigerateur"
  | "douche"
  | "wc"
  | "lavabo"
  | "bureau"
  | "etagere"
  | "console"
  | "plante";

/** Rectangle au sol : `face` est le côté utile (le dos est au mur), `largeurM` se mesure le long du mur. */
export interface Meuble {
  type: TypeMeuble;
  pieceId: string;
  centre: Point;
  face: Point;
  largeurM: number;
  profondeurM: number;
  hauteurM: number;
}
type Emprise = Pick<Meuble, "centre" | "face" | "largeurM" | "profondeurM">;
/** Largeur, profondeur, hauteur. */
type Taille = readonly [number, number, number];

const JEU_MUR_M = 0.02;
const PAS_POSE_M = 0.1;
/** Même grille que la marche (voir Terrain) : ce qui passe ici passe là-bas. */
export const PAS_SOL_M = 0.15;
const PASSAGE_M = 0.2;
const DEGAGEMENT_PORTE_M = 0.75;
/** De chaque côté de la baie. */
const JEU_PORTE_M = 0.12;
/** Au-delà, on cesse de chercher : la pièce est trop encombrée pour ce meuble. */
const ESSAIS_MAX = 40;

/** Direction de la largeur, à droite du meuble vu de face en 3D. */
export const axeLargeur = (face: Point): Point => ({ x: face.y, y: -face.x });

export function coinsMeuble(m: Emprise, marge = 0): Point[] {
  const u = mul(axeLargeur(m.face), m.largeurM / 2 + marge);
  const n = mul(m.face, m.profondeurM / 2 + marge);
  return [sous(sous(m.centre, u), n), sous(ajoute(m.centre, u), n), ajoute(ajoute(m.centre, u), n), ajoute(sous(m.centre, u), n)];
}

/** Distance d'un point au rectangle, nulle à l'intérieur. */
export function distanceMeuble(p: Point, m: Emprise): number {
  const v = sous(p, m.centre);
  return Math.hypot(
    Math.max(Math.abs(scalaire(v, axeLargeur(m.face))) - m.largeurM / 2, 0),
    Math.max(Math.abs(scalaire(v, m.face)) - m.profondeurM / 2, 0),
  );
}

export function seChevauchent(a: Emprise, b: Emprise): boolean {
  const [ca, cb] = [coinsMeuble(a, -0.005), coinsMeuble(b, -0.005)];
  return [a.face, axeLargeur(a.face), b.face, axeLargeur(b.face)].every((axe) => {
    const [pa, pb] = [ca.map((p) => scalaire(p, axe)), cb.map((p) => scalaire(p, axe))];
    return Math.max(...pa) > Math.min(...pb) && Math.max(...pb) > Math.min(...pa);
  });
}

const cotesDe = (contour: Point[]) => contour.map((a, i) => ({ a, b: contour[(i + 1) % contour.length] }));

function tientDans(m: Emprise, contour: Point[]): boolean {
  const coins = coinsMeuble(m, -0.01);
  return (
    coins.every((p) => pointDansPolygone(p, contour)) &&
    !contour.some((p) => pointDansPolygone(p, coins)) &&
    cotesDe(coins).every((c) => cotesDe(contour).every((d) => !intersectionSegments(c.a, c.b, d.a, d.b)))
  );
}

interface Options {
  /** Profondeur à garder libre devant, pour s'en servir. */
  devant?: number;
  /** Posé au sol sans gêner personne : un tapis. */
  plat?: boolean;
}

/** Une pièce que l'on meuble : ce qui est posé, et ce qui doit rester libre. */
class Amenagement {
  readonly meubles: Meuble[] = [];
  private readonly acces: Point[] = [];
  private readonly interdits: Emprise[] = [];
  private readonly fenetres: { a: Point; b: Point; allegeM: number }[] = [];
  private readonly devants: Emprise[] = [];
  private readonly sol: Point[] = [];
  private readonly colonnes: number;

  constructor(
    niveau: Niveau,
    readonly piece: Piece,
  ) {
    const contour = piece.contourNet;
    for (const o of niveau.ouvertures) {
      const mur = niveau.murs.find((m) => m.id === o.murId);
      if (!mur) continue;
      const u = unitaire(sous(mur.b, mur.a));
      const centre = ajoute(mur.a, mul(sous(mur.b, mur.a), o.centreT));
      const demi = mul(u, o.largeurM / 2);
      if (o.nature === "fenetre") {
        this.fenetres.push({ a: sous(centre, demi), b: ajoute(centre, demi), allegeM: o.allegeM });
        continue;
      }
      for (const cote of [1, -1] as const) {
        const face = mul(normaleGauche(u), cote);
        const seuil = ajoute(centre, mul(face, mur.epaisseurM / 2));
        if (!pointDansPolygone(ajoute(seuil, mul(face, 0.3)), contour)) continue;
        const battant = o.nature === "porte" && (o.battantCote === "droite" ? -1 : 1) === cote ? o.largeurM / (o.variante === "double" ? 2 : 1) + 0.05 : 0;
        const profondeurM = Math.max(DEGAGEMENT_PORTE_M, battant);
        this.interdits.push({ centre: ajoute(seuil, mul(face, profondeurM / 2)), face, largeurM: o.largeurM + 2 * JEU_PORTE_M, profondeurM });
        this.acces.push(ajoute(seuil, mul(face, 0.3)));
      }
    }
    for (const e of niveau.escaliers) {
      const b = boiteEnglobante(e.emprise);
      this.interdits.push({ centre: { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }, face: { x: 0, y: 1 }, largeurM: b.maxX - b.minX, profondeurM: b.maxY - b.minY });
      const v = e.volees[0];
      if (!v) continue;
      const pied = sous(v.depart, mul(v.direction, 0.45));
      this.interdits.push({ centre: pied, face: v.direction, largeurM: v.largeurM, profondeurM: 0.9 });
      if (pointDansPolygone(pied, contour)) this.acces.push(pied);
    }

    const b = boiteEnglobante(contour);
    const niveauEntier = boiteEnglobante(niveau.pieces.flatMap((p) => p.contour));
    const x0 = niveauEntier.minX + Math.floor((b.minX - niveauEntier.minX) / PAS_SOL_M) * PAS_SOL_M;
    const y0 = niveauEntier.minY + Math.floor((b.minY - niveauEntier.minY) / PAS_SOL_M) * PAS_SOL_M;
    this.colonnes = Math.ceil((b.maxX - x0) / PAS_SOL_M) + 1;
    const lignes = Math.ceil((b.maxY - y0) / PAS_SOL_M) + 1;
    for (let c = 0; c < this.colonnes * lignes; c++) {
      this.sol.push({ x: x0 + (c % this.colonnes) * PAS_SOL_M, y: y0 + Math.floor(c / this.colonnes) * PAS_SOL_M });
    }
    this.libre = this.sol.map(
      (p) =>
        pointDansPolygone(p, contour) &&
        cotesDe(contour).every((c) => projeterSurSegment(p, c.a, c.b).d >= PASSAGE_M) &&
        !niveau.escaliers.some((e) => pointDansPolygone(p, e.emprise)),
    );
  }
  private readonly libre: boolean[];

  private depuisAcces(p: Point): number {
    return this.acces.length === 0 ? 0 : Math.min(...this.acces.map((a) => distance(a, p)));
  }

  /** On va toujours d'une porte à l'autre, et jusque devant chaque meuble. */
  private circule(meubles: Meuble[]): boolean {
    const obstacles = meubles.filter((m) => m.type !== "tapis");
    const libre = this.sol.map((p, c) => this.libre[c] && obstacles.every((m) => distanceMeuble(p, m) >= PASSAGE_M));
    const proche = (p: Point, dans: (c: number) => boolean): number => {
      let [meilleur, d] = [-1, 0.4];
      this.sol.forEach((q, c) => {
        const dq = distance(p, q);
        if (dq < d && dans(c)) [meilleur, d] = [c, dq];
      });
      return meilleur;
    };
    const depart = this.acces.length > 0 ? proche(this.acces[0], (c) => libre[c]) : libre.indexOf(true);
    if (depart < 0) return false;
    const vus = new Set([depart]);
    for (const c of vus) {
      const i = c % this.colonnes;
      for (const v of [i > 0 ? c - 1 : -1, i < this.colonnes - 1 ? c + 1 : -1, c - this.colonnes, c + this.colonnes]) if (libre[v]) vus.add(v);
    }
    const devants = obstacles
      .filter((m) => !SANS_ACCES.has(m.type))
      .map((m) => ajoute(m.centre, mul(m.face, m.profondeurM / 2 + 0.3)));
    return [...this.acces, ...devants].every((p) => proche(p, (c) => vus.has(c)) >= 0);
  }

  private convient(m: Meuble, { devant = 0, plat = false }: Options): boolean {
    if (!tientDans(m, this.piece.contourNet)) return false;
    const poses = this.meubles.filter((x) => x.type !== "tapis");
    if (plat) return !this.interdits.some((z) => seChevauchent(m, z));
    if ([...this.interdits, ...this.devants, ...poses].some((z) => seChevauchent(m, z))) return false;
    // Rien de haut devant une fenêtre.
    const dos = { ...m, profondeurM: m.profondeurM + 0.5 };
    if (this.fenetres.some((f) => m.hauteurM > f.allegeM + 0.02 && [0, 0.25, 0.5, 0.75, 1].some((t) => distanceMeuble(ajoute(f.a, mul(sous(f.b, f.a), t)), dos) === 0))) return false;
    if (devant > 0) {
      const zone = this.zoneDevant(m, devant);
      if (!tientDans(zone, this.piece.contourNet) || poses.some((x) => seChevauchent(zone, x))) return false;
    }
    return true;
  }

  private zoneDevant(m: Meuble, devant: number): Emprise {
    return { centre: ajoute(m.centre, mul(m.face, (m.profondeurM + devant) / 2)), face: m.face, largeurM: m.largeurM, profondeurM: devant };
  }

  tiendrait(type: TypeMeuble, centre: Point, face: Point, [largeurM, profondeurM, hauteurM]: Taille): boolean {
    return this.convient({ type, pieceId: this.piece.id, centre, face, largeurM, profondeurM, hauteurM }, {});
  }

  /** Pose le meuble si tout reste praticable. */
  poser(type: TypeMeuble, centre: Point, face: Point, [largeurM, profondeurM, hauteurM]: Taille, options: Options = {}): Meuble | null {
    const m: Meuble = { type, pieceId: this.piece.id, centre, face, largeurM, profondeurM, hauteurM };
    if (!this.convient(m, options) || (!options.plat && !this.circule([...this.meubles, m]))) return null;
    this.meubles.push(m);
    if (options.devant) this.devants.push(this.zoneDevant(m, options.devant));
    return m;
  }

  private meilleur(candidats: { m: Meuble; note: number }[], options: Options): Meuble | null {
    candidats.sort((a, b) => b.note - a.note);
    for (const { m } of candidats.slice(0, ESSAIS_MAX)) {
      const pose = this.poser(m.type, m.centre, m.face, [m.largeurM, m.profondeurM, m.hauteurM], options);
      if (pose) return pose;
    }
    return null;
  }

  /** Dos au mur, à la première taille qui entre. `note` classe les places possibles, null les écarte. */
  auMur(type: TypeMeuble, tailles: Taille[], note: "centre" | "coin" | ((m: Meuble) => number | null), options: Options = {}): Meuble | null {
    for (const [largeurM, profondeurM, hauteurM] of tailles) {
      const candidats: { m: Meuble; note: number }[] = [];
      for (const { a, b } of cotesDe(this.piece.contourNet)) {
        const longueur = distance(a, b);
        const u = unitaire(sous(b, a));
        const milieu = mul(ajoute(a, b), 0.5);
        const gauche = normaleGauche(u);
        const face = pointDansPolygone(ajoute(milieu, mul(gauche, 0.05)), this.piece.contourNet) ? gauche : mul(gauche, -1);
        const course = longueur - largeurM - 2 * JEU_MUR_M;
        if (course < 0) continue;
        const n = Math.max(1, Math.ceil(course / PAS_POSE_M));
        for (let i = 0; i <= n; i++) {
          const s = JEU_MUR_M + largeurM / 2 + (course * i) / n;
          const centre = ajoute(ajoute(a, mul(u, s)), mul(face, profondeurM / 2 + JEU_MUR_M));
          const m: Meuble = { type, pieceId: this.piece.id, centre, face, largeurM, profondeurM, hauteurM };
          if (!this.convient(m, options)) continue;
          const ecart = note === "coin" ? Math.min(s, longueur - s) : Math.abs(s - longueur / 2);
          const valeur = typeof note === "function" ? note(m) : 0.3 * this.depuisAcces(centre) - ecart;
          if (valeur !== null) candidats.push({ m, note: valeur });
        }
      }
      const pose = this.meilleur(candidats, options);
      if (pose) return pose;
    }
    return null;
  }

  /** Au milieu de l'espace restant, avec le plus de place possible autour. */
  auMilieu(type: TypeMeuble, tailles: Taille[]): Meuble | null {
    const { a, b } = cotesDe(this.piece.contourNet).reduce((x, y) => (distance(y.a, y.b) > distance(x.a, x.b) ? y : x));
    const axe = unitaire(sous(b, a));
    const boite = boiteEnglobante(this.piece.contourNet);
    const milieu = { x: (boite.minX + boite.maxX) / 2, y: (boite.minY + boite.maxY) / 2 };
    for (const [largeurM, profondeurM, hauteurM] of tailles) {
      for (const autour of [0.8, 0.6, 0.4]) {
        const candidats = this.sol.flatMap((centre) =>
          [axe, normaleGauche(axe)].flatMap((face) => {
            const m: Meuble = { type, pieceId: this.piece.id, centre, face, largeurM, profondeurM, hauteurM };
            const large = { ...m, largeurM: largeurM + 2 * autour, profondeurM: profondeurM + 2 * autour };
            if (!tientDans(large, this.piece.contourNet) || this.meubles.some((x) => x.type !== "tapis" && seChevauchent(large, x)) || !this.convient(m, {})) return [];
            return [{ m, note: -distance(centre, milieu) }];
          }),
        );
        const pose = this.meilleur(candidats, {});
        if (pose) return pose;
      }
    }
    return null;
  }
}

/** Meubles que l'on atteint sans devoir se tenir juste devant. */
const SANS_ACCES = new Set<TypeMeuble>(["plante", "chevet", "table-basse", "canape", "fauteuil"]);

const TABLE_6: Taille = [2.0, 1.9, 0.9];
const TABLE_4: Taille = [1.3, 1.8, 0.9];
const PLANTE: Taille = [0.45, 0.45, 1.3];

const RECULS_CANAPE = [3, 3.3, 2.7, 3.6, 2.4, 2.2];
const CANAPES: Taille[] = [[2.2, 0.9, 0.8], [1.7, 0.85, 0.8]];

/** Pose la grande table si elle entre : renvoie true dans ce cas. */
function salon(p: Amenagement, avecRepas: boolean): boolean {
  // Une télévision n'a de sens que si un canapé tient en face, idéalement à 3 m.
  const milieu = pointEtiquette(p.piece.contourNet);
  const tele = p.auMur(
    "television",
    [[1.8, 0.4, 1.3], [1.3, 0.4, 1.2]],
    (m) => {
      const recul = RECULS_CANAPE.find((r) => p.tiendrait("canape", ajoute(m.centre, mul(m.face, r)), mul(m.face, -1), CANAPES[0]));
      return recul === undefined ? null : -Math.abs(recul - 3) - 0.3 * distance(m.centre, milieu);
    },
    { devant: 0.5 },
  );
  let canape: Meuble | null = null;
  if (tele) {
    // En face de la télévision : contre le mur s'il n'est pas trop loin, sinon au milieu de la pièce.
    canape = p.auMur("canape", CANAPES, (m) => {
      const v = sous(m.centre, tele.centre);
      const recul = scalaire(v, tele.face);
      const decalage = Math.abs(scalaire(v, axeLargeur(tele.face)));
      return scalaire(m.face, tele.face) < -0.9 && recul > 2 && recul < 4.6 && decalage < 0.8 ? -decalage : null;
    });
    for (const recul of RECULS_CANAPE) canape ??= p.poser("canape", ajoute(tele.centre, mul(tele.face, recul)), mul(tele.face, -1), CANAPES[0]);
  }
  canape ??= p.auMur("canape", CANAPES, "centre");
  if (canape) {
    const { centre, face, profondeurM, largeurM } = canape;
    const devant = (d: number) => ajoute(centre, mul(face, profondeurM / 2 + d));
    p.poser("tapis", devant(0.6), face, [largeurM + 0.4, 1.7, 0.02], { plat: true });
    p.poser("table-basse", devant(0.7), face, [1.1, 0.6, 0.4]);
    for (const cote of [1, -1]) {
      const u = mul(axeLargeur(face), cote);
      p.poser("fauteuil", ajoute(devant(0.75), mul(u, 1.4)), mul(u, -1), [0.8, 0.8, 0.8]);
    }
  }
  const repas = avecRepas && p.auMilieu("table-repas", [TABLE_6, TABLE_4]) !== null;
  p.auMur("plante", [PLANTE], "coin");
  return repas;
}

function chambre(p: Amenagement) {
  const lit = p.auMur("lit", [[1.6, 2.05, 1.05], [1.4, 1.95, 1.05], [0.9, 1.95, 0.95]], "centre", { devant: 0.5 });
  if (lit) {
    for (const cote of [1, -1]) {
      const c = ajoute(lit.centre, mul(axeLargeur(lit.face), cote * (lit.largeurM / 2 + 0.27)));
      p.poser("chevet", sous(c, mul(lit.face, (lit.profondeurM - 0.4) / 2)), lit.face, [0.45, 0.4, 0.5]);
    }
  }
  p.auMur("armoire", [[2.0, 0.6, 2.15], [1.5, 0.6, 2.15], [1.0, 0.6, 2.15]], "coin", { devant: 0.6 });
  if (p.piece.surfaceNetteM2 >= 14) p.auMur("commode", [[1.2, 0.45, 0.8]], "centre", { devant: 0.5 });
}

function meublerPiece(p: Amenagement) {
  const surface = p.piece.surfaceNetteM2;
  switch (p.piece.type) {
    case "salle_a_manger":
      p.auMilieu("table-repas", [TABLE_6, TABLE_4]);
      p.auMur("commode", [[1.4, 0.45, 0.8]], "centre", { devant: 0.5 });
      return;
    case "chambre":
      return chambre(p);
    case "cuisine": {
      const longueurs = [3.6, 3, 2.4, 1.8];
      // Meubles hauts seulement si aucune fenêtre n'est derrière.
      const plan = p.auMur("plan-de-travail", longueurs.flatMap((l): Taille[] => [[l, 0.62, 2.2], [l, 0.62, 0.9]]), "coin", { devant: 0.8 });
      p.auMur("refrigerateur", [[0.7, 0.68, 1.8]], plan ? (m) => -distance(m.centre, plan.centre) : "coin", { devant: 0.6 });
      if (surface >= 11) p.auMilieu("table-repas", [TABLE_4]);
      return;
    }
    case "sdb":
      p.auMur("douche", [[0.9, 0.9, 2.1], [0.8, 0.8, 2.1], [0.7, 0.7, 2.1]], "coin");
      p.auMur("wc", [[0.4, 0.68, 0.8]], "coin", { devant: 0.4 });
      p.auMur("lavabo", [[0.8, 0.48, 0.9], [0.55, 0.42, 0.9], [0.45, 0.32, 0.9]], "centre", { devant: 0.4 });
      return;
    case "wc":
      p.auMur("wc", [[0.4, 0.68, 0.8]], "centre", { devant: 0.4 });
      p.auMur("lavabo", [[0.55, 0.42, 0.9], [0.45, 0.32, 0.9]], "centre", { devant: 0.4 });
      return;
    case "bureau":
      // La chaise est comprise dans la profondeur.
      p.auMur("bureau", [[1.4, 1.2, 0.75], [1.1, 1.15, 0.75]], "centre");
      p.auMur("etagere", [[1.2, 0.35, 2], [0.8, 0.35, 2]], "coin", { devant: 0.5 });
      return;
    case "rangement":
      p.auMur("etagere", [[1.6, 0.4, 2], [0.8, 0.35, 2]], "centre", { devant: 0.5 });
      return;
    case "circulation":
      if (surface < 8) return;
      p.auMur("console", [[1.1, 0.35, 0.8]], "centre", { devant: 0.5 });
      p.auMur("plante", [PLANTE], "coin");
      return;
    case "terrasse":
    case "cour":
      if (surface >= 8) p.auMilieu("table-repas", [TABLE_4]);
      p.auMur("plante", [PLANTE], "coin");
      if (surface >= 8) p.auMur("plante", [PLANTE], "coin");
  }
}

export function meublerNiveau(niveau: Niveau): Meuble[] {
  // Une seule grande table par niveau : dans la salle à manger, sinon dans le plus grand salon où elle entre.
  let repas = niveau.pieces.some((p) => p.type === "salle_a_manger");
  return [...niveau.pieces]
    .sort((a, b) => b.surfaceNetteM2 - a.surfaceNetteM2)
    .flatMap((piece) => {
      const p = new Amenagement(niveau, piece);
      if (piece.type === "salon") repas = salon(p, !repas) || repas;
      else meublerPiece(p);
      return p.meubles;
    });
}
