"use client";

import { useEffect, useMemo, useState, type ReactNode, type SVGProps } from "react";
import type { Escalier, ImageFond, Mur, Niveau, Point } from "@/lib/plan-vectoriel/types";
import type { PorteEntree } from "@/lib/plan-vectoriel/entree";
import { decouperMur, emprise, prolongements, rectangleTroncon, type Baie } from "@/lib/plan-vectoriel/decoupe";
import { ajoute, distance, mul, normaleGauche, pointEtiquette, sous, unitaire, vectoriel } from "@/lib/plan-vectoriel/geometrie";
import { COULEUR_PLAN, LIBELLE_TYPE } from "@/lib/plan-vectoriel/types-espace";

const fmt = (v: number, d = 2) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const pts = (poly: Point[]) => poly.map((p) => `${p.x},${p.y}`).join(" ");

// Le dessin est en mètres, mais Chrome rend mal un texte SVG de moins d'un pixel :
// le texte est donc écrit en centimètres puis réduit.
const K = 100;
function Texte({
  x,
  y,
  taille,
  rotation,
  children,
  ...props
}: { x: number; y: number; taille: number; rotation?: number; children: ReactNode } & Omit<SVGProps<SVGTextElement>, "x" | "y">) {
  const tourne = rotation ? ` rotate(${rotation} ${x * K} ${y * K})` : "";
  return (
    <text x={x * K} y={y * K} fontSize={taille * K} transform={`scale(${1 / K})${tourne}`} {...props}>
      {children}
    </text>
  );
}

function useTailleImage(url?: string): { l: number; h: number } | null {
  const [taille, setTaille] = useState<{ url: string; l: number; h: number } | null>(null);
  useEffect(() => {
    if (!url) return;
    let actif = true;
    const img = new Image();
    img.onload = () => {
      if (actif) setTaille({ url, l: img.naturalWidth, h: img.naturalHeight });
    };
    img.src = url;
    return () => {
      actif = false;
    };
  }, [url]);
  return taille && taille.url === url ? taille : null;
}

function Fond({ image, opacite }: { image: ImageFond; opacite: number }) {
  const taille = useTailleImage(image.url);
  if (!taille) return null;
  // Comme openPlan3D : image centrée sur `centre`, `metresParPixel` m par pixel, tournée autour de son centre.
  return (
    <image
      href={image.url}
      x={-taille.l / 2}
      y={-taille.h / 2}
      width={taille.l}
      height={taille.h}
      preserveAspectRatio="none"
      opacity={opacite}
      transform={`translate(${image.centre.x} ${image.centre.y}) rotate(${image.rotationDeg}) scale(${image.metresParPixel})`}
    />
  );
}

function Menuiserie2D({ mur, baie }: { mur: Mur; baie: Baie }) {
  const u = unitaire(sous(mur.b, mur.a));
  const n = normaleGauche(u);
  const o = baie.ouverture;
  const largeur = baie.fin - baie.debut;
  const t = mur.epaisseurM;

  if (o.nature === "fenetre") {
    const rect = rectangleTroncon(mur, baie.debut, baie.fin);
    const ligne = (decalage: number) => {
      const p0 = ajoute(ajoute(mur.a, mul(u, baie.debut)), mul(n, decalage));
      const p1 = ajoute(ajoute(mur.a, mul(u, baie.fin)), mul(n, decalage));
      return <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#2563eb" strokeWidth={0.015} />;
    };
    return (
      <g>
        <title>{`Fenêtre ${fmt(largeur)} m · allège ${fmt(o.allegeM)} m`}</title>
        <polygon points={pts(rect)} fill="#ffffff" stroke="#1f2328" strokeWidth={0.015} />
        {ligne(t / 6)}
        {ligne(-t / 6)}
      </g>
    );
  }

  if (o.nature === "passage") {
    const ligne = (cote: number) => {
      const p0 = ajoute(ajoute(mur.a, mul(u, baie.debut)), mul(n, (cote * t) / 2));
      const p1 = ajoute(ajoute(mur.a, mul(u, baie.fin)), mul(n, (cote * t) / 2));
      return <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#6b7280" strokeWidth={0.012} strokeDasharray="0.06 0.05" />;
    };
    return (
      <g>
        <title>{`Passage ${fmt(largeur)} m`}</title>
        {ligne(1)}
        {ligne(-1)}
      </g>
    );
  }

  // Porte : un ou deux battants, avec leur arc d'ouverture.
  const cote = o.battantCote === "droite" ? -1 : 1;
  const face = mul(n, (cote * t) / 2);
  const battant = (charniereS: number, sensFermeture: number, longueur: number, k: number) => {
    const h = ajoute(ajoute(mur.a, mul(u, charniereS)), face);
    const ouvert = ajoute(h, mul(n, cote * longueur));
    const ferme = ajoute(h, mul(u, sensFermeture * longueur));
    const balayage = vectoriel(sous(ouvert, h), sous(ferme, h)) > 0 ? 1 : 0;
    return (
      <g key={k}>
        <line x1={h.x} y1={h.y} x2={ouvert.x} y2={ouvert.y} stroke="#1f2328" strokeWidth={0.02} />
        <path
          d={`M ${ouvert.x} ${ouvert.y} A ${longueur} ${longueur} 0 0 ${balayage} ${ferme.x} ${ferme.y}`}
          fill="none"
          stroke="#6b7280"
          strokeWidth={0.01}
        />
      </g>
    );
  };
  const glissante = o.variante === "sliding" || o.variante === "pocket" || o.variante === "garage";
  return (
    <g>
      <title>{`Porte ${o.variante} ${fmt(largeur)} m`}</title>
      {glissante ? (
        <polygon points={pts(rectangleTroncon({ ...mur, epaisseurM: t / 3 }, baie.debut, baie.fin))} fill="#d6d3d1" stroke="#1f2328" strokeWidth={0.012} />
      ) : o.variante === "double" || o.variante === "french" ? (
        [battant(baie.debut, 1, largeur / 2, 0), battant(baie.fin, -1, largeur / 2, 1)]
      ) : o.charniere === "b" ? (
        battant(baie.fin, -1, largeur, 0)
      ) : (
        battant(baie.debut, 1, largeur, 0)
      )}
    </g>
  );
}

function Escalier2D({ escalier, tremieSeule }: { escalier: Escalier; tremieSeule?: boolean }) {
  if (tremieSeule) {
    return (
      <polygon points={pts(escalier.emprise)} fill="none" stroke="#9ca3af" strokeWidth={0.02} strokeDasharray="0.12 0.08">
        <title>Trémie de l&apos;escalier du niveau inférieur</title>
      </polygon>
    );
  }
  return (
    <g>
      <title>{`Escalier ${escalier.forme} · ${escalier.nbContreMarches} marches · ${fmt(escalier.hauteurM)} m`}</title>
      <polygon points={pts(escalier.emprise)} fill="#f5f3ee" stroke="#57534e" strokeWidth={0.015} />
      {escalier.paliers.map((p, i) => (
        <polygon key={`p${i}`} points={pts(p.contour)} fill="#ece8df" stroke="#57534e" strokeWidth={0.012} />
      ))}
      {escalier.volees.map((v, i) => {
        const giron = v.longueurM / v.contreMarches;
        const perp = mul(normaleGauche(v.direction), v.largeurM / 2);
        const marches = Array.from({ length: v.contreMarches - 1 }, (_, k) => {
          const c = ajoute(v.depart, mul(v.direction, giron * (k + 1)));
          const p0 = ajoute(c, perp);
          const p1 = sous(c, perp);
          return <line key={k} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#78716c" strokeWidth={0.01} />;
        });
        const debut = ajoute(v.depart, mul(v.direction, giron / 2));
        const fin = ajoute(v.depart, mul(v.direction, v.longueurM - giron / 2));
        const pointe = mul(v.direction, -0.18);
        const aile = mul(normaleGauche(v.direction), 0.1);
        return (
          <g key={i}>
            {marches}
            <line x1={debut.x} y1={debut.y} x2={fin.x} y2={fin.y} stroke="#b45309" strokeWidth={0.02} />
            <polyline
              points={pts([ajoute(ajoute(fin, pointe), aile), fin, sous(ajoute(fin, pointe), aile)])}
              fill="none"
              stroke="#b45309"
              strokeWidth={0.02}
            />
          </g>
        );
      })}
    </g>
  );
}

function Cote({ de, a, decalage, texte }: { de: Point; a: Point; decalage: Point; texte: string }) {
  const p0 = ajoute(de, decalage);
  const p1 = ajoute(a, decalage);
  const milieu = mul(ajoute(p0, p1), 0.5);
  const vertical = Math.abs(a.x - de.x) < Math.abs(a.y - de.y);
  const tic = mul(unitaire(decalage), 0.12);
  return (
    <g stroke="#475569" strokeWidth={0.012}>
      <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} />
      <line x1={p0.x - tic.x} y1={p0.y - tic.y} x2={p0.x + tic.x} y2={p0.y + tic.y} />
      <line x1={p1.x - tic.x} y1={p1.y - tic.y} x2={p1.x + tic.x} y2={p1.y + tic.y} />
      <Texte
        x={vertical ? milieu.x - 0.08 : milieu.x}
        y={vertical ? milieu.y : milieu.y - 0.08}
        taille={0.24}
        rotation={vertical ? -90 : undefined}
        fill="#334155"
        stroke="none"
        textAnchor="middle"
      >
        {texte}
      </Texte>
    </g>
  );
}

/** Une flèche qui entre dans la maison par la porte principale. */
function RepereEntree({ entree: { centre, dehors, mur } }: { entree: PorteEntree }) {
  const cote = normaleGauche(dehors);
  const a = (loin: number, large = 0) => ajoute(ajoute(centre, mul(dehors, mur.epaisseurM / 2 + loin)), mul(cote, large));
  const texte = a(Math.abs(dehors.x) > 0.7 ? 0.62 : dehors.y > 0 ? 0.72 : 0.5);
  return (
    <g fill="#006a70" style={{ pointerEvents: "none" }}>
      <polygon points={pts([a(0.08), a(0.4, 0.22), a(0.4, -0.22)])} />
      <Texte x={texte.x} y={texte.y} taille={0.28} rotation={Math.abs(dehors.x) > 0.7 ? -90 : undefined} fontWeight={700} textAnchor="middle" paintOrder="stroke" stroke="#ffffff" strokeWidth={5}>
        Entrée
      </Texte>
    </g>
  );
}

export function Vue2D({
  niveau,
  niveauDessous,
  entree,
  cadre,
  afficherFond,
  opaciteFond,
}: {
  niveau: Niveau;
  niveauDessous?: Niveau;
  /** Porte principale, à montrer sur le rez-de-chaussée. */
  entree?: PorteEntree | null;
  cadre: { minX: number; minY: number; maxX: number; maxY: number };
  afficherFond: boolean;
  opaciteFond: number;
}) {
  const ext = useMemo(() => prolongements(niveau), [niveau]);
  const boite = useMemo(() => emprise(niveau), [niveau]);
  const marge = 1.1;
  const vb = {
    x: cadre.minX - marge,
    y: cadre.minY - marge,
    l: cadre.maxX - cadre.minX + 2 * marge,
    h: cadre.maxY - cadre.minY + 2 * marge,
  };
  const fondVisible = afficherFond && niveau.imageFond;

  return (
    <svg viewBox={`${vb.x} ${vb.y} ${vb.l} ${vb.h}`} className="h-full w-full" style={{ background: "#fbfbfa" }}>
      {fondVisible && <Fond image={niveau.imageFond!} opacite={opaciteFond} />}

      {niveau.pieces.map((p) => (
        <polygon key={p.id} points={pts(p.contour)} fill={COULEUR_PLAN[p.type]} fillOpacity={fondVisible ? 0.35 : 0.9}>
          <title>{`${p.nom} · ${LIBELLE_TYPE[p.type]} · ${fmt(p.surfaceNetteM2)} m² net (${fmt(p.surfaceAxeM2)} m² à l'axe)`}</title>
        </polygon>
      ))}

      {niveauDessous?.escaliers
        .filter((e) => e.sens === "monte" && e.tremie)
        .map((e) => <Escalier2D key={`t-${e.id}`} escalier={e} tremieSeule />)}
      {niveau.escaliers.map((e) => (
        <Escalier2D key={e.id} escalier={e} />
      ))}

      {niveau.murs.map((m) => {
        const { pleins, baies } = decouperMur(m, niveau.ouvertures, ext.get(m.id) ?? { a: 0, b: 0 });
        const exterieur = m.coteGauche === "exterieur" || m.coteDroit === "exterieur";
        const bas = m.hauteurM < 1.5;
        return (
          <g key={m.id}>
            <title>{`Mur ${fmt(distance(m.a, m.b))} m · ép. ${Math.round(m.epaisseurM * 100)} cm · h ${fmt(m.hauteurM)} m`}</title>
            {pleins
              .filter((t) => t.bas < 1e-6 && t.haut >= Math.min(m.hauteurM, 1) - 1e-6)
              .map((t, i) => (
                <polygon
                  key={i}
                  points={pts(rectangleTroncon(m, t.debut, t.fin))}
                  fill={bas ? "#9ca3af" : exterieur ? "#1f2328" : "#4b5563"}
                  fillOpacity={fondVisible ? 0.75 : 1}
                />
              ))}
            {baies.map((b) => (
              <Menuiserie2D key={b.ouverture.id} mur={m} baie={b} />
            ))}
          </g>
        );
      })}

      {niveau.pieces.map((p) => {
        const c = pointEtiquette(p.contourNet.length >= 3 ? p.contourNet : p.contour);
        return (
          <g key={`e-${p.id}`} textAnchor="middle" style={{ pointerEvents: "none" }}>
            <Texte x={c.x} y={c.y - 0.04} taille={0.26} fontWeight={600} fill="#111827" paintOrder="stroke" stroke="#ffffff" strokeWidth={4} strokeOpacity={0.7}>
              {p.nom}
            </Texte>
            <Texte x={c.x} y={c.y + 0.26} taille={0.21} fill="#374151" paintOrder="stroke" stroke="#ffffff" strokeWidth={4} strokeOpacity={0.7}>
              {fmt(p.surfaceNetteM2)} m²
            </Texte>
          </g>
        );
      })}

      {entree && <RepereEntree entree={entree} />}

      {niveau.murs.length > 0 && (
        <>
          <Cote
            de={{ x: boite.minX, y: boite.minY }}
            a={{ x: boite.maxX, y: boite.minY }}
            decalage={{ x: 0, y: -0.55 }}
            texte={`${fmt(boite.maxX - boite.minX)} m`}
          />
          <Cote
            de={{ x: boite.minX, y: boite.minY }}
            a={{ x: boite.minX, y: boite.maxY }}
            decalage={{ x: -0.55, y: 0 }}
            texte={`${fmt(boite.maxY - boite.minY)} m`}
          />
        </>
      )}
    </svg>
  );
}
