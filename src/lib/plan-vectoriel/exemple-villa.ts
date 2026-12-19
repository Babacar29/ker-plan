/**
 * Villa R+1 d'exemple, écrite au format JSON natif d'openPlan3D (cm, y vers le bas),
 * pour tester l'import avant d'avoir un vrai fichier tracé.
 * Le rez-de-chaussée porte une fausse « image d'architecte » calibrée (2 cm par pixel),
 * qui doit tomber pile sous les murs.
 * L'étage n'a pas de pièces enregistrées : leurs noms viennent de textes posés dans les pièces.
 */

type Mur = { id: string; start: { x: number; y: number }; end: { x: number; y: number }; thickness: number; height: number };

const mur = (id: string, x1: number, y1: number, x2: number, y2: number, thickness: number, height = 280): Mur => ({
  id,
  start: { x: x1, y: y1 },
  end: { x: x2, y: y2 },
  thickness,
  height,
});

const porte = (id: string, wallId: string, position: number, width: number, type = "single", height = 210) => ({
  id,
  wallId,
  position,
  width,
  height,
  type,
  swingDirection: "left",
  flipSide: false,
});

const fenetre = (id: string, wallId: string, position: number, width: number, sillHeight = 100, height = 120) => ({
  id,
  wallId,
  position,
  width,
  height,
  sillHeight,
  type: "standard",
});

const mursRdc: Mur[] = [
  mur("r-e1", 0, 0, 1200, 0, 20),
  mur("r-e2", 1200, 0, 1200, 1000, 20),
  mur("r-e3", 1200, 1000, 0, 1000, 20),
  mur("r-e4", 0, 1000, 0, 0, 20),
  mur("r-i1", 400, 0, 400, 450, 15),
  mur("r-i2", 0, 450, 700, 450, 15),
  mur("r-i3", 700, 0, 700, 1000, 15),
  mur("r-i4", 820, 0, 820, 600, 15),
  mur("r-i5", 820, 400, 1200, 400, 15),
  mur("r-i6", 700, 600, 1200, 600, 15),
  mur("r-i7", 960, 400, 960, 600, 15),
];

const piecesRdc: { name: string; walls: string[]; centre: [number, number] }[] = [
  { name: "Cuisine", walls: ["r-e1", "r-i1", "r-i2", "r-e4"], centre: [200, 225] },
  { name: "Hall / escalier", walls: ["r-e1", "r-i3", "r-i2", "r-i1"], centre: [600, 300] },
  { name: "Salon", walls: ["r-i2", "r-i3", "r-e3", "r-e4"], centre: [350, 725] },
  { name: "Couloir", walls: ["r-e1", "r-i4", "r-i6", "r-i3"], centre: [760, 300] },
  { name: "Chambre parentale", walls: ["r-e1", "r-e2", "r-i5", "r-i4"], centre: [1010, 200] },
  { name: "Toilettes", walls: ["r-i5", "r-i7", "r-i6", "r-i4"], centre: [890, 500] },
  { name: "SDB parentale", walls: ["r-i5", "r-e2", "r-i6", "r-i7"], centre: [1080, 500] },
  { name: "Chambre 2", walls: ["r-i6", "r-e2", "r-e3", "r-i3"], centre: [950, 800] },
];

/** Fausse image d'architecte du RDC : 2 cm par pixel, marge de 120 cm. */
function imageArchitecteRdc(): { dataUrl: string; position: { x: number; y: number }; scale: number } {
  const marge = 120;
  const echelle = 2;
  const px = (cm: number) => (cm + marge) / echelle;
  const largeur = (1200 + 2 * marge) / echelle;
  const hauteur = (1000 + 2 * marge) / echelle;
  const traits = mursRdc
    .map(
      (m) =>
        `<line x1="${px(m.start.x)}" y1="${px(m.start.y)}" x2="${px(m.end.x)}" y2="${px(m.end.y)}" stroke="#1d1d1f" stroke-width="${m.thickness / echelle}" stroke-linecap="square"/>`,
    )
    .join("");
  const noms = piecesRdc
    .map(
      (p) =>
        `<text x="${px(p.centre[0])}" y="${px(p.centre[1])}" font-family="Arial" font-size="11" text-anchor="middle" fill="#9a3412">${p.name.toUpperCase()}</text>`,
    )
    .join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${largeur}" height="${hauteur}" viewBox="0 0 ${largeur} ${hauteur}">` +
    `<rect width="100%" height="100%" fill="#fbf8f1"/>${traits}${noms}` +
    `<text x="${largeur - 8}" y="${hauteur - 8}" font-family="Arial" font-size="10" text-anchor="end" fill="#555">PLAN RDC — ÉCH. 1/100 — EXEMPLE</text>` +
    `</svg>`;
  return {
    dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    position: { x: 600, y: 500 },
    scale: echelle,
  };
}

const mursEtage: Mur[] = [
  mur("e-e1", 0, 0, 1200, 0, 20),
  mur("e-e2", 1200, 0, 1200, 700, 20),
  mur("e-e3", 1200, 700, 0, 700, 20),
  mur("e-e4", 0, 700, 0, 0, 20),
  mur("e-g1", 0, 700, 0, 1000, 15, 100),
  mur("e-g2", 0, 1000, 1200, 1000, 15, 100),
  mur("e-g3", 1200, 1000, 1200, 700, 15, 100),
  mur("e-i1", 400, 0, 400, 700, 15),
  mur("e-i2", 0, 350, 400, 350, 15),
  mur("e-i3", 700, 0, 700, 700, 15),
  mur("e-i4", 700, 400, 1200, 400, 15),
  mur("e-i5", 950, 400, 950, 700, 15),
];

const texte = (id: string, x: number, y: number, text: string) => ({ id, x, y, text, fontSize: 14, color: "#333333", rotation: 0 });

export const EXEMPLE_VILLA_OPENPLAN3D = {
  id: "exemple-villa-r1",
  name: "Villa R+1 d'exemple",
  activeFloorId: "rdc",
  createdAt: 0,
  updatedAt: 0,
  floors: [
    {
      id: "rdc",
      name: "Rez-de-chaussée",
      level: 0,
      walls: mursRdc,
      rooms: piecesRdc.map((p, i) => ({ id: `rdc-p${i + 1}`, name: p.name, walls: p.walls, floorTexture: "tile", area: 0 })),
      doors: [
        porte("r-d1", "r-e3", 850 / 1200, 140, "double", 220),
        porte("r-d2", "r-i2", 200 / 700, 80),
        porte("r-d3", "r-i2", 550 / 700, 120, "opening"),
        porte("r-d4", "r-i3", 0.525, 100, "opening"),
        porte("r-d5", "r-i3", 0.15, 90),
        porte("r-d6", "r-i4", 200 / 600, 80),
        porte("r-d7", "r-i4", 500 / 600, 70),
        porte("r-d8", "r-i5", 260 / 380, 70),
        porte("r-d9", "r-i6", 60 / 500, 80),
        porte("r-d10", "r-e4", 0.8, 80),
      ],
      windows: [
        fenetre("r-w1", "r-e1", 200 / 1200, 120, 110, 100),
        fenetre("r-w2", "r-e1", 0.5, 80),
        fenetre("r-w3", "r-e3", 0.875, 160),
        fenetre("r-w4", "r-e3", 620 / 1200, 120),
        fenetre("r-w5", "r-e4", 0.275, 160),
        fenetre("r-w6", "r-e1", 1010 / 1200, 140),
        fenetre("r-w7", "r-e2", 0.2, 120),
        fenetre("r-w8", "r-e2", 0.5, 60, 160, 60),
        fenetre("r-w9", "r-e2", 0.8, 120),
        fenetre("r-w10", "r-e3", 250 / 1200, 140),
      ],
      stairs: [
        {
          id: "r-s1",
          position: { x: 470, y: 230 },
          rotation: 180,
          width: 100,
          depth: 360,
          riserCount: 18,
          direction: "up",
          stairType: "straight",
        },
      ],
      furniture: [],
      columns: [],
      guides: [],
      measurements: [],
      annotations: [],
      textAnnotations: [],
      groups: [],
      backgroundImage: { ...imageArchitecteRdc(), opacity: 0.6, rotation: 0, locked: true },
    },
    {
      id: "etage",
      name: "Étage",
      level: 1,
      walls: mursEtage,
      rooms: [],
      doors: [
        porte("e-d1", "e-i1", 200 / 700, 80),
        porte("e-d2", "e-i1", 500 / 700, 80),
        porte("e-d3", "e-i3", 200 / 700, 80),
        porte("e-d4", "e-i3", 550 / 700, 80),
        porte("e-d5", "e-i4", 0.75, 70),
        porte("e-d6", "e-e3", 650 / 1200, 140, "french"),
      ],
      windows: [
        fenetre("e-w1", "e-e1", 200 / 1200, 120),
        fenetre("e-w2", "e-e4", 0.75, 100),
        fenetre("e-w3", "e-e4", 0.25, 120),
        fenetre("e-w4", "e-e3", 1000 / 1200, 120),
        fenetre("e-w5", "e-e1", 0.5, 100),
        fenetre("e-w6", "e-e1", 950 / 1200, 140),
        fenetre("e-w7", "e-e2", 200 / 700, 120),
        fenetre("e-w8", "e-e2", 550 / 700, 60, 160, 60),
        fenetre("e-w9", "e-e3", 375 / 1200, 120),
      ],
      stairs: [],
      furniture: [],
      columns: [],
      guides: [],
      measurements: [],
      annotations: [],
      textAnnotations: [
        texte("e-t1", 200, 175, "Chambre 3"),
        texte("e-t2", 200, 525, "Chambre 4"),
        texte("e-t3", 550, 300, "Palier"),
        texte("e-t4", 950, 200, "Chambre 5"),
        texte("e-t5", 825, 550, "Bureau"),
        texte("e-t6", 1075, 550, "SDB étage"),
        texte("e-t7", 600, 850, "Terrasse"),
      ],
      groups: [],
    },
  ],
};
