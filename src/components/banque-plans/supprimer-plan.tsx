"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { supprimerPlanReferenceAction } from "@/app/banque-plans/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function SupprimerPlan({ id, nom }: { id: number; nom: string }) {
  const [enCours, demarrerTransition] = useTransition();
  return (
    <Dialog>
      <DialogTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={`Supprimer ${nom}`} title="Supprimer" className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive" />}
      >
        <Trash2 />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Supprimer « {nom} » ?</DialogTitle>
          <DialogDescription>Le plan quitte le catalogue pour de bon. Les projets qui l&apos;utilisent gardent leur copie et leur devis.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Annuler</DialogClose>
          <Button variant="destructive" disabled={enCours} onClick={() => demarrerTransition(() => supprimerPlanReferenceAction(id))}>
            {enCours ? "Suppression…" : "Supprimer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
