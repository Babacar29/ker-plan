"use client";

import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Box, ChevronLeft, Footprints, Ruler } from "lucide-react";
import { PleinEcran } from "@/components/plein-ecran";
import { Button } from "@/components/ui/button";
import type { PlanVectoriel } from "@/lib/plan-vectoriel/types";

// La 3D pèse lourd : elle ne se télécharge qu'à la première ouverture.
const VisionneusePlan = dynamic(() => import("@/components/plan-vectoriel/visionneuse-plan").then((m) => m.VisionneusePlan), { ssr: false });
const VisiteGuidee = dynamic(() => import("@/components/plan-vectoriel/visite-guidee").then((m) => m.VisiteGuidee), { ssr: false });

/** La maison remplit l'écran, le panneau blanc flotte à droite. Sur téléphone, il passe dessous. */
export function SceneMaison({
  plan,
  url,
  retour,
  titre,
  detail,
  outils,
  fondInitial = false,
  children,
}: {
  plan: PlanVectoriel;
  url: string;
  retour: { href: string; libelle: string };
  titre: string;
  detail: string;
  /** Petites actions à côté du titre. */
  outils?: ReactNode;
  /** Montre l'image d'origine sous le plan coté, pour relire un tracé. */
  fondInitial?: boolean;
  /** Contenu du panneau blanc. */
  children: ReactNode;
}) {
  const [vue, setVue] = useState<"maison" | "2d" | "visite" | null>(null);
  const [indexNiveau, setIndexNiveau] = useState(plan.niveaux.length - 1);
  const fermer = () => setVue(null);

  return (
    <main className="fond-marque flex-1 lg:flex lg:h-dvh lg:flex-none lg:overflow-hidden">
      <div className="relative flex min-w-0 flex-1 flex-col px-4 pt-5 sm:px-6 lg:py-7">
        <div className="relative z-10 self-start">
          <Link href={retour.href} className="-ml-1 inline-flex items-center gap-1 rounded-md pr-2 text-[15px] font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-primary">
            <ChevronLeft className="size-4.5" aria-hidden="true" /> {retour.libelle}
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="max-w-[22ch] text-[36px] leading-[1.02] font-bold tracking-[-0.035em] text-balance break-words sm:text-[46px]">{titre.replace(/(\d) m\b/g, "$1\u00a0m")}</h1>
            {outils}
          </div>
          <p className="mt-2 text-[17px]">{detail}</p>
        </div>

        <div className="relative my-4 h-[44dvh] min-h-64 lg:absolute lg:inset-0 lg:my-0 lg:h-auto lg:px-6 lg:pt-28 lg:pb-24">
          {/* eslint-disable-next-line @next/next/no-img-element -- dessin vectoriel calculé par l'app */}
          <img src={`${url}&niveau=${indexNiveau}`} alt={`${titre}, vue du dessus, meublée`} className="h-full w-full object-contain" />
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 lg:mt-auto">
          <Button type="button" size="lg" className="max-sm:w-full" onClick={() => setVue("visite")}>
            <Footprints className="size-5" /> Visiter la maison
          </Button>
          <Button type="button" size="lg" variant="outline" className="border-transparent max-sm:flex-1" onClick={() => setVue("maison")}>
            <Box className="size-5" /> Voir en 3D
          </Button>
          <Button type="button" size="lg" variant="outline" className="border-transparent max-sm:flex-1" onClick={() => setVue("2d")}>
            <Ruler className="size-5" /> Plan coté
          </Button>
          {plan.niveaux.length > 1 && (
            <div role="group" aria-label="Niveau montré" className="grid grid-cols-2 gap-1 rounded-[14px] bg-background p-1 max-sm:w-full sm:flex">
              {plan.niveaux.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  aria-pressed={n.index === indexNiveau}
                  onClick={() => setIndexNiveau(n.index)}
                  className={`h-10 flex-1 rounded-[10px] px-3.5 text-[15px] font-semibold whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${n.index === indexNiveau ? "bg-muted" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {n.nom}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <section aria-label="Détail" className="relative z-10 mx-4 my-5 rounded-[22px] bg-background p-5 sm:mx-6 sm:p-6 lg:my-4 lg:mr-4 lg:ml-0 lg:w-[380px] lg:shrink-0 lg:self-start lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto ascenseur-fin xl:w-[410px]">
        {children}
      </section>

      <PleinEcran ouvert={vue === "maison" || vue === "2d"} onFermer={fermer} titre={titre} detail={detail}>
        {vue !== null && vue !== "visite" && <VisionneusePlan plan={plan} vueInitiale={vue} fondInitial={fondInitial} />}
      </PleinEcran>
      {vue === "visite" && <VisiteGuidee plan={plan} onFermer={fermer} />}
    </main>
  );
}

/** Quelques faits, en deux colonnes. */
export function Reperes({ faits }: { faits: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-5 gap-y-3.5">
      {faits.map(([libelle, valeur]) => (
        <div key={libelle}>
          <dt className="text-sm text-muted-foreground">{libelle}</dt>
          <dd className="text-[15px] font-semibold">{valeur}</dd>
        </div>
      ))}
    </dl>
  );
}
