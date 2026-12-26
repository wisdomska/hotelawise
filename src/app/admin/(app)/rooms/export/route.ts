// Rooms & rates › Export: the tab on screen (room types, rate rules, promo codes or blocked dates).
import { todayInAccra } from '@/lib/dates';
import { csvDownload } from '@/server/admin/csv-response';
import { listBlackouts, listPromos, listRules, roomTypeRows, ruleChange } from '@/server/admin/rates';

const ghs = (p: number) => (p / 100).toFixed(2);

export async function GET(req: Request) {
  const tab = new URL(req.url).searchParams.get('tab') ?? 'Room types';
  const file = (name: string) => `hotelawise-${name}-${todayInAccra()}`;
  if (tab === 'Rate rules')
    return csvDownload(req, ['rooms.view', 'exports.download'], 'Rate rules', file('rate-rules'), async (d) => [
      ['Rule', 'Kind', 'From', 'To', 'Min nights', 'Max nights', 'Rooms', 'Change', 'Active'],
      ...(await listRules(d)).map((r) => [
        r.name,
        r.kind,
        r.monthDayFrom,
        r.monthDayTo,
        r.minNights,
        r.maxNights,
        r.appliesTo?.join(' ') || 'all',
        ruleChange(r),
        r.active ? 'yes' : 'no',
      ]),
    ]);
  if (tab === 'Promo codes')
    return csvDownload(req, ['rooms.view', 'exports.download'], 'Promo codes', file('promo-codes'), async (d) => [
      ['Code', 'Type', 'Value', 'Ends', 'Rooms', 'Min nights', 'Active'],
      ...(await listPromos(d)).map((p) => [
        p.code,
        p.type,
        p.type === 'ghs' ? ghs(p.value) : p.value,
        p.endsOn,
        p.appliesTo ?? 'all',
        p.minNights,
        p.active ? 'yes' : 'no',
      ]),
    ]);
  if (tab === 'Blocked dates')
    return csvDownload(req, ['rooms.view', 'exports.download'], 'Blocked dates', file('blocked-dates'), async (d) => [
      ['From', 'To', 'Rooms', 'Reason'],
      ...(await listBlackouts(d)).map((b) => [b.starts, b.ends, b.rooms ? b.rooms.join(' ') : 'all', b.reason]),
    ]);
  return csvDownload(req, ['rooms.view', 'exports.download'], 'Room types', file('room-types'), async (d) => [
    ['Code', 'Name', 'Tier', 'Rooms', 'Room numbers', 'Sleeps', 'Price covers', 'Beds', 'Per night (GHS)'],
    ...(await roomTypeRows(d)).map((t) => [
      t.displayCode,
      t.name,
      t.tier ? 'yes' : 'no',
      t.numbers.length,
      t.numbers.join(' '),
      t.sleeps,
      t.includedGuests,
      t.beds,
      ghs(t.price),
    ]),
  ]);
}
