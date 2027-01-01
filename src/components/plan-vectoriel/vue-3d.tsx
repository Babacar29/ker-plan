"use client";

import { useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { Escalier, Mur, Niveau, Ouverture, Piece, PlanVectoriel, Point, TypeEspace } from "@/lib/plan-vectoriel/types";
import { decouperMur, emprisePlan, facesMur, piedsMur, prolongementsCaches, type Baie, type FaceMur } from "@/lib/plan-vectoriel/decoupe";
import { distance, pointDansPolygone, sous, unitaire } from "@/lib/plan-vectoriel/geometrie";
import { COULEUR_SOL } from "@/lib/plan-vectoriel/types-espace";

const HAUTEUR_COUPE_M = 1.2;
const EPAISSEUR_REVETEMENT_M = 0.03;
const SOUBASSEMENT_M = 0.15;
const DALLE_TOIT_M = 0.2;
const ACROTERE_M = 0.5;

export type Mode3D = "maison" | "coupe";

export function creerMateriaux() {
  const std = (color: string, roughness = 0.9, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const sols = Object.fromEntries(
    Object.entries(COULEUR_SOL).map(([type, couleur]) => [type, std(couleur, 0.75)]),
  ) as Record<TypeEspace, THREE.MeshStandardMaterial>;
  return {
    facade: std("#E8DCC4"),
    interieur: std("#F7F4EE", 0.95),
    tranche: std("#D8CBB2"),
    dalle: std("#E4DED3", 0.95),
    beton: std("#CBC3B5", 0.95),
    escalier: std("#D9D3C7", 0.8),
    vitre: std("#9CC9E2", 0.08, { metalness: 0.2, transparent: true, opacity: 0.45 }),
    cadre: std("#46505A", 0.45, { metalness: 0.4 }),
    bois: std("#8A5A35", 0.65),
    /** Tranche des portes, unie même quand leurs faces ont un motif. */
    chant: std("#8A5A35", 0.65),
    plinthe: std("#B9AD9A", 0.7),
    metal: std("#9AA4AE", 0.5, { metalness: 0.3 }),
    terrain: std("#5E9440", 1),
    sols,
  };
}
type Materiaux = ReturnType<typeof creerMateriaux>;

/** Dalle horizontale à partir d'un contour du plan (x, y) : en 3D, x reste x et y devient z. */
function geometrieDalle(contour: Point[], trous: Point[][], epaisseur: number): THREE.ExtrudeGeometry {
  const forme = new THREE.Shape(contour.map((p) => new THREE.Vector2(p.x, -p.y)));
  for (const t of trous) forme.holes.push(new THREE.Path(t.map((p) => new THREE.Vector2(p.x, -p.y))));
  const g = new THREE.ExtrudeGeometry(forme, { depth: epaisseur, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

function Dalle({
  contour,
  trous = [],
  bas,
  epaisseur,
  materiau,
}: {
  contour: Point[];
  trous?: Point[][];
  bas: number;
  epaisseur: number;
  materiau: THREE.Material;
}) {
  const geometrie = useMemo(() => geometrieDalle(contour, trous, epaisseur), [contour, trous, epaisseur]);
  return <mesh geometry={geometrie} material={materiau} position={[0, bas, 0]} castShadow receiveShadow />;
}

function trousDans(piece: Piece, escaliers: Escalier[]): Point[][] {
  return escaliers
    .filter((e) => e.sens === "monte" && e.tremie && e.emprise.every((p) => pointDansPolygone(p, piece.contour)))
    .map((e) => e.emprise);
}

/** Battant ouvert à 85° sur sa charnière. Repère du mur : x de a vers b, z du côté gauche. */
function BattantOuvert({ x, sens, cote, largeur, y, h, materiau }: { x: number; sens: 1 | -1; cote: 1 | -1; largeur: number; y: number; h: number; materiau: THREE.Material | THREE.Material[] }) {
  return (
    <group position={[x, y, 0]} rotation-y={-sens * cote * (Math.PI / 180) * 85}>
      <mesh position={[(sens * largeur) / 2, 0, 0]} material={materiau} castShadow>
        <boxGeometry args={[largeur - 0.02, h - 0.01, 0.045]} />
      </mesh>
    </group>
  );
}

function Menuiserie3D({ baie, mur, hauteurMax, portesOuvertes, m }: { baie: Baie; mur: Mur; hauteurMax: number; portesOuvertes: boolean; m: Materiaux }) {
  const o: Ouverture = baie.ouverture;
  if (o.nature === "passage") return null;
  const largeur = baie.fin - baie.debut;
  const centre = (baie.debut + baie.fin) / 2;
  const bas = o.allegeM;
  const haut = Math.min(o.allegeM + o.hauteurM, hauteurMax, mur.hauteurM);
  const h = haut - bas;
  if (h <= 0.01) return null;
  const y = bas + h / 2;
  const cadre = 0.05;
  const profondeur = Math.min(0.07, mur.epaisseurM);

  // Une baie vitrée ouverte ne garde que son cadre : on passe au travers.
  const baieOuverte = portesOuvertes && o.nature === "porte";
  const vitrage = (
    <>
      {!baieOuverte && (
        <mesh position={[centre, y, 0]} material={m.vitre}>
          <boxGeometry args={[largeur - 2 * cadre, h, 0.02]} />
        </mesh>
      )}
      <mesh position={[centre, bas + cadre / 2, 0]} material={m.cadre} castShadow>
        <boxGeometry args={[largeur, cadre, profondeur]} />
      </mesh>
      {haut === o.allegeM + o.hauteurM && (
        <mesh position={[centre, haut - cadre / 2, 0]} material={m.cadre} castShadow>
          <boxGeometry args={[largeur, cadre, profondeur]} />
        </mesh>
      )}
      <mesh position={[baie.debut + cadre / 2, y, 0]} material={m.cadre} castShadow>
        <boxGeometry args={[cadre, h, profondeur]} />
      </mesh>
      <mesh position={[baie.fin - cadre / 2, y, 0]} material={m.cadre} castShadow>
        <boxGeometry args={[cadre, h, profondeur]} />
      </mesh>
      {!baieOuverte && (
        <mesh position={[centre, y, 0]} material={m.cadre}>
          <boxGeometry args={[0.03, h, profondeur * 0.8]} />
        </mesh>
      )}
    </>
  );

  if (o.nature === "fenetre" || o.variante === "french" || o.variante === "sliding") return vitrage;
  // Faces d'un pavé : +x, -x, +y, -y, puis les deux grandes.
  const materiau = o.variante === "garage" ? m.metal : [m.chant, m.chant, m.chant, m.chant, m.bois, m.bois];
  if (portesOuvertes) {
    if (o.variante === "garage") return null;
    const commun = { y, h, materiau, cote: o.battantCote === "droite" ? (-1 as const) : (1 as const) };
    if (o.variante === "double") {
      return (
        <>
          <BattantOuvert x={baie.debut} sens={1} largeur={largeur / 2} {...commun} />
          <BattantOuvert x={baie.fin} sens={-1} largeur={largeur / 2} {...commun} />
        </>
      );
    }
    return o.charniere === "b" ? (
      <BattantOuvert x={baie.fin} sens={-1} largeur={largeur} {...commun} />
    ) : (
      <BattantOuvert x={baie.debut} sens={1} largeur={largeur} {...commun} />
    );
  }
  if (o.variante === "double") {
    return (
      <>
        {[baie.debut + largeur / 4, baie.fin - largeur / 4].map((x, i) => (
          <mesh key={i} position={[x, y, 0]} material={materiau} castShadow>
            <boxGeometry args={[largeur / 2 - 0.015, h - 0.01, 0.045]} />
          </mesh>
        ))}
      </>
    );
  }
  return (
    <mesh position={[centre, y, 0]} material={materiau} castShadow>
      <boxGeometry args={[largeur - 0.02, h - 0.01, 0.045]} />
    </mesh>
  );
}

/** Un groupe de triangles par matière : face gauche, face droite, tranches. Textures en mètres : u le long du mur, v en hauteur. */
function geometrieMur(faces: FaceMur[], epaisseurM: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const [positions, uv]: number[][] = [[], []];
  (["gauche", "droite", "tranche"] as const).forEach((nom, i) => {
    const debut = positions.length / 3;
    for (const { coins: [a, b, c, d] } of faces.filter((f) => f.face === nom)) {
      for (const [x, y, z] of [a, b, c, a, c, d]) {
        positions.push(x, y, (z * epaisseurM) / 2);
        uv.push(x, y);
      }
    }
    g.addGroup(debut, positions.length / 3 - debut, i);
  });
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function Mur3D({
  mur,
  ouvertures,
  prolongement,
  hauteurMax,
  rehausse,
  portesOuvertes,
  plinthe,
  m,
}: {
  mur: Mur;
  ouvertures: Ouverture[];
  prolongement: { a: number; b: number };
  hauteurMax: number;
  rehausse: number;
  portesOuvertes: boolean;
  plinthe: boolean;
  m: Materiaux;
}) {
  const u = unitaire(sous(mur.b, mur.a));
  const { geometrie, baies, pieds } = useMemo(() => {
    const { pleins, baies } = decouperMur(mur, ouvertures, prolongement, hauteurMax);
    if (rehausse > 0) {
      const h = Math.min(mur.hauteurM, hauteurMax);
      pleins.push({ debut: -prolongement.a, fin: distance(mur.a, mur.b) + prolongement.b, bas: h, haut: h + rehausse });
    }
    return { geometrie: geometrieMur(facesMur(pleins), mur.epaisseurM), baies, pieds: piedsMur(pleins) };
  }, [mur, ouvertures, prolongement, hauteurMax, rehausse]);
  // Dans l'ordre des groupes de la géométrie.
  const materiaux = [mur.coteGauche === "exterieur" ? m.facade : m.interieur, mur.coteDroit === "exterieur" ? m.facade : m.interieur, m.tranche];
  return (
    <group position={[mur.a.x, 0, mur.a.y]} rotation-y={-Math.atan2(u.y, u.x)}>
      <mesh geometry={geometrie} material={materiaux} castShadow receiveShadow />
      {plinthe &&
        pieds.map((t, i) => (
          <mesh key={`p${i}`} position={[(t.debut + t.fin) / 2, 0.04, 0]} material={m.plinthe}>
            <boxGeometry args={[t.fin - t.debut, 0.08, mur.epaisseurM + 0.024]} />
          </mesh>
        ))}
      {baies.map((b) => (
        <Menuiserie3D key={b.ouverture.id} baie={b} mur={mur} hauteurMax={hauteurMax} portesOuvertes={portesOuvertes} m={m} />
      ))}
    </group>
  );
}

function Escalier3D({ escalier, m }: { escalier: Escalier; m: Materiaux }) {
  const r = escalier.hauteurM / escalier.nbContreMarches;
  return (
    <group position={[0, escalier.baseM, 0]}>
      {escalier.volees.flatMap((v, i) => {
        const giron = v.longueurM / v.contreMarches;
        const angle = -Math.atan2(v.direction.y, v.direction.x);
        return Array.from({ length: v.contreMarches }, (_, k) => {
          const dessus = (v.premiereContreMarche + k + 1) * r;
          const c = { x: v.depart.x + v.direction.x * giron * (k + 0.5), y: v.depart.y + v.direction.y * giron * (k + 0.5) };
          return (
            <mesh key={`${i}-${k}`} position={[c.x, dessus / 2, c.y]} rotation-y={angle} material={m.escalier} castShadow receiveShadow>
              <boxGeometry args={[giron, dessus, v.largeurM]} />
            </mesh>
          );
        });
      })}
      {escalier.paliers.map((p, i) => (
        <Dalle key={`p${i}`} contour={p.contour} bas={0} epaisseur={Math.max(0.05, p.aContreMarche * r)} materiau={m.escalier} />
      ))}
      {escalier.volees.length === 0 && (
        <Dalle contour={escalier.emprise} bas={0} epaisseur={escalier.hauteurM} materiau={m.escalier} />
      )}
    </group>
  );
}

export function Niveau3D({
  niveau,
  dessous,
  dessus,
  coupe,
  plafonds,
  visite = false,
  m,
}: {
  niveau: Niveau;
  dessous?: Niveau;
  dessus?: Niveau;
  coupe: boolean;
  plafonds: boolean;
  /** Vu de l'intérieur, à pied : portes ouvertes et plinthes. */
  visite?: boolean;
  m: Materiaux;
}) {
  const ext = useMemo(() => prolongementsCaches(niveau), [niveau]);
  const hauteurMax = coupe ? HAUTEUR_COUPE_M : Infinity;
  const hautMurs = niveau.hauteurMursM;
  const epaisseurPlafond = dessus
    ? Math.max(0.12, dessus.elevationM - EPAISSEUR_REVETEMENT_M - (niveau.elevationM + hautMurs))
    : DALLE_TOIT_M;
  const avecPlafond = plafonds && !coupe;
  return (
    <group position={[0, niveau.elevationM, 0]}>
      {niveau.pieces.map((p) => (
        <group key={p.id}>
          {niveau.index === 0 && (
            <Dalle contour={p.contour} bas={-SOUBASSEMENT_M} epaisseur={SOUBASSEMENT_M - EPAISSEUR_REVETEMENT_M} materiau={m.beton} />
          )}
          <Dalle
            contour={p.contour}
            trous={dessous ? trousDans(p, dessous.escaliers) : []}
            bas={-EPAISSEUR_REVETEMENT_M}
            epaisseur={EPAISSEUR_REVETEMENT_M}
            materiau={m.sols[p.type]}
          />
          {avecPlafond && !p.exterieure && (
            <Dalle contour={p.contour} trous={trousDans(p, niveau.escaliers)} bas={hautMurs} epaisseur={epaisseurPlafond} materiau={m.dalle} />
          )}
        </group>
      ))}
      {niveau.murs.map((mur) => {
        const facade = mur.coteGauche === "exterieur" || mur.coteDroit === "exterieur";
        const pleineHauteur = mur.hauteurM >= hautMurs - 0.05;
        const rehausse = avecPlafond && facade && pleineHauteur ? epaisseurPlafond + (dessus ? 0 : ACROTERE_M) : 0;
        return (
          <Mur3D
            key={mur.id}
            mur={mur}
            ouvertures={niveau.ouvertures}
            prolongement={ext.get(mur.id) ?? { a: 0, b: 0 }}
            hauteurMax={hauteurMax}
            rehausse={rehausse}
            portesOuvertes={visite}
            plinthe={visite && mur.hauteurM > 1.5}
            m={m}
          />
        );
      })}
      {niveau.escaliers.map((e) => (
        <Escalier3D key={e.id} escalier={e} m={m} />
      ))}
    </group>
  );
}

export function Vue3D({ plan, indexNiveau, mode }: { plan: PlanVectoriel; indexNiveau: number; mode: Mode3D }) {
  const m = useMemo(() => creerMateriaux(), []);
  const cadre = useMemo(() => emprisePlan(plan), [plan]);
  const centre = { x: (cadre.minX + cadre.maxX) / 2, y: (cadre.minY + cadre.maxY) / 2 };
  const taille = Math.max(cadre.maxX - cadre.minX, cadre.maxY - cadre.minY, 4);
  const sommet = Math.max(...plan.niveaux.map((n) => n.elevationM + n.hauteurMursM));
  const visibles = plan.niveaux.filter((n) => mode === "maison" || n.index <= indexNiveau);

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ position: [taille * 1.25, taille * 0.95 + sommet, taille * 1.6], fov: 35, near: 0.1, far: taille * 20 }}
    >
      <color attach="background" args={["#DCE8F2"]} />
      <hemisphereLight args={["#F4F7FF", "#BFA985", 0.55]} />
      <directionalLight
        castShadow
        position={[taille * 0.55, taille * 1.1, taille * 0.35]}
        intensity={3}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
      >
        <orthographicCamera attach="shadow-camera" args={[-taille, taille, taille, -taille, 0.1, taille * 4]} />
      </directionalLight>
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={1.4} position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[30, 30, 1]} />
        <Lightformer form="rect" intensity={0.6} position={[-15, 4, 10]} rotation-y={Math.PI / 4} scale={[20, 6, 1]} />
        <Lightformer form="rect" intensity={0.4} color="#FFE6C2" position={[15, 3, -10]} rotation-y={-Math.PI * 0.75} scale={[20, 6, 1]} />
      </Environment>

      <group position={[-centre.x, 0, -centre.y]}>
        {visibles.map((n) => (
          <Niveau3D
            key={n.id}
            niveau={n}
            dessous={plan.niveaux[n.index - 1]}
            dessus={plan.niveaux[n.index + 1]}
            coupe={mode === "coupe" && n.index === indexNiveau}
            plafonds={mode === "maison" || n.index < indexNiveau}
            m={m}
          />
        ))}
      </group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -SOUBASSEMENT_M, 0]} material={m.terrain} receiveShadow>
        <circleGeometry args={[taille * 14, 64]} />
      </mesh>
      <OrbitControls makeDefault target={[0, mode === "coupe" ? 1 : sommet / 2, 0]} maxPolarAngle={Math.PI * 0.495} minDistance={2} maxDistance={taille * 6} />
    </Canvas>
  );
}
