-- Admins add and remove venues; a removed venue that enquiries point at is retired, not deleted.
-- The venues become Shops' Compound, Top Floor Conference Room and a new Events Hall. Safe to run more than once.
ALTER TABLE "venues" ADD COLUMN IF NOT EXISTS "retired" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
UPDATE "venues" SET "name" = 'Shops'' Compound' WHERE "slug" = 'compound' AND "name" = 'Event compound';
--> statement-breakpoint
UPDATE "venues" SET "name" = 'Top Floor Conference Room', "label" = 'Top floor' WHERE "slug" = 'conference' AND "name" = 'Conference room';
--> statement-breakpoint
INSERT INTO "venues" ("slug", "name", "label", "description", "capacity_max", "hire_pesewas", "position") VALUES ('events-hall', 'Events Hall', '', '', 200, 0, 2) ON CONFLICT ("slug") DO NOTHING;
