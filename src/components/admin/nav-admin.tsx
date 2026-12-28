"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ONGLETS = [
  { href: "/admin", libelle: "Vue d'ensemble" },
  { href: "/admin/clients", libelle: "Clients" },
  { href: "/admin/formules", libelle: "Formules" },
  { href: "/admin/paiements", libelle: "Paiements" },
  { href: "/admin/prix", libelle: "Prix du devis" },
  { href: "/admin/journal", libelle: "Journal" },
];

export function NavAdmin() {
  const chemin = usePathname();
  const barre = useRef<HTMLDivElement>(null);

  // Sur téléphone la barre défile : l'onglet ouvert doit rester visible.
  useEffect(() => {
    barre.current?.querySelector("[aria-current=page]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [chemin]);

  return (
    <nav aria-label="Administration" className="border-b border-border">
      <div ref={barre} className="mx-auto flex w-full max-w-6xl gap-1 overflow-x-auto px-2 [scrollbar-width:none] sm:px-4">
        {ONGLETS.map((o) => {
          const actif = o.href === "/admin" ? chemin === o.href : chemin.startsWith(o.href);
          return (
            <Link
              key={o.href}
              href={o.href}
              aria-current={actif ? "page" : undefined}
              className={`border-b-2 px-3 py-3 text-sm whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset ${
                actif ? "border-foreground font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {o.libelle}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
