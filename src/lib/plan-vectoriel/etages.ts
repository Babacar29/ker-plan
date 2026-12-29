import type { Escalier, Mur, Niveau, Ouverture, Piece, PlanVectoriel, Point } from "./types";
import { LIBELLE_TYPE, USAGES, type UsagesPieces } from "./types-espace";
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

/** Pièces dont on peut changer l'usage : celles des étages, hors balcons. */
export const piecesModifiables = (n: Niveau): Piece[] => (n.index === 0 ? [] : n.pieces.filter((p) => !p.exterieure && USAGES.some((u) => u === p.type)));

/** Change l'usage de pièces d'étage, et leur nom avec. Identifiants et usages inconnus sont ignorés. */
export function appliquerUsages(plan: PlanVectoriel, usages: UsagesPieces | undefined): PlanVectoriel {
  if (!usages) return plan;
  const niveaux = plan.niveaux.map((n) => {
    const choix = new Map(
      piecesModifiables(n)
        .map((p) => [p.id, Object.hasOwn(usages, p.id) ? USAGES.find((u) => u === usages[p.id]) : undefined] as const)
        .filter(([id, u]) => u && u !== n.pieces.find((p) => p.id === id)!.type),
    );
    if (choix.size === 0) return n;
    const faites = n.pieces.filter((p) => !choix.has(p.id));
    const pieces = n.pieces.map((p): Piece => {
      const type = choix.get(p.id);
      if (!type) return p;
      const base = type === "autre" ? "Pièce" : type === "circulation" ? "Palier" : LIBELLE_TYPE[type];
      const semblables = faites.filter((f) => f.type === type).length;
      let numero = semblables + 1;
      while (faites.some((f) => f.nom === `${base} ${numero}`)) numero++;
      const changee: Piece = { ...p, type, nom: semblables > 0 ? `${base} ${numero}` : base, usageChoisi: true };
      faites.push(changee);
      return changee;
    });
    return { ...n, pieces };
  });
  return { ...plan, niveaux };
}

/** Les usages déjà choisis dans un plan enregistré. */
export function usagesChoisis(plan: PlanVectoriel): UsagesPieces {
  return Object.fromEntries(plan.niveaux.flatMap((n) => piecesModifiables(n).filter((p) => p.usageChoisi).map((p) => [p.id, p.type]))) as UsagesPieces;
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
export function remarquesEtages(plan: PlanVectoriel, nb: number, usages?: UsagesPieces): string[] {
  if (plan.niveaux.length === 0 || nb <= plan.niveaux.length) return [];
  const { niveaux } = appliquerUsages(ajusterNiveaux(plan, nb), usages);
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
