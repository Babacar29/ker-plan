"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { creerProjetAction, modifierProjetAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { NouveauProjet, Projet } from "@/db/schema";
import type { CreationProjet } from "@/lib/projets";
import type { PlanCatalogue } from "@/lib/banque-plans";
import { estPlanVectoriel } from "@/lib/plan-vectoriel/metre";

type Etat = {
  nom: string;
  surfaceTerrainM2: string;
  /** Filtre du catalogue, pas une donnée du projet. */
  nbChambresMin: string;
  typeStructure: NouveauProjet["typeStructure"];
  typeToiture: NouveauProjet["typeToiture"];
  standing: NouveauProjet["standing"];
  modeBriques: NouveauProjet["modeBriques"];
  planReferenceId: number | null;
};

const ETAT_INITIAL: Etat = {
  nom: "",
  surfaceTerrainM2: "",
  nbChambresMin: "1",
  typeStructure: "parpaing",
  typeToiture: "dalle_beton",
  standing: "moyen",
  modeBriques: "usine",
  planReferenceId: null,
};

function etatDepuisProjet(projet: Projet): Etat {
  return {
    ...ETAT_INITIAL,
    nom: projet.nom,
    surfaceTerrainM2: String(projet.surfaceTerrainM2),
    typeStructure: projet.typeStructure,
    typeToiture: projet.typeToiture,
    standing: projet.standing,
    modeBriques: projet.modeBriques,
    planReferenceId: projet.planReferenceId,
  };
}

const m2 = (v: number) => `${Math.round(v)} m²`;

export function NouveauProjetForm({
  projetExistant,
  plansDisponibles,
}: {
  projetExistant?: Projet;
  plansDisponibles: PlanCatalogue[];
}) {
  const [etat, setEtat] = useState<Etat>(
    projetExistant ? etatDepuisProjet(projetExistant) : ETAT_INITIAL
  );
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrerTransition] = useTransition();

  function majChamp<K extends keyof Etat>(champ: K, valeur: Etat[K]) {
    setEtat((precedent) => ({ ...precedent, [champ]: valeur }));
  }

  const nbChambresMin = Number(etat.nbChambresMin) || 0;
  // Le plan choisi reste visible même si le filtre l'écarte.
  const plansCompatibles = plansDisponibles.filter(
    (p) => p.resume.nbChambres >= nbChambresMin || p.id === etat.planReferenceId
  );
  // Plan du projet retiré du catalogue depuis : le projet en a gardé une copie.
  const peutGarderSonPlan = projetExistant?.planReferenceId === null && estPlanVectoriel(projetExistant.planGenere);

  function soumettre() {
    const surfaceTerrainM2 = Number(etat.surfaceTerrainM2);
    if (!etat.nom.trim()) return setErreur("Donne un nom à ton projet.");
    if (!(surfaceTerrainM2 > 0)) return setErreur("Surface du terrain invalide.");
    if (etat.planReferenceId === null && !peutGarderSonPlan) return setErreur("Choisis un plan du catalogue.");

    setErreur(null);
    const input: CreationProjet = {
      nom: etat.nom.trim(),
      surfaceTerrainM2,
      typeStructure: etat.typeStructure,
      typeToiture: etat.typeToiture,
      standing: etat.standing,
      modeBriques: etat.modeBriques,
      planReferenceId: etat.planReferenceId,
    };
    demarrerTransition(async () => {
      const refus = projetExistant
        ? await modifierProjetAction(projetExistant.id, input)
        : await creerProjetAction(input);
      // En cas de succès, l'action redirige et ne renvoie rien.
      if (refus?.erreur) setErreur(refus.erreur);
    });
  }

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardHeader>
        <CardTitle>{projetExistant ? "Modifier le projet" : "Nouveau projet"}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="nom">Nom du projet</Label>
          <Input
            id="nom"
            placeholder="Ma maison à Thiès"
            value={etat.nom}
            onChange={(e) => majChamp("nom", e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="terrain">Surface totale du terrain (m²)</Label>
            <Input
              id="terrain"
              type="number"
              min={1}
              value={etat.surfaceTerrainM2}
              onChange={(e) => majChamp("surfaceTerrainM2", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="chambres">Chambres au minimum</Label>
            <Input
              id="chambres"
              type="number"
              min={0}
              value={etat.nbChambresMin}
              onChange={(e) => majChamp("nbChambresMin", e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Plan de la maison</Label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {peutGarderSonPlan && (
              <CartePlan choisi={etat.planReferenceId === null} onClick={() => majChamp("planReferenceId", null)} imageUrl={null} titre="Plan actuel" detail="Retiré du catalogue" />
            )}
            {plansCompatibles.map((p) => (
              <CartePlan
                key={p.id}
                choisi={etat.planReferenceId === p.id}
                onClick={() => majChamp("planReferenceId", p.id)}
                imageUrl={p.imageUrl}
                titre={p.nom}
                detail={`${m2(p.resume.empriseM2)} au sol · ${p.resume.nbChambres} ch. · R+${p.resume.nbNiveaux - 1}`}
              />
            ))}
          </div>
          {plansCompatibles.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {plansDisponibles.length === 0 ? (
                <>
                  Aucun plan validé pour l&apos;instant.{" "}
                  <Link href="/banque-plans" className="text-primary hover:underline">Ajouter un plan</Link>
                </>
              ) : (
                "Aucun plan n'a autant de chambres. Baisse le minimum."
              )}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Type de structure</Label>
            <Select value={etat.typeStructure} onValueChange={(v) => majChamp("typeStructure", v as Etat["typeStructure"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="parpaing">Parpaing</SelectItem>
                <SelectItem value="brique_terre_stabilisee">Brique terre stabilisée</SelectItem>
                <SelectItem value="brique_cuite">Brique cuite</SelectItem>
                <SelectItem value="beton_banche">Béton banché</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Type de toiture</Label>
            <Select value={etat.typeToiture} onValueChange={(v) => majChamp("typeToiture", v as Etat["typeToiture"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="dalle_beton">Dalle béton</SelectItem>
                <SelectItem value="tole_bac_alu">Tôle bac alu</SelectItem>
                <SelectItem value="tuile">Tuile</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Standing des finitions</Label>
            <Select value={etat.standing} onValueChange={(v) => majChamp("standing", v as Etat["standing"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="economique">Économique</SelectItem>
                <SelectItem value="moyen">Moyen</SelectItem>
                <SelectItem value="haut">Haut standing</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Briques</Label>
            <Select value={etat.modeBriques} onValueChange={(v) => majChamp("modeBriques", v as Etat["modeBriques"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="usine">Achetées à l&apos;usine</SelectItem>
                <SelectItem value="fabrique">Fabriquées sur site</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {erreur && <p className="text-sm text-destructive">{erreur}</p>}

        <Button className="w-full" onClick={soumettre} disabled={enCours}>
          {enCours
            ? "Enregistrement…"
            : projetExistant
              ? "Enregistrer les modifications"
              : "Créer le projet et son devis"}
        </Button>
      </CardContent>
    </Card>
  );
}

function CartePlan({
  choisi,
  onClick,
  imageUrl,
  titre,
  detail,
}: {
  choisi: boolean;
  onClick: () => void;
  imageUrl: string | null;
  titre: string;
  detail: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={choisi}
      className={`rounded-lg border p-3 text-left text-sm transition-colors ${
        choisi ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
      }`}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="mb-2 h-28 w-full rounded bg-white object-contain" />
      ) : (
        <div className="mb-2 flex h-28 items-center justify-center rounded bg-muted text-xs text-muted-foreground">Sans image</div>
      )}
      <span className="block font-medium">{titre}</span>
      <span className="text-xs text-muted-foreground">{detail}</span>
    </button>
  );
}
