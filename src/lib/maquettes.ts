import { dessinerMaquette } from "@/lib/plan-vectoriel/maquette";

/** `null` : maison absente ou interdite à ce compte. */
export function reponseMaquette(requete: Request, maison: { plan: Parameters<typeof dessinerMaquette>[0]; terrainM2?: number } | null): Response {
  const indexNiveau = Number(new URL(requete.url).searchParams.get("niveau") ?? 0);
  const svg = maison && dessinerMaquette(maison.plan, { indexNiveau, terrainM2: maison.terrainM2 });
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
