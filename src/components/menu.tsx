"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleUserRound, House, LayoutGrid, SlidersHorizontal } from "lucide-react";
import { LogoMark } from "@/components/logo";

const ADMIN = { href: "/admin", libelle: "Admin", sections: ["/admin"], Icone: SlidersHorizontal };
const LIENS = [
  { href: "/", libelle: "Projets", sections: ["/projets", "/nouveau"], Icone: House },
  { href: "/banque-plans", libelle: "Catalogue", sections: ["/banque-plans"], Icone: LayoutGrid },
  { href: "/compte", libelle: "Compte", sections: ["/compte"], Icone: CircleUserRound },
];

/** Navigation commune, sur le côté ; en bas sur téléphone, à portée de pouce. Absente des écrans de connexion. */
export function Menu({ admin }: { admin: boolean }) {
  const chemin = usePathname();
  if (chemin.startsWith("/login") || chemin.startsWith("/signup")) return null;

  return (
    <nav
      data-menu
      aria-label="Principale"
      className="fixed z-40 flex bg-background max-md:inset-x-0 max-md:bottom-0 max-md:justify-around max-md:border-t max-md:border-border max-md:px-2 max-md:pt-2 max-md:pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:top-4 md:left-4 md:w-23 md:flex-col md:gap-1 md:rounded-[22px] md:p-2 md:ring-1 md:ring-foreground/8"
    >
      <Link href="/" aria-label="Kër Plan, accueil" className="flex justify-center rounded-[14px] py-2 text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-md:hidden">
        <LogoMark className="size-9" />
      </Link>
      {[...LIENS, ...(admin ? [ADMIN] : [])].map(({ href, libelle, sections, Icone }) => {
        const actif = chemin === href || sections.some((s) => chemin.startsWith(s));
        return (
          <Link
            key={href}
            href={href}
            aria-current={actif ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-1 rounded-[14px] text-[13px] font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-md:h-15 max-md:min-w-19 max-md:px-2 md:h-17 ${
              actif ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Icone className="size-5.5" aria-hidden="true" />
            {libelle}
          </Link>
        );
      })}
    </nav>
  );
}
