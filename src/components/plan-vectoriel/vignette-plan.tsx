import type { ReactNode } from "react";
import { decouperMur, emprise, prolongements, rectangleTroncon } from "@/lib/plan-vectoriel/decoupe";
import type { PlanVectoriel, Point } from "@/lib/plan-vectoriel/types";

const pts = (poly: Point[]) => poly.map((p) => `${p.x},${p.y}`).join(" ");
const ENCRE = "#032c2f";

/** Un niveau au trait, en petit. Cadre 4:3, sans interaction. */
export function VignettePlan({
  plan,
  indexNiveau,
  children,
}: {
  plan: PlanVectoriel;
  indexNiveau: number;
  /** Dessiné par-dessus, dans le repère du plan (mètres). */
  children?: ReactNode;
}) {
  const niveau = plan.niveaux[indexNiveau];
  if (!niveau?.murs.length) return null;
  const b = emprise(niveau);
  const h = Math.max(8, b.maxY - b.minY, (b.maxX - b.minX) * 0.75) * 1.3;
  const l = (h * 4) / 3;
  const ext = prolongements(niveau);
  const milieu = (b.minX + b.maxX) / 2;

  return (
    <svg
      viewBox={`${milieu - l / 2} ${(b.minY + b.maxY) / 2 - h / 2} ${l} ${h}`}
      className="block h-full w-full"
      aria-hidden="true"
    >
      {niveau.pieces.map((p) => (
        <polygon key={p.id} points={pts(p.contour)} fill={p.exterieure ? "none" : "#ffffff"} />
      ))}
      {niveau.murs.map((m) => {
        const { pleins, baies } = decouperMur(m, niveau.ouvertures, ext.get(m.id) ?? { a: 0, b: 0 });
        return (
          <g key={m.id}>
            {pleins
              .filter((t) => t.bas < 1e-6 && t.haut >= Math.min(m.hauteurM, 1) - 1e-6)
              .map((t, j) => (
                <polygon
                  key={j}
                  points={pts(rectangleTroncon(m, t.debut, t.fin))}
                  fill={m.hauteurM < 1.5 ? "#8fa5a5" : ENCRE}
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
      {children}
    </svg>
  );
}
