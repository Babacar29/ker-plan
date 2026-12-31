import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DESSINES, dessinDe } from "./modeles-meubles";

interface Gltf {
  nodes: { name: string; mesh?: number }[];
  meshes: { primitives: { attributes: { POSITION: number } }[] }[];
  accessors: { min: number[]; max: number[] }[];
}
const fichiers = [...new Set(DESSINES.map((d) => d.fichier))];
const octets = new Map(fichiers.map((f) => [f, readFileSync(join(process.cwd(), "public", f))]));
const gltf = new Map([...octets].map(([f, o]): [string, Gltf] => [f, JSON.parse(o.subarray(20, 20 + o.readUInt32LE(12)).toString("utf8"))]));

/** Un nom ou une taille qui change dans Blender ferait revenir les meubles simples, ou traverser les murs, sans erreur. */
describe("meubles dessinés dans Blender", () => {
  it.each(DESSINES)("$nom est dans son fichier et tient dans son emprise", ({ nom, fichier, taille: [l, h, p] }) => {
    const { nodes, meshes, accessors } = gltf.get(fichier)!;
    const maille = nodes.find((n) => n.name === nom)?.mesh;
    expect(maille).toBeDefined();
    const boites = meshes[maille!].primitives.map((x) => accessors[x.attributes.POSITION]);
    const bas = [0, 1, 2].map((i) => Math.min(...boites.map((b) => b.min[i])));
    const haut = [0, 1, 2].map((i) => Math.max(...boites.map((b) => b.max[i])));
    const jeu = 0.01;
    expect(Math.max(-bas[0], haut[0])).toBeLessThanOrEqual(l / 2 + jeu);
    expect(Math.max(-bas[2], haut[2])).toBeLessThanOrEqual(p / 2 + jeu);
    expect(Math.abs(bas[1])).toBeLessThanOrEqual(jeu);
    // Coussins, vase ou lampe de chevet dépassent le meuble.
    expect(haut[1]).toBeGreaterThan(h - 0.1);
    expect(haut[1]).toBeLessThanOrEqual(h + 0.35);
  });

  it.each(fichiers)("%s reste léger pour un téléphone", (f) => {
    expect(octets.get(f)!.length).toBeLessThan(1_000_000);
  });

  it("choisit le dessin le plus proche de la taille posée", () => {
    const nom = (type: "lit" | "armoire" | "table-repas" | "douche", largeurM: number) => dessinDe({ type, largeurM })?.nom;
    expect([1.6, 1.4, 0.9].map((l) => nom("lit", l))).toEqual(["lit", "lit", "lit-simple"]);
    expect([2, 1.5, 1].map((l) => nom("armoire", l))).toEqual(["armoire-4", "armoire-3", "armoire-2"]);
    expect([2, 1.3].map((l) => nom("table-repas", l))).toEqual(["table-6", "table-4"]);
    expect(nom("douche", 0.9)).toBeUndefined();
  });
});
