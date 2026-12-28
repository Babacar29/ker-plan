import type { ReactNode } from "react";
import { decouperMur, emprise, prolongements, rectangleTroncon } from "@/lib/plan-vectoriel/decoupe";
import type { PlanVectoriel, Point } from "@/lib/plan-vectoriel/types";

const pts = (poly: Point[]) => poly.map((p) => `${p.x},${p.y}`).join(" ");
const ENCRE = "#1d1d1f";

/** Hauteur de cadre (m) qui contient tous ces plans : la même pour une liste, les maisons se comparent d'un coup d'œil. */
export function echelleCommune(plans: PlanVectoriel[]): number {
  const cotes = plans.flatMap((p) => {
    if (!p.niveaux[0]?.murs.length) return [];
    const b = emprise(p.niveaux[0]);
    return [b.maxY - b.minY, (b.maxX - b.minX) * 0.75];
  });
  return Math.max(8, ...cotes) * 1.3;
}

/** Un niveau au trait, le rez-de-chaussée par défaut. Cadre 4:3, sans interaction. `cote` écrit la largeur : à retirer des petites vignettes, illisible. */
export function VignettePlan({
  plan,
  indexNiveau = 0,
  echelle,
  cote = true,
  anime = false,
  children,
}: {
  plan: PlanVectoriel;
  indexNiveau?: number;
  echelle?: number;
  cote?: boolean;
  anime?: boolean;
  /** Dessiné par-dessus, dans le repère du plan (mètres). */
  children?: ReactNode;
}) {
  const niveau = plan.niveaux[indexNiveau];
  if (!niveau?.murs.length) return null;
  const h = echelle ?? echelleCommune([plan]);
  const l = (h * 4) / 3;
  const b = emprise(niveau);
  const ext = prolongements(niveau);
  const u = h / 100;
  const yCote = b.maxY + 5 * u;
  const milieu = (b.minX + b.maxX) / 2;
  const largeur = `${(b.maxX - b.minX).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} m`;

  return (
    <svg
      viewBox={`${milieu - l / 2} ${(b.minY + b.maxY) / 2 - h / 2 + (cote ? 3 * u : 0)} ${l} ${h}`}
      className="block h-full w-full"
      aria-hidden="true"
    >
      {niveau.pieces.map((p) => (
        <polygon key={p.id} points={pts(p.contour)} fill={p.exterieure ? "none" : "#ffffff"} />
      ))}
      {niveau.murs.map((m, i) => {
        const { pleins, baies } = decouperMur(m, niveau.ouvertures, ext.get(m.id) ?? { a: 0, b: 0 });
        return (
          <g key={m.id}>
            {pleins
              .filter((t) => t.bas < 1e-6 && t.haut >= Math.min(m.hauteurM, 1) - 1e-6)
              .map((t, j) => (
                <polygon
                  key={j}
                  points={pts(rectangleTroncon(m, t.debut, t.fin))}
                  fill={m.hauteurM < 1.5 ? "#a1a1a6" : ENCRE}
                  {...(anime && {
                    className: "mur-trace",
                    pathLength: 1,
                    stroke: ENCRE,
                    strokeWidth: 0.03,
                    strokeDasharray: 1,
                    style: { animationDelay: `${i * 45}ms` },
                  })}
                />
              ))}
            {baies
              .filter((v) => v.ouverture.nature === "fenetre")
              .map((v) => (
                <polygon key={v.ouverture.id} points={pts(rectangleTroncon(m, v.debut, v.fin))} fill="#ffffff" stroke={ENCRE} strokeWidth={0.05} />
              ))}
          </g>
        );
      })}
      {cote && <g stroke="#6e6e73" strokeWidth={u * 0.35} fill="none">
        <path
          d={`M${b.minX} ${yCote}H${b.maxX}M${b.minX - u} ${yCote + u}l${2 * u} ${-2 * u}M${b.maxX - u} ${yCote + u}l${2 * u} ${-2 * u}`}
        />
        {/* Texte écrit en grand puis réduit : Chrome rend mal un corps inférieur à 1. */}
        <text
          transform={`translate(${milieu} ${yCote + 6 * u}) scale(${u / 100})`}
          fontSize={440}
          textAnchor="middle"
          fill="#6e6e73"
          stroke="none"
        >
          {largeur}
        </text>
      </g>}
      {children}
    </svg>
  );
}
