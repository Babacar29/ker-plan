import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { obtenirProjet } from "@/lib/projets";
import { listerCatalogue } from "@/lib/banque-plans";
import { chargerCatalogues } from "@/lib/params";
import { NouveauProjetForm } from "@/components/nouveau-projet-form";

export default async function ModifierProjetPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;
  const projet = await obtenirProjet(Number(id), session.user.id);
  if (!projet) notFound();

  const [plansDisponibles, catalogues] = await Promise.all([listerCatalogue(), chargerCatalogues()]);

  return (
    <main className="fond-marque flex-1">
      <div className="mx-auto w-full max-w-[1560px] px-4 pt-5 sm:px-6 lg:py-4 lg:pr-4">
        <NouveauProjetForm projetExistant={projet} plansDisponibles={plansDisponibles} catalogues={catalogues} />
      </div>
    </main>
  );
}
