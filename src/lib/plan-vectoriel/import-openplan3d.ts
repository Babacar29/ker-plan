import { z } from "zod";
import type { CoteMur, ImageFond, Mur, Niveau, Ouverture, Piece, ResultatImport } from "./types";
import { detecterFaces, type ResultatFaces } from "./faces";
import { convertirEscalier } from "./escaliers";
import {
  aireSignee,
  arrondir,
  distance,
  pointDansPolygone,
  retrecirPolygone,
  simplifierPolygone,
} from "./geometrie";
import { deduireTypeEspace, estTypeExterieur } from "./types-espace";

/**
 * Import du JSON natif d'openPlan3D (« Exporter ▸ Télécharger le JSON »).
 * Le fichier est en cm, y vers le bas ; le plan vectoriel est en m, même repère.
 * Lecture tolérante : un élément illisible est écarté avec un avertissement, jamais en silence.
 */

const CM = 0.01;
const ESPACEMENT_NIVEAUX_CM = 300; // valeur par défaut d'openPlan3D
const HAUTEUR_ESCALIER_DEFAUT_CM = 260;

const zPoint = z.object({ x: z.number(), y: z.number() });

const zProjet = z.object({
  name: z.string().catch("Plan importé"),
  floors: z.array(z.unknown()),
  buildings: z.array(z.unknown()).optional().catch(undefined),
});

const zNiveau = z.object({
  id: z.string().catch(""),
  name: z.string().catch(""),
  level: z.number().optional().catch(undefined),
  elevation: z.number().optional().catch(undefined),
  walls: z.array(z.unknown()).catch([]),
  rooms: z.array(z.unknown()).catch([]),
  doors: z.array(z.unknown()).catch([]),
  windows: z.array(z.unknown()).catch([]),
  stairs: z.array(z.unknown()).catch([]),
  textAnnotations: z.array(z.unknown()).catch([]),
  backgroundImage: z.unknown().optional(),
});

const zMur = z.object({
  id: z.string(),
  start: zPoint,
  end: zPoint,
  thickness: z.number().positive().catch(15),
  height: z.number().positive().catch(280),
  startHeight: z.number().positive().optional().catch(undefined),
  endHeight: z.number().positive().optional().catch(undefined),
  curvePoint: zPoint.optional().catch(undefined),
});

const zPiece = z.object({
  id: z.string().catch(""),
  name: z.string().catch(""),
  walls: z.array(z.string()).catch([]),
  area: z.number().optional().catch(undefined),
  roomType: z.string().optional().catch(undefined),
  floorOpening: z.boolean().optional().catch(undefined),
  details: z.object({ roomType: z.string().nullish().catch(undefined) }).optional().catch(undefined),
});

const zPorte = z.object({
  id: z.string(),
  wallId: z.string(),
  position: z.number().catch(0.5),
  width: z.number().positive().catch(90),
  height: z.number().positive().catch(210),
  type: z.string().catch("single"),
  swingDirection: z.string().catch("left"),
  flipSide: z.boolean().catch(false),
});

const zFenetre = z.object({
  id: z.string(),
  wallId: z.string(),
  position: z.number().catch(0.5),
  width: z.number().positive().catch(120),
  height: z.number().positive().catch(120),
  sillHeight: z.number().min(0).catch(90),
  type: z.string().catch("standard"),
});

const zEscalier = z.object({
  id: z.string(),
  position: zPoint,
  rotation: z.number().catch(0),
  width: z.number().positive().catch(100),
  depth: z.number().positive().catch(300),
  riserCount: z.number().positive().catch(14),
  direction: z.enum(["up", "down"]).catch("up"),
  stairType: z.string().catch("straight"),
  height: z.number().positive().optional().catch(undefined),
  flipped: z.boolean().optional().catch(undefined),
  closedAbove: z.boolean().optional().catch(undefined),
  secondRunDepth: z.number().positive().optional().catch(undefined),
});

const zTexte = z.object({ x: z.number(), y: z.number(), text: z.string() });

const zImageFond = z.object({
  dataUrl: z.string().min(1),
  position: zPoint,
  scale: z.number().positive(),
  opacity: z.number().min(0).max(1).catch(0.5),
  rotation: z.number().catch(0),
});

function lireListe<T>(elements: unknown[], schema: z.ZodType<T>, quoi: string, niveau: string, avertissements: string[]): T[] {
  const lus: T[] = [];
  let rejetes = 0;
  for (const e of elements) {
    const r = schema.safeParse(e);
    if (r.success) lus.push(r.data);
    else rejetes++;
  }
  if (rejetes > 0) avertissements.push(`${niveau} : ${rejetes} ${quoi} illisible(s), écarté(s).`);
  return lus;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let commun = 0;
  for (const x of a) if (b.has(x)) commun++;
  const union = a.size + b.size - commun;
  return union === 0 ? 0 : commun / union;
}

export function importerOpenPlan3D(json: unknown): ResultatImport {
  const projet = zProjet.safeParse(json);
  if (!projet.success) {
    throw new Error("Ce fichier n'est pas un export JSON d'openPlan3D : la liste « floors » est absente.");
  }
  const avertissements: string[] = [];
  if ((projet.data.buildings?.length ?? 0) > 1) {
    avertissements.push("Le projet contient plusieurs bâtiments : tous leurs niveaux sont importés ensemble.");
  }

  const niveauxSource = projet.data.floors
    .map((f, i) => ({ brut: zNiveau.safeParse(f), i }))
    .filter((n) => {
      if (!n.brut.success) avertissements.push(`Niveau n°${n.i + 1} illisible, écarté.`);
      return n.brut.success;
    })
    .map(({ brut, i }) => {
      const f = brut.data!;
      const niveau = Number.isFinite(f.level) ? (f.level as number) : i;
      const elevationCm = Number.isFinite(f.elevation) ? (f.elevation as number) : niveau * ESPACEMENT_NIVEAUX_CM;
      return { f, niveau, elevationCm };
    })
    .sort((a, b) => a.niveau - b.niveau);

  if (niveauxSource.length === 0) throw new Error("Le fichier ne contient aucun niveau lisible.");

  const niveaux: Niveau[] = niveauxSource.map(({ f, elevationCm }, index) => {
    const nomNiveau = f.name || (index === 0 ? "Rez-de-chaussée" : `Niveau ${index}`);

    // Murs
    const mursSource = lireListe(f.walls, zMur, "mur(s)", nomNiveau, avertissements);
    let courbes = 0;
    let pentes = 0;
    const murs: Mur[] = [];
    for (const m of mursSource) {
      const a = { x: m.start.x * CM, y: m.start.y * CM };
      const b = { x: m.end.x * CM, y: m.end.y * CM };
      if (distance(a, b) < 0.01) continue;
      if (m.curvePoint) courbes++;
      const hauteurs = [m.height, m.startHeight ?? m.height, m.endHeight ?? m.height];
      if (Math.max(...hauteurs) - Math.min(...hauteurs) > 1) pentes++;
      murs.push({
        id: m.id,
        a,
        b,
        epaisseurM: m.thickness * CM,
        hauteurM: Math.max(...hauteurs) * CM,
        coteGauche: "interieur",
        coteDroit: "interieur",
      });
    }
    if (courbes > 0) avertissements.push(`${nomNiveau} : ${courbes} mur(s) courbe(s) importé(s) en ligne droite.`);
    if (pentes > 0) avertissements.push(`${nomNiveau} : ${pentes} mur(s) en pente importé(s) à leur hauteur maximale.`);
    const murParId = new Map(murs.map((m) => [m.id, m]));

    // Pièces : détectées dans les murs, puis nommées avec les pièces du fichier.
    const graphe: ResultatFaces = detecterFaces(murs.map((m) => ({ murId: m.id, a: m.a, b: m.b })));
    const piecesSource = lireListe(f.rooms, zPiece, "pièce(s)", nomNiveau, avertissements);
    const textes = lireListe(f.textAnnotations, zTexte, "texte(s)", nomNiveau, avertissements);

    const candidats: { face: number; piece: number; score: number }[] = [];
    graphe.faces.forEach((face, i) => {
      const mursFace = new Set(face.murIds);
      piecesSource.forEach((p, j) => {
        const score = jaccard(mursFace, new Set(p.walls.filter((w) => murParId.has(w))));
        if (score >= 0.5) candidats.push({ face: i, piece: j, score });
      });
    });
    candidats.sort((u, v) => v.score - u.score);
    const pieceDeFace = new Map<number, number>();
    const pieceUtilisee = new Set<number>();
    for (const c of candidats) {
      if (pieceDeFace.has(c.face) || pieceUtilisee.has(c.piece)) continue;
      pieceDeFace.set(c.face, c.piece);
      pieceUtilisee.add(c.piece);
    }
    piecesSource.forEach((p, j) => {
      if (!pieceUtilisee.has(j)) {
        avertissements.push(`${nomNiveau} : pièce « ${p.name || p.id} » introuvable dans les murs (contour non fermé ?).`);
      }
    });

    let sansNom = 0;
    const pieces: Piece[] = graphe.faces.map((face, i) => {
      const source = pieceDeFace.has(i) ? piecesSource[pieceDeFace.get(i)!] : undefined;
      let nom = source?.name.trim() ?? "";
      if (!nom) {
        const texte = textes.find((t) => pointDansPolygone({ x: t.x * CM, y: t.y * CM }, face.sommets));
        nom = texte?.text.trim() ?? "";
      }
      if (!nom) {
        sansNom++;
        nom = `Pièce ${i + 1}`;
      }
      if (source?.floorOpening) avertissements.push(`${nomNiveau} : « ${nom} » est un vide (trémie), compté comme pièce pour l'instant.`);
      const type = deduireTypeEspace(nom, { typeOpenPlan3D: source?.details?.roomType, categorie: source?.roomType });
      const distances = face.aretes.map((k) => (murParId.get(graphe.demiAretes[k].murId)?.epaisseurM ?? 0) / 2);
      const contourNet = simplifierPolygone(retrecirPolygone(face.sommets, distances));
      const aireNette = aireSignee(contourNet);
      return {
        id: source?.id || `piece-${index}-${i + 1}`,
        nom,
        type,
        exterieure: estTypeExterieur(type) || source?.roomType === "outdoor",
        contour: simplifierPolygone(face.sommets),
        contourNet,
        surfaceAxeM2: arrondir(face.aire),
        surfaceNetteM2: arrondir(aireNette > 0 && aireNette <= face.aire ? aireNette : face.aire),
        murIds: face.murIds,
        surfaceSourceM2: source?.area,
      };
    });
    if (sansNom > 0) {
      avertissements.push(`${nomNiveau} : ${sansNom} pièce(s) sans nom. Nommez-les dans openPlan3D (Chambre, SDB, Cuisine…).`);
    }

    // Côtés des murs : intérieur ou extérieur, selon ce que chaque côté borde.
    const longueurs = new Map<string, { gauche: [number, number]; droite: [number, number] }>();
    for (const h of graphe.demiAretes) {
      const exterieur = h.face < 0 || pieces[h.face].exterieure;
      const l = longueurs.get(h.murId) ?? { gauche: [0, 0], droite: [0, 0] };
      const cote = h.memeSens ? l.gauche : l.droite;
      cote[exterieur ? 1 : 0] += h.longueur;
      longueurs.set(h.murId, l);
    }
    const piecesInterieures = pieces.filter((p) => !p.exterieure);
    for (const m of murs) {
      const l = longueurs.get(m.id);
      if (l) {
        const cote = ([interieur, exterieur]: [number, number]): CoteMur =>
          exterieur > interieur ? "exterieur" : "interieur";
        m.coteGauche = cote(l.gauche);
        m.coteDroit = cote(l.droite);
      } else {
        // Mur isolé (muret, cloison en impasse) : selon qu'il est dans une pièce close ou non.
        const milieu = { x: (m.a.x + m.b.x) / 2, y: (m.a.y + m.b.y) / 2 };
        const dedans = piecesInterieures.some((p) => pointDansPolygone(milieu, p.contour));
        m.coteGauche = dedans ? "interieur" : "exterieur";
        m.coteDroit = m.coteGauche;
      }
    }

    // Ouvertures
    const ouvertures: Ouverture[] = [];
    let orphelines = 0;
    let recadrees = 0;
    const ajouter = (o: Ouverture) => {
      const mur = murParId.get(o.murId);
      if (!mur) {
        orphelines++;
        return;
      }
      const longueur = distance(mur.a, mur.b);
      const largeur = Math.min(o.largeurM, longueur);
      const tMin = largeur / 2 / longueur;
      const t = Math.min(1 - tMin, Math.max(tMin, o.centreT));
      if (Math.abs(t - o.centreT) * longueur > 0.02 || largeur < o.largeurM) recadrees++;
      ouvertures.push({ ...o, centreT: t, largeurM: largeur });
    };
    for (const p of lireListe(f.doors, zPorte, "porte(s)", nomNiveau, avertissements)) {
      ajouter({
        id: p.id,
        murId: p.wallId,
        nature: p.type === "opening" ? "passage" : "porte",
        variante: p.type,
        centreT: p.position,
        largeurM: p.width * CM,
        hauteurM: p.height * CM,
        allegeM: 0,
        battantCote: p.flipSide ? "droite" : "gauche",
        charniere: p.swingDirection === "right" ? "b" : "a",
      });
    }
    for (const w of lireListe(f.windows, zFenetre, "fenêtre(s)", nomNiveau, avertissements)) {
      ajouter({
        id: w.id,
        murId: w.wallId,
        nature: "fenetre",
        variante: w.type,
        centreT: w.position,
        largeurM: w.width * CM,
        hauteurM: w.height * CM,
        allegeM: w.sillHeight * CM,
      });
    }
    if (orphelines > 0) avertissements.push(`${nomNiveau} : ${orphelines} ouverture(s) sur un mur inexistant, écartée(s).`);
    if (recadrees > 0) avertissements.push(`${nomNiveau} : ${recadrees} ouverture(s) dépassaient de leur mur, ramenée(s) dedans.`);
    for (const mur of murs) {
      const surMur = ouvertures
        .filter((o) => o.murId === mur.id)
        .map((o) => {
          const l = distance(mur.a, mur.b);
          return { debut: o.centreT * l - o.largeurM / 2, fin: o.centreT * l + o.largeurM / 2 };
        })
        .sort((u, v) => u.debut - v.debut);
      if (surMur.some((o, i) => i > 0 && o.debut < surMur[i - 1].fin - 0.01)) {
        avertissements.push(`${nomNiveau} : des ouvertures se chevauchent sur le mur ${mur.id}.`);
      }
    }

    // Escaliers
    const escaliers = lireListe(f.stairs, zEscalier, "escalier(s)", nomNiveau, avertissements).map((s) => {
      const voisin = niveauxSource[index + (s.direction === "down" ? -1 : 1)];
      const ecart = voisin ? Math.abs(voisin.elevationCm - elevationCm) : 0;
      const hauteurCm = s.height ?? (ecart > 0 ? ecart : HAUTEUR_ESCALIER_DEFAUT_CM);
      const { escalier, avertissement } = convertirEscalier(s, hauteurCm * CM);
      if (avertissement) avertissements.push(`${nomNiveau} : ${avertissement}`);
      return escalier;
    });

    // Image de fond calibrée
    let imageFond: ImageFond | undefined;
    if (f.backgroundImage !== undefined && f.backgroundImage !== null) {
      const img = zImageFond.safeParse(f.backgroundImage);
      if (img.success) {
        imageFond = {
          url: img.data.dataUrl,
          centre: { x: img.data.position.x * CM, y: img.data.position.y * CM },
          metresParPixel: img.data.scale * CM,
          rotationDeg: img.data.rotation,
          opacite: img.data.opacity,
        };
      } else {
        avertissements.push(`${nomNiveau} : image de fond illisible, ignorée.`);
      }
    }

    const hauteurMursM = murs.length > 0 ? Math.max(...murs.map((m) => m.hauteurM)) : 2.8;
    return {
      id: f.id || `niveau-${index}`,
      nom: nomNiveau,
      index,
      elevationM: elevationCm * CM,
      hauteurMursM,
      murs,
      ouvertures,
      pieces,
      escaliers,
      imageFond,
    };
  });

  return {
    plan: { version: 2, source: "openplan3d", nom: projet.data.name, niveaux },
    avertissements,
  };
}

