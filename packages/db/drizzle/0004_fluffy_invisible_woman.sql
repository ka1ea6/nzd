ALTER TABLE "area" ALTER COLUMN "color" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "area" ALTER COLUMN "color" SET DEFAULT 'green';--> statement-breakpoint
DROP TYPE "public"."area_color";