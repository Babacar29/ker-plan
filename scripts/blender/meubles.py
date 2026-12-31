"""Meubles détaillés de la visite guidée, un fichier par groupe de pièces.

    blender -b --factory-startup --python-exit-code 1 -P scripts/blender/meubles.py -- salon public/meubles/salon.glb
    blender -b --factory-startup --python-exit-code 1 -P scripts/blender/meubles.py -- chambre public/meubles/chambre.glb
    blender -b --factory-startup --python-exit-code 1 -P scripts/blender/meubles.py -- repas public/meubles/repas.glb

Repère de Blender : x largeur, -y vers l'avant (dos au mur en +y), z haut. L'export le convertit
en celui de l'app : x largeur, y haut, z vers l'avant. Chaque meuble est posé au sol, centré sur
l'origine, et tient dans l'emprise que lui donne src/lib/plan-vectoriel/meubles.ts. Son nom et sa
taille sont repris dans DESSINES, src/lib/plan-vectoriel/modeles-meubles.ts.
"""

import math
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector, noise

PIECE, SORTIE = sys.argv[sys.argv.index("--") + 1 :]
TAILLE_OMBRE = 512
FORCE_OMBRE = 0.7
random.seed(7)
hasard = np.random.default_rng(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------------------------------------------------------------- textures


def lisser(a, n, axe):
    """Moyenne glissante qui se raccorde d'un bord à l'autre."""
    noyau = np.zeros(a.shape[axe])
    noyau[: n // 2 + 1] = 1
    if n // 2:
        noyau[-(n // 2):] = 1
    forme = [1, 1]
    forme[axe] = -1
    f = np.fft.fft(noyau / noyau.sum()).reshape(forme)
    return np.real(np.fft.ifft(np.fft.fft(a, axis=axe) * f, axis=axe))


def bruit(h, l, ny, nx):
    a = lisser(lisser(hasard.standard_normal((h, l)), ny, 0), nx, 1)
    return a / np.abs(a).max()


def image(nom, rvb, couleur=True):
    h, l, _ = rvb.shape
    im = bpy.data.images.new(nom, l, h, alpha=False)
    im.colorspace_settings.name = "sRGB" if couleur else "Non-Color"
    px = np.ones((h, l, 4), dtype=np.float32)
    px[..., :3] = np.clip(rvb, 0, 1)
    im.pixels.foreach_set(px.ravel())
    im.pack()
    return im


def normales(hauteur, force):
    dx = (np.roll(hauteur, -1, 1) - np.roll(hauteur, 1, 1)) * force
    dy = (np.roll(hauteur, -1, 0) - np.roll(hauteur, 1, 0)) * force
    n = np.stack([-dx, -dy, np.ones_like(dx)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5


def tissage():
    n, fils = 512, 64
    y, x = np.mgrid[0:n, 0:n] / n * fils
    dessus = (np.floor(x) + np.floor(y)) % 2
    fil = np.where(dessus > 0, np.sin(np.pi * (x % 1)) ** 0.7, np.sin(np.pi * (y % 1)) ** 0.7)
    chine = 0.6 * bruit(n, n, 3, 41) + 0.6 * bruit(n, n, 41, 3) + 0.4 * bruit(n, n, 25, 25)
    teinte = 0.95 + 0.035 * chine + 0.07 * (fil - 0.6)
    return image("tissu_couleur", np.repeat(teinte[..., None], 3, 2)), image("tissu_relief", normales(fil + 0.5 * chine, 0.55), False)


def veinage():
    h, l = 256, 1024
    y = np.mgrid[0:h, 0:l][0] / h
    onde = y * 11 + 0.9 * bruit(h, l, 91, 511) + 0.15 * bruit(h, l, 21, 301)
    # Un nombre entier d'ondes : la planche se raccorde d'un bord à l'autre.
    veine = (0.5 + 0.5 * np.sin(2 * np.pi * onde)) ** 3
    fibre = 0.6 * bruit(h, l, 1, 151) + 0.4 * bruit(h, l, 5, 401)
    g = 0.96 - 0.05 * veine + 0.07 * fibre
    return image("bois_couleur", np.stack([g, g * 0.985, g * 0.96], -1))


def teintes(*hexas):
    return [np.array([int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]) for h in hexas]


def etoffe(n, tremble):
    """Repère d'un motif peint à la main : x et y de 0 à 1, un peu tremblés, qui se raccordent aux bords."""
    y, x = np.mgrid[0:n, 0:n] / n
    return (x + tremble * bruit(n, n, 25, 25)) % 1, (y + tremble * bruit(n, n, 25, 25)) % 1


def bogolan():
    """Toile teinte à la terre du Mali : bandes de chevrons, de losanges, de croix et de points clairs sur fond brun."""
    n = 512
    x, y = etoffe(n, 0.006)
    motif = np.zeros((n, n), bool)

    def bande(bas, haut):
        return (y >= bas) & (y < haut), (y - bas) / (haut - bas)

    def dent(k):
        return np.abs((x * k) % 1 - 0.5) * 2

    for bas in (0.0, 0.2, 0.36, 0.56, 0.72, 0.9):
        motif |= (y >= bas + 0.004) & (y < bas + 0.016)
    ici, v = bande(0.03, 0.19)
    motif |= ici & (np.abs((v * 2 + dent(4) * 0.9) % 1 - 0.5) < 0.17)
    ici, v = bande(0.23, 0.35)
    croix = (np.abs(dent(8) - np.abs(v - 0.5) * 2) < 0.24) & (np.abs(v - 0.5) < 0.4)
    motif |= ici & croix
    ici, v = bande(0.39, 0.55)
    d = dent(4) + np.abs(v - 0.5) * 2
    motif |= ici & (((d < 0.95) & (d > 0.68)) | (d < 0.32))
    ici, v = bande(0.59, 0.71)
    motif |= ici & (((x * 14) % 1 - 0.5) ** 2 + ((v * 1.7) % 1 - 0.5) ** 2 < 0.07)
    ici, v = bande(0.75, 0.89)
    motif |= ici & (dent(6) < v) & (dent(6) > v - 0.45)
    fond, clair = teintes("#33211A", "#EBDCC0")
    usure = 0.05 * bruit(n, n, 9, 9)
    m = lisser(lisser(motif.astype(float), 3, 0), 3, 1)[..., None]
    return image("bogolan", fond * (1 - m) + clair * m + usure[..., None] * 0.6)


def indigo():
    """Coton teint à l'indigo : réserves claires, en lignes de points et de losanges."""
    n = 512
    x, y = etoffe(n, 0.004)
    u, v = (x * 4) % 1 - 0.5, (y * 4) % 1 - 0.5
    d = np.abs(u) + np.abs(v)
    motif = ((d < 0.42) & (d > 0.35)) | (d < 0.1)
    motif |= (((x * 16) % 1 - 0.5) ** 2 + ((y * 16) % 1 - 0.5) ** 2 < 0.05) & (d > 0.47)
    fond, clair = teintes("#22395F", "#DCE3EA")
    m = lisser(lisser(motif.astype(float), 5, 0), 5, 1)[..., None] * 0.9
    nuage = 0.06 * bruit(n, n, 61, 61)[..., None]
    return image("indigo", fond * (1 - m) + clair * m + nuage)


def pagne():
    """Pagne tissé : bandes étroites cousues bord à bord, blocs de couleur décalés d'une bande à l'autre."""
    n = 512
    y, x = np.mgrid[0:n, 0:n] / n
    terre, ocre, nuit, ecru, brun = teintes("#A8492B", "#D9992F", "#22395F", "#EFE2C8", "#3A241B")
    bande = np.floor(x * 4).astype(int)
    u, v = (x * 4) % 1, (y * 4 + 0.5 * (bande % 2)) % 1
    rang = np.floor(y * 4 + 0.5 * (bande % 2)).astype(int) % 4
    couleur = np.where(((rang + bande) % 2 == 0)[..., None], terre, ecru)
    couleur = np.where((v < 0.3)[..., None], ocre, couleur)
    couleur = np.where(((v < 0.05) | ((v > 0.25) & (v < 0.3)) | ((v > 0.62) & (v < 0.68)))[..., None], brun, couleur)
    losange = np.abs(u - 0.5) * 1.6 + np.abs(v - 0.65) * 3.2
    couleur = np.where(((losange < 0.62) & (losange > 0.3) & (v > 0.3))[..., None], nuit, couleur)
    couleur = np.where(((u < 0.03) | (u > 0.97))[..., None], brun, couleur)
    trame = 0.96 + 0.04 * np.sin(2 * np.pi * y * 128) + 0.03 * bruit(n, n, 1, 21)
    return image("pagne", couleur * trame[..., None])


def tressage():
    """Vannerie : larges brins de paille qui passent dessus, dessous."""
    n, brins = 256, 10
    y, x = np.mgrid[0:n, 0:n] / n * brins
    dessus = (np.floor(x) + np.floor(y)) % 2 > 0
    fil = np.where(dessus, np.sin(np.pi * (x % 1)), np.sin(np.pi * (y % 1))) ** 0.5
    long = np.where(dessus, np.sin(np.pi * (y % 1)), np.sin(np.pi * (x % 1))) ** 0.4
    # Creux peu marqués : des brins si fins, trop contrastés, scintillent quand on marche.
    g = 0.78 + 0.22 * fil * (0.7 + 0.3 * long) + 0.04 * np.where(dessus, bruit(n, n, 41, 1), bruit(n, n, 1, 41))
    return image("vannerie", np.stack([g, g * 0.98, g * 0.94], -1))


TISSU, RELIEF = tissage()
TEXTURES = {"tissu": TISSU, "bois": veinage(), "bogolan": bogolan(), "indigo": indigo(), "pagne": pagne(), "vannerie": tressage()}
# Côté de chaque motif, en mètres.
METRES = {"tissu": 0.2, "bogolan": 0.46, "indigo": 0.32, "pagne": 0.4, "vannerie": 0.12}
METRES_BOIS = (1.4, 0.35)


# ---------------------------------------------------------------- matières


def rvb(hexa):
    c = [int(hexa[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c] + [1]


def groupe_ombre():
    """Nom et entrée reconnus par l'export glTF pour l'ombre de contact."""
    g = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    g.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    g.nodes.new("NodeGroupInput")
    return g


GROUPE = groupe_ombre()


def matiere(nom, hexa, rugosite, genre=None, metal=0.0, lueur=0.0):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    # Les feuilles se voient des deux côtés, le reste non.
    m.use_backface_culling = not nom.startswith("feuille")
    n, liens = m.node_tree.nodes, m.node_tree.links
    p = n["Principled BSDF"]
    p.inputs["Base Color"].default_value = rvb(hexa)
    p.inputs["Roughness"].default_value = rugosite
    p.inputs["Metallic"].default_value = metal
    if lueur:
        p.inputs["Emission Color"].default_value = rvb(hexa)
        p.inputs["Emission Strength"].default_value = lueur
    m["genre"] = genre or ""
    if genre:
        uv = n.new("ShaderNodeUVMap")
        uv.uv_map = "UVMap"
        t = n.new("ShaderNodeTexImage")
        t.image = TEXTURES[genre]
        liens.new(uv.outputs[0], t.inputs[0])
        mix = n.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1
        couleurs = [e for e in mix.inputs if e.type == "RGBA"]
        liens.new(t.outputs[0], couleurs[0])
        couleurs[1].default_value = rvb(hexa)
        liens.new([s for s in mix.outputs if s.type == "RGBA"][0], p.inputs["Base Color"])
    if genre == "tissu":
        r = n.new("ShaderNodeTexImage")
        r.image = RELIEF
        liens.new(uv.outputs[0], r.inputs[0])
        nm = n.new("ShaderNodeNormalMap")
        nm.uv_map = "UVMap"
        liens.new(r.outputs[0], nm.inputs["Color"])
        liens.new(nm.outputs[0], p.inputs["Normal"])
    return m


# Bois sombres, terre cuite, paille et étoffes d'Afrique de l'Ouest ; lignes simples et fonds écrus pour la part moderne.
M = {
    "tissu": matiere("tissu", "#E4D3B4", 0.95, "tissu"),
    "passepoil": matiere("passepoil", "#7A4A2E", 0.95),
    "lin": matiere("lin", "#F3E8D2", 0.95, "tissu"),
    "bogolan": matiere("bogolan", "#FFFFFF", 0.95, "bogolan"),
    "indigo": matiere("indigo", "#FFFFFF", 0.95, "indigo"),
    "pagne": matiere("pagne", "#FFFFFF", 0.95, "pagne"),
    "terracotta": matiere("terracotta", "#B9583A", 0.95, "tissu"),
    "vannerie": matiere("vannerie", "#D9AE6C", 0.85, "vannerie"),
    "vannerieSombre": matiere("vannerieSombre", "#8A3F26", 0.85, "vannerie"),
    "bois": matiere("bois", "#8A5330", 0.5, "bois"),
    "boisClair": matiere("boisClair", "#C68F55", 0.55, "bois"),
    "boisSombre": matiere("boisSombre", "#4B2C1B", 0.5, "bois"),
    "noir": matiere("noir", "#23262A", 0.45),
    "ecran": matiere("ecran", "#0D1013", 0.18),
    "calebasse": matiere("calebasse", "#C98A3E", 0.4),
    "calebasseDedans": matiere("calebasseDedans", "#EBCF98", 0.7),
    "terre": matiere("terre", "#A9502F", 0.8),
    "terreClaire": matiere("terreClaire", "#E8D3AE", 0.85),
    "terreau": matiere("terreau", "#3B2C22", 1),
    "feuille": matiere("feuille", "#4C7A47", 0.55),
    "feuilleClaire": matiere("feuilleClaire", "#6B9A57", 0.55),
    "papier": matiere("papier", "#F3EFE6", 0.9),
    "livre": matiere("livre", "#A8492B", 0.7),
    "drap": matiere("drap", "#FCF6EA", 0.95, "tissu"),
    "abatjour": matiere("abatjour", "#FFDFA6", 0.95, lueur=0.35),
}


# ---------------------------------------------------------------- volumes


class Meuble:
    def __init__(self, nom):
        self.nom, self.parties = nom, []

    def ajouter(self, bm, mat, place=Matrix(), lisse=True, fil=None):
        """`fil` : axe des fibres du bois, dans le repère de la pièce avant sa mise en place."""
        genre = M[mat]["genre"]
        uv = bm.loops.layers.uv.new("UVMap")
        bm.normal_update()
        decalage = Vector((random.random(), random.random()))
        for f in bm.faces:
            f.smooth = lisse
            k = max(range(3), key=lambda i: abs(f.normal[i]))
            a, b = [i for i in range(3) if i != k]
            if genre == "bois" and b == fil:
                a, b = b, a
            for coin in f.loops:
                p = coin.vert.co
                if genre == "bois":
                    coin[uv].uv = (p[a] / METRES_BOIS[0] + decalage.x, p[b] / METRES_BOIS[1] + decalage.y)
                else:
                    pas = METRES.get(genre, 1)
                    coin[uv].uv = (p[a] / pas + decalage.x, p[b] / pas + decalage.y)
        bm.transform(place)
        me = bpy.data.meshes.new(self.nom)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(M[mat])
        o = bpy.data.objects.new(self.nom, me)
        scene.collection.objects.link(o)
        self.parties.append(o)

    def bloc(self, mat, centre, taille, r=0.006, rang=2, milieu=(0, 0, 0), tour=(0, 0, 0), deforme=None):
        """Boîte aux arêtes arrondies ; `deforme` gonfle ou plisse la surface."""
        # Un arrondi de 1 à 3 mm ne se voit pas, et ses triangles filiformes se dessinent mal sans carte graphique.
        vif = r <= 0.003 and not deforme
        bm = boite_vive(taille) if vif else boite_arrondie(taille, r, rang, milieu)
        if deforme:
            for v in bm.verts:
                v.co = deforme(v.co.copy())
        fil = max(range(3), key=lambda i: taille[i])
        self.ajouter(bm, mat, Matrix.Translation(centre) @ Euler(tour).to_matrix().to_4x4(), not vif, fil)

    def tube(self, mat, points, rayon, cotes=8, ferme=False):
        """Tube le long d'une ligne ; `rayon` constant, ou un rayon par point."""
        pts = [Vector(p) for p in points]
        n = len(pts)
        rayons = rayon if isinstance(rayon, list) else [rayon] * n
        bm = bmesh.new()
        anneaux = []
        ref = None
        for i, p in enumerate(pts):
            av, ap = (pts[(i - 1) % n], pts[(i + 1) % n]) if ferme else (pts[max(i - 1, 0)], pts[min(i + 1, n - 1)])
            t = (ap - av).normalized()
            ref = ref or (Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0)))
            u = (ref - t * ref.dot(t)).normalized()
            w = t.cross(u)
            ref = u
            anneaux.append([bm.verts.new(p + (u * math.cos(a) + w * math.sin(a)) * rayons[i]) for a in (2 * math.pi * k / cotes for k in range(cotes))])
        for i in range(n if ferme else n - 1):
            a, b = anneaux[i], anneaux[(i + 1) % n]
            for k in range(cotes):
                bm.faces.new((a[k], a[(k + 1) % cotes], b[(k + 1) % cotes], b[k]))
        if not ferme:
            bm.faces.new(anneaux[0][::-1])
            bm.faces.new(anneaux[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.ajouter(bm, mat, fil=2)

    def tour(self, mat, centre, profil, cotes=28):
        """Objet tourné : liste de (rayon, hauteur), de bas en haut."""
        bm = bmesh.new()
        anneaux = [[bm.verts.new((r * math.cos(2 * math.pi * k / cotes), r * math.sin(2 * math.pi * k / cotes), z)) for k in range(cotes)] for r, z in profil]
        for a, b in zip(anneaux, anneaux[1:]):
            for k in range(cotes):
                bm.faces.new((a[k], a[(k + 1) % cotes], b[(k + 1) % cotes], b[k]))
        bm.faces.new(anneaux[0][::-1])
        bm.faces.new(anneaux[-1])
        self.ajouter(bm, mat, Matrix.Translation(centre), fil=2)


def boite_vive(taille):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bm.transform(Matrix.Diagonal((*taille, 1)))
    return bm


def boite_arrondie(taille, r, rang, milieu):
    demi = [t / 2 for t in taille]
    r = min(r, *(d * 0.98 for d in demi))

    def pas(d, milieu):
        arc = [d - r + r * math.tan(math.pi / 4 * i / rang) for i in range(rang + 1)]
        plat = [(-1 + 2 * (i + 1) / (milieu + 1)) * (d - r) for i in range(milieu)]
        return [-x for x in reversed(arc)] + plat + arc

    axes = [pas(d, n) for d, n in zip(demi, milieu)]
    bm = bmesh.new()
    for k in range(3):
        a, b = [(1, 2), (2, 0), (0, 1)][k]
        for s in (-1, 1):
            grille = []
            for x in axes[a]:
                rangee = []
                for y in axes[b]:
                    p = [0, 0, 0]
                    p[k], p[a], p[b] = s * demi[k], x, y
                    coeur = Vector([max(-(d - r), min(d - r, c)) for c, d in zip(p, demi)])
                    rangee.append(bm.verts.new(coeur + (Vector(p) - coeur).normalized() * r))
                grille.append(rangee)
            for i in range(len(grille) - 1):
                for j in range(len(grille[0]) - 1):
                    q = (grille[i][j], grille[i + 1][j], grille[i + 1][j + 1], grille[i][j + 1])
                    bm.faces.new(q if s > 0 else q[::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return bm


def plis(p, graine, force):
    return force * noise.noise(Vector((p.x * 7 + graine, p.y * 7, p.z * 7)))


def coussin_plat(meuble, mat, centre, taille, bombe, tour=(0, 0, 0), graine=0.0, passepoil=True):
    """Coussin d'assise : dessus bombé, flancs tendus, couture marquée par un passepoil."""
    l, p, h = taille
    r = min(0.045, h * 0.32)

    def gonfler(v):
        u, w = 2 * v.x / l, 2 * v.y / p
        creux = max(0, 1 - u**4) * max(0, 1 - w**4)
        c = v.copy()
        c.z += math.copysign(1, v.z) * abs(2 * v.z / h) * (bombe * creux + plis(v, graine, 0.004))
        flanc = max(0, 1 - (2 * v.z / h) ** 2)
        c.x += math.copysign(0.008, v.x) * abs(u) ** 6 * flanc
        c.y += math.copysign(0.008, v.y) * abs(w) ** 6 * flanc
        return c

    meuble.bloc(mat, centre, taille, r, 3, (6, 5, 1), tour, gonfler)
    if not passepoil:
        return
    place = Matrix.Translation(centre) @ Euler(tour).to_matrix().to_4x4()
    for s in (-1, 1):
        z = s * (h / 2 - r * 0.3)
        a, b, k = l / 2 - r * 0.3, p / 2 - r * 0.3, r * 1.2
        boucle = []
        for cx, cy, a0 in ((a - k, b - k, 0), (-a + k, b - k, 90), (-a + k, -b + k, 180), (a - k, -b + k, 270)):
            boucle += [place @ Vector((cx + k * math.cos(math.radians(a0 + 30 * i)), cy + k * math.sin(math.radians(a0 + 30 * i)), z)) for i in range(4)]
        meuble.tube("passepoil", boucle, 0.0045, 5, True)


def coussin_deco(meuble, mat, centre, cote, epais, tour, graine, haut=None):
    """Coussin carré, ou oreiller avec `haut` : plat aux coutures, coins pointus, faces froissées."""
    haut = haut or cote
    n = 12
    bm = bmesh.new()
    for s in (-1, 1):
        g = []
        for i in range(n + 1):
            rang = []
            for j in range(n + 1):
                u, w = math.sin(math.pi / 2 * (2 * i / n - 1)), math.sin(math.pi / 2 * (2 * j / n - 1))
                e = (max(0, 1 - u * u) * max(0, 1 - w * w)) ** 0.42
                x = u * cote / 2 * (1 - 0.07 * (1 - w * w))
                z = w * haut / 2 * (1 - 0.07 * (1 - u * u))
                f = plis(Vector((x * 1.6, 0, z * 1.6)), graine + s, 0.012) * e
                rang.append(bm.verts.new((x, s * (epais / 2 * e + f), z)))
            g.append(rang)
        for i in range(n):
            for j in range(n):
                q = (g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1])
                bm.faces.new(q if s < 0 else q[::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    meuble.ajouter(bm, mat, Matrix.Translation(centre) @ Euler(tour).to_matrix().to_4x4())


def losange(meuble, mat, centre, l, h, epais=0.012):
    """Losange sculpté en pointe de diamant, tourné vers l'avant."""
    bm = bmesh.new()
    tour = [bm.verts.new(p) for p in ((-l / 2, 0, 0), (0, 0, -h / 2), (l / 2, 0, 0), (0, 0, h / 2))]
    pointe = bm.verts.new((0, -epais, 0))
    for i in range(4):
        bm.faces.new((tour[i], tour[(i + 1) % 4], pointe))
    meuble.ajouter(bm, mat, Matrix.Translation(centre), False, 0)


def frise(meuble, mat, centre, l, h, n, epais=0.012):
    """Rangée de losanges bout à bout."""
    x, y, z = centre
    for i in range(n):
        losange(meuble, mat, (x + l * ((i + 0.5) / n - 0.5), y, z), l / n, h, epais)


def panier(meuble, centre, rayon, penche):
    """Plateau de vannerie roulée, posé debout contre le mur : un boudin de paille en cercles, rayé de rouge."""
    n = 9
    pas = rayon / n
    for i in range(n):
        q = pas * (i + 0.5)
        mat = "vannerieSombre" if i in (2, 5, 6, 8) else "vannerie"
        cercle = []
        for k in range(22):
            a = 2 * math.pi * k / 22
            z = q * math.sin(a)
            cercle.append((centre[0] + q * math.cos(a), centre[1] + z * math.sin(penche) - 0.02 * (q / rayon) ** 2, centre[2] + z * math.cos(penche)))
        meuble.tube(mat, cercle, pas * 0.56, 5, True)


def calebasse(meuble, centre, rayon):
    """Demi-calebasse, claire dedans."""
    x, y, z = centre
    meuble.tour("calebasse", centre, [(rayon * k, rayon * h) for k, h in ((0.35, 0), (0.62, 0.08), (0.88, 0.32), (1, 0.64), (0.97, 0.66))], 26)
    meuble.tour("calebasseDedans", (x, y, z + rayon * 0.2), [(rayon * k, rayon * h) for k, h in ((0.3, 0), (0.7, 0.12), (0.955, 0.465), (0.94, 0.47), (0.66, 0.16), (0.05, 0.05))], 26)


def canari(meuble, centre, ech):
    """Jarre de terre cuite à col étroit, ceinturée d'engobe clair."""
    x, y, z = centre
    meuble.tour("terre", centre, [(ech * k, ech * h) for k, h in ((0.4, 0), (0.72, 0.25), (0.95, 0.7), (1, 1.0), (0.9, 1.4), (0.6, 1.8), (0.38, 2.0), (0.36, 2.2), (0.48, 2.4), (0.42, 2.39), (0.3, 2.15))], 28)
    for h, k in ((0.86, 0.985), (1.14, 0.985)):
        meuble.tour("terreClaire", (x, y, z + ech * h), [(ech * k, 0), (ech * (k + 0.025), ech * 0.03), (ech * (k + 0.025), ech * 0.07), (ech * k, ech * 0.1)], 28)


# ---------------------------------------------------------------- meubles


def canape():
    m = Meuble("canape")
    l, p = 2.2, 0.9
    bras, dos = 0.17, 0.2
    for x in (-1, 1):
        for y in (-1, 1):
            m.tube("boisSombre", [(x * (l / 2 - 0.13), y * (p / 2 - 0.1), 0.14), (x * (l / 2 - 0.1), y * (p / 2 - 0.07), 0)], [0.024, 0.014], 12)
    m.bloc("tissu", (0, 0, 0.21), (l - 0.03, p - 0.05, 0.15), 0.03, 3)
    for s in (-1, 1):
        def galbe(v):
            c = v.copy()
            c.x += 0.012 * math.copysign(1, v.x) * max(0, 1 - (2 * v.z / 0.44) ** 2)
            c.z += plis(v, s * 3, 0.003)
            return c
        m.bloc("tissu", (s * (l / 2 - bras / 2 - 0.012), -0.005, 0.36), (bras, p - 0.02, 0.44), 0.06, 3, (1, 5, 3), deforme=galbe)
    m.bloc("tissu", (0, p / 2 - dos / 2, 0.43), (l - 2 * bras, dos - 0.01, 0.6), 0.05, 3)
    # Pagne jeté sur l'accoudoir.
    m.bloc("pagne", (l / 2 - bras / 2 - 0.012, -0.06, 0.42), (bras + 0.012, 0.42, 0.334), 0.062, 3, (1, 5, 3), deforme=lambda v: Vector((v.x + 0.012 * math.copysign(1, v.x) * max(0, 1 - (2 * (v.z + 0.06) / 0.44) ** 2), v.y, v.z + plis(v, 3, 0.003))))
    place = (l - 2 * bras - 0.03) / 3
    for i in (-1, 0, 1):
        x = i * place
        coussin_plat(m, "tissu", (x, -0.115, 0.37), (place - 0.008, p - 0.24, 0.17), 0.022, graine=i * 5.0)
        coussin_plat(m, "tissu", (x, 0.165, 0.615), (place - 0.012, 0.37, 0.17), 0.035, (math.radians(-76), 0, 0), i * 5.0 + 2)
    coussin_deco(m, "bogolan", (-0.68, -0.05, 0.64), 0.44, 0.16, (math.radians(-15), math.radians(5), math.radians(14)), 1.0)
    coussin_deco(m, "terracotta", (-0.34, -0.09, 0.61), 0.36, 0.14, (math.radians(-17), math.radians(-4), math.radians(-6)), 5.0)
    coussin_deco(m, "indigo", (0.68, -0.045, 0.63), 0.42, 0.15, (math.radians(-15), math.radians(-6), math.radians(-16)), 9.0)
    return m


def fauteuil():
    """Châssis en bois apparent, deux gros coussins."""
    m = Meuble("fauteuil")
    l, p = 0.8, 0.8
    for s in (-1, 1):
        x = s * (l / 2 - 0.035)
        m.tube("bois", [(x, -p / 2 + 0.06, 0), (x, -p / 2 + 0.1, 0.3), (x, -p / 2 + 0.11, 0.52)], [0.015, 0.022, 0.018], 12)
        m.tube("bois", [(x, p / 2 - 0.03, 0), (x, p / 2 - 0.12, 0.3), (x, p / 2 - 0.13, 0.52)], [0.015, 0.022, 0.018], 12)
        m.bloc("bois", (x, -0.005, 0.56), (0.066, p - 0.1, 0.028), 0.012, 2, (0, 6, 0), deforme=lambda v: Vector((v.x, v.y, v.z - 0.35 * v.y**2)))
        m.bloc("bois", (x, -0.005, 0.27), (0.028, p - 0.2, 0.05), 0.008)
    for y in (-0.28, 0.25):
        m.bloc("bois", (0, y, 0.265), (l - 0.09, 0.03, 0.05), 0.008)
    for i in range(5):
        a = i / 4
        m.bloc("bois", (0, 0.27 + 0.085 * a, 0.36 + 0.36 * a), (l - 0.1, 0.016, 0.045), 0.006, tour=(math.radians(-13), 0, 0))
    for s in (-1, 1):
        m.tube("bois", [(s * (l / 2 - 0.06), 0.255, 0.26), (s * (l / 2 - 0.06), 0.35, 0.72)], 0.014, 10)
    coussin_plat(m, "lin", (0, -0.055, 0.365), (l - 0.12, 0.64, 0.15), 0.02, (math.radians(3), 0, 0), 4.0, False)
    coussin_plat(m, "bogolan", (0, 0.205, 0.6), (l - 0.13, 0.42, 0.14), 0.03, (math.radians(-77), 0, 0), 8.0, False)
    return m


def table_basse():
    m = Meuble("table-basse")
    l, p, h = 1.1, 0.6, 0.4

    def plateau(mat, z, ech, epais):
        n, bm = 56, bmesh.new()
        profil = [(0.965, -epais / 2), (0.99, -epais / 4), (1, epais / 6), (0.993, epais / 2 - 0.002), (0.985, epais / 2)]
        rangs = []
        for k, dz in profil:
            r = []
            for i in range(n):
                t = 2 * math.pi * i / n
                c, s = math.cos(t), math.sin(t)
                r.append(bm.verts.new((math.copysign(abs(c) ** 0.72, c) * l / 2 * ech * k, math.copysign(abs(s) ** 0.72, s) * p / 2 * ech * k, dz)))
            rangs.append(r)
        for a, b in zip(rangs, rangs[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        haut, bas = bm.faces.new(rangs[-1]), bm.faces.new(rangs[0][::-1])
        m.ajouter(bm, mat, Matrix.Translation((0, 0, z)), fil=0)

    plateau("bois", h - 0.016, 1, 0.032)
    # Deux tambours sculptés, cerclés de corde, portent le plateau.
    for x in (-0.27, 0.27):
        m.tour("boisSombre", (x, 0, 0), [(0.135, 0), (0.142, 0.012), (0.138, 0.05), (0.095, 0.13), (0.078, 0.18), (0.095, 0.23), (0.142, 0.31), (0.146, 0.35), (0.14, h - 0.03)], 28)
        for z, q in ((0.168, 0.086), (0.186, 0.084), (0.05, 0.14), (0.315, 0.146)):
            m.tour("vannerie", (x, 0, z), [(q - 0.006, -0.009), (q + 0.004, -0.005), (q + 0.004, 0.005), (q - 0.006, 0.009)], 28)
    m.bloc("livre", (-0.24, 0.06, h + 0.014), (0.27, 0.2, 0.028), 0.003, 1, tour=(0, 0, 0.25))
    m.bloc("papier", (-0.235, 0.065, h + 0.039), (0.23, 0.17, 0.022), 0.003, 1, tour=(0, 0, 0.05))
    calebasse(m, (0.2, -0.05, h), 0.115)
    calebasse(m, (0.37, 0.09, h), 0.07)
    return m


def television():
    m = Meuble("television")
    l, p = 1.8, 0.4
    bas, haut = 0.13, 0.44
    m.bloc("bois", (0, 0.005, (bas + haut) / 2), (l, p - 0.03, haut - bas), 0.008)
    for x in (-1, 1):
        for y in (-1, 1):
            m.tube("noir", [(x * (l / 2 - 0.16), y * 0.13, bas), (x * (l / 2 - 0.12), y * 0.155, 0)], [0.016, 0.01], 10)
    # Façade : deux portes à lames et une niche au milieu.
    z, hauteur = (bas + haut) / 2, haut - bas - 0.05
    m.bloc("noir", (0, -p / 2 + 0.019, z), (0.52, 0.006, hauteur), 0.002, 1)
    for s in (-1, 1):
        m.bloc("boisSombre", (s * 0.578, -p / 2 + 0.018, z), (0.6, 0.012, hauteur), 0.002, 1)
        for i in (-1, 1):
            frise(m, "boisClair", (s * 0.578, -p / 2 + 0.012, z + i * hauteur / 4), 0.576, hauteur / 2 - 0.012, 6)
    m.bloc("noir", (0, -p / 2 + 0.05, z - 0.02), (0.4, 0.1, 0.05), 0.006)
    # Écran fin sur deux pieds.
    ecran_l, ecran_h = 1.4, 0.79
    y, zc = 0.06, haut + 0.07 + ecran_h / 2
    m.bloc("noir", (0, y, zc), (ecran_l, 0.028, ecran_h), 0.006)
    m.bloc("ecran", (0, y - 0.0145, zc + 0.004), (ecran_l - 0.016, 0.003, ecran_h - 0.024), 0.001, 1)
    for s in (-1, 1):
        m.tube("noir", [(s * 0.5, y - 0.1, haut + 0.006), (s * 0.5, y, haut + 0.075), (s * 0.5, y + 0.09, haut + 0.006)], 0.007, 8)
    canari(m, (0.8, 0.0, haut), 0.085)
    m.bloc("livre", (-0.78, -0.03, haut + 0.015), (0.15, 0.21, 0.03), 0.003, 1)
    m.bloc("papier", (-0.78, -0.03, haut + 0.041), (0.13, 0.18, 0.022), 0.003, 1, tour=(0, 0, 0.12))
    return m


def plante():
    m = Meuble("plante")
    # Panier roulé, rayé de rouge.
    panse = [(0.115, 0), (0.15, 0.05), (0.165, 0.1), (0.172, 0.15), (0.17, 0.2), (0.162, 0.25), (0.152, 0.3), (0.156, 0.325)]
    for i, (bas, haut) in enumerate(zip(panse, panse[1:])):
        m.tour("vannerieSombre" if i in (2, 4) else "vannerie", (0, 0, 0), [bas, ((bas[0] + haut[0]) / 2 + 0.005, (bas[1] + haut[1]) / 2), haut], 32)
    m.tour("terreau", (0, 0, 0.28), [(0.13, 0), (0.139, 0.012), (0.06, 0.022)], 20)
    tiges = [((0.02, 0.01), (0.05, 0.03), 1.16), ((-0.03, 0.02), (-0.07, 0.02), 0.95), ((0.0, -0.03), (-0.01, -0.07), 0.8)]
    for t, (pied, tete, haut) in enumerate(tiges):
        chemin = [Vector((pied[0] + (tete[0] - pied[0]) * a**1.5, pied[1] + (tete[1] - pied[1]) * a**1.5, 0.29 + (haut - 0.29) * a)) for a in (i / 7 for i in range(8))]
        m.tube("boisSombre", chemin, [0.012 - 0.0012 * i for i in range(8)], 7)
        n = 15 - 3 * t
        for i in range(n):
            a = 0.28 + 0.72 * i / (n - 1)
            j = min(int(a * 7), 6)
            base = chemin[j].lerp(chemin[j + 1], a * 7 - j)
            feuille(m, base, i * 2.4 + t * 1.1, math.radians(18 + 50 * a), 0.23 - 0.05 * a)
    return m


def feuille(m, base, cap, montee, longueur):
    """Limbe large, plié sur sa nervure, qui retombe au bout. Ramené vers la tige s'il sort de l'emprise."""
    n, bm, rangs = 6, bmesh.new(), []
    dehors, cote = Vector((math.cos(cap), math.sin(cap), 0)), Vector((-math.sin(cap), math.cos(cap), 0))
    p, angle = base.copy(), montee
    for i in range(n + 1):
        a = i / n
        large = longueur * 0.33 * math.sin(math.pi * min(1, 0.06 + 0.94 * a) ** 0.8) ** 0.75 if a < 1 else 0.001
        creux = Vector((0, 0, 0.28 * large))
        rang = [p + cote * large + creux, p + cote * large * 0.5 + creux * 0.3, p.copy(), p - cote * large * 0.5 + creux * 0.3, p - cote * large + creux]
        for v in rang:
            d = math.hypot(v.x, v.y)
            if d > 0.2:
                v.x, v.y = v.x * (0.2 + (d - 0.2) * 0.25) / d, v.y * (0.2 + (d - 0.2) * 0.25) / d
        rangs.append([bm.verts.new(v) for v in rang])
        p = p + (dehors * math.cos(angle) + Vector((0, 0, math.sin(angle)))) * longueur / n
        angle -= math.radians(17)
    for a, b in zip(rangs, rangs[1:]):
        for k in range(4):
            bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
    m.ajouter(bm, random.choice(["feuille", "feuille", "feuilleClaire"]))


def lit(nom, l, p, h):
    m = Meuble(nom)
    tete = p / 2 - 0.045
    for x in (-1, 1):
        for y in (-1, 1):
            m.tube("bois", [(x * (l / 2 - 0.1), y * (p / 2 - 0.12), 0.17), (x * (l / 2 - 0.08), y * (p / 2 - 0.1), 0)], [0.028, 0.018], 12)
    m.bloc("bois", (0, -0.03, 0.22), (l - 0.05, p - 0.07, 0.12), 0.012)
    m.bloc("drap", (0, 0, 0.375), (l - 0.13, p - 0.16, 0.23), 0.05, 2)
    # Tête de lit : panneaux de paille tressée sous une traverse sculptée.
    m.bloc("bois", (0, p / 2 - 0.012, h / 2), (l - 0.02, 0.02, h - 0.02), 0.006)
    n = 3 if l > 1.2 else 2
    for i in range(n + 1):
        m.bloc("bois", ((l - 0.06) * (i / n - 0.5), tete, h / 2), (0.06, 0.06, h), 0.012)
    for i in range(n):
        m.bloc("vannerie", ((l - 0.06) * ((i + 0.5) / n - 0.5), tete, 0.27 + (h - 0.45) / 2), ((l - 0.06) / n - 0.06, 0.03, h - 0.43), 0.002, 1)
    m.bloc("bois", (0, tete, h - 0.09), (l - 0.02, 0.05, 0.16), 0.012)
    frise(m, "boisClair", (0, tete - 0.025, h - 0.09), l - 0.16, 0.1, round(l / 0.13))

    def tombe(ecart):
        """Couette et plaid suivent les mêmes plis : l'un reste toujours au-dessus de l'autre."""

        def plier(v):
            x, y = v.x, v.y
            grand = noise.noise(Vector((x * 2.1 + 3, y * 2.4, 0.5)))
            fin = noise.noise(Vector((x * 7 + y * 3, y * 5 - x * 2, 4.2)))
            c = v.copy()
            if v.z > 0:
                bord = max(0, 1 - (2 * x / l) ** 6)
                c.z += bord * (0.016 * grand + 0.009 * fin + 0.012)
            bas = min(1, max(0, (0.1 - v.z) / 0.24))
            onde = bas * 0.011 * (1 + math.sin(y * 17 + 5 * noise.noise(Vector((y * 2, 1, 1)))))
            c.x -= math.copysign(onde, x) * (abs(x) > l / 2 - 0.07 - ecart)
            if y < 0:
                pied = bas * 0.011 * (1 + math.sin(x * 15 + 5 * noise.noise(Vector((x * 2, 7, 1)))))
                c.y += pied * (abs(y - milieu_y) > longueur / 2 - 0.07)
            return c

        return plier

    def couche(mat, y0, y1, ecart):
        """Un tissu posé sur le lit, de y0 (pied) à y1 (tête)."""
        taille = (l - 0.03 + 2 * ecart, y1 - y0, 0.29 + ecart)
        bm = boite_arrondie(taille, 0.055, 3, (round(l * 12), max(4, round((y1 - y0) * 12)), 3))
        centre = Vector((0, (y0 + y1) / 2, 0.4 + ecart / 2))
        plier = tombe(ecart)
        # Le dessous ne se voit jamais.
        bm.normal_update()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.5], context="FACES")
        for v in bm.verts:
            ici = Vector((v.co.x, v.co.y + centre.y, v.co.z))
            v.co = plier(ici) - Vector((0, centre.y, 0))
        m.ajouter(bm, mat, Matrix.Translation(centre))

    pied, haut = -p / 2 + 0.012, p / 2 - 0.68
    longueur, milieu_y = haut - pied, (haut + pied) / 2
    couche("lin", pied, haut, 0)
    couche("drap", haut - 0.3, haut + 0.03, 0.006)
    couche("pagne", pied + 0.2, pied + 0.8, 0.006)

    places = [-l / 4, l / 4] if l > 1.2 else [0]
    large = min(0.66, l * 0.44) if l > 1.2 else 0.66
    for i, x in enumerate(places):
        coussin_deco(m, "drap", (x, p / 2 - 0.3, 0.6), large, 0.19, (math.radians(-58), 0, math.radians(2 - 4 * i)), 3.0 + i * 4, 0.44)
    if l > 1.2:
        coussin_deco(m, "bogolan", (0.03, p / 2 - 0.47, 0.67), 0.4, 0.15, (math.radians(-38), 0, math.radians(5)), 14.0, 0.32)
    else:
        coussin_deco(m, "bogolan", (-0.05, p / 2 - 0.47, 0.67), 0.36, 0.14, (math.radians(-38), 0, math.radians(-7)), 14.0, 0.3)
    return m


def chevet():
    m = Meuble("chevet")
    l, p, h = 0.45, 0.4, 0.5
    for x in (-1, 1):
        for y in (-1, 1):
            m.tube("bois", [(x * (l / 2 - 0.05), y * (p / 2 - 0.05), 0.17), (x * (l / 2 - 0.03), y * (p / 2 - 0.035), 0)], [0.018, 0.012], 10)
    ep = 0.02
    for z in (0.16 + ep / 2, 0.31, h - ep / 2):
        m.bloc("bois", (0, 0, z), (l, p - 0.01, ep), 0.005)
    for x in (-1, 1):
        m.bloc("bois", (x * (l / 2 - ep / 2), 0, 0.33), (ep, p - 0.012, 0.3), 0.004)
    m.bloc("bois", (0, p / 2 - 0.014, 0.33), (l - 0.02, 0.012, 0.32), 0.003, 1)
    m.bloc("boisSombre", (0, -p / 2 + 0.024, 0.4), (l - 2 * ep - 0.008, 0.02, 0.15), 0.004)
    frise(m, "boisClair", (0, -p / 2 + 0.014, 0.4), l - 2 * ep - 0.04, 0.11, 4, 0.01)
    m.bloc("livre", (0.03, -0.02, 0.334), (0.22, 0.16, 0.026), 0.003, 1, tour=(0, 0, 0.2))
    # Lampe : pied en terre cuite, abat-jour de raphia.
    m.tour("terre", (-0.04, 0.05, h), [(0.05, 0), (0.062, 0.02), (0.07, 0.06), (0.052, 0.11), (0.02, 0.14), (0.012, 0.18)], 24)
    m.tour("abatjour", (-0.04, 0.05, h + 0.16), [(0.108, 0), (0.111, 0.002), (0.083, 0.17), (0.079, 0.172)], 32)
    return m


def armoire(nom, l):
    m = Meuble(nom)
    p, h = 0.6, 2.15
    portes = round(l / 0.5)
    m.bloc("noir", (0, 0.03, 0.035), (l - 0.06, p - 0.1, 0.07), 0.004, 1)
    m.bloc("bois", (0, 0.012, 0.07 + (h - 0.07) / 2), (l, p - 0.03, h - 0.07), 0.006)
    m.bloc("noir", (0, -p / 2 + 0.026, 0.09 + (h - 0.13) / 2), (l - 0.036, 0.006, h - 0.125), 0.001, 1)
    pas = (l - 0.04) / portes
    for i in range(portes):
        x = -l / 2 + 0.02 + pas * (i + 0.5)
        z, haut = 0.09 + (h - 0.13) / 2, h - 0.135
        cadre, y = 0.05, -p / 2 + 0.016
        # Porte à cadre : paille tressée, et une traverse sculptée à hauteur de main.
        m.bloc("vannerie", (x, y + 0.005, z), (pas - 0.02, 0.014, haut - 0.02), 0.002, 1)
        m.bloc("bois", (x, y + 0.002, z - haut * 0.12), (pas - 2 * cadre, 0.02, 0.15), 0.002, 1)
        frise(m, "boisClair", (x, y - 0.008, z - haut * 0.12), pas - 2 * cadre - 0.02, 0.11, 3)
        for s in (-1, 1):
            m.bloc("bois", (x + s * (pas / 2 - cadre / 2 - 0.002), y, z), (cadre, 0.024, haut), 0.004, 1)
            m.bloc("bois", (x, y, z + s * (haut / 2 - cadre / 2)), (pas - 2 * cadre, 0.024, cadre), 0.004, 1)
        cote = 1 if i % 2 == 0 else -1
        if portes % 2 and i == portes - 1:
            cote = -1
        px = x + cote * (pas / 2 - 0.028)
        m.bloc("noir", (px, y - 0.0115, 1.2), (0.014, 0.018, 0.26), 0.005)
    return m


def commode():
    m = Meuble("commode")
    l, p, h = 1.2, 0.45, 0.8
    bas = 0.15
    for x in (-1, 1):
        for y in (-1, 1):
            m.tube("bois", [(x * (l / 2 - 0.09), y * (p / 2 - 0.08), bas + 0.01), (x * (l / 2 - 0.05), y * (p / 2 - 0.05), 0)], [0.022, 0.013], 12)
    m.bloc("bois", (0, 0.008, (bas + h) / 2), (l, p - 0.03, h - bas), 0.008)
    m.bloc("noir", (0, -p / 2 + 0.0225, (bas + h) / 2), (l - 0.05, 0.004, h - bas - 0.05), 0.001, 1)
    hauteur = (h - bas - 0.056) / 3
    for i in range(3):
        for s in (-1, 1):
            large = (l - 0.056) / 2
            x, z = s * large / 2, bas + 0.028 + hauteur * (i + 0.5)
            m.bloc("bois", (x, -p / 2 + 0.014, z), (large - 0.008, 0.02, hauteur - 0.008), 0.005)
            frise(m, "boisClair", (x, -p / 2 + 0.004, z), large - 0.05, hauteur - 0.06, 7, 0.01)
    canari(m, (0.42, 0.02, h), 0.095)
    panier(m, (-0.02, 0.17, h + 0.165), 0.16, math.radians(12))
    m.bloc("livre", (-0.36, 0.0, h + 0.015), (0.25, 0.18, 0.03), 0.003, 1, tour=(0, 0, 0.12))
    m.bloc("papier", (-0.36, 0.0, h + 0.041), (0.21, 0.15, 0.022), 0.003, 1, tour=(0, 0, -0.08))
    calebasse(m, (0.14, -0.08, h), 0.075)
    return m


def chaise(m, x, y, dos):
    """Chaise en bois à assise en tissu. `dos` : côté du dossier, 1 vers +y, -1 vers -y."""

    def place(px, py, pz):
        return (x + dos * px, y + dos * py, pz)

    demi_tour = 0 if dos > 0 else math.pi
    for s in (-1, 1):
        m.tube("bois", [place(s * 0.175, -0.165, 0.43), place(s * 0.19, -0.18, 0)], [0.018, 0.012], 8)
        # Le pied arrière monte jusqu'en haut du dossier, un peu penché.
        m.tube("bois", [place(s * 0.19, 0.2, 0), place(s * 0.18, 0.175, 0.43), place(s * 0.18, 0.235, 0.86)], [0.012, 0.018, 0.013], 8)
    m.bloc("bois", place(0, 0, 0.415), (0.36, 0.34, 0.04), 0.006, 1)
    m.bloc("terracotta", place(0, -0.02, 0.458), (0.43, 0.36, 0.05), 0.022, 2, (2, 2, 0), deforme=lambda v: Vector((v.x, v.y, v.z + 0.012 * (v.z > 0) * (1 - (v.x / 0.215) ** 2) * (1 - (v.y / 0.18) ** 2))))
    for z, py, large, haut, creux in ((0.8, 0.228, 0.39, 0.11, 0.03), (0.64, 0.206, 0.36, 0.045, 0.022)):
        m.bloc("bois", place(0, py, z), (large, 0.02, haut), 0.007, 1, (5, 0, 0), (math.radians(-8), 0, demi_tour), lambda v, a=large / 2, c=creux: Vector((v.x, v.y + c * (1 - (v.x / a) ** 2), v.z)))


def table_repas(nom, l, plateau, par_cote):
    """Table et ses chaises : 50 cm de plus que le plateau de chaque côté, comme dans meubles.ts."""
    m = Meuble(nom)
    h = 0.76
    m.bloc("bois", (0, 0, h - 0.0175), (l, plateau, 0.035), 0.012)
    for s in (-1, 1):
        m.bloc("bois", (0, s * (plateau / 2 - 0.1), h - 0.07), (l - 0.22, 0.022, 0.07), 0.004, 1)
        m.bloc("bois", (s * (l / 2 - 0.1), 0, h - 0.07), (0.022, plateau - 0.22, 0.07), 0.004, 1)
        for y in (-1, 1):
            m.tube("bois", [(s * (l / 2 - 0.1), y * (plateau / 2 - 0.1), h - 0.03), (s * (l / 2 - 0.06), y * (plateau / 2 - 0.06), 0)], [0.032, 0.018], 12)
    m.bloc("pagne", (0, 0, h + 0.0015), (l - 0.4, 0.34, 0.003), 0.001, 1)
    calebasse(m, (0, 0, h + 0.003), 0.135)
    for i in range(par_cote):
        x = (i - (par_cote - 1) / 2) * l / par_cote
        for s in (-1, 1):
            chaise(m, x, s * (plateau / 2 + 0.18), s)
    return m


GROUPES = {
    "salon": (canape, fauteuil, table_basse, television, plante),
    "repas": (lambda: table_repas("table-6", 2.0, 0.9, 3), lambda: table_repas("table-4", 1.3, 0.8, 2)),
    "chambre": (
        lambda: lit("lit", 1.6, 2.05, 1.05),
        lambda: lit("lit-simple", 0.9, 1.95, 0.95),
        chevet,
        lambda: armoire("armoire-4", 2.0),
        lambda: armoire("armoire-3", 1.5),
        lambda: armoire("armoire-2", 1.0),
        commode,
    ),
}


# ---------------------------------------------------------------- ombres de contact et export


def assembler(meuble):
    bpy.ops.object.select_all(action="DESELECT")
    for o in meuble.parties:
        o.select_set(True)
    objet = meuble.parties[0]
    bpy.context.view_layer.objects.active = objet
    bpy.ops.object.join()
    objet.name = objet.data.name = meuble.nom
    # Chaque meuble a ses matières : l'ombre de contact est propre à chacun.
    for f in objet.material_slots:
        f.material = f.material.copy()
        f.material.name = f"{meuble.nom}/{f.material.name.split('.')[0]}"
    objet.data.uv_layers.new(name="Ombre")
    objet.data.uv_layers["Ombre"].active = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    # Sans correction d'aspect : elle suivrait la texture du bois et écraserait tout dans une bande.
    bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.003, correct_aspect=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, margin=0.003)
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.empty(len(objet.data.loops) * 2, dtype=np.float32)
    objet.data.uv_layers["Ombre"].uv.foreach_get("vector", uv)
    etendue = np.ptp(uv.reshape(-1, 2), axis=0)
    assert etendue.min() > 0.6, f"{meuble.nom} : ombres tassées dans un coin de l'image {etendue}"
    return objet


def cuire_ombre(objet, autres):
    im = bpy.data.images.new(f"{objet.name}_ombre", TAILLE_OMBRE, TAILLE_OMBRE, alpha=False)
    im.colorspace_settings.name = "Non-Color"
    for o in autres:
        o.hide_render = o is not objet
    noeuds = []
    for f in objet.material_slots:
        n = f.material.node_tree.nodes
        t = n.new("ShaderNodeTexImage")
        t.image = im
        n.active = t
        noeuds.append((f.material, t))
    bpy.ops.object.select_all(action="DESELECT")
    objet.select_set(True)
    bpy.context.view_layer.objects.active = objet
    bpy.ops.object.bake(type="AO", margin=6)
    # Ombre adoucie : à pleine force, les tissus blancs virent au gris.
    px = np.empty(TAILLE_OMBRE * TAILLE_OMBRE * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    im.pixels.foreach_set(1 - (1 - px) * FORCE_OMBRE)
    im.pack()
    for mat, t in noeuds:
        n, liens = mat.node_tree.nodes, mat.node_tree.links
        uv = n.new("ShaderNodeUVMap")
        uv.uv_map = "Ombre"
        liens.new(uv.outputs[0], t.inputs[0])
        g = n.new("ShaderNodeGroup")
        g.node_tree = GROUPE
        liens.new(t.outputs[0], g.inputs["Occlusion"])


objets = [assembler(f()) for f in GROUPES[PIECE]]

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 64
scene.world = bpy.data.worlds.new("Monde")
scene.world.light_settings.distance = 0.45
sol = bpy.data.meshes.new("sol")
sol.from_pydata([(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], [], [(0, 1, 2, 3)])
sol = bpy.data.objects.new("sol", sol)
scene.collection.objects.link(sol)
for o in objets:
    cuire_ombre(o, objets)
    o.data.uv_layers.active_index = 0

for o in objets:
    b = [Vector(c) for c in o.bound_box]
    dims = [(min(v[i] for v in b), max(v[i] for v in b)) for i in range(3)]
    o.data.calc_loop_triangles()
    print("MEUBLE", o.name, " ".join(f"{a:.3f}/{z:.3f}" for a, z in dims), "triangles", len(o.data.loop_triangles))

bpy.ops.object.select_all(action="DESELECT")
for o in objets:
    o.hide_render = False
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=SORTIE, export_format="GLB", use_selection=True, export_image_format="WEBP", export_image_quality=75, export_meshopt_compression_enable=True, export_extras=False, export_animations=False)
