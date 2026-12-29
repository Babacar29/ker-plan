import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PageAdmin } from "@/components/admin/elements";
import { exigerAdmin } from "@/lib/acces";
import { ALERTE_FIN_JOURS, chiffresCles, listerComptes } from "@/lib/admin";
import { compterPrixADemander } from "@/lib/params";
import { formaterDate, formaterFcfa, nombre } from "@/lib/format";

export default async function AdminPage() {
  await exigerAdmin();
  const [c, derniers, prixADemander] = await Promise.all([chiffresCles(), listerComptes(), compterPrixADemander()]);

  const chiffres = [
    { libelle: "Encaissé ce mois-ci", valeur: formaterFcfa(c.encaisseMois), detail: `${formaterFcfa(c.encaisseMoisPrecedent)} le mois dernier`, href: "/admin/paiements" },
    { libelle: "Clients abonnés", valeur: nombre(c.abonnes), detail: `sur ${nombre(c.clients)} clients. Actifs en 30 jours : ${nombre(c.clientsActifs)}`, href: "/admin/clients" },
    { libelle: "Nouveaux clients", valeur: nombre(c.nouveauxClients), detail: "en 30 jours", href: "/admin/clients" },
    { libelle: "Projets créés", valeur: nombre(c.projets), detail: `${nombre(c.nouveauxProjets)} en 30 jours` },
  ];

  return (
    <PageAdmin titre="Résumé">
      <dl className="grid gap-x-8 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
        {chiffres.map((x) => (
          <div key={x.libelle} className="flex flex-col border-t border-border pt-4">
            <dt className="text-sm text-muted-foreground">{x.href ? <Link href={x.href} className="hover:underline">{x.libelle}</Link> : x.libelle}</dt>
            <dd className="mt-1 text-[28px] leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums">{x.valeur}</dd>
            <dd className="mt-1 text-sm text-muted-foreground">{x.detail}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-12 grid gap-12 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-[21px] font-semibold tracking-tight">À faire</h2>
          <ul className="divide-y divide-border border-y border-border">
            {c.plansARelire > 0 && <Tache href="/banque-plans">{c.plansARelire} plan{c.plansARelire > 1 ? "s" : ""} à relire avant publication</Tache>}
            {prixADemander > 0 && <Tache href="/admin/prix">{prixADemander} prix à demander à des artisans et fournisseurs</Tache>}
            {c.finProche.map((x) => (
              <Tache key={x.id} href={`/admin/clients/${x.id}`}>
                <span className="break-all">{x.email}</span> : abonnement jusqu&apos;au {formaterDate(x.finLe!)}
              </Tache>
            ))}
            {c.plansARelire === 0 && prixADemander === 0 && c.finProche.length === 0 && (
              <li className="py-3 text-[15px] text-muted-foreground">Rien d&apos;urgent. Aucun abonnement ne se termine dans les {ALERTE_FIN_JOURS} jours.</li>
            )}
          </ul>
        </section>
        <section>
          <h2 className="mb-3 text-[21px] font-semibold tracking-tight">Derniers inscrits</h2>
          <ul className="divide-y divide-border border-y border-border">
            {derniers.lignes.slice(0, 6).map((x) => (
              <Tache key={x.id} href={`/admin/clients/${x.id}`} fin={formaterDate(x.createdAt)}>
                <span className="break-all">{x.email}</span>
              </Tache>
            ))}
          </ul>
        </section>
      </div>
    </PageAdmin>
  );
}

function Tache({ href, fin, children }: { href: string; fin?: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 py-3 text-[15px] outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="min-w-0 flex-1">{children}</span>
        {fin && <span className="text-sm whitespace-nowrap text-muted-foreground">{fin}</span>}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
