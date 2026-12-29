import { exigerSession } from "@/lib/acces";
import { listerPlansReference, planVisible, rangerVariantes } from "@/lib/banque-plans";
import { calculerCout } from "@/lib/cost-engine";
import { CHOIX_DEFAUT, formaterFcfa, formaterM2, libelleChambres } from "@/lib/format";
import { urlMaquettePlan } from "@/lib/url-maquette";
import { chargerCatalogues } from "@/lib/params";
import { calculerMetre, resumerPlan } from "@/lib/plan-vectoriel/metre";
import { ImporterPlan } from "@/components/banque-plans/import-form";
import { RenommerPlan } from "@/components/banque-plans/renommer-plan";
import { SupprimerPlan } from "@/components/banque-plans/supprimer-plan";
import { Lot, Lotissement } from "@/components/lot";

export default async function BanquePlansPage() {
  const admin = (await exigerSession()).role === "admin";
  const [lignes, catalogues] = await Promise.all([listerPlansReference(), chargerCatalogues()]);
  const plans = rangerVariantes(lignes.filter((p) => planVisible(p, admin)));
  // Parmi les plans visibles seulement : un client ne lit pas le nom d'un brouillon.
  const noms = new Map(plans.map((p) => [p.id, p.nom ?? p.source ?? `Plan ${p.id}`]));
  const aide =
    plans.length > 0
      ? "Prix estimés avec des parpaings et un toit en dalle. Tu changes ces choix dans ton projet."
      : admin
        ? "Aucun plan pour l'instant. Importe un plan tracé pour commencer."
        : "Aucun plan pour l'instant. Reviens bientôt.";

  return (
    <Lotissement titre="Catalogue" aide={aide} actions={admin && <ImporterPlan />}>
      {plans.map((p) => {
        const nom = noms.get(p.id)!;
        const origine = p.varianteDeId !== null && noms.get(p.varianteDeId);
        const resume = p.planVectoriel && resumerPlan(p.planVectoriel);
        const etat = !resume ? "Image à tracer" : p.statut === "valide" ? null : "À relire";
        return (
          <Lot
            key={p.id}
            href={`/banque-plans/${p.id}`}
            url={p.planVectoriel && urlMaquettePlan(p.id)}
            titre={nom}
            detail={resume ? `${formaterM2(resume.empriseM2)} au sol, ${libelleChambres(resume.nbChambres)}` : "Pas encore utilisable dans un projet"}
            mention={origine ? `Variante de ${origine}` : undefined}
            prix={p.planVectoriel ? formaterFcfa(calculerCout(CHOIX_DEFAUT, catalogues, calculerMetre(p.planVectoriel)).totalFcfa) : undefined}
          >
            {admin && (
              <div className="mt-2 flex items-center gap-1 self-start rounded-[14px] bg-background px-1.5 py-1">
                {etat && <span className="mx-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-[13px] text-amber-900">{etat}</span>}
                <RenommerPlan id={p.id} nom={nom} />
                <SupprimerPlan id={p.id} nom={nom} />
              </div>
            )}
          </Lot>
        );
      })}
    </Lotissement>
  );
}
