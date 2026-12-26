// One-time: applies migration 0010 on a database the deploy workflow can't reach.
// Inert unless OPS_MIGRATE_TOKEN is set; every statement is safe to run twice.
import { sql } from 'drizzle-orm';
import { withTransactionDb } from '@/server/platform/db';

const STATEMENTS: string[] = [
  'ALTER TABLE "venues" ADD COLUMN IF NOT EXISTS "retired" boolean DEFAULT false NOT NULL;',
  'UPDATE "venues" SET "name" = \'Shops\'\' Compound\' WHERE "slug" = \'compound\' AND "name" = \'Event compound\';',
  'UPDATE "venues" SET "name" = \'Top Floor Conference Room\', "label" = \'Top floor\' WHERE "slug" = \'conference\' AND "name" = \'Conference room\';',
  'INSERT INTO "venues" ("slug", "name", "label", "description", "capacity_max", "hire_pesewas", "position") VALUES (\'events-hall\', \'Events Hall\', \'\', \'\', 200, 0, 2) ON CONFLICT ("slug") DO NOTHING;',
];

export async function POST(req: Request) {
  const want = process.env.OPS_MIGRATE_TOKEN;
  if (!want || want.length < 32 || req.headers.get('x-ops-token') !== want) return new Response('Not found', { status: 404 });
  await withTransactionDb(async (tx) => {
    for (const s of STATEMENTS) await tx.execute(sql.raw(s));
  });
  return Response.json({ ok: true, applied: STATEMENTS.length });
}
