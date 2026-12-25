CREATE TABLE "challenge_post" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"challenge_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "picture" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"post_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "challenge_post" ADD CONSTRAINT "challenge_post_member_fk" FOREIGN KEY ("challenge_id","user_id") REFERENCES "public"."challenge_member"("challenge_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_post_id_challenge_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."challenge_post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "challenge_post_challenge_idx" ON "challenge_post" USING btree ("challenge_id","created_at");--> statement-breakpoint
CREATE INDEX "challenge_post_user_idx" ON "challenge_post" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "picture_post_idx" ON "picture" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "picture_user_idx" ON "picture" USING btree ("user_id","created_at");