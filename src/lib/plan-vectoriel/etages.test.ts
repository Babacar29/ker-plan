import { describe, expect, it } from "vitest";
import { ajusterNiveaux, appliquerUsages, remarquesEtages, usagesChoisis } from "./etages";
import { EXEMPLE_VILLA_OPENPLAN3D } from "./exemple-villa";
import { importerOpenPlan3D } from "./import-openplan3d";
import { calculerMetre, resumerPlan } from "./metre";

/** Chambre et salon (avec l'escalier) sur 8 × 4 m, une cour close au sud, un WC qui n'ouvre que sur la cour. */
const mur = (id: string, x1: number, y1: number, x2: number, y2: number) => ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 20, height: 280 });
const MAISON = {
  name: "Maison à cour",
  floors: [
    {
      id: "rdc", name: "Rez-de-chaussée", level: 0,
      walls: [
        mur("nord", 0, 0, 800, 0), mur("ouest", 0, 0, 0, 800), mur("est", 800, 0, 800, 800), mur("sud", 0, 800, 800, 800),
        mur("facade", 0, 400, 800, 400), mur("cloison", 400, 0, 400, 400),
        mur("wc-o", 600, 400, 600, 600), mur("wc-s", 600, 600, 800, 600),
      ],
      rooms: [
        { id: "ch", name: "Chambre", walls: ["nord", "ouest", "facade", "cloison"] },
        { id: "sa", name: "Salon", walls: ["nord", "est", "facade", "cloison"] },
        { id: "wc", name: "WC", walls: ["facade", "est", "wc-o", "wc-s"] },
        { id: "co", name: "Cour", walls: ["ouest", "sud", "est", "facade", "wc-o", "wc-s"] },
      ],
      doors: [
        { id: "p-int", wallId: "cloison", position: 0.5, width: 80, height: 210, type: "single" },
        { id: "p-cour", wallId: "facade", position: 0.6, width: 90, height: 210, type: "single" },
        { id: "p-wc", wallId: "wc-o", position: 0.5, width: 70, height: 210, type: "single" },
        { id: "portail", wallId: "sud", position: 0.5, width: 100, height: 210, type: "single" },
      ],
      windows: [{ id: "f", wallId: "nord", position: 0.25, width: 120, height: 120, sillHeight: 90 }],
      stairs: [{ id: "esc", position: { x: 600, y: 200 }, rotation: 0, width: 100, depth: 260, riserCount: 13, height: 221, direction: "up", stairType: "straight" }],
    },
  ],
};
const { plan } = importerOpenPlan3D(MAISON);
const deux = ajusterNiveaux(plan, 2);
const etage = deux.niveaux[1];

describe("ajusterNiveaux", () => {
  it("ajoute un étage sans la cour ni sa clôture", () => {
    expect(etage).toMatchObject({ nom: "1er étage", index: 1, elevationM: 3 });
    expect(etage.pieces.map((p) => p.nom).sort()).toEqual(["Chambre", "Salon", "WC"]);
    expect(etage.murs.some((m) => m.a.y > 6.1 || m.b.y > 6.1)).toBe(false);
    // Le mur est longe le salon, le WC, puis la cour : seuls les 6 premiers mètres montent.
    const est = etage.murs.filter((m) => m.a.x === 8 && m.b.x === 8);
    expect(est).toHaveLength(1);
    expect(Math.abs(est[0].b.y - est[0].a.y)).toBeCloseTo(6);
  });

  it("change en fenêtre une porte qui donnerait sur le vide, garde les autres", () => {
    const parId = (id: string) => etage.ouvertures.find((o) => o.id.startsWith(`${id}+`));
    expect(parId("p-cour")).toMatchObject({ nature: "fenetre", allegeM: 0.9 });
    expect(parId("p-wc")).toMatchObject({ nature: "fenetre" });
    expect(parId("p-int")).toMatchObject({ nature: "porte" });
    expect(parId("f")).toMatchObject({ nature: "fenetre", largeurM: 1.2 });
    expect(parId("portail")).toBeUndefined();
    for (const o of etage.ouvertures) expect(etage.murs.some((m) => m.id === o.murId)).toBe(true);
  });

  it("fait monter l'escalier jusqu'à l'étage", () => {
    const [e] = deux.niveaux[0].escaliers;
    expect(e).toMatchObject({ hauteurM: 3, nbContreMarches: 17, tremie: true });
    expect(e.volees.reduce((s, v) => s + v.contreMarches, 0)).toBe(17);
  });

  it("compte murs, sols et chambres en plus, mais ni toit ni fondations", () => {
    const [un, avec] = [calculerMetre(plan), calculerMetre(deux)];
    expect(avec.surfaceToitureM2).toBeCloseTo(un.surfaceToitureM2);
    expect(avec.longueurFondationsM).toBe(un.longueurFondationsM);
    expect(avec.surfaceConstruiteM2).toBeCloseTo(2 * un.surfaceConstruiteM2);
    expect(avec.surfaceMursM2).toBeGreaterThan(un.surfaceMursM2);
    expect(avec.surfaceMursM2).toBeLessThan(2 * un.surfaceMursM2);
    expect(resumerPlan(deux)).toMatchObject({ nbNiveaux: 2, nbChambres: 2, largeurM: resumerPlan(plan).largeurM, empriseM2: resumerPlan(plan).empriseM2 });
  });

  it("empile, retire, et garde des identifiants uniques", () => {
    const quatre = ajusterNiveaux(plan, 4);
    expect(quatre.niveaux.map((n) => [n.nom, n.elevationM])).toEqual([["Rez-de-chaussée", 0], ["1er étage", 3], ["2e étage", 6], ["3e étage", 9]]);
    expect(quatre.niveaux[3].murs).toHaveLength(etage.murs.length);
    const ids = quatre.niveaux.flatMap((n) => [n.id, ...n.murs.map((m) => m.id), ...n.pieces.map((p) => p.id), ...n.escaliers.map((e) => e.id)]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ajusterNiveaux(quatre, 2)).toEqual(ajusterNiveaux(ajusterNiveaux(plan, 3), 2));
    expect(ajusterNiveaux(plan, 1)).toBe(plan);
  });

  it("reprend l'escalier du dessous quand le dernier étage n'en a pas", () => {
    const { plan: villa } = importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D);
    expect(ajusterNiveaux(villa, 1).niveaux).toHaveLength(1);
    const trois = ajusterNiveaux(villa, 3);
    expect(trois.niveaux[1].escaliers.some((e) => e.sens === "monte")).toBe(true);
  });
});

describe("appliquerUsages", () => {
  const id = (nom: string, n = 1) => ajusterNiveaux(plan, 3).niveaux[n].pieces.find((p) => p.nom === nom)!.id;

  it("change l'usage et le nom d'une pièce d'étage, sans toucher aux autres niveaux", () => {
    const change = appliquerUsages(ajusterNiveaux(plan, 3), { [id("Salon")]: "chambre", [id("WC")]: "rangement" });
    expect(change.niveaux[1].pieces.map((p) => [p.nom, p.type]).sort()).toEqual([["Chambre 2", "chambre"], ["Chambre", "chambre"], ["Rangement", "rangement"]]);
    expect(change.niveaux[0]).toEqual(ajusterNiveaux(plan, 3).niveaux[0]);
    expect(change.niveaux[2]).toEqual(ajusterNiveaux(plan, 3).niveaux[2]);
    expect(resumerPlan(change).nbChambres).toBe(4);
    expect(calculerMetre(change)).toEqual(calculerMetre(ajusterNiveaux(plan, 3)));
    expect(usagesChoisis(change)).toEqual({ [id("Salon")]: "chambre", [id("WC")]: "rangement" });
  });

  it("ignore le rez-de-chaussée, un usage inconnu et un choix sans effet", () => {
    const rdc = deux.niveaux[0].pieces.find((p) => p.nom === "Salon")!.id;
    const usages = { [rdc]: "chambre", [id("WC")]: "piscine", [id("Salon")]: "salon", absent: "wc" } as never;
    expect(appliquerUsages(deux, usages)).toEqual(deux);
  });

  it("nomme la pièce sans porte par son nouvel usage", () => {
    expect(remarquesEtages(plan, 2, { [id("WC")]: "rangement" })[1]).toContain("« Rangement »");
  });
});

describe("remarquesEtages", () => {
  it("signale escalier raide, pièce sans porte et maison haute", () => {
    expect(remarquesEtages(plan, 1)).toEqual([]);
    const r = remarquesEtages(plan, 2);
    expect(r).toHaveLength(2);
    expect(r[0]).toContain("escalier");
    expect(r[1]).toContain("« WC »");
    expect(r[1]).not.toContain("Chambre");
    expect(remarquesEtages(plan, 3).at(-1)).toContain("fondations");
  });
});
