import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import * as s from '@/server/db/schema';

vi.mock('server-only', () => ({}));
const SETTINGS: Record<string, unknown> = { 'hotel.checkIn': '14:00', 'rentals.pickupFromHour': 8, 'rentals.returnByHour': 18 };
vi.mock('@/server/content/site-data', () => ({ getSiteDataFresh: async () => ({}), setting: (_: unknown, k: string) => SETTINGS[k] }));
vi.mock('@/server/content/contact', () => ({ contactFrom: () => ({ phone: '055 555 7090', email: 'desk@hotelawise.com' }) }));
const notify = {
  checkInReminder: vi.fn(async () => true),
  pickupReminder: vi.fn(async () => true),
  returnReminder: vi.fn(async () => true),
  orderReleased: vi.fn(async () => undefined),
};
vi.mock('@/server/services/notify', () => notify);

const { releaseUnpaidPickups, sendReminders } = await import('@/server/services/reminders');
const { housekeeping } = await import('@/server/services/housekeeping');
const { createDeskBooking, checkInBooking, checkOutBooking, recordBookingPayment, bookingDetail } = await import('@/server/admin/bookings');
const { placeRentalOrder } = await import('@/server/services/rentals');
const { freshDb } = await import('./db');

let h: Awaited<ReturnType<typeof freshDb>>;
const SECRET = 'jobs-secret-0123456789';
const TODAY = '2027-03-10';
const SEVEN = new Date('2027-03-10T07:00:00Z');
const desk = { id: 'desk-user', name: 'Kojo Asante' };
let n = 0;

beforeAll(async () => {
  h = await freshDb('jobs');
  await h.db.insert(s.user).values({ id: desk.id, name: desk.name, email: 'kojo@example.com' } as never);
  const [t] = await h.db
    .insert(s.roomTypes)
    .values({ code: 'STD', name: 'Standard', beds: '1 queen', sleeps: 2, bathroom: 'Shower' })
    .returning();
  const [v] = await h.db
    .insert(s.rateVariants)
    .values({ roomTypeId: t!.id, code: 'STD', displayCode: 'STD', name: 'Standard', pricePesewas: 15000 })
    .returning();
  await h.db.insert(s.rooms).values([
    { number: '101', rateVariantId: v!.id },
    { number: '102', rateVariantId: v!.id },
  ]);
  await h.db
    .insert(s.rentalItems)
    .values({ slug: 'canopy', name: 'Canopy', pricePerDayPesewas: 25000, depositPerUnitPesewas: 10000, stockTotal: 6, position: 0 });
});
afterAll(async () => h?.drop());
beforeEach(() => Object.values(notify).forEach((f) => f.mockClear()));

const book = (room: string, checkIn: string) =>
  createDeskBooking(
    h.db,
    desk,
    {
      guest: { name: 'Yaw Darko', phoneE164: '+233244123456', email: null },
      variant: 'STD',
      checkIn,
      nights: 1,
      guests: 1,
      room,
      source: 'phone',
      pay: null,
      refSecret: SECRET,
    },
    new Date('2027-03-09T12:00:00Z'),
  );

const order = (starts: string, ends: string, payMode: 'online' | 'at_pickup' = 'at_pickup') =>
  placeRentalOrder(h.db, {
    starts,
    ends,
    cart: { canopy: 1 },
    packs: [],
    collector: { name: 'Abena Owusu', phoneE164: '+233244000111', email: null },
    occasion: 'Wedding',
    payMode,
    publicToken: `job-${++n}-xxxxxxxxxxxxxxxx`,
    refSecret: SECRET,
    now: new Date('2027-03-01T09:00:00Z'),
  });

describe('07:00 reminders', () => {
  it('reminds tomorrow’s arrivals, pickups and returns once each', async () => {
    const stay = await book('101', '2027-03-11');
    await book('102', '2027-03-12'); // not tomorrow
    const pickup = await order('2027-03-11', '2027-03-11');
    const out = await order('2027-03-09', '2027-03-10');
    await h.db.update(s.rentalOrders).set({ status: 'collected', paidPesewas: out.totalPesewas }).where(eq(s.rentalOrders.id, out.id));

    expect(await sendReminders(h.db, TODAY, SEVEN)).toEqual({ checkIn: 1, pickup: 1, returns: 1 });
    expect(notify.checkInReminder).toHaveBeenCalledWith(expect.objectContaining({ ref: stay.ref }), expect.anything(), '14:00');
    expect(notify.pickupReminder).toHaveBeenCalledWith(expect.objectContaining({ id: pickup.id }), expect.anything(), {
      pickupFrom: 8,
      returnBy: 18,
    });
    expect(notify.returnReminder).toHaveBeenCalledWith(expect.objectContaining({ id: out.id }), expect.anything(), expect.anything());

    // A second run (a retried cron) sends nothing.
    expect(await sendReminders(h.db, TODAY, SEVEN)).toEqual({ checkIn: 0, pickup: 0, returns: 0 });
  });

  it('tries again tomorrow when nothing could be sent', async () => {
    await order('2027-03-11', '2027-03-12');
    notify.pickupReminder.mockResolvedValueOnce(false);
    expect((await sendReminders(h.db, TODAY, SEVEN)).pickup).toBe(0);
    expect((await sendReminders(h.db, TODAY, SEVEN)).pickup).toBe(1);
  });
});

describe('10:00 release of unpaid pay-at-pickup orders', () => {
  it('cancels only unpaid at-pickup orders whose hold has passed, logs and tells the customer', async () => {
    // The reminder tests' pickups on the 11th lapsed long ago.
    expect(await releaseUnpaidPickups(h.db, new Date('2027-03-14T12:00:00Z'))).toBe(2);
    notify.orderReleased.mockClear();
    const lapsed = await order('2027-03-15', '2027-03-15');
    const paid = await order('2027-03-15', '2027-03-15');
    await h.db.update(s.rentalOrders).set({ paidPesewas: paid.totalPesewas }).where(eq(s.rentalOrders.id, paid.id));
    const later = await order('2027-03-16', '2027-03-16');

    expect(await releaseUnpaidPickups(h.db, new Date('2027-03-15T09:59:00Z'))).toBe(0);
    expect(await releaseUnpaidPickups(h.db, new Date('2027-03-15T10:00:00Z'))).toBe(1);
    const rows = await h.db.select().from(s.rentalOrders);
    const status = (id: string) => rows.find((r) => r.id === id)!.status;
    expect([status(lapsed.id), status(paid.id), status(later.id)]).toEqual(['cancelled', 'reserved', 'reserved']);
    const ev = (await h.db.select().from(s.orderStatusEvents).where(eq(s.orderStatusEvents.orderId, lapsed.id))).find(
      (e) => e.to === 'cancelled',
    );
    expect(ev).toMatchObject({ from: 'reserved', to: 'cancelled', reason: 'Not paid by 10:00 on pickup day' });
    const audits = await h.db.select().from(s.auditLog).where(eq(s.auditLog.entityId, lapsed.id));
    expect(audits.map((a) => [a.action, a.actorName])).toContainEqual(['Released unpaid order', 'System']);
    expect(notify.orderReleased).toHaveBeenCalledTimes(1);
    expect(await releaseUnpaidPickups(h.db, new Date('2027-03-15T10:15:00Z'))).toBe(0);
  });
});

describe('02:00 housekeeping', () => {
  it('prunes spent codes, finished limits, expired sessions and old sign-in history only', async () => {
    const now = new Date('2027-03-10T02:00:00Z');
    const old = new Date('2026-01-01T00:00:00Z');
    const soon = new Date('2027-03-10T03:00:00Z');
    await h.db.insert(s.rateLimits).values([
      { key: 'done', count: 3, resetAt: old },
      { key: 'live', count: 1, resetAt: soon },
    ]);
    await h.db.insert(s.verification).values([
      { id: 'v-old', identifier: 'x', value: 'y', expiresAt: old },
      { id: 'v-live', identifier: 'x', value: 'y', expiresAt: soon },
    ] as never);
    await h.db.insert(s.session).values([
      { id: 's-old', token: 't-old', userId: desk.id, expiresAt: old },
      { id: 's-live', token: 't-live', userId: desk.id, expiresAt: soon },
    ] as never);
    await h.db.insert(s.loginEvents).values([
      { userId: desk.id, email: 'kojo@example.com', success: true, at: old },
      { userId: desk.id, email: 'kojo@example.com', success: true, at: now },
    ] as never);

    const swept = await housekeeping(h.db, now);
    expect(swept).toMatchObject({ limits: 1, verifications: 1, sessions: 1, logins: 1 });
    expect((await h.db.select().from(s.rateLimits)).map((r) => r.key)).toEqual(['live']);
    expect((await h.db.select().from(s.session)).map((r) => r.id)).toEqual(['s-live']);
    expect(await h.db.select().from(s.loginEvents)).toHaveLength(1);
  });
});

describe('desk check-in and check-out times (D-80)', () => {
  it('records the exact check-in and check-out times', async () => {
    const { ref } = await book('102', '2027-03-20');
    const inAt = new Date('2027-03-20T13:42:00Z');
    const b = await bookingDetail(h.db, ref);
    await recordBookingPayment(h.db, desk, { ref, amount: b!.total, method: 'cash', txn: '' }, inAt);
    await checkInBooking(h.db, desk, ref, inAt);
    const outAt = new Date('2027-03-21T10:05:00Z');
    await checkOutBooking(h.db, desk, ref, outAt);
    const done = await bookingDetail(h.db, ref);
    expect(done).toMatchObject({ checkedInAt: inAt.toISOString(), checkedOutAt: outAt.toISOString() });
  });
});

describe('desk booking with check-in in one save (D-82)', () => {
  it('creates and checks in together, or does neither', async () => {
    const at = new Date('2027-05-14T09:30:00Z');
    const ref = await h.db.transaction(async (tx) => {
      const { ref } = await createDeskBooking(
        tx,
        desk,
        {
          guest: { name: 'Ama Owusu', phoneE164: '+233244123457', email: null },
          variant: 'STD',
          checkIn: '2027-05-14',
          nights: 1,
          guests: 1,
          room: '101',
          source: 'walk_in',
          pay: { method: 'cash', txn: '' },
          refSecret: SECRET,
        },
        at,
      );
      await checkInBooking(tx, desk, ref, at);
      return ref;
    });
    expect(await bookingDetail(h.db, ref)).toMatchObject({ status: 'checked_in', checkedInAt: at.toISOString() });

    // A walk-in for tomorrow can't be checked in today, so nothing is saved.
    let failedRef = '';
    await expect(
      h.db.transaction(async (tx) => {
        const { ref } = await createDeskBooking(
          tx,
          desk,
          {
            guest: { name: 'Kofi Mensah', phoneE164: '+233244123458', email: null },
            variant: 'STD',
            checkIn: '2027-05-15',
            nights: 1,
            guests: 1,
            room: '102',
            source: 'walk_in',
            pay: null,
            refSecret: SECRET,
          },
          at,
        );
        failedRef = ref;
        await checkInBooking(tx, desk, ref, at);
      }),
    ).rejects.toThrow('arrival day');
    expect(await bookingDetail(h.db, failedRef)).toBeNull();
  });
});

describe('payment before check-in, and drinks on the bill (D-86, D-87)', () => {
  it('refuses check-in while money is due, then adds drinks and takes payment together', async () => {
    const at = new Date('2027-06-02T10:00:00Z');
    const { ref } = await book('101', '2027-06-02');
    await expect(checkInBooking(h.db, desk, ref, at)).rejects.toThrow('still due');
    const b = await bookingDetail(h.db, ref);
    await recordBookingPayment(h.db, desk, { ref, amount: b!.total, method: 'momo', txn: '8291034475', note: 'room' }, at);
    await checkInBooking(h.db, desk, ref, at);
    await recordBookingPayment(h.db, desk, { ref, amount: 1500, method: 'cash', txn: '', note: '2 bottles of water', extras: true }, at);
    const after = await bookingDetail(h.db, ref);
    expect(after!.total).toBe(b!.total + 1500);
    expect(after!.paid).toBe(after!.total);
    await expect(
      recordBookingPayment(h.db, desk, { ref, amount: 500, method: 'cash', txn: '', note: '', extras: true }, at),
    ).rejects.toThrow('what they bought');
  });
});

describe('Extras stock sold to a booking (D-88)', () => {
  it('prices the item, charges the booking, takes stock, and refuses more than is left', async () => {
    const { saveExtra, changeStock, listExtras } = await import('@/server/admin/extras');
    const at = new Date('2027-07-01T10:00:00Z');
    const { id } = await saveExtra(h.db, desk, { name: 'Voltic water', category: 'Drinks', price: 500, lowAt: 2, stock: 3 });
    await changeStock(h.db, desk, { id, mode: 'restock', qty: 2, note: '' });
    const { ref } = await book('102', '2027-07-01');
    const b = await bookingDetail(h.db, ref);
    await recordBookingPayment(h.db, desk, { ref, amount: b!.total, method: 'cash', txn: '' }, at);
    await recordBookingPayment(h.db, desk, { ref, amount: 0, method: 'cash', txn: '', note: '', extras: true, item: { id, qty: 4 } }, at);
    const after = await bookingDetail(h.db, ref);
    expect(after!.total).toBe(b!.total + 2000);
    expect(after!.paid).toBe(after!.total);
    const item = (await listExtras(h.db, '2027-07-01')).find((i) => i.id === id);
    expect(item!.stock).toBe(1);
    await expect(
      recordBookingPayment(h.db, desk, { ref, amount: 0, method: 'cash', txn: '', extras: true, item: { id, qty: 2 } }, at),
    ).rejects.toThrow('Only 1');
    await expect(changeStock(h.db, desk, { id, mode: 'count', qty: 0, note: '' })).rejects.toThrow('why');
    await changeStock(h.db, desk, { id, mode: 'count', qty: 0, note: '1 broken' });
    expect((await listExtras(h.db, '2027-07-01')).find((i) => i.id === id)!.stock).toBe(0);
  });
});

describe('create, then pay, then check in (D-92)', () => {
  it('keeps a part payment when check-in is refused, then checks in once the bill is paid', async () => {
    const at = new Date('2027-08-03T10:00:00Z');
    const { ref } = await book('101', '2027-08-03');
    const b = await bookingDetail(h.db, ref);
    const res = await h.db.transaction(async (tx) => {
      await recordBookingPayment(tx, desk, { ref, amount: 1000, method: 'cash', txn: '' }, at);
      try {
        await checkInBooking(tx, desk, ref, at);
        return 'in';
      } catch (e) {
        return (e as Error).message;
      }
    });
    expect(res).toContain('still due');
    expect(await bookingDetail(h.db, ref)).toMatchObject({ status: 'confirmed', paid: 1000 });
    await h.db.transaction(async (tx) => {
      await recordBookingPayment(tx, desk, { ref, amount: b!.total - 1000, method: 'pos', txn: 'POS-55120' }, at);
      await checkInBooking(tx, desk, ref, at);
    });
    expect(await bookingDetail(h.db, ref)).toMatchObject({ status: 'checked_in', paid: b!.total });
  });
});

describe('staff types (D-90)', () => {
  it('renames, adds, and refuses to drop a type someone holds', async () => {
    const { saveStaffTypes, staffTypes, refunderTypes } = await import('@/server/admin/users');
    expect(await staffTypes(h.db)).toEqual(['Supervisor', 'Receptionist 1', 'Receptionist 2']);
    await saveStaffTypes(h.db, desk, {
      types: ['Head of desk', 'Receptionist 1', 'Receptionist 2', 'Night porter'],
      renames: { Supervisor: 'Head of desk' },
      refunders: ['Head of desk'],
    });
    expect(await staffTypes(h.db)).toContain('Night porter');
    expect(await refunderTypes(h.db)).toEqual(['Head of desk']);
    await expect(saveStaffTypes(h.db, desk, { types: ['Super Admin'], renames: {} })).rejects.toThrow();
  });
});

describe('Extras from a file (D-93)', () => {
  it('adds new names, updates known ones, and adds or sets their stock', async () => {
    const { saveExtra, importExtras, listExtras } = await import('@/server/admin/extras');
    await saveExtra(h.db, desk, { name: 'Club beer', category: 'Drinks', price: 1200, lowAt: 3, stock: 10 });
    const items = [
      { line: 2, name: 'club beer', category: null, price: 1300, stock: 5, lowAt: null },
      { line: 3, name: 'Malta Guinness', category: 'Drinks' as const, price: 900, stock: 24, lowAt: 6 },
    ];
    expect(await importExtras(h.db, desk, { items, stockMode: 'add' })).toEqual({ added: 1, updated: 1 });
    let list = await listExtras(h.db, '2027-07-01');
    expect(list.find((i) => i.name === 'Club beer')).toMatchObject({ price: 1300, stock: 15, lowAt: 3 });
    expect(list.find((i) => i.name === 'Malta Guinness')).toMatchObject({ price: 900, stock: 24, lowAt: 6 });
    await importExtras(h.db, desk, { items: [{ ...items[0]!, stock: 4, price: null }], stockMode: 'set' });
    list = await listExtras(h.db, '2027-07-01');
    expect(list.find((i) => i.name === 'Club beer')).toMatchObject({ price: 1300, stock: 4 });
  });
});

describe('refunds come off revenue (D-94)', () => {
  it('nets a desk refund out of the daily series and the cash-up', async () => {
    const { issueRefund } = await import('@/server/admin/refunds');
    const { last30 } = await import('@/server/admin/dashboard');
    const { cashUp } = await import('@/server/admin/payments');
    const { todayInAccra } = await import('@/lib/dates');
    const now = new Date();
    const today = todayInAccra(now);
    const { ref } = await book('102', '2027-09-10');
    const b = await bookingDetail(h.db, ref);
    await recordBookingPayment(h.db, desk, { ref, amount: b!.total, method: 'cash', txn: '' }, now);
    const before = await last30(h.db, today);
    const [row] = await h.db.select({ id: s.bookings.id }).from(s.bookings).where(eq(s.bookings.ref, ref));
    await issueRefund(h.db, desk, { target: { bookingId: row!.id }, label: ref, amount: 2000, reason: 'Left early' });
    const after = await last30(h.db, today);
    expect(after.rooms.at(-1)).toBe(before.rooms.at(-1)! - 2000);
    const cash = await cashUp(h.db, today);
    expect(cash.find((x) => x.method === 'Refunds')).toMatchObject({ channel: 'Desk', amount: -2000 });
  });
});

describe('unpaid items go on the bill, not in the till (D-96)', () => {
  it('adds a GHS 50 item as owed and only lets the paid room money be refunded', async () => {
    const { issueRefund } = await import('@/server/admin/refunds');
    const at = new Date('2027-10-04T10:00:00Z');
    const { ref } = await book('101', '2027-10-04');
    const b = await bookingDetail(h.db, ref);
    await recordBookingPayment(h.db, desk, { ref, amount: b!.total, method: 'cash', txn: '' }, at);
    await checkInBooking(h.db, desk, ref, at);
    await recordBookingPayment(
      h.db,
      desk,
      { ref, amount: 5000, method: 'cash', txn: '', note: 'Club beer x5', extras: true, paidNow: false },
      at,
    );
    const after = await bookingDetail(h.db, ref);
    expect(after).toMatchObject({ total: b!.total + 5000, paid: b!.total });
    const [row] = await h.db.select({ id: s.bookings.id }).from(s.bookings).where(eq(s.bookings.ref, ref));
    await expect(
      issueRefund(h.db, desk, { target: { bookingId: row!.id }, label: ref, amount: b!.total + 5000, reason: 'Test' }),
    ).rejects.toThrow('up to');
    await expect(checkOutBooking(h.db, desk, ref, at)).rejects.toThrow('still due');
  });
});

describe('dashboard date filter (D-97)', () => {
  it('works out ranges and sums refunds for the period', async () => {
    const { rangeDays, periodSummary } = await import('@/server/admin/dashboard');
    expect(rangeDays('lastmonth', '2027-03-15')).toMatchObject({ from: '2027-02-01', to: '2027-02-28', days: 28 });
    expect(rangeDays('7d', '2027-03-15')).toMatchObject({ from: '2027-03-09', prevTo: '2027-03-08' });
    for (const k of ['today', 'yesterday', '7d', '30d', 'month', 'lastmonth'] as const) {
      const p = await periodSummary(h.db, k, '2027-03-15');
      expect(p.revenue).toBe(p.rooms + p.rentals);
      expect(p.refunds.amount).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('outstanding payments (D-97)', () => {
  it('counts confirmed stays that still owe, not only pending ones', async () => {
    const { awaitingPayment } = await import('@/server/admin/dashboard');
    const before = await awaitingPayment(h.db);
    const at = new Date('2027-11-02T10:00:00Z');
    const { ref } = await book('102', '2027-11-02');
    const b = await bookingDetail(h.db, ref);
    await recordBookingPayment(h.db, desk, { ref, amount: b!.total, method: 'cash', txn: '' }, at);
    await recordBookingPayment(h.db, desk, { ref, amount: 1500, method: 'cash', txn: '', note: 'Water', extras: true, paidNow: false }, at);
    const after = await awaitingPayment(h.db);
    expect(after.owed - before.owed).toBe(1500);
  });
});
