import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ChevronLeft } from "lucide-react";
import { exigerSession } from "@/lib/acces";
import { obtenirPlanReference } from "@/lib/banque-plans";
import { validerPlanReferenceAction } from "@/app/banque-plans/actions";
import { libelleChambres, libelleNiveaux, nombre } from "@/lib/format";
import { resumerPlan } from "@/lib/plan-vectoriel/metre";
import { RenommerPlan } from "@/components/banque-plans/renommer-plan";
import { SupprimerPlan } from "@/components/banque-plans/supprimer-plan";
import { PlanAgrandissable } from "@/components/plan-vectoriel/plan-agrandissable";
import { Button } from "@/components/ui/button";

export default async function BanquePlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = (await exigerSession()).role === "admin";

  const { id } = await params;
  const ligne = await obtenirPlanReference(Number(id));
  if (!ligne || (!admin && (ligne.statut !== "valide" || !ligne.planVectoriel))) notFound();

  const plan = ligne.planVectoriel;
  const nom = ligne.nom ?? ligne.source ?? `Plan ${ligne.id}`;
  const resume = plan && resumerPlan(plan);
  const valide = ligne.statut === "valide";

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <Link href="/banque-plans" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Catalogue
      </Link>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-x-2">
            <h1 className="text-[28px] font-semibold tracking-tight sm:text-[34px]">{nom}</h1>
            {admin && <RenommerPlan id={ligne.id} nom={nom} />}
            {admin && <SupprimerPlan id={ligne.id} nom={nom} />}
          </div>
          {resume && (
            <p className="mt-1 text-[15px] text-muted-foreground">
              {nombre(resume.largeurM, 2)} × {nombre(resume.profondeurM, 2)} m, {libelleChambres(resume.nbChambres)}, {libelleNiveaux(resume.nbNiveaux).replace("Plain", "plain")}
              {ligne.source && `, par ${ligne.source}`}
            </p>
          )}
        </div>
        {plan &&
          (valide ? (
            <Button nativeButton={false} render={<Link href={`/nouveau?plan=${ligne.id}`}>Créer un projet avec ce plan</Link>} />
          ) : (
            <form action={validerPlanReferenceAction.bind(null, ligne.id)}>
              <Button type="submit">Valider ce plan</Button>
            </form>
          ))}
      </div>

      {!plan && (
        <>
          <p className="mb-6 max-w-prose text-[17px] text-muted-foreground">
            Ancien plan, enregistré comme simple image. Il doit être tracé puis importé pour servir à un projet.
          </p>
          {ligne.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ligne.imageUrl} alt="Plan d'origine" className="max-h-[70dvh] rounded-lg border border-border" />
          )}
        </>
      )}

      {plan && !valide && (ligne.avertissements?.length ?? 0) > 0 && (
        <div className="mb-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          <p className="mb-1 flex items-center gap-2 font-semibold"><AlertTriangle className="size-4" /> À vérifier avant de valider</p>
          <ul className="list-disc pl-6">
            {ligne.avertissements!.map((a, i) => <li key={i}>{a}</li>)}
          </ul>
        </div>
      )}

      {plan && (
        <div className="grid gap-10 lg:grid-cols-[1fr_300px] lg:gap-12">
          <div className="min-w-0 overflow-hidden rounded-lg border border-border lg:sticky lg:top-20 lg:self-start">
            <PlanAgrandissable plan={plan} vueInitiale="2d" fondInitial={!valide} titre={nom} />
          </div>
          <div className="space-y-8">
            {plan.niveaux.map((n) => (
              <table key={n.id} className="w-full text-[15px]">
                <caption className="pb-2 text-left text-[17px] font-semibold tracking-tight">{n.nom}</caption>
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
          </div>
        </div>
      )}
    </main>
  );
}
