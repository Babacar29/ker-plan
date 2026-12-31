import type { ReactNode } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";

/** Une maison sur son terrain, avec son étiquette. `url` nulle : rien à dessiner. */
export function Lot({ href, url, titre, detail, mention, prix, children }: { href: string; url: string | null; titre: string; detail: string; mention?: string; prix?: string; children?: ReactNode }) {
  return (
    <li className="flex flex-col">
      <Link href={href} className="group relative block rounded-[22px] outline-none focus-visible:ring-3 focus-visible:ring-primary">
        <div className="flex aspect-[4/3] items-center justify-center">
          {url ? (
            // Dessin vectoriel calculé par l'app : rien à redimensionner.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" loading="lazy" className="h-full w-full object-contain transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-safe:group-hover:-translate-y-1.5 motion-safe:group-hover:scale-[1.02]" />
          ) : (
            <p className="rounded-[14px] bg-background px-4 py-2 text-sm">Pas encore dessinée</p>
          )}
        </div>
        <div className="relative -mt-7 w-fit max-w-full rounded-[18px] bg-background px-4 py-3">
          <h2 className="truncate text-[17px] leading-snug font-semibold tracking-tight">{titre}</h2>
          <p className="text-sm text-muted-foreground">{detail}</p>
          {mention && <p className="truncate text-sm text-muted-foreground">{mention}</p>}
          {prix && <p className="mt-0.5 text-[23px] leading-tight font-bold tracking-[-0.02em] whitespace-nowrap tabular-nums">{prix}</p>}
        </div>
      </Link>
      {children}
    </li>
  );
}

/** Le terrain vide qui suit la dernière maison. */
export function LotVide({ href, titre }: { href: string; titre: string }) {
  return (
    <li>
      <Link href={href} className="group relative flex aspect-[4/3] items-center justify-center rounded-[22px] outline-none focus-visible:ring-3 focus-visible:ring-primary">
        <svg viewBox="-1310 -1060 2620 2120" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M-233 -1044L1293 -292L233 1044L-1293 292Z" fill="#a9cd7c" />
          <path d="M-233 -1044L1293 -292L233 1044L-1293 292Z" fill="none" stroke="#f4efe4" strokeWidth="16" strokeDasharray="90 60" />
        </svg>
        <span className="relative flex h-13 items-center gap-2 rounded-[14px] bg-background px-5 font-semibold transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-safe:group-hover:scale-105">
          <Plus className="size-5" /> {titre}
        </span>
      </Link>
    </li>
  );
}

/** Page d'un bord à l'autre sur le bleu-vert, avec ses maisons en grille. */
export function Lotissement({ titre, aide, actions, children }: { titre: string; aide?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <main className="fond-marque flex-1">
      <div className="mx-auto w-full max-w-[1560px] px-4 pt-6 pb-10 sm:px-6 sm:pt-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[36px] leading-none font-bold tracking-[-0.035em] text-balance sm:text-[46px]">{titre}</h1>
            {aide && <p className="mt-3 max-w-prose text-[17px]">{aide}</p>}
          </div>
          {actions}
        </div>
        <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2 2xl:grid-cols-3">{children}</ul>
      </div>
    </main>
  );
}
