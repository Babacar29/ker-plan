"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Meuble } from "@/lib/plan-vectoriel/meubles";

/** Teintes sobres : le regard doit rester sur la pièce. */
const MATIERES = {
  bois: { color: "#A97C50", roughness: 0.6 },
  boisClair: { color: "#CDAF86", roughness: 0.65 },
  blanc: { color: "#F4F2EE", roughness: 0.5 },
  ceramique: { color: "#FBFBFA", roughness: 0.2 },
  tissu: { color: "#6F7F8C", roughness: 1 },
  coussin: { color: "#C98A5B", roughness: 1 },
  linge: { color: "#EDE7DC", roughness: 1 },
  couverture: { color: "#7F93A3", roughness: 1 },
  tapis: { color: "#D8C7AE", roughness: 1 },
  pierre: { color: "#57534E", roughness: 0.35 },
  metal: { color: "#CDD1D4", roughness: 0.35, metalness: 0.15 },
  noir: { color: "#1E2124", roughness: 0.35 },
  feuille: { color: "#4F7A4A", roughness: 0.9 },
  terre: { color: "#B5653F", roughness: 0.9 },
  verre: { color: "#CFE3EA", roughness: 0.05, transparent: true, opacity: 0.35 },
} satisfies Record<string, THREE.MeshStandardMaterialParameters>;
type Matiere = keyof typeof MATIERES;
type Forme = "boite" | "doux" | "rond" | "boule";
type Triplet = [number, number, number];
/** Un volume : centre et taille en mètres. Repère du meuble : x largeur, y haut, z vers l'avant (dos au mur en -z). */
interface Volume {
  forme: Forme;
  matiere: Matiere;
  c: Triplet;
  t: Triplet;
}

const v = (matiere: Matiere, c: Triplet, t: Triplet, forme: Forme = "boite"): Volume => ({ forme, matiere, c, t });

/** Quatre pieds aux coins. */
function pieds(l: number, p: number, h: number, matiere: Matiere, x0 = 0, z0 = 0): Volume[] {
  return [-1, 1].flatMap((a) => [-1, 1].map((b) => v(matiere, [x0 + a * (l / 2 - 0.04), h / 2, z0 + b * (p / 2 - 0.04)], [0.05, h, 0.05])));
}

/** `dos` : côté du dossier, +1 vers l'avant du meuble. */
function chaise(x: number, z: number, dos: 1 | -1): Volume[] {
  return [
    ...pieds(0.42, 0.42, 0.44, "bois", x, z),
    v("linge", [x, 0.46, z], [0.44, 0.05, 0.44], "doux"),
    v("bois", [x, 0.7, z + dos * 0.2], [0.42, 0.42, 0.04]),
  ];
}

/** Façades de portes ou de tiroirs, avec leur poignée. */
function facades(n: number, l: number, bas: number, haut: number, z: number, matiere: Matiere): Volume[] {
  const pas = l / n;
  return Array.from({ length: n }, (_, i) => -l / 2 + pas * (i + 0.5)).flatMap((x, i) => [
    v(matiere, [x, (bas + haut) / 2, z], [pas - 0.012, haut - bas - 0.012, 0.02]),
    v("metal", [x + (i % 2 ? -1 : 1) * (pas / 2 - 0.05), bas + (haut - bas) * 0.55, z + 0.018], [0.014, 0.14, 0.014]),
  ]);
}

function assise(l: number, p: number, places: number): Volume[] {
  const siege = (l - 0.36) / places;
  const xs = Array.from({ length: places }, (_, i) => -l / 2 + 0.18 + siege * (i + 0.5));
  return [
    v("tissu", [0, 0.21, 0], [l, 0.26, p - 0.04], "doux"),
    v("tissu", [0, 0.5, -p / 2 + 0.12], [l, 0.6, 0.22], "doux"),
    ...[-1, 1].map((c) => v("tissu", [c * (l / 2 - 0.09), 0.38, 0], [0.18, 0.46, p - 0.02], "doux")),
    ...xs.map((x) => v("tissu", [x, 0.4, 0.09], [siege - 0.01, 0.16, p - 0.28], "doux")),
    ...xs.map((x) => v("tissu", [x, 0.62, -p / 2 + 0.28], [siege - 0.03, 0.36, 0.16], "doux")),
  ];
}

function modele({ type, largeurM: l, profondeurM: p, hauteurM: h }: Meuble): Volume[] {
  const [ar, av] = [-p / 2, p / 2];
  switch (type) {
    case "lit": {
      const oreiller = l > 1.2 ? [-l / 4, l / 4] : [0];
      return [
        v("bois", [0, h / 2, ar + 0.03], [l, h, 0.06]),
        v("bois", [0, 0.2, 0.03], [l, 0.2, p - 0.06]),
        v("linge", [0, 0.41, 0.03], [l - 0.08, 0.22, p - 0.16], "doux"),
        v("couverture", [0, 0.44, 0.34], [l + 0.03, 0.26, p - 0.66], "doux"),
        ...oreiller.map((x) => v("blanc", [x, 0.57, ar + 0.34], [Math.min(0.65, l * 0.42), 0.14, 0.42], "doux")),
      ];
    }
    case "chevet":
      return [
        v("bois", [0, h / 2, 0], [l, h, p - 0.04]),
        ...facades(1, l, 0.06, h - 0.03, av - 0.02, "boisClair"),
        v("metal", [0, h + 0.11, 0], [0.03, 0.22, 0.03], "rond"),
        v("linge", [0, h + 0.28, 0], [0.22, 0.17, 0.22], "rond"),
      ];
    case "armoire":
      return [v("boisClair", [0, h / 2, -0.01], [l, h, p - 0.04]), ...facades(Math.max(2, Math.round(l / 0.5)), l, 0.08, h - 0.03, av - 0.02, "blanc")];
    case "commode":
      return [
        v("bois", [0, h / 2, -0.01], [l, h, p - 0.04]),
        ...[0, 1, 2].flatMap((i) => [
          v("boisClair", [0, 0.17 + i * 0.235, av - 0.02], [l - 0.05, 0.22, 0.02]),
          v("metal", [0, 0.17 + i * 0.235, av - 0.004], [0.2, 0.014, 0.014]),
        ]),
        v("terre", [l * 0.3, h + 0.1, 0], [0.12, 0.2, 0.12], "rond"),
      ];
    case "canape":
      return [
        ...assise(l, p, l > 2 ? 3 : 2),
        ...[-1, 1].map((c) => v("coussin", [c * (l / 2 - 0.4), 0.62, ar + 0.42], [0.4, 0.38, 0.13], "doux")),
      ];
    case "fauteuil":
      return assise(l, p, 1);
    case "table-basse":
      return [v("bois", [0, h - 0.02, 0], [l, 0.04, p]), v("boisClair", [0, 0.14, 0], [l - 0.12, 0.02, p - 0.1]), ...pieds(l, p, h - 0.04, "noir")];
    case "tapis":
      return [v("tapis", [0, 0.008, 0], [l, 0.016, p])];
    case "television":
      return [
        v("boisClair", [0, 0.24, 0], [l, 0.36, p]),
        ...facades(3, l - 0.02, 0.08, 0.4, av, "blanc"),
        v("noir", [0, 0.86, ar + 0.1], [l * 0.78, l * 0.44, 0.04]),
        v("noir", [0, 0.44, ar + 0.12], [0.4, 0.03, 0.18]),
      ];
    case "table-repas": {
      const plateau = p - 1;
      const n = l > 1.6 ? 3 : 2;
      const xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * (l / n));
      return [
        v("bois", [0, 0.74, 0], [l, 0.04, plateau]),
        ...pieds(l - 0.06, plateau - 0.06, 0.72, "bois"),
        ...xs.flatMap((x) => [...chaise(x, -(plateau / 2 + 0.18), -1), ...chaise(x, plateau / 2 + 0.18, 1)]),
        v("terre", [0, 0.8, 0], [0.26, 0.08, 0.26], "rond"),
      ];
    }
    case "plan-de-travail": {
      const n = Math.round(l / 0.6);
      const [evier, feux] = [-l / 4, l / 4];
      return [
        v("blanc", [0, 0.48, -0.02], [l, 0.76, p - 0.08]),
        v("noir", [0, 0.05, -0.05], [l, 0.1, p - 0.12]),
        ...facades(n, l, 0.12, 0.85, av - 0.04, "blanc"),
        v("pierre", [0, 0.88, 0], [l, 0.04, p]),
        v("metal", [evier, 0.902, 0.02], [0.6, 0.01, 0.42]),
        v("noir", [evier, 0.908, 0.02], [0.5, 0.006, 0.34]),
        v("metal", [evier, 1.04, ar + 0.08], [0.025, 0.28, 0.025], "rond"),
        v("metal", [evier, 1.17, ar + 0.17], [0.022, 0.022, 0.2]),
        v("noir", [feux, 0.905, 0], [0.58, 0.012, 0.5]),
        ...[-1, 1].flatMap((a) => [-1, 1].map((b) => v("metal", [feux + a * 0.14, 0.916, b * 0.12], [0.17, 0.012, 0.17], "rond"))),
        ...(h > 1
          ? [v("blanc", [0, 1.85, ar + 0.17], [l, 0.7, 0.32]), ...facades(n, l, 1.51, 2.19, ar + 0.34, "blanc")]
          : []),
      ];
    }
    case "refrigerateur":
      return [
        v("metal", [0, h / 2, -0.02], [l, h, p - 0.05]),
        v("metal", [0, 0.57, av - 0.03], [l - 0.01, 1.1, 0.03]),
        v("metal", [0, 1.47, av - 0.03], [l - 0.01, 0.64, 0.03]),
        ...[0.85, 1.35].map((y) => v("noir", [-l / 2 + 0.07, y, av], [0.02, 0.3, 0.02])),
      ];
    case "douche":
      return [
        v("ceramique", [0, 0.04, 0], [l, 0.08, p]),
        v("noir", [0, 0.083, 0], [0.12, 0.006, 0.12], "rond"),
        v("verre", [0, 1.08, av - 0.01], [l, 2, 0.012]),
        v("metal", [0, 1.15, ar + 0.05], [0.025, 1.9, 0.025], "rond"),
        v("metal", [0, 2.09, ar + 0.15], [0.02, 0.02, 0.22]),
        v("metal", [0, 2.07, ar + 0.26], [0.22, 0.02, 0.22], "rond"),
      ];
    case "wc":
      return [
        v("ceramique", [0, 0.6, ar + 0.09], [l - 0.02, 0.4, 0.18], "doux"),
        v("ceramique", [0, 0.2, 0.02], [0.24, 0.4, p - 0.28], "doux"),
        v("ceramique", [0, 0.39, 0.09], [l - 0.04, 0.09, p - 0.2], "rond"),
        v("blanc", [0, 0.445, 0.09], [l - 0.03, 0.025, p - 0.19], "rond"),
      ];
    case "lavabo":
      return [
        v("boisClair", [0, 0.5, -0.02], [l - 0.04, 0.6, p - 0.06]),
        v("ceramique", [0, 0.85, 0], [l, 0.1, p]),
        v("metal", [0, 0.902, 0.03], [l * 0.6, 0.006, p * 0.55], "rond"),
        v("metal", [0, 0.98, ar + 0.06], [0.025, 0.16, 0.025], "rond"),
        v("metal", [0, 1.05, ar + 0.11], [0.02, 0.02, 0.12]),
      ];
    case "bureau": {
      const plateau = 0.65;
      const z = ar + plateau / 2;
      return [
        v("bois", [0, h - 0.02, z], [l, 0.04, plateau]),
        ...pieds(l, plateau, h - 0.04, "noir", 0, z),
        v("noir", [0, h + 0.27, ar + 0.16], [0.6, 0.34, 0.025]),
        v("noir", [0, h + 0.05, ar + 0.17], [0.05, 0.1, 0.05]),
        ...chaise(0, av - 0.3, 1),
      ];
    }
    case "etagere": {
      const livres: Matiere[] = ["couverture", "coussin", "linge", "feuille", "bois"];
      return [
        ...[-1, 1].map((c) => v("bois", [c * (l / 2 - 0.015), h / 2, 0], [0.03, h, p])),
        v("bois", [0, h / 2, ar + 0.01], [l, h, 0.02]),
        ...[0, 1, 2, 3, 4, 5].map((i) => v("bois", [0, 0.05 + (i * (h - 0.07)) / 5, 0], [l, 0.03, p])),
        ...[1, 2, 3, 4].flatMap((i) => livres.map((c, k) => v(c, [-l / 2 + 0.1 + k * 0.07 + (i % 2) * (l - 0.55), 0.065 + (i * (h - 0.07)) / 5 + 0.12, -0.02], [0.05, 0.24, 0.2]))),
      ];
    }
    case "console":
      return [v("bois", [0, h - 0.02, 0], [l, 0.04, p]), ...pieds(l, p, h - 0.04, "noir"), v("terre", [l * 0.28, h + 0.13, 0], [0.14, 0.26, 0.14], "rond")];
    case "plante":
      return [
        v("terre", [0, 0.17, 0], [0.32, 0.34, 0.32], "rond"),
        v("bois", [0, 0.55, 0], [0.035, 0.5, 0.035], "rond"),
        v("feuille", [0, 1, 0], [0.44, 0.56, 0.44], "boule"),
        v("feuille", [0.08, 0.78, 0.07], [0.28, 0.3, 0.28], "boule"),
        v("feuille", [-0.09, 0.84, -0.06], [0.26, 0.32, 0.26], "boule"),
      ];
  }
}

function geometrie(forme: Forme): THREE.BufferGeometry {
  if (forme === "boite") return new THREE.BoxGeometry(1, 1, 1);
  if (forme === "doux") return new RoundedBoxGeometry(1, 1, 1, 3, 0.16);
  if (forme === "rond") return new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
  return new THREE.IcosahedronGeometry(0.5, 2);
}

/** Tous les meubles d'un niveau : un seul dessin par forme et par matière, pour rester fluide sur un téléphone. */
function assembler(meubles: Meuble[], solM: number): THREE.Group {
  const lots = new Map<string, { forme: Forme; matiere: Matiere; places: THREE.Matrix4[] }>();
  for (const meuble of meubles) {
    const place = new THREE.Matrix4()
      .makeRotationY(Math.atan2(meuble.face.x, meuble.face.y))
      .setPosition(meuble.centre.x, solM, meuble.centre.y);
    for (const { forme, matiere, c, t } of modele(meuble)) {
      const cle = `${forme}/${matiere}`;
      const lot = lots.get(cle) ?? { forme, matiere, places: [] };
      lots.set(cle, lot);
      lot.places.push(place.clone().multiply(new THREE.Matrix4().makeScale(...t).setPosition(...c)));
    }
  }
  const groupe = new THREE.Group();
  for (const { forme, matiere, places } of lots.values()) {
    const lot = new THREE.InstancedMesh(geometrie(forme), new THREE.MeshStandardMaterial(MATIERES[matiere]), places.length);
    places.forEach((m, i) => lot.setMatrixAt(i, m));
    lot.castShadow = matiere !== "verre" && matiere !== "tapis";
    lot.receiveShadow = matiere !== "verre";
    groupe.add(lot);
  }
  return groupe;
}

export function Meubles3D({ meubles, solM }: { meubles: Meuble[]; solM: number }) {
  const groupe = useMemo(() => assembler(meubles, solM), [meubles, solM]);
  useEffect(
    () => () =>
      groupe.traverse((o) => {
        if (!(o instanceof THREE.InstancedMesh)) return;
        o.geometry.dispose();
        o.material.dispose();
        o.dispose();
      }),
    [groupe],
  );
  return <primitive object={groupe} />;
}
