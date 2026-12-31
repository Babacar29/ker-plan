import type { Projet } from "@/db/schema";

/** À augmenter quand le dessin change : les navigateurs gardent chaque maquette en mémoire. */
const VERSION = 4;

export const URL_MAQUETTE_ACCUEIL = `/login/maquette?v=${VERSION}`;
export const urlMaquettePlan = (id: number) => `/banque-plans/${id}/maquette?v=${VERSION}`;
/** Un projet modifié a une nouvelle adresse, donc un nouveau dessin. */
export const urlMaquetteProjet = (p: Pick<Projet, "id" | "updatedAt">) => `/projets/${p.id}/maquette?v=${VERSION}-${p.updatedAt.getTime()}`;
