import { ajusterNiveaux, appliquerUsages, NIVEAUX_MAX } from "@/lib/plan-vectoriel/etages";
import type { UsagesPieces } from "@/lib/plan-vectoriel/types-espace";
import { dessinerMaquette } from "@/lib/plan-vectoriel/maquette";

/** Usages à l'essai, écrits en JSON dans l'adresse ; `appliquerUsages` écarte ce qu'il ne connaît pas. */
function lireUsages(texte: string | null): UsagesPieces | undefined {
  try {
    const lu: unknown = texte ? JSON.parse(texte) : null;
    return typeof lu === "object" && lu !== null ? (lu as UsagesPieces) : undefined;
  } catch {
    return undefined;
  }
}

/** `null` : maison absente ou interdite à ce compte. */
export function reponseMaquette(requete: Request, maison: { plan: Parameters<typeof dessinerMaquette>[0]; terrainM2?: number } | null): Response {
  const parametres = new URL(requete.url).searchParams;
  // `niveau` : celui qu'on ouvre. `niveaux` : hauteur à l'essai, avant d'enregistrer le projet.
  const niveau = parametres.get("niveau");
  const essai = Number(parametres.get("niveaux"));
  const plan = maison && (Number.isInteger(essai) && essai >= 1 && essai <= NIVEAUX_MAX ? ajusterNiveaux(maison.plan, essai) : maison.plan);
  const svg = plan && dessinerMaquette(appliquerUsages(plan, lireUsages(parametres.get("usages"))), { indexNiveau: niveau === null ? undefined : Number(niveau), terrainM2: maison.terrainM2 });
  if (!svg) return new Response(null, { status: 404 });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "private, max-age=31536000, immutable",
      // Un autre compte sur le même navigateur ne relit pas ce dessin.
      Vary: "Cookie",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
