import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { VignettePlan } from "@/components/plan-vectoriel/vignette-plan";
import { EXEMPLE_VILLA_OPENPLAN3D } from "@/lib/plan-vectoriel/exemple-villa";
import { importerOpenPlan3D } from "@/lib/plan-vectoriel/import-openplan3d";

const { plan } = importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D);

/** Connexion et inscription : le formulaire, à côté d'un plan qui se trace. */
export function EcranCompte({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="mb-8 text-[34px] font-semibold tracking-tight">{titre}</h1>
          {children}
        </div>
      </div>
      <aside className="hidden flex-col justify-center gap-6 bg-muted px-12 py-10 lg:flex">
        <div className="mx-auto w-full max-w-2xl">
          <VignettePlan plan={plan} anime />
        </div>
        <p className="mx-auto max-w-md text-center text-[21px] leading-snug font-semibold tracking-tight text-balance">
          Connais le prix de ta maison avant de poser la première pierre.
        </p>
      </aside>
    </main>
  );
}
