import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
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
    <main className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8 lg:pb-16">
      <Link href={`/projets/${projet.id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> {projet.nom}
      </Link>
      <h1 className="mb-8 text-[28px] font-semibold tracking-tight sm:text-[34px]">Modifier le projet</h1>
      <NouveauProjetForm projetExistant={projet} plansDisponibles={plansDisponibles} catalogues={catalogues} />
    </main>
  );
}
