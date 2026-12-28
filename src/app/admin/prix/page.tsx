import { PageAdmin } from "@/components/admin/elements";
import { ParametresEditor } from "@/components/parametres-editor";
import { exigerAdmin } from "@/lib/acces";
import { chargerCatalogues } from "@/lib/params";

export default async function PrixPage() {
  await exigerAdmin();
  const catalogues = await chargerCatalogues();

  return (
    <PageAdmin titre="Prix du devis" aide="Ces prix servent à tous les clients. Chaque changement recalcule aussitôt tous les devis.">
      <div className="max-w-3xl">
        <ParametresEditor {...catalogues} />
      </div>
    </PageAdmin>
  );
}
