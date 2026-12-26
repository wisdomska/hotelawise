// Users & permissions › Export: the team, their roles and sign-in status.
import { todayInAccra } from '@/lib/dates';
import { csvDownload } from '@/server/admin/csv-response';
import { roleLabel, team } from '@/server/admin/users';

export async function GET(req: Request) {
  return csvDownload(req, ['users.view', 'exports.download'], 'Team', `hotelawise-team-${todayInAccra()}`, async (d) => [
    ['Name', 'Email', 'Role', 'Status', 'Two-step sign-in', 'Last sign-in'],
    ...(await team(d)).map((u) => [u.name, u.email, roleLabel(u.role, u.jobTitle), u.status, u.twoFactor ? 'on' : 'off', u.lastSignIn]),
  ]);
}
