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

/**
 * Applique les prix courants des catalogues aux quantités du projet. Les
 * surfaces sont mesurées sur le plan vectoriel (`metre`) ; seuls les ratios de
 * matériaux par m² ou m³ restent des réglages. Ne lit jamais un coût stocké : toujours recalculé
 * pour qu'un changement de prix se répercute instantanément sur tous les projets.
 */
export function calculerCout(projet: Pick<Projet, "typeToiture" | "modeBriques">, catalogues: Catalogues, metre: Metre): EstimationCout {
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
  const volumeBetonM3 = betonDallageM3 + betonDallesM3 + betonSemellesM3 + betonOssatureM3;

  // Le dallage coulé sur le sol n'est pas porteur : pas de fer compté.
  const ferKg =
    betonDallesM3 * (ratio("fer_dalle_kg_par_m3") ?? 80) +
    betonSemellesM3 * (ratio("fer_semelle_kg_par_m3") ?? 45) +
    betonOssatureM3 * (ratio("fer_ossature_kg_par_m3") ?? 120);

  const surfaceSoubassementM2 = metre.longueurFondationsM * (ratio("hauteur_soubassement_m") ?? 0.6);
  const briquesParM2Mur = ratio("briques_par_m2_mur") ?? 12.5;
  const surfaceMaconnerieM2 = surfaceMursM2 + surfaceSoubassementM2;
  const nbBriques = surfaceMaconnerieM2 * briquesParM2Mur;

  const sacsCimentBase = volumeBetonM3 * (ratio("sacs_ciment_par_m3_beton") ?? 7);
  const majorationJoints = ratio("majoration_sacs_ciment_joints_murs") ?? 0.2;
  const sacsCiment = sacsCimentBase * (1 + majorationJoints);

  const litresPeinture = surfaceMursM2 * (ratio("litres_peinture_par_m2_mur") ?? 0.3);

  const postesMateriaux: LigneCout[] = [];

  postesMateriaux.push(
    ligne("ciment_sac_50kg", libelleMateriau, uniteMateriau, prix, sacsCiment)
  );

  postesMateriaux.push(ligne("fer_a_beton_kg", libelleMateriau, uniteMateriau, prix, ferKg));

  if (projet.modeBriques === "usine") {
    postesMateriaux.push(ligne("brique_parpaing_usine", libelleMateriau, uniteMateriau, prix, nbBriques));
  } else {
    postesMateriaux.push(ligne("brique_fabriquee_sur_site", libelleMateriau, uniteMateriau, prix, nbBriques));
  }

  postesMateriaux.push(ligne("sable_m3", libelleMateriau, uniteMateriau, prix, volumeBetonM3 * 0.5));
  postesMateriaux.push(ligne("gravier_m3", libelleMateriau, uniteMateriau, prix, volumeBetonM3 * 0.8));
  postesMateriaux.push(ligne("carrelage_m2_moyen", libelleMateriau, uniteMateriau, prix, surfaceSolsM2));
  postesMateriaux.push(ligne("peinture_litre", libelleMateriau, uniteMateriau, prix, litresPeinture));

  postesMateriaux.push(ligne("porte_interieure", libelleMateriau, uniteMateriau, prix, metre.portesInterieures));
  postesMateriaux.push(ligne("porte_exterieure", libelleMateriau, uniteMateriau, prix, metre.portesExterieures));
  postesMateriaux.push(ligne("fenetre_alu_m2", libelleMateriau, uniteMateriau, prix, metre.surfaceVitreeM2));

  if (projet.typeToiture === "tole_bac_alu") {
    const surfaceParFeuille = ratio("surface_par_feuille_tole_m2") ?? 3;
    postesMateriaux.push(ligne("tole_bac_alu_feuille", libelleMateriau, uniteMateriau, prix, surfaceToitureM2 / surfaceParFeuille));
  }

  const postesMainOeuvre: LigneCout[] = catalogues.mainOeuvre
    .filter((m) => m.corpsMetier !== "fabrication_briques" || projet.modeBriques === "fabrique")
    .map((m) => {
      const surfaceApplicable = m.corpsMetier === "fabrication_briques" ? surfaceMaconnerieM2 : surfaceConstruiteM2;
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
