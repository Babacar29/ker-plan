import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { listerPlansReference } from "@/lib/banque-plans";
import { RenommerPlan } from "@/components/banque-plans/renommer-plan";
import { ImportForm } from "@/components/banque-plans/import-form";
import { supprimerPlanReferenceAction } from "@/app/banque-plans/actions";
import { ArrowLeft } from "lucide-react";

export default async function BanquePlansPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const plans = await listerPlansReference();

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-12">
      <Link
        href="/"
        className="mb-6 inline-flex items-center gap-2 text-[17px] text-primary transition-colors hover:underline"
      >
        <ArrowLeft className="size-4" /> Retour
      </Link>
      <h1 className="text-[34px] font-semibold tracking-tight text-foreground mb-2">
        Banque de plans
      </h1>
      <p className="text-[17px] text-muted-foreground mb-8">
        Importe un plan tracé, relis-le, puis valide-le : il sera proposé à la création d&apos;un projet.
      </p>

      <ImportForm />

      <ul className="mt-8 space-y-3">
        {plans.map((plan) => (
          <li
            key={plan.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"
          >
            <Link href={`/banque-plans/${plan.id}`} className="min-w-40 flex-1">
              <p className="text-[15px] font-medium text-foreground">
                {plan.nom ?? plan.source ?? `Plan ${plan.id}`}
                {plan.empriseM2 && ` · ${Number(plan.empriseM2).toLocaleString("fr-FR")} m²`}
              </p>
              <p className="text-[13px] text-muted-foreground">
                {!plan.planVectoriel ? "Ancienne image, à tracer" : plan.statut === "valide" ? "Validé" : "À relire"}
                {plan.nom && plan.source ? ` · ${plan.source}` : ""}
              </p>
            </Link>
            <RenommerPlan id={plan.id} nom={plan.nom ?? plan.source ?? `Plan ${plan.id}`} />
            <form action={supprimerPlanReferenceAction.bind(null, plan.id)}>
              <button type="submit" className="text-[13px] text-destructive hover:underline">
                Supprimer
              </button>
            </form>
          </li>
        ))}
        {plans.length === 0 && (
          <p className="text-[15px] text-muted-foreground">Aucun plan pour l&apos;instant.</p>
        )}
      </ul>
    </div>
  );
}
