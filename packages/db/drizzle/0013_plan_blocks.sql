ALTER TABLE "plan" ADD COLUMN "count_steps" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "plan" ADD COLUMN "win_id" uuid;--> statement-breakpoint
ALTER TABLE "plan_step" ADD COLUMN "time" time;--> statement-breakpoint
ALTER TABLE "plan_step" ADD COLUMN "done_on" date;--> statement-breakpoint
ALTER TABLE "plan" ADD CONSTRAINT "plan_win_id_win_id_fk" FOREIGN KEY ("win_id") REFERENCES "public"."win"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan" ADD CONSTRAINT "plan_winId_unique" UNIQUE("win_id");