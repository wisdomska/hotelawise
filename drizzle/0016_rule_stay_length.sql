-- Rate rules get a longest stay (D-78); the Plus tiers' names back in Title Case. Safe to run more than once.
ALTER TABLE "rate_rules" ADD COLUMN IF NOT EXISTS "max_nights" smallint;
--> statement-breakpoint
UPDATE "rate_variants" SET "name" = 'Standard Plus' WHERE lower("name") = 'standard plus' AND "name" <> 'Standard Plus';
--> statement-breakpoint
UPDATE "rate_variants" SET "name" = 'Executive Plus' WHERE lower("name") = 'executive plus' AND "name" <> 'Executive Plus';
