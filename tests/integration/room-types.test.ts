import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import * as s from '@/server/db/schema';
import { freshDb } from './db';

vi.mock('server-only', () => ({}));
vi.mock('@/server/admin/act', () => ({
  AdminError: class AdminError extends Error {},
}));

const R = await import('@/server/admin/rates');

let h: Awaited<ReturnType<typeof freshDb>>;
const by = { id: 'u1', name: 'Esi' };

beforeAll(async () => {
  h = await freshDb('room_types');
  await h.pool.query(
    `insert into "user" (id, name, email, email_verified, role) values ('u1', 'Esi', 'esi@example.com', true, 'super_admin')`,
  );
});
afterAll(async () => h?.drop());

describe('room types (D-66)', () => {
  it('adds a type and a tier under it, listed right after it', async () => {
    const fam = await R.addRoomType(h.db, by, {
      name: 'Family',
      displayCode: 'FAM',
      price: 45000,
      beds: '3 beds',
      sleeps: 6,
      includedGuests: 4,
    });
    expect(fam.code).toBe('FAM');
    const plus = await R.addRoomType(h.db, by, { name: 'Family Plus', displayCode: 'FAM+', price: 50000, parent: 'FAM' });
    expect(plus.code).toBe('FAM_PLUS');
    const rows = await R.roomTypeRows(h.db);
    expect(rows.map((r) => r.code)).toEqual(['FAM', 'FAM_PLUS']);
    expect(rows[1]).toMatchObject({ tier: true, includedGuests: 4, sleeps: 6 });
  });

  it('gives a tier its own details, copied from its type and then edited on their own (D-76)', async () => {
    await R.saveRoomType(h.db, by, {
      code: 'FAM_PLUS',
      name: 'Family Plus',
      price: 50000,
      beds: '3 beds and a sofa bed',
      sleeps: 7,
      includedGuests: 5,
      bathroom: 'Two bathrooms',
      bestFor: 'Big families',
      amenities: ['Wi-Fi', 'Balcony'],
    });
    const rows = await R.roomTypeRows(h.db);
    expect(rows.find((r) => r.code === 'FAM_PLUS')).toMatchObject({
      beds: '3 beds and a sofa bed',
      sleeps: 7,
      includedGuests: 5,
      amenities: ['Wi-Fi', 'Balcony'],
    });
    // The base type keeps its own.
    expect(rows.find((r) => r.code === 'FAM')).toMatchObject({ beds: '3 beds', sleeps: 6, includedGuests: 4 });
  });

  it('refuses to remove a type with rooms or tiers, then deletes or retires it', async () => {
    await R.addRoom(h.db, by, { number: '301', type: 'FAM_PLUS' });
    await expect(R.removeRoomType(h.db, by, 'FAM_PLUS')).rejects.toThrow('still has 1 room');
    await expect(R.removeRoomType(h.db, by, 'FAM')).rejects.toThrow('tiers first');
    await R.removeRoom(h.db, by, '301', '2027-01-01');
    expect((await R.removeRoomType(h.db, by, 'FAM_PLUS')).kept).toBe(false);
    expect((await R.removeRoomType(h.db, by, 'FAM')).kept).toBe(false);
    expect(await h.db.select().from(s.roomTypes).where(eq(s.roomTypes.code, 'FAM'))).toHaveLength(0);
  });
});
