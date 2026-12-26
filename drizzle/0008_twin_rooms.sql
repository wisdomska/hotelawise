-- Double (DBL) is renamed Twin (TWN) (D-64). Safe to run more than once.
UPDATE "room_types" SET "code" = 'TWN', "name" = CASE WHEN "name" = 'Double' THEN 'Twin' ELSE "name" END WHERE "code" = 'DBL';--> statement-breakpoint
UPDATE "rate_variants" SET "code" = 'TWN', "display_code" = CASE WHEN "display_code" = 'DBL' THEN 'TWN' ELSE "display_code" END, "name" = CASE WHEN "name" = 'Double' THEN 'Twin' ELSE "name" END WHERE "code" = 'DBL';--> statement-breakpoint
UPDATE "rate_rules" SET "applies_to" = array_replace("applies_to", 'DBL', 'TWN') WHERE 'DBL' = ANY("applies_to");--> statement-breakpoint
UPDATE "promo_codes" SET "applies_to" = 'TWN' WHERE "applies_to" = 'DBL';--> statement-breakpoint
UPDATE "content_blocks" SET "key" = 'rooms.blurb.TWN' WHERE "key" = 'rooms.blurb.DBL' AND NOT EXISTS (SELECT 1 FROM "content_blocks" WHERE "key" = 'rooms.blurb.TWN');--> statement-breakpoint
UPDATE "image_slots" s SET "slot_key" = 'room.TWN' || substr(s."slot_key", 9) WHERE s."slot_key" LIKE 'room.DBL%' AND NOT EXISTS (SELECT 1 FROM "image_slots" t WHERE t."slot_key" = 'room.TWN' || substr(s."slot_key", 9));
