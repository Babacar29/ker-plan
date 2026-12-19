"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import { AlertTriangle, FileUp, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { importerOpenPlan3D } from "@/lib/plan-vectoriel/import-openplan3d";
import { EXEMPLE_VILLA_OPENPLAN3D } from "@/lib/plan-vectoriel/exemple-villa";
import { emprisePlan } from "@/lib/plan-vectoriel/decoupe";
import { LIBELLE_TYPE } from "@/lib/plan-vectoriel/types-espace";
import type { ResultatImport } from "@/lib/plan-vectoriel/types";
import { Vue2D } from "./vue-2d";
import { Vue3D, type Mode3D } from "./vue-3d";

const fmt = (v: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function SpikePlanVectoriel() {
  const [resultat, setResultat] = useState<ResultatImport | null>(null);
  const [nomFichier, setNomFichier] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(0);
  const [indexNiveau, setIndexNiveau] = useState(0);
  const [mode3d, setMode3d] = useState<Mode3D>("maison");
  const [afficherFond, setAfficherFond] = useState(true);
  const [opaciteFond, setOpaciteFond] = useState(0.6);

  function charger(json: unknown, nom: string) {
    try {
      const r = importerOpenPlan3D(json);
      setResultat(r);
      setNomFichier(nom);
      setErreur(null);
      setIndexNiveau(0);
      setChargement((c) => c + 1);
      const fond = r.plan.niveaux.find((n) => n.imageFond)?.imageFond;
      if (fond) setOpaciteFond(fond.opacite);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Import impossible.");
    }
  }

  async function surFichier(e: ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    e.target.value = "";
    if (!fichier) return;
    let json: unknown;
    try {
      json = JSON.parse(await fichier.text());
    } catch {
      setErreur(`« ${fichier.name} » n'est pas un JSON lisible.`);
      return;
    }
    charger(json, fichier.name);
  }

  const plan = resultat?.plan;
  const avertissements = resultat?.avertissements ?? [];
  const cadre = useMemo(() => (plan ? emprisePlan(plan) : null), [plan]);
  const niveau = plan?.niveaux[indexNiveau];

  const totaux = useMemo(() => {
    if (!plan) return null;
    const pieces = plan.niveaux.flatMap((n) => n.pieces);
    const ouvertures = plan.niveaux.flatMap((n) => n.ouvertures);
    return {
      habitable: pieces.filter((p) => !p.exterieure).reduce((s, p) => s + p.surfaceNetteM2, 0),
      exterieur: pieces.filter((p) => p.exterieure).reduce((s, p) => s + p.surfaceNetteM2, 0),
      murs: plan.niveaux.reduce((s, n) => s + n.murs.length, 0),
      portes: ouvertures.filter((o) => o.nature === "porte").length,
      passages: ouvertures.filter((o) => o.nature === "passage").length,
      fenetres: ouvertures.filter((o) => o.nature === "fenetre").length,
      escaliers: plan.niveaux.reduce((s, n) => s + n.escaliers.length, 0),
    };
  }, [plan]);

  return (
    <div className="min-h-dvh bg-[#f5f5f7]">
      <div className="mx-auto w-full max-w-[1400px] px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-col gap-4 border-b border-border pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
              Spike jetable · branche spike/openplan3d-import
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Plan vectoriel depuis openPlan3D</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Dans openPlan3D : <strong>Exporter ▸ Télécharger le JSON</strong>, puis charge le fichier ici. Survole un mur ou
              une pièce pour lire ses mesures ; l&apos;image de fond doit tomber pile sous les murs.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-primary px-4 text-sm text-primary-foreground hover:bg-[#0071e3]">
              <FileUp className="size-4" /> Charger un .openplan.json
              <input type="file" accept=".json,application/json" className="sr-only" onChange={surFichier} />
            </label>
            <Button variant="outline" size="lg" className="px-4" onClick={() => charger(EXEMPLE_VILLA_OPENPLAN3D, "exemple")}>
              <Home className="size-4" /> Plan d&apos;exemple
            </Button>
          </div>
        </div>

        {erreur && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{erreur}</div>
        )}

        {!plan && !erreur && (
          <div className="rounded-2xl border border-dashed border-border bg-white px-6 py-16 text-center text-muted-foreground">
            Aucun plan chargé. Charge ton export openPlan3D ou ouvre le plan d&apos;exemple.
          </div>
        )}

        {plan && niveau && cadre && totaux && (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="text-sm">
                <span className="font-semibold">{plan.nom}</span>
                <span className="text-muted-foreground"> · {nomFichier}</span>
              </div>
              <div className="flex gap-1 rounded-full bg-white p-1 shadow-sm">
                {plan.niveaux.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => setIndexNiveau(n.index)}
                    className={`rounded-full px-3 py-1 text-sm ${n.index === indexNiveau ? "bg-foreground text-background" : "hover:bg-muted"}`}
                  >
                    {n.nom}
                  </button>
                ))}
              </div>
              <div className="flex gap-1 rounded-full bg-white p-1 shadow-sm">
                {(
                  [
                    ["maison", "Maison entière"],
                    ["coupe", "Niveau coupé à 1,20 m"],
                  ] as const
                ).map(([valeur, libelle]) => (
                  <button
                    key={valeur}
                    onClick={() => setMode3d(valeur)}
                    className={`rounded-full px-3 py-1 text-sm ${mode3d === valeur ? "bg-foreground text-background" : "hover:bg-muted"}`}
                  >
                    {libelle}
                  </button>
                ))}
              </div>
              {niveau.imageFond && (
                <div className="flex items-center gap-3 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={afficherFond} onChange={(e) => setAfficherFond(e.target.checked)} />
                    Image de fond
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={opaciteFond}
                    onChange={(e) => setOpaciteFond(Number(e.target.value))}
                    disabled={!afficherFond}
                    aria-label="Opacité de l'image de fond"
                  />
                </div>
              )}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="overflow-hidden rounded-2xl border border-border bg-white">
                <div className="border-b border-border px-4 py-2 text-sm font-medium">2D · {niveau.nom}</div>
                <div className="aspect-[4/3] w-full">
                  <Vue2D
                    niveau={niveau}
                    niveauDessous={plan.niveaux[indexNiveau - 1]}
                    cadre={cadre}
                    afficherFond={afficherFond}
                    opaciteFond={opaciteFond}
                  />
                </div>
              </div>
              <div className="overflow-hidden rounded-2xl border border-border bg-white">
                <div className="border-b border-border px-4 py-2 text-sm font-medium">
                  3D · {mode3d === "maison" ? "maison entière" : `${niveau.nom} coupé à 1,20 m`}
                </div>
                <div className="aspect-[4/3] w-full">
                  <Vue3D key={chargement} plan={plan} indexNiveau={indexNiveau} mode={mode3d} />
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
              <div className="overflow-hidden rounded-2xl border border-border bg-white">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2">Pièce · {niveau.nom}</th>
                      <th className="px-4 py-2">Type</th>
                      <th className="px-4 py-2 text-right">Surface nette</th>
                      <th className="px-4 py-2 text-right">À l&apos;axe des murs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {niveau.pieces.map((p) => (
                      <tr key={p.id} className="border-t border-border">
                        <td className="px-4 py-2 font-medium">{p.nom}</td>
                        <td className={`px-4 py-2 ${p.type === "autre" ? "text-amber-700" : ""}`}>
                          {LIBELLE_TYPE[p.type]}
                          {p.exterieure ? " (extérieur)" : ""}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">{fmt(p.surfaceNetteM2)} m²</td>
                        <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">{fmt(p.surfaceAxeM2)} m²</td>
                      </tr>
                    ))}
                    {niveau.pieces.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                          Aucune pièce fermée sur ce niveau.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-4">
                <div className="rounded-2xl border border-border bg-white px-4 py-3 text-sm">
                  <div className="mb-2 font-medium">Toute la maison</div>
                  <dl className="grid grid-cols-2 gap-y-1">
                    <dt className="text-muted-foreground">Surface habitable</dt>
                    <dd className="text-right tabular-nums">{fmt(totaux.habitable)} m²</dd>
                    <dt className="text-muted-foreground">Terrasses et cours</dt>
                    <dd className="text-right tabular-nums">{fmt(totaux.exterieur)} m²</dd>
                    <dt className="text-muted-foreground">Murs</dt>
                    <dd className="text-right tabular-nums">{totaux.murs}</dd>
                    <dt className="text-muted-foreground">Portes · passages</dt>
                    <dd className="text-right tabular-nums">
                      {totaux.portes} · {totaux.passages}
                    </dd>
                    <dt className="text-muted-foreground">Fenêtres</dt>
                    <dd className="text-right tabular-nums">{totaux.fenetres}</dd>
                    <dt className="text-muted-foreground">Escaliers</dt>
                    <dd className="text-right tabular-nums">{totaux.escaliers}</dd>
                  </dl>
                </div>
                <div className="rounded-2xl border border-border bg-white px-4 py-3 text-sm">
                  <div className="mb-2 flex items-center gap-2 font-medium">
                    <AlertTriangle className="size-4 text-amber-600" /> Avertissements ({avertissements.length})
                  </div>
                  {avertissements.length === 0 ? (
                    <p className="text-muted-foreground">Aucun.</p>
                  ) : (
                    <ul className="list-disc space-y-1 pl-5 text-amber-900">
                      {avertissements.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
