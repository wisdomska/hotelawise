// One-time: applies migration 0010 on a database the deploy workflow can't reach.
// Inert unless OPS_MIGRATE_TOKEN is set; every statement is safe to run twice.
import { sql } from 'drizzle-orm';
import { withTransactionDb } from '@/server/platform/db';

const STATEMENTS: string[] = [
  'CREATE TABLE IF NOT EXISTS "extras_items" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "name" text NOT NULL, "category" text DEFAULT \'Other\' NOT NULL, "price_pesewas" integer DEFAULT 0 NOT NULL, "stock" integer DEFAULT 0 NOT NULL, "low_stock_at" integer DEFAULT 5 NOT NULL, "archived" boolean DEFAULT false NOT NULL, "position" smallint DEFAULT 0 NOT NULL, "created_at" timestamp with time zone DEFAULT now() NOT NULL, CONSTRAINT "extras_items_stock_ck" CHECK ("stock" >= 0), CONSTRAINT "extras_items_price_ck" CHECK ("price_pesewas" >= 0));',
  'CREATE TABLE IF NOT EXISTS "extras_moves" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "item_id" uuid NOT NULL REFERENCES "extras_items"("id"), "kind" text NOT NULL, "delta" integer NOT NULL, "booking_id" uuid REFERENCES "bookings"("id") ON DELETE SET NULL, "note" text DEFAULT \'\' NOT NULL, "by_user_id" text REFERENCES "user"("id"), "created_at" timestamp with time zone DEFAULT now() NOT NULL);',
  'CREATE INDEX IF NOT EXISTS "extras_moves_created_idx" ON "extras_moves" ("created_at");',
  "INSERT INTO \"extras_items\" (\"name\", \"category\", \"position\") SELECT v.name, v.category, v.pos FROM (VALUES ('Bottled water', 'Drinks', 1), ('Toothpaste', 'Toiletries', 2), ('Toothbrush', 'Toiletries', 3), ('Body lotion', 'Toiletries', 4)) AS v(name, category, pos) WHERE NOT EXISTS (SELECT 1 FROM \"extras_items\");",
];

export async function POST(req: Request) {
  const want = process.env.OPS_MIGRATE_TOKEN;
  if (!want || want.length < 32 || req.headers.get('x-ops-token') !== want) return new Response('Not found', { status: 404 });
  await withTransactionDb(async (tx) => {
    for (const s of STATEMENTS) await tx.execute(sql.raw(s));
  });
  return Response.json({ ok: true, applied: STATEMENTS.length });
}
