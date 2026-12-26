// Customers › Export: every customer (?tab=Customers, the default) or the newsletter list.
import { todayInAccra } from '@/lib/dates';
import { allCustomers, allSubscribers } from '@/server/admin/customers';
import { csvDownload } from '@/server/admin/csv-response';

export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get('tab') === 'Newsletter')
    return csvDownload(
      req,
      ['customers.view', 'exports.download'],
      'Newsletter subscribers',
      `hotelawise-newsletter-${todayInAccra()}`,
      async (d) => [
        ['email', 'signed_up', 'source'],
        ...(await allSubscribers(d)).map((x) => [x.email, x.at.toISOString().slice(0, 10), x.source]),
      ],
    );
  return csvDownload(req, ['customers.view', 'exports.download'], 'Customers', `hotelawise-customers-${todayInAccra()}`, async (d) => [
    ['Name', 'Phone', 'Email', 'Stays', 'Rental orders', 'Event enquiries', 'Last visit'],
    ...(await allCustomers(d)).map((c) => [c.name, c.phone, c.email, c.stays, c.orders, c.events, c.last]),
  ]);
}
