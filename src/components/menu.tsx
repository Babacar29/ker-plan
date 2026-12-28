"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleUserRound, House, LayoutGrid, LogOut, SlidersHorizontal } from "lucide-react";
import { logoutAction } from "@/app/actions";
import { LogoMark } from "@/components/logo";

const ADMIN = { href: "/admin", libelle: "Admin", sections: ["/admin"], Icone: SlidersHorizontal };
const SOUS_MENU_ADMIN = [
  { href: "/admin", libelle: "Résumé" },
  { href: "/admin/clients", libelle: "Clients" },
  { href: "/admin/formules", libelle: "Formules" },
  { href: "/admin/paiements", libelle: "Paiements" },
  { href: "/admin/prix", libelle: "Prix" },
  { href: "/admin/journal", libelle: "Journal" },
];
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
      className="fixed z-40 flex bg-background max-md:inset-x-0 max-md:bottom-0 max-md:justify-around max-md:border-t max-md:border-border max-md:px-2 max-md:pt-2 max-md:pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:top-4 md:left-4 md:w-28 md:flex-col md:gap-1 md:rounded-[22px] md:p-2 md:ring-1 md:ring-foreground/8 max-md:flex-wrap md:max-h-[calc(100dvh-2rem)]"
    >
      {/* Fenêtre basse : les liens défilent, la déconnexion reste en vue. */}
      <div className="ascenseur-fin max-md:contents md:flex md:min-h-0 md:flex-col md:gap-1 md:overflow-y-auto">
        <Link href="/" aria-label="Kër Plan, accueil" className="flex justify-center rounded-[14px] py-2 text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-md:hidden">
          <LogoMark className="size-9" />
        </Link>
        {[...LIENS, ...(admin ? [ADMIN] : [])].map(({ href, libelle, sections, Icone }) => {
          const actif = chemin === href || sections.some((s) => chemin.startsWith(s));
          return (
            <Link
              key={href}
              href={href}
              aria-current={!actif ? undefined : chemin === href ? "page" : true}
              className={`flex flex-col items-center justify-center gap-1 rounded-[14px] text-[13px] font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-md:h-15 max-md:min-w-19 max-md:px-2 md:h-17 md:shrink-0 ${
                actif ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icone className="size-5.5" aria-hidden="true" />
              {libelle}
            </Link>
          );
        })}
        {admin && chemin.startsWith("/admin") && <SousMenuAdmin chemin={chemin} />}
      </div>
      {/* Sur téléphone, la déconnexion est dans Compte. */}
      <form action={logoutAction} className="shrink-0 border-t border-border pt-1 max-md:hidden">
        <button
          type="submit"
          className="flex h-15 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-[14px] text-[13px] font-semibold whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
          <LogOut className="size-5" aria-hidden="true" />
          Se déconnecter
        </button>
      </form>
    </nav>
  );
}

/** Pages de l'admin, sous son bouton ; sur téléphone, une ligne au-dessus de la barre. */
function SousMenuAdmin({ chemin }: { chemin: string }) {
  return (
    <ul
      data-sous-menu
      aria-label="Administration"
      className="flex max-md:order-first max-md:mb-2 max-md:basis-full md:mt-1 md:ml-3 md:flex-col md:gap-0.5 md:border-l md:border-input md:pl-1"
    >
      {SOUS_MENU_ADMIN.map(({ href, libelle }) => {
        const actif = href === "/admin" ? chemin === href : chemin.startsWith(href);
        return (
          <li key={href} className="shrink-0 max-md:grow">
            <Link
              href={href}
              aria-current={actif ? "page" : undefined}
              className={`flex items-center rounded-[10px] text-[13px] transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset max-md:h-11 max-md:justify-center md:h-9 md:px-1.5 ${
                actif ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {libelle}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
