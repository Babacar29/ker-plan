import type { ReactNode } from "react";
import Link from "next/link";
import { formaterDate } from "@/lib/format";
import { PAR_PAGE } from "@/lib/admin";

export function PageAdmin({ titre, aide, actions, children }: { titre: string; aide?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-none font-bold tracking-[-0.03em] sm:text-[38px]">{titre}</h1>
          {aide && <p className="mt-2 max-w-prose text-[15px] text-muted-foreground">{aide}</p>}
        </div>
        {actions}
      </div>
      {children}
    </main>
  );
}

export function Etiquette({ ton = "neutre", children }: { ton?: "neutre" | "alerte" | "danger"; children: ReactNode }) {
  const couleurs = { neutre: "bg-muted text-foreground", alerte: "bg-amber-100 text-amber-900", danger: "bg-destructive/10 text-destructive" };
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[13px] whitespace-nowrap ${couleurs[ton]}`}>{children}</span>;
}

export function EtiquettesCompte({ role, suspenduLe }: { role: "client" | "admin"; suspenduLe: Date | null }) {
  return (
    <>
      {role === "admin" && <Etiquette>Admin</Etiquette>}
      {suspenduLe && <Etiquette ton="danger">Suspendu</Etiquette>}
    </>
  );
}

export const dateOuTiret = (d: Date | null) => (d ? formaterDate(d) : "Jamais");

/** Numéro de page lu dans l'adresse ; 1 si absent ou farfelu. */
export function lirePage(valeur: string | string[] | undefined): number {
  const n = Number(valeur);
  return Number.isInteger(n) && n > 0 && n < 100_000 ? n : 1;
}

export function Pagination({ page, total, adresse }: { page: number; total: number; adresse: (page: number) => string }) {
  const pages = Math.ceil(total / PAR_PAGE);
  if (pages <= 1) return null;
  const lien = "text-primary hover:underline";
  return (
    <nav aria-label="Pages" className="mt-6 flex items-center gap-6 text-sm">
      {page > 1 && <Link className={lien} href={adresse(page - 1)}>Précédent</Link>}
      <span className="text-muted-foreground">Page {page} sur {pages}</span>
      {page < pages && <Link className={lien} href={adresse(page + 1)}>Suivant</Link>}
    </nav>
  );
}
