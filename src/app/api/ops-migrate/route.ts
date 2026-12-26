// One-time: applies migration 0010 on a database the deploy workflow can't reach.
// Inert unless OPS_MIGRATE_TOKEN is set; every statement is safe to run twice.
import { sql } from 'drizzle-orm';
import { withTransactionDb } from '@/server/platform/db';

const STATEMENTS: string[] = [
  'UPDATE "room_types" SET "sleeps" = 2, "included_guests" = 2 WHERE "code" = \'STD\';',
  'UPDATE "room_types" SET "sleeps" = 6, "included_guests" = 4 WHERE "code" = \'TWN\' AND "sleeps" <= 4;',
  'UPDATE "room_types" SET "sleeps" = 4, "included_guests" = 2 WHERE "code" NOT IN (\'STD\', \'TWN\') AND "sleeps" <= 2;',
  'UPDATE "rate_variants" SET "sleeps" = 4, "included_guests" = 2 WHERE "sleeps" IS NOT NULL AND "sleeps" <= 2 AND "code" <> \'STD\';',
];

export async function POST(req: Request) {
  const want = process.env.OPS_MIGRATE_TOKEN;
  if (!want || want.length < 32 || req.headers.get('x-ops-token') !== want) return new Response('Not found', { status: 404 });
  await withTransactionDb(async (tx) => {
    for (const s of STATEMENTS) await tx.execute(sql.raw(s));
  });
  return Response.json({ ok: true, applied: STATEMENTS.length });
}
