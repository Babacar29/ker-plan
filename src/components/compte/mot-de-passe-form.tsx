"use client";

import { useActionState } from "react";
import { changerMotDePasseAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const CHAMPS = [
  { nom: "actuel", libelle: "Mot de passe actuel", remplissage: "current-password" },
  { nom: "nouveau", libelle: "Nouveau mot de passe", remplissage: "new-password" },
  { nom: "confirmation", libelle: "Nouveau mot de passe, encore une fois", remplissage: "new-password" },
] as const;

export function MotDePasseForm() {
  const [etat, action, enCours] = useActionState(changerMotDePasseAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-5">
      {CHAMPS.map((c) => (
        <div key={c.nom} className="flex flex-col gap-2">
          <Label htmlFor={c.nom}>{c.libelle}</Label>
          <Input id={c.nom} name={c.nom} type="password" autoComplete={c.remplissage} minLength={c.nom === "actuel" ? undefined : 8} required />
        </div>
      ))}
      {etat?.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}
      {etat?.ok && <p role="status" className="text-sm">Mot de passe changé. Tes autres appareils sont déconnectés.</p>}
      <Button type="submit" disabled={enCours} className="self-start">{enCours ? "Enregistrement…" : "Changer le mot de passe"}</Button>
    </form>
  );
}
