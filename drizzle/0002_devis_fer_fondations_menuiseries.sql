-- Nouveaux postes du devis. Une valeur déjà réglée n'est jamais remplacée.
INSERT INTO "materiaux" ("cle", "libelle", "prix_unitaire_fcfa", "unite") VALUES
  ('fer_a_beton_kg', 'Fer à béton (au poids, tous diamètres)', 400, 'kg'),
  ('porte_interieure', 'Porte intérieure (bois, avec cadre)', 75000, 'unité'),
  ('porte_exterieure', 'Porte extérieure (bois rouge)', 143000, 'unité'),
  ('fenetre_alu_m2', 'Fenêtre et baie aluminium', 70000, 'm²')
ON CONFLICT ("cle") DO NOTHING;
--> statement-breakpoint
INSERT INTO "ratios_construction" ("cle", "libelle", "valeur", "unite") VALUES
  ('beton_semelle_m3_par_ml', 'Béton de semelle par mètre de mur', 0.1, 'm³/ml'),
  ('hauteur_soubassement_m', 'Hauteur du soubassement', 0.6, 'm'),
  ('beton_ossature_m3_par_m2', 'Béton de poteaux, poutres et chaînages par m² bâti', 0.05, 'm³/m²'),
  ('fer_dalle_kg_par_m3', 'Fer par m³ de dalle', 80, 'kg/m³'),
  ('fer_semelle_kg_par_m3', 'Fer par m³ de semelle', 45, 'kg/m³'),
  ('fer_ossature_kg_par_m3', 'Fer par m³ de poteaux et poutres', 120, 'kg/m³')
ON CONFLICT ("cle") DO NOTHING;
