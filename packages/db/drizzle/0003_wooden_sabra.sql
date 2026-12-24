ALTER TABLE "habit" ADD COLUMN "weight" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "habit" ADD CONSTRAINT "habit_weight" CHECK ("habit"."weight" between 1 and 5);