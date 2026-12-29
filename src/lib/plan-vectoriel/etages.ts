import type { Escalier, Mur, Niveau, Ouverture, Piece, PlanVectoriel, Point } from "./types";
import { ajoute, arrondir, distance, intersectionSegments, mul, normaleGauche, pointDansPolygone, projeterSurSegment, sous, unitaire } from "./geometrie";

/**
 * Ajouter ou retirer des étages. Un étage ajouté reprend le dernier niveau, murs sur murs.
 * Cours et patios y sont des vides : leur clôture disparaît, et une porte qui donnerait dessus devient une fenêtre.
 */

/** Rez-de-chaussée compris. Au-delà, il faut une vraie étude de structure. */
export const NIVEAUX_MAX = 4;
const EPAISSEUR_PLANCHER_M = 0.2;
const CONTREMARCHE_MAX_M = 0.18;
/** Profondeur de marche en dessous de laquelle un escalier devient raide. */
const GIRON_MIN_M = 0.22;
const ALLEGE_M = 0.9;
const HAUTEUR_FENETRE_M = 1.2;

const estPorte = (p: Piece) => !p.exterieure || p.type === "terrasse";
const pieceEn = (p: Point, pieces: Piece[]) => pieces.find((s) => pointDansPolygone(p, s.contour));

/** Ce que bordent les deux faces d'un mur, à cette distance de son début. */
function bords(mur: Mur, abscisse: number, pieces: Piece[]): [Piece | undefined, Piece | undefined] {
  const u = unitaire(sous(mur.b, mur.a));
  const centre = ajoute(mur.a, mul(u, abscisse));
  const ecart = mul(normaleGauche(u), mur.epaisseurM / 2 + 0.05);
  return [pieceEn(ajoute(centre, ecart), pieces), pieceEn(sous(centre, ecart), pieces)];
}

/** Coupe un mur là où d'autres le touchent, et ne garde que ce qui borde une pièce ou un balcon. */
function tronconsPortes(mur: Mur, murs: Mur[], pieces: Piece[]): { debut: number; fin: number }[] {
  const longueur = distance(mur.a, mur.b);
  const coupes = [0, longueur];
  for (const m of murs) {
    if (m === mur) continue;
    for (const p of [m.a, m.b]) {
      const { d, t } = projeterSurSegment(p, mur.a, mur.b);
      if (d < 0.02) coupes.push(t * longueur);
    }
    const croisement = intersectionSegments(mur.a, mur.b, m.a, m.b);
    if (croisement) coupes.push(croisement.t * longueur);
  }
  coupes.sort((x, y) => x - y);
  const gardes: { debut: number; fin: number }[] = [];
  for (let i = 1; i < coupes.length; i++) {
    const [debut, fin] = [coupes[i - 1], coupes[i]];
    if (fin - debut < 0.01 || !bords(mur, (debut + fin) / 2, pieces).some(Boolean)) continue;
    const dernier = gardes[gardes.length - 1];
    if (dernier && debut - dernier.fin < 0.02) dernier.fin = fin;
    else gardes.push({ debut, fin });
  }
  return gardes;
}

function etageCourant(base: Niveau, index: number, escaliers: Escalier[]): Niveau {
  const id = (s: string) => `${s}+${index}`;
  const pieces = base.pieces.filter(estPorte).map((p): Piece => {
    const commun = { ...p, id: id(p.id) };
    if (p.type === "garage") return { ...commun, nom: "Pièce", type: "autre" };
    return p.type === "circulation" && /^entr[ée]e/i.test(p.nom) ? { ...commun, nom: "Palier" } : commun;
  });

  const murs: Mur[] = [];
  const ouvertures: Ouverture[] = [];
  for (const mur of base.murs) {
    const longueur = distance(mur.a, mur.b);
    const u = unitaire(sous(mur.b, mur.a));
    tronconsPortes(mur, base.murs, pieces).forEach(({ debut, fin }, i) => {
      const long = fin - debut;
      const [gauche, droite] = bords(mur, (debut + fin) / 2, pieces);
      const cote = (p?: Piece) => (p && !p.exterieure ? "interieur" : "exterieur");
      const entier = long > longueur - 0.02;
      const murId = `${id(mur.id)}${i ? `-${i}` : ""}`;
      murs.push({
        ...mur,
        id: murId,
        a: ajoute(mur.a, mul(u, debut)),
        b: ajoute(mur.a, mul(u, fin)),
        coteGauche: entier ? mur.coteGauche : cote(gauche),
        coteDroit: entier ? mur.coteDroit : cote(droite),
      });
      for (const o of base.ouvertures) {
        const centre = o.centreT * longueur;
        if (o.murId !== mur.id || centre < debut || centre > fin) continue;
        const largeurM = Math.min(o.largeurM, long);
        const local = Math.min(long - largeurM / 2, Math.max(largeurM / 2, centre - debut));
        const reprise = { ...o, id: id(o.id), murId, largeurM, centreT: local / long };
        const cotes = bords(mur, centre, pieces);
        const surVide = !cotes[0] || !cotes[1];
        if (o.nature === "fenetre" || !surVide) ouvertures.push(reprise);
        // Un portillon de balcon devient garde-corps plein ; une porte de pièce devient fenêtre.
        else if (cotes.some((p) => p && !p.exterieure)) {
          ouvertures.push({ ...reprise, nature: "fenetre", variante: "standard", allegeM: ALLEGE_M, hauteurM: Math.min(HAUTEUR_FENETRE_M, mur.hauteurM - ALLEGE_M - 0.1), battantCote: undefined, charniere: undefined });
        }
      }
    });
  }

  return {
    id: `etage-${index}`,
    nom: index === 1 ? "1er étage" : `${index}e étage`,
    index,
    elevationM: arrondir(base.elevationM + base.hauteurMursM + EPAISSEUR_PLANCHER_M),
    hauteurMursM: base.hauteurMursM,
    murs,
    ouvertures,
    pieces,
    escaliers: escaliers.map((e) => ({ ...e, id: id(e.id) })),
  };
}

/** Le même escalier, sur la même emprise, monté jusqu'au plancher suivant avec des marches de hauteur normale. */
function monterJusqua(e: Escalier, hauteurM: number): Escalier {
  if (Math.abs(e.hauteurM - hauteurM) < 0.01) return e;
  const n = Math.max(e.volees.length, Math.ceil(hauteurM / CONTREMARCHE_MAX_M - 1e-6));
  const nouveau = (ancien: number) => (ancien >= e.nbContreMarches ? n : Math.round((ancien * n) / e.nbContreMarches));
  return {
    ...e,
    hauteurM,
    nbContreMarches: n,
    volees: e.volees.map((v) => {
      const debut = nouveau(v.premiereContreMarche);
      return { ...v, premiereContreMarche: debut, contreMarches: nouveau(v.premiereContreMarche + v.contreMarches) - debut };
    }),
    paliers: e.paliers.map((p) => ({ ...p, aContreMarche: nouveau(p.aContreMarche) })),
  };
}

/** Le plan avec exactement `nb` niveaux : les plus hauts sont retirés, ou le dernier est répété. */
export function ajusterNiveaux(plan: PlanVectoriel, nb: number): PlanVectoriel {
  const voulu = Math.max(1, Math.round(nb));
  if (plan.niveaux.length === 0 || voulu === plan.niveaux.length) return plan;
  const niveaux = plan.niveaux.slice(0, voulu);
  while (niveaux.length < voulu) {
    const dernier = niveaux[niveaux.length - 1];
    const montants = dernier.escaliers.filter((e) => e.sens === "monte");
    const nouveau = etageCourant(dernier, dernier.index + 1, montants);
    const ecart = arrondir(nouveau.elevationM - dernier.elevationM);
    // Un dernier étage sans escalier reçoit celui du dessous, à la même place.
    const source = montants.length > 0 ? montants : (niveaux[niveaux.length - 2]?.escaliers ?? []).filter((e) => e.sens === "monte").map((e) => ({ ...e, id: `${e.id}+${dernier.index}` }));
    const escaliers = [...dernier.escaliers.filter((e) => e.sens !== "monte"), ...source.map((e) => ({ ...monterJusqua(e, ecart), tremie: true }))];
    niveaux[niveaux.length - 1] = { ...dernier, escaliers };
    niveaux.push(nouveau);
  }
  return { ...plan, niveaux };
}

/** Pièces closes qu'on n'atteint plus depuis l'escalier : leur porte donnait sur une cour. */
function piecesEnclavees(niveau: Niveau, depart: Point): Piece[] {
  const vues = new Set([pieceEn(depart, niveau.pieces)]);
  const liens = niveau.ouvertures
    .filter((o) => o.nature !== "fenetre")
    .map((o) => {
      const mur = niveau.murs.find((m) => m.id === o.murId)!;
      return bords(mur, o.centreT * distance(mur.a, mur.b), niveau.pieces);
    });
  for (let avant = 0; avant < vues.size; ) {
    avant = vues.size;
    for (const [a, b] of liens) if (vues.has(a) !== vues.has(b)) vues.add(a).add(b);
  }
  return niveau.pieces.filter((p) => !p.exterieure && !vues.has(p));
}

/** Ce qu'il faut savoir avant de construire les étages ajoutés à ce plan. */
export function remarquesEtages(plan: PlanVectoriel, nb: number): string[] {
  if (plan.niveaux.length === 0 || nb <= plan.niveaux.length) return [];
  const { niveaux } = ajusterNiveaux(plan, nb);
  const dessous = niveaux[plan.niveaux.length - 1];
  const etage = niveaux[plan.niveaux.length];
  const escalier = dessous.escaliers.find((e) => e.sens === "monte");
  const remarques: string[] = [];
  if (!escalier) remarques.push("Ce plan n'a pas d'escalier : il faut en prévoir un.");
  else {
    if (escalier.volees.some((v) => v.longueurM / v.contreMarches < GIRON_MIN_M)) remarques.push("L'escalier dessiné est trop court pour monter un étage sans être raide : il faut l'agrandir.");
    const centre = mul(escalier.emprise.reduce(ajoute), 1 / escalier.emprise.length);
    const noms = piecesEnclavees(etage, centre).map((p) => `« ${p.nom} »`);
    if (noms.length > 0) remarques.push(`Sans porte à l'étage : ${noms.join(", ")}. Au rez-de-chaussée, on y entre par une cour.`);
  }
  if (nb > 2) remarques.push("Au-delà d'un étage, fondations et poteaux doivent être renforcés : ce surcoût n'est pas compté.");
  return remarques;
}
