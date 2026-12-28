"use client";

import { useActionState } from "react";
import { importerPlanAction } from "@/app/banque-plans/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ImportForm() {
  const [etat, action, enCours] = useActionState(importerPlanAction, undefined);

  return (
    <form action={action} className="flex flex-col gap-3 rounded-xl border border-border p-6">
      <Label htmlFor="fichier">Plan tracé (.openplan.json)</Label>
      <Input id="fichier" name="fichier" type="file" accept=".json,application/json" required />

      <Label htmlFor="source">Source (optionnel)</Label>
      <Input id="source" name="source" type="text" placeholder="ex: Sene Archi" />

      {etat?.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}

      <Button type="submit" disabled={enCours}>{enCours ? "Import en cours…" : "Importer le plan"}</Button>
    </form>
  );
}
