"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Meuble } from "@/lib/plan-vectoriel/meubles";
import { MATIERES, modele, type Forme, type Matiere } from "@/lib/plan-vectoriel/modeles-meubles";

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
