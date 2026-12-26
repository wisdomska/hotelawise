// Rental inventory › Export: items, prices and today's stock.
import { todayInAccra } from '@/lib/dates';
import { csvDownload } from '@/server/admin/csv-response';
import { itemsWithToday } from '@/server/admin/rentals';

export async function GET(req: Request) {
  const today = todayInAccra();
  return csvDownload(req, ['inventory.view', 'exports.download'], 'Rental inventory', `hotelawise-inventory-${today}`, async (d) => [
    ['Item', 'Spec', 'Price per day (GHS)', 'Deposit per unit (GHS)', 'Owned', 'In repair', 'Out today', 'Free today'],
    ...(await itemsWithToday(d, today)).map((i) => [
      i.name,
      i.spec,
      (i.price / 100).toFixed(2),
      (i.deposit / 100).toFixed(2),
      i.stock,
      i.repair,
      i.outToday,
      Math.max(0, i.stock - i.repair - i.outToday),
    ]),
  ]);
}
