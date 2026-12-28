import { getSession } from "@/lib/auth";
import { reponseMaquette } from "@/lib/maquettes";
import { estPlanVectoriel } from "@/lib/plan-vectoriel/metre";
import { obtenirProjet } from "@/lib/projets";

export async function GET(requete: Request, { params }: RouteContext<"/projets/[id]/maquette">) {
  const session = await getSession();
  const id = Number((await params).id);
  const projet = session && Number.isInteger(id) ? await obtenirProjet(id, session.user.id) : null;
  const plan = projet?.planGenere;
  return reponseMaquette(requete, projet && estPlanVectoriel(plan) ? { plan, terrainM2: Number(projet.surfaceTerrainM2) } : null);
}
