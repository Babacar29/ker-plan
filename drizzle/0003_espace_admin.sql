CREATE TYPE "public"."moyen_paiement" AS ENUM('wave', 'orange_money', 'especes', 'virement', 'autre');--> statement-breakpoint
CREATE TYPE "public"."role_utilisateur" AS ENUM('client', 'admin');--> statement-breakpoint
CREATE TABLE "formules" (
	"id" serial PRIMARY KEY NOT NULL,
	"nom" text NOT NULL,
	"prix_mensuel_fcfa" integer DEFAULT 0 NOT NULL,
	"max_projets" integer,
	"par_defaut" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "formules_nom_unique" UNIQUE("nom")
);
--> statement-breakpoint
CREATE TABLE "journal_admin" (
	"id" serial PRIMARY KEY NOT NULL,
	"admin_id" integer,
	"admin_email" text NOT NULL,
	"action" text NOT NULL,
	"detail" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "paiements" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"client_email" text NOT NULL,
	"formule_nom" text NOT NULL,
	"montant_fcfa" integer NOT NULL,
	"moyen" "moyen_paiement" NOT NULL,
	"mois" integer NOT NULL,
	"reference" text,
	"paye_le" timestamp DEFAULT now() NOT NULL,
	"annule_le" timestamp
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" "role_utilisateur" DEFAULT 'client' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "suspendu_le" timestamp;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "formule_id" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "formule_fin_le" timestamp;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "derniere_connexion_le" timestamp;--> statement-breakpoint
ALTER TABLE "journal_admin" ADD CONSTRAINT "journal_admin_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paiements" ADD CONSTRAINT "paiements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "formules_une_seule_par_defaut" ON "formules" USING btree ("par_defaut") WHERE "formules"."par_defaut";--> statement-breakpoint
CREATE INDEX "journal_admin_created_at_idx" ON "journal_admin" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "paiements_user_id_idx" ON "paiements" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "paiements_paye_le_idx" ON "paiements" USING btree ("paye_le");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_formule_id_formules_id_fk" FOREIGN KEY ("formule_id") REFERENCES "public"."formules"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
-- Sans limite : rien ne change pour les comptes déjà ouverts tant que l'admin n'en décide pas autrement.
INSERT INTO "formules" ("nom", "prix_mensuel_fcfa", "max_projets", "par_defaut") VALUES ('Gratuite', 0, NULL, true);
