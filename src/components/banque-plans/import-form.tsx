"use client";

import { startTransition, useActionState, useState } from "react";
import { CopyPlus, FileUp, Plus } from "lucide-react";
import { importerPlanAction } from "@/app/banque-plans/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NOM_PLAN_MAX } from "@/lib/plan-vectoriel/types";

/** Avec `varianteDe`, le plan importé est rattaché à ce plan et doit avoir son propre nom. */
export function ImporterPlan({ varianteDe }: { varianteDe?: { id: number; nom: string; source: string | null } }) {
  const [etat, action, enCours] = useActionState(importerPlanAction, undefined);
  const [fichier, setFichier] = useState<string | null>(null);

  return (
    <Dialog onOpenChange={() => setFichier(null)}>
      {varianteDe ? (
        <DialogTrigger render={<Button variant="outline" className="w-full" />}>
          <CopyPlus /> Ajouter une variante
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button />}>
          <Plus /> Importer un plan
        </DialogTrigger>
      )}
      <DialogContent>
        <form
          // Envoi à la main : `action` viderait les champs après un refus.
          onSubmit={(e) => {
            e.preventDefault();
            const donnees = new FormData(e.currentTarget);
            startTransition(() => action(donnees));
          }}
          className="grid gap-5"
        >
          <DialogHeader>
            <DialogTitle>{varianteDe ? "Ajouter une variante" : "Importer un plan"}</DialogTitle>
            <DialogDescription>
              {varianteDe
                ? `« ${varianteDe.nom} » ne change pas. Tu relis la variante, puis tu la valides pour la proposer aux projets.`
                : "Tu le relis ensuite, puis tu le valides pour le proposer aux projets."}
            </DialogDescription>
          </DialogHeader>
          {varianteDe && <input type="hidden" name="varianteDe" value={varianteDe.id} />}
          <div>
            <input
              id="fichier"
              name="fichier"
              type="file"
              accept=".json,application/json"
              required
              className="peer sr-only"
              onChange={(e) => setFichier(e.target.files?.[0]?.name ?? null)}
            />
            <label
              htmlFor="fichier"
              className="flex cursor-pointer flex-col items-center gap-2 rounded-md border border-dashed border-input px-4 py-8 text-center text-sm peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 hover:bg-muted"
            >
              <FileUp className="size-6 text-muted-foreground" />
              <span className="font-semibold break-all">{fichier ?? "Choisir le fichier du plan"}</span>
              {!fichier && <span className="text-muted-foreground">Fichier tracé, en .openplan.json</span>}
            </label>
          </div>
          <div>
            <Label htmlFor="nom" className="mb-2">{varianteDe ? "Nom de la variante" : "Nom du plan (facultatif)"}</Label>
            <Input id="nom" name="nom" type="text" maxLength={NOM_PLAN_MAX} required={!!varianteDe} placeholder={varianteDe ? `${varianteDe.nom}, grande cuisine` : "Celui du fichier"} />
          </div>
          <div>
            <Label htmlFor="source" className="mb-2">Auteur du plan (facultatif)</Label>
            <Input id="source" name="source" type="text" placeholder="Sene Archi" defaultValue={varianteDe?.source ?? undefined} />
          </div>
          {etat?.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}
          <Button type="submit" size="lg" disabled={enCours}>{enCours ? "Import en cours…" : varianteDe ? "Importer la variante" : "Importer le plan"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
