// One-time: applies migration 0010 on a database the deploy workflow can't reach.
// Inert unless OPS_MIGRATE_TOKEN is set; every statement is safe to run twice.
import { sql } from 'drizzle-orm';
import { withTransactionDb } from '@/server/platform/db';

const STATEMENTS: string[] = [
  "UPDATE \"venues\" SET \"name\" = 'Shops'' compound' WHERE \"name\" = 'Shops'' Compound';",
  'UPDATE "venues" SET "name" = \'Top floor conference room\' WHERE "name" = \'Top Floor Conference Room\';',
  'UPDATE "venues" SET "name" = \'Events hall\' WHERE "name" = \'Events Hall\';',
  'UPDATE "rate_variants" SET "name" = \'Standard plus\' WHERE "name" = \'Standard Plus\';',
  'UPDATE "rate_variants" SET "name" = \'Executive plus\' WHERE "name" = \'Executive Plus\';',
  'UPDATE "coming_soon" SET "title" = \'Summer hut\' WHERE "title" = \'Summer Hut\';',
];

export async function POST(req: Request) {
  const want = process.env.OPS_MIGRATE_TOKEN;
  if (!want || want.length < 32 || req.headers.get('x-ops-token') !== want) return new Response('Not found', { status: 404 });
  await withTransactionDb(async (tx) => {
    for (const s of STATEMENTS) await tx.execute(sql.raw(s));
  });
  return Response.json({ ok: true, applied: STATEMENTS.length });
}
