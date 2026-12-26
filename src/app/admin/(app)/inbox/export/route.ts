// Inbox › Export: contact-form messages and how far each got.
import { MESSAGE_STATUS } from '@/lib/admin/labels';
import { todayInAccra } from '@/lib/dates';
import { csvDownload } from '@/server/admin/csv-response';
import { listMessages } from '@/server/admin/inbox';

export async function GET(req: Request) {
  return csvDownload(req, ['inbox.view', 'exports.download'], 'Inbox messages', `hotelawise-inbox-${todayInAccra()}`, async (d) => [
    ['Received', 'From', 'Phone', 'Email', 'Subject', 'Message', 'Status', 'Replies'],
    ...(await listMessages(d, 20000)).map((m) => [
      m.at,
      m.from,
      m.phone,
      m.email,
      m.subject,
      m.body,
      MESSAGE_STATUS[m.status],
      m.replies.length,
    ]),
  ]);
}
