import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { freshDb } from './db';

vi.mock('server-only', () => ({}));
vi.mock('@/server/admin/act', () => ({ AdminError: class AdminError extends Error {} }));

const C = await import('@/server/admin/customers');
const RN = await import('@/server/admin/rentals');
const IN = await import('@/server/admin/inbox');
const RT = await import('@/server/admin/rates');
const U = await import('@/server/admin/users');

let h: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  h = await freshDb('admin_exports');
});
afterAll(async () => h?.drop());

// Every admin export route reads through these; each must run unpaged on a real database (D-68).
describe('admin export queries', () => {
  it('run without a page limit', async () => {
    expect(await C.allCustomers(h.db)).toEqual([]);
    expect(await RN.allOrders(h.db)).toEqual([]);
    expect(Array.isArray(await RN.itemsWithToday(h.db, '2026-12-26'))).toBe(true);
    expect(await RN.enquiries(h.db, { limit: 20000 })).toEqual([]);
    expect(await IN.listMessages(h.db, 20000)).toEqual([]);
    expect(Array.isArray(await RT.roomTypeRows(h.db))).toBe(true);
    expect(Array.isArray(await RT.listRules(h.db))).toBe(true);
    expect(Array.isArray(await RT.listPromos(h.db))).toBe(true);
    expect(Array.isArray(await RT.listBlackouts(h.db))).toBe(true);
    expect(Array.isArray(await U.team(h.db))).toBe(true);
  });
});
