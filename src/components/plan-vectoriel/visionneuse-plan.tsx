"use client";

import { useMemo, useState } from "react";
import { Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { emprisePlan } from "@/lib/plan-vectoriel/decoupe";
import type { PlanVectoriel } from "@/lib/plan-vectoriel/types";
import { Vue2D } from "./vue-2d";
import { Vue3D } from "./vue-3d";

export type Vue = "2d" | "coupe" | "maison";
const VUES: [Vue, string][] = [
  ["maison", "3D"],
  ["coupe", "3D ouverte"],
  ["2d", "Plan 2D"],
];

function Onglets<T extends string | number>({ choix, actif, onChange }: { choix: [T, string][]; actif: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 rounded-full bg-muted p-1">
      {choix.map(([valeur, libelle]) => (
        <button
          key={valeur}
          type="button"
          aria-pressed={valeur === actif}
          onClick={() => onChange(valeur)}
          className={`rounded-full px-3 py-1 text-sm ${valeur === actif ? "bg-foreground text-background" : "hover:bg-background"}`}
        >
          {libelle}
        </button>
      ))}
    </div>
  );
}

/** Le plan en 2D et en 3D, niveau par niveau. L'image de fond, si le plan en a une, sert à contrôler le tracé. */
export function VisionneusePlan({
  plan,
  vueInitiale = "maison",
  remplir = false,
  onPleinEcran,
}: {
  plan: PlanVectoriel;
  vueInitiale?: Vue;
  /** Occupe toute la hauteur du parent au lieu d'une hauteur fixe. */
  remplir?: boolean;
  onPleinEcran?: () => void;
}) {
  const [vue, setVue] = useState<Vue>(vueInitiale);
  const [indexNiveau, setIndexNiveau] = useState(0);
  const [afficherFond, setAfficherFond] = useState(true);
  const cadre = useMemo(() => emprisePlan(plan), [plan]);
  const niveau = plan.niveaux[indexNiveau];

  return (
    <div className={remplir ? "flex h-full flex-col" : undefined}>
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <Onglets choix={VUES} actif={vue} onChange={setVue} />
        {plan.niveaux.length > 1 && vue !== "maison" && (
          <Onglets choix={plan.niveaux.map((n): [number, string] => [n.index, n.nom])} actif={indexNiveau} onChange={setIndexNiveau} />
        )}
        {vue === "2d" && niveau.imageFond && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={afficherFond} onChange={(e) => setAfficherFond(e.target.checked)} />
            Image d&apos;origine
          </label>
        )}
        {onPleinEcran && (
          <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={onPleinEcran}>
            <Maximize2 className="size-4" /> Plein écran
          </Button>
        )}
      </div>
      <div className={remplir ? "min-h-0 flex-1" : "h-[600px] max-h-[80dvh]"}>
        {vue === "2d" ? (
          <Vue2D niveau={niveau} niveauDessous={plan.niveaux[indexNiveau - 1]} cadre={cadre} afficherFond={afficherFond} opaciteFond={0.6} />
        ) : (
          <Vue3D key={vue} plan={plan} indexNiveau={indexNiveau} mode={vue} />
        )}
      </div>
    </div>
  );
}
