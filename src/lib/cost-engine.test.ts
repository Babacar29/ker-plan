import { describe, expect, it } from "vitest";
import { calculerCout } from "./cost-engine";

const metre = { surfaceMursM2: 100, surfaceSolsM2: 80, surfaceConstruiteM2: 90, surfaceToitureM2: 50 };
const materiau = (cle: string, prix: string) => ({ id: 1, cle, libelle: cle, prixUnitaireFcfa: prix, unite: "u" });
const ratio = (cle: string, valeur: string) => ({ id: 1, cle, libelle: cle, valeur, unite: "u" });
const catalogues = {
  materiaux: [materiau("brique_parpaing_usine", "300"), materiau("carrelage_m2_moyen", "6000"), materiau("tole_bac_alu_feuille", "8500")],
  mainOeuvre: [{ id: 1, corpsMetier: "plomberie", forfaitFcfaM2: "1000" }],
  ratios: [ratio("briques_par_m2_mur", "12.5"), ratio("epaisseur_dalle_m", "0.1"), ratio("surface_par_feuille_tole_m2", "2")],
};
const quantite = (e: ReturnType<typeof calculerCout>, cle: string) =>
  [...e.postesMateriaux, ...e.postesMainOeuvre].find((l) => l.cle === cle)?.quantite;

describe("calculerCout", () => {
  it("applique les prix aux surfaces mesurées sur le plan", () => {
    const e = calculerCout({ typeToiture: "dalle_beton", modeBriques: "usine" }, catalogues, metre);
    expect(quantite(e, "brique_parpaing_usine")).toBe(1250);
    expect(quantite(e, "carrelage_m2_moyen")).toBe(80);
    expect(quantite(e, "plomberie")).toBe(90);
    // Planchers (90) + dalle de toiture (50), sur 10 cm = 14 m³, dont 80 % de gravier.
    expect(quantite(e, "gravier_m3")).toBeCloseTo(11.2, 6);
    expect(e.totalFcfa).toBe(e.totalMateriauxFcfa + e.totalMainOeuvreFcfa);
  });

  it("couvre en tôle la surface de toiture, sans dalle de toit", () => {
    const e = calculerCout({ typeToiture: "tole_bac_alu", modeBriques: "usine" }, catalogues, metre);
    expect(quantite(e, "tole_bac_alu_feuille")).toBe(25);
    expect(quantite(e, "gravier_m3")).toBeCloseTo(7.2, 6);
  });
});
