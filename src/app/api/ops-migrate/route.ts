// One-time: applies migrations 0008 and 0009 on a database the deploy workflow can't reach.
// Inert unless OPS_MIGRATE_TOKEN is set; every statement is safe to run twice.
import { sql } from 'drizzle-orm';
import { withTransactionDb } from '@/server/platform/db';

const STATEMENTS: string[] = [
  'UPDATE "room_types" SET "code" = \'TWN\', "name" = CASE WHEN "name" = \'Double\' THEN \'Twin\' ELSE "name" END WHERE "code" = \'DBL\';',
  'UPDATE "rate_variants" SET "code" = \'TWN\', "display_code" = CASE WHEN "display_code" = \'DBL\' THEN \'TWN\' ELSE "display_code" END, "name" = CASE WHEN "name" = \'Double\' THEN \'Twin\' ELSE "name" END WHERE "code" = \'DBL\';',
  'UPDATE "rate_rules" SET "applies_to" = array_replace("applies_to", \'DBL\', \'TWN\') WHERE \'DBL\' = ANY("applies_to");',
  'UPDATE "promo_codes" SET "applies_to" = \'TWN\' WHERE "applies_to" = \'DBL\';',
  'UPDATE "content_blocks" SET "key" = \'rooms.blurb.TWN\' WHERE "key" = \'rooms.blurb.DBL\' AND NOT EXISTS (SELECT 1 FROM "content_blocks" WHERE "key" = \'rooms.blurb.TWN\');',
  'UPDATE "image_slots" s SET "slot_key" = \'room.TWN\' || substr(s."slot_key", 9) WHERE s."slot_key" LIKE \'room.DBL%\' AND NOT EXISTS (SELECT 1 FROM "image_slots" t WHERE t."slot_key" = \'room.TWN\' || substr(s."slot_key", 9));',
  'ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "retired" boolean DEFAULT false NOT NULL;',
  'ALTER TABLE "room_types" ADD COLUMN IF NOT EXISTS "included_guests" smallint DEFAULT 2 NOT NULL;',
  'ALTER TABLE "room_types" ADD COLUMN IF NOT EXISTS "retired" boolean DEFAULT false NOT NULL;',
  'UPDATE "room_types" SET "included_guests" = 4, "sleeps" = GREATEST("sleeps", 4) WHERE "code" = \'TWN\' AND "included_guests" = 2;',
  'UPDATE "room_types" SET "sleeps" = 2, "included_guests" = 2 WHERE "code" = \'STD\';',
  'UPDATE "rate_variants" SET "position" = "position" + 1\n WHERE "position" > (SELECT "position" FROM "rate_variants" WHERE "code" = \'STD\')\n   AND NOT EXISTS (SELECT 1 FROM "rate_variants" WHERE "code" = \'STD_PLUS\');',
  'INSERT INTO "rate_variants" ("room_type_id", "code", "display_code", "name", "price_pesewas", "position")\nSELECT v."room_type_id", \'STD_PLUS\', \'STD+\', \'Standard Plus\', 20000, v."position" + 1\n  FROM "rate_variants" v WHERE v."code" = \'STD\'\nON CONFLICT ("code") DO NOTHING;',
];

export async function POST(req: Request) {
  const want = process.env.OPS_MIGRATE_TOKEN;
  if (!want || want.length < 32 || req.headers.get('x-ops-token') !== want) return new Response('Not found', { status: 404 });
  await withTransactionDb(async (tx) => {
    for (const s of STATEMENTS) await tx.execute(sql.raw(s));
  });
  return Response.json({ ok: true, applied: STATEMENTS.length });
}
