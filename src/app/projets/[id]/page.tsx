import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { obtenirProjet } from "@/lib/projets";
import { nomPlanReference } from "@/lib/banque-plans";
import { chargerCatalogues } from "@/lib/params";
import { calculerCout, type LigneCout } from "@/lib/cost-engine";
import { calculerMetre, estPlanVectoriel, resumerPlan } from "@/lib/plan-vectoriel/metre";
import { PlanAgrandissable } from "@/components/plan-vectoriel/plan-agrandissable";
import { ProjetActions } from "@/components/projet-actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, Building2, LayoutGrid, Ruler, HardHat } from "lucide-react";

function formaterFcfa(montant: number): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(montant)) + " FCFA";
}

const LIBELLES_STRUCTURE: Record<string, string> = {
  parpaing: "Parpaing",
  brique_terre: "Brique de terre",
  beton_arme: "Béton armé",
};

const LIBELLES_STANDING: Record<string, string> = {
  economique: "Économique",
  moyen: "Standing moyen",
  haut: "Haut standing",
};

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

  const plan = projet.planGenere;
  if (!estPlanVectoriel(plan)) return <ProjetSansPlan id={projet.id} nom={projet.nom} />;

  const estimation = calculerCout(projet, await chargerCatalogues(), calculerMetre(plan));
  // Le projet garde sa copie du plan, mais suit le nom du catalogue tant que le plan y est.
  const nomPlan = (projet.planReferenceId !== null && (await nomPlanReference(projet.planReferenceId))) || plan.nom;
  const surfaceHabitable = resumerPlan(plan).surfaceHabitableM2;
  // Posé par la création et la modification du projet : le devis tout juste calculé s'ouvre en grand.
  const pleinEcran = (await searchParams)["plein-ecran"] === "1";
  const devis = (
    <div className="space-y-6">
      <PosteListe
        titre="Matériaux"
        lignes={estimation.postesMateriaux}
        sousTotal={estimation.totalMateriauxFcfa}
        totalFcfa={estimation.totalFcfa}
        accentClassName="bg-primary"
      />
      <PosteListe
        titre="Main d'œuvre"
        lignes={estimation.postesMainOeuvre}
        sousTotal={estimation.totalMainOeuvreFcfa}
        totalFcfa={estimation.totalFcfa}
        accentClassName="bg-primary/60"
      />
      <Separator />
      <div className="flex items-center justify-between rounded-lg bg-primary/5 px-4 py-3 text-lg font-bold text-foreground">
        <span>Total estimé</span>
        <span className="text-primary">{formaterFcfa(estimation.totalFcfa)}</span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Surfaces mesurées sur le plan. Prix et ratios de matériaux ajustables dans{" "}
        <Link href="/parametres" className="font-medium text-primary underline-offset-2 hover:underline">
          Paramètres
        </Link>
        . Non compris : terrain, étude de sol, escaliers, étanchéité, câbles, tuyaux et sanitaires.
      </p>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#f5f5f7]">
      <div className="mx-auto w-full max-w-6xl px-6 py-10">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 text-[17px] text-primary transition-colors hover:underline"
        >
          <ArrowLeft className="size-4" /> Retour aux projets
        </Link>

        {/* En-tête */}
        <div className="mb-8 flex flex-col gap-4 border-b border-border pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
              {nomPlan}
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-[40px]">{projet.nom}</h1>
          </div>
          <div className="flex flex-col items-end gap-3">
            <div className="text-right">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Coût total estimé</p>
              <p className="text-2xl font-semibold text-primary sm:text-3xl">{formaterFcfa(estimation.totalFcfa)}</p>
            </div>
            <ProjetActions projetId={projet.id} projetNom={projet.nom} />
          </div>
        </div>

        {/* Stats rapides */}
        <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard icon={Ruler} label="Surface bâtie" value={`${Number(projet.surfaceBatieM2).toFixed(0)} m²`} />
          <StatCard icon={LayoutGrid} label="Surface habitable" value={`${surfaceHabitable.toFixed(0)} m²`} />
          <StatCard icon={Building2} label="Structure" value={LIBELLES_STRUCTURE[projet.typeStructure] ?? projet.typeStructure} />
          <StatCard icon={HardHat} label="Niveaux" value={`${projet.nbNiveaux} · ${LIBELLES_STANDING[projet.standing] ?? projet.standing}`} />
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Card className="overflow-hidden p-0">
            <PlanAgrandissable
              plan={plan}
              titre={projet.nom}
              detail={`${nomPlan} · ${formaterFcfa(estimation.totalFcfa)}`}
              volet={devis}
              ouvertAuDepart={pleinEcran}
            />
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-[17px] font-semibold">Estimation du coût</CardTitle>
            </CardHeader>
            <CardContent>{devis}</CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Projet d'avant les plans vectoriels : il faut lui choisir un plan du catalogue. */
function ProjetSansPlan({ id, nom }: { id: number; nom: string }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-12">
      <Link href="/" className="mb-6 inline-flex items-center gap-2 text-[17px] text-primary transition-colors hover:underline">
        <ArrowLeft className="size-4" /> Retour aux projets
      </Link>
      <h1 className="mb-3 text-3xl font-semibold tracking-tight">{nom}</h1>
      <p className="mb-6 text-muted-foreground">
        Ce projet utilise un ancien format de plan. Choisis un plan du catalogue pour retrouver la 3D et le devis.
      </p>
      <ProjetActions projetId={id} projetNom={nom} />
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-[18px] border border-border bg-card px-4 py-3">
      <div className="mb-1.5 flex items-center gap-1.5 text-muted-foreground">
        <Icon className="size-3.5" />
        <span className="text-[11px] font-medium uppercase tracking-wide">{label}</span>
      </div>
      <p className="truncate text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

function PosteListe({
  titre,
  lignes,
  sousTotal,
  totalFcfa,
  accentClassName,
}: {
  titre: string;
  lignes: LigneCout[];
  sousTotal: number;
  totalFcfa: number;
  accentClassName: string;
}) {
  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">{titre}</h3>
        <span className="text-xs font-medium text-muted-foreground">
          {totalFcfa > 0 ? Math.round((sousTotal / totalFcfa) * 100) : 0}% du total
        </span>
      </div>
      <div className="space-y-3">
        {lignes.map((l) => {
          const part = sousTotal > 0 ? (l.totalFcfa / sousTotal) * 100 : 0;
          return (
            <div key={l.cle}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">
                  {l.libelle} <span className="text-xs">· {l.quantite.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} {l.unite}</span>
                </span>
                <span className="whitespace-nowrap font-medium text-foreground">{formaterFcfa(l.totalFcfa)}</span>
              </div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
                <div className={`h-full rounded-full ${accentClassName}`} style={{ width: `${Math.min(100, part)}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-border pt-2 text-sm font-medium">
        <span>Sous-total</span>
        <span>{formaterFcfa(sousTotal)}</span>
      </div>
    </div>
  );
}
