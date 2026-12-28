import { notFound, redirect } from "next/navigation";
import { getSession, type Utilisateur } from "./auth";

/** À appeler dans chaque page et chaque action : une mise en page seule ne protège rien. */
export async function exigerSession(): Promise<Utilisateur> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session.user;
}

/** Un client reçoit la même réponse que pour une page qui n'existe pas. */
export async function exigerAdmin(): Promise<Utilisateur> {
  const user = await exigerSession();
  if (user.role !== "admin") notFound();
  return user;
}
