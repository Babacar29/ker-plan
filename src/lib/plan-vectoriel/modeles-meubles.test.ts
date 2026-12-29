import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DESSINES, FICHIER_DESSINES } from "./modeles-meubles";

interface Gltf {
  nodes: { name: string; mesh?: number }[];
  meshes: { primitives: { attributes: { POSITION: number } }[] }[];
  accessors: { min: number[]; max: number[] }[];
}
const octets = readFileSync(join(process.cwd(), "public", FICHIER_DESSINES));
const gltf: Gltf = JSON.parse(octets.subarray(20, 20 + octets.readUInt32LE(12)).toString("utf8"));

/** Un nom ou une taille qui change dans Blender ferait revenir les meubles simples, ou traverser les murs, sans erreur. */
describe("meubles dessinés dans Blender", () => {
  it.each(Object.entries(DESSINES))("%s est dans le fichier et tient dans son emprise", (type, [l, h, p]) => {
    const noeud = gltf.nodes.find((n) => n.name === type);
    expect(noeud?.mesh).toBeDefined();
    const boites = gltf.meshes[noeud!.mesh!].primitives.map((x) => gltf.accessors[x.attributes.POSITION]);
    const bas = [0, 1, 2].map((i) => Math.min(...boites.map((b) => b.min[i])));
    const haut = [0, 1, 2].map((i) => Math.max(...boites.map((b) => b.max[i])));
    const jeu = 0.01;
    expect(Math.max(-bas[0], haut[0])).toBeLessThanOrEqual(l / 2 + jeu);
    expect(Math.max(-bas[2], haut[2])).toBeLessThanOrEqual(p / 2 + jeu);
    expect(Math.abs(bas[1])).toBeLessThanOrEqual(jeu);
    // Les coussins et les objets posés dépassent un peu la hauteur du meuble.
    expect(haut[1]).toBeLessThanOrEqual(h + 0.1);
  });

  it("reste léger pour un téléphone", () => {
    expect(octets.length).toBeLessThan(1_000_000);
  });
});
