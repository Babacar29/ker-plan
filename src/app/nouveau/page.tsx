import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { listerCatalogue } from "@/lib/banque-plans";
import { chargerCatalogues } from "@/lib/params";
import { NouveauProjetForm } from "@/components/nouveau-projet-form";

export default async function NouveauProjetPage({ searchParams }: { searchParams: Promise<{ [cle: string]: string | string[] | undefined }> }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const [plansDisponibles, catalogues, { plan }] = await Promise.all([listerCatalogue(), chargerCatalogues(), searchParams]);
  const planInitialId = plansDisponibles.find((p) => p.id === Number(plan))?.id ?? null;

  return (
    <main className="fond-marque flex-1">
      <div className="mx-auto w-full max-w-[1560px] px-4 pt-5 sm:px-6 lg:py-4 lg:pr-4">
        <NouveauProjetForm plansDisponibles={plansDisponibles} catalogues={catalogues} planInitialId={planInitialId} />
      </div>
    </main>
  );
}
