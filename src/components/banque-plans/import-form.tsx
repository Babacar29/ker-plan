"use client";

import { useActionState, useState } from "react";
import { FileUp, Plus } from "lucide-react";
import { importerPlanAction } from "@/app/banque-plans/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ImporterPlan() {
  const [etat, action, enCours] = useActionState(importerPlanAction, undefined);
  const [fichier, setFichier] = useState<string | null>(null);

  return (
    <Dialog onOpenChange={() => setFichier(null)}>
      <DialogTrigger render={<Button />}>
        <Plus /> Importer un plan
      </DialogTrigger>
      <DialogContent>
        <form action={action} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Importer un plan</DialogTitle>
            <DialogDescription>Tu le relis ensuite, puis tu le valides pour le proposer aux projets.</DialogDescription>
          </DialogHeader>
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
            <Label htmlFor="source" className="mb-2">Auteur du plan (facultatif)</Label>
            <Input id="source" name="source" type="text" placeholder="Sene Archi" />
          </div>
          {etat?.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}
          <Button type="submit" size="lg" disabled={enCours}>{enCours ? "Import en cours…" : "Importer le plan"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
