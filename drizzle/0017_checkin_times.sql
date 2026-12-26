-- Exact check-in and check-out times (D-80); photos put in the retired Venues page slots move to the
-- Venues banner and the venues' own photos. Safe to run more than once.
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "checked_in_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "checked_out_at" timestamp with time zone;
--> statement-breakpoint
INSERT INTO "image_slots" ("slot_key", "image_id", "original_image_id", "alt") SELECT 'events', v."image_id", 'hotel-a-wise/events/compound-wedding', v."alt" FROM "image_slots" v WHERE v."slot_key" = 'venue.0' AND v."image_id" <> v."original_image_id" ON CONFLICT ("slot_key") DO NOTHING;
--> statement-breakpoint
UPDATE "image_slots" e SET "image_id" = v."image_id", "alt" = v."alt" FROM "image_slots" v WHERE e."slot_key" = 'events' AND v."slot_key" = 'venue.0' AND v."image_id" <> v."original_image_id" AND e."image_id" = e."original_image_id";
--> statement-breakpoint
UPDATE "venues" SET "image_id" = v."image_id" FROM "image_slots" v WHERE "venues"."slug" = 'compound' AND v."slot_key" = 'venue.0' AND v."image_id" <> v."original_image_id" AND ("venues"."image_id" IS NULL OR "venues"."image_id" = v."original_image_id");
--> statement-breakpoint
UPDATE "venues" SET "image_id" = v."image_id" FROM "image_slots" v WHERE "venues"."slug" = 'conference' AND v."slot_key" = 'venue.1' AND v."image_id" <> v."original_image_id" AND ("venues"."image_id" IS NULL OR "venues"."image_id" = v."original_image_id");
