CREATE TABLE "challenge" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"about" text NOT NULL,
	"color" text NOT NULL,
	"kind" "habit_kind" NOT NULL,
	"target" integer NOT NULL,
	"period" "habit_period" NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"open" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challenge_dates" CHECK ("challenge"."ends_on" >= "challenge"."starts_on")
);
--> statement-breakpoint
CREATE TABLE "challenge_invite" (
	"challenge_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challenge_invite_challenge_id_user_id_pk" PRIMARY KEY("challenge_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "challenge_member" (
	"challenge_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"habit_id" uuid NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challenge_member_challenge_id_user_id_pk" PRIMARY KEY("challenge_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "share" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"area_id" uuid,
	"habit_id" uuid,
	"link" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "share_areaId_unique" UNIQUE("area_id"),
	CONSTRAINT "share_habitId_unique" UNIQUE("habit_id"),
	CONSTRAINT "share_link_unique" UNIQUE("link"),
	CONSTRAINT "share_one_thing" CHECK (num_nonnulls("share"."area_id", "share"."habit_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "share_person" (
	"share_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "share_person_share_id_user_id_pk" PRIMARY KEY("share_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "challenge" ADD CONSTRAINT "challenge_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_invite" ADD CONSTRAINT "challenge_invite_challenge_id_challenge_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenge"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_invite" ADD CONSTRAINT "challenge_invite_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_member" ADD CONSTRAINT "challenge_member_challenge_id_challenge_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenge"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_member" ADD CONSTRAINT "challenge_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_member" ADD CONSTRAINT "challenge_member_habit_id_habit_id_fk" FOREIGN KEY ("habit_id") REFERENCES "public"."habit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share" ADD CONSTRAINT "share_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share" ADD CONSTRAINT "share_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share" ADD CONSTRAINT "share_habit_id_habit_id_fk" FOREIGN KEY ("habit_id") REFERENCES "public"."habit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_person" ADD CONSTRAINT "share_person_share_id_share_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."share"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_person" ADD CONSTRAINT "share_person_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "challenge_user_idx" ON "challenge" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "challenge_invite_user_idx" ON "challenge_invite" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "challenge_member_user_idx" ON "challenge_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "challenge_member_habit_idx" ON "challenge_member" USING btree ("habit_id");--> statement-breakpoint
CREATE INDEX "share_user_idx" ON "share" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "share_person_user_idx" ON "share_person" USING btree ("user_id");