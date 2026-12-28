import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import {
  attribuerFormuleAction,
  changerRoleAction,
  enregistrerPaiementAction,
  reinitialiserMotDePasseAction,
  supprimerCompteAction,
  suspendreCompteAction,
} from "@/app/admin/actions";
import { Champ, ChampsPaiement, Choix } from "@/components/admin/champs";
import { DialogueAction } from "@/components/admin/dialogue-action";
import { dateOuTiret, EtiquettesCompte } from "@/components/admin/elements";
import { TablePaiements } from "@/components/admin/table-paiements";
import { exigerAdmin } from "@/lib/acces";
import { listerFormules, obtenirCompte } from "@/lib/admin";
import { formaterDate } from "@/lib/format";
import { formuleEffective, libelleLimite } from "@/lib/formules";

export default async function ClientPage({ params }: PageProps<"/admin/clients/[id]">) {
  const admin = await exigerAdmin();
  const { id } = await params;
  const [fiche, formules] = await Promise.all([obtenirCompte(Number(id)), listerFormules()]);
  if (!fiche) notFound();

  const { compte, projets, paiements } = fiche;
  const formule = formuleEffective(compte, formules);
  const enCours = formule !== null && formule.id === compte.formuleId;
  const payantes = formules.filter((f) => f.prixMensuelFcfa > 0 && (f.active || f.id === compte.formuleId));
  const soi = compte.id === admin.id;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <Link href="/admin/clients" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Clients
      </Link>
      <h1 className="text-[28px] leading-tight font-semibold tracking-tight break-all">{compte.email}</h1>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-[15px] text-muted-foreground">
        <EtiquettesCompte role={compte.role} suspenduLe={compte.suspenduLe} />
        Inscrit le {formaterDate(compte.createdAt)}, dernière connexion : {dateOuTiret(compte.derniereConnexionLe).toLowerCase()}
      </p>

      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-12">
          <section>
            <h2 className="text-[21px] font-semibold tracking-tight">Formule</h2>
            <p className="mt-2 text-[17px]">
              {formule ? `${formule.nom}, ${libelleLimite(formule.maxProjets)}` : "Aucune formule"}
              {enCours && (compte.formuleFinLe ? `, jusqu'au ${formaterDate(compte.formuleFinLe)}` : ", sans date de fin")}
            </p>
            {compte.formuleId !== null && !enCours && compte.formuleFinLe && (
              <p className="mt-1 text-sm text-amber-800">
                Abonnement {formules.find((f) => f.id === compte.formuleId)?.nom} terminé le {formaterDate(compte.formuleFinLe)}.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {payantes.length > 0 && (
                <DialogueAction
                  bouton="Enregistrer un paiement"
                  variante="default"
                  titre="Enregistrer un paiement"
                  description="La formule du client est prolongée aussitôt. Un renouvellement s'ajoute au temps qui lui reste."
                  valider="Enregistrer"
                  action={enregistrerPaiementAction.bind(null, compte.id)}
                >
                  <ChampsPaiement formules={payantes.map(({ id, nom, prixMensuelFcfa }) => ({ id, nom, prixMensuelFcfa }))} formuleActuelle={compte.formuleId} />
                </DialogueAction>
              )}
              <DialogueAction
                bouton="Changer sans paiement"
                titre="Changer la formule"
                description="Pour offrir une période ou corriger une erreur. Aucun encaissement n'est compté."
                valider="Changer"
                action={attribuerFormuleAction.bind(null, compte.id)}
              >
                <Choix libelle="Formule" name="formuleId" defaultValue={compte.formuleId ?? ""}>
                  <option value="">Formule par défaut</option>
                  {formules.map((f) => <option key={f.id} value={f.id}>{f.nom}{f.active ? "" : " (retirée de la vente)"}</option>)}
                </Choix>
                <Champ libelle="Jusqu'au" name="finLe" type="date" defaultValue={compte.formuleFinLe?.toISOString().slice(0, 10)} aide="Vide : sans date de fin." />
              </DialogueAction>
            </div>
            {payantes.length === 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                Pour encaisser, <Link href="/admin/formules" className="text-primary hover:underline">crée d&apos;abord une formule payante</Link>.
              </p>
            )}
          </section>

          {paiements.length > 0 && (
            <section>
              <h2 className="mb-3 text-[21px] font-semibold tracking-tight">Paiements</h2>
              <TablePaiements paiements={paiements} />
            </section>
          )}

          <section>
            <h2 className="mb-3 text-[21px] font-semibold tracking-tight">Projets</h2>
            {projets.length === 0 ? (
              <p className="text-[15px] text-muted-foreground">Aucun projet.</p>
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {projets.map((p) => (
                  <li key={p.id} className="flex justify-between gap-4 py-3 text-[15px]">
                    <span className="min-w-0 break-words">{p.nom}</span>
                    <span className="whitespace-nowrap text-muted-foreground">{formaterDate(p.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section>
          <h2 className="mb-3 text-[21px] font-semibold tracking-tight">Compte</h2>
          {soi ? (
            <p className="text-[15px] text-muted-foreground">
              C&apos;est ton compte. Ton mot de passe se change dans <Link href="/compte" className="text-primary hover:underline">Mon compte</Link>.
            </p>
          ) : (
            <div className="flex flex-col items-start gap-2">
              <DialogueAction
                bouton="Réinitialiser le mot de passe"
                titre="Réinitialiser le mot de passe ?"
                description="Le mot de passe actuel cesse de marcher et le client est déconnecté partout. Un mot de passe provisoire s'affichera."
                valider="Réinitialiser"
                action={reinitialiserMotDePasseAction.bind(null, compte.id)}
              />
              {compte.suspenduLe ? (
                <DialogueAction bouton="Réactiver le compte" titre="Réactiver ce compte ?" description="Le client pourra de nouveau se connecter et retrouvera ses projets." valider="Réactiver" action={suspendreCompteAction.bind(null, compte.id, false)} />
              ) : (
                <DialogueAction bouton="Suspendre le compte" titre="Suspendre ce compte ?" description="Le client est déconnecté tout de suite et ne peut plus se connecter. Ses projets sont gardés." valider="Suspendre" danger action={suspendreCompteAction.bind(null, compte.id, true)} />
              )}
              {compte.role === "admin" ? (
                <DialogueAction bouton="Retirer les droits admin" titre="Retirer les droits admin ?" description="Cette personne redevient un simple client." valider="Retirer" danger action={changerRoleAction.bind(null, compte.id, "client")} />
              ) : (
                <DialogueAction bouton="Donner les droits admin" titre="Donner les droits admin ?" description="Cette personne pourra tout faire ici : clients, paiements, prix et catalogue. Réserve-le à ton équipe." valider="Donner les droits" danger action={changerRoleAction.bind(null, compte.id, "admin")} />
              )}
              <DialogueAction
                bouton="Supprimer le compte"
                titre="Supprimer ce compte ?"
                description={`Le compte et ses ${projets.length} projet(s) sont effacés pour de bon. Les paiements restent dans la comptabilité.`}
                valider="Supprimer"
                danger
                action={supprimerCompteAction.bind(null, compte.id)}
              >
                <Champ libelle={`Recopie ${compte.email} pour confirmer`} name="confirmation" autoComplete="off" required />
              </DialogueAction>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
