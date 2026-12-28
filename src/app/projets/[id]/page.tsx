import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import { obtenirProjet } from "@/lib/projets";
import { nomPlanReference } from "@/lib/banque-plans";
import { chargerCatalogues } from "@/lib/params";
import { calculerCout } from "@/lib/cost-engine";
import { formaterFcfa, formaterM2, libelleNiveaux, STANDINGS, STRUCTURES, TOITURES } from "@/lib/format";
import { calculerMetre, estPlanVectoriel, resumerPlan } from "@/lib/plan-vectoriel/metre";
import { Devis } from "@/components/devis";
import { PlanAgrandissable } from "@/components/plan-vectoriel/plan-agrandissable";
import { ProjetActions } from "@/components/projet-actions";

export default async function ProjetPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [cle: string]: string | string[] | undefined }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;
  const projet = await obtenirProjet(Number(id), session.user.id);
  if (!projet) notFound();

  const plan = estPlanVectoriel(projet.planGenere) ? projet.planGenere : null;
  const entete = (
    <>
      <Link href="/" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Tes projets
      </Link>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] font-semibold tracking-tight sm:text-[34px]">{projet.nom}</h1>
        <ProjetActions projetId={projet.id} projetNom={projet.nom} />
      </div>
    </>
  );

  // Projet d'avant les plans vectoriels : il faut lui choisir un plan du catalogue.
  if (!plan) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {entete}
        <p className="max-w-prose text-[17px] text-muted-foreground">
          Ce projet utilise un ancien format de plan. Clique sur Modifier et choisis un plan du catalogue pour retrouver la 3D et le devis.
        </p>
      </main>
    );
  }

  const [catalogues, nomCatalogue, parametres] = await Promise.all([
    chargerCatalogues(),
    // Le projet garde sa copie du plan, mais suit le nom du catalogue tant que le plan y est.
    projet.planReferenceId === null ? null : nomPlanReference(projet.planReferenceId),
    searchParams,
  ]);
  const estimation = calculerCout(projet, catalogues, calculerMetre(plan));
  const nomPlan = nomCatalogue ?? plan.nom;
  const devis = <Devis estimation={estimation} toitureTuile={projet.typeToiture === "tuile"} />;
  const reperes: [string, string][] = [
    ["Plan", nomPlan],
    ["Surface bâtie", formaterM2(Number(projet.surfaceBatieM2))],
    ["Surface habitable", formaterM2(resumerPlan(plan).surfaceHabitableM2)],
    ["Terrain", formaterM2(Number(projet.surfaceTerrainM2))],
    ["Niveaux", libelleNiveaux(projet.nbNiveaux)],
    ["Structure", STRUCTURES[projet.typeStructure]],
    ["Toiture", TOITURES[projet.typeToiture]],
    ["Finitions", STANDINGS[projet.standing]],
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      {entete}
      {/* Sur téléphone, le devis passe sous la vue 3D : le prix se lit d'abord ici. */}
      <p className="-mt-2 mb-5 text-[21px] font-semibold tracking-tight tabular-nums lg:hidden">{formaterFcfa(estimation.totalFcfa)}</p>
      <div className="grid gap-10 lg:grid-cols-[1fr_360px] lg:gap-12">
        <div className="min-w-0 lg:sticky lg:top-20 lg:self-start">
          <div className="overflow-hidden rounded-lg border border-border">
            {/* Paramètre posé par la création et la modification : le devis tout juste calculé s'ouvre en grand. */}
            <PlanAgrandissable
              plan={plan}
              titre={projet.nom}
              detail={`${nomPlan}, ${formaterFcfa(estimation.totalFcfa)}`}
              volet={devis}
              ouvertAuDepart={parametres["plein-ecran"] === "1"}
            />
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
            {reperes.map(([libelle, valeur]) => (
              <div key={libelle}>
                <dt className="text-[13px] text-muted-foreground">{libelle}</dt>
                <dd className="text-[15px] font-semibold">{valeur}</dd>
              </div>
            ))}
          </dl>
        </div>
        <section aria-label="Devis">{devis}</section>
      </div>
    </main>
  );
}
