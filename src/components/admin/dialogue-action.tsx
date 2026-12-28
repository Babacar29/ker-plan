"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { Resultat } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** Une action d'admin : un bouton, ce qu'elle va faire, ses champs, et le refus éventuel sur place. */
export function DialogueAction({
  bouton,
  variante = "outline",
  titre,
  description,
  valider,
  danger = false,
  action,
  children,
}: {
  bouton: ReactNode;
  variante?: "default" | "outline" | "ghost";
  titre: string;
  description?: string;
  valider: string;
  danger?: boolean;
  action: (donnees: FormData) => Promise<Resultat>;
  children?: ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [resultat, setResultat] = useState<Resultat>({});
  const [enCours, demarrerTransition] = useTransition();

  function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    demarrerTransition(async () => {
      try {
        const r = await action(donnees);
        setResultat(r);
        if (!r.erreur && !r.secret) setOuvert(false);
      } catch (erreur) {
        // Une redirection de Next passe par ici : elle doit suivre son cours.
        if (erreur && typeof erreur === "object" && "digest" in erreur && String(erreur.digest).startsWith("NEXT_")) throw erreur;
        setResultat({ erreur: "Rien n'a été enregistré. Vérifie ta connexion et réessaie." });
      }
    });
  }

  return (
    <Dialog
      open={ouvert}
      onOpenChange={(o) => {
        setOuvert(o);
        if (o) setResultat({});
      }}
    >
      <DialogTrigger render={<Button variant={variante} size="sm" className={danger ? "text-destructive hover:text-destructive" : undefined} />}>{bouton}</DialogTrigger>
      <DialogContent>
        {resultat.secret ? (
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Mot de passe provisoire</DialogTitle>
              <DialogDescription>Transmets-le au client. Il ne sera plus affiché après fermeture, et le client pourra le changer dans « Mon compte ».</DialogDescription>
            </DialogHeader>
            <p className="rounded-md bg-muted px-4 py-3 text-center font-mono text-[21px] tracking-wide select-all">{resultat.secret}</p>
            <DialogFooter>
              <DialogClose render={<Button />}>J&apos;ai noté</DialogClose>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={soumettre} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{titre}</DialogTitle>
              {description && <DialogDescription>{description}</DialogDescription>}
            </DialogHeader>
            {children}
            {resultat.erreur && <p role="alert" className="text-sm text-destructive">{resultat.erreur}</p>}
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Fermer</DialogClose>
              <Button type="submit" variant={danger ? "destructive" : "default"} disabled={enCours}>{enCours ? "En cours…" : valider}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
