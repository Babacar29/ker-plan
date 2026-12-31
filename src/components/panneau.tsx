import type { ReactNode } from "react";

/** Une feuille blanche posée sur le bleu-vert : compte, messages, anciens plans. */
export function Panneau({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <main className="fond-marque flex-1">
      <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
        <h1 className="mb-6 text-[36px] leading-none font-bold tracking-[-0.035em] text-balance break-words sm:text-[46px]">{titre}</h1>
        <div className="space-y-8 rounded-[22px] bg-background p-5 sm:p-8">{children}</div>
      </div>
    </main>
  );
}
