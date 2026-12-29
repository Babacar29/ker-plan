"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { put } from "@vercel/blob";
import { exigerAdmin } from "@/lib/acces";
import { journaliser } from "@/lib/admin";
import { creerPlanReference, ErreurPlan, nomPlanReference, renommerPlanReference, supprimerPlanReference, validerPlanReference } from "@/lib/banque-plans";
import { importerOpenPlan3D } from "@/lib/plan-vectoriel/import-openplan3d";
import { extraireImagesFond, remplacerImagesFond } from "@/lib/plan-vectoriel/image-fond";
import type { PlanReference } from "@/db/schema";
import { NOM_PLAN_MAX, type ResultatImport } from "@/lib/plan-vectoriel/types";

export async function importerPlanAction(
  _precedent: { erreur?: string } | undefined,
  formData: FormData
): Promise<{ erreur?: string }> {
  const admin = await exigerAdmin();

  const fichier = formData.get("fichier");
  const source = formData.get("source");
  if (!(fichier instanceof File) || fichier.size === 0) return { erreur: "Choisis un fichier .openplan.json." };

  const champNom = formData.get("nom");
  const nomChoisi = typeof champNom === "string" ? champNom.trim() : "";
  if (nomChoisi.length > NOM_PLAN_MAX) return { erreur: `Nom trop long : ${NOM_PLAN_MAX} caractères au maximum.` };
  const varianteDeId = formData.has("varianteDe") ? Number(formData.get("varianteDe")) : undefined;
  if (varianteDeId !== undefined) {
    if (!Number.isInteger(varianteDeId)) return { erreur: "Le plan d'origine est inconnu." };
    if (!nomChoisi) return { erreur: "Donne un nom à la variante." };
  }

  const texte = await fichier.text();
  let importe: ResultatImport;
  try {
    importe = importerOpenPlan3D(JSON.parse(texte));
  } catch (e) {
    return { erreur: e instanceof SyntaxError || !(e instanceof Error) ? "Ce fichier n'est pas un JSON lisible." : e.message };
  }
  if (!importe.plan.niveaux.some((n) => n.pieces.length > 0)) {
    return { erreur: "Aucune pièce fermée dans ce plan : vérifie que les murs se rejoignent." };
  }

  if (nomChoisi) importe.plan.nom = nomChoisi;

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

  let ligne: PlanReference;
  try {
    ligne = await creerPlanReference({
      plan: remplacerImagesFond(importe.plan, adresses),
      avertissements,
      imageUrl: [...adresses.values()][0],
      source: typeof source === "string" && source.trim() ? source.trim() : undefined,
      fichier: texte,
      varianteDeId,
    });
  } catch (e) {
    if (e instanceof ErreurPlan) return { erreur: e.message };
    throw e;
  }

  const nom = ligne.nom ?? `Plan ${ligne.id}`;
  if (ligne.varianteDeId === null) await journaliser(admin, "Plan importé", nom);
  else await journaliser(admin, "Variante importée", `${nom}, variante de ${(await nomPlanReference(ligne.varianteDeId)) ?? `Plan ${ligne.varianteDeId}`}`);
  revalidatePath("/banque-plans", "layout");
  redirect(`/banque-plans/${ligne.id}`);
}

export async function validerPlanReferenceAction(id: number): Promise<void> {
  const admin = await exigerAdmin();
  await validerPlanReference(id);
  await journaliser(admin, "Plan validé", (await nomPlanReference(id)) ?? `Plan ${id}`);
  // Le nom et l'état d'un plan se lisent aussi sur les pages de ses variantes.
  revalidatePath("/banque-plans", "layout");
}

export async function renommerPlanReferenceAction(id: number, nom: string): Promise<{ erreur: string } | undefined> {
  const admin = await exigerAdmin();
  const propre = typeof nom === "string" ? nom.trim() : "";
  if (!Number.isInteger(id) || !propre) return { erreur: "Donne un nom au plan." };
  if (propre.length > NOM_PLAN_MAX) return { erreur: `Nom trop long : ${NOM_PLAN_MAX} caractères au maximum.` };
  const ancien = await nomPlanReference(id);
  await renommerPlanReference(id, propre);
  await journaliser(admin, "Plan renommé", `${ancien ?? `Plan ${id}`} devient ${propre}`);
  // Le nom et l'état d'un plan se lisent aussi sur les pages de ses variantes.
  revalidatePath("/banque-plans", "layout");
  revalidatePath("/projets", "layout");
}

export async function supprimerPlanReferenceAction(id: number): Promise<void> {
  const admin = await exigerAdmin();
  const nom = await nomPlanReference(id);
  await supprimerPlanReference(id);
  await journaliser(admin, "Plan supprimé", nom ?? `Plan ${id}`);
  revalidatePath("/banque-plans", "layout");
  redirect("/banque-plans");
}
