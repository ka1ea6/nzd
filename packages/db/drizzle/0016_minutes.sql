ALTER TABLE "habit_entry" ADD COLUMN "minutes" integer;--> statement-breakpoint
ALTER TABLE "setback" ADD COLUMN "minutes" integer;--> statement-breakpoint
ALTER TABLE "win" ADD COLUMN "minutes" integer;--> statement-breakpoint
ALTER TABLE "habit_entry" ADD CONSTRAINT "habit_entry_minutes" CHECK ("habit_entry"."minutes" between 1 and 1440);--> statement-breakpoint
ALTER TABLE "setback" ADD CONSTRAINT "setback_minutes" CHECK ("setback"."minutes" between 1 and 1440);--> statement-breakpoint
ALTER TABLE "win" ADD CONSTRAINT "win_minutes" CHECK ("win"."minutes" between 1 and 1440);