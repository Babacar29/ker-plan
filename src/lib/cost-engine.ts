import type { Materiau, MainOeuvre, RatioConstruction, Projet } from "@/db/schema";
import type { Metre } from "@/lib/plan-vectoriel/metre";

export type LigneCout = {
  cle: string;
  libelle: string;
  quantite: number;
  unite: string;
  prixUnitaireFcfa: number;
  totalFcfa: number;
};

export type EstimationCout = {
  postesMateriaux: LigneCout[];
  postesMainOeuvre: LigneCout[];
  totalMateriauxFcfa: number;
  totalMainOeuvreFcfa: number;
  totalFcfa: number;
};

export type Catalogues = {
  materiaux: Materiau[];
  mainOeuvre: MainOeuvre[];
  ratios: RatioConstruction[];
};

/** Les choix du projet qui changent le devis : tous ceux du formulaire, sauf la surface du terrain. */
export type ChoixConstruction = Pick<Projet, "typeStructure" | "typeToiture" | "standing" | "modeBriques">;

/**
 * Applique les prix courants des catalogues aux quantités du projet. Les
 * surfaces sont mesurées sur le plan vectoriel (`metre`) ; seuls les ratios de
 * matériaux par m² ou m³ restent des réglages. Ne lit jamais un coût stocké : toujours recalculé
 * pour qu'un changement de prix se répercute instantanément sur tous les projets.
 */
export function calculerCout(projet: ChoixConstruction, catalogues: Catalogues, metre: Metre): EstimationCout {
  const prix = indexer(catalogues.materiaux, (m) => m.cle, (m) => Number(m.prixUnitaireFcfa));
  const ratio = indexer(catalogues.ratios, (r) => r.cle, (r) => Number(r.valeur));
  const libelleMateriau = indexer(catalogues.materiaux, (m) => m.cle, (m) => m.libelle);
  const uniteMateriau = indexer(catalogues.materiaux, (m) => m.cle, (m) => m.unite);

  const { surfaceConstruiteM2, surfaceToitureM2, surfaceMursM2, surfaceSolsM2 } = metre;

  // Béton, par ouvrage : chacun a son propre ferraillage.
  const epaisseurDalleM = ratio("epaisseur_dalle_m") ?? 0.12;
  const dallesHautesM2 =
    surfaceConstruiteM2 - metre.surfaceDallageM2 + (projet.typeToiture === "dalle_beton" ? surfaceToitureM2 : 0);
  const betonDallageM3 = metre.surfaceDallageM2 * epaisseurDalleM;
  const betonDallesM3 = dallesHautesM2 * epaisseurDalleM;
  const betonSemellesM3 = metre.longueurFondationsM * (ratio("beton_semelle_m3_par_ml") ?? 0.1);
  const betonOssatureM3 = surfaceConstruiteM2 * (ratio("beton_ossature_m3_par_m2") ?? 0.05);
  // Murs coulés dans un coffrage : ni briques ni joints, mais du béton et du fer.
  const mursBanches = projet.typeStructure === "beton_banche";
  const betonMursM3 = mursBanches ? surfaceMursM2 * (ratio("epaisseur_mur_banche_m") ?? 0.15) : 0;
  const volumeBetonM3 = betonDallageM3 + betonDallesM3 + betonSemellesM3 + betonOssatureM3 + betonMursM3;

  // Le dallage coulé sur le sol n'est pas porteur : pas de fer compté.
  const ferKg =
    betonDallesM3 * (ratio("fer_dalle_kg_par_m3") ?? 80) +
    betonSemellesM3 * (ratio("fer_semelle_kg_par_m3") ?? 45) +
    betonOssatureM3 * (ratio("fer_ossature_kg_par_m3") ?? 120) +
    betonMursM3 * (ratio("fer_mur_banche_kg_par_m3") ?? 50);

  const surfaceSoubassementM2 = metre.longueurFondationsM * (ratio("hauteur_soubassement_m") ?? 0.6);
  // Au contact du sol, le soubassement reste en parpaing quelle que soit la structure.
  const surfaceParpaingM2 = surfaceSoubassementM2 + (projet.typeStructure === "parpaing" ? surfaceMursM2 : 0);
  const nbParpaings = surfaceParpaingM2 * (ratio("briques_par_m2_mur") ?? 12.5);

  const sacsCimentParM3 = ratio("sacs_ciment_par_m3_beton") ?? 7;
  const sacsCimentBase = (volumeBetonM3 - betonMursM3) * sacsCimentParM3;
  const majorationJoints = ratio("majoration_sacs_ciment_joints_murs") ?? 0.2;
  const partMaconnee = mursBanches ? surfaceSoubassementM2 / (surfaceSoubassementM2 + surfaceMursM2) : 1;
  const sacsCiment = sacsCimentBase * (1 + majorationJoints * partMaconnee) + betonMursM3 * sacsCimentParM3;

  const litresPeinture = surfaceMursM2 * (ratio("litres_peinture_par_m2_mur") ?? 0.3);

  // La finition moyenne garde la clé d'origine ; les autres la prolongent.
  const finition = (cle: string) => (projet.standing === "moyen" ? cle : `${cle}_${projet.standing}`);
  const postesMateriaux: LigneCout[] = [];

  postesMateriaux.push(
    ligne("ciment_sac_50kg", libelleMateriau, uniteMateriau, prix, sacsCiment)
  );

  postesMateriaux.push(ligne("fer_a_beton_kg", libelleMateriau, uniteMateriau, prix, ferKg));

  if (projet.modeBriques === "usine") {
    postesMateriaux.push(ligne("brique_parpaing_usine", libelleMateriau, uniteMateriau, prix, nbParpaings));
  } else {
    postesMateriaux.push(ligne("brique_fabriquee_sur_site", libelleMateriau, uniteMateriau, prix, nbParpaings));
  }
  if (projet.typeStructure === "brique_terre_stabilisee") {
    postesMateriaux.push(ligne("brique_terre_stabilisee", libelleMateriau, uniteMateriau, prix, surfaceMursM2 * (ratio("briques_terre_par_m2_mur") ?? 31)));
  } else if (projet.typeStructure === "brique_cuite") {
    postesMateriaux.push(ligne("brique_cuite", libelleMateriau, uniteMateriau, prix, surfaceMursM2 * (ratio("briques_cuites_par_m2_mur") ?? 22)));
  } else if (mursBanches) {
    postesMateriaux.push(ligne("coffrage_mur_m2", libelleMateriau, uniteMateriau, prix, surfaceMursM2));
  }

  postesMateriaux.push(ligne("sable_m3", libelleMateriau, uniteMateriau, prix, volumeBetonM3 * 0.5));
  postesMateriaux.push(ligne("gravier_m3", libelleMateriau, uniteMateriau, prix, volumeBetonM3 * 0.8));
  postesMateriaux.push(ligne(`carrelage_m2_${projet.standing}`, libelleMateriau, uniteMateriau, prix, surfaceSolsM2));
  postesMateriaux.push(ligne(finition("peinture_litre"), libelleMateriau, uniteMateriau, prix, litresPeinture));

  postesMateriaux.push(ligne(finition("porte_interieure"), libelleMateriau, uniteMateriau, prix, metre.portesInterieures));
  postesMateriaux.push(ligne(finition("porte_exterieure"), libelleMateriau, uniteMateriau, prix, metre.portesExterieures));
  postesMateriaux.push(ligne(finition("fenetre_alu_m2"), libelleMateriau, uniteMateriau, prix, metre.surfaceVitreeM2));

  if (projet.typeToiture === "tole_bac_alu") {
    const surfaceParFeuille = ratio("surface_par_feuille_tole_m2") ?? 3;
    postesMateriaux.push(ligne("tole_bac_alu_feuille", libelleMateriau, uniteMateriau, prix, surfaceToitureM2 / surfaceParFeuille));
  }

  if (projet.typeToiture === "tuile") {
    const surfaceEnPenteM2 = surfaceToitureM2 * (1 + (ratio("majoration_pente_tuile") ?? 0.15));
    postesMateriaux.push(ligne("tuile_m2", libelleMateriau, uniteMateriau, prix, surfaceEnPenteM2));
    postesMateriaux.push(ligne("charpente_bois_m2", libelleMateriau, uniteMateriau, prix, surfaceEnPenteM2));
  }

  const postesMainOeuvre: LigneCout[] = catalogues.mainOeuvre
    .filter((m) => m.corpsMetier !== "fabrication_briques" || projet.modeBriques === "fabrique")
    .map((m) => {
      const surfaceApplicable = m.corpsMetier === "fabrication_briques" ? surfaceParpaingM2 : surfaceConstruiteM2;
      const total = Number(m.forfaitFcfaM2) * surfaceApplicable;
      return {
        cle: m.corpsMetier,
        libelle: libelleCorpsMetier(m.corpsMetier),
        quantite: surfaceApplicable,
        unite: "m²",
        prixUnitaireFcfa: Number(m.forfaitFcfaM2),
        totalFcfa: total,
      };
    });

  const totalMateriauxFcfa = postesMateriaux.reduce((s, l) => s + l.totalFcfa, 0);
  const totalMainOeuvreFcfa = postesMainOeuvre.reduce((s, l) => s + l.totalFcfa, 0);

  return {
    postesMateriaux,
    postesMainOeuvre,
    totalMateriauxFcfa,
    totalMainOeuvreFcfa,
    totalFcfa: totalMateriauxFcfa + totalMainOeuvreFcfa,
  };
}

function indexer<T, V>(items: T[], key: (t: T) => string, value: (t: T) => V): (cle: string) => V | undefined {
  const map = new Map(items.map((i) => [key(i), value(i)]));
  return (cle: string) => map.get(cle);
}

function ligne(
  cle: string,
  libelleMateriau: (cle: string) => string | undefined,
  uniteMateriau: (cle: string) => string | undefined,
  prix: (cle: string) => number | undefined,
  quantite: number
): LigneCout {
  const prixUnitaire = prix(cle) ?? 0;
  return {
    cle,
    libelle: libelleMateriau(cle) ?? cle,
    quantite,
    unite: uniteMateriau(cle) ?? "",
    prixUnitaireFcfa: prixUnitaire,
    totalFcfa: prixUnitaire * quantite,
  };
}

export function libelleCorpsMetier(corpsMetier: string): string {
  const noms: Record<string, string> = {
    gros_oeuvre_macon: "Gros œuvre (maçon)",
    electricite: "Électricité",
    plomberie: "Plomberie",
    peinture_finitions: "Peinture & finitions",
    menuiserie: "Menuiserie",
    fabrication_briques: "Fabrication des briques",
  };
  return noms[corpsMetier] ?? corpsMetier;
}
