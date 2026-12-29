import { getSession } from "@/lib/auth";
import { fichierPlanReference, nomPlanReference } from "@/lib/banque-plans";
import { nomFichierTrace } from "@/lib/format";

/** Le fichier importé, à modifier puis à réimporter comme variante. Réservé aux admins. */
export async function GET(_requete: Request, { params }: RouteContext<"/banque-plans/[id]/trace">) {
  const session = await getSession();
  if (session?.user.role !== "admin") return new Response(null, { status: 404 });
  const id = Number((await params).id);
  const contenu = await fichierPlanReference(id);
  if (contenu === null) return new Response(null, { status: 404 });
  return new Response(contenu, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nomFichierTrace((await nomPlanReference(id)) ?? `plan ${id}`)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
