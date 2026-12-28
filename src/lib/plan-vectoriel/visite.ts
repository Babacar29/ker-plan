import { coinsMeuble, distanceMeuble, meublerNiveau, PAS_SOL_M, type Meuble } from "./meubles";
import type { Niveau, Piece, PlanVectoriel, Point } from "./types";
import { decouperMur, prolongements } from "./decoupe";
import { ajoute, boiteEnglobante, distance, intersectionSegments, mul, normaleGauche, pointDansPolygone, pointEtiquette, projeterSurSegment, scalaire, sous, unitaire } from "./geometrie";

/**
 * Visite à pied d'un plan : où l'on peut marcher, dans quel ordre voir les pièces, et par où passer.
 * Aucun affichage ici. Les angles suivent three.js : à 0 on regarde vers le haut du plan (-y),
 * et l'angle croît vers la gauche.
 */

const PAS_M = PAS_SOL_M;
/** Demi-largeur du visiteur : assez fin pour une porte de 60 cm. */
const RAYON_M = 0.2;
const HAUTEUR_CORPS_M = 1.8;
/** Pas de visite, plus lent qu'une marche normale : on regarde autour de soi. */
const VITESSE_M_S = 0.8;
/** Au clavier, la personne choisit elle-même quand s'arrêter. */
const VITESSE_CLAVIER_M_S = 1.2;
/** Un long trajet se fait d'un pas plus vif, pour ne pas faire attendre. */
const TRAJET_MAX_S = 12;
const ROTATION_RAD_S = 0.7;
/** Temps passé dans chaque pièce, une fois tourné vers elle. */
const ARRET_S = 11;
const BALAYAGE_RAD = 0.55;
const PETITE_PIECE_M2 = 8;
const PITCH_MAX_RAD = 1.2;
/** Regard naturel : un peu vers le bas, sur les meubles plutôt que le plafond. */
const PITCH_REPOS_RAD = -0.14;
/** Largeur du regard prise en compte pour choisir un point de vue. */
const CHAMP_RAD = (80 * Math.PI) / 180;

export const capVers = (de: Point, a: Point): number => Math.atan2(de.x - a.x, de.y - a.y);
const ecartAngle = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Battants de porte ouverts à angle droit, comme la visite les montre. */
function battantsOuverts(niveau: Niveau): { a: Point; b: Point }[] {
  return niveau.ouvertures.flatMap((o) => {
    const mur = niveau.murs.find((m) => m.id === o.murId);
    if (!mur || o.nature !== "porte" || ["sliding", "french", "garage"].includes(o.variante)) return [];
    const u = unitaire(sous(mur.b, mur.a));
    const n = mul(normaleGauche(u), o.battantCote === "droite" ? -1 : 1);
    const centre = ajoute(mur.a, mul(sous(mur.b, mur.a), o.centreT));
    const double = o.variante === "double";
    const cotes = double ? [-1, 1] : [o.charniere === "b" ? 1 : -1];
    return cotes.map((c) => {
      const a = ajoute(centre, mul(u, (c * o.largeurM) / 2));
      return { a, b: ajoute(a, mul(n, double ? o.largeurM / 2 : o.largeurM)) };
    });
  });
}

/** Sol praticable d'un niveau, en cases de 15 cm. */
export class Terrain {
  private readonly origine: Point;
  private readonly colonnes: number;
  private readonly libres: Uint8Array;
  private readonly battants: { a: Point; b: Point }[];
  /** Cases au ras d'un battant ouvert : on les contourne si possible, sans quoi une porte étroite serait fermée. */
  private readonly genes: Uint8Array;
  /** Ce qui arrête le regard dans une pièce : battants de porte et meubles hauts. */
  private readonly ecrans: { a: Point; b: Point }[];

  constructor(niveau: Niveau, meubles: Meuble[] = []) {
    const boite = boiteEnglobante(niveau.pieces.flatMap((p) => p.contour));
    this.origine = { x: boite.minX, y: boite.minY };
    this.colonnes = Math.ceil((boite.maxX - boite.minX) / PAS_M) + 1;
    const lignes = Math.ceil((boite.maxY - boite.minY) / PAS_M) + 1;
    this.libres = new Uint8Array(this.colonnes * lignes);

    const ext = prolongements(niveau);
    // Ce qui arrête un corps debout : murs, allèges de fenêtre et garde-corps, mais pas les linteaux.
    const obstacles = niveau.murs.flatMap((m) => {
      const u = unitaire(sous(m.b, m.a));
      return decouperMur(m, niveau.ouvertures, ext.get(m.id) ?? { a: 0, b: 0 })
        .pleins.filter((t) => t.bas < HAUTEUR_CORPS_M && t.haut > 0.1)
        .map((t) => ({ a: m.a, u, n: normaleGauche(u), debut: t.debut, fin: t.fin, demi: m.epaisseurM / 2 }));
    });
    this.battants = battantsOuverts(niveau);
    this.genes = new Uint8Array(this.libres.length);
    const encombrants = meubles.filter((m) => m.type !== "tapis");
    this.ecrans = [
      ...this.battants,
      ...encombrants.filter((m) => m.hauteurM > 1).flatMap((m) => coinsMeuble(m).map((a, i, coins) => ({ a, b: coins[(i + 1) % 4] }))),
    ];
    for (let c = 0; c < this.libres.length; c++) {
      const p = this.point(c);
      const dedans = niveau.pieces.some((s) => pointDansPolygone(p, s.contour)) && !niveau.escaliers.some((e) => pointDansPolygone(p, e.emprise));
      const libre =
        dedans &&
        encombrants.every((m) => distanceMeuble(p, m) >= RAYON_M) &&
        obstacles.every((o) => {
          const v = sous(p, o.a);
          const s = scalaire(v, o.u);
          const ds = Math.max(o.debut - s, 0, s - o.fin);
          const dn = Math.max(Math.abs(scalaire(v, o.n)) - o.demi, 0);
          return Math.hypot(ds, dn) >= RAYON_M;
        });
      this.libres[c] = libre ? 1 : 0;
      this.genes[c] = this.battants.some((v) => projeterSurSegment(p, v.a, v.b).d < RAYON_M) ? 1 : 0;
    }
    this.fermerRecoins(niveau.pieces);
  }

  /** Dans chaque pièce, seul compte le sol d'un seul tenant : on ne se retrouve pas coincé derrière un meuble. */
  private fermerRecoins(pieces: Piece[]): void {
    const zone = new Int32Array(this.libres.length).fill(-1);
    const tailles: number[] = [];
    for (let depart = 0; depart < this.libres.length; depart++) {
      if (!this.libres[depart] || zone[depart] >= 0) continue;
      const cases = [depart];
      zone[depart] = tailles.length;
      for (const c of cases) {
        const i = c % this.colonnes;
        for (const v of [i > 0 ? c - 1 : -1, i < this.colonnes - 1 ? c + 1 : -1, c - this.colonnes, c + this.colonnes]) {
          if (!this.libres[v] || zone[v] >= 0) continue;
          zone[v] = tailles.length;
          cases.push(v);
        }
      }
      tailles.push(cases.length);
    }
    for (const piece of pieces) {
      const cases = [...zone.keys()].filter((c) => zone[c] >= 0 && pointDansPolygone(this.point(c), piece.contour));
      const principale = cases.reduce((z, c) => (z < 0 || tailles[zone[c]] > tailles[z] ? zone[c] : z), -1);
      for (const c of cases) if (zone[c] !== principale) this.libres[c] = 0;
    }
  }

  private point(c: number): Point {
    return { x: this.origine.x + (c % this.colonnes) * PAS_M, y: this.origine.y + Math.floor(c / this.colonnes) * PAS_M };
  }

  private caseDe(p: Point): number {
    const i = Math.round((p.x - this.origine.x) / PAS_M);
    const j = Math.round((p.y - this.origine.y) / PAS_M);
    return i < 0 || j < 0 || i >= this.colonnes ? -1 : j * this.colonnes + i;
  }

  praticable(p: Point): boolean {
    return this.libres[this.caseDe(p)] === 1;
  }

  /** Point praticable le plus proche qui respecte `filtre`, ou null. */
  proche(p: Point, filtre: (q: Point) => boolean = () => true): Point | null {
    let meilleur: Point | null = null;
    let d = Infinity;
    for (let c = 0; c < this.libres.length; c++) {
      if (!this.libres[c]) continue;
      const q = this.point(c);
      const dq = distance(p, q);
      if (dq < d && filtre(q)) [meilleur, d] = [q, dq];
    }
    return meilleur;
  }

  /** Un point praticable sur quatre dans un contour : assez pour choisir où se tenir. */
  pointsDans(contour: Point[]): Point[] {
    const points: Point[] = [];
    for (let c = 0; c < this.libres.length; c++) {
      if (!this.libres[c] || this.genes[c] || (c % this.colonnes) % 2 || Math.floor(c / this.colonnes) % 2) continue;
      const p = this.point(c);
      if (pointDansPolygone(p, contour)) points.push(p);
    }
    return points;
  }

  /** Ce que l'on voit autour de soi dans une pièce : ses murs, les battants et les meubles hauts. */
  contoursVus(contour: Point[]): { a: Point; b: Point }[] {
    const boite = boiteEnglobante(contour);
    const dedans = (p: Point) => p.x > boite.minX - 0.3 && p.x < boite.maxX + 0.3 && p.y > boite.minY - 0.3 && p.y < boite.maxY + 0.3;
    return [...contour.map((a, i) => ({ a, b: contour[(i + 1) % contour.length] })), ...this.ecrans.filter((e) => dedans(e.a) && dedans(e.b))];
  }

  degage(a: Point, b: Point): boolean {
    const n = Math.max(1, Math.ceil(distance(a, b) / 0.005));
    for (let i = 0; i <= n; i++) {
      const c = this.caseDe(ajoute(a, mul(sous(b, a), i / n)));
      if (!this.libres[c] || this.genes[c]) return false;
    }
    return true;
  }

  /** Plus courts chemins depuis un point (Dijkstra) : une seule recherche sert pour toutes les arrivées. */
  depuis(p: Point): { longueur: (q: Point) => number; vers: (q: Point) => Point[] | null } {
    const depart = this.proche(p);
    const d = new Float64Array(this.libres.length).fill(Infinity);
    const avant = new Int32Array(this.libres.length).fill(-1);
    const tas: [number, number][] = [];
    const pousser = (e: [number, number]) => {
      let i = tas.push(e) - 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (tas[parent][0] <= e[0]) break;
        tas[i] = tas[parent];
        i = parent;
      }
      tas[i] = e;
    };
    const tirer = (): [number, number] | undefined => {
      const tete = tas[0];
      const e = tas.pop();
      if (!e || tas.length === 0) return tete;
      let i = 0;
      for (;;) {
        let f = 2 * i + 1;
        if (f >= tas.length) break;
        if (f + 1 < tas.length && tas[f + 1][0] < tas[f][0]) f++;
        if (tas[f][0] >= e[0]) break;
        tas[i] = tas[f];
        i = f;
      }
      tas[i] = e;
      return tete;
    };
    if (depart) {
      const c = this.caseDe(depart);
      d[c] = 0;
      pousser([0, c]);
    }
    for (let e = tirer(); e; e = tirer()) {
      const [dc, c] = e;
      if (dc > d[c]) continue;
      const i = c % this.colonnes;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if ((di === 0 && dj === 0) || i + di < 0 || i + di >= this.colonnes) continue;
          const v = c + dj * this.colonnes + di;
          // En diagonale, les deux cases voisines doivent être libres : on ne coupe pas un angle.
          if (!this.libres[v] || !this.libres[c + di] || !this.libres[c + dj * this.colonnes]) continue;
          const nd = dc + (di !== 0 && dj !== 0 ? Math.SQRT2 : 1) * PAS_M * (this.genes[v] ? 8 : 1);
          if (nd < d[v] - 1e-9) {
            d[v] = nd;
            avant[v] = c;
            pousser([nd, v]);
          }
        }
      }
    }
    return {
      longueur: (q) => d[this.caseDe(q)] ?? Infinity,
      vers: (q) => {
        const fin = this.caseDe(q);
        if (!Number.isFinite(d[fin] ?? Infinity)) return null;
        const chemin: Point[] = [];
        for (let c = fin; c !== -1; c = avant[c]) chemin.unshift(this.point(c));
        return this.tendre(chemin);
      },
    };
  }

  /** Retire les points inutiles : on va droit tant que rien ne gêne. */
  private tendre(chemin: Point[]): Point[] {
    const sortie = [chemin[0]];
    for (let i = 0; i < chemin.length - 1; ) {
      let j = chemin.length - 1;
      while (j > i + 1 && !this.degage(chemin[i], chemin[j])) j--;
      sortie.push(chemin[j]);
      i = j;
    }
    return sortie;
  }
}

export interface EtapeVisite {
  indexNiveau: number;
  piece: Piece;
  /** Où l'on se tient pour bien voir la pièce. */
  position: Point;
  cap: number;
}

/** Une porte sur l'extérieur dans ces pièces n'est pas l'entrée de la maison. */
const PIECES_PRIVEES = new Set(["chambre", "sdb", "wc", "bureau", "rangement"]);

/** Pièce d'entrée du niveau, et point d'où l'on arrive. */
function entree(niveau: Niveau, terrain: Terrain): { piece: Piece; position: Point } | null {
  const dans = (piece: Piece) => (q: Point) => pointDansPolygone(q, piece.contour);
  for (const o of niveau.ouvertures) {
    const mur = niveau.murs.find((m) => m.id === o.murId);
    if (!mur || o.nature !== "porte" || o.variante === "sliding" || o.variante === "french") continue;
    const centre = ajoute(mur.a, mul(sous(mur.b, mur.a), o.centreT));
    const n = mul(normaleGauche(unitaire(sous(mur.b, mur.a))), mur.epaisseurM / 2 + 0.05);
    const cotes = [ajoute(centre, n), sous(centre, n)].map((p) => niveau.pieces.find((s) => pointDansPolygone(p, s.contour)));
    const piece = cotes[0] ?? cotes[1];
    if (!piece || (cotes[0] && cotes[1]) || PIECES_PRIVEES.has(piece.type)) continue;
    const position = terrain.proche(centre, dans(piece));
    if (position) return { piece, position };
  }
  const rang = (p: Piece) => (p.type === "salon" ? 0 : p.type === "circulation" ? 1 : p.exterieure ? 3 : 2);
  const parInteret = [...niveau.pieces].sort((a, b) => rang(a) - rang(b) || b.surfaceNetteM2 - a.surfaceNetteM2);
  for (const piece of parInteret) {
    const position = terrain.proche(pointEtiquette(piece.contour), dans(piece));
    if (position) return { piece, position };
  }
  return null;
}

/**
 * Meilleur endroit pour montrer une pièce, à la façon d'un photographe : celui d'où l'on voit
 * le plus de sol d'un seul regard, sans trop s'éloigner de l'entrée.
 */
function pointDeVue(piece: Piece, terrain: Terrain, arrivee: Point): { position: Point; cap: number } | null {
  const RAYONS = 36;
  const vus = terrain.contoursVus(piece.contourNet);
  const portee = (p: Point, cap: number) => {
    const loin = ajoute(p, { x: -Math.sin(cap) * 30, y: -Math.cos(cap) * 30 });
    let d = 30;
    for (const { a, b } of vus) {
      const x = intersectionSegments(p, loin, a, b);
      if (x) d = Math.min(d, distance(p, x.p));
    }
    return d;
  };
  const parRegard = Math.round((RAYONS * CHAMP_RAD) / (2 * Math.PI));
  let meilleur: { position: Point; cap: number } | null = null;
  let max = 0;
  // Contour intérieur : ni un seuil de porte, ni l'épaisseur d'un mur ne sont de bons points de vue.
  for (const position of terrain.pointsDans(piece.contourNet)) {
    const portees = Array.from({ length: RAYONS }, (_, k) => portee(position, (k * 2 * Math.PI) / RAYONS));
    const proximite = 1 / (1 + 0.12 * distance(position, arrivee));
    for (let k = 0; k < RAYONS; k++) {
      let vu = 0;
      let recul = 1;
      for (let i = 0; i < parRegard; i++) {
        const portee = portees[(k + i) % RAYONS];
        vu += portee ** 2;
        recul = Math.min(recul, portee);
      }
      // Un mur ou une porte collé au visage gâche la vue, même si le reste porte loin.
      const note = vu * proximite * recul;
      if (note > max) {
        max = note;
        meilleur = { position, cap: ((k + (parRegard - 1) / 2) * 2 * Math.PI) / RAYONS };
      }
    }
  }
  return meilleur;
}

/** Toutes les pièces accessibles, une fois chacune : on part de l'entrée et on va toujours à la plus proche. */
export function etapesVisite(plan: PlanVectoriel, terrains: Terrain[]): EtapeVisite[] {
  return plan.niveaux.flatMap((niveau, indexNiveau) => {
    const terrain = terrains[indexNiveau];
    const debut = entree(niveau, terrain);
    if (!debut) return [];
    const restantes = new Map(
      niveau.pieces.flatMap((p) => {
        const c = terrain.proche(pointEtiquette(p.contour), (q) => pointDansPolygone(q, p.contour));
        return c ? [[p, c] as const] : [];
      }),
    );
    const etape = (piece: Piece, arrivee: Point): EtapeVisite => ({
      indexNiveau,
      piece,
      ...(pointDeVue(piece, terrain, arrivee) ?? { position: arrivee, cap: 0 }),
    });
    const etapes = [etape(debut.piece, debut.position)];
    restantes.delete(debut.piece);
    while (restantes.size > 0) {
      const champ = terrain.depuis(etapes[etapes.length - 1].position);
      const [piece, centre] = [...restantes].reduce((a, b) => (champ.longueur(b[1]) < champ.longueur(a[1]) ? b : a));
      const arrivee = champ.vers(centre)?.find((q) => pointDansPolygone(q, piece.contour)) ?? centre;
      etapes.push(etape(piece, arrivee));
      restantes.delete(piece);
    }
    // Petite entrée : on regarde vers l'intérieur de la maison plutôt que le mur d'en face.
    const interieur = etapes.find((e) => e !== etapes[0] && !e.piece.exterieure);
    if (interieur && etapes[0].piece.surfaceNetteM2 < PETITE_PIECE_M2) {
      const chemin = terrain.depuis(etapes[0].position).vers(interieur.position);
      if (chemin && chemin.length > 1) etapes[0].cap = capVers(chemin[0], chemin[1]);
    }
    return etapes;
  });
}

/** Le visiteur : sa position, son regard, et la visite en cours. L'affichage appelle `avancer` à chaque image. */
export class Visiteur {
  /** Meubles de chaque niveau. */
  readonly meubles: Meuble[][];
  readonly terrains: Terrain[];
  readonly etapes: EtapeVisite[];
  indexEtape = 0;
  indexNiveau = 0;
  position: Point = { x: 0, y: 0 };
  cap = 0;
  /** Inclinaison du regard : positive vers le haut. */
  pitch = PITCH_REPOS_RAD;
  /** Enchaîne les pièces sans intervention. */
  automatique = false;
  /** Change à chaque arrivée directe : la réalité augmentée repose alors la maison autour de la personne. */
  nbPoses = 0;
  private route: Point[] = [];
  private capVise: number | null = null;
  /** La personne tourne la tête elle-même : la marche ne reprend pas son regard. */
  private regardLibre = false;
  private arret = 0;
  private vitesse = VITESSE_M_S;

  constructor(plan: PlanVectoriel) {
    this.meubles = plan.niveaux.map(meublerNiveau);
    this.terrains = plan.niveaux.map((n, i) => new Terrain(n, this.meubles[i]));
    this.etapes = etapesVisite(plan, this.terrains);
    this.poser(0);
  }

  get enMarche(): boolean {
    return this.route.length > 0;
  }

  jouer(oui: boolean): void {
    this.automatique = oui;
  }

  /** Recopie la position réelle de la personne, en réalité augmentée. */
  suivre(position: Point, cap: number): void {
    this.position = position;
    this.cap = cap;
  }

  /** Place le visiteur directement dans une pièce. */
  poser(index: number): void {
    const e = this.etapes[index];
    if (!e) return;
    Object.assign(this, { indexEtape: index, indexNiveau: e.indexNiveau, position: { ...e.position }, cap: e.cap, pitch: PITCH_REPOS_RAD, arret: 0 });
    this.nbPoses++;
    this.regardLibre = false;
    this.route = [];
    this.capVise = e.cap;
  }

  /** Va à pied vers une pièce. Renvoie false si on ne peut pas y marcher : autre niveau, ou aucun passage. */
  allerA(index: number): boolean {
    const e = this.etapes[index];
    if (!e || e.indexNiveau !== this.indexNiveau) return false;
    const route = this.terrains[e.indexNiveau].depuis(this.position).vers(this.terrains[e.indexNiveau].proche(e.position) ?? e.position);
    if (!route) return false;
    this.indexEtape = index;
    this.route = route.slice(1);
    const longueur = route.slice(1).reduce((l, p, i) => l + distance(route[i], p), 0);
    this.vitesse = Math.max(VITESSE_M_S, longueur / TRAJET_MAX_S);
    this.regardLibre = false;
    this.capVise = e.cap;
    this.arret = 0;
    return true;
  }

  /** Marche vers un point du sol montré par le visiteur, s'il est visible d'ici. */
  allerVers(p: Point): boolean {
    const terrain = this.terrains[this.indexNiveau];
    const but = terrain.proche(p);
    if (!but || distance(but, p) > 0.6) return false;
    const champ = terrain.depuis(this.position);
    // Un long détour veut dire que le point est derrière un mur.
    if (champ.longueur(but) > distance(this.position, but) * 1.5 + 1) return false;
    this.route = (champ.vers(but) ?? []).slice(1);
    this.vitesse = VITESSE_M_S;
    this.regardLibre = false;
    this.capVise = null;
    this.automatique = false;
    return this.route.length > 0;
  }

  regarder(dCap: number, dPitch: number): void {
    this.cap += dCap;
    this.pitch = Math.max(-PITCH_MAX_RAD, Math.min(PITCH_MAX_RAD, this.pitch + dPitch));
    this.regardLibre = true;
    this.capVise = null;
    this.automatique = false;
  }

  /** Un pas au clavier. On glisse le long des murs au lieu de s'y coller. */
  marcher(avant: number, cote: number, dt: number): void {
    const d = VITESSE_CLAVIER_M_S * dt;
    const pas = {
      x: (-Math.sin(this.cap) * avant + Math.cos(this.cap) * cote) * d,
      y: (-Math.cos(this.cap) * avant - Math.sin(this.cap) * cote) * d,
    };
    this.route = [];
    this.capVise = null;
    this.automatique = false;
    const terrain = this.terrains[this.indexNiveau];
    for (const essai of [pas, { x: pas.x, y: 0 }, { x: 0, y: pas.y }]) {
      const q = ajoute(this.position, essai);
      if (terrain.praticable(q)) {
        this.position = q;
        return;
      }
    }
  }

  /** Avance la visite de `dt` secondes. Renvoie true quand il est temps de passer à la pièce suivante. */
  avancer(dt: number): boolean {
    // On se tourne d'abord, on avance ensuite : sans cela on marcherait de côté.
    const devant = this.route.length > 0 && !this.regardLibre ? Math.cos(ecartAngle(capVers(this.position, this.route[0]), this.cap)) : 1;
    let reste = this.vitesse * Math.max(0.1, devant) * dt;
    while (reste > 0 && this.route.length > 0) {
      const d = distance(this.position, this.route[0]);
      if (d <= reste) {
        this.position = this.route.shift()!;
        reste -= d;
      } else {
        this.position = ajoute(this.position, mul(sous(this.route[0], this.position), reste / d));
        reste = 0;
      }
    }

    const enRoute = this.route.length > 0;
    let vise = this.capVise;
    // Le temps d'arrêt ne court qu'une fois le regard posé sur la pièce.
    const tourne = vise !== null && !this.regardLibre && this.arret === 0 && Math.abs(ecartAngle(vise, this.cap)) > 0.1;
    if (!enRoute && this.automatique && !tourne) this.arret += dt;
    if (this.regardLibre) vise = null;
    else if (enRoute) vise = distance(this.position, this.route[0]) > 0.05 ? capVers(this.position, this.route[0]) : this.cap;
    else if (vise !== null && this.automatique) vise += BALAYAGE_RAD * Math.sin((2 * Math.PI * this.arret) / ARRET_S);
    if (vise !== null) {
      const ecart = ecartAngle(vise, this.cap);
      const max = ROTATION_RAD_S * dt;
      // Ralentit en approchant de la direction visée, pour un regard sans à-coups.
      this.cap += Math.max(-max, Math.min(max, ecart * Math.min(1, dt * 2.5)));
      this.pitch += (PITCH_REPOS_RAD - this.pitch) * Math.min(1, dt * 2);
    }
    if (!this.automatique || enRoute || this.arret < ARRET_S) return false;
    // Dit une seule fois : le passage à la suite peut prendre le temps d'un fondu.
    this.arret = 0;
    return true;
  }
}
