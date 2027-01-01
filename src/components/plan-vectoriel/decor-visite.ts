import * as THREE from "three";
import type { TypeEspace } from "@/lib/plan-vectoriel/types";
import { creerMateriaux } from "./vue-3d";

/**
 * Décor de la visite : maison d'Afrique de l'Ouest (chaux et terre, bois sculpté, poutres, terre cuite)
 * aux lignes simples. Tout est dessiné ici, rien à télécharger. Indicatif, comme les meubles : hors devis.
 */

const TERRE = "#C58558";
const CHAUX = "#F9EFDD";
const BRUN = "#4A2D1D";
const ECRU = "#F0E2C6";
const NUIT = "#263C61";
const BOIS = "#7A4828";

/** Netteté des motifs vus de biais, sans quoi ils scintillent en marchant. L'appareil réduit s'il ne suit pas. */
export const FINESSE = 16;

/** Le pinceau, et la taille de la toile en pixels. */
type Dessin = (c: CanvasRenderingContext2D, l: number, h: number) => void;

function texture(l: number, h: number, dessiner: Dessin): THREE.CanvasTexture {
  const toile = document.createElement("canvas");
  [toile.width, toile.height] = [l, h];
  dessiner(toile.getContext("2d")!, l, h);
  const t = new THREE.CanvasTexture(toile);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = FINESSE;
  return t;
}

/** Suite de nombres toujours la même : le décor ne change pas d'une visite à l'autre. */
function hasard(graine: number): () => number {
  let g = graine;
  return () => (g = (g * 16807) % 2147483647) / 2147483647;
}

function polygone(c: CanvasRenderingContext2D, couleur: string, points: [number, number][]) {
  c.fillStyle = couleur;
  c.beginPath();
  points.forEach(([x, y]) => c.lineTo(x, y));
  c.fill();
}
const losange = (c: CanvasRenderingContext2D, couleur: string, x: number, y: number, l: number, h: number) =>
  polygone(c, couleur, [[x - l / 2, y], [x, y - h / 2], [x + l / 2, y], [x, y + h / 2]]);

const MUR_L_M = 1.2;
const MUR_H_M = 3.2;
/** Chaux claire, soubassement en terre et frise peinte. Se répète le long du mur ; au-dessus, la chaux continue. */
function textureMur(): THREE.Texture {
  const t = texture(512, 1024, (c, l, h) => {
    const y = (m: number) => h - (m / MUR_H_M) * h;
    c.fillStyle = CHAUX;
    c.fillRect(0, 0, l, h);
    c.fillStyle = TERRE;
    c.fillRect(0, y(0.9), l, h);
    // Nuages de badigeon, reportés de l'autre côté pour que les bords se raccordent.
    const r = hasard(11);
    for (let i = 0; i < 40; i++) {
      const [x, yy, rayon] = [r() * l, r() * h, 90 + r() * 130];
      const teinte = r() < 0.6 ? "255,252,244" : "214,170,120";
      for (const dx of [-l, 0, l]) {
        const g = c.createRadialGradient(x + dx, yy, 0, x + dx, yy, rayon);
        g.addColorStop(0, `rgba(${teinte},0.05)`);
        g.addColorStop(1, `rgba(${teinte},0)`);
        c.fillStyle = g;
        c.fillRect(x + dx - rayon, yy - rayon, 2 * rayon, 2 * rayon);
      }
    }
    // Frise : triangles tête-bêche entre deux filets.
    const [bas, haut] = [y(0.9), y(1.04)];
    c.fillStyle = ECRU;
    c.fillRect(0, haut, l, bas - haut);
    const pas = l / 8;
    for (let i = 0; i < 8; i++) {
      const x = pas * (i + 0.5);
      polygone(c, BRUN, [[x - pas / 2, bas], [x, haut], [x + pas / 2, bas]]);
      losange(c, TERRE, x, bas - (bas - haut) * 0.36, pas * 0.3, (bas - haut) * 0.42);
    }
    c.fillStyle = BRUN;
    c.fillRect(0, haut - 5, l, 5);
    c.fillRect(0, bas, l, 5);
  });
  t.wrapT = THREE.ClampToEdgeWrapping;
  // Les coordonnées de texture des murs sont en mètres.
  t.repeat.set(1 / MUR_L_M, 1 / MUR_H_M);
  return t;
}

/** Grands carreaux couleur sable, de 60 cm : leurs joints donnent l'échelle et la profondeur d'une pièce vide. */
function textureCarrelage(): THREE.Texture {
  const t = texture(512, 512, (c, l, h) => {
    const r = hasard(5);
    const cote = l / 2;
    for (const x of [0, cote]) {
      for (const y of [0, cote]) {
        const ton = 236 + Math.round(r() * 19);
        c.fillStyle = `rgb(${ton},${ton - 2},${ton - 5})`;
        c.fillRect(x, y, cote, cote);
      }
    }
    c.strokeStyle = "#A08C78";
    c.lineWidth = 4;
    for (const v of [0, cote, h]) {
      c.strokeRect(v, -10, 0, h + 20);
      c.strokeRect(-10, v, l + 20, 0);
    }
  });
  t.repeat.setScalar(1 / 1.2);
  return t;
}

/** Plafond clair porté par des poutres de rônier, une tous les 60 cm. */
function texturePlafond(): THREE.Texture {
  const t = texture(256, 256, (c, l, h) => {
    c.fillStyle = "#FBF2E1";
    c.fillRect(0, 0, l, h);
    const [x0, x1] = [l * 0.39, l * 0.61];
    const ombre = c.createLinearGradient(x0 - 26, 0, x1 + 26, 0);
    ombre.addColorStop(0, "rgba(90,60,35,0)");
    ombre.addColorStop(0.3, "rgba(90,60,35,0.35)");
    ombre.addColorStop(0.7, "rgba(90,60,35,0.35)");
    ombre.addColorStop(1, "rgba(90,60,35,0)");
    c.fillStyle = ombre;
    c.fillRect(x0 - 26, 0, x1 - x0 + 52, h);
    const rond = c.createLinearGradient(x0, 0, x1, 0);
    rond.addColorStop(0, "#4E301D");
    rond.addColorStop(0.45, "#91603A");
    rond.addColorStop(1, "#4E301D");
    c.fillStyle = rond;
    c.fillRect(x0, 0, x1 - x0, h);
  });
  t.repeat.setScalar(1 / 0.6);
  return t;
}

/** Porte en bois sculpté : trois panneaux de losanges et de chevrons, dans un cadre. */
function texturePorte(): THREE.Texture {
  return texture(256, 640, (c, l, h) => {
    c.fillStyle = BOIS;
    c.fillRect(0, 0, l, h);
    const r = hasard(23);
    for (let i = 0; i < 90; i++) {
      c.fillStyle = r() < 0.5 ? "rgba(40,20,8,0.10)" : "rgba(220,160,100,0.07)";
      c.fillRect(r() * l, 0, 1 + r() * 3, h);
    }
    /** Un relief : son ombre en bas à droite, sa lumière en haut à gauche. */
    const relief = (dessin: (couleur: string) => void) => {
      for (const [d, couleur] of [[3, "#3A2012"], [-2, "#BC8453"], [0, "#8E5732"]] as const) {
        c.save();
        c.translate(d, d);
        dessin(couleur);
        c.restore();
      }
    };
    const marge = 26;
    const panneaux = [[26, 190], [216, 424], [450, 614]] as const;
    panneaux.forEach(([haut, bas], k) => {
      c.fillStyle = "#4A2816";
      c.fillRect(marge, haut, l - 2 * marge, bas - haut);
      c.strokeStyle = "#B07A4A";
      c.lineWidth = 2;
      c.strokeRect(marge, haut, l - 2 * marge, bas - haut);
      c.save();
      c.beginPath();
      c.rect(marge + 2, haut + 2, l - 2 * marge - 4, bas - haut - 4);
      c.clip();
      const [cx, cy, large, hauteur] = [l / 2, (haut + bas) / 2, l - 2 * marge, bas - haut];
      if (k === 1) {
        for (const e of [0.94, 0.66, 0.38]) {
          relief((couleur) => losange(c, couleur, cx, cy, large * e, hauteur * e));
          losange(c, "#4A2816", cx, cy, large * (e - 0.12), hauteur * (e - 0.12));
        }
        relief((couleur) => losange(c, couleur, cx, cy, large * 0.16, hauteur * 0.16));
      } else {
        const [pas, rang] = [large / 4, hauteur / 3];
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) relief((couleur) => losange(c, couleur, marge + pas * (i + 0.5), haut + rang * (j + 0.5), pas * 0.8, rang * 0.8));
      }
      c.restore();
    });
  });
}

/** Tapis tissé à la main : grands losanges sur fond écru, bordure en dents. */
export function textureTapis(): THREE.Texture {
  return texture(1024, 680, (c, l, h) => {
    c.fillStyle = "#A8492B";
    c.fillRect(0, 0, l, h);
    c.fillStyle = ECRU;
    c.fillRect(56, 56, l - 112, h - 112);
    for (let i = 0; i < 24; i++) {
      const x = 56 + ((l - 112) * (i + 0.5)) / 24;
      const d = (l - 112) / 48;
      polygone(c, "#A8492B", [[x - d, 56], [x, 86], [x + d, 56]]);
      polygone(c, "#A8492B", [[x - d, h - 56], [x, h - 86], [x + d, h - 56]]);
    }
    const n = 4;
    for (let i = 0; i < n; i++) {
      const x = 80 + ((l - 160) * (i + 0.5)) / n;
      const large = (l - 160) / n;
      losange(c, BRUN, x, h / 2, large * 0.98, 400);
      losange(c, ECRU, x, h / 2, large * 0.8, 326);
      losange(c, i % 2 ? NUIT : "#D0913A", x, h / 2, large * 0.62, 252);
      losange(c, ECRU, x, h / 2, large * 0.32, 130);
      losange(c, "#A8492B", x, h / 2, large * 0.17, 70);
    }
    for (let i = 0; i <= n; i++) {
      const x = 80 + ((l - 160) * i) / n;
      for (const y of [150, h - 150]) losange(c, NUIT, Math.min(l - 110, Math.max(110, x)), y, 54, 54);
    }
    // Rangs de laine.
    c.fillStyle = "rgba(60,30,15,0.07)";
    for (let y = 0; y < h; y += 5) c.fillRect(0, y, l, 2);
  });
}

const SOLS: Partial<Record<TypeEspace, string>> = {
  salon: "#EBDCC2",
  salle_a_manger: "#EBDCC2",
  cuisine: "#EBDCC2",
  circulation: "#EBDCC2",
  chambre: "#E0C09A",
  bureau: "#E0C09A",
  sdb: "#F0E6D3",
  wc: "#F0E6D3",
  rangement: "#EBDCC2",
  autre: "#EBDCC2",
  terrasse: "#C98F66",
};

/** Matières de la visite : celles de la vue extérieure, habillées pour l'intérieur. */
export function materiauxVisite() {
  const m = creerMateriaux();
  const carrelage = textureCarrelage();
  for (const [type, sol] of Object.entries(m.sols)) {
    sol.map = carrelage;
    sol.color.set(SOLS[type as TypeEspace] ?? sol.color);
  }
  m.interieur.map = textureMur();
  m.interieur.color.set("#FFFFFF");
  m.dalle.map = texturePlafond();
  m.dalle.color.set("#FFFFFF");
  m.bois.map = texturePorte();
  m.bois.color.set("#FFFFFF");
  m.chant.color.set(BOIS);
  m.tranche.color.set("#A9693F");
  m.plinthe.color.set("#5A3825");
  m.cadre.color.set("#3A2A20");
  m.escalier.color.set("#D9B48C");
  // Par défaut l'ombre part de la face cachée, au ras des angles : un filet de soleil y passait et tremblait en marchant.
  for (const plein of [m.interieur, m.facade, m.tranche, m.dalle]) plein.shadowSide = THREE.FrontSide;
  return m;
}
