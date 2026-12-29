import { db } from "./index";
import { materiaux, mainOeuvre, ratiosConstruction, users } from "./schema";
import { hashMotDePasse } from "../lib/auth";

/**
 * Valeurs de départ approximatives (marché Dakar, 2026). Toutes ajustables
 * ensuite depuis la page Paramètres — le seed ne sert qu'à démarrer avec
 * des ordres de grandeur crédibles plutôt que des champs vides.
 */
async function seed() {
  if (process.env.NODE_ENV === "production") {
    console.error("Refus d'exécuter le seed contre une base de production (NODE_ENV=production).");
    process.exit(1);
  }

  const passwordHash = await hashMotDePasse("motdepasse123");
  const [user] = await db
    .insert(users)
    .values({ email: "test@kerplan.sn", passwordHash })
    .onConflictDoNothing()
    .returning();

  console.log(`Utilisateur de test : test@kerplan.sn / motdepasse123 (id=${user?.id ?? "existant"})`);

  await db.insert(materiaux).values([
    { cle: "ciment_sac_50kg", libelle: "Ciment (sac 50kg)", prixUnitaireFcfa: "3500", unite: "sac" },
    { cle: "fer_a_beton_kg", libelle: "Fer à béton (au poids, tous diamètres)", prixUnitaireFcfa: "400", unite: "kg" },
    { cle: "brique_parpaing_usine", libelle: "Parpaing 15x20x40 (usine)", prixUnitaireFcfa: "300", unite: "unité" },
    { cle: "sable_m3", libelle: "Sable construction (extérieur)", prixUnitaireFcfa: "4500", unite: "m³" },
    { cle: "sable_interieur_m3", libelle: "Sable intérieur (fin)", prixUnitaireFcfa: "6000", unite: "m³" },
    { cle: "gravier_m3", libelle: "Gravier / béton concassé", prixUnitaireFcfa: "9000", unite: "m³" },
    { cle: "tole_bac_alu_feuille", libelle: "Tôle bac alu", prixUnitaireFcfa: "8500", unite: "feuille" },
    { cle: "carrelage_m2_moyen", libelle: "Carrelage (standing moyen)", prixUnitaireFcfa: "6000", unite: "m²", aDemanderA: "Magasin de matériaux" },
    { cle: "peinture_litre", libelle: "Peinture (moyen)", prixUnitaireFcfa: "3500", unite: "litre", aDemanderA: "Magasin de matériaux" },
    { cle: "brique_fabriquee_sur_site", libelle: "Brique fabriquée sur site (matériaux seuls)", prixUnitaireFcfa: "150", unite: "unité" },
    { cle: "porte_interieure", libelle: "Porte intérieure (moyen, bois avec cadre)", prixUnitaireFcfa: "75000", unite: "unité", aDemanderA: "Menuisier" },
    { cle: "porte_exterieure", libelle: "Porte extérieure (moyen, bois rouge)", prixUnitaireFcfa: "143000", unite: "unité", aDemanderA: "Menuisier" },
    { cle: "fenetre_alu_m2", libelle: "Fenêtre et baie aluminium (moyen)", prixUnitaireFcfa: "70000", unite: "m²", aDemanderA: "Menuisier" },
    { cle: "brique_terre_stabilisee", libelle: "Brique de terre stabilisée (29,5 × 14 × 9,5 cm)", prixUnitaireFcfa: "200", unite: "unité", aDemanderA: "Briquetier" },
    { cle: "brique_cuite", libelle: "Brique cuite creuse (24 × 19 × 14 cm)", prixUnitaireFcfa: "295", unite: "unité" },
    { cle: "coffrage_mur_m2", libelle: "Coffrage des murs en béton", prixUnitaireFcfa: "3800", unite: "m²" },
    { cle: "tuile_m2", libelle: "Tuiles", prixUnitaireFcfa: "10000", unite: "m²", aDemanderA: "Couvreur" },
    { cle: "charpente_bois_m2", libelle: "Charpente en bois pour tuiles", prixUnitaireFcfa: "15000", unite: "m²", aDemanderA: "Couvreur" },
    { cle: "carrelage_m2_economique", libelle: "Carrelage (économique)", prixUnitaireFcfa: "5000", unite: "m²", aDemanderA: "Magasin de matériaux" },
    { cle: "carrelage_m2_haut", libelle: "Carrelage (haut standing)", prixUnitaireFcfa: "15000", unite: "m²", aDemanderA: "Magasin de matériaux" },
    { cle: "peinture_litre_economique", libelle: "Peinture (économique)", prixUnitaireFcfa: "1500", unite: "litre", aDemanderA: "Magasin de matériaux" },
    { cle: "peinture_litre_haut", libelle: "Peinture (haut standing)", prixUnitaireFcfa: "5000", unite: "litre", aDemanderA: "Magasin de matériaux" },
    { cle: "porte_interieure_economique", libelle: "Porte intérieure (économique)", prixUnitaireFcfa: "50000", unite: "unité", aDemanderA: "Menuisier" },
    { cle: "porte_interieure_haut", libelle: "Porte intérieure (haut standing)", prixUnitaireFcfa: "130000", unite: "unité", aDemanderA: "Menuisier" },
    { cle: "porte_exterieure_economique", libelle: "Porte extérieure (économique)", prixUnitaireFcfa: "100000", unite: "unité", aDemanderA: "Menuisier" },
    { cle: "porte_exterieure_haut", libelle: "Porte extérieure (haut standing)", prixUnitaireFcfa: "220000", unite: "unité", aDemanderA: "Menuisier" },
    { cle: "fenetre_alu_m2_economique", libelle: "Fenêtre et baie aluminium (économique)", prixUnitaireFcfa: "50000", unite: "m²", aDemanderA: "Menuisier" },
    { cle: "fenetre_alu_m2_haut", libelle: "Fenêtre et baie aluminium (haut standing)", prixUnitaireFcfa: "100000", unite: "m²", aDemanderA: "Menuisier" },
    { cle: "sanitaire_wc", libelle: "WC posé", prixUnitaireFcfa: "0", unite: "unité", aDemanderA: "Plombier" },
    { cle: "sanitaire_lavabo", libelle: "Lavabo posé", prixUnitaireFcfa: "0", unite: "unité", aDemanderA: "Plombier" },
    { cle: "sanitaire_douche", libelle: "Douche posée", prixUnitaireFcfa: "0", unite: "unité", aDemanderA: "Plombier" },
    { cle: "sanitaire_evier", libelle: "Évier posé", prixUnitaireFcfa: "0", unite: "unité", aDemanderA: "Plombier" },
  ]).onConflictDoNothing();

  await db.insert(mainOeuvre).values([
    { corpsMetier: "gros_oeuvre_macon", forfaitFcfaM2: "35000" },
    { corpsMetier: "electricite", forfaitFcfaM2: "8000" },
    { corpsMetier: "plomberie", forfaitFcfaM2: "9000" },
    { corpsMetier: "peinture_finitions", forfaitFcfaM2: "6000" },
    { corpsMetier: "menuiserie", forfaitFcfaM2: "10000" },
    { corpsMetier: "fabrication_briques", forfaitFcfaM2: "4000" },
  ]).onConflictDoNothing();

  await db.insert(ratiosConstruction).values([
    { cle: "briques_par_m2_mur", libelle: "Parpaings par m² de mur", valeur: "12.5", unite: "unité/m²" },
    { cle: "sacs_ciment_par_m3_beton", libelle: "Sacs ciment par m³ béton", valeur: "7", unite: "sac/m³" },
    { cle: "epaisseur_dalle_m", libelle: "Épaisseur dalle béton", valeur: "0.12", unite: "m" },
    { cle: "litres_peinture_par_m2_mur", libelle: "Litres de peinture par m² de mur", valeur: "0.3", unite: "litre/m²" },
    { cle: "surface_par_feuille_tole_m2", libelle: "Surface couverte par feuille de tôle", valeur: "3", unite: "m²/feuille" },
    { cle: "majoration_sacs_ciment_joints_murs", libelle: "Majoration sacs ciment pour joints de murs", valeur: "0.2", unite: "ratio" },
    { cle: "beton_semelle_m3_par_ml", libelle: "Béton de semelle par mètre de mur", valeur: "0.1", unite: "m³/ml" },
    { cle: "hauteur_soubassement_m", libelle: "Hauteur du soubassement", valeur: "0.6", unite: "m" },
    { cle: "beton_ossature_m3_par_m2", libelle: "Béton de poteaux, poutres et chaînages par m² bâti", valeur: "0.05", unite: "m³/m²" },
    { cle: "fer_dalle_kg_par_m3", libelle: "Fer par m³ de dalle", valeur: "80", unite: "kg/m³" },
    { cle: "fer_semelle_kg_par_m3", libelle: "Fer par m³ de semelle", valeur: "45", unite: "kg/m³" },
    { cle: "fer_ossature_kg_par_m3", libelle: "Fer par m³ de poteaux et poutres", valeur: "120", unite: "kg/m³" },
    { cle: "briques_terre_par_m2_mur", libelle: "Briques de terre stabilisée par m² de mur", valeur: "31", unite: "unité/m²" },
    { cle: "briques_cuites_par_m2_mur", libelle: "Briques cuites par m² de mur", valeur: "22", unite: "unité/m²" },
    { cle: "epaisseur_mur_banche_m", libelle: "Épaisseur des murs en béton banché", valeur: "0.15", unite: "m" },
    { cle: "fer_mur_banche_kg_par_m3", libelle: "Fer par m³ de mur en béton banché", valeur: "50", unite: "kg/m³" },
    { cle: "majoration_pente_tuile", libelle: "Surface de toit en plus à cause de la pente (tuiles)", valeur: "0.15", unite: "ratio" },
  ]).onConflictDoNothing();

  console.log("Seed terminé.");
}

seed().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
