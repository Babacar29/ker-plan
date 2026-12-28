"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { put } from "@vercel/blob";
import { exigerAdmin } from "@/lib/acces";
import { journaliser } from "@/lib/admin";
import { creerPlanReference, nomPlanReference, renommerPlanReference, supprimerPlanReference, validerPlanReference } from "@/lib/banque-plans";
import { importerOpenPlan3D } from "@/lib/plan-vectoriel/import-openplan3d";
import { extraireImagesFond, remplacerImagesFond } from "@/lib/plan-vectoriel/image-fond";
import { NOM_PLAN_MAX, type ResultatImport } from "@/lib/plan-vectoriel/types";

export async function importerPlanAction(
  _precedent: { erreur?: string } | undefined,
  formData: FormData
): Promise<{ erreur?: string }> {
  const admin = await exigerAdmin();

  const fichier = formData.get("fichier");
  const source = formData.get("source");
  if (!(fichier instanceof File) || fichier.size === 0) return { erreur: "Choisis un fichier .openplan.json." };

  let importe: ResultatImport;
  try {
    importe = importerOpenPlan3D(JSON.parse(await fichier.text()));
  } catch (e) {
    return { erreur: e instanceof SyntaxError || !(e instanceof Error) ? "Ce fichier n'est pas un JSON lisible." : e.message };
  }
  if (!importe.plan.niveaux.some((n) => n.pieces.length > 0)) {
    return { erreur: "Aucune pièce fermée dans ce plan : vérifie que les murs se rejoignent." };
  }

  const avertissements = [...importe.avertissements];
  const extraction = extraireImagesFond(importe.plan);
  avertissements.push(...extraction.avertissements);
  const adresses = new Map<number, string>();
  try {
    for (const image of extraction.images) {
      const blob = await put(`plans-reference/niveau-${image.indexNiveau}.${image.extension}`, image.contenu, {
        access: "public",
        contentType: image.typeMime,
        addRandomSuffix: true,
      });
      adresses.set(image.indexNiveau, blob.url);
    }
  } catch (e) {
    // Le tracé suffit pour travailler : l'import continue, et l'écran de relecture le signale.
    console.error("Envoi de l'image de fond échoué", e);
    avertissements.push("L'image de fond n'a pas pu être enregistrée : le plan est importé sans elle.");
  }

  const ligne = await creerPlanReference({
    plan: remplacerImagesFond(importe.plan, adresses),
    avertissements,
    imageUrl: [...adresses.values()][0],
    source: typeof source === "string" && source.trim() ? source.trim() : undefined,
  });

  await journaliser(admin, "Plan importé", ligne.nom ?? `Plan ${ligne.id}`);
  revalidatePath("/banque-plans");
  redirect(`/banque-plans/${ligne.id}`);
}

export async function validerPlanReferenceAction(id: number): Promise<void> {
  const admin = await exigerAdmin();
  await validerPlanReference(id);
  await journaliser(admin, "Plan validé", (await nomPlanReference(id)) ?? `Plan ${id}`);
  revalidatePath("/banque-plans");
  revalidatePath(`/banque-plans/${id}`);
}

export async function renommerPlanReferenceAction(id: number, nom: string): Promise<{ erreur: string } | undefined> {
  const admin = await exigerAdmin();
  const propre = typeof nom === "string" ? nom.trim() : "";
  if (!Number.isInteger(id) || !propre) return { erreur: "Donne un nom au plan." };
  if (propre.length > NOM_PLAN_MAX) return { erreur: `Nom trop long : ${NOM_PLAN_MAX} caractères au maximum.` };
  const ancien = await nomPlanReference(id);
  await renommerPlanReference(id, propre);
  await journaliser(admin, "Plan renommé", `${ancien ?? `Plan ${id}`} devient ${propre}`);
  revalidatePath("/banque-plans");
  revalidatePath(`/banque-plans/${id}`);
  revalidatePath("/projets", "layout");
}

export async function supprimerPlanReferenceAction(id: number): Promise<void> {
  const admin = await exigerAdmin();
  const nom = await nomPlanReference(id);
  await supprimerPlanReference(id);
  await journaliser(admin, "Plan supprimé", nom ?? `Plan ${id}`);
  revalidatePath("/banque-plans");
  redirect("/banque-plans");
}
