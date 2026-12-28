import { lirePage, PageAdmin, Pagination } from "@/components/admin/elements";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exigerAdmin } from "@/lib/acces";
import { listerJournal } from "@/lib/admin";
import { formaterDateHeure } from "@/lib/format";

export default async function JournalPage({ searchParams }: PageProps<"/admin/journal">) {
  await exigerAdmin();
  const page = lirePage((await searchParams).page);
  const { total, lignes } = await listerJournal(page);

  return (
    <PageAdmin titre="Journal" aide="Tout ce que les admins ont changé, du plus récent au plus ancien.">
      {total === 0 ? (
        <p className="text-[17px] text-muted-foreground">Rien pour l&apos;instant.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow><TableHead>Date</TableHead><TableHead>Action</TableHead><TableHead>Détail</TableHead><TableHead>Par</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {lignes.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="whitespace-nowrap text-muted-foreground">{formaterDateHeure(l.createdAt)}</TableCell>
                <TableCell className="whitespace-nowrap">{l.action}</TableCell>
                <TableCell className="min-w-64 whitespace-normal">{l.detail}</TableCell>
                <TableCell className="text-muted-foreground">{l.adminEmail}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination page={page} total={total} adresse={(p) => `/admin/journal?page=${p}`} />
    </PageAdmin>
  );
}
