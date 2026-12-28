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
    <main className="mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12 lg:pb-16">
      <h1 className="mb-8 text-[28px] font-semibold tracking-tight sm:text-[34px]">Nouveau projet</h1>
      <NouveauProjetForm plansDisponibles={plansDisponibles} catalogues={catalogues} planInitialId={planInitialId} />
    </main>
  );
}
