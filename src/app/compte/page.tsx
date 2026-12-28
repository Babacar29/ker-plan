import { LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions";
import { Panneau } from "@/components/panneau";
import { Button } from "@/components/ui/button";
import { MotDePasseForm } from "@/components/compte/mot-de-passe-form";
import { exigerSession } from "@/lib/acces";
import { formaterDate } from "@/lib/format";
import { libelleLimite } from "@/lib/formules";
import { droitsProjets } from "@/lib/projets";

export default async function ComptePage() {
  const user = await exigerSession();
  const { formule, finLe, max, utilises } = await droitsProjets(user.id);

  return (
    <Panneau titre="Ton compte">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-[17px] break-all">{user.email}</p>
        <form action={logoutAction}>
          <Button type="submit" variant="outline"><LogOut /> Se déconnecter</Button>
        </form>
      </div>

      {user.role === "client" && formule && (
        <section className="border-t border-border pt-7">
          <h2 className="text-[21px] font-semibold tracking-tight">Ta formule</h2>
          <p className="mt-2 text-[17px]">{formule.nom}, {libelleLimite(max)}{finLe && `, jusqu'au ${formaterDate(finLe)}`}</p>
          <p className="mt-1 text-[15px] text-muted-foreground">{utilises === 0 ? "Aucun projet pour l’instant" : `Tu as ${utilises} projet${utilises > 1 ? "s" : ""}`}.</p>
        </section>
      )}

      <section className="border-t border-border pt-7">
        <h2 className="mb-4 text-[21px] font-semibold tracking-tight">Changer de mot de passe</h2>
        <MotDePasseForm />
      </section>
    </Panneau>
  );
}
