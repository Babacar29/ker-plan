"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Check } from "lucide-react";
import { mettreAJourForfaitMainOeuvreAction, mettreAJourPrixMateriauAction, mettreAJourRatioAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { libelleCorpsMetier, type Catalogues } from "@/lib/cost-engine";

const parNom = (a: { nom: string }, b: { nom: string }) => a.nom.localeCompare(b.nom, "fr");

/** Prix demandés au plombier : le devis ne compte pas encore les sanitaires. */
const noteMateriau = (cle: string) => (cle.startsWith("sanitaire_") ? "Pas encore compté dans le devis" : undefined);

export function ParametresEditor({ materiaux, mainOeuvre, ratios }: Catalogues) {
  const aDemander = materiaux.filter((m) => m.aDemanderA && !m.confirmeLe);
  const metiers = [...new Set(aDemander.map((m) => m.aDemanderA!))].sort((a, b) => a.localeCompare(b, "fr"));

  return (
    <div className="space-y-12">
      {aDemander.length > 0 && (
        <section>
          <h2 className="text-[21px] font-semibold tracking-tight">{aDemander.length} prix à demander</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Les montants affichés sont des estimations. Remplace-les par le prix reçu, ou confirme-les s&apos;ils sont justes : la ligne rejoint alors la liste des matériaux.
          </p>
          {metiers.map((metier) => (
            <div key={metier} className="mt-6">
              <h3 className="text-[17px] font-semibold">{metier}</h3>
              <div className="mt-1 divide-y divide-border border-y border-border">
                {aDemander.filter((m) => m.aDemanderA === metier).map((m) => ({ ...m, nom: m.libelle })).sort(parNom).map((m) => (
                  <Ligne key={m.id} id={`materiau-${m.id}`} libelle={m.nom} note={noteMateriau(m.cle)} unite={`FCFA / ${m.unite}`} valeur={Number(m.prixUnitaireFcfa)} aConfirmer enregistrer={(v) => mettreAJourPrixMateriauAction(m.id, v)} />
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
      <Section titre="Matériaux">
        {materiaux.filter((m) => !aDemander.includes(m)).map((m) => ({ ...m, nom: m.libelle })).sort(parNom).map((m) => (
          <Ligne key={m.id} id={`materiau-${m.id}`} libelle={m.nom} note={noteMateriau(m.cle)} unite={`FCFA / ${m.unite}`} valeur={Number(m.prixUnitaireFcfa)} enregistrer={(v) => mettreAJourPrixMateriauAction(m.id, v)} />
        ))}
      </Section>
      <Section titre="Main d'œuvre">
        {mainOeuvre.map((m) => ({ ...m, nom: libelleCorpsMetier(m.corpsMetier) })).sort(parNom).map((m) => (
          <Ligne key={m.id} id={`metier-${m.id}`} libelle={m.nom} unite="FCFA / m²" valeur={Number(m.forfaitFcfaM2)} enregistrer={(v) => mettreAJourForfaitMainOeuvreAction(m.id, v)} />
        ))}
      </Section>
      <Section titre="Quantités par ouvrage" aide="Réglages techniques : à changer avec l'avis d'un maçon ou d'un ingénieur.">
        {ratios.map((r) => ({ ...r, nom: r.libelle })).sort(parNom).map((r) => (
          <Ligne key={r.id} id={`ratio-${r.id}`} libelle={r.nom} unite={r.unite === "ratio" ? "" : r.unite} valeur={Number(r.valeur)} enregistrer={(v) => mettreAJourRatioAction(r.id, v)} />
        ))}
      </Section>
    </div>
  );
}

function Section({ titre, aide, children }: { titre: string; aide?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-[21px] font-semibold tracking-tight">{titre}</h2>
      {aide && <p className="mt-1 text-sm text-muted-foreground">{aide}</p>}
      <div className="mt-3 divide-y divide-border border-y border-border">{children}</div>
    </section>
  );
}

function Ligne({
  id,
  libelle,
  note,
  unite,
  valeur,
  aConfirmer = false,
  enregistrer,
}: {
  id: string;
  libelle: string;
  note?: string;
  unite: string;
  valeur: number;
  /** Prix estimé : on peut le valider sans le changer. Zéro veut dire inconnu. */
  aConfirmer?: boolean;
  enregistrer: (v: number) => Promise<void>;
}) {
  const [saisie, setSaisie] = useState(aConfirmer && valeur === 0 ? "" : String(valeur));
  const [enregistre, setEnregistre] = useState(false);
  const [echec, setEchec] = useState(false);
  const [enCours, demarrerTransition] = useTransition();
  const nouvelle = Number(saisie);
  const valide = saisie.trim() !== "" && Number.isFinite(nouvelle) && (aConfirmer ? nouvelle > 0 : nouvelle >= 0);
  const modifie = nouvelle !== valeur || !valide;

  function soumettre(e: React.FormEvent) {
    e.preventDefault();
    if (!valide || (!modifie && !aConfirmer)) return;
    setEchec(false);
    demarrerTransition(async () => {
      try {
        await enregistrer(nouvelle);
        setEnregistre(true);
      } catch {
        setEchec(true);
      }
    });
  }

  return (
    <form onSubmit={soumettre} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <label htmlFor={id} className="min-w-0 flex-1 basis-56 text-[15px]">
        {libelle}
        {note && <span className="block text-[13px] text-muted-foreground">{note}</span>}
      </label>
      <div className="flex items-center gap-3">
        <div className="relative">
          <Input
            id={id}
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            aria-describedby={`${id}-unite`}
            aria-invalid={(!valide && !(aConfirmer && saisie === "")) || undefined}
            className="w-52 [appearance:textfield] pr-28 text-right tabular-nums [&::-webkit-inner-spin-button]:appearance-none"
            value={saisie}
            onChange={(e) => {
              setSaisie(e.target.value);
              setEnregistre(false);
            }}
          />
          <span id={`${id}-unite`} className="pointer-events-none absolute inset-y-0 left-[6.25rem] flex items-center pl-2 text-[13px] text-muted-foreground">
            {unite}
          </span>
        </div>
        <span className="flex w-28 justify-start" aria-live="polite">
          {modifie ? (
            <Button type="submit" size="sm" disabled={enCours || !valide}>{enCours ? "Envoi…" : "Enregistrer"}</Button>
          ) : aConfirmer ? (
            <Button type="submit" size="sm" variant="outline" disabled={enCours}>{enCours ? "Envoi…" : "Confirmer"}</Button>
          ) : (
            enregistre && <span className="flex items-center gap-1 text-sm text-muted-foreground"><Check className="size-4" /> Enregistré</span>
          )}
        </span>
      </div>
      {echec && <p role="alert" className="basis-full text-sm text-destructive">Prix non enregistré. Vérifie ta connexion et réessaie.</p>}
    </form>
  );
}
