import { dessinerMaquette } from "@/lib/plan-vectoriel/maquette";
import { EXEMPLE_VILLA_OPENPLAN3D } from "@/lib/plan-vectoriel/exemple-villa";
import { importerOpenPlan3D } from "@/lib/plan-vectoriel/import-openplan3d";

/** La maison des écrans de connexion : un exemple, visible sans compte. Dessinée une fois, à la construction de l'app. */
export const dynamic = "force-static";

export function GET() {
  return new Response(dessinerMaquette(importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D).plan), {
    headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=86400" },
  });
}
