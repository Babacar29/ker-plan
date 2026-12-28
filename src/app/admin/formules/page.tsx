import { choisirFormuleParDefautAction, enregistrerFormuleAction } from "@/app/admin/actions";
import { ChampsFormule } from "@/components/admin/champs";
import { DialogueAction } from "@/components/admin/dialogue-action";
import { Etiquette, PageAdmin } from "@/components/admin/elements";
import { exigerAdmin } from "@/lib/acces";
import { listerFormules } from "@/lib/admin";
import { formaterFcfa } from "@/lib/format";
import { libelleLimite } from "@/lib/formules";

export default async function FormulesPage() {
  await exigerAdmin();
  const formules = await listerFormules();

  return (
    <PageAdmin
      titre="Formules"
      aide="Ce que tu vends. La formule par défaut s'applique à tout client sans abonnement en cours."
      actions={
        <DialogueAction bouton="Nouvelle formule" variante="default" titre="Nouvelle formule" valider="Créer" action={enregistrerFormuleAction.bind(null, null)}>
          <ChampsFormule />
        </DialogueAction>
      }
    >
      <ul className="divide-y divide-border border-y border-border">
        {formules.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
            <div>
              <p className="flex flex-wrap items-center gap-2 text-[17px] font-semibold">
                {f.nom}
                {f.parDefaut && <Etiquette>Par défaut</Etiquette>}
                {!f.active && <Etiquette ton="alerte">Retirée de la vente</Etiquette>}
              </p>
              <p className="mt-0.5 text-[15px] text-muted-foreground">
                {f.prixMensuelFcfa === 0 ? "Gratuit" : `${formaterFcfa(f.prixMensuelFcfa)} par mois`}, {libelleLimite(f.maxProjets)}
                {f.nbClients > 0 && `, attribuée à ${f.nbClients} client${f.nbClients > 1 ? "s" : ""}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!f.parDefaut && f.active && (
                <DialogueAction
                  bouton="Mettre par défaut"
                  variante="ghost"
                  titre={`Mettre « ${f.nom} » par défaut ?`}
                  description={`Elle s'appliquera tout de suite à tous les clients sans abonnement : ${libelleLimite(f.maxProjets)}. Leurs projets existants sont gardés.`}
                  valider="Mettre par défaut"
                  action={choisirFormuleParDefautAction.bind(null, f.id)}
                />
              )}
              <DialogueAction
                bouton="Modifier"
                titre={`Modifier « ${f.nom} »`}
                description="La limite de projets change aussitôt pour les clients de cette formule. Les paiements déjà enregistrés ne bougent pas."
                valider="Enregistrer"
                action={enregistrerFormuleAction.bind(null, f.id)}
              >
                <ChampsFormule formule={f} />
              </DialogueAction>
            </div>
          </li>
        ))}
      </ul>
    </PageAdmin>
  );
}
