'use server';
// Extras (D-88): items, prices, deliveries and count corrections.
import { z } from 'zod';
import { done } from '@/lib/admin/result';
import { act, read } from '@/server/admin/act';
import { IMPORT_CATEGORIES, IMPORT_MAX_ROWS } from '@/lib/extras-import';
import { changeStock, EXTRA_CATEGORIES, extrasForSale, importExtras, planImport, retireExtra, saveExtra } from '@/server/admin/extras';

const cedis = (v: string) => Math.round(Number(String(v).replace(/[^0-9.]/g, '')) * 100);

const itemSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(60),
  category: z.enum(EXTRA_CATEGORIES),
  price: z.string().max(12),
  lowAt: z.string().max(6),
  stock: z.string().max(6).optional(),
});

export async function saveExtraAction(raw: z.input<typeof itemSchema>) {
  const i = itemSchema.parse(raw);
  const price = cedis(i.price);
  if (!Number.isFinite(price) || price < 0) return { ok: false as const, error: 'Check the price.', fields: { price: 'Check the price.' } };
  return act('extras.edit', async (tx, who) => {
    const r = await saveExtra(tx, who, {
      id: i.id,
      name: i.name,
      category: i.category,
      price,
      lowAt: Math.floor(Number(i.lowAt) || 0),
      stock: Math.floor(Number(i.stock) || 0),
    });
    return done(i.id ? `${r.name} saved.` : `${r.name} added.`);
  });
}

export async function changeStockAction(raw: { id: string; mode: 'restock' | 'count'; qty: string; note: string }) {
  const id = z.string().uuid().parse(raw.id);
  const mode = z.enum(['restock', 'count']).parse(raw.mode);
  const qty = Number(String(raw.qty).trim());
  if (!Number.isFinite(qty) || raw.qty.trim() === '')
    return { ok: false as const, error: 'Enter a number.', fields: { qty: 'Enter a number.' } };
  return act(mode === 'restock' ? 'extras.stock' : 'extras.edit', async (tx, who) => {
    const r = await changeStock(tx, who, { id, mode, qty, note: String(raw.note ?? '').slice(0, 200) });
    return done(mode === 'restock' ? `${r.name} restocked.` : `${r.name} count corrected.`, `${r.stock} in stock.`);
  });
}

export async function retireExtraAction(id: string) {
  return act('extras.edit', async (tx, who) => {
    const r = await retireExtra(tx, who, z.string().uuid().parse(id));
    return done(`${r.name} removed.`, 'Past sales keep their records.');
  });
}

/** The item list on Record a payment. */
export async function loadExtrasForSale() {
  return read('bookings.payment.desk', (d) => extrasForSale(d));
}

const n = (max: number) => z.number().int().min(0).max(max).nullable();
const importSchema = z
  .array(
    z.object({
      line: z.number().int().min(1),
      name: z.string().trim().min(2).max(60),
      category: z.enum(IMPORT_CATEGORIES).nullable(),
      price: n(100_000_000),
      stock: n(100_000),
      lowAt: n(100_000),
    }),
  )
  .min(1)
  .max(IMPORT_MAX_ROWS);

/** What an upload would add and update, for the preview (D-93). */
export async function previewImportAction(raw: unknown) {
  const items = importSchema.parse(raw);
  return read('extras.edit', (d) => planImport(d, items));
}

export async function importExtrasAction(raw: { items: unknown; stockMode: string }) {
  const items = importSchema.parse(raw.items);
  const stockMode = z.enum(['add', 'set']).parse(raw.stockMode);
  return act('extras.edit', async (tx, who) => {
    const r = await importExtras(tx, who, { items, stockMode });
    return done('Items imported.', `${r.added} added · ${r.updated} updated.`);
  });
}
