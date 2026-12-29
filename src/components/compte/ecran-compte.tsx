import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { URL_MAQUETTE_ACCUEIL } from "@/lib/url-maquette";

/** Connexion et inscription : une maison sur son terrain, et le formulaire à côté. */
export function EcranCompte({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <main className="grid flex-1 content-start gap-4 fond-marque p-4 lg:grid-cols-[1fr_440px] lg:content-stretch lg:gap-6">
      <div className="flex flex-col lg:p-5">
        <Logo />
        <p className="mt-5 max-w-[17ch] text-[32px] leading-[1.03] font-bold tracking-[-0.035em] text-balance sm:text-[46px] xl:text-[58px]">
          Connais le prix de ta maison avant de poser la première pierre
        </p>
        <div className="relative h-44 sm:h-72 lg:h-auto lg:min-h-80 lg:flex-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- dessin vectoriel calculé par l'app */}
          <img src={URL_MAQUETTE_ACCUEIL} alt="" className="absolute inset-0 h-full w-full object-contain" />
        </div>
      </div>
      <div className="flex flex-col justify-center rounded-[22px] bg-background p-6 sm:p-10">
        <h1 className="mb-7 text-[30px] leading-none font-bold tracking-[-0.03em]">{titre}</h1>
        {children}
      </div>
    </main>
  );
}
