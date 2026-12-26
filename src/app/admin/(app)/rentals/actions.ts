'use server';
// Rental order, inventory and venue actions for the events desk.
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { done } from '@/lib/admin/result';
import { DESK_METHODS, ENQUIRY_STAGE, METHOD, RENTAL_STATUS, type EnquiryStage, type Method } from '@/lib/admin/labels';
import { formatGhs } from '@/lib/money';
import { act, AdminError, read } from '@/server/admin/act';
import {
  advanceOrder,
  cancelOrder,
  completeReturn,
  deleteOrder,
  moveOrderBack,
  orderDetail,
  recordOrderPayment,
  saveItem,
  sendQuote,
  setEnquiryNote,
  setEnquiryStage,
  setItemImage,
  setOrderNote,
  setRepair,
  enquiries,
  removeVenue,
  saveVenue,
} from '@/server/admin/rentals';
import { isUploadedId } from '@/server/admin/cloudinary';
import { issueRefund } from '@/server/admin/refunds';
import * as s from '@/server/db/schema';
import { db } from '@/server/platform/db';
import { rentalStatusChanged } from '@/server/services/notify';
import { contactAndTemplate } from '@/server/services/payment-flow';
import { orderBy } from '@/server/services/rentals';

const ref = z.string().regex(/^AWR-[A-Z0-9]{3,8}$/);
const eref = z.string().regex(/^EQ-[A-Z0-9]{3,8}$/);
const method = z.enum(DESK_METHODS as [Method, ...Method[]]);
const cedis = (v: string) => Math.round(Number(String(v).replace(/[^\d.]/g, '')) * 100);

export async function loadOrder(r: string) {
  if (!ref.safeParse(r).success) return null;
  return read('rentals.view', async (d, who) => {
    const o = await orderDetail(d, r);
    return o ? { ...o, isSuper: who.isSuper } : null;
  });
}

/** Tells the customer about a status change, after the change has committed. */
async function tellCustomer(id: string, to: 'ready_for_pickup' | 'collected' | 'completed', refund = 0) {
  try {
    const o = await orderBy(await db(), { id });
    if (!o) return;
    const { contact, hours } = await contactAndTemplate();
    await rentalStatusChanged(o, to, contact, hours, refund);
  } catch (e) {
    console.error('rental status message failed', e);
  }
}

export async function advanceOrderAction(r: string) {
  const res = await act('rentals.status', async (tx, who) => {
    const { to, id } = await advanceOrder(tx, who, ref.parse(r));
    return done(`${r}: ${RENTAL_STATUS[to]}.`, 'The customer gets a message.', { to, id });
  });
  if (res.ok) {
    const { to, id } = res.data as { to: string; id: string };
    if (to === 'ready_for_pickup' || to === 'collected') await tellCustomer(id, to);
    return { ...res, data: undefined };
  }
  return res;
}

export async function orderBackAction(r: string, reason: string) {
  return act('rentals.status', async (tx, who) => {
    const { to } = await moveOrderBack(tx, who, ref.parse(r), reason.slice(0, 300));
    return done(`${r} moved back.`, `Now "${RENTAL_STATUS[to]}".`);
  });
}

export async function orderPaymentAction(raw: { ref: string; method: string; txn: string; password?: string }) {
  const m = method.parse(raw.method);
  if (m !== 'cash' && raw.txn.trim().length < 4)
    return { ok: false as const, error: 'Enter the transaction ID.', fields: { txn: 'Enter the transaction ID.' } };
  return act(
    'rentals.payment.desk',
    async (tx, who) => {
      const out = await recordOrderPayment(tx, who, { ref: ref.parse(raw.ref), method: m, txn: raw.txn.trim() });
      return done('Payment recorded.', `${formatGhs(out.amount)} · ${METHOD[m]}`);
    },
    // No password for recording a payment (D-91).
    {},
  );
}

export async function returnChecklistAction(raw: {
  ref: string;
  rows: { itemId: string; back: number; damaged: number }[];
  password: string;
}) {
  const rows = z
    .array(z.object({ itemId: z.string().uuid(), back: z.number().int().min(0), damaged: z.number().int().min(0) }))
    .max(50)
    .parse(raw.rows);
  // Whoever may refund (Super Admins, refund-enabled staff types) refunds on the spot and confirms
  // their password; everyone else only submits for approval.
  const isSuper = (await read('rentals.refund', async () => true)) ?? false;
  const res = await act(
    'rentals.checklist',
    async (tx, who) => {
      const out = await completeReturn(tx, { ...who, isSuper }, { ref: ref.parse(raw.ref), rows });
      const data = { to: out.to, id: out.id, refund: out.failed ? 0 : out.refund };
      if (isSuper)
        return done(
          'Order completed.',
          out.failed
            ? `Paystack couldn’t send ${formatGhs(out.failed)}; pay that back by hand.`
            : out.refund
              ? `${formatGhs(out.refund)} refunded to the customer.`
              : 'No deposit to refund.',
          data,
        );
      return done(
        'Checklist submitted.',
        out.refund ? `Refund of ${formatGhs(out.refund)} sent for approval.` : 'No deposit to refund.',
        data,
      );
    },
    isSuper ? { password: raw.password } : {},
  );
  if (res.ok) {
    const d = res.data as { to: string; id: string; refund: number };
    if (d.to === 'completed') await tellCustomer(d.id, 'completed', d.refund);
    return { ...res, data: undefined };
  }
  return res;
}

export async function cancelOrderAction(r: string) {
  return act('rentals.status', async (tx, who) => {
    const out = await cancelOrder(tx, who, ref.parse(r));
    return done(
      `${r} cancelled.`,
      out.paid ? `They paid ${formatGhs(out.paid)}. Refund it from the order if needed.` : 'The items go back into stock.',
    );
  });
}

export async function deleteOrderAction(r: string) {
  return act('rentals.delete', async (tx, who) => {
    await deleteOrder(tx, who, ref.parse(r));
    return done(`${r} deleted.`);
  });
}

export async function saveOrderNote(r: string, note: string) {
  return act('rentals.status', async (tx, who) => {
    await setOrderNote(tx, who, ref.parse(r), note.slice(0, 2000));
    return done('Note saved.');
  });
}

export async function refundOrderAction(raw: { ref: string; amount: string; reason: string; password: string }) {
  const amount = cedis(raw.amount);
  if (!(amount > 0)) return { ok: false as const, error: 'Enter an amount above 0.', fields: { amount: 'Enter an amount above 0.' } };
  return act(
    'rentals.refund',
    async (tx, who) => {
      const r = ref.parse(raw.ref);
      const [o] = await tx
        .select({ id: s.rentalOrders.id, who: s.rentalOrders.collectorName })
        .from(s.rentalOrders)
        .where(eq(s.rentalOrders.ref, r));
      if (!o) throw new AdminError('That order no longer exists.');
      try {
        const out = await issueRefund(tx, who, {
          target: { orderId: o.id },
          label: `${r} · ${o.who}`,
          amount,
          reason: raw.reason.slice(0, 120),
        });
        return done(
          'Refund issued.',
          out.failed ? `Paystack couldn’t send ${formatGhs(out.failed)}; pay it back by hand.` : `${formatGhs(amount)} on its way back.`,
        );
      } catch (e) {
        if (e instanceof Error && e.name === 'RefundError') throw new AdminError(e.message, { amount: e.message });
        throw e;
      }
    },
    { password: raw.password },
  );
}

/* ── inventory ── */

export async function repairAction(itemId: string, delta: 1 | -1) {
  return act(
    'inventory.repair',
    async (tx, who) => {
      const { name } = await setRepair(tx, who, z.string().uuid().parse(itemId), delta);
      return done(delta > 0 ? `1 ${name.toLowerCase()} sent for repair.` : `1 ${name.toLowerCase()} back in stock.`);
    },
    { site: true },
  );
}

export async function saveItemAction(raw: {
  id: string | null;
  name: string;
  spec: string;
  price: string;
  deposit: string;
  stock: string;
  /** A photo just uploaded in the form; left out to keep the current one. */
  imageId?: string | null;
}) {
  const errs: Record<string, string> = {};
  if (raw.name.trim().length < 2) errs.name = 'Give the item a name.';
  const price = cedis(raw.price);
  const deposit = cedis(raw.deposit);
  const stock = Math.floor(Number(raw.stock));
  if (!(price > 0)) errs.price = 'Price must be more than 0.';
  if (raw.deposit.trim() === '' || !(deposit >= 0)) errs.deposit = 'Enter a number.';
  if (raw.stock.trim() === '' || !(stock >= 0)) errs.stock = 'Enter a number.';
  // Only photos from our own signed inventory uploads.
  if (raw.imageId && (raw.imageId.length > 200 || !isUploadedId(raw.imageId, 'inventory')))
    errs.photo = 'That photo didn’t come from an upload here.';
  if (Object.keys(errs).length) return { ok: false as const, error: 'Check the highlighted fields.', fields: errs };
  return act(
    'inventory.edit',
    async (tx, who) => {
      const out = await saveItem(tx, who, {
        id: raw.id,
        name: raw.name.trim(),
        spec: raw.spec.trim().slice(0, 120),
        price,
        deposit,
        stock,
        imageId: raw.imageId || undefined,
      });
      return out.created
        ? done(`${raw.name.trim()} added.`, 'It’s on the rentals page now.')
        : done('Item saved.', 'Live on the rentals page.');
    },
    { site: true },
  );
}

export async function setItemImageAction(itemId: string, imageId: string) {
  // Only photos from our own signed inventory uploads.
  if (!isUploadedId(imageId, 'inventory')) return { ok: false as const, error: 'That photo didn’t come from an upload here.' };
  return act(
    'inventory.edit',
    async (tx, who) => {
      const { name } = await setItemImage(tx, who, z.string().uuid().parse(itemId), z.string().max(200).parse(imageId));
      return done('Photo updated.', `${name} on the rentals page.`);
    },
    { site: true },
  );
}

/* ── venues (D-70) ── */

const wholeGuests = (v: string) => {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 1 && n <= 5000 ? n : NaN;
};

export async function saveVenueAction(raw: {
  slug: string | null;
  name: string;
  label: string;
  description: string;
  min: string;
  max: string;
  hire: string;
  imageId?: string | null;
}) {
  const errs: Record<string, string> = {};
  if (raw.name.trim().length < 2) errs.name = 'Give the venue a name.';
  const min = wholeGuests(raw.min);
  const max = wholeGuests(raw.max);
  const hire = cedis(raw.hire);
  if (Number.isNaN(min)) errs.min = 'A whole number of guests, or leave it blank.';
  if (max == null || Number.isNaN(max)) errs.max = 'Enter the most guests it holds.';
  if (!errs.min && !errs.max && min != null && max != null && min > max) errs.min = 'Must be below the most guests.';
  if (!(hire >= 0) || raw.hire.trim() === '') errs.hire = 'Enter the hire per day (0 if quoted case by case).';
  if (raw.imageId && (raw.imageId.length > 200 || !isUploadedId(raw.imageId, 'venues')))
    errs.photo = 'That photo didn’t come from an upload here.';
  if (raw.slug !== null && !/^[a-z0-9-]{1,60}$/.test(raw.slug)) return { ok: false as const, error: 'That venue doesn’t exist.' };
  if (Object.keys(errs).length) return { ok: false as const, error: 'Check the highlighted fields.', fields: errs };
  return act(
    'inventory.edit',
    async (tx, who) => {
      const out = await saveVenue(tx, who, {
        slug: raw.slug,
        name: raw.name.trim().slice(0, 60),
        label: raw.label.trim().slice(0, 60),
        description: raw.description.trim().slice(0, 1200),
        min: min as number | null,
        max: max as number,
        hire,
        imageId: raw.imageId || undefined,
      });
      return out.created
        ? done(`${raw.name.trim()} added.`, 'Guests can enquire about it on the rentals page now.')
        : done('Venue saved.', 'Live on the website.');
    },
    { site: true },
  );
}

export async function removeVenueAction(slug: string) {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return { ok: false as const, error: 'That venue doesn’t exist.' };
  return act(
    'inventory.edit',
    async (tx, who) => {
      const r = await removeVenue(tx, who, slug);
      return done(
        `${r.name} removed.`,
        r.retired ? 'It’s off the website. Past enquiries keep it on their records.' : 'It’s off the website.',
      );
    },
    { site: true },
  );
}

/* ── venue enquiries ── */

export async function loadEnquiry(r: string) {
  if (!eref.safeParse(r).success) return null;
  return read('venues.view', async (d) => (await enquiries(d)).find((e) => e.ref === r) ?? null);
}

export async function enquiryStageAction(r: string, to: string, reason?: string) {
  const stage = z.enum(['new', 'quoted', 'deposit_paid', 'done', 'lost']).parse(to) as EnquiryStage;
  return act('venues.pipeline', async (tx, who) => {
    await setEnquiryStage(tx, who, eref.parse(r), stage, reason?.slice(0, 300));
    return done(`${r}: ${ENQUIRY_STAGE[stage]}.`);
  });
}

export async function sendQuoteAction(raw: { ref: string; lines: { label: string; qty: number; unit: number }[] }) {
  const lines = z
    .array(z.object({ label: z.string().max(80), qty: z.number().int().min(0).max(5000), unit: z.number().int().min(0).max(100_000_000) }))
    .max(20)
    .parse(raw.lines);
  return act('venues.quote', async (tx, who) => {
    const { total } = await sendQuote(tx, who, { ref: eref.parse(raw.ref), lines });
    return done('Quote saved.', `${formatGhs(total)}. Call or WhatsApp the customer with it.`);
  });
}

export async function saveEnquiryNote(r: string, note: string) {
  return act('venues.pipeline', async (tx, who) => {
    await setEnquiryNote(tx, who, eref.parse(r), note.slice(0, 2000));
    return done('Note saved.');
  });
}
