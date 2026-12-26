// Venues & enquiries › Export: every event enquiry.
import { ENQUIRY_STAGE } from '@/lib/admin/labels';
import { todayInAccra } from '@/lib/dates';
import { csvDownload } from '@/server/admin/csv-response';
import { enquiries } from '@/server/admin/rentals';

export async function GET(req: Request) {
  return csvDownload(req, ['venues.view', 'exports.download'], 'Venue enquiries', `hotelawise-enquiries-${todayInAccra()}`, async (d) => [
    ['Ref', 'Name', 'Phone', 'Email', 'Venue', 'Event date', 'Guests', 'Event', 'Stage', 'Quote (GHS)', 'Message', 'Notes'],
    ...(await enquiries(d, { limit: 20000 })).map((e) => [
      e.ref,
      e.who,
      e.phone,
      e.email,
      e.venue,
      e.date,
      e.guests,
      e.what,
      ENQUIRY_STAGE[e.stage],
      e.quoteTotal == null ? '' : (e.quoteTotal / 100).toFixed(2),
      e.message,
      e.notes,
    ]),
  ]);
}
