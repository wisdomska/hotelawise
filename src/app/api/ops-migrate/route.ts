// One-time: applies migration 0010 on a database the deploy workflow can't reach.
// Inert unless OPS_MIGRATE_TOKEN is set; every statement is safe to run twice.
import { sql } from 'drizzle-orm';
import { withTransactionDb } from '@/server/platform/db';

const STATEMENTS: string[] = [
  'INSERT INTO "extras_moves" ("item_id", "kind", "delta", "note") SELECT "id", \'adjust\', 10 - "stock", \'Stock set to 10 (owner request)\' FROM "extras_items" WHERE NOT "archived" AND "stock" <> 10;',
  'UPDATE "extras_items" SET "stock" = 10 WHERE NOT "archived" AND "stock" <> 10;',
];

export async function POST(req: Request) {
  const want = process.env.OPS_MIGRATE_TOKEN;
  if (!want || want.length < 32 || req.headers.get('x-ops-token') !== want) return new Response('Not found', { status: 404 });
  await withTransactionDb(async (tx) => {
    for (const s of STATEMENTS) await tx.execute(sql.raw(s));
  });
  return Response.json({ ok: true, applied: STATEMENTS.length });
}
