import type { TypeEspace } from "./types";

/** Mots-clés cherchés dans le nom de la pièce (minuscules, sans accents). Le premier qui correspond gagne. */
const REGLES_NOM: [TypeEspace, RegExp][] = [
  ["sdb", /\b(sdb|s d b|sde|salles? (de )?bains?|salles? d ?eau|douches?|bains?|bathroom|shower)\b/],
  ["wc", /\b(wc|w c|toilettes?|toilet|toill?|lavabos?)\b/],
  ["cuisine", /\b(cuisines?|kitchenette|kitchen)\b/],
  ["salle_a_manger", /\b(salles? a manger|sam|dining( room)?)\b/],
  ["salon", /\b(salons?|sejours?|espace familial|living( room)?|lounge)\b/],
  ["chambre", /\b(chambres?|ch \d+|ch\d+|ch|suites?|bedroom|master)\b/],
  ["bureau", /\b(bureaux?|office|study)\b/],
  ["garage", /\b(garages?|parking|carport)\b/],
  ["terrasse", /\b(terrasses?|balcons?|verandas?|loggias?|terrace|balcony|porch)\b/],
  ["cour", /\b(cours?|jardins?|patio|courtyard|garden|yard)\b/],
  [
    "rangement",
    /\b(magasins?|debarras|placards?|dressings?|buanderies?|celliers?|rangements?|stock|closet|pantry|laundry( room)?|storage)\b/,
  ],
  [
    "circulation",
    /\b(couloirs?|degagements?|circulations?|halls?|entrees?|vestibules?|paliers?|escaliers?|cage|hallway|corridor|entry(way)?|landing|stairs?)\b/,
  ],
];

/** Types de pièce d'openPlan3D (details.roomType). */
const TYPES_OPENPLAN3D: Record<string, TypeEspace> = {
  livingRoom: "salon",
  bedroom: "chambre",
  kitchen: "cuisine",
  bathroom: "sdb",
  diningRoom: "salle_a_manger",
  office: "bureau",
  hallway: "circulation",
  entryway: "circulation",
  closet: "rangement",
  pantry: "rangement",
  laundryRoom: "rangement",
  garage: "garage",
};

function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Type déduit du seul nom ; null si aucun mot-clé ne correspond. */
export function typeDepuisNom(nom: string): TypeEspace | null {
  const texte = normaliser(nom);
  if (!texte) return null;
  for (const [type, motif] of REGLES_NOM) {
    if (motif.test(texte)) return type;
  }
  return null;
}

/**
 * Type d'une pièce : d'abord son nom, puis le type choisi dans openPlan3D, puis sa catégorie.
 * Une pièce inconnue devient "autre" : elle n'est jamais écartée.
 */
export function deduireTypeEspace(
  nom: string,
  indices: { typeOpenPlan3D?: string | null; categorie?: string | null } = {},
): TypeEspace {
  const parNom = typeDepuisNom(nom);
  if (parNom) return parNom;
  const parType = indices.typeOpenPlan3D ? TYPES_OPENPLAN3D[indices.typeOpenPlan3D] : undefined;
  if (parType) return parType;
  if (indices.categorie === "outdoor") return "terrasse";
  if (indices.categorie === "garage") return "garage";
  if (indices.categorie === "utility") return "rangement";
  return "autre";
}

export function estTypeExterieur(type: TypeEspace): boolean {
  return type === "terrasse" || type === "cour";
}

export const LIBELLE_TYPE: Record<TypeEspace, string> = {
  salon: "Salon",
  salle_a_manger: "Salle à manger",
  cuisine: "Cuisine",
  chambre: "Chambre",
  sdb: "Salle de bain",
  wc: "WC",
  circulation: "Circulation",
  bureau: "Bureau",
  rangement: "Rangement",
  garage: "Garage",
  terrasse: "Terrasse",
  cour: "Cour",
  autre: "Autre",
};

/** Usages qu'on peut donner à une pièce d'étage. */
export const USAGES = ["chambre", "salon", "salle_a_manger", "cuisine", "sdb", "wc", "bureau", "rangement", "circulation", "autre"] as const satisfies readonly TypeEspace[];
export type Usage = (typeof USAGES)[number];
/** Par identifiant de pièce. */
export type UsagesPieces = Record<string, Usage>;

/** Teinte du plan 2D. */
export const COULEUR_PLAN: Record<TypeEspace, string> = {
  salon: "#F4E9D4",
  salle_a_manger: "#F2E4CA",
  cuisine: "#FBE8B6",
  chambre: "#DDE8F6",
  sdb: "#CFEDE5",
  wc: "#DEE4E9",
  circulation: "#EFEBE4",
  bureau: "#E7E1F4",
  rangement: "#E8E3DB",
  garage: "#DADAD6",
  terrasse: "#EBD5B3",
  cour: "#E4D7BE",
  autre: "#EDEDED",
};

/** Revêtement de sol en 3D. */
export const COULEUR_SOL: Record<TypeEspace, string> = {
  salon: "#E9E4DA",
  salle_a_manger: "#E9E4DA",
  cuisine: "#E3E1DC",
  chambre: "#DCCBB2",
  sdb: "#D5E1E4",
  wc: "#D5E1E4",
  circulation: "#E6E1D7",
  bureau: "#DCCBB2",
  rangement: "#D9D4CB",
  garage: "#C7C4BE",
  terrasse: "#C9A27E",
  cour: "#D8C6A2",
  autre: "#E2E0DB",
};
