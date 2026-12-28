"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleUserRound, LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

const ADMIN = { href: "/admin", libelle: "Admin", sections: ["/admin"] };
const LIENS: { href: string; libelle: string; sections: string[] }[] = [
  { href: "/", libelle: "Projets", sections: ["/projets", "/nouveau"] },
  { href: "/banque-plans", libelle: "Catalogue", sections: ["/banque-plans"] },
];

/** Navigation commune. Absente des écrans de connexion et d'inscription. */
export function Entete({ admin }: { admin: boolean }) {
  const chemin = usePathname();
  if (chemin.startsWith("/login") || chemin.startsWith("/signup")) return null;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 sm:gap-8 sm:px-6">
        <Link href="/" aria-label="Ker Plan, accueil" className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Logo compact />
        </Link>
        <nav aria-label="Principale" className="flex flex-1 items-center sm:gap-2">
          {[...LIENS, ...(admin ? [ADMIN] : [])].map((l) => {
            const actif = chemin === l.href || l.sections.some((s) => chemin.startsWith(s));
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={actif ? "page" : undefined}
                className={`rounded-full px-2.5 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-3 ${
                  actif ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {l.libelle}
              </Link>
            );
          })}
        </nav>
        <Button
          variant="ghost"
          size="icon"
          nativeButton={false}
          render={
            <Link href="/compte" aria-label="Mon compte" title="Mon compte" aria-current={chemin === "/compte" ? "page" : undefined}>
              <CircleUserRound />
            </Link>
          }
        />
        <form action={logoutAction} className="-ml-3 sm:-ml-7">
          <Button type="submit" variant="ghost" size="icon" aria-label="Se déconnecter" title="Se déconnecter">
            <LogOut />
          </Button>
        </form>
      </div>
    </header>
  );
}
