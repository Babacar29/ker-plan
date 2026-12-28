import Link from "next/link";
import type { EstimationCout, LigneCout } from "@/lib/cost-engine";
import { formaterFcfa, quantite } from "@/lib/format";

/** Total, répartition et détail, du poste le plus cher au moins cher. */
export function Devis({ estimation, toitureTuile = false }: { estimation: EstimationCout; toitureTuile?: boolean }) {
  const { totalFcfa, totalMateriauxFcfa, totalMainOeuvreFcfa } = estimation;
  const part = totalFcfa > 0 ? Math.round((totalMateriauxFcfa / totalFcfa) * 100) : 0;

  return (
    <div>
      <p className="text-sm text-muted-foreground">Coût estimé</p>
      <p className="mt-1 text-[34px] leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums">{formaterFcfa(totalFcfa)}</p>

      <div className="mt-5 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        <div className="bg-foreground" style={{ width: `${part}%` }} />
        <div className="flex-1 bg-[#a1a1a6]" />
      </div>

      <Groupe titre="Matériaux" part={part} couleur="bg-foreground" total={totalMateriauxFcfa} lignes={estimation.postesMateriaux} />
      <Groupe titre="Main d'œuvre" part={100 - part} couleur="bg-[#a1a1a6]" total={totalMainOeuvreFcfa} lignes={estimation.postesMainOeuvre} />

      <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground">
        Surfaces mesurées sur le plan, prix réglables dans{" "}
        <Link href="/parametres" className="text-primary hover:underline">
          Paramètres
        </Link>
        . Non compris : terrain, étude de sol, escaliers, étanchéité, câbles, tuyaux et sanitaires
        {toitureTuile ? ", ainsi que les tuiles et leur charpente" : ""}.
      </p>
    </div>
  );
}

function Groupe({ titre, part, couleur, total, lignes }: { titre: string; part: number; couleur: string; total: number; lignes: LigneCout[] }) {
  const triees = lignes.filter((l) => l.quantite > 0).sort((a, b) => b.totalFcfa - a.totalFcfa);
  return (
    <details open className="group border-b border-border py-4 last-of-type:border-b-0">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <span className={`size-2.5 rounded-full ${couleur}`} />
        <span className="font-semibold">{titre}</span>
        <span className="text-sm text-muted-foreground">{part} %</span>
        <span className="ml-auto font-semibold whitespace-nowrap tabular-nums">{formaterFcfa(total)}</span>
      </summary>
      <dl className="mt-3 space-y-2.5">
        {triees.map((l) => (
          <div key={l.cle} className="flex items-baseline justify-between gap-4 text-sm">
            <dt>
              {l.libelle}
              <span className="block text-[13px] text-muted-foreground">
                {quantite(l.quantite, l.unite)}
              </span>
            </dt>
            <dd className="whitespace-nowrap tabular-nums">{formaterFcfa(l.totalFcfa)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
