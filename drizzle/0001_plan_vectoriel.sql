ALTER TABLE "plans_reference" ALTER COLUMN "image_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "plans_reference" ADD COLUMN "nom" text;--> statement-breakpoint
ALTER TABLE "plans_reference" ADD COLUMN "plan_vectoriel" jsonb;--> statement-breakpoint
ALTER TABLE "plans_reference" ADD COLUMN "avertissements" jsonb;