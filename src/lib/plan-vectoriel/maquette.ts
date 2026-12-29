import { decouperMur, emprise, prolongements, rectangleTroncon } from "./decoupe";
import { porteEntree } from "./entree";
import { ajoute, mul, normaleGauche, sous, unitaire } from "./geometrie";
import { axeLargeur, meublerNiveau } from "./meubles";
import { MATIERES, modele } from "./modeles-meubles";
import type { Niveau, PlanVectoriel, Point, TypeEspace } from "./types";

/**
 * La maison en maquette : murs coupés à hauteur de regard, meublée, posée sur son terrain.
 * Un dessin vectoriel calculé depuis le plan. Meubles, clôture et arbres sont un décor, hors devis.
 */

const COUPE_M = 1.45;
const SOL_M = -0.18;
const MARGE_DEFAUT_M = 3;
const MARGE_MAX_M = 7;
const [CA, SA] = [Math.cos((32 * Math.PI) / 180), Math.sin((32 * Math.PI) / 180)];
const [CE, SE] = [Math.cos((52 * Math.PI) / 180), Math.sin((52 * Math.PI) / 180)];
/** Au sol, de la maison vers celui qui regarde. */
const REGARD: Point = { x: SA, y: CA };
const LUMIERE: Point = { x: -0.86, y: 0.5 };
/** Ombre portée au sol, par mètre de hauteur. */
const OMBRE: Point = { x: 0.95, y: -0.12 };

const MUR = "#fbf7ef";
const CLOTURE = "#f4efe4";
const DALLE = "#d8d0c0";
const VERRE = "#8cc4dc";
const PORTE = "#9a6b45";
/** La porte du logo. */
const PORTE_ENTREE = "#d84f86";
const MARCHE = "#e9e4da";
const GAZON = "#9cc26f";
const ALLEE = "#e6dcc6";
const [VERT, VERT_CLAIR, BOUGAINVILLIER] = ["#5d9a4b", "#6fab52", "#d84f86"];
const SOLS: Partial<Record<TypeEspace, string>> = {
  salon: "#d9b88c",
  salle_a_manger: "#d9b88c",
  chambre: "#e3c9a2",
  bureau: "#e3c9a2",
  cuisine: "#dfe5e2",
  sdb: "#b9d6da",
  wc: "#b9d6da",
  cour: "#c9c2b4",
  terrasse: "#cfc7b8",
  garage: "#c7c4be",
};
const SOL_DEFAUT = "#eadfcb";

type Ecran = readonly [number, number];

/** Volume droit : une base convexe, un bas et un haut. */
interface Prisme {
  base: Point[];
  bas: number;
  haut: number;
  couleur: string;
  opacite?: number;
  mur?: boolean;
}

function ombrer(hex: string, k: number): string {
  const voie = (i: number) => Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, "0");
  return `#${voie(1)}${voie(3)}${voie(5)}`;
}

/** Sommets rangés dans le même sens : la normale (dy, -dx) de chaque côté sort du volume. */
function orienter(base: Point[]): Point[] {
  const aire = base.reduce((t, p, i) => {
    const q = base[(i + 1) % base.length];
    return t + p.x * q.y - q.x * p.y;
  }, 0);
  return aire > 0 ? base : [...base].reverse();
}

const rectangle = (x0: number, y0: number, x1: number, y1: number): Point[] =>
  orienter([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]);

function enveloppe(points: Ecran[]): Ecran[] {
  const tries = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const demi = (liste: Ecran[]) => {
    const r: Ecran[] = [];
    for (const p of liste) {
      while (r.length > 1) {
        const [o, u] = [r[r.length - 2], r[r.length - 1]];
        if ((u[0] - o[0]) * (p[1] - o[1]) - (u[1] - o[1]) * (p[0] - o[0]) > 0) break;
        r.pop();
      }
      r.push(p);
    }
    return r.slice(0, -1);
  };
  return [...demi(tries), ...demi([...tries].reverse())];
}

/** Bande libre autour de la maison pour que le terrain ait la surface annoncée ; sa forme est supposée. */
export function margeTerrain(largeurM: number, profondeurM: number, terrainM2?: number): number {
  if (!terrainM2) return MARGE_DEFAUT_M;
  const s = largeurM + profondeurM;
  const marge = (-s + Math.sqrt(Math.max(0, s * s - 4 * (largeurM * profondeurM - terrainM2)))) / 4;
  return Math.min(MARGE_MAX_M, Math.max(0.4, marge));
}

/** `ferme` : un niveau sous un autre, murs entiers et sans rien dedans. */
function volumes(niveau: Niveau, idEntree?: string, ferme = false): Prisme[] {
  const coupe = ferme ? niveau.hauteurMursM : COUPE_M;
  const prismes: Prisme[] = [];
  const ajouter = (base: Point[], bas: number, haut: number, reste: Pick<Prisme, "couleur" | "opacite" | "mur">) => {
    const h = Math.min(haut, coupe);
    if (h - bas > 0.004) prismes.push({ base: orienter(base), bas, haut: h, ...reste });
  };

  const ext = prolongements(niveau);
  for (const mur of niveau.murs) {
    const { pleins, baies } = decouperMur(mur, niveau.ouvertures, ext.get(mur.id) ?? { a: 0, b: 0 }, coupe);
    for (const t of pleins) ajouter(rectangleTroncon(mur, t.debut, t.fin), t.bas, t.haut, { couleur: MUR, mur: true });
    for (const { ouverture: o, debut, fin } of baies) {
      if (o.nature === "fenetre") ajouter(rectangleTroncon({ ...mur, epaisseurM: 0.06 }, debut, fin), o.allegeM, o.allegeM + o.hauteurM, { couleur: VERRE, opacite: ferme ? undefined : 0.55 });
      else if (o.nature === "porte") {
        const coulissante = o.variante === "sliding";
        const couleur = o.id === idEntree ? PORTE_ENTREE : coulissante ? VERRE : PORTE;
        if (ferme || coulissante || o.id === idEntree) {
          ajouter(rectangleTroncon({ ...mur, epaisseurM: 0.06 }, debut, fin), 0, o.hauteurM, { couleur, opacite: coulissante && !ferme ? 0.55 : undefined });
          continue;
        }
        // Battants ouverts à angle droit, comme sur le plan coté.
        const u = unitaire(sous(mur.b, mur.a));
        const n = mul(normaleGauche(u), o.battantCote === "droite" ? -1 : 1);
        const battant = (abscisse: number, sens: number, longueur: number) => {
          const h = ajoute(ajoute(mur.a, mul(u, abscisse)), mul(n, mur.epaisseurM / 2));
          const [bout, epais] = [mul(n, longueur), mul(u, sens * 0.05)];
          ajouter([h, ajoute(h, bout), ajoute(ajoute(h, bout), epais), ajoute(h, epais)], 0, o.hauteurM, { couleur });
        };
        const l = fin - debut;
        if (o.variante === "double" || o.variante === "french") {
          battant(debut, 1, l / 2);
          battant(fin, -1, l / 2);
        } else if (o.charniere === "b") battant(fin, -1, l);
        else battant(debut, 1, l);
      }
    }
  }
  if (ferme) return prismes;

  for (const e of niveau.escaliers) {
    if (e.sens !== "monte") continue;
    const h = e.hauteurM / e.nbContreMarches;
    for (const v of e.volees) {
      const giron = v.longueurM / v.contreMarches;
      const cote = { x: (-v.direction.y * v.largeurM) / 2, y: (v.direction.x * v.largeurM) / 2 };
      for (let i = 0; i < v.contreMarches; i++) {
        const a = { x: v.depart.x + v.direction.x * giron * i, y: v.depart.y + v.direction.y * giron * i };
        const b = { x: a.x + v.direction.x * giron, y: a.y + v.direction.y * giron };
        const marche = [{ x: a.x + cote.x, y: a.y + cote.y }, { x: b.x + cote.x, y: b.y + cote.y }, { x: b.x - cote.x, y: b.y - cote.y }, { x: a.x - cote.x, y: a.y - cote.y }];
        ajouter(marche, 0, (v.premiereContreMarche + i + 1) * h, { couleur: MARCHE });
      }
    }
    for (const p of e.paliers) ajouter(p.contour, 0, p.aContreMarche * h, { couleur: MARCHE });
  }

  for (const meuble of meublerNiveau(niveau)) {
    const u = axeLargeur(meuble.face);
    for (const { forme, matiere, c, t } of modele(meuble)) {
      // Poignées et robinets : invisibles à cette échelle, ils alourdiraient le dessin.
      if (Math.max(...t) < 0.16 || t[0] * t[2] < 0.002) continue;
      const point = (x: number, z: number): Point => ({
        x: meuble.centre.x + u.x * (c[0] + x) + meuble.face.x * (c[2] + z),
        y: meuble.centre.y + u.y * (c[0] + x) + meuble.face.y * (c[2] + z),
      });
      const [l, p] = [t[0] / 2, t[2] / 2];
      const base =
        forme === "rond" || forme === "boule"
          ? Array.from({ length: 8 }, (_, i) => point(l * Math.cos((i * Math.PI) / 4), p * Math.sin((i * Math.PI) / 4)))
          : [point(-l, -p), point(l, -p), point(l, p), point(-l, p)];
      ajouter(base, Math.max(0, c[1] - t[1] / 2), c[1] + t[1] / 2, { couleur: MATIERES[matiere].color, opacite: matiere === "verre" ? 0.45 : undefined });
    }
  }
  return prismes;
}

/** -1 si `a` se dessine avant `b`, 1 après, 0 si aucun plan ne les sépare. */
function comparer(a: Prisme, b: Prisme): -1 | 0 | 1 {
  if (a.haut <= b.bas + 1e-3) return -1;
  if (b.haut <= a.bas + 1e-3) return 1;
  for (const [un, autre, sens] of [[a, b, 1], [b, a, -1]] as const) {
    for (let i = 0; i < un.base.length; i++) {
      const p = un.base[i];
      const q = un.base[(i + 1) % un.base.length];
      const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const n = { x: (q.y - p.y) / l, y: (p.x - q.x) / l };
      const face = n.x * REGARD.x + n.y * REGARD.y;
      if (Math.abs(face) < 0.02 || !autre.base.every((t) => (t.x - p.x) * n.x + (t.y - p.y) * n.y > -0.012)) continue;
      return face * sens > 0 ? -1 : 1;
    }
  }
  return 0;
}

/** Du fond vers l'avant, pour que chaque volume cache ceux de derrière. */
function ordonner(prismes: Prisme[], ecran: (p: Point, z: number) => Ecran): Prisme[] {
  const infos = prismes.map((p) => {
    const points = p.base.flatMap((s) => [ecran(s, p.bas), ecran(s, p.haut)]);
    const [xs, ys] = [points.map((q) => q[0]), points.map((q) => q[1])];
    return {
      cadre: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
      profondeur: p.base.reduce((t, q) => t + q.x * REGARD.x + q.y * REGARD.y, 0) / p.base.length,
      suivants: [] as number[],
      attend: 0,
    };
  });
  for (let i = 0; i < prismes.length; i++) {
    for (let j = i + 1; j < prismes.length; j++) {
      const [c, d] = [infos[i].cadre, infos[j].cadre];
      if (c[0] >= d[2] || d[0] >= c[2] || c[1] >= d[3] || d[1] >= c[3]) continue;
      const ordre = comparer(prismes[i], prismes[j]) || (infos[i].profondeur < infos[j].profondeur ? -1 : 1);
      const [avant, apres] = ordre < 0 ? [i, j] : [j, i];
      infos[avant].suivants.push(apres);
      infos[apres].attend++;
    }
  }
  const reste = new Set(prismes.keys());
  const suite: Prisme[] = [];
  while (reste.size > 0) {
    let choix = -1;
    for (const i of reste) {
      if (choix < 0) choix = i;
      const [a, b] = [infos[i], infos[choix]];
      const pret = Number(a.attend <= 0) - Number(b.attend <= 0);
      // Volumes enchevêtrés : à défaut d'un volume libre, on prend le plus éloigné.
      if (pret > 0 || (pret === 0 && a.profondeur < b.profondeur)) choix = i;
    }
    reste.delete(choix);
    suite.push(prismes[choix]);
    for (const s of infos[choix].suivants) infos[s].attend--;
  }
  return suite;
}

/** Document SVG complet, fond transparent : la maison jusqu'au niveau demandé, celui-ci ouvert. Par défaut, le plus haut. */
export function dessinerMaquette(plan: PlanVectoriel, { indexNiveau = plan.niveaux.length - 1, terrainM2 }: { indexNiveau?: number; terrainM2?: number } = {}): string | null {
  const niveau = plan.niveaux[indexNiveau];
  if (!niveau?.murs.length) return null;
  const rdc = plan.niveaux[0];
  const b = emprise(rdc.murs.length ? rdc : niveau);
  const centre = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  const ecran = (p: Point, z = 0): Ecran => {
    const [x, y] = [p.x - centre.x, p.y - centre.y];
    return [x * CA - y * SA, (x * SA + y * CA) * SE - z * CE];
  };

  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const inclure = ([x, y]: Ecran) => {
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  };
  // Le dessin est en centimètres : des nombres entiers suffisent.
  const cm = (v: number) => Math.round(v * 100);
  const suite = (points: Ecran[]) => points.map(([x, y]) => `${cm(x)},${cm(y)}`).join(" ");
  const polygone = (points: Ecran[], couleur: string, opacite?: number) => {
    points.forEach(inclure);
    return `<polygon points="${suite(points)}" fill="${couleur}"${opacite ? ` fill-opacity="${opacite}"` : ` stroke="${couleur}"`}/>`;
  };
  const cotes = (p: Prisme, e = ecran) =>
    p.base
      .map((q, i) => {
        const r = p.base[(i + 1) % p.base.length];
        const l = Math.hypot(r.x - q.x, r.y - q.y) || 1;
        const n = { x: (r.y - q.y) / l, y: (q.x - r.x) / l };
        if (n.x * REGARD.x + n.y * REGARD.y <= 0.01) return "";
        const clarte = 0.87 + 0.12 * (n.x * LUMIERE.x + n.y * LUMIERE.y);
        return polygone([e(q, p.bas), e(r, p.bas), e(r, p.haut), e(q, p.haut)], ombrer(p.couleur, clarte), p.opacite);
      })
      .join("");
  const dessus = (p: Prisme, e = ecran) => polygone(p.base.map((q) => e(q, p.haut)), p.mur ? "#ffffff" : p.couleur, p.opacite);
  const volume = (p: Prisme) => cotes(p) + dessus(p);
  const ombre = (base: Point[], h: number, e = ecran) => enveloppe([...base.map((p) => e(p)), ...base.map((p) => e({ x: p.x + OMBRE.x * h, y: p.y + OMBRE.y * h }))]);

  const entree = porteEntree(plan);
  // L'allée mène à la porte d'entrée quand elle est en façade ; sans elle, pas d'allée vers un mur.
  const enFacade = entree !== null && entree.dehors.y > 0.7;
  let fond = "";
  let devant = "";
  {
    const m = margeTerrain(b.maxX - b.minX, b.maxY - b.minY, terrainM2);
    const g = { x0: b.minX - m, y0: b.minY - m, x1: b.maxX + m, y1: b.maxY + m };
    const cloture = (xa: number, ya: number, xb: number, yb: number) => volume({ base: rectangle(xa, ya, xb, yb), bas: SOL_M, haut: 0.75, couleur: CLOTURE });
    const e = 0.15;
    fond += polygone(rectangle(g.x0, g.y0, g.x1, g.y1).map((p) => ecran(p, SOL_M)), GAZON);
    const xPortail = Math.min(g.x1 - 1.4, Math.max(g.x0 + 1.4, enFacade ? entree.centre.x : centre.x));
    if (enFacade) {
      fond += polygone(rectangle(xPortail - 1, entree.centre.y, xPortail + 1, g.y1).map((p) => ecran(p, SOL_M)), ALLEE);
      if (m >= 1.2) {
        // Écrit à plat sur l'allée, dans la perspective du sol.
        const [x, y] = ecran({ x: xPortail, y: b.maxY + 0.25 + m / 2 }, SOL_M);
        const plat = [CA, SA * SE, -SA, CA * SE].map((v) => v.toFixed(4)).join(" ");
        fond += `<text transform="matrix(${plat} ${cm(x)} ${cm(y)})" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="56" fill="#6b5232">Entrée</text>`;
      }
    }
    fond += cloture(g.x0, g.y0, g.x1, g.y0 + e) + cloture(g.x0, g.y0, g.x0 + e, g.y1);
    if (m >= 1.4) {
      const taille = Math.min(1.3, m * 0.42);
      const arbre = (x: number, y: number, k: number, couleur: string) => {
        const [px, py] = ecran({ x, y }, SOL_M);
        const r = taille * k;
        const cime = py - r * 1.9;
        inclure([px - r, cime - r]);
        inclure([px + r, py]);
        const boule = (dx: number, dy: number, rayon: number, c: string) => `<circle cx="${cm(px + dx * r)}" cy="${cm(cime + dy * r)}" r="${cm(rayon * r)}" fill="${c}"/>`;
        return (
          `<ellipse cx="${cm(px + r / 2)}" cy="${cm(py + r * 0.12)}" rx="${cm(r * 1.05)}" ry="${cm(r * 0.6)}" fill="#1d3a1a" opacity=".22"/>` +
          `<path d="M${cm(px)} ${cm(py)}V${cm(cime)}" stroke="#7b5a3c" stroke-width="${cm(r * 0.2)}"/>` +
          boule(0, 0, 1, ombrer(couleur, 0.82)) + boule(-0.2, -0.18, 0.78, couleur) + boule(-0.36, -0.36, 0.4, ombrer(couleur, 1.14))
        );
      };
      const d = m / 2;
      fond += arbre(g.x0 + d, g.y0 + d, 1, VERT) + arbre(centre.x + 1, g.y0 + d, 0.8, VERT_CLAIR) + arbre(g.x1 - d, g.y0 + d, 1, VERT) + arbre(g.x0 + d, centre.y + 1, 0.78, BOUGAINVILLIER);
      devant += arbre(g.x1 - d, centre.y + 3, 0.62, VERT_CLAIR) + arbre(g.x0 + d, g.y1 - d, 0.66, VERT) + arbre(g.x1 - d, g.y1 - d, 0.7, BOUGAINVILLIER);
    }
    devant += cloture(g.x1 - e, g.y0, g.x1, g.y1) + cloture(g.x0, g.y1 - e, xPortail - 1.2, g.y1) + cloture(xPortail + 1.2, g.y1 - e, g.x1, g.y1);
  }

  const dalle = rectangle(b.minX - 0.25, b.minY - 0.25, b.maxX + 0.25, b.maxY + 0.25);
  const altitude = (n: Niveau) => n.elevationM - rdc.elevationM;
  const auSol = ombre(dalle, 1.9 + altitude(niveau));
  auSol.forEach(inclure);
  fond += `<polygon points="${suite(auSol)}" fill="#14210f" opacity=".2"/>`;
  fond += cotes({ base: dalle, bas: SOL_M, haut: 0, couleur: DALLE }) + polygone(dalle.map((p) => ecran(p)), DALLE);

  // De bas en haut : ce qui est au-dessus cache toujours ce qui est dessous.
  let maison = "";
  for (const n of plan.niveaux.slice(0, indexNiveau)) {
    const e = (p: Point, z = 0) => ecran(p, z + altitude(n));
    const dessusN = plan.niveaux[n.index + 1];
    for (const p of n.pieces) maison += polygone(p.contour.map((q) => e(q)), SOLS[p.type] ?? SOL_DEFAUT);
    maison += ordonner(volumes(n, entree?.ouverture.id, true), e).map((p) => cotes(p, e) + dessus(p, e)).join("");
    const planchers = [...n.pieces.filter((p) => !p.exterieure), ...dessusN.pieces].map((p): Prisme => ({
      base: orienter(p.contour),
      bas: n.hauteurMursM,
      haut: dessusN.elevationM - n.elevationM,
      couleur: DALLE,
    }));
    maison += planchers.map((p) => cotes(p, e)).join("") + planchers.map((p) => dessus(p, e)).join("");
  }

  const e = (p: Point, z = 0) => ecran(p, z + altitude(niveau));
  const prismes = volumes(niveau, entree?.ouverture.id);
  const coupes = (p: Prisme) => Boolean(p.mur) && p.haut >= COUPE_M - 1e-6;
  for (const p of niveau.pieces) maison += polygone(p.contour.map((q) => e(q)), SOLS[p.type] ?? SOL_DEFAUT);
  const ombres = prismes.filter((p) => p.mur).map((p) => `<polygon points="${suite(ombre(p.base, p.haut, e))}"/>`).join("");
  // Les ombres des murs restent sur le plancher : au rez-de-chaussée, la dalle ; plus haut, les pièces.
  const sols = indexNiveau === 0 ? [dalle] : niveau.pieces.map((p) => p.contour);
  const decoupe = sols.map((s) => `<polygon points="${suite(s.map((p) => e(p)))}"/>`).join("");
  maison += `<clipPath id="dalle">${decoupe}</clipPath><g clip-path="url(#dalle)" fill="#2a1d10" opacity=".16">${ombres}</g>`;
  maison += ordonner(prismes, e).map((p) => cotes(p, e) + (coupes(p) ? "" : dessus(p, e))).join("");
  // Rien ne dépasse la coupe : dessinés en dernier, les dessus de murs ferment tous les raccords.
  const tranches = prismes.filter(coupes).map((p) => dessus(p, e)).join("");

  const [l, h] = [cm(x1 - x0) + 20, cm(y1 - y0) + 20];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" viewBox="${cm(x0) - 10} ${cm(y0) - 10} ${l} ${h}">${fond}${maison}${tranches}${devant}</svg>`;
}
