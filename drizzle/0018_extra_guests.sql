-- Guest limits for the extra-guest fee (D-81): Standard strictly 2; Twin covers 4, up to 6; every other
-- room covers 2, up to 4. Only raises limits still at the old values.
UPDATE "room_types" SET "sleeps" = 2, "included_guests" = 2 WHERE "code" = 'STD';
--> statement-breakpoint
UPDATE "room_types" SET "sleeps" = 6, "included_guests" = 4 WHERE "code" = 'TWN' AND "sleeps" <= 4;
--> statement-breakpoint
UPDATE "room_types" SET "sleeps" = 4, "included_guests" = 2 WHERE "code" NOT IN ('STD', 'TWN') AND "sleeps" <= 2;
--> statement-breakpoint
UPDATE "rate_variants" SET "sleeps" = 4, "included_guests" = 2 WHERE "sleeps" IS NOT NULL AND "sleeps" <= 2 AND "code" <> 'STD';
