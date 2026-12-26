-- The hotel is at No. 5 Wisepak Lane and its official email is awiseltd@yahoo.com. Safe to run more than once.
UPDATE "settings" SET "value" = to_jsonb(replace("value" #>> '{}', 'No. 1 Wisepak', 'No. 5 Wisepak')) WHERE "key" = 'contact.address' AND "value" #>> '{}' LIKE '%No. 1 Wisepak%';--> statement-breakpoint
UPDATE "settings" SET "value" = '"awiseltd@yahoo.com"'::jsonb WHERE "key" = 'contact.email';--> statement-breakpoint
UPDATE "content_blocks" SET "value" = replace("value", 'No. 1 Wisepak', 'No. 5 Wisepak') WHERE "value" LIKE '%No. 1 Wisepak%';
