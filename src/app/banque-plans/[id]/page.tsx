import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { exigerSession } from "@/lib/acces";
import { obtenirPlanReference, planVisible } from "@/lib/banque-plans";
import { validerPlanReferenceAction } from "@/app/banque-plans/actions";
import { calculerCout } from "@/lib/cost-engine";
import { CHOIX_DEFAUT, formaterFcfa, formaterM2, libelleChambres, libelleNiveaux, nombre } from "@/lib/format";
import { urlMaquettePlan } from "@/lib/url-maquette";
import { chargerCatalogues } from "@/lib/params";
import { porteEntree, SANS_ENTREE } from "@/lib/plan-vectoriel/entree";
import { calculerMetre, resumerPlan } from "@/lib/plan-vectoriel/metre";
import { RenommerPlan } from "@/components/banque-plans/renommer-plan";
import { SupprimerPlan } from "@/components/banque-plans/supprimer-plan";
import { Panneau } from "@/components/panneau";
import { Reperes, SceneMaison } from "@/components/scene-maison";
import { Button } from "@/components/ui/button";

export default async function BanquePlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = (await exigerSession()).role === "admin";

  const { id } = await params;
  const ligne = await obtenirPlanReference(Number(id));
  if (!ligne || !planVisible(ligne, admin)) notFound();

  const plan = ligne.planVectoriel;
  const nom = ligne.nom ?? ligne.source ?? `Plan ${ligne.id}`;
  const outils = admin && (
    <div key="outils" className="flex gap-1 rounded-[14px] bg-background p-1">
      <RenommerPlan id={ligne.id} nom={nom} />
      <SupprimerPlan id={ligne.id} nom={nom} />
    </div>
  );

  if (!plan) {
    return (
      <Panneau titre={nom}>
        <p className="text-[17px]">Ancien plan, enregistré comme simple image. Il doit être tracé puis importé pour servir à un projet.</p>
        {ligne.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ligne.imageUrl} alt="Plan d'origine" className="max-h-[70dvh] rounded-lg border border-border" />
        )}
        {outils}
      </Panneau>
    );
  }

  const valide = ligne.statut === "valide";
  const resume = resumerPlan(plan);
  const prix = calculerCout(CHOIX_DEFAUT, await chargerCatalogues(), calculerMetre(plan)).totalFcfa;

  return (
    <SceneMaison
      plan={plan}
      url={urlMaquettePlan(ligne.id)}
      retour={{ href: "/banque-plans", libelle: "Catalogue" }}
      titre={nom}
      detail={`${formaterM2(resume.empriseM2)} au sol, ${libelleChambres(resume.nbChambres)}`}
      outils={outils}
      fondInitial={!valide}
    >
      <p className="text-sm text-muted-foreground">Coût estimé</p>
      <p className="mt-0.5 text-[38px] leading-tight font-bold tracking-[-0.025em] whitespace-nowrap tabular-nums">{formaterFcfa(prix)}</p>
      <p className="mt-1 text-sm text-muted-foreground">Avec des parpaings et un toit en dalle.</p>

      {!porteEntree(plan) && <p className="mt-5 rounded-[14px] bg-amber-50 p-4 text-sm text-amber-900">{SANS_ENTREE}</p>}
      {!valide && (
        <div className="mt-5 rounded-[14px] bg-amber-50 p-4 text-sm text-amber-900">
          <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4" aria-hidden="true" /> À relire avant de valider</p>
          <p className="mt-1">Ouvre le plan coté pour comparer le tracé avec l&apos;image d&apos;origine.</p>
          {(ligne.avertissements?.length ?? 0) > 0 && (
            <ul className="mt-2 list-disc pl-5">{ligne.avertissements!.map((a, i) => <li key={i}>{a}</li>)}</ul>
          )}
        </div>
      )}
      {valide ? (
        <Button size="lg" className="mt-5 w-full" nativeButton={false} render={<Link href={`/nouveau?plan=${ligne.id}`}>Choisir cette maison</Link>} />
      ) : (
        <form action={validerPlanReferenceAction.bind(null, ligne.id)}>
          <Button type="submit" size="lg" className="mt-5 w-full">Valider ce plan</Button>
        </form>
      )}

      <div className="mt-6 border-t border-border pt-5">
        <Reperes
          faits={[
            ["Dimensions", `${nombre(resume.largeurM, 2)} × ${nombre(resume.profondeurM, 2)} m`],
            ["Niveaux", libelleNiveaux(resume.nbNiveaux)],
            ...(ligne.source ? [["Auteur", ligne.source] as [string, string]] : []),
          ]}
        />
      </div>
      {plan.niveaux.map((n) => (
        <table key={n.id} className="mt-6 w-full text-[15px]">
          <caption className="pb-2 text-left text-[17px] font-semibold tracking-tight">{plan.niveaux.length > 1 ? n.nom : "Pièces"}</caption>
          <thead className="sr-only">
            <tr><th>Pièce</th><th>Surface</th></tr>
          </thead>
          <tbody>
            {n.pieces.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="py-2">
                  {p.nom}
                  {p.type === "autre" && <span className="block text-[13px] text-amber-800">Type de pièce non reconnu</span>}
                </td>
                <td className="py-2 text-right whitespace-nowrap text-muted-foreground tabular-nums">{nombre(p.surfaceNetteM2, 1)} m²</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </SceneMaison>
  );
}
