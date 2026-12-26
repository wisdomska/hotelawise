-- Titles are in Title Case after all (D-75): undoes 0012's renames, only where 0012's names are still stored exactly. Safe to run more than once.
UPDATE "venues" SET "name" = 'Shops'' Compound' WHERE "name" = 'Shops'' compound';
--> statement-breakpoint
UPDATE "venues" SET "name" = 'Top Floor Conference Room' WHERE "name" = 'Top floor conference room';
--> statement-breakpoint
UPDATE "venues" SET "name" = 'Events Hall' WHERE "name" = 'Events hall';
--> statement-breakpoint
UPDATE "rate_variants" SET "name" = 'Standard Plus' WHERE "name" = 'Standard plus';
--> statement-breakpoint
UPDATE "rate_variants" SET "name" = 'Executive Plus' WHERE "name" = 'Executive plus';
--> statement-breakpoint
UPDATE "coming_soon" SET "title" = 'Summer Hut' WHERE "title" = 'Summer hut';
