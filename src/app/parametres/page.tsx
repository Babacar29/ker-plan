import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { chargerCatalogues } from "@/lib/params";
import { ParametresEditor } from "@/components/parametres-editor";

export default async function ParametresPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const catalogues = await chargerCatalogues();

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[34px]">Paramètres</h1>
      <p className="mt-2 mb-10 max-w-prose text-[17px] text-muted-foreground">
        Mets ici les prix de tes fournisseurs. Le devis de tous les projets se recalcule aussitôt.
      </p>
      <ParametresEditor {...catalogues} />
    </main>
  );
}
