CREATE TABLE "habit_pause" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"habit_id" uuid NOT NULL,
	"from" date NOT NULL,
	"until" date,
	CONSTRAINT "habit_pause_order" CHECK ("habit_pause"."until" >= "habit_pause"."from")
);
--> statement-breakpoint
CREATE TABLE "push_subscription" (
	"endpoint" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reminder" (
	"user_id" text PRIMARY KEY NOT NULL,
	"time" time NOT NULL,
	"time_zone" text NOT NULL,
	"last_sent" date
);
--> statement-breakpoint
ALTER TABLE "habit_entry" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "habit_pause" ADD CONSTRAINT "habit_pause_habit_id_habit_id_fk" FOREIGN KEY ("habit_id") REFERENCES "public"."habit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscription" ADD CONSTRAINT "push_subscription_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder" ADD CONSTRAINT "reminder_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "habit_pause_habit_idx" ON "habit_pause" USING btree ("habit_id");--> statement-breakpoint
CREATE INDEX "push_subscription_user_idx" ON "push_subscription" USING btree ("user_id");