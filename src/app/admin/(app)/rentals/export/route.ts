// Rental orders › Export: every order with its items and money.
import { RENTAL_STATUS } from '@/lib/admin/labels';
import { todayInAccra } from '@/lib/dates';
import { csvDownload } from '@/server/admin/csv-response';
import { allOrders } from '@/server/admin/rentals';

const ghs = (p: number) => (p / 100).toFixed(2);

export async function GET(req: Request) {
  return csvDownload(
    req,
    ['rentals.view', 'exports.download'],
    'Rental orders',
    `hotelawise-rental-orders-${todayInAccra()}`,
    async (d) => [
      [
        'Ref',
        'Customer',
        'Phone',
        'Occasion',
        'From',
        'To',
        'Days',
        'Items',
        'Status',
        'Pay',
        'Total (GHS)',
        'Paid (GHS)',
        'Deposit (GHS)',
        'Discount (GHS)',
      ],
      ...(await allOrders(d)).map((o) => [
        o.ref,
        o.who,
        o.phone,
        o.occasion,
        o.starts,
        o.ends,
        o.days,
        o.items.map((i) => `${i.qty} × ${i.name}`).join('; '),
        RENTAL_STATUS[o.status],
        o.payMode,
        ghs(o.total),
        ghs(o.paid),
        ghs(o.deposit),
        ghs(o.discount),
      ]),
    ],
  );
}
