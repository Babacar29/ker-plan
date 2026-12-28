import type { Metadata } from "next";
import { NavAdmin } from "@/components/admin/nav-admin";
import { exigerAdmin } from "@/lib/acces";

export const metadata: Metadata = { title: "Admin | Kër Plan", robots: { index: false } };

/** Contrôle répété dans chaque page : une mise en page ne se recalcule pas à chaque navigation. */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await exigerAdmin();
  return (
    // Grand écran : la marge de droite égale au menu garde le contenu centré, sous l'en-tête.
    <div className="w-full flex-1 lg:flex min-[1600px]:pr-56">
      <NavAdmin />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
