import Form from "next/form";
import Link from "next/link";
import { dateOuTiret, EtiquettesCompte, lirePage, PageAdmin, Pagination } from "@/components/admin/elements";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exigerAdmin } from "@/lib/acces";
import { listerComptes, listerFormules } from "@/lib/admin";
import { formaterDate, nombre } from "@/lib/format";
import { formuleEffective } from "@/lib/formules";

export default async function ClientsPage({ searchParams }: PageProps<"/admin/clients">) {
  await exigerAdmin();
  const parametres = await searchParams;
  const recherche = typeof parametres.q === "string" ? parametres.q.slice(0, 200) : "";
  const page = lirePage(parametres.page);
  const [{ total, lignes }, formules] = await Promise.all([listerComptes({ recherche, page }), listerFormules()]);

  return (
    <PageAdmin titre="Clients">
      <Form action="/admin/clients" className="mb-6 flex max-w-md gap-2">
        <Input key={recherche} name="q" type="search" defaultValue={recherche} placeholder="Chercher un email" aria-label="Chercher un email" />
        <Button type="submit" variant="outline" className="h-11">Chercher</Button>
      </Form>
      <p className="mb-2 text-sm text-muted-foreground">{nombre(total)} compte{total > 1 ? "s" : ""}{recherche && ` pour « ${recherche} »`}</p>
      {lignes.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Formule</TableHead>
              <TableHead className="text-right">Projets</TableHead>
              <TableHead>Inscrit le</TableHead>
              <TableHead>Dernière connexion</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lignes.map((c) => {
              const formule = formuleEffective(c, formules);
              return (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={`/admin/clients/${c.id}`} className="mr-2 text-primary hover:underline">{c.email}</Link>
                    <EtiquettesCompte role={c.role} suspenduLe={c.suspenduLe} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formule?.nom}
                    {formule?.id === c.formuleId && c.formuleFinLe && <span className="text-muted-foreground"> jusqu&apos;au {formaterDate(c.formuleFinLe)}</span>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{c.nbProjets}</TableCell>
                  <TableCell className="whitespace-nowrap">{formaterDate(c.createdAt)}</TableCell>
                  <TableCell className="whitespace-nowrap">{dateOuTiret(c.derniereConnexionLe)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      <Pagination page={page} total={total} adresse={(p) => `/admin/clients?${new URLSearchParams({ ...(recherche && { q: recherche }), page: String(p) })}`} />
    </PageAdmin>
  );
}
