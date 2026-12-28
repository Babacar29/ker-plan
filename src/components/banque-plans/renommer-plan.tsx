"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { renommerPlanReferenceAction } from "@/app/banque-plans/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NOM_PLAN_MAX } from "@/lib/plan-vectoriel/types";

export function RenommerPlan({ id, nom }: { id: number; nom: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [valeur, setValeur] = useState(nom);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrerTransition] = useTransition();

  function basculer(o: boolean) {
    setOuvert(o);
    setValeur(nom);
    setErreur(null);
  }

  function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    demarrerTransition(async () => {
      const refus = await renommerPlanReferenceAction(id, valeur);
      if (refus) setErreur(refus.erreur);
      else setOuvert(false);
    });
  }

  return (
    <Dialog open={ouvert} onOpenChange={basculer}>
      <DialogTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={`Renommer ${nom}`} title="Renommer" className="text-muted-foreground" />}
      >
        <Pencil />
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={enregistrer} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Renommer le plan</DialogTitle>
            <DialogDescription>Les projets qui utilisent ce plan afficheront le nouveau nom.</DialogDescription>
          </DialogHeader>
          <Input aria-label="Nom du plan" value={valeur} maxLength={NOM_PLAN_MAX} onChange={(e) => setValeur(e.target.value)} />
          {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Annuler</DialogClose>
            <Button type="submit" disabled={enCours || !valeur.trim()}>{enCours ? "Enregistrement…" : "Enregistrer"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
