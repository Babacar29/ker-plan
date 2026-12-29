CREATE TABLE "plans_reference_fichiers" (
	"plan_reference_id" integer PRIMARY KEY NOT NULL,
	"contenu" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plans_reference" ADD COLUMN "variante_de_id" integer;--> statement-breakpoint
ALTER TABLE "plans_reference_fichiers" ADD CONSTRAINT "plans_reference_fichiers_plan_reference_id_plans_reference_id_fk" FOREIGN KEY ("plan_reference_id") REFERENCES "public"."plans_reference"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plans_reference" ADD CONSTRAINT "plans_reference_variante_de_id_plans_reference_id_fk" FOREIGN KEY ("variante_de_id") REFERENCES "public"."plans_reference"("id") ON DELETE set null ON UPDATE no action;