// One-time: applies migration 0010 on a database the deploy workflow can't reach.
// Inert unless OPS_MIGRATE_TOKEN is set; every statement is safe to run twice.
import { sql } from 'drizzle-orm';
import { withTransactionDb } from '@/server/platform/db';

const STATEMENTS: string[] = [
  "UPDATE \"venues\" SET \"name\" = 'Shops'' Compound' WHERE \"name\" = 'Shops'' compound';",
  'UPDATE "venues" SET "name" = \'Top Floor Conference Room\' WHERE "name" = \'Top floor conference room\';',
  'UPDATE "venues" SET "name" = \'Events Hall\' WHERE "name" = \'Events hall\';',
  'UPDATE "rate_variants" SET "name" = \'Standard Plus\' WHERE "name" = \'Standard plus\';',
  'UPDATE "rate_variants" SET "name" = \'Executive Plus\' WHERE "name" = \'Executive plus\';',
  'UPDATE "coming_soon" SET "title" = \'Summer Hut\' WHERE "title" = \'Summer hut\';',
];

export async function POST(req: Request) {
  const want = process.env.OPS_MIGRATE_TOKEN;
  if (!want || want.length < 32 || req.headers.get('x-ops-token') !== want) return new Response('Not found', { status: 404 });
  await withTransactionDb(async (tx) => {
    for (const s of STATEMENTS) await tx.execute(sql.raw(s));
  });
  return Response.json({ ok: true, applied: STATEMENTS.length });
}
