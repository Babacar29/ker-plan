import { lirePage, PageAdmin, Pagination } from "@/components/admin/elements";
import { TablePaiements } from "@/components/admin/table-paiements";
import { exigerAdmin } from "@/lib/acces";
import { listerPaiements } from "@/lib/admin";

export default async function PaiementsPage({ searchParams }: PageProps<"/admin/paiements">) {
  await exigerAdmin();
  const page = lirePage((await searchParams).page);
  const { total, lignes } = await listerPaiements(page);

  return (
    <PageAdmin titre="Paiements" aide="Enregistre un paiement depuis la fiche du client : son abonnement est prolongé en même temps.">
      {total === 0 ? <p className="text-[17px] text-muted-foreground">Aucun paiement pour l&apos;instant.</p> : <TablePaiements paiements={lignes} avecClient />}
      <Pagination page={page} total={total} adresse={(p) => `/admin/paiements?page=${p}`} />
    </PageAdmin>
  );
}
