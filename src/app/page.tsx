import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { getSession } from "@/lib/auth";
import { listerCatalogue } from "@/lib/banque-plans";
import { calculerCout } from "@/lib/cost-engine";
import { formaterFcfa, formaterM2, libelleChambres, libelleNiveaux } from "@/lib/format";
import { chargerCatalogues } from "@/lib/params";
import { calculerMetre, estPlanVectoriel, resumerPlan } from "@/lib/plan-vectoriel/metre";
import { listerProjets } from "@/lib/projets";
import { TuilePlan } from "@/components/plan-vectoriel/tuile-plan";
import { echelleCommune } from "@/components/plan-vectoriel/vignette-plan";
import { Button } from "@/components/ui/button";

export default async function AccueilPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [projets, catalogues] = await Promise.all([listerProjets(session.user.id), chargerCatalogues()]);
  if (projets.length === 0) return <PremierProjet admin={session.user.role === "admin"} />;

  const fiches = projets.map((projet) => {
    const plan = estPlanVectoriel(projet.planGenere) ? projet.planGenere : null;
    return { projet, plan, cout: plan && calculerCout(projet, catalogues, calculerMetre(plan)).totalFcfa };
  });
  const echelle = echelleCommune(fiches.flatMap((f) => f.plan ?? []));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] font-semibold tracking-tight sm:text-[34px]">Tes projets</h1>
        <Button nativeButton={false} render={<Link href="/nouveau"><Plus /> Nouveau projet</Link>} />
      </div>
      <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {fiches.map(({ projet, plan, cout }) => (
          <li key={projet.id}>
            <TuilePlan
              href={`/projets/${projet.id}`}
              plan={plan}
              echelle={echelle}
              absent="Plan à choisir"
              titre={projet.nom}
              detail={
                plan
                  ? `${formaterM2(Number(projet.surfaceBatieM2))} bâtis, ${libelleChambres(resumerPlan(plan).nbChambres)}, ${libelleNiveaux(projet.nbNiveaux).toLowerCase().replace("r+", "R+")}`
                  : "Ancien projet, sans plan mesuré"
              }
            >
              {cout !== null && <p className="mt-2 text-[17px] font-semibold tabular-nums">{formaterFcfa(cout)}</p>}
            </TuilePlan>
          </li>
        ))}
      </ul>
    </main>
  );
}

/** Aucun projet : on part directement d'un plan du catalogue. */
async function PremierProjet({ admin }: { admin: boolean }) {
  const catalogue = await listerCatalogue();
  const echelle = echelleCommune(catalogue.map((p) => p.plan));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-[28px] font-semibold tracking-tight text-balance sm:text-[34px]">Choisis le plan de ta future maison</h1>
      <p className="mt-2 mb-8 max-w-prose text-[17px] text-muted-foreground">
        {catalogue.length > 0
          ? "Son prix se calcule tout de suite, matériaux et main d'œuvre compris."
          : admin
            ? "Le catalogue est vide. Importe un plan tracé, puis valide-le pour créer ton premier projet."
            : "Les premiers plans arrivent bientôt."}
      </p>
      {catalogue.length === 0 ? (
        admin && <Button nativeButton={false} render={<Link href="/banque-plans">Ouvrir le catalogue</Link>} />
      ) : (
        <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {catalogue.map((p) => (
            <li key={p.id}>
              <TuilePlan
                href={`/nouveau?plan=${p.id}`}
                plan={p.plan}
                echelle={echelle}
                titre={p.nom}
                detail={`${formaterM2(p.resume.empriseM2)} au sol, ${libelleChambres(p.resume.nbChambres)}`}
              />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
