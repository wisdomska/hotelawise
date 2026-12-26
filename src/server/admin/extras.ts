// Extras: the hotel's own stock of drinks, water and toiletries sold to staying guests (D-88).
// Each change to stock is a move (sale, restock or count correction), so the page can show
// who took what out and when, and sales are tied to the booking they were charged to.
import 'server-only';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { formatGhs } from '@/lib/money';
import * as s from '@/server/db/schema';
import { audit } from '@/server/services/audit';
import type { AnyDb } from '@/server/services/holds';

export const EXTRA_CATEGORIES = ['Drinks', 'Toiletries', 'Other'] as const;
export type ExtraCategory = (typeof EXTRA_CATEGORIES)[number];

export type ExtraRow = {
  id: string;
  name: string;
  category: ExtraCategory;
  price: number;
  stock: number;
  lowAt: number;
  soldToday: number;
};

export type ExtraMove = {
  id: string;
  at: string;
  item: string;
  kind: 'sale' | 'restock' | 'adjust';
  delta: number;
  note: string;
  booking: string | null;
  by: string | null;
};

type Who = { id: string; name: string };

export class ExtrasError extends Error {
  override name = 'ExtrasError';
}

export async function listExtras(db: AnyDb, today: string): Promise<ExtraRow[]> {
  const rows = await db
    .select({
      id: s.extrasItems.id,
      name: s.extrasItems.name,
      category: s.extrasItems.category,
      price: s.extrasItems.pricePesewas,
      stock: s.extrasItems.stock,
      lowAt: s.extrasItems.lowStockAt,
      soldToday: sql<number>`coalesce((select -sum(m.delta) from extras_moves m where m.item_id = ${s.extrasItems.id}
        and m.kind = 'sale' and (m.created_at at time zone 'UTC')::date = ${today}::date), 0)::int`,
    })
    .from(s.extrasItems)
    .where(eq(s.extrasItems.archived, false))
    .orderBy(asc(s.extrasItems.category), asc(s.extrasItems.position), asc(s.extrasItems.name));
  return rows.map((r) => ({ ...r, soldToday: Number(r.soldToday) }));
}

export async function recentMoves(db: AnyDb, limit = 30): Promise<ExtraMove[]> {
  const rows = await db
    .select({
      id: s.extrasMoves.id,
      at: s.extrasMoves.createdAt,
      item: s.extrasItems.name,
      kind: s.extrasMoves.kind,
      delta: s.extrasMoves.delta,
      note: s.extrasMoves.note,
      booking: s.bookings.ref,
      by: s.user.name,
    })
    .from(s.extrasMoves)
    .innerJoin(s.extrasItems, eq(s.extrasItems.id, s.extrasMoves.itemId))
    .leftJoin(s.bookings, eq(s.bookings.id, s.extrasMoves.bookingId))
    .leftJoin(s.user, eq(s.user.id, s.extrasMoves.byUserId))
    .orderBy(desc(s.extrasMoves.createdAt))
    .limit(limit);
  return rows.map((r) => ({ ...r, at: new Date(r.at).toISOString() }));
}

export type ExtraInput = { id?: string; name: string; category: ExtraCategory; price: number; lowAt: number; stock?: number };

export async function saveExtra(db: AnyDb, by: Who, input: ExtraInput) {
  return db.transaction(async (tx) => {
    const name = input.name.trim();
    if (name.length < 2) throw new ExtrasError('Enter the item’s name.');
    if (input.price < 0) throw new ExtrasError('The price can’t be below 0.');
    if (input.id) {
      const [before] = await tx.select().from(s.extrasItems).where(eq(s.extrasItems.id, input.id));
      if (!before) throw new ExtrasError('That item no longer exists.');
      await tx
        .update(s.extrasItems)
        .set({ name, category: input.category, pricePesewas: input.price, lowStockAt: Math.max(0, input.lowAt) })
        .where(eq(s.extrasItems.id, input.id));
      await audit(tx, {
        actor: by,
        action: 'Edited extra',
        entity: 'extra',
        entityId: input.id,
        target: name,
        before: { name: before.name, price: formatGhs(before.pricePesewas) },
        after: { name, price: formatGhs(input.price) },
      });
      return { id: input.id, name };
    }
    const stock = Math.max(0, Math.floor(input.stock ?? 0));
    const [row] = await tx
      .insert(s.extrasItems)
      .values({ name, category: input.category, pricePesewas: input.price, lowStockAt: Math.max(0, input.lowAt), stock })
      .returning({ id: s.extrasItems.id });
    if (stock > 0)
      await tx.insert(s.extrasMoves).values({ itemId: row!.id, kind: 'restock', delta: stock, note: 'Opening stock', byUserId: by.id });
    await audit(tx, {
      actor: by,
      action: 'Added extra',
      entity: 'extra',
      entityId: row!.id,
      target: name,
      after: { price: formatGhs(input.price), stock: String(stock) },
    });
    return { id: row!.id, name };
  });
}

/** A delivery (qty > 0) or a count correction (set the stock to what's on the shelf). */
export async function changeStock(db: AnyDb, by: Who, input: { id: string; mode: 'restock' | 'count'; qty: number; note: string }) {
  return db.transaction(async (tx) => {
    const [it] = await tx.select().from(s.extrasItems).where(eq(s.extrasItems.id, input.id)).for('update');
    if (!it) throw new ExtrasError('That item no longer exists.');
    const qty = Math.floor(input.qty);
    let delta: number;
    if (input.mode === 'restock') {
      if (!(qty > 0)) throw new ExtrasError('Enter how many came in.');
      delta = qty;
    } else {
      if (!(qty >= 0)) throw new ExtrasError('Enter how many are on the shelf.');
      if (input.note.trim().length < 2) throw new ExtrasError('Say why the count changed.');
      delta = qty - it.stock;
      if (delta === 0) throw new ExtrasError('That’s already the stock.');
    }
    const stock = it.stock + delta;
    await tx.update(s.extrasItems).set({ stock }).where(eq(s.extrasItems.id, it.id));
    await tx.insert(s.extrasMoves).values({
      itemId: it.id,
      kind: input.mode === 'restock' ? 'restock' : 'adjust',
      delta,
      note: input.note.trim(),
      byUserId: by.id,
    });
    await audit(tx, {
      actor: by,
      action: input.mode === 'restock' ? 'Restocked extra' : 'Corrected extra count',
      entity: 'extra',
      entityId: it.id,
      target: it.name,
      before: { stock: String(it.stock) },
      after: { stock: String(stock), ...(input.note.trim() ? { reason: input.note.trim() } : {}) },
    });
    return { name: it.name, stock };
  });
}

export async function retireExtra(db: AnyDb, by: Who, id: string) {
  return db.transaction(async (tx) => {
    const [it] = await tx.select().from(s.extrasItems).where(eq(s.extrasItems.id, id));
    if (!it) throw new ExtrasError('That item no longer exists.');
    await tx.update(s.extrasItems).set({ archived: true }).where(eq(s.extrasItems.id, id));
    await audit(tx, { actor: by, action: 'Removed extra', entity: 'extra', entityId: id, target: it.name });
    return { name: it.name };
  });
}

/**
 * Take `qty` of an item out of stock for a booking. Returns what to put on the bill.
 * Runs inside the caller's transaction (the payment), so a refused sale saves nothing.
 */
export async function sellExtra(tx: AnyDb, by: Who, input: { itemId: string; qty: number; bookingId: string }) {
  const qty = Math.floor(input.qty);
  if (!(qty >= 1)) throw new ExtrasError('Enter how many they bought.');
  const [it] = await tx
    .select()
    .from(s.extrasItems)
    .where(and(eq(s.extrasItems.id, input.itemId), eq(s.extrasItems.archived, false)))
    .for('update');
  if (!it) throw new ExtrasError('That item is no longer sold.');
  if (it.pricePesewas <= 0) throw new ExtrasError(`${it.name} has no price yet. Set it on the Extras page.`);
  if (it.stock < qty) throw new ExtrasError(it.stock ? `Only ${it.stock} ${it.name} left in stock.` : `${it.name} is out of stock.`);
  await tx
    .update(s.extrasItems)
    .set({ stock: it.stock - qty })
    .where(eq(s.extrasItems.id, it.id));
  await tx.insert(s.extrasMoves).values({ itemId: it.id, kind: 'sale', delta: -qty, bookingId: input.bookingId, byUserId: by.id });
  return { description: qty > 1 ? `${qty} × ${it.name}` : it.name, qty, unit: it.pricePesewas, total: qty * it.pricePesewas };
}

/** What the payment form's item list shows: priced items, with what's left. */
export async function extrasForSale(db: AnyDb) {
  return db
    .select({ id: s.extrasItems.id, name: s.extrasItems.name, price: s.extrasItems.pricePesewas, stock: s.extrasItems.stock })
    .from(s.extrasItems)
    .where(and(eq(s.extrasItems.archived, false), sql`${s.extrasItems.pricePesewas} > 0`))
    .orderBy(asc(s.extrasItems.category), asc(s.extrasItems.position), asc(s.extrasItems.name));
}
