'use client';
// The dashboard (Admin.dc.html screen "dashboard"): today's numbers, revenue
// and occupancy charts, who is arriving and leaving, rental pickups and
// returns, and the next events.
import { ENQUIRY_STAGE, RENTAL_STATUS } from '@/lib/admin/labels';
import { addDays, formatDayMonth, type IsoDate } from '@/lib/dates';
import { formatGhs } from '@/lib/money';
import type { BookingRow } from '@/server/admin/bookings';
import { RANGES, type RangeKey } from '@/lib/admin/ranges';
import type { Period, Series } from '@/server/admin/dashboard';
import Link from 'next/link';
import type { EnquiryRow, OrderRow } from '@/server/admin/rentals';
import { BookingTable } from '../bookings/table';
import { QuickBooking } from '../bookings/modals';
import { BarChart, ChartGrid, LineChart, RankChart, Spark, SplitChart } from '../charts';
import { useAdmin } from '../context';
import { KpiGrid, PageHeader, type Kpi } from '../page-parts';
import { useOrderActions } from '../rentals/ui';
import { c, col, DataTable } from '../table';
import type { Action } from '../ui';

type Props = {
  first: string;
  hour: number;
  today: IsoDate;
  money: boolean;
  series: Series;
  tonight: [string, number, number][];
  desk: BookingRow[];
  rentals: OrderRow[];
  owed: { count: number; owed: number };
  events: EnquiryRow[];
  range: RangeKey;
  period: Period;
};

const sum = (x: number[]) => x.reduce((p, q) => p + q, 0);
const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : 0);
const ghsK = (n: number) => (n >= 1_000_000 ? `GHS ${(n / 100_000).toFixed(1)}k` : formatGhs(Math.round(n)));
const day = (d: IsoDate, o: Intl.DateTimeFormatOptions) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });

export function DashboardView(p: Props) {
  const { can, openModal, openDrawer } = useAdmin();
  const orderActions = useOrderActions();
  const s = p.series;
  const rev = s.days.map((_, i) => (s.rooms[i] ?? 0) + (s.rentals[i] ?? 0));
  const avgOcc = Math.round(sum(s.occupancy) / Math.max(1, s.occupancy.length));
  const inHouse = p.tonight.reduce((t, r) => t + r[1], 0);
  const rooms = p.tonight.reduce((t, r) => t + r[2], 0) || 16;
  const occ = Math.round((inHouse / rooms) * 100);
  const arrivals = p.desk.filter((b) => b.checkIn === p.today);
  const departures = p.desk.filter((b) => b.checkOut === p.today);
  const unpaidArr = arrivals.filter((b) => b.status === 'pending_payment').length;
  const pickups = p.rentals.filter((r) => r.starts === p.today);
  const returns = p.rentals.filter((r) => addDays(r.ends, 1) === p.today && !pickups.includes(r));

  // The cards follow the date filter (D-97); money is net of refunds (D-94).
  const P = p.period;
  const when = RANGES[p.range];
  const isToday = p.range === 'today';
  const vs = pct(P.revenue, P.prevRevenue);
  const vsG = pct(P.gross, P.prevGross);
  const before = isToday ? 'yesterday' : p.range === 'yesterday' ? 'the day before' : 'the period before';
  const kpis: Kpi[] = [
    ...(p.money
      ? [
          {
            label: `Gross revenue · ${when}`,
            value: formatGhs(P.gross),
            sub: `${vsG >= 0 ? '+' : ''}${vsG}% on ${before} · money received`,
            subColor: vsG >= 0 ? 'var(--green)' : 'var(--red)',
            trend: vsG >= 0 ? ('trendup' as const) : ('trenddown' as const),
            spark: <Spark values={rev.slice(16)} />,
          },
          {
            label: `Refunds made · ${when}`,
            value: formatGhs(P.refunds.amount),
            sub: P.refunds.n ? `${P.refunds.n} refund${P.refunds.n > 1 ? 's' : ''} sent back` : 'No refunds',
            subColor: P.refunds.n ? 'var(--red)' : 'var(--green)',
          },
          {
            label: `Net revenue · ${when}`,
            value: formatGhs(P.revenue),
            sub: `${vs >= 0 ? '+' : ''}${vs}% on ${before} · gross less refunds`,
            subColor: vs >= 0 ? 'var(--green)' : 'var(--red)',
            trend: vs >= 0 ? ('trendup' as const) : ('trenddown' as const),
          },
        ]
      : []),
    isToday
      ? { label: 'Occupancy tonight', value: `${occ}%`, sub: `${inHouse} of ${rooms} rooms · 30-day avg ${avgOcc}%`, meter: occ }
      : { label: `Occupancy · ${when}`, value: `${P.occupancy}%`, sub: 'average of rooms filled per night', meter: P.occupancy },
    {
      label: `Arriving · leaving · ${when}`,
      value: isToday ? `${arrivals.length} · ${departures.length}` : `${P.arrivals} · ${P.departures}`,
      sub: isToday && unpaidArr ? `${unpaidArr} arrival${unpaidArr > 1 ? 's' : ''} still to pay` : 'check-ins · check-outs',
      subColor: isToday && unpaidArr ? 'var(--amber-ink)' : undefined,
    },
    {
      label: `Rentals · ${when}`,
      value: isToday ? `${pickups.length} · ${returns.length}` : `${P.pickups} · ${P.returns}`,
      sub: 'pickups · returns',
    },
    {
      label: 'Outstanding payments',
      value: p.money ? formatGhs(p.owed.owed) : String(p.owed.count),
      sub: p.owed.count
        ? `${p.owed.count} booking${p.owed.count === 1 ? '' : 's'} or order${p.owed.count === 1 ? '' : 's'} still to pay`
        : 'Nothing owed',
      subColor: p.owed.count ? 'var(--amber-ink)' : 'var(--green)',
    },
  ];

  const labels = s.days.map((d) => day(d, { weekday: 'short', day: 'numeric', month: 'short' }));
  const short = s.days.map((d) => formatDayMonth(d));
  const actions: Action[] = can('bookings.create')
    ? [{ label: 'New booking', icon: 'plus', kind: 'primary', hint: 'Phone, WhatsApp or walk-in', on: () => openModal(<QuickBooking />) }]
    : [];

  return (
    <>
      <PageHeader
        title={`Good ${p.hour < 12 ? 'morning' : p.hour < 18 ? 'afternoon' : 'evening'}, ${p.first}`}
        sub={`${day(p.today, { weekday: 'long', day: 'numeric', month: 'long' })} · here's how the hotel is doing.`}
        actions={actions}
      />
      <nav aria-label="Date range" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {(Object.keys(RANGES) as RangeKey[]).map((k) => {
          const on = k === p.range;
          return (
            <Link
              key={k}
              href={k === 'today' ? '/admin' : `/admin?range=${k}`}
              scroll={false}
              aria-current={on ? 'page' : undefined}
              style={{
                height: 32,
                padding: '0 12px',
                borderRadius: 999,
                border: `1px solid ${on ? 'var(--pri-bg)' : 'var(--line2)'}`,
                background: on ? 'var(--pri-bg)' : 'transparent',
                color: on ? 'var(--pri-fg)' : 'var(--ink)',
                fontSize: 12,
                display: 'inline-flex',
                alignItems: 'center',
                textDecoration: 'none',
                whiteSpace: 'nowrap',
              }}
            >
              {RANGES[k]}
            </Link>
          );
        })}
      </nav>
      <KpiGrid kpis={kpis} />
      <ChartGrid>
        {p.money && (
          <BarChart
            title="Revenue, last 14 days"
            big={formatGhs(sum(rev.slice(16)))}
            bigNote={`rooms ${formatGhs(sum(s.rooms.slice(16)))} · rentals ${formatGhs(sum(s.rentals.slice(16)))}`}
            labels={labels.slice(16)}
            short={s.days.slice(16).map((d) => day(d, { day: 'numeric' }))}
            a={s.rooms.slice(16)}
            b={s.rentals.slice(16)}
            nameA="Rooms"
            nameB="Rentals"
            colorA="var(--chart)"
            colorB="#F2B544"
            fmt={ghsK}
            span="var(--sp2)"
          />
        )}
        {p.money && (
          <SplitChart
            title="Where the money came from"
            parts={[
              ['Rooms', sum(s.rooms), 'var(--chart)'],
              ['Rentals', sum(s.rentals), '#F2B544'],
            ]}
            fmt={formatGhs}
            note="Last 30 days"
          />
        )}
        <LineChart
          title="Occupancy, last 30 days"
          big={`${avgOcc}%`}
          bigNote="average · dashed line"
          labels={labels}
          short={short}
          pct
          series={[{ name: 'Occupancy', values: s.occupancy, color: 'var(--chart)', fill: true }]}
          fmt={(v) => `${Math.round(v)}%`}
          refLine={avgOcc}
          refLabel={`avg ${avgOcc}%`}
          span="var(--sp2)"
        />
        <RankChart
          title="Tonight by room type"
          note="share of rooms booked"
          rows={p.tonight.map(([name, booked, total]) => [`${name} · ${booked}/${total}`, total ? Math.round((booked / total) * 100) : 0])}
          fmt={(v) => `${v}%`}
          asShare
        />
      </ChartGrid>
      <BookingTable
        title="Arriving and leaving today"
        rows={[...arrivals, ...departures]}
        empty={{ icon: 'door', text: 'No arrivals or check-outs today' }}
      />
      {can('rentals.view') && (
        <DataTable
          title="Rental pickups and returns today"
          count={String(pickups.length + returns.length)}
          minW={920}
          empty={{ icon: 'pkg', text: 'No pickups or returns today' }}
          cols={[col('REF'), col('CUSTOMER'), col('DATES'), col('ITEMS'), col('PAYMENT'), col('STATUS'), col('TOTAL', 'right')]}
          rows={[...pickups, ...returns].map((r) => ({
            key: r.ref,
            on: () => openDrawer({ kind: 'rental', ref: r.ref }),
            cells: [
              c(r.ref, 'mono'),
              c(r.who, undefined, r.occasion || undefined),
              c(`${formatDayMonth(r.starts)}${r.ends !== r.starts ? ` → ${formatDayMonth(r.ends)}` : ''}`, 'mono'),
              c(r.items.map((i) => `${i.qty} × ${i.name.toLowerCase()}`).join(', '), 'wrap'),
              r.paid >= r.total ? c('Paid', 'chip', undefined, 'green') : c('Pay at pickup', 'chip', undefined, 'amber'),
              c(RENTAL_STATUS[r.status], 'chip'),
              c(formatGhs(r.total), 'money', `paid ${formatGhs(r.paid)}`),
            ],
            actions: orderActions(r, false),
          }))}
        />
      )}
      {can('venues.view') && (
        <DataTable
          title="Next events"
          count={String(p.events.length)}
          minW={640}
          empty={{ icon: 'calendar', text: 'No events coming up' }}
          cols={[col('DATE'), col('WHO'), col('VENUE'), col('GUESTS', 'right'), col('STAGE')]}
          rows={p.events.map((e) => ({
            key: e.ref,
            on: () => openDrawer({ kind: 'enquiry', ref: e.ref }),
            cells: [
              c(formatDayMonth(e.date), 'mono'),
              c(e.who, undefined, e.what || undefined),
              c(e.venue),
              c(e.guests, 'num'),
              c(ENQUIRY_STAGE[e.stage], 'chip'),
            ],
          }))}
        />
      )}
    </>
  );
}
