import { exigerSession } from "@/lib/acces";
import { listerPlansReference } from "@/lib/banque-plans";
import { formaterM2, libelleChambres } from "@/lib/format";
import { resumerPlan } from "@/lib/plan-vectoriel/metre";
import { ImporterPlan } from "@/components/banque-plans/import-form";
import { RenommerPlan } from "@/components/banque-plans/renommer-plan";
import { SupprimerPlan } from "@/components/banque-plans/supprimer-plan";
import { TuilePlan } from "@/components/plan-vectoriel/tuile-plan";
import { echelleCommune } from "@/components/plan-vectoriel/vignette-plan";

export default async function BanquePlansPage() {
  const admin = (await exigerSession()).role === "admin";

  const plans = (await listerPlansReference()).filter((p) => admin || (p.statut === "valide" && p.planVectoriel));
  const echelle = echelleCommune(plans.flatMap((p) => p.planVectoriel ?? []));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] font-semibold tracking-tight sm:text-[34px]">Catalogue de plans</h1>
        {admin && <ImporterPlan />}
      </div>

      {plans.length === 0 && (
        <p className="max-w-prose text-[17px] text-muted-foreground">{admin ? "Aucun plan pour l'instant. Importe un plan tracé pour commencer." : "Aucun plan pour l'instant. Reviens bientôt."}</p>
      )}
      <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {plans.map((p) => {
          const nom = p.nom ?? p.source ?? `Plan ${p.id}`;
          const resume = p.planVectoriel && resumerPlan(p.planVectoriel);
          const etat = !resume ? "Image à tracer" : p.statut === "valide" ? null : "À relire";
          return (
            <li key={p.id} className="flex flex-col">
              <TuilePlan
                href={`/banque-plans/${p.id}`}
                plan={p.planVectoriel}
                echelle={echelle}
                imageUrl={p.imageUrl}
                absent="Sans dessin"
                titre={nom}
                detail={resume ? `${formaterM2(resume.empriseM2)} au sol, ${libelleChambres(resume.nbChambres)}` : "Pas encore utilisable dans un projet"}
              />
              {admin && <div className="mt-2 flex items-center gap-1">
                {etat && <span className="mr-2 rounded-full bg-amber-100 px-2.5 py-1 text-[13px] text-amber-900">{etat}</span>}
                <RenommerPlan id={p.id} nom={nom} />
                <SupprimerPlan id={p.id} nom={nom} />
              </div>}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
