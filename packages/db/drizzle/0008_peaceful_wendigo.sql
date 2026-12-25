CREATE TYPE "public"."plan_repeat" AS ENUM('day', 'week', 'month');--> statement-breakpoint
ALTER TABLE "plan" ADD COLUMN "repeat" "plan_repeat";--> statement-breakpoint
ALTER TABLE "plan" ADD COLUMN "done_until" date;