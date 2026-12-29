import { describe, expect, it } from "vitest";
import { formaterFcfa, libelleChambres, libelleNiveaux, nomFichierTrace, quantite } from "./format";

describe("textes affichés", () => {
  it("accorde les unités en toutes lettres, pas les symboles", () => {
    expect(quantite(365, "sac")).toBe("365 sacs");
    expect(quantite(7, "unité")).toBe("7 unités");
    expect(quantite(1.5, "sac")).toBe("1,5 sac");
    expect(quantite(15.44, "m²")).toBe("15,4 m²");
    expect(quantite(20, "kg")).toBe("20 kg");
  });

  it("nomme les niveaux et les chambres", () => {
    expect([1, 2, 3].map(libelleNiveaux)).toEqual(["Plain-pied", "1 étage", "2 étages"]);
    expect([0, 1, 2].map(libelleChambres)).toEqual(["Sans chambre", "1 chambre", "2 chambres"]);
  });
});

describe("formaterFcfa", () => {
  it("sépare les milliers, sans jamais couper le prix en fin de ligne", () => {
    expect(formaterFcfa(14_639_387.4)).toBe("14\u00a0639\u00a0387\u00a0FCFA");
  });
});

describe("nomFichierTrace", () => {
  it("ne garde que des caractères sûrs", () => {
    expect(nomFichierTrace("RDC 12 × 15 m, 2 chambres")).toBe("rdc-12-15-m-2-chambres.openplan.json");
    expect(nomFichierTrace('Étage "R+1"\r\n')).toBe("etage-r-1.openplan.json");
    expect(nomFichierTrace("دار")).toBe("plan.openplan.json");
  });
});
