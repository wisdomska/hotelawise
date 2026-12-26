import { DashboardView } from '@/components/admin/dashboard/view';
import { accraHour, todayInAccra } from '@/lib/dates';
import { arrivalsAndDepartures } from '@/server/admin/bookings';
import { awaitingPayment, last30, periodSummary, RANGES, type RangeKey, tonightByRate } from '@/server/admin/dashboard';
import { enquiries, pickupsAndReturns } from '@/server/admin/rentals';
import { can } from '@/server/auth/permissions';
import { requirePage } from '@/server/auth/session';
import { db } from '@/server/platform/db';

export const metadata = { title: 'Dashboard' };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function DashboardPage({ searchParams }: { searchParams: Search }) {
  const actor = await requirePage('dashboard.view');
  const today = todayInAccra();
  const raw = (await searchParams).range;
  const range = (typeof raw === 'string' && raw in RANGES ? raw : 'today') as RangeKey;
  const d = await db();
  const [series, tonight, desk, rentals, owed, events, period] = await Promise.all([
    last30(d, today),
    tonightByRate(d, today),
    arrivalsAndDepartures(d, today),
    pickupsAndReturns(d, today),
    awaitingPayment(d),
    can(actor, 'venues.view') ? enquiries(d, { from: today, upcomingOnly: true, limit: 5 }) : Promise.resolve([]),
    periodSummary(d, range, today),
  ]);
  const money = can(actor, 'dashboard.revenue') || can(actor, 'reports.view');
  return (
    <DashboardView
      first={actor.name.split(' ')[0] ?? ''}
      hour={accraHour()}
      today={today}
      money={money}
      series={money ? series : { ...series, rooms: [], rentals: [] }}
      tonight={tonight}
      desk={desk}
      rentals={rentals}
      owed={money ? owed : { count: owed.count, owed: 0 }}
      events={events}
      range={range}
      period={
        money
          ? period
          : { ...period, gross: 0, prevGross: 0, revenue: 0, prevRevenue: 0, rooms: 0, rentals: 0, refunds: { n: 0, amount: 0 } }
      }
    />
  );
}
