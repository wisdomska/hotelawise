// One-time: applies migration 0010 on a database the deploy workflow can't reach.
// Inert unless OPS_MIGRATE_TOKEN is set; every statement is safe to run twice.
import { sql } from 'drizzle-orm';
import { withTransactionDb } from '@/server/platform/db';

const STATEMENTS: string[] = [
  'ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "checked_in_at" timestamp with time zone;',
  'ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "checked_out_at" timestamp with time zone;',
  'INSERT INTO "image_slots" ("slot_key", "image_id", "original_image_id", "alt") SELECT \'events\', v."image_id", \'hotel-a-wise/events/compound-wedding\', v."alt" FROM "image_slots" v WHERE v."slot_key" = \'venue.0\' AND v."image_id" <> v."original_image_id" ON CONFLICT ("slot_key") DO NOTHING;',
  'UPDATE "image_slots" e SET "image_id" = v."image_id", "alt" = v."alt" FROM "image_slots" v WHERE e."slot_key" = \'events\' AND v."slot_key" = \'venue.0\' AND v."image_id" <> v."original_image_id" AND e."image_id" = e."original_image_id";',
  'UPDATE "venues" SET "image_id" = v."image_id" FROM "image_slots" v WHERE "venues"."slug" = \'compound\' AND v."slot_key" = \'venue.0\' AND v."image_id" <> v."original_image_id" AND ("venues"."image_id" IS NULL OR "venues"."image_id" = v."original_image_id");',
  'UPDATE "venues" SET "image_id" = v."image_id" FROM "image_slots" v WHERE "venues"."slug" = \'conference\' AND v."slot_key" = \'venue.1\' AND v."image_id" <> v."original_image_id" AND ("venues"."image_id" IS NULL OR "venues"."image_id" = v."original_image_id");',
];

export async function POST(req: Request) {
  const want = process.env.OPS_MIGRATE_TOKEN;
  if (!want || want.length < 32 || req.headers.get('x-ops-token') !== want) return new Response('Not found', { status: 404 });
  await withTransactionDb(async (tx) => {
    for (const s of STATEMENTS) await tx.execute(sql.raw(s));
  });
  return Response.json({ ok: true, applied: STATEMENTS.length });
}
