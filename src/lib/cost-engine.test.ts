import { describe, expect, it } from "vitest";
import { calculerCout } from "./cost-engine";
import type { Metre } from "./plan-vectoriel/metre";

const metre: Metre = {
  surfaceMursM2: 100, surfaceSolsM2: 80, surfaceConstruiteM2: 90, surfaceToitureM2: 50, surfaceDallageM2: 60,
  longueurFondationsM: 40, portesInterieures: 6, portesExterieures: 2, surfaceVitreeM2: 9,
};
const materiau = (cle: string, prix: string) => ({ id: 1, cle, libelle: cle, prixUnitaireFcfa: prix, unite: "u" });
const ratio = (cle: string, valeur: string) => ({ id: 1, cle, libelle: cle, valeur, unite: "u" });
const catalogues = {
  materiaux: [materiau("brique_parpaing_usine", "300"), materiau("carrelage_m2_moyen", "6000"), materiau("tole_bac_alu_feuille", "8500"), materiau("porte_interieure", "1000"), materiau("fer_a_beton_kg", "500")],
  mainOeuvre: [{ id: 1, corpsMetier: "plomberie", forfaitFcfaM2: "1000" }],
  ratios: [ratio("briques_par_m2_mur", "12.5"), ratio("epaisseur_dalle_m", "0.1"), ratio("surface_par_feuille_tole_m2", "2"),
    ratio("beton_semelle_m3_par_ml", "0.1"), ratio("beton_ossature_m3_par_m2", "0.05"), ratio("hauteur_soubassement_m", "0.5"),
    ratio("fer_dalle_kg_par_m3", "80"), ratio("fer_semelle_kg_par_m3", "50"), ratio("fer_ossature_kg_par_m3", "100")],
};
const quantite = (e: ReturnType<typeof calculerCout>, cle: string) =>
  [...e.postesMateriaux, ...e.postesMainOeuvre].find((l) => l.cle === cle)?.quantite;

describe("calculerCout", () => {
  // Béton : dallage 6 + dalles hautes (30 d'étage + 50 de toit) 8 + semelles 4 + ossature 4,5 = 22,5 m³.
  const dalle = calculerCout({ typeToiture: "dalle_beton", modeBriques: "usine" }, catalogues, metre);

  it("applique les prix aux surfaces mesurées sur le plan", () => {
    expect(quantite(dalle, "carrelage_m2_moyen")).toBe(80);
    expect(quantite(dalle, "plomberie")).toBe(90);
    expect(quantite(dalle, "gravier_m3")).toBeCloseTo(22.5 * 0.8, 6);
    expect(dalle.totalFcfa).toBe(dalle.totalMateriauxFcfa + dalle.totalMainOeuvreFcfa);
  });

  it("compte le soubassement avec les murs", () => {
    expect(quantite(dalle, "brique_parpaing_usine")).toBeCloseTo((100 + 40 * 0.5) * 12.5, 6);
  });

  it("ferraille dalles hautes, semelles et ossature, pas le dallage au sol", () => {
    expect(quantite(dalle, "fer_a_beton_kg")).toBeCloseTo(8 * 80 + 4 * 50 + 4.5 * 100, 6);
  });

  it("compte portes et vitrages", () => {
    expect(quantite(dalle, "porte_interieure")).toBe(6);
    expect(quantite(dalle, "porte_exterieure")).toBe(2);
    expect(quantite(dalle, "fenetre_alu_m2")).toBe(9);
    expect(dalle.postesMateriaux.find((l) => l.cle === "porte_interieure")?.totalFcfa).toBe(6000);
  });

  it("couvre en tôle la surface de toiture, sans dalle de toit", () => {
    const tole = calculerCout({ typeToiture: "tole_bac_alu", modeBriques: "usine" }, catalogues, metre);
    expect(quantite(tole, "tole_bac_alu_feuille")).toBe(25);
    expect(quantite(tole, "gravier_m3")).toBeCloseTo(17.5 * 0.8, 6);
    expect(quantite(tole, "fer_a_beton_kg")).toBeCloseTo(3 * 80 + 4 * 50 + 4.5 * 100, 6);
  });
});
