import { MotDePasseForm } from "@/components/compte/mot-de-passe-form";
import { exigerSession } from "@/lib/acces";
import { formaterDate } from "@/lib/format";
import { libelleLimite } from "@/lib/formules";
import { droitsProjets } from "@/lib/projets";

export default async function ComptePage() {
  const user = await exigerSession();
  const { formule, finLe, max, utilises } = await droitsProjets(user.id);

  return (
    <main className="mx-auto w-full max-w-md px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[34px]">Mon compte</h1>
      <p className="mt-1 text-[17px] break-all text-muted-foreground">{user.email}</p>

      {user.role === "client" && formule && (
        <section className="mt-10">
          <h2 className="text-[21px] font-semibold tracking-tight">Ta formule</h2>
          <p className="mt-2 text-[17px]">{formule.nom}, {libelleLimite(max)}{finLe && `, jusqu'au ${formaterDate(finLe)}`}</p>
          <p className="mt-1 text-[15px] text-muted-foreground">{utilises === 0 ? "Aucun projet pour l’instant" : `Tu as ${utilises} projet${utilises > 1 ? "s" : ""}`}.</p>
        </section>
      )}

      <section className="mt-10">
        <h2 className="mb-4 text-[21px] font-semibold tracking-tight">Changer de mot de passe</h2>
        <MotDePasseForm />
      </section>
    </main>
  );
}
