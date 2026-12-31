"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Canvas, useFrame } from "@react-three/fiber";
import { ChevronLeft, ChevronRight, Pause, Play, ScanEye, Smartphone, X } from "lucide-react";
import * as THREE from "three";
import { Button } from "@/components/ui/button";
import { Dialog, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { nombre } from "@/lib/format";
import { emprisePlan } from "@/lib/plan-vectoriel/decoupe";
import { pointDansPolygone } from "@/lib/plan-vectoriel/geometrie";
import type { Piece, PlanVectoriel } from "@/lib/plan-vectoriel/types";
import { Visiteur } from "@/lib/plan-vectoriel/visite";
import { VignettePlan } from "./vignette-plan";
import { Meubles3D } from "./meubles-3d";
import { creerMateriaux, Niveau3D } from "./vue-3d";

const HAUTEUR_YEUX_M = 1.6;
const CHAMP_VISION = 68;
const FONDU_MS = 260;
const CIEL = "#DCE8F2";

/** Oriente la caméra comme le téléphone tenu devant soi (repère du W3C, converti pour three.js). */
const VERS_CAMERA = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
function orientationTelephone(e: DeviceOrientationEvent): THREE.Quaternion | null {
  if (e.alpha === null || e.beta === null || e.gamma === null) return null;
  const rad = Math.PI / 180;
  const ecran = (window.screen.orientation?.angle ?? 0) * rad;
  return new THREE.Quaternion()
    .setFromEuler(new THREE.Euler(e.beta * rad, e.alpha * rad, -e.gamma * rad, "YXZ"))
    .multiply(VERS_CAMERA)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -ecran));
}
const capDe = (q: THREE.Quaternion | DOMPointReadOnly) => {
  const devant = new THREE.Vector3(0, 0, -1).applyQuaternion(q instanceof THREE.Quaternion ? q : new THREE.Quaternion(q.x, q.y, q.z, q.w));
  return Math.atan2(-devant.x, -devant.z);
};

/** Carrelage de 60 cm : ses joints donnent l'échelle et la profondeur d'une pièce vide. */
function textureCarrelage(): THREE.Texture {
  const cote = 256;
  const toile = document.createElement("canvas");
  toile.width = toile.height = cote;
  const c = toile.getContext("2d")!;
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, cote, cote);
  c.strokeStyle = "#b9b2a6";
  c.lineWidth = 3;
  c.strokeRect(0, 0, cote, cote);
  const t = new THREE.CanvasTexture(toile);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  // Les coordonnées de texture des dalles sont en mètres.
  t.repeat.setScalar(1 / 0.6);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function materiauxVisite() {
  const m = creerMateriaux();
  const carrelage = textureCarrelage();
  for (const sol of Object.values(m.sols)) sol.map = carrelage;
  m.dalle.color.set("#FFFFFF");
  return m;
}

/** Ce que l'écran et la boucle de rendu se partagent, hors de l'état React : il change à chaque image. */
interface Pilotage {
  touches: Set<string>;
  telephone: { orientation: THREE.Quaternion; capInitial: number } | null;
}

function Scene({
  plan,
  visiteur,
  pilotage,
  repere,
  enRA,
  onSuivante,
  onPiece,
}: {
  plan: PlanVectoriel;
  visiteur: Visiteur;
  pilotage: RefObject<Pilotage>;
  repere: RefObject<SVGGElement | null>;
  enRA: boolean;
  onSuivante: () => void;
  onPiece: (p: Piece | null, indexNiveau: number) => void;
}) {
  const m = useMemo(() => materiauxVisite(), []);
  const cadre = useMemo(() => emprisePlan(plan), [plan]);
  const centre = { x: (cadre.minX + cadre.maxX) / 2, y: (cadre.minY + cadre.maxY) / 2 };
  const taille = Math.max(cadre.maxX - cadre.minX, cadre.maxY - cadre.minY, 4);
  const maison = useRef<THREE.Group>(null);
  const derniere = useRef<string | null>(null);
  const posee = useRef(-1);
  const ombresPour = useRef<boolean | null>(null);

  useFrame(({ camera, gl }, delta, image?: XRFrame) => {
    const dt = Math.min(delta, 0.1);
    const p = pilotage.current;
    const groupe = maison.current;
    if (!groupe) return;
    // La maison ne bouge pas : ses ombres se calculent une fois par mode, pas à chaque image.
    if (ombresPour.current !== enRA) {
      ombresPour.current = enRA;
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.needsUpdate = true;
    }
    const solM = plan.niveaux[visiteur.indexNiveau]?.elevationM ?? 0;

    if (enRA) {
      const espace = gl.xr.getReferenceSpace();
      const pose = espace && image?.getViewerPose(espace)?.transform;
      if (!pose) return;
      const cap = capDe(pose.orientation);
      if (posee.current !== visiteur.nbPoses) {
        // Le visiteur garde sa place dans la vraie pièce ; c'est la maison qui se pose autour de lui.
        const angle = cap - visiteur.cap;
        const ici = new THREE.Vector3(visiteur.position.x - centre.x, 0, visiteur.position.y - centre.y).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle);
        groupe.rotation.y = angle;
        groupe.position.set(pose.position.x - ici.x, -solM, pose.position.z - ici.z);
        gl.shadowMap.needsUpdate = true;
        posee.current = visiteur.nbPoses;
      }
      // Chaque pas réel est un pas dans la maison : la position suit pour le nom de la pièce et le repère.
      const local = groupe.worldToLocal(new THREE.Vector3(pose.position.x, 0, pose.position.z));
      visiteur.suivre({ x: local.x + centre.x, y: local.z + centre.y }, cap - groupe.rotation.y);
    } else {
      groupe.position.set(0, 0, 0);
      groupe.rotation.y = 0;
      const t = p.touches;
      const avant = Number(t.has("ArrowUp") || t.has("KeyW")) - Number(t.has("ArrowDown") || t.has("KeyS"));
      const cote = Number(t.has("KeyD")) - Number(t.has("KeyA"));
      const tourne = Number(t.has("ArrowLeft")) - Number(t.has("ArrowRight"));
      if (tourne) visiteur.regarder(tourne * dt * 1.1, 0);
      if (avant || cote) visiteur.marcher(avant, cote, dt);
      if (visiteur.avancer(dt)) onSuivante();

      camera.position.set(visiteur.position.x - centre.x, solM + HAUTEUR_YEUX_M, visiteur.position.y - centre.y);
      if (p.telephone) {
        const base = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, visiteur.cap - p.telephone.capInitial);
        camera.quaternion.copy(base.multiply(p.telephone.orientation));
      } else {
        camera.rotation.set(visiteur.pitch, visiteur.cap, 0, "YXZ");
      }
      // La réalité augmentée modifie l'optique de la caméra : on remet la nôtre en revenant.
      if (camera instanceof THREE.PerspectiveCamera && camera.fov !== CHAMP_VISION) {
        camera.fov = CHAMP_VISION;
        camera.updateProjectionMatrix();
      }
    }

    const degres = (-visiteur.cap * 180) / Math.PI;
    repere.current?.setAttribute("transform", `translate(${visiteur.position.x} ${visiteur.position.y}) rotate(${degres})`);
    const piece = plan.niveaux[visiteur.indexNiveau]?.pieces.find((s) => pointDansPolygone(visiteur.position, s.contour)) ?? null;
    const cle = `${visiteur.indexNiveau}/${piece?.id}`;
    if (cle !== derniere.current) {
      derniere.current = cle;
      onPiece(piece, visiteur.indexNiveau);
    }
  });

  return (
    <>
      {/* En réalité augmentée, le fond reste vide : la caméra du téléphone se voit par les fenêtres. */}
      {!enRA && <color attach="background" args={[CIEL]} />}
      <group ref={maison}>
        <hemisphereLight args={["#FFFFFF", "#E9E2D6", 1.9]} />
        {/* Deux lumières sans ombre : chaque mur prend un ton différent, les angles se lisent. */}
        <directionalLight position={[3, 1.2, 1]} intensity={0.55} />
        <directionalLight position={[-1, 0.8, -3]} intensity={0.3} />
        <directionalLight castShadow position={[taille * 0.55, taille * 1.1, taille * 0.35]} intensity={1.6} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0003} shadow-normalBias={0.03}>
          <orthographicCamera attach="shadow-camera" args={[-taille, taille, taille, -taille, 0.1, taille * 4]} />
        </directionalLight>
        <group position={[-centre.x, 0, -centre.y]}>
          {plan.niveaux.map((n) => (
            <Niveau3D key={n.id} niveau={n} dessous={plan.niveaux[n.index - 1]} dessus={plan.niveaux[n.index + 1]} coupe={false} plafonds visite m={m} />
          ))}
          {plan.niveaux.map((n, i) => (
            <Meubles3D key={n.id} meubles={visiteur.meubles[i]} solM={n.elevationM} />
          ))}
        </group>
        {!enRA && (
          <mesh rotation-x={-Math.PI / 2} position={[0, -0.15, 0]} material={m.terrain} receiveShadow>
            <planeGeometry args={[taille * 8, taille * 8]} />
          </mesh>
        )}
      </group>
    </>
  );
}

/** La réalité augmentée demande un appareil compatible et une page en https. */
function useRADisponible(): boolean {
  const [disponible, setDisponible] = useState(false);
  useEffect(() => {
    let actif = true;
    navigator.xr?.isSessionSupported("immersive-ar").then(
      (ok) => actif && setDisponible(ok),
      () => {},
    );
    return () => {
      actif = false;
    };
  }, []);
  return disponible;
}

export function VisiteGuidee({ plan, onFermer }: { plan: PlanVectoriel; onFermer: () => void }) {
  const [visiteur] = useState(() => new Visiteur(plan));
  const [sobre] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [tactile] = useState(() => window.matchMedia("(pointer: coarse)").matches && "DeviceOrientationEvent" in window);
  const [index, setIndex] = useState(0);
  const [lecture, setLecture] = useState(false);
  const [voile, setVoile] = useState(false);
  const [lieu, setLieu] = useState<{ piece: Piece | null; indexNiveau: number }>({ piece: visiteur.etapes[0]?.piece ?? null, indexNiveau: 0 });
  const [parTelephone, setParTelephone] = useState(false);
  const [enRA, setEnRA] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [aide, setAide] = useState(true);
  const raDisponible = useRADisponible();
  const pilotage = useRef<Pilotage>({ touches: new Set(), telephone: null });
  const repere = useRef<SVGGElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const rendu = useRef<THREE.WebGLRenderer>(null);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { etapes } = visiteur;

  const jouer = useCallback(
    (oui: boolean) => {
      visiteur.jouer(oui);
      setLecture(oui);
    },
    [visiteur],
  );

  const aller = useCallback(
    (cible: number) => {
      if (!etapes[cible]) return jouer(false);
      setIndex(cible);
      if (!enRA && !sobre && visiteur.allerA(cible)) return;
      // Autre niveau, pièce sans porte ou réalité augmentée : on s'y retrouve après un fondu.
      setVoile(true);
      clearTimeout(minuterie.current);
      minuterie.current = setTimeout(() => {
        visiteur.poser(cible);
        setVoile(false);
      }, FONDU_MS);
    },
    [enRA, etapes, jouer, sobre, visiteur],
  );

  // La visite démarre seule, sauf si l'appareil demande moins de mouvement.
  useEffect(() => {
    if (sobre) return;
    const t = setTimeout(() => jouer(true), 800);
    return () => clearTimeout(t);
  }, [jouer, sobre]);
  useEffect(() => {
    const t = setTimeout(() => setAide(false), 7000);
    return () => {
      clearTimeout(t);
      clearTimeout(minuterie.current);
    };
  }, []);

  useEffect(() => {
    const { touches } = pilotage.current;
    const suivies = /^(Arrow(Up|Down|Left|Right)|Key[WASD])$/;
    const bas = (e: KeyboardEvent) => {
      if (!suivies.test(e.code) || e.target instanceof HTMLSelectElement) return;
      e.preventDefault();
      touches.add(e.code);
      setLecture(false);
    };
    const haut = (e: KeyboardEvent) => touches.delete(e.code);
    const vider = () => touches.clear();
    // En phase de capture : la fenêtre de dialogue garde les flèches pour elle.
    window.addEventListener("keydown", bas, true);
    window.addEventListener("keyup", haut, true);
    window.addEventListener("blur", vider);
    return () => {
      window.removeEventListener("keydown", bas, true);
      window.removeEventListener("keyup", haut, true);
      window.removeEventListener("blur", vider);
    };
  }, []);

  useEffect(() => {
    if (!parTelephone) return;
    const p = pilotage.current;
    const suivre = (e: DeviceOrientationEvent) => {
      const orientation = orientationTelephone(e);
      if (orientation) p.telephone = { orientation, capInitial: p.telephone?.capInitial ?? capDe(orientation) };
    };
    window.addEventListener("deviceorientation", suivre);
    return () => {
      window.removeEventListener("deviceorientation", suivre);
      p.telephone = null;
    };
  }, [parTelephone]);

  async function basculerTelephone() {
    if (parTelephone) return setParTelephone(false);
    // iPhone : l'accès aux capteurs se demande, et seulement après un geste.
    const capteur = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    const accord = capteur.requestPermission ? await capteur.requestPermission().catch(() => "denied") : "granted";
    if (accord === "granted") setParTelephone(true);
    else setMessage("Autorise l'accès aux mouvements du téléphone pour regarder autour de toi.");
  }

  async function entrerEnRA() {
    const gl = rendu.current;
    if (!navigator.xr || !gl || !hud.current) return;
    try {
      const session = await navigator.xr.requestSession("immersive-ar", {
        requiredFeatures: ["local-floor"],
        optionalFeatures: ["dom-overlay"],
        domOverlay: { root: hud.current },
      });
      jouer(false);
      setParTelephone(false);
      visiteur.poser(visiteur.indexEtape);
      session.addEventListener("end", () => {
        setEnRA(false);
        visiteur.poser(visiteur.indexEtape);
      });
      gl.xr.setReferenceSpaceType("local-floor");
      await gl.xr.setSession(session);
      setEnRA(true);
      setMessage(null);
    } catch {
      setMessage("La réalité augmentée n'a pas pu démarrer. Vérifie que la caméra est autorisée.");
    }
  }

  // Glisser tourne la tête ; toucher le sol y emmène.
  const geste = useRef<{ x: number; y: number; bouge: number } | null>(null);
  function toucherSol(e: React.PointerEvent<HTMLDivElement>) {
    const zone = e.currentTarget.getBoundingClientRect();
    const demi = Math.tan((CHAMP_VISION * Math.PI) / 360);
    const rayon = new THREE.Vector3(
      (((e.clientX - zone.left) / zone.width) * 2 - 1) * demi * (zone.width / zone.height),
      (1 - ((e.clientY - zone.top) / zone.height) * 2) * demi,
      -1,
    ).applyEuler(new THREE.Euler(visiteur.pitch, visiteur.cap, 0, "YXZ"));
    if (rayon.y > -0.05) return;
    const k = HAUTEUR_YEUX_M / -rayon.y;
    if (visiteur.allerVers({ x: visiteur.position.x + rayon.x * k, y: visiteur.position.y + rayon.z * k })) setLecture(false);
  }

  const { piece, indexNiveau } = lieu;
  const etage = plan.niveaux.length > 1 ? plan.niveaux[indexNiveau]?.nom : null;
  const bouton = "bg-background/90 backdrop-blur-sm";

  return (
    <Dialog open onOpenChange={(o) => !o && onFermer()}>
      <DialogPortal>
        <DialogPrimitive.Popup className="fixed inset-0 z-50 overflow-hidden bg-muted outline-none" initialFocus={false}>
          <div
            className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              geste.current = { x: e.clientX, y: e.clientY, bouge: 0 };
            }}
            onPointerMove={(e) => {
              const g = geste.current;
              if (!g) return;
              const [dx, dy] = [e.clientX - g.x, e.clientY - g.y];
              geste.current = { x: e.clientX, y: e.clientY, bouge: g.bouge + Math.hypot(dx, dy) };
              if (geste.current.bouge < 6) return;
              const parPixel = ((CHAMP_VISION * Math.PI) / 180 / e.currentTarget.clientHeight) * 1.2;
              visiteur.regarder(dx * parPixel, dy * parPixel);
              setLecture(false);
            }}
            onPointerUp={(e) => {
              if (geste.current && geste.current.bouge < 6 && !parTelephone) toucherSol(e);
              geste.current = null;
            }}
            onPointerCancel={() => (geste.current = null)}
          >
            <Canvas
              flat
              shadows="percentage"
              dpr={[1, 1.75]}
              camera={{ fov: CHAMP_VISION, near: 0.05, far: 200 }}
              onCreated={({ gl }) => {
                rendu.current = gl;
              }}
            >
              <Scene
                plan={plan}
                visiteur={visiteur}
                pilotage={pilotage}
                repere={repere}
                enRA={enRA}
                onSuivante={() => aller(visiteur.indexEtape + 1)}
                onPiece={(p, n) => setLieu({ piece: p, indexNiveau: n })}
              />
            </Canvas>
          </div>

          <div ref={hud} className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-5 [&_button]:pointer-events-auto [&_select]:pointer-events-auto">
            <div className={`absolute inset-0 -z-10 bg-white transition-opacity duration-250 ${voile ? "opacity-100" : "opacity-0"}`} />
            <div className="flex items-start justify-between gap-3">
              <div aria-live="polite" className={`rounded-lg px-4 py-3 ${bouton}`}>
                <DialogTitle className="text-[21px] leading-tight font-semibold tracking-tight">{piece?.nom ?? "Visite guidée"}</DialogTitle>
                {piece && (
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {nombre(piece.surfaceNetteM2, 1)} m²{etage && `, ${etage.toLowerCase()}`}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-end gap-3">
                <Button variant="outline" size="icon" className={bouton} aria-label="Quitter la visite" title="Quitter la visite" onClick={() => (enRA ? rendu.current?.xr.getSession()?.end() : onFermer())}>
                  <X />
                </Button>
                <div className={`h-24 w-32 overflow-hidden rounded-md sm:h-36 sm:w-48 ${bouton}`}>
                  <VignettePlan plan={plan} indexNiveau={indexNiveau}>
                    <g ref={repere}>
                      <path d="M0 0L-1.3 -2.3A2.7 2.7 0 0 1 1.3 -2.3Z" fill="#006a70" fillOpacity={0.25} />
                      <circle r={0.45} fill="#006a70" stroke="#ffffff" strokeWidth={0.15} />
                    </g>
                  </VignettePlan>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center gap-3">
              {(message ?? (aide || enRA)) && (
                <p role={message ? "alert" : undefined} className={`max-w-md rounded-full px-4 py-2 text-center text-sm ${bouton}`}>
                  {message ??
                    (enRA
                      ? "Marche doucement dans un endroit dégagé : les murs dessinés cachent les vrais obstacles."
                      : tactile
                        ? "Glisse pour regarder autour de toi, touche le sol pour avancer."
                        : "Glisse pour regarder autour de toi, clique au sol ou utilise les flèches pour avancer.")}
                </p>
              )}
              <div className="flex w-full flex-wrap items-center justify-center gap-2">
                {raDisponible && !enRA && (
                  <Button className="max-sm:w-full" onClick={entrerEnRA}>
                    <ScanEye /> Voir en réalité augmentée
                  </Button>
                )}
                {tactile && !enRA && (
                  <Button variant="outline" size="icon" className={parTelephone ? "border-primary bg-background text-primary" : bouton} aria-pressed={parTelephone} aria-label="Regarder en bougeant le téléphone" title="Regarder en bougeant le téléphone" onClick={basculerTelephone}>
                    <Smartphone />
                  </Button>
                )}
                <Button variant="outline" size="icon" className={bouton} aria-label="Pièce précédente" title="Pièce précédente" disabled={index === 0} onClick={() => aller(index - 1)}>
                  <ChevronLeft />
                </Button>
                {!enRA && (
                  <>
                    <Button
                      variant="outline"
                      size="icon"
                      className={bouton}
                      aria-label={lecture ? "Mettre la visite en pause" : "Reprendre la visite"}
                      title={lecture ? "Pause" : "Reprendre"}
                      onClick={() => {
                        if (lecture) return jouer(false);
                        jouer(true);
                        aller(index === etapes.length - 1 ? 0 : index);
                      }}
                    >
                      {lecture ? <Pause /> : <Play />}
                    </Button>
                    <select
                      aria-label="Aller à une pièce"
                      value={index}
                      onChange={(e) => aller(Number(e.target.value))}
                      className={`h-10 max-w-44 min-w-0 rounded-[14px] max-sm:flex-1 border border-input px-4 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${bouton}`}
                    >
                      {plan.niveaux.map((n) => (
                        <optgroup key={n.id} label={n.nom}>
                          {etapes.map((e, i) => e.indexNiveau === n.index && <option key={e.piece.id} value={i}>{e.piece.nom}</option>)}
                        </optgroup>
                      ))}
                    </select>
                  </>
                )}
                <Button variant="outline" size="icon" className={bouton} aria-label="Pièce suivante" title="Pièce suivante" disabled={index === etapes.length - 1} onClick={() => aller(index + 1)}>
                  <ChevronRight />
                </Button>
              </div>
            </div>
          </div>
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}
