import type { ReactNode } from "react";
import Link from "next/link";
import type { PlanVectoriel } from "@/lib/plan-vectoriel/types";
import { VignettePlan } from "./vignette-plan";

/** Une maison dans une liste : son dessin, son nom, l'essentiel. */
export function TuilePlan({
  href,
  plan,
  echelle,
  imageUrl,
  absent,
  titre,
  detail,
  children,
}: {
  href: string;
  plan: PlanVectoriel | null;
  echelle?: number;
  /** Montrée quand il n'y a pas de tracé. */
  imageUrl?: string | null;
  absent?: string;
  titre: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <Link href={href} className="group block rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <div className="aspect-[4/3] overflow-hidden rounded-lg bg-muted transition-colors group-hover:bg-[#ebebee]">
        {plan ? (
          <VignettePlan plan={plan} echelle={echelle} />
        ) : imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="h-full w-full object-contain p-4 mix-blend-multiply" />
        ) : (
          <p className="flex h-full items-center justify-center text-sm text-muted-foreground">{absent}</p>
        )}
      </div>
      <h2 className="mt-3 text-[17px] leading-snug font-semibold tracking-tight">{titre}</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{detail}</p>
      {children}
    </Link>
  );
}
