import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import { obtenirPlanReference } from "@/lib/banque-plans";
import { validerPlanReferenceAction } from "@/app/banque-plans/actions";
import { RenommerPlan } from "@/components/banque-plans/renommer-plan";
import { PlanAgrandissable } from "@/components/plan-vectoriel/plan-agrandissable";
import { Button } from "@/components/ui/button";
import { resumerPlan } from "@/lib/plan-vectoriel/metre";
import { LIBELLE_TYPE } from "@/lib/plan-vectoriel/types-espace";

const fmt = (v: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default async function BanquePlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;
  const ligne = await obtenirPlanReference(Number(id));
  if (!ligne) notFound();

  const plan = ligne.planVectoriel;
  const nom = ligne.nom ?? ligne.source ?? `Plan ${ligne.id}`;
  const resume = plan ? resumerPlan(plan) : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-12">
      <Link href="/banque-plans" className="mb-6 inline-flex items-center gap-2 text-[17px] text-primary transition-colors hover:underline">
        <ArrowLeft className="size-4" /> Retour
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[34px] font-semibold tracking-tight text-foreground">{nom}</h1>
            <RenommerPlan id={ligne.id} nom={nom} />
          </div>
          {resume && (
            <p className="text-[15px] text-muted-foreground">
              {fmt(resume.largeurM)} × {fmt(resume.profondeurM)} m · {fmt(resume.empriseM2)} m² au sol · {resume.nbChambres} chambre(s) · R+{resume.nbNiveaux - 1}
            </p>
          )}
        </div>
        {plan &&
          (ligne.statut === "valide" ? (
            <p className="text-[15px] font-medium text-foreground">Validé, proposé aux projets</p>
          ) : (
            <form action={validerPlanReferenceAction.bind(null, ligne.id)}>
              <Button type="submit">Valider ce plan</Button>
            </form>
          ))}
      </div>

      {!plan && (
        <div className="rounded-xl border border-border p-6">
          <p className="mb-4 text-[15px]">
            Ancien plan, enregistré comme simple image. Il doit être tracé puis importé pour servir à un projet.
          </p>
          {ligne.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ligne.imageUrl} alt="Plan d'origine" className="max-h-96 rounded-xl border border-border" />
          )}
        </div>
      )}

      {plan && (
        <>
          {(ligne.avertissements?.length ?? 0) > 0 && (
            <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="mb-1 flex items-center gap-2 font-medium"><AlertTriangle className="size-4" /> À vérifier avant de valider</p>
              <ul className="list-disc pl-5">
                {ligne.avertissements!.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </div>
          )}
          <div className="mb-6 overflow-hidden rounded-xl border border-border bg-white">
            <PlanAgrandissable plan={plan} vueInitiale="2d" titre={nom} />
          </div>
          {plan.niveaux.map((n) => (
            <table key={n.id} className="mb-6 w-full text-sm">
              <caption className="pb-2 text-left font-semibold">{n.nom}</caption>
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-1 font-medium">Pièce</th>
                  <th className="py-1 font-medium">Type</th>
                  <th className="py-1 text-right font-medium">Surface</th>
                </tr>
              </thead>
              <tbody>
                {n.pieces.map((p) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="py-1.5">{p.nom}</td>
                    <td className={`py-1.5 ${p.type === "autre" ? "text-amber-700" : "text-muted-foreground"}`}>{LIBELLE_TYPE[p.type]}</td>
                    <td className="py-1.5 text-right tabular-nums">{fmt(p.surfaceNetteM2)} m²</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </>
      )}
    </div>
  );
}
