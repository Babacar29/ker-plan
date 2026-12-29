-- Murs, finitions et toit en tuile entrent dans le devis. Une valeur déjà réglée n'est jamais remplacée.
-- Prix de départ, à confirmer auprès de fournisseurs.
INSERT INTO "materiaux" ("cle", "libelle", "prix_unitaire_fcfa", "unite") VALUES
  ('brique_terre_stabilisee', 'Brique de terre stabilisée (29,5 × 14 × 9,5 cm)', 200, 'unité'),
  ('brique_cuite', 'Brique cuite creuse (24 × 19 × 14 cm)', 295, 'unité'),
  ('coffrage_mur_m2', 'Coffrage des murs en béton', 3800, 'm²'),
  ('tuile_m2', 'Tuiles', 10000, 'm²'),
  ('charpente_bois_m2', 'Charpente en bois pour tuiles', 15000, 'm²'),
  ('carrelage_m2_economique', 'Carrelage (économique)', 5000, 'm²'),
  ('carrelage_m2_haut', 'Carrelage (haut standing)', 15000, 'm²'),
  ('peinture_litre_economique', 'Peinture (économique)', 1500, 'litre'),
  ('peinture_litre_haut', 'Peinture (haut standing)', 5000, 'litre'),
  ('porte_interieure_economique', 'Porte intérieure (économique)', 50000, 'unité'),
  ('porte_interieure_haut', 'Porte intérieure (haut standing)', 130000, 'unité'),
  ('porte_exterieure_economique', 'Porte extérieure (économique)', 100000, 'unité'),
  ('porte_exterieure_haut', 'Porte extérieure (haut standing)', 220000, 'unité'),
  ('fenetre_alu_m2_economique', 'Fenêtre et baie aluminium (économique)', 50000, 'm²'),
  ('fenetre_alu_m2_haut', 'Fenêtre et baie aluminium (haut standing)', 100000, 'm²')
ON CONFLICT ("cle") DO NOTHING;
--> statement-breakpoint
INSERT INTO "ratios_construction" ("cle", "libelle", "valeur", "unite") VALUES
  ('briques_terre_par_m2_mur', 'Briques de terre stabilisée par m² de mur', 31, 'unité/m²'),
  ('briques_cuites_par_m2_mur', 'Briques cuites par m² de mur', 22, 'unité/m²'),
  ('epaisseur_mur_banche_m', 'Épaisseur des murs en béton banché', 0.15, 'm'),
  ('fer_mur_banche_kg_par_m3', 'Fer par m³ de mur en béton banché', 50, 'kg/m³'),
  ('majoration_pente_tuile', 'Surface de toit en plus à cause de la pente (tuiles)', 0.15, 'ratio')
ON CONFLICT ("cle") DO NOTHING;
--> statement-breakpoint
UPDATE "ratios_construction" SET "libelle" = 'Parpaings par m² de mur' WHERE "cle" = 'briques_par_m2_mur';
