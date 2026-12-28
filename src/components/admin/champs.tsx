"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import type { Formule } from "@/db/schema";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formaterFcfa } from "@/lib/format";
import { MOYENS_PAIEMENT } from "@/lib/formules";

export function Champ({ libelle, aide, ...props }: { libelle: string; aide?: string } & ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{libelle}</Label>
      <Input id={id} aria-describedby={aide ? `${id}-aide` : undefined} {...props} />
      {aide && <p id={`${id}-aide`} className="text-[13px] text-muted-foreground">{aide}</p>}
    </div>
  );
}

export function Choix({ libelle, children, ...props }: { libelle: string; children: ReactNode } & ComponentProps<"select">) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{libelle}</Label>
      <select id={id} className="h-11 w-full rounded-md border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm" {...props}>
        {children}
      </select>
    </div>
  );
}

type Offre = Pick<Formule, "id" | "nom" | "prixMensuelFcfa">;

/** Le montant suit la formule et la durée, et reste modifiable pour une remise. */
export function ChampsPaiement({ formules, formuleActuelle }: { formules: Offre[]; formuleActuelle: number | null }) {
  const depart = formules.find((f) => f.id === formuleActuelle) ?? formules[0];
  const [formuleId, setFormuleId] = useState(depart.id);
  const [mois, setMois] = useState("1");
  const [remise, setRemise] = useState<string | null>(null);
  const prix = formules.find((f) => f.id === formuleId)?.prixMensuelFcfa ?? 0;

  return (
    <>
      <Choix libelle="Formule" name="formuleId" value={formuleId} onChange={(e) => { setFormuleId(Number(e.target.value)); setRemise(null); }}>
        {formules.map((f) => <option key={f.id} value={f.id}>{f.nom}, {formaterFcfa(f.prixMensuelFcfa)} par mois</option>)}
      </Choix>
      <div className="grid gap-4 sm:grid-cols-2">
        <Champ libelle="Nombre de mois" name="mois" type="number" min={1} max={36} required value={mois} onChange={(e) => { setMois(e.target.value); setRemise(null); }} />
        <Champ libelle="Montant reçu (FCFA)" name="montantFcfa" type="number" min={1} required value={remise ?? String(prix * Number(mois))} onChange={(e) => setRemise(e.target.value)} />
      </div>
      <Choix libelle="Moyen de paiement" name="moyen" defaultValue="wave">
        {Object.entries(MOYENS_PAIEMENT).map(([cle, nom]) => <option key={cle} value={cle}>{nom}</option>)}
      </Choix>
      <Champ libelle="Référence (facultatif)" name="reference" maxLength={100} placeholder="Numéro de transaction" />
    </>
  );
}

export function ChampsFormule({ formule }: { formule?: Formule }) {
  return (
    <>
      <Champ libelle="Nom" name="nom" required maxLength={40} defaultValue={formule?.nom} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Champ libelle="Prix par mois (FCFA)" name="prixMensuelFcfa" type="number" min={0} required defaultValue={formule?.prixMensuelFcfa ?? ""} />
        <Champ libelle="Projets maximum" name="maxProjets" type="number" min={1} defaultValue={formule?.maxProjets ?? ""} aide="Vide : illimité." />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={formule?.active ?? true} className="size-4 accent-primary" /> En vente
      </label>
    </>
  );
}
