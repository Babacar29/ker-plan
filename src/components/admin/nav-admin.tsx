"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Banknote, Calculator, History, LayoutDashboard, Tags, Users } from "lucide-react";

const ONGLETS = [
  { href: "/admin", libelle: "Vue d'ensemble", Icone: LayoutDashboard },
  { href: "/admin/clients", libelle: "Clients", Icone: Users },
  { href: "/admin/formules", libelle: "Formules", Icone: Tags },
  { href: "/admin/paiements", libelle: "Paiements", Icone: Banknote },
  { href: "/admin/prix", libelle: "Prix du devis", Icone: Calculator },
  { href: "/admin/journal", libelle: "Journal", Icone: History },
];

/** Menu sur le côté ; en haut et défilant quand l'écran est trop étroit. */
export function NavAdmin() {
  const chemin = usePathname();
  const barre = useRef<HTMLDivElement>(null);

  // Écran étroit : la barre défile, et l'onglet ouvert doit rester visible.
  useEffect(() => {
    barre.current?.querySelector("[aria-current=page]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [chemin]);

  return (
    <nav aria-label="Administration" className="border-b border-border lg:w-56 lg:shrink-0 lg:border-r lg:border-b-0">
      <div ref={barre} className="flex gap-1 overflow-x-auto px-2 [scrollbar-width:none] sm:px-4 lg:sticky lg:top-0 lg:flex-col lg:px-3 lg:py-6">
        {ONGLETS.map((o) => {
          const actif = o.href === "/admin" ? chemin === o.href : chemin.startsWith(o.href);
          return (
            <Link
              key={o.href}
              href={o.href}
              aria-current={actif ? "page" : undefined}
              className={`flex items-center gap-3 border-b-2 px-3 py-3 text-sm whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset lg:rounded-[14px] lg:border-b-0 lg:py-2.5 ${
                actif ? "border-foreground font-semibold text-foreground lg:bg-muted" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <o.Icone className="hidden size-4 lg:block" aria-hidden="true" />
              {o.libelle}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
