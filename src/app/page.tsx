import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { getSession } from "@/lib/auth";
import { listerCatalogue } from "@/lib/banque-plans";
import { calculerCout } from "@/lib/cost-engine";
import { CHOIX_DEFAUT, formaterFcfa, formaterM2, libelleChambres } from "@/lib/format";
import { urlMaquettePlan, urlMaquetteProjet } from "@/lib/url-maquette";
import { chargerCatalogues } from "@/lib/params";
import { calculerMetre, estPlanVectoriel, resumerPlan } from "@/lib/plan-vectoriel/metre";
import { listerProjets } from "@/lib/projets";
import { Lot, Lotissement, LotVide } from "@/components/lot";
import { Button } from "@/components/ui/button";

export default async function AccueilPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [projets, catalogues] = await Promise.all([listerProjets(session.user.id), chargerCatalogues()]);

  // Aucun projet : on part directement d'une maison du catalogue.
  if (projets.length === 0) {
    const catalogue = await listerCatalogue();
    const vide = session.user.role === "admin" ? "Le catalogue est vide. Importe un plan tracé, puis valide-le." : "Les premières maisons arrivent bientôt.";
    return (
      <Lotissement titre="Choisis ta future maison" aide={catalogue.length > 0 ? "Son prix se calcule tout de suite, matériaux et main d'œuvre compris." : vide}>
        {catalogue.map((p) => (
          <Lot
            key={p.id}
            href={`/nouveau?plan=${p.id}`}
            url={urlMaquettePlan(p.id)}
            titre={p.nom}
            detail={`${formaterM2(p.resume.empriseM2)} au sol, ${libelleChambres(p.resume.nbChambres)}`}
            prix={formaterFcfa(calculerCout(CHOIX_DEFAUT, catalogues, calculerMetre(p.plan)).totalFcfa)}
          />
        ))}
      </Lotissement>
    );
  }

  return (
    <Lotissement
      titre="Tes maisons"
      actions={<Button size="lg" nativeButton={false} render={<Link href="/nouveau"><Plus className="size-5" /> Nouvelle maison</Link>} />}
    >
      {projets.map((projet) => {
        const plan = estPlanVectoriel(projet.planGenere) ? projet.planGenere : null;
        return (
          <Lot
            key={projet.id}
            href={`/projets/${projet.id}`}
            url={plan && urlMaquetteProjet(projet)}
            titre={projet.nom}
            detail={plan ? `${formaterM2(Number(projet.surfaceBatieM2))} bâtis, ${libelleChambres(resumerPlan(plan).nbChambres)}` : "Ancien projet, plan à choisir"}
            prix={plan ? formaterFcfa(calculerCout(projet, catalogues, calculerMetre(plan)).totalFcfa) : undefined}
          />
        );
      })}
      <LotVide href="/nouveau" titre="Terrain libre" />
    </Lotissement>
  );
}
