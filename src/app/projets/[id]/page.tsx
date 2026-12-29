import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { obtenirProjet } from "@/lib/projets";
import { nomPlanReference } from "@/lib/banque-plans";
import { chargerCatalogues } from "@/lib/params";
import { calculerCout } from "@/lib/cost-engine";
import { BRIQUES, formaterM2, libelleChambres, libelleNiveaux, STANDINGS, STRUCTURES, TOITURES } from "@/lib/format";
import { porteEntree, SANS_ENTREE } from "@/lib/plan-vectoriel/entree";
import { calculerMetre, estPlanVectoriel, resumerPlan } from "@/lib/plan-vectoriel/metre";
import { Devis } from "@/components/devis";
import { Panneau } from "@/components/panneau";
import { ProjetActions } from "@/components/projet-actions";
import { Reperes, SceneMaison } from "@/components/scene-maison";
import { urlMaquetteProjet } from "@/lib/url-maquette";

export default async function ProjetPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;
  const projet = await obtenirProjet(Number(id), session.user.id);
  if (!projet) notFound();

  const plan = estPlanVectoriel(projet.planGenere) ? projet.planGenere : null;
  const actions = <ProjetActions projetId={projet.id} projetNom={projet.nom} />;

  // Projet d'avant les plans vectoriels : il faut lui choisir un plan du catalogue.
  if (!plan) {
    return (
      <Panneau titre={projet.nom}>
        <p className="text-[17px]">
          Ce projet utilise un ancien format de plan. Clique sur Modifier et choisis un plan du catalogue pour retrouver la 3D et le devis.
        </p>
        {actions}
      </Panneau>
    );
  }

  const [catalogues, nomCatalogue] = await Promise.all([
    chargerCatalogues(),
    // Le projet garde sa copie du plan, mais suit le nom du catalogue tant que le plan y est.
    projet.planReferenceId === null ? null : nomPlanReference(projet.planReferenceId),
  ]);
  const resume = resumerPlan(plan);

  return (
    <SceneMaison
      plan={plan}
      url={urlMaquetteProjet(projet)}
      retour={{ href: "/", libelle: "Tes maisons" }}
      titre={projet.nom}
      detail={`${formaterM2(Number(projet.surfaceBatieM2))} au sol, ${resume.nbNiveaux > 1 ? `${libelleNiveaux(resume.nbNiveaux)}, ` : ""}${libelleChambres(resume.nbChambres)}`}
    >
      {!porteEntree(plan) && <p className="mb-5 rounded-[14px] bg-amber-50 p-4 text-sm text-amber-900">{SANS_ENTREE}</p>}
      <Devis estimation={calculerCout(projet, catalogues, calculerMetre(plan))} />
      <div className="mt-5 border-t border-border pt-5">
        <Reperes
          faits={[
            ["Plan", nomCatalogue ?? plan.nom],
            ["Terrain", formaterM2(Number(projet.surfaceTerrainM2))],
            ["Surface habitable", formaterM2(resume.surfaceHabitableM2)],
            ["Niveaux", libelleNiveaux(projet.nbNiveaux)],
            ["Murs", STRUCTURES[projet.typeStructure]],
            ["Parpaings", BRIQUES[projet.modeBriques]],
            ["Toiture", TOITURES[projet.typeToiture]],
            ["Finitions", STANDINGS[projet.standing]],
          ]}
        />
      </div>
      <div className="mt-5 border-t border-border pt-4">{actions}</div>
    </SceneMaison>
  );
}
