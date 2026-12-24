CREATE TYPE "public"."area_color" AS ENUM('green', 'yellow', 'blue', 'pink', 'orange', 'purple');--> statement-breakpoint
ALTER TABLE "area" ADD COLUMN "color" "area_color" DEFAULT 'green' NOT NULL;--> statement-breakpoint
-- Areas from before colours: a different one for each of a person's first six.
UPDATE "area" SET "color" = (enum_range(NULL::"area_color"))[1 + (n % 6)::int]
FROM (SELECT "id" AS "area_id", row_number() OVER (PARTITION BY "user_id" ORDER BY "created_at", "name") - 1 AS n FROM "area") AS numbered
WHERE "area"."id" = numbered."area_id";
