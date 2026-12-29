"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { creerProjetAction, modifierProjetAction } from "@/app/actions";
import { PleinEcran } from "@/components/plein-ecran";
import { VisionneusePlan } from "@/components/plan-vectoriel/visionneuse-plan";
import { Button } from "@/components/ui/button";
import { Choix } from "@/components/ui/choix";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Projet } from "@/db/schema";
import type { PlanCatalogue } from "@/lib/banque-plans";
import { calculerCout, type Catalogues } from "@/lib/cost-engine";
import { BRIQUES, CHOIX_DEFAUT, formaterFcfa, formaterM2, libelleChambres, libelleNiveaux, nombre, STANDINGS, STRUCTURES, TOITURES } from "@/lib/format";
import { urlMaquettePlan, urlMaquetteProjet } from "@/lib/url-maquette";
import { ajusterNiveaux, appliquerUsages, NIVEAUX_MAX, piecesModifiables, remarquesEtages, usagesChoisis } from "@/lib/plan-vectoriel/etages";
import { LIBELLE_TYPE, USAGES, type Usage, type UsagesPieces } from "@/lib/plan-vectoriel/types-espace";
import { porteEntree, SANS_ENTREE } from "@/lib/plan-vectoriel/entree";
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
  /** Nul tant qu'on n'y touche pas : chaque maison garde alors ses propres niveaux. */
  nbNiveaux: number | null;
  /** Usages changés dans les étages de la maison choisie. */
  usages: UsagesPieces;
};

const ETAT_INITIAL: Etat = {
  nom: "",
  surfaceTerrainM2: "",
  ...CHOIX_DEFAUT,
  planReferenceId: null,
  nbNiveaux: null,
  usages: {},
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
    nbNiveaux: projet.nbNiveaux,
    usages: estPlanVectoriel(projet.planGenere) ? usagesChoisis(projet.planGenere) : {},
  };
}

/** Un plan proposé. `id` null : la copie gardée par le projet, retirée du catalogue. */
type PlanPropose = { id: number | null; titre: string; plan: PlanVectoriel; url: string };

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
  const retour = projetExistant ? { href: `/projets/${projetExistant.id}`, libelle: projetExistant.nom } : { href: "/", libelle: "Tes maisons" };
  const [erreur, setErreur] = useState<string | null>(null);
  const [indexApercu, setIndexApercu] = useState<number | null>(null);
  const [enCours, demarrerTransition] = useTransition();

  function majChamp<K extends keyof Etat>(champ: K, valeur: Etat[K]) {
    setEtat((precedent) => ({ ...precedent, [champ]: valeur }));
    setErreur(null);
  }

  const mesures = useMemo(() => {
    // Plan du projet retiré du catalogue depuis : le projet en a gardé une copie.
    const garde = projetExistant?.planReferenceId === null ? projetExistant : null;
    const tous: PlanPropose[] = [
      ...(garde && estPlanVectoriel(garde.planGenere) ? [{ id: null, titre: "Plan actuel", plan: garde.planGenere, url: urlMaquetteProjet(garde) }] : []),
      ...plansDisponibles.map((p) => ({ id: p.id, titre: p.nom, plan: p.plan, url: urlMaquettePlan(p.id) })),
    ];
    return tous.map((p) => {
      const nb = etat.nbNiveaux ?? p.plan.niveaux.length;
      const etages = ajusterNiveaux(p.plan, nb);
      const usages = p.id === etat.planReferenceId && nb > 1 && Object.keys(etat.usages).length > 0 ? etat.usages : undefined;
      const plan = appliquerUsages(etages, usages);
      const url = `${p.url}${etages === p.plan ? "" : `&niveaux=${nb}`}${usages ? `&usages=${encodeURIComponent(JSON.stringify(usages))}` : ""}`;
      return { ...p, plan, url, etages: etages.niveaux.slice(1), remarques: remarquesEtages(p.plan, nb, usages), metre: calculerMetre(plan), resume: resumerPlan(plan) };
    });
  }, [projetExistant, plansDisponibles, etat.nbNiveaux, etat.usages, etat.planReferenceId]);

  const nbChambres = [...new Set(mesures.map((p) => p.resume.nbChambres))].sort((a, b) => a - b);
  // Le plan choisi reste visible même si le filtre l'écarte.
  const choix = mesures.filter((p) => p.resume.nbChambres >= chambresMin || p.id === etat.planReferenceId);
  const apercu = indexApercu === null ? undefined : choix[indexApercu];
  const choisi = mesures.find((p) => p.id === etat.planReferenceId);
  const cout = (p: (typeof mesures)[number]) => calculerCout(etat, catalogues, p.metre);
  const estimation = choisi && cout(choisi);

  const nbNiveaux = choisi?.resume.nbNiveaux ?? etat.nbNiveaux ?? 1;

  const terrain = Number(etat.surfaceTerrainM2);
  const occupeM2 = choisi ? choisi.resume.largeurM * choisi.resume.profondeurM : 0;
  const terrainTropPetit = terrain > 0 && occupeM2 > terrain;

  function choisirApercu() {
    if (!apercu) return;
    if (apercu.id !== etat.planReferenceId) majChamp("usages", {});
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
    <form onSubmit={soumettre} noValidate className="lg:flex lg:gap-8">
      <section aria-labelledby="titre-plan" className="min-w-0 flex-1 lg:pb-10">
        <Link href={retour.href} className="-ml-1 inline-flex items-center gap-1 rounded-md pr-2 text-[15px] font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-primary lg:mt-3">
          <ChevronLeft className="size-4.5" aria-hidden="true" /> {retour.libelle}
        </Link>
        <h1 className="mt-2 mb-6 text-[36px] leading-none font-bold tracking-[-0.035em] sm:text-[46px]">{projetExistant ? "Modifier le projet" : "Nouvelle maison"}</h1>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="titre-plan" className="text-[21px] font-semibold tracking-tight">Choisis ta maison</h2>
          {nbChambres.length > 1 && (
            <div role="group" aria-label="Filtrer par nombre de chambres" className="flex flex-wrap gap-1 rounded-[14px] bg-background p-1">
              {[0, ...nbChambres.slice(1)].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={chambresMin === n}
                  onClick={() => setChambresMin(n)}
                  className={`h-10 rounded-[10px] px-3.5 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                    chambresMin === n ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {n === 0 ? "Toutes" : `${libelleChambres(n)} et +`}
                </button>
              ))}
            </div>
          )}
        </div>
        {choix.length === 0 && (
          <p>
            Aucun plan validé pour l&apos;instant.{" "}
            <Link href="/banque-plans" className="font-semibold underline">Ouvrir le catalogue</Link>
          </p>
        )}
        <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2">
          {choix.map((p, i) => {
            const actif = p.id === etat.planReferenceId;
            return (
              <button
                key={p.id ?? "actuel"}
                type="button"
                data-plan
                aria-pressed={actif}
                onClick={() => setIndexApercu(i)}
                className="group relative block rounded-[22px] text-left outline-none focus-visible:ring-3 focus-visible:ring-primary"
              >
                <span className="flex aspect-[4/3]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- dessin vectoriel calculé par l'app */}
                  <img src={p.url} alt="" loading="lazy" className="h-full w-full object-contain transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-safe:group-hover:-translate-y-1.5" />
                </span>
                <span className={`relative -mt-7 block w-fit max-w-full rounded-[18px] px-4 py-3 transition-colors ${actif ? "bg-primary text-primary-foreground" : "bg-background"}`}>
                  <span className="flex items-center gap-1.5 text-[17px] leading-snug font-semibold tracking-tight">
                    {actif && <Check className="size-4.5 shrink-0" aria-hidden="true" />}
                    <span className="truncate">{p.titre}</span>
                  </span>
                  <span className={`block text-sm ${actif ? "" : "text-muted-foreground"}`}>
                    {formaterM2(p.resume.empriseM2)} au sol, {p.resume.nbNiveaux > 1 && `${libelleNiveaux(p.resume.nbNiveaux)}, `}{libelleChambres(p.resume.nbChambres)}
                  </span>
                  <span className="mt-0.5 block text-[21px] leading-tight font-bold tracking-[-0.02em] whitespace-nowrap tabular-nums">{formaterFcfa(cout(p).totalFcfa)}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Grand écran : la feuille reste en vue. Téléphone : seuls le prix et le bouton restent, au-dessus du menu. */}
      <div className="max-lg:contents lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100dvh-2rem)] lg:w-[380px] lg:shrink-0 lg:flex-col lg:self-start lg:overflow-hidden lg:rounded-[22px] lg:bg-background xl:w-[410px]">
        <div className="space-y-6 bg-background p-5 max-lg:mt-10 max-lg:rounded-[22px] sm:p-6 ascenseur-fin lg:min-h-0 lg:overflow-y-auto">
          <div>
            <Label htmlFor="nom" className="mb-2">Nom du projet</Label>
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
          {choisi && !porteEntree(choisi.plan) && <p className="rounded-[14px] bg-amber-50 p-4 text-sm text-amber-900">{SANS_ENTREE}</p>}
          <div role="group" aria-labelledby="titre-etages">
            <p id="titre-etages" className="mb-2 text-sm font-semibold">Étages</p>
            <div className="flex h-13 items-center justify-between rounded-[14px] border border-input p-1">
              <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Retirer un étage" disabled={nbNiveaux <= 1} onClick={() => majChamp("nbNiveaux", nbNiveaux - 1)}>
                <Minus className="size-5" />
              </Button>
              <output className="font-semibold" aria-live="polite">{libelleNiveaux(nbNiveaux)}</output>
              <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Ajouter un étage" disabled={nbNiveaux >= NIVEAUX_MAX} onClick={() => majChamp("nbNiveaux", nbNiveaux + 1)}>
                <Plus className="size-5" />
              </Button>
            </div>
            <div className="mt-2 space-y-1.5 text-[13px] text-muted-foreground">
              {choisi && choisi.remarques.length > 0 && <p>Un étage ajouté reprend les pièces du dessous.</p>}
              {choisi?.remarques.map((r) => <p key={r} className="font-medium text-foreground">{r}</p>)}
            </div>
            {choisi?.etages.map((n, i) => (
              <details key={n.id} className="group mt-3 rounded-[14px] border border-input">
                <summary className="flex h-12 cursor-pointer list-none items-center justify-between rounded-[14px] px-4 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                  Pièces du {n.nom.charAt(0).toLowerCase() + n.nom.slice(1)}
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="space-y-2 px-4 pb-4">
                  {piecesModifiables(n).map((p) => (
                    <label key={p.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0">
                        {p.nom} <span className="whitespace-nowrap text-muted-foreground">{nombre(p.surfaceNetteM2, 1)} m²</span>
                      </span>
                      <select
                        value={choisi.plan.niveaux[i + 1].pieces.find((q) => q.id === p.id)?.type}
                        onChange={(e) => majChamp("usages", { ...etat.usages, [p.id]: e.target.value as Usage })}
                        className="h-11 w-40 shrink-0 rounded-[14px] border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-sm"
                      >
                        {USAGES.map((u) => <option key={u} value={u}>{LIBELLE_TYPE[u]}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
              </details>
            ))}
          </div>
          <Choix nom="structure" legende="Murs" options={STRUCTURES} valeur={etat.typeStructure} onChange={(v) => majChamp("typeStructure", v)} />
          <Choix
            nom="briques"
            legende="Parpaings"
            options={BRIQUES}
            valeur={etat.modeBriques}
            onChange={(v) => majChamp("modeBriques", v)}
            aide={etat.typeStructure === "parpaing" ? undefined : "Le bas des murs, au contact du sol, reste en parpaing."}
          />
          <Choix nom="toiture" legende="Toiture" options={TOITURES} valeur={etat.typeToiture} onChange={(v) => majChamp("typeToiture", v)} />
          <Choix
            nom="standing"
            legende="Finitions"
            options={STANDINGS}
            valeur={etat.standing}
            onChange={(v) => majChamp("standing", v)}
            aide="Carrelage, peinture, portes et fenêtres."
          />
        </div>

        <div className="sticky bottom-(--bas) z-10 -mx-4 mt-6 border-t border-border bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:mt-0 lg:py-5">
          <div className="flex items-center justify-between gap-4 lg:block">
            <div aria-live="polite">
              <p className="text-sm text-muted-foreground">Coût estimé</p>
              <p className="text-xl font-bold tracking-[-0.02em] whitespace-nowrap tabular-nums lg:text-[34px] lg:leading-tight">
                {estimation ? formaterFcfa(estimation.totalFcfa) : <span className="text-muted-foreground lg:text-[24px]">Choisis une maison</span>}
              </p>
            </div>
            <Button type="submit" size="lg" className="max-lg:px-5 lg:mt-4 lg:w-full" disabled={enCours || terrainTropPetit}>
              {enCours ? "Enregistrement…" : projetExistant ? "Enregistrer" : "Créer le projet"}
            </Button>
          </div>
          {erreur && <p role="alert" className="mt-3 text-sm text-destructive">{erreur}</p>}
        </div>
      </div>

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
          <VisionneusePlan key={`${apercu.id}-${apercu.resume.nbNiveaux}`} plan={apercu.plan} vueInitiale="2d" fondInitial={false} />
        </PleinEcran>
      )}
    </form>
  );
}
