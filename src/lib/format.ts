/** Textes et nombres affichés partout de la même façon. */
const entier = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export const nombre = (v: number, decimales = 0) => v.toLocaleString("fr-FR", { maximumFractionDigits: decimales });
/** Espaces insécables pleines : les fines collent les milliers dans un gros prix. */
export const formaterFcfa = (montant: number) => `${entier.format(Math.round(montant)).replace(/\s/g, "\u00a0")}\u00a0FCFA`;
export const formaterM2 = (v: number) => `${entier.format(Math.round(v))} m²`;
const jour = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Dakar" });
const jourEtHeure = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Dakar" });
export const formaterDate = (d: Date) => jour.format(d);
export const formaterDateHeure = (d: Date) => jourEtHeure.format(d);
export const libelleNiveaux = (nb: number) => (nb <= 1 ? "Plain-pied" : `${nb - 1} étage${nb > 2 ? "s" : ""}`);
export const libelleChambres = (nb: number) => (nb === 0 ? "Sans chambre" : `${nb} chambre${nb > 1 ? "s" : ""}`);

/** « 365 sacs », « 1 sac », « 15,4 m² » : seules les unités écrites en toutes lettres s'accordent. */
export const quantite = (v: number, unite: string) =>
  `${nombre(v, 1)} ${unite}${v >= 2 && /^[a-zà-ÿ]{3,}$/i.test(unite) ? "s" : ""}`;

/** Point de départ d'un projet, et base du prix affiché au catalogue. */
export const CHOIX_DEFAUT = { typeStructure: "parpaing", typeToiture: "dalle_beton", standing: "moyen", modeBriques: "usine" } as const;

export const STRUCTURES = {
  parpaing: "Parpaing",
  brique_terre_stabilisee: "Terre stabilisée",
  brique_cuite: "Brique cuite",
  beton_banche: "Béton banché",
} as const;
export const TOITURES = { dalle_beton: "Dalle béton", tole_bac_alu: "Tôle bac alu", tuile: "Tuile" } as const;
export const STANDINGS = { economique: "Économique", moyen: "Moyen", haut: "Haut standing" } as const;
export const BRIQUES = { usine: "Achetés à l'usine", fabrique: "Fabriqués sur site" } as const;

/** Nom du fichier téléchargé : lettres simples, chiffres et tirets, lisibles partout. */
export function nomFichierTrace(nom: string): string {
  const base = nom
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "plan"}.openplan.json`;
}
