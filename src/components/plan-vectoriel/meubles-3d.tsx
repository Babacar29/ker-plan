"use client";

import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Meuble } from "@/lib/plan-vectoriel/meubles";
import { DESSINES, dessinDe, MATIERES, modele, type Dessin, type Forme, type Matiere } from "@/lib/plan-vectoriel/modeles-meubles";
import { FINESSE, textureTapis } from "./decor-visite";

type Maille = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
/** Mailles de chaque dessin, par nom. */
type Modeles = Map<string, Maille[]>;

const chargements = new Map<string, Promise<Modeles>>();

/** Chaque fichier se charge une seule fois, à la première visite qui en a besoin. */
function chargerFichier(fichier: string): Promise<Modeles> {
  const enCours = chargements.get(fichier);
  if (enCours) return enCours;
  const chargement = (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import("three/examples/jsm/loaders/GLTFLoader.js"),
      import("three/examples/jsm/libs/meshopt_decoder.module.js"),
    ]);
    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(fichier);
    scene.updateMatrixWorld(true);
    const modeles: Modeles = new Map();
    for (const { nom } of DESSINES.filter((d) => d.fichier === fichier)) {
      const mailles: Maille[] = [];
      scene.getObjectByName(nom)?.traverse((o) => o instanceof THREE.Mesh && mailles.push(o));
      for (const { material: m } of mailles) if (m instanceof THREE.MeshStandardMaterial && m.map) m.map.anisotropy = FINESSE;
      if (mailles.length > 0) modeles.set(nom, mailles);
    }
    return modeles;
  })();
  chargements.set(fichier, chargement);
  // Un échec ne se garde pas : la prochaine visite réessaie.
  chargement.catch(() => chargements.delete(fichier));
  return chargement;
}

/** Un fichier manquant laisse ses meubles en version simple, sans gêner les autres. */
async function chargerModeles(fichiers: string[]): Promise<Modeles> {
  const recus = await Promise.allSettled(fichiers.map(chargerFichier));
  return new Map(recus.flatMap((r) => (r.status === "fulfilled" ? [...r.value] : [])));
}

let motifTapis: THREE.Texture | undefined;
function materiau(matiere: Matiere): THREE.Material {
  if (matiere !== "tapis") return new THREE.MeshStandardMaterial(MATIERES[matiere]);
  return new THREE.MeshStandardMaterial({ ...MATIERES.tapis, color: "#FFFFFF", map: (motifTapis ??= textureTapis()) });
}

function geometrie(forme: Forme): THREE.BufferGeometry {
  if (forme === "boite") return new THREE.BoxGeometry(1, 1, 1);
  if (forme === "doux") return new RoundedBoxGeometry(1, 1, 1, 3, 0.16);
  if (forme === "rond") return new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
  return new THREE.IcosahedronGeometry(0.5, 2);
}

/** Tous les meubles d'un niveau : un seul dessin par forme et par matière, pour rester fluide sur un téléphone. */
function assembler(meubles: Meuble[], solM: number, modeles: Modeles | null): THREE.Group {
  const groupe = new THREE.Group();
  const lots = new Map<string, { forme: Forme; matiere: Matiere; places: THREE.Matrix4[] }>();
  const poses = new Map<Dessin, THREE.Matrix4[]>();
  for (const meuble of meubles) {
    const place = new THREE.Matrix4()
      .makeRotationY(Math.atan2(meuble.face.x, meuble.face.y))
      .setPosition(meuble.centre.x, solM, meuble.centre.y);
    const dessin = dessinDe(meuble);
    if (dessin && modeles?.has(dessin.nom)) {
      const [l, h, p] = dessin.taille;
      place.scale(new THREE.Vector3(meuble.largeurM / l, meuble.hauteurM / h, meuble.profondeurM / p));
      poses.set(dessin, [...(poses.get(dessin) ?? []), place]);
      continue;
    }
    for (const { forme, matiere, c, t } of modele(meuble)) {
      const cle = `${forme}/${matiere}`;
      const lot = lots.get(cle) ?? { forme, matiere, places: [] };
      lots.set(cle, lot);
      lot.places.push(place.clone().multiply(new THREE.Matrix4().makeScale(...t).setPosition(...c)));
    }
  }

  const ajouter = (geo: THREE.BufferGeometry, materiau: THREE.Material, places: THREE.Matrix4[], porteOmbre: boolean, recoitOmbre: boolean) => {
    const lot = new THREE.InstancedMesh(geo, materiau, places.length);
    places.forEach((m, i) => lot.setMatrixAt(i, m));
    lot.castShadow = porteOmbre;
    lot.receiveShadow = recoitOmbre;
    groupe.add(lot);
  };
  for (const { forme, matiere, places } of lots.values()) {
    ajouter(geometrie(forme), materiau(matiere), places, matiere !== "verre" && matiere !== "tapis", matiere !== "verre");
  }
  for (const [{ nom }, places] of poses) {
    for (const maille of modeles?.get(nom) ?? []) {
      ajouter(maille.geometry, maille.material, places.map((m) => m.clone().multiply(maille.matrixWorld)), true, true);
    }
  }
  return groupe;
}

/** Meubles simples tout de suite, puis meubles détaillés dès qu'ils sont chargés. Sans réseau, les simples restent. */
export function Meubles3D({ meubles, solM }: { meubles: Meuble[]; solM: number }) {
  const [modeles, setModeles] = useState<Modeles | null>(null);
  const get = useThree((s) => s.get);
  const groupe = useMemo(() => assembler(meubles, solM, modeles), [meubles, solM, modeles]);

  useEffect(() => {
    let actif = true;
    const fichiers = new Set(meubles.flatMap((m) => dessinDe(m)?.fichier ?? []));
    chargerModeles([...fichiers]).then((m) => actif && setModeles(m));
    return () => {
      actif = false;
    };
  }, [meubles]);
  useEffect(() => {
    // La visite fige ses ombres : elles se recalculent quand les meubles changent.
    get().gl.shadowMap.needsUpdate = true;
    return () =>
      groupe.traverse((o) => {
        if (!(o instanceof THREE.InstancedMesh)) return;
        o.geometry.dispose();
        o.material.dispose();
        o.dispose();
      });
  }, [get, groupe]);
  return <primitive object={groupe} />;
}
