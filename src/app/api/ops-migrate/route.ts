// One-time: applies migration 0010 on a database the deploy workflow can't reach.
// Inert unless OPS_MIGRATE_TOKEN is set; every statement is safe to run twice.
import { sql } from 'drizzle-orm';
import { withTransactionDb } from '@/server/platform/db';

const STATEMENTS: string[] = [
  'ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "beds" text;',
  'ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "sleeps" smallint;',
  'ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "included_guests" smallint;',
  'ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "bathroom" text;',
  'ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "best_for" text;',
  'ALTER TABLE "rate_variants" ADD COLUMN IF NOT EXISTS "amenities" text[];',
  'UPDATE "rate_variants" v SET "beds" = t."beds", "sleeps" = t."sleeps", "included_guests" = t."included_guests", "bathroom" = t."bathroom", "best_for" = t."best_for", "amenities" = t."amenities" FROM "room_types" t WHERE v."room_type_id" = t."id" AND v."code" <> t."code" AND v."beds" IS NULL;',
];

export async function POST(req: Request) {
  const want = process.env.OPS_MIGRATE_TOKEN;
  if (!want || want.length < 32 || req.headers.get('x-ops-token') !== want) return new Response('Not found', { status: 404 });
  await withTransactionDb(async (tx) => {
    for (const s of STATEMENTS) await tx.execute(sql.raw(s));
  });
  return Response.json({ ok: true, applied: STATEMENTS.length });
}
