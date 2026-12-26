-- Titles are in sentence case: only the first letter is a capital (D-73). Only exact old names change, so admin edits are kept. Safe to run more than once.
UPDATE "venues" SET "name" = 'Shops'' compound' WHERE "name" = 'Shops'' Compound';
--> statement-breakpoint
UPDATE "venues" SET "name" = 'Top floor conference room' WHERE "name" = 'Top Floor Conference Room';
--> statement-breakpoint
UPDATE "venues" SET "name" = 'Events hall' WHERE "name" = 'Events Hall';
--> statement-breakpoint
UPDATE "rate_variants" SET "name" = 'Standard plus' WHERE "name" = 'Standard Plus';
--> statement-breakpoint
UPDATE "rate_variants" SET "name" = 'Executive plus' WHERE "name" = 'Executive Plus';
--> statement-breakpoint
UPDATE "coming_soon" SET "title" = 'Summer hut' WHERE "title" = 'Summer Hut';
