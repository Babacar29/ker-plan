ALTER TABLE "materiaux" ADD COLUMN "a_demander_a" text;--> statement-breakpoint
ALTER TABLE "materiaux" ADD COLUMN "confirme_le" timestamp;--> statement-breakpoint
UPDATE "materiaux" SET "a_demander_a" = 'Couvreur' WHERE "cle" IN ('tuile_m2', 'charpente_bois_m2');--> statement-breakpoint
UPDATE "materiaux" SET "a_demander_a" = 'Briquetier' WHERE "cle" IN ('brique_terre_stabilisee');--> statement-breakpoint
UPDATE "materiaux" SET "a_demander_a" = 'Menuisier' WHERE "cle" IN ('porte_interieure_economique', 'porte_interieure', 'porte_interieure_haut', 'porte_exterieure_economique', 'porte_exterieure', 'porte_exterieure_haut', 'fenetre_alu_m2_economique', 'fenetre_alu_m2', 'fenetre_alu_m2_haut');--> statement-breakpoint
UPDATE "materiaux" SET "a_demander_a" = 'Magasin de matériaux' WHERE "cle" IN ('carrelage_m2_economique', 'carrelage_m2_moyen', 'carrelage_m2_haut', 'peinture_litre_economique', 'peinture_litre', 'peinture_litre_haut');--> statement-breakpoint
UPDATE "materiaux" SET "libelle" = 'Fenêtre et baie aluminium (moyen)' WHERE "cle" = 'fenetre_alu_m2' AND "libelle" = 'Fenêtre et baie aluminium';--> statement-breakpoint
UPDATE "materiaux" SET "libelle" = 'Peinture (moyen)' WHERE "cle" = 'peinture_litre' AND "libelle" = 'Peinture';--> statement-breakpoint
UPDATE "materiaux" SET "libelle" = 'Porte intérieure (moyen, bois avec cadre)' WHERE "cle" = 'porte_interieure' AND "libelle" = 'Porte intérieure (bois, avec cadre)';--> statement-breakpoint
UPDATE "materiaux" SET "libelle" = 'Porte extérieure (moyen, bois rouge)' WHERE "cle" = 'porte_exterieure' AND "libelle" = 'Porte extérieure (bois rouge)';--> statement-breakpoint
-- Prix à 0 : pas encore connus. Le devis ne compte pas encore les sanitaires.
INSERT INTO "materiaux" ("cle", "libelle", "prix_unitaire_fcfa", "unite", "a_demander_a") VALUES
  ('sanitaire_wc', 'WC posé', 0, 'unité', 'Plombier'),
  ('sanitaire_lavabo', 'Lavabo posé', 0, 'unité', 'Plombier'),
  ('sanitaire_douche', 'Douche posée', 0, 'unité', 'Plombier'),
  ('sanitaire_evier', 'Évier posé', 0, 'unité', 'Plombier')
ON CONFLICT ("cle") DO NOTHING;
