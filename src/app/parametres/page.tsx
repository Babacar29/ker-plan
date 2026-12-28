import { redirect } from "next/navigation";

/** Ancienne adresse des prix, réservés désormais à l'espace admin. */
export default function ParametresPage() {
  redirect("/admin/prix");
}
