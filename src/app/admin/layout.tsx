import type { Metadata } from "next";
import { NavAdmin } from "@/components/admin/nav-admin";
import { exigerAdmin } from "@/lib/acces";

export const metadata: Metadata = { title: "Admin | Kër Plan", robots: { index: false } };

/** Contrôle répété dans chaque page : une mise en page ne se recalcule pas à chaque navigation. */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await exigerAdmin();
  return (
    <>
      <NavAdmin />
      {children}
    </>
  );
}
