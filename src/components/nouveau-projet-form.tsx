"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { creerProjetAction, modifierProjetAction } from "@/app/actions";
import { PleinEcran } from "@/components/plein-ecran";
import { echelleCommune, VignettePlan } from "@/components/plan-vectoriel/vignette-plan";
import { VisionneusePlan } from "@/components/plan-vectoriel/visionneuse-plan";
import { Button } from "@/components/ui/button";
import { Choix } from "@/components/ui/choix";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Projet } from "@/db/schema";
import type { PlanCatalogue } from "@/lib/banque-plans";
import { calculerCout, type Catalogues } from "@/lib/cost-engine";
import { BRIQUES, formaterFcfa, formaterM2, libelleChambres, nombre, STANDINGS, STRUCTURES, TOITURES } from "@/lib/format";
import { calculerMetre, estPlanVectoriel, resumerPlan } from "@/lib/plan-vectoriel/metre";
import type { PlanVectoriel } from "@/lib/plan-vectoriel/types";
import type { CreationProjet } from "@/lib/projets";

type Etat = {
  nom: string;
  surfaceTerrainM2: string;
  typeStructure: Projet["typeStructure"];
  typeToiture: Projet["typeToiture"];
  standing: Projet["standing"];
  modeBriques: Projet["modeBriques"];
  planReferenceId: number | null;
};

const ETAT_INITIAL: Etat = {
  nom: "",
  surfaceTerrainM2: "",
  typeStructure: "parpaing",
  typeToiture: "dalle_beton",
  standing: "moyen",
  modeBriques: "usine",
  planReferenceId: null,
};

function etatDepuisProjet(projet: Projet): Etat {
  return {
    nom: projet.nom,
    surfaceTerrainM2: String(Number(projet.surfaceTerrainM2)),
    typeStructure: projet.typeStructure,
    typeToiture: projet.typeToiture,
    standing: projet.standing,
    modeBriques: projet.modeBriques,
    planReferenceId: projet.planReferenceId,
  };
}

/** Un plan proposé. `id` null : la copie gardée par le projet, retirée du catalogue. */
type PlanPropose = { id: number | null; titre: string; plan: PlanVectoriel };

export function NouveauProjetForm({
  projetExistant,
  plansDisponibles,
  catalogues,
  planInitialId = null,
}: {
  projetExistant?: Projet;
  plansDisponibles: PlanCatalogue[];
  catalogues: Catalogues;
  planInitialId?: number | null;
}) {
  const [etat, setEtat] = useState<Etat>(
    projetExistant ? etatDepuisProjet(projetExistant) : { ...ETAT_INITIAL, planReferenceId: planInitialId }
  );
  const [chambresMin, setChambresMin] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [indexApercu, setIndexApercu] = useState<number | null>(null);
  const [enCours, demarrerTransition] = useTransition();

  function majChamp<K extends keyof Etat>(champ: K, valeur: Etat[K]) {
    setEtat((precedent) => ({ ...precedent, [champ]: valeur }));
    setErreur(null);
  }

  // Plan du projet retiré du catalogue depuis : le projet en a gardé une copie.
  const planGarde =
    projetExistant?.planReferenceId === null && estPlanVectoriel(projetExistant.planGenere) ? projetExistant.planGenere : null;
  const mesures = useMemo(() => {
    const tous: PlanPropose[] = [
      ...(planGarde ? [{ id: null, titre: "Plan actuel", plan: planGarde }] : []),
      ...plansDisponibles.map((p) => ({ id: p.id, titre: p.nom, plan: p.plan })),
    ];
    return tous.map((p) => ({ ...p, metre: calculerMetre(p.plan), resume: resumerPlan(p.plan) }));
  }, [planGarde, plansDisponibles]);
  const echelle = useMemo(() => echelleCommune(mesures.map((p) => p.plan)), [mesures]);

  const nbChambres = [...new Set(mesures.map((p) => p.resume.nbChambres))].sort((a, b) => a - b);
  // Le plan choisi reste visible même si le filtre l'écarte.
  const choix = mesures.filter((p) => p.resume.nbChambres >= chambresMin || p.id === etat.planReferenceId);
  const apercu = indexApercu === null ? undefined : choix[indexApercu];
  const choisi = mesures.find((p) => p.id === etat.planReferenceId);
  const cout = (p: (typeof mesures)[number]) => calculerCout(etat, catalogues, p.metre);
  const estimation = choisi && cout(choisi);

  const terrain = Number(etat.surfaceTerrainM2);
  const occupeM2 = choisi ? choisi.resume.largeurM * choisi.resume.profondeurM : 0;
  const terrainTropPetit = terrain > 0 && occupeM2 > terrain;

  function choisirApercu() {
    if (!apercu) return;
    majChamp("planReferenceId", apercu.id);
    setIndexApercu(null);
  }

  function soumettre(e: React.FormEvent) {
    e.preventDefault();
    if (!choisi) return setErreur("Choisis un plan.");
    if (!etat.nom.trim()) {
      document.getElementById("nom")?.focus();
      return setErreur("Donne un nom à ton projet.");
    }
    if (!(terrain > 0)) {
      document.getElementById("terrain")?.focus();
      return setErreur("Indique la surface du terrain.");
    }

    setErreur(null);
    const input: CreationProjet = { ...etat, nom: etat.nom.trim(), surfaceTerrainM2: terrain };
    demarrerTransition(async () => {
      const refus = projetExistant ? await modifierProjetAction(projetExistant.id, input) : await creerProjetAction(input);
      // En cas de succès, l'action redirige et ne renvoie rien.
      if (refus?.erreur) setErreur(refus.erreur);
    });
  }

  return (
    <form onSubmit={soumettre} noValidate className="lg:grid lg:grid-cols-[1fr_320px] lg:gap-12">
      <div className="space-y-12">
        <section aria-labelledby="titre-plan">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="titre-plan" className="text-[21px] font-semibold tracking-tight">Le plan</h2>
            {nbChambres.length > 1 && (
              <div role="group" aria-label="Filtrer par nombre de chambres" className="flex flex-wrap gap-1">
                {[0, ...nbChambres.slice(1)].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={chambresMin === n}
                    onClick={() => setChambresMin(n)}
                    className={`h-9 rounded-full px-3.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                      chambresMin === n ? "bg-muted font-semibold" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {n === 0 ? "Tous" : `${libelleChambres(n)} et +`}
                  </button>
                ))}
              </div>
            )}
          </div>
          {choix.length === 0 && (
            <p className="text-muted-foreground">
              Aucun plan validé pour l&apos;instant.{" "}
              <Link href="/banque-plans" className="text-primary hover:underline">Ouvrir le catalogue</Link>
            </p>
          )}
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
            {choix.map((p, i) => {
              const actif = p.id === etat.planReferenceId;
              return (
                <button
                  key={p.id ?? "actuel"}
                  type="button"
                  data-plan
                  aria-pressed={actif}
                  onClick={() => setIndexApercu(i)}
                  className="group flex flex-col rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className={`block aspect-[4/3] w-full overflow-hidden rounded-lg ring-inset ${actif ? "bg-primary/5 ring-2 ring-primary" : "bg-muted group-hover:bg-[#ebebee]"}`}>
                    <VignettePlan plan={p.plan} echelle={echelle} cote={false} />
                  </span>
                  <span className={`mt-2 text-[15px] leading-snug font-semibold ${actif ? "text-primary" : ""}`}>{p.titre}</span>
                  <span className="text-[13px] text-muted-foreground">
                    {formaterM2(p.resume.empriseM2)}, {libelleChambres(p.resume.nbChambres)}
                  </span>
                  <span className="mt-1 text-sm tabular-nums">{formaterFcfa(cout(p).totalFcfa)}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="titre-projet">
          <h2 id="titre-projet" className="mb-4 text-[21px] font-semibold tracking-tight">Le projet</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <Label htmlFor="nom" className="mb-2">Nom</Label>
              <Input id="nom" placeholder="Ma maison à Thiès" value={etat.nom} onChange={(e) => majChamp("nom", e.target.value)} />
            </div>
            <div>
              <Label htmlFor="terrain" className="mb-2">Surface du terrain (m²)</Label>
              <Input
                id="terrain"
                type="number"
                inputMode="decimal"
                min={1}
                aria-invalid={terrainTropPetit || undefined}
                aria-describedby="aide-terrain"
                value={etat.surfaceTerrainM2}
                onChange={(e) => majChamp("surfaceTerrainM2", e.target.value)}
              />
              <p id="aide-terrain" className={`mt-2 text-[13px] ${terrainTropPetit ? "text-destructive" : "text-muted-foreground"}`}>
                {choisi &&
                  `${terrainTropPetit ? "Terrain trop petit. " : ""}Cette maison occupe ${nombre(choisi.resume.largeurM, 2)} × ${nombre(choisi.resume.profondeurM, 2)} m, soit ${Math.ceil(occupeM2)} m².`}
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="titre-construction" className="space-y-6">
          <h2 id="titre-construction" className="text-[21px] font-semibold tracking-tight">La construction</h2>
          <Choix
            nom="toiture"
            legende="Toiture"
            options={TOITURES}
            valeur={etat.typeToiture}
            onChange={(v) => majChamp("typeToiture", v)}
            aide={etat.typeToiture === "tuile" ? "Le prix des tuiles et de leur charpente n'est pas encore compté." : undefined}
          />
          <Choix nom="briques" legende="Briques" options={BRIQUES} valeur={etat.modeBriques} onChange={(v) => majChamp("modeBriques", v)} />
          <Choix nom="structure" legende="Structure" options={STRUCTURES} valeur={etat.typeStructure} onChange={(v) => majChamp("typeStructure", v)} />
          <Choix
            nom="standing"
            legende="Finitions"
            options={STANDINGS}
            valeur={etat.standing}
            onChange={(v) => majChamp("standing", v)}
            aide="La structure et les finitions sont notées sur le projet, sans changer le prix pour l'instant."
          />
        </section>
      </div>

      {/* Sur téléphone, le prix et le bouton restent à portée de pouce, en bas de l'écran. */}
      <aside className="sticky bottom-0 z-10 -mx-4 mt-10 border-t border-border bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:top-24 lg:bottom-auto lg:mx-0 lg:mt-0 lg:self-start lg:border-t-0 lg:p-0">
        <div className="flex items-center justify-between gap-4 lg:block">
          <div aria-live="polite">
            <p className="text-[13px] text-muted-foreground lg:text-sm">Coût estimé</p>
            <p className="text-lg font-semibold tracking-tight whitespace-nowrap tabular-nums lg:mt-1 lg:text-[34px] lg:leading-tight">
              {estimation ? formaterFcfa(estimation.totalFcfa) : <span className="text-muted-foreground">Choisis un plan</span>}
            </p>
          </div>
          {estimation && (
            <dl className="mt-5 hidden space-y-2 border-t border-border pt-4 text-sm lg:block">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Matériaux</dt>
                <dd className="tabular-nums">{formaterFcfa(estimation.totalMateriauxFcfa)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Main d&apos;œuvre</dt>
                <dd className="tabular-nums">{formaterFcfa(estimation.totalMainOeuvreFcfa)}</dd>
              </div>
            </dl>
          )}
          <Button type="submit" size="lg" className="max-lg:h-11 max-lg:px-5 lg:mt-6 lg:w-full" disabled={enCours || terrainTropPetit}>
            {enCours ? "Enregistrement…" : projetExistant ? "Enregistrer" : "Créer le projet"}
          </Button>
        </div>
        {erreur && <p role="alert" className="mt-3 text-sm text-destructive">{erreur}</p>}
      </aside>

      {apercu && indexApercu !== null && (
        <PleinEcran
          ouvert
          onFermer={() => setIndexApercu(null)}
          titre={apercu.titre}
          detail={`${formaterM2(apercu.resume.empriseM2)} au sol, ${libelleChambres(apercu.resume.nbChambres)}, ${formaterFcfa(cout(apercu).totalFcfa)}`}
          actions={
            <>
              {choix.length > 1 && (
                <>
                  <Button type="button" variant="outline" size="icon-sm" aria-label="Plan précédent" disabled={indexApercu === 0} onClick={() => setIndexApercu(indexApercu - 1)}>
                    <ChevronLeft />
                  </Button>
                  <Button type="button" variant="outline" size="icon-sm" aria-label="Plan suivant" disabled={indexApercu === choix.length - 1} onClick={() => setIndexApercu(indexApercu + 1)}>
                    <ChevronRight />
                  </Button>
                </>
              )}
              <Button type="button" size="sm" onClick={choisirApercu}>Choisir ce plan</Button>
            </>
          }
        >
          <VisionneusePlan key={apercu.id ?? "actuel"} plan={apercu.plan} vueInitiale="2d" fondInitial={false} remplir />
        </PleinEcran>
      )}
    </form>
  );
}
