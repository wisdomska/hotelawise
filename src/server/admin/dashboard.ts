// Dashboard figures, all from real records: revenue is verified payments by the
// day they landed (Accra = UTC); occupancy is rooms held by live bookings per
// night over all 16 rooms.
import 'server-only';
import { count, ne, sql } from 'drizzle-orm';
import { addDays, type IsoDate } from '@/lib/dates';
import * as s from '@/server/db/schema';
import { rowsOf } from '@/server/db/rows';
import type { AnyDb } from '@/server/services/holds';

export type Series = { days: IsoDate[]; rooms: number[]; rentals: number[]; occupancy: number[] };

const LIVE = `('confirmed','checked_in','checked_out','pending_payment')`;
/** Refunds whose money has gone back (or is on its way) to the guest. */
export const REFUND_OUT = sql.raw(`('processing','refunded','manual_refunded')`);

export async function last30(db: AnyDb, today: IsoDate): Promise<Series> {
  const from = addDays(today, -29);
  const days = Array.from({ length: 30 }, (_, i) => addDays(from, i));
  const [money, occ, [{ n: roomCount } = { n: 0 }]] = await Promise.all([
    db.execute(sql`
      select day::text as day,
             sum(case when booking_id is not null then amount else 0 end)::int as rooms,
             sum(case when order_id is not null then amount else 0 end)::int as rentals
        from (
          select (p.paid_at at time zone 'UTC')::date as day, p.booking_id, p.order_id, p.amount_pesewas as amount
            from payments p
           where p.status = 'success' and p.paid_at >= ${from}::date and p.paid_at < ${addDays(today, 1)}::date
          union all
          -- Money sent back comes off the day it went out (D-94).
          select (r.updated_at at time zone 'UTC')::date, p.booking_id, p.order_id, -r.amount_pesewas
            from refunds r join payments p on p.id = r.payment_id
           where r.status in ${REFUND_OUT} and r.updated_at >= ${from}::date and r.updated_at < ${addDays(today, 1)}::date
        ) m
       group by day
       order by day`),
    db.execute(
      sql.raw(`
      select d::date::text as day, count(distinct b.room_id)::int as n
        from generate_series('${from}'::date, '${today}'::date, interval '1 day') d
        join bookings b on b.room_id is not null and b.status in ${LIVE}
                       and b.check_in <= d::date and b.check_out > d::date
       group by 1`),
    ),
    db.select({ n: count() }).from(s.rooms).where(ne(s.rooms.status, 'retired')),
  ]);
  const m = new Map(rowsOf<{ day: string; rooms: number; rentals: number }>(money).map((r) => [r.day, r]));
  const o = new Map(rowsOf<{ day: string; n: number }>(occ).map((r) => [r.day, r.n]));
  const total = Number(roomCount) || 1;
  return {
    days,
    rooms: days.map((d) => m.get(d)?.rooms ?? 0),
    rentals: days.map((d) => m.get(d)?.rentals ?? 0),
    occupancy: days.map((d) => Math.round(((o.get(d) ?? 0) / total) * 100)),
  };
}

/** Rooms booked tonight per rate, e.g. ["Standard", 2, 6]. */
export async function tonightByRate(db: AnyDb, today: IsoDate): Promise<[string, number, number][]> {
  const rows = rowsOf<{ name: string; booked: number; total: number }>(
    await db.execute(
      sql.raw(`
      select v.name, v.position,
             count(distinct b.room_id) filter (where b.id is not null)::int as booked,
             count(distinct r.id)::int as total
        from rate_variants v
        join rooms r on r.rate_variant_id = v.id and r.status <> 'retired'
        left join bookings b on b.room_id = r.id and b.status in ${LIVE} and b.status <> 'checked_out'
                            and b.check_in <= '${today}'::date and b.check_out > '${today}'::date
       group by v.name, v.position
       order by v.position`),
    ),
  );
  return rows.map((r) => [r.name, r.booked, r.total]);
}

/**
 * Every balance still owed (D-97): live bookings and rental orders whose total is more than what's
 * been paid, whatever their status (unpaid desk bookings, items added to the bill, failed online payments).
 */
export async function awaitingPayment(db: AnyDb) {
  const [b, o] = await Promise.all([
    db.execute(sql`
      select count(*)::int as n, coalesce(sum(total_pesewas - paid_pesewas), 0)::bigint as owed from bookings
       where status in ${sql.raw(LIVE)} and total_pesewas > paid_pesewas`),
    db.execute(sql`
      select count(*)::int as n, coalesce(sum(total_pesewas - paid_pesewas), 0)::bigint as owed from rental_orders
       where status not in ('cancelled', 'completed') and total_pesewas > paid_pesewas`),
  ]);
  const [x] = rowsOf<{ n: number; owed: string | number }>(b);
  const [y] = rowsOf<{ n: number; owed: string | number }>(o);
  return { count: Number(x?.n ?? 0) + Number(y?.n ?? 0), owed: Number(x?.owed ?? 0) + Number(y?.owed ?? 0) };
}

export const RANGES = {
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  month: 'This month',
  lastmonth: 'Last month',
} as const;
export type RangeKey = keyof typeof RANGES;

/** First and last day (inclusive) of a dashboard date filter, and the same-length period before it. */
export function rangeDays(key: RangeKey, today: IsoDate) {
  const monthStart = `${today.slice(0, 8)}01` as IsoDate;
  const [from, to]: [IsoDate, IsoDate] =
    key === 'today'
      ? [today, today]
      : key === 'yesterday'
        ? [addDays(today, -1), addDays(today, -1)]
        : key === '7d'
          ? [addDays(today, -6), today]
          : key === '30d'
            ? [addDays(today, -29), today]
            : key === 'month'
              ? [monthStart, today]
              : [`${addDays(monthStart, -1).slice(0, 8)}01` as IsoDate, addDays(monthStart, -1)];
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  return { from, to, days, prevFrom: addDays(from, -days), prevTo: addDays(from, -1) };
}

export type Period = {
  /** Money received in the period, before refunds. */
  gross: number;
  prevGross: number;
  /** Gross less refunds sent back in the period. */
  revenue: number;
  prevRevenue: number;
  rooms: number;
  rentals: number;
  refunds: { n: number; amount: number };
  occupancy: number;
  arrivals: number;
  departures: number;
  pickups: number;
  returns: number;
};

/** The dashboard cards for a date filter: money net of refunds (D-94), occupancy and movements (D-97). */
export async function periodSummary(db: AnyDb, key: RangeKey, today: IsoDate): Promise<Period> {
  const r = rangeDays(key, today);
  const end = addDays(r.to, 1);
  const money = (from: IsoDate, to: IsoDate) => sql`
    select coalesce(sum(case when booking_id is not null then amount end), 0)::bigint as rooms,
           coalesce(sum(case when order_id is not null then amount end), 0)::bigint as rentals,
           coalesce(sum(case when amount > 0 then amount end), 0)::bigint as gross
      from (
        select p.booking_id, p.order_id, p.amount_pesewas as amount from payments p
         where p.status = 'success' and p.paid_at >= ${from}::date and p.paid_at < ${to}::date
        union all
        select p.booking_id, p.order_id, -r.amount_pesewas from refunds r join payments p on p.id = r.payment_id
         where r.status in ${REFUND_OUT} and r.updated_at >= ${from}::date and r.updated_at < ${to}::date
      ) m`;
  const [now, prev, refunds, occ, moves, rentalMoves] = await Promise.all([
    db.execute(money(r.from, end)),
    db.execute(money(r.prevFrom, r.from)),
    db.execute(sql`
      select count(*)::int as n, coalesce(sum(amount_pesewas), 0)::bigint as amount from refunds
       where status in ${REFUND_OUT} and updated_at >= ${r.from}::date and updated_at < ${end}::date`),
    db.execute(sql`
      select coalesce(sum(n), 0)::int as nights, (select count(*) from rooms where status <> 'retired')::int as rooms
        from (select count(distinct b.room_id) as n
                from generate_series(${r.from}::date, ${r.to}::date, interval '1 day') d
                join bookings b on b.room_id is not null and b.status in ${sql.raw(LIVE)}
                               and b.check_in <= d::date and b.check_out > d::date
               group by d) x`),
    db.execute(sql`
      select count(*) filter (where check_in between ${r.from}::date and ${r.to}::date)::int as arrivals,
             count(*) filter (where check_out between ${r.from}::date and ${r.to}::date)::int as departures
        from bookings where status in ${sql.raw(LIVE)}`),
    db.execute(sql`
      select count(*) filter (where starts between ${r.from}::date and ${r.to}::date)::int as pickups,
             count(*) filter (where ends + 1 between ${r.from}::date and ${r.to}::date)::int as returns
        from rental_orders where status <> 'cancelled'`),
  ]);
  const [m] = rowsOf<{ rooms: string | number; rentals: string | number; gross: string | number }>(now);
  const [pm] = rowsOf<{ rooms: string | number; rentals: string | number; gross: string | number }>(prev);
  const [rf] = rowsOf<{ n: number; amount: string | number }>(refunds);
  const [o] = rowsOf<{ nights: number; rooms: number }>(occ);
  const [mv] = rowsOf<{ arrivals: number; departures: number }>(moves);
  const [rm] = rowsOf<{ pickups: number; returns: number }>(rentalMoves);
  const rooms = Number(m?.rooms ?? 0);
  const rentals = Number(m?.rentals ?? 0);
  return {
    gross: Number(m?.gross ?? 0),
    prevGross: Number(pm?.gross ?? 0),
    revenue: rooms + rentals,
    prevRevenue: Number(pm?.rooms ?? 0) + Number(pm?.rentals ?? 0),
    rooms,
    rentals,
    refunds: { n: Number(rf?.n ?? 0), amount: Number(rf?.amount ?? 0) },
    occupancy: o?.rooms ? Math.round((Number(o.nights) / (o.rooms * r.days)) * 100) : 0,
    arrivals: Number(mv?.arrivals ?? 0),
    departures: Number(mv?.departures ?? 0),
    pickups: Number(rm?.pickups ?? 0),
    returns: Number(rm?.returns ?? 0),
  };
}
