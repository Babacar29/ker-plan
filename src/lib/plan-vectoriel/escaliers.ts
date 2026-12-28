import type { Escalier, FormeEscalier, PalierEscalier, Point, VoleeEscalier } from "./types";
import { ajoute, mul, tourner } from "./geometrie";

/**
 * Escaliers d'openPlan3D : même géométrie que leur éditeur (src/lib/utils/stairPlanGeometry.ts).
 * Repère local en cm, centré sur `position`, tourné de `rotation` degrés ; une volée droite
 * part de (0, d/2) et monte vers -y.
 */

export interface EscalierSource {
  id: string;
  position: Point;
  rotation: number;
  width: number;
  depth: number;
  riserCount: number;
  direction: "up" | "down";
  stairType: string;
  flipped?: boolean;
  closedAbove?: boolean;
  /** Extension Ker Plan : longueur de la 2e volée d'un escalier en U, si elle diffère de `depth`. */
  secondRunDepth?: number;
}

type Rect = { x: number; y: number; width: number; height: number };
type Volee = { start: Point; dir: Point; width: number; length: number; risers: number; firstRiser: number };
type Palier = Rect & { atRiser: number };

const FORMES: Record<string, FormeEscalier> = {
  straight: "droit",
  "l-shaped": "l",
  "u-shaped": "u",
  spiral: "helicoidal",
  winder: "balance",
};

function regionsLocales(type: string, w: number, d: number, d2: number): Rect[] {
  switch (type) {
    case "l-shaped":
      return [
        { x: -w / 2, y: 0, width: w, height: d / 2 },
        { x: -w / 2, y: -w / 2, width: w, height: w / 2 },
        { x: w / 2, y: -w / 2, width: d / 2, height: w },
      ];
    case "u-shaped": {
      const run = w * 0.425;
      return [
        { x: -w / 2, y: -d / 2, width: run, height: d },
        { x: w / 2 - run, y: -d / 2, width: run, height: d2 },
        { x: -w / 2, y: -d / 2 - w * 0.1, width: w, height: w * 0.1 },
      ];
    }
    case "spiral": {
      const cote = Math.min(w, d);
      return [{ x: -cote / 2, y: -cote / 2, width: cote, height: cote }];
    }
    default:
      return [{ x: -w / 2, y: -d / 2, width: w, height: d }];
  }
}

function voleesLocales(type: string, w: number, d: number, d2: number, n: number): { runs: Volee[]; landings: Palier[] } {
  const moitie = Math.floor(n / 2);
  const monte = { x: 0, y: -1 };
  switch (type) {
    case "l-shaped":
      return {
        runs: [
          { start: { x: 0, y: d / 2 }, dir: monte, width: w, length: d / 2, risers: moitie, firstRiser: 0 },
          { start: { x: w / 2, y: 0 }, dir: { x: 1, y: 0 }, width: w, length: d / 2, risers: n - moitie, firstRiser: moitie },
        ],
        landings: [{ x: -w / 2, y: -w / 2, width: w, height: w / 2, atRiser: moitie }],
      };
    case "u-shaped": {
      const run = w * 0.425;
      // Marches réparties selon la longueur de chaque volée, pour garder le même giron.
      const premiere = d === d2 ? moitie : Math.min(n - 1, Math.max(1, Math.round((n * d) / (d + d2))));
      return {
        runs: [
          { start: { x: -w / 2 + run / 2, y: d / 2 }, dir: monte, width: run, length: d, risers: premiere, firstRiser: 0 },
          { start: { x: w / 2 - run / 2, y: -d / 2 }, dir: { x: 0, y: 1 }, width: run, length: d2, risers: n - premiere, firstRiser: premiere },
        ],
        landings: [{ x: -w / 2, y: -d / 2 - w * 0.1, width: w, height: w * 0.1, atRiser: premiere }],
      };
    }
    case "straight":
      return { runs: [{ start: { x: 0, y: d / 2 }, dir: monte, width: w, length: d, risers: n, firstRiser: 0 }], landings: [] };
    default:
      // Hélicoïdal et balancé : pas encore de volées, dessinés en bloc.
      return { runs: [], landings: [] };
  }
}

const coinsRect = (r: Rect): Point[] => [
  { x: r.x, y: r.y },
  { x: r.x + r.width, y: r.y },
  { x: r.x + r.width, y: r.y + r.height },
  { x: r.x, y: r.y + r.height },
];

/** Convertit un escalier openPlan3D (cm) dans le plan vectoriel (m). */
export function convertirEscalier(
  source: EscalierSource,
  hauteurM: number,
): { escalier: Escalier; avertissement?: string } {
  const type = FORMES[source.stairType] ? source.stairType : "straight";
  const forme = FORMES[type];
  const miroir = source.flipped === true && type !== "straight";
  const w = source.width;
  const d = source.depth;
  const d2 = source.secondRunDepth ?? d;
  const n = Math.max(1, Math.round(source.riserCount));

  const versPlan = (local: Point): Point => {
    const p = miroir ? { x: local.x === 0 ? 0 : -local.x, y: local.y } : local;
    return mul(ajoute(source.position, tourner(p, source.rotation)), 0.01);
  };
  const versPlanDirection = (dir: Point): Point => tourner(miroir ? { x: -dir.x, y: dir.y } : dir, source.rotation);

  const regions = regionsLocales(type, w, d, d2);
  const minX = Math.min(...regions.map((r) => r.x));
  const minY = Math.min(...regions.map((r) => r.y));
  const maxX = Math.max(...regions.map((r) => r.x + r.width));
  const maxY = Math.max(...regions.map((r) => r.y + r.height));
  const emprise = coinsRect({ x: minX, y: minY, width: maxX - minX, height: maxY - minY }).map(versPlan);

  const { runs, landings } = voleesLocales(type, w, d, d2, n);
  const volees: VoleeEscalier[] = runs.map((r) => ({
    depart: versPlan(r.start),
    direction: versPlanDirection(r.dir),
    largeurM: r.width / 100,
    longueurM: r.length / 100,
    contreMarches: r.risers,
    premiereContreMarche: r.firstRiser,
  }));
  const paliers: PalierEscalier[] = landings.map((l) => ({ contour: coinsRect(l).map(versPlan), aContreMarche: l.atRiser }));

  const sens = source.direction === "down" ? "descend" : "monte";
  return {
    escalier: {
      id: source.id,
      forme,
      sens,
      nbContreMarches: n,
      hauteurM,
      baseM: sens === "descend" ? -hauteurM : 0,
      emprise,
      volees,
      paliers,
      tremie: sens === "monte" && source.closedAbove !== true,
    },
    avertissement:
      volees.length === 0 ? `Escalier ${forme} (${source.id}) : dessiné comme un bloc, ses marches ne sont pas encore gérées.` : undefined,
  };
}
