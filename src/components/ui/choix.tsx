"use client";

/** Un choix parmi quelques options, toutes visibles. Boutons radio natifs : clavier et lecteurs d'écran compris. */
export function Choix<T extends string>({
  nom,
  legende,
  options,
  valeur,
  onChange,
  aide,
}: {
  nom: string;
  legende: string;
  options: Record<T, string>;
  valeur: T;
  onChange: (v: T) => void;
  aide?: string;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{legende}</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.entries(options) as [T, string][]).map(([v, libelle]) => (
          <label key={v} className="cursor-pointer">
            <input type="radio" name={nom} value={v} checked={valeur === v} onChange={() => onChange(v)} className="peer sr-only" />
            <span className="flex h-11 items-center rounded-[14px] border border-input px-4 text-sm transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:font-semibold peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 hover:bg-muted">
              {libelle}
            </span>
          </label>
        ))}
      </div>
      {aide && <p className="mt-2 text-[13px] text-muted-foreground">{aide}</p>}
    </fieldset>
  );
}
