import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as s from '@/server/db/schema';
import { freshDb } from './db';

vi.mock('server-only', () => ({}));

const R = await import('@/server/admin/rentals');

let h: Awaited<ReturnType<typeof freshDb>>;
const by = { id: 'u1', name: 'Esi' };

beforeAll(async () => {
  h = await freshDb('venues_admin');
  await h.pool.query(
    `insert into "user" (id, name, email, email_verified, role) values ('u1', 'Esi', 'esi@example.com', true, 'super_admin')`,
  );
});
afterAll(async () => h?.drop());

describe('venues (D-70)', () => {
  it('adds, edits and lists a venue', async () => {
    const { slug } = await R.saveVenue(h.db, by, {
      slug: null,
      name: 'Events hall',
      label: 'Indoor · AC',
      description: '',
      min: 50,
      max: 300,
      hire: 150000,
    });
    expect(slug).toMatch(/^events-hall-/);
    await R.saveVenue(h.db, by, { slug, name: 'Events hall', label: 'Indoor', description: 'Big.', min: null, max: 350, hire: 160000 });
    const list = await R.venueList(h.db);
    // Migration 0011 adds the hotel's own Events Hall too.
    expect(list.map((v) => v.slug)).toContain('events-hall');
    expect(list.find((v) => v.slug === slug)).toMatchObject({
      name: 'Events hall',
      label: 'Indoor',
      min: null,
      max: 350,
      hire: 160000,
      enquiries: 0,
    });
    await expect(R.saveVenue(h.db, by, { slug, name: 'X', label: '', description: '', min: 400, max: 300, hire: 0 })).rejects.toThrow(
      /fewest guests/,
    );
  });

  it('deletes an unused venue, retires one with past enquiries, refuses one with open enquiries', async () => {
    const { slug: unused } = await R.saveVenue(h.db, by, {
      slug: null,
      name: 'Patio',
      label: '',
      description: '',
      min: null,
      max: 40,
      hire: 0,
    });
    expect(await R.removeVenue(h.db, by, unused)).toMatchObject({ retired: false });

    const { slug } = await R.saveVenue(h.db, by, {
      slug: null,
      name: 'Shops compound',
      label: '',
      description: '',
      min: null,
      max: 200,
      hire: 0,
    });
    const [v] = await h.db
      .select()
      .from(s.venues)
      .where((await import('drizzle-orm')).eq(s.venues.slug, slug));
    const [c] = await h.db.insert(s.customers).values({ name: 'Ama', phoneE164: '+233200000001' }).returning();
    const [e] = await h.db
      .insert(s.enquiries)
      .values({ ref: 'AW-E-TEST1', venueId: v!.id, customerId: c!.id, eventDate: '2027-02-01', guests: 80 })
      .returning();
    await expect(R.removeVenue(h.db, by, slug)).rejects.toThrow(/open enquiries/);
    await h.pool.query(`update enquiries set stage = 'done' where id = $1`, [e!.id]);
    expect(await R.removeVenue(h.db, by, slug)).toMatchObject({ retired: true });
    expect((await R.venueList(h.db)).map((x) => x.slug)).not.toContain(slug);
    expect((await R.enquiries(h.db))[0]).toMatchObject({ venue: 'Shops compound' });
  });
});
