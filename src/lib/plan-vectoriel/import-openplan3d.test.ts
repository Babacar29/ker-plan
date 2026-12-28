import { describe, expect, it } from "vitest";
import { importerOpenPlan3D } from "./import-openplan3d";
import { EXEMPLE_VILLA_OPENPLAN3D } from "./exemple-villa";
import { deduireTypeEspace } from "./types-espace";

const carre = (murs: { id: string; x1: number; y1: number; x2: number; y2: number }[], extra: Record<string, unknown> = {}) => ({
  name: "Test",
  floors: [
    {
      id: "f0",
      name: "RDC",
      level: 0,
      walls: murs.map((m) => ({ id: m.id, start: { x: m.x1, y: m.y1 }, end: { x: m.x2, y: m.y2 }, thickness: 20, height: 280 })),
      rooms: [],
      doors: [],
      windows: [],
      stairs: [],
      ...extra,
    },
  ],
});

const boite = [
  { id: "n", x1: 0, y1: 0, x2: 1000, y2: 0 },
  { id: "e", x1: 1000, y1: 0, x2: 1000, y2: 500 },
  { id: "s", x1: 1000, y1: 500, x2: 0, y2: 500 },
  { id: "o", x1: 0, y1: 500, x2: 0, y2: 0 },
];

describe("deduireTypeEspace", () => {
  it.each([
    ["Chambre 1", "chambre"],
    ["Ch. 2", "chambre"],
    ["SDB parentale", "sdb"],
    ["Salle d'eau", "sdb"],
    ["Séjour", "salon"],
    ["Toilettes", "wc"],
    ["TOILL", "wc"],
    ["Espace familial", "salon"],
    ["Chambre familiale", "chambre"],
    ["Hall d'entrée", "circulation"],
    ["Couloir", "circulation"],
    ["Cour arrière", "cour"],
    ["Véranda", "terrasse"],
    ["Magasin", "rangement"],
    ["Salle à manger", "salle_a_manger"],
  ])("%s → %s", (nom, attendu) => {
    expect(deduireTypeEspace(nom)).toBe(attendu);
  });

  it("garde une pièce inconnue en « autre » au lieu de l'écarter", () => {
    expect(deduireTypeEspace("Pièce 7")).toBe("autre");
  });

  it("utilise le type choisi dans openPlan3D quand le nom ne dit rien", () => {
    expect(deduireTypeEspace("Pièce 7", { typeOpenPlan3D: "bedroom" })).toBe("chambre");
    expect(deduireTypeEspace("", { categorie: "outdoor" })).toBe("terrasse");
  });
});

describe("importerOpenPlan3D", () => {
  it("convertit les cm en m et détecte une pièce fermée sans pièce enregistrée", () => {
    const { plan, avertissements } = importerOpenPlan3D(carre(boite));
    const niveau = plan.niveaux[0];
    expect(niveau.murs[0].b).toEqual({ x: 10, y: 0 });
    expect(niveau.pieces).toHaveLength(1);
    expect(niveau.pieces[0].surfaceAxeM2).toBe(50);
    // 10 × 5 à l'axe, moins 10 cm de chaque côté : 9,8 × 4,8.
    expect(niveau.pieces[0].surfaceNetteM2).toBeCloseTo(47.04, 2);
    expect(niveau.pieces[0].type).toBe("autre");
    expect(avertissements.some((a) => a.includes("sans nom"))).toBe(true);
  });

  it("coupe les murs aux jonctions en T pour séparer deux pièces", () => {
    const { plan } = importerOpenPlan3D(carre([...boite, { id: "refend", x1: 400, y1: 0, x2: 400, y2: 500 }]));
    const surfaces = plan.niveaux[0].pieces.map((p) => p.surfaceAxeM2).sort((a, b) => a - b);
    expect(surfaces).toEqual([20, 30]);
  });

  it("marque les côtés extérieurs des murs de façade", () => {
    const { plan } = importerOpenPlan3D(carre(boite));
    const nord = plan.niveaux[0].murs.find((m) => m.id === "n")!;
    // Mur nord parcouru vers +x : sa gauche (-dy, dx) = +y, vers l'intérieur de la pièce.
    expect(nord.coteGauche).toBe("interieur");
    expect(nord.coteDroit).toBe("exterieur");
  });

  it("écarte une ouverture sur un mur inexistant et recadre celle qui dépasse, avec avertissement", () => {
    const { plan, avertissements } = importerOpenPlan3D(
      carre(boite, {
        doors: [
          { id: "d1", wallId: "inconnu", position: 0.5, width: 90, height: 210, type: "single", swingDirection: "left", flipSide: false },
          { id: "d2", wallId: "n", position: 0.99, width: 90, height: 210, type: "single", swingDirection: "left", flipSide: false },
        ],
      }),
    );
    expect(plan.niveaux[0].ouvertures.map((o) => o.id)).toEqual(["d2"]);
    expect(plan.niveaux[0].ouvertures[0].centreT).toBeCloseTo(1 - 0.45 / 10, 5);
    expect(avertissements.some((a) => a.includes("mur inexistant"))).toBe(true);
    expect(avertissements.some((a) => a.includes("dépassaient"))).toBe(true);
  });

  it("refuse un fichier qui n'est pas un export openPlan3D", () => {
    expect(() => importerOpenPlan3D({ hello: "monde" })).toThrow(/openPlan3D/);
  });

  it("importe la villa d'exemple : pièces nommées, trémie, image de fond", () => {
    const { plan } = importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D);
    expect(plan.niveaux).toHaveLength(2);
    const [rdc, etage] = plan.niveaux;
    expect(rdc.pieces.map((p) => [p.nom, p.surfaceAxeM2]).sort()).toEqual(
      [
        ["Chambre 2", 20],
        ["Chambre parentale", 15.2],
        ["Couloir", 7.2],
        ["Cuisine", 18],
        ["Hall / escalier", 13.5],
        ["SDB parentale", 4.8],
        ["Salon", 38.5],
        ["Toilettes", 2.8],
      ].sort(),
    );
    expect(rdc.imageFond?.metresParPixel).toBeCloseTo(0.02, 6);
    expect(rdc.escaliers[0]).toMatchObject({ forme: "droit", sens: "monte", tremie: true });
    expect(rdc.escaliers[0].hauteurM).toBeCloseTo(3, 6);
    // Étage : noms lus dans les textes posés dans les pièces.
    expect(etage.elevationM).toBe(3);
    expect(etage.pieces.find((p) => p.nom === "Terrasse")?.exterieure).toBe(true);
    expect(etage.pieces.find((p) => p.nom === "SDB étage")?.type).toBe("sdb");
  });
});
