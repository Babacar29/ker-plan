import Link from "next/link";
import { annulerPaiementAction } from "@/app/admin/actions";
import type { Paiement } from "@/db/schema";
import { DialogueAction } from "@/components/admin/dialogue-action";
import { Etiquette } from "@/components/admin/elements";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formaterDate, formaterFcfa } from "@/lib/format";
import { MOYENS_PAIEMENT } from "@/lib/formules";

export function TablePaiements({ paiements, avecClient = false }: { paiements: Paiement[]; avecClient?: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          {avecClient && <TableHead>Client</TableHead>}
          <TableHead>Formule</TableHead>
          <TableHead>Moyen</TableHead>
          <TableHead className="text-right">Montant</TableHead>
          <TableHead><span className="sr-only">Actions</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {paiements.map((p) => (
          <TableRow key={p.id}>
            <TableCell className="whitespace-nowrap">{formaterDate(p.payeLe)}</TableCell>
            {avecClient && <TableCell>{p.userId ? <Link href={`/admin/clients/${p.userId}`} className="text-primary hover:underline">{p.clientEmail}</Link> : p.clientEmail}</TableCell>}
            <TableCell className="whitespace-nowrap">{p.formuleNom}, {p.mois} mois</TableCell>
            <TableCell>{MOYENS_PAIEMENT[p.moyen]}{p.reference && <span className="block text-[13px] text-muted-foreground">{p.reference}</span>}</TableCell>
            <TableCell className={`text-right whitespace-nowrap tabular-nums ${p.annuleLe ? "text-muted-foreground line-through" : ""}`}>{formaterFcfa(p.montantFcfa)}</TableCell>
            <TableCell className="text-right">
              {p.annuleLe ? (
                <Etiquette>Annulé</Etiquette>
              ) : (
                <DialogueAction
                  bouton="Annuler"
                  variante="ghost"
                  titre="Annuler ce paiement ?"
                  description={`${formaterFcfa(p.montantFcfa)} ne compteront plus dans les encaissements. La formule du client ne change pas : corrige-la sur sa fiche si besoin.`}
                  valider="Annuler le paiement"
                  danger
                  action={annulerPaiementAction.bind(null, p.id)}
                />
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
