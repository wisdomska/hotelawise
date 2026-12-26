import { ExtrasView } from '@/components/admin/extras/view';
import { todayInAccra } from '@/lib/dates';
import { listExtras, recentMoves } from '@/server/admin/extras';
import { requirePage } from '@/server/auth/session';
import { db } from '@/server/platform/db';

export default async function ExtrasPage() {
  await requirePage('extras.view');
  const d = await db();
  const [items, moves] = await Promise.all([listExtras(d, todayInAccra()), recentMoves(d)]);
  return <ExtrasView items={items} moves={moves} />;
}
