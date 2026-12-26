// One-time: applies migration 0010 on a database the deploy workflow can't reach.
// Inert unless OPS_MIGRATE_TOKEN is set; every statement is safe to run twice.
import { sql } from 'drizzle-orm';
import { withTransactionDb } from '@/server/platform/db';

const STATEMENTS: string[] = [
  "UPDATE \"settings\" SET \"value\" = to_jsonb(replace(\"value\" #>> '{}', 'No. 1 Wisepak', 'No. 5 Wisepak')) WHERE \"key\" = 'contact.address' AND \"value\" #>> '{}' LIKE '%No. 1 Wisepak%';",
  'UPDATE "settings" SET "value" = \'"awiseltd@yahoo.com"\'::jsonb WHERE "key" = \'contact.email\';',
  'UPDATE "content_blocks" SET "value" = replace("value", \'No. 1 Wisepak\', \'No. 5 Wisepak\') WHERE "value" LIKE \'%No. 1 Wisepak%\';',
];

export async function POST(req: Request) {
  const want = process.env.OPS_MIGRATE_TOKEN;
  if (!want || want.length < 32 || req.headers.get('x-ops-token') !== want) return new Response('Not found', { status: 404 });
  await withTransactionDb(async (tx) => {
    for (const s of STATEMENTS) await tx.execute(sql.raw(s));
  });
  return Response.json({ ok: true, applied: STATEMENTS.length });
}
