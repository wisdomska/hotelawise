-- Extra-guest pricing (D-65), removable room types (D-66) and the Standard Plus tier. Safe to run more than once.
ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "retired" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "room_types" ADD COLUMN IF NOT EXISTS "included_guests" smallint DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "room_types" ADD COLUMN IF NOT EXISTS "retired" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "room_types" SET "included_guests" = 4, "sleeps" = GREATEST("sleeps", 4) WHERE "code" = 'TWN' AND "included_guests" = 2;--> statement-breakpoint
UPDATE "room_types" SET "sleeps" = 2, "included_guests" = 2 WHERE "code" = 'STD';--> statement-breakpoint
UPDATE "rate_variants" SET "position" = "position" + 1
 WHERE "position" > (SELECT "position" FROM "rate_variants" WHERE "code" = 'STD')
   AND NOT EXISTS (SELECT 1 FROM "rate_variants" WHERE "code" = 'STD_PLUS');--> statement-breakpoint
INSERT INTO "rate_variants" ("room_type_id", "code", "display_code", "name", "price_pesewas", "position")
SELECT v."room_type_id", 'STD_PLUS', 'STD+', 'Standard Plus', 20000, v."position" + 1
  FROM "rate_variants" v WHERE v."code" = 'STD'
ON CONFLICT ("code") DO NOTHING;
