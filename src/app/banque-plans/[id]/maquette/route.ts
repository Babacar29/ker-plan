import { getSession } from "@/lib/auth";
import { obtenirPlanReference, planVisible } from "@/lib/banque-plans";
import { reponseMaquette } from "@/lib/maquettes";

export async function GET(requete: Request, { params }: RouteContext<"/banque-plans/[id]/maquette">) {
  const session = await getSession();
  const ligne = session && (await obtenirPlanReference(Number((await params).id)));
  const plan = ligne && planVisible(ligne, session.user.role === "admin") ? ligne.planVectoriel : null;
  return reponseMaquette(requete, plan ? { plan } : null);
}
