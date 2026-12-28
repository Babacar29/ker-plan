import type { PlanVectoriel } from "./types";

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export interface ImageExtraite {
  indexNiveau: number;
  contenu: Buffer;
  typeMime: string;
  extension: string;
}

/**
 * Sort les images de fond du plan : elles vont dans le stockage de fichiers, pas en base.
 * Seules les photos sont gardées ; un SVG peut contenir un script et n'est jamais publié.
 */
export function extraireImagesFond(plan: PlanVectoriel): { images: ImageExtraite[]; avertissements: string[] } {
  const images: ImageExtraite[] = [];
  const avertissements: string[] = [];
  for (const n of plan.niveaux) {
    if (!n.imageFond) continue;
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(n.imageFond.url);
    if (!m) {
      avertissements.push(`${n.nom} : image de fond ignorée, seuls JPEG, PNG et WebP sont acceptés.`);
      continue;
    }
    images.push({ indexNiveau: n.index, contenu: Buffer.from(m[2], "base64"), typeMime: m[1], extension: EXTENSIONS[m[1]] });
  }
  return { images, avertissements };
}

/** Remplace chaque image de fond par son adresse publiée ; sans adresse, elle est retirée. */
export function remplacerImagesFond(plan: PlanVectoriel, adresses: Map<number, string>): PlanVectoriel {
  return {
    ...plan,
    niveaux: plan.niveaux.map((n) => {
      const url = adresses.get(n.index);
      return { ...n, imageFond: n.imageFond && url ? { ...n.imageFond, url } : undefined };
    }),
  };
}
