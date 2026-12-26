-- Tiers (Standard Plus, Executive Plus…) get their own beds, guests, bathroom and amenities (D-76).
-- Existing tiers start with a copy of their base type's details. Safe to run more than once.
ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "beds" text;
--> statement-breakpoint
ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "sleeps" smallint;
--> statement-breakpoint
ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "included_guests" smallint;
--> statement-breakpoint
ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "bathroom" text;
--> statement-breakpoint
ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "best_for" text;
--> statement-breakpoint
ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "amenities" text[];
--> statement-breakpoint
UPDATE "rate_variants" v SET "beds" = t."beds", "sleeps" = t."sleeps", "included_guests" = t."included_guests", "bathroom" = t."bathroom", "best_for" = t."best_for", "amenities" = t."amenities" FROM "room_types" t WHERE v."room_type_id" = t."id" AND v."code" <> t."code" AND v."beds" IS NULL;
