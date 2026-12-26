import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { freshDb } from './db';

vi.mock('server-only', () => ({}));
vi.mock('@/server/admin/act', () => ({
  AdminError: class AdminError extends Error {},
}));

const P = await import('@/server/admin/policies');

let h: Awaited<ReturnType<typeof freshDb>>;
const by = { id: 'u1', name: 'Esi' };
const pdf = (extra = 'hello') => ({ name: 'Cancellation-policy.pdf', bytes: new TextEncoder().encode(`%PDF-1.4 ${extra}`) });

beforeAll(async () => {
  h = await freshDb('policies');
  await h.pool.query(
    `insert into "user" (id, name, email, email_verified, role) values ('u1', 'Esi', 'esi@example.com', true, 'super_admin')`,
  );
});
afterAll(async () => h?.drop());

describe('policy documents (D-77)', () => {
  it('adds a PDF, lists it without the file and serves the same bytes', async () => {
    const r = await P.savePolicy(h.db, by, {
      id: null,
      title: 'Cancellation policy',
      description: 'When you can cancel.',
      published: true,
      file: pdf(),
    });
    expect(r.slug).toBe('cancellation-policy');
    const [row] = await P.policyList(h.db);
    expect(row).toMatchObject({ title: 'Cancellation policy', fileName: 'Cancellation-policy.pdf', size: 14, published: true });
    expect(row).not.toHaveProperty('data');
    const f = await P.policyFile(h.db, 'cancellation-policy');
    expect(f?.contentType).toBe('application/pdf');
    expect(new TextDecoder().decode(P.fromBase64(f!.data))).toBe('%PDF-1.4 hello');
  });

  it('refuses files that are not really PDF or Word, and requires a file for a new document', async () => {
    const fake = { name: 'evil.pdf', bytes: new TextEncoder().encode('<html>') };
    await expect(P.savePolicy(h.db, by, { id: null, title: 'Bad', description: '', published: true, file: fake })).rejects.toThrow(
      'PDF or Word',
    );
    await expect(P.savePolicy(h.db, by, { id: null, title: 'None', description: '', published: true, file: null })).rejects.toThrow(
      'Choose the file',
    );
  });

  it('hides, renames, reorders and deletes', async () => {
    const [first] = await P.policyList(h.db);
    await P.savePolicy(h.db, by, { id: null, title: 'House rules', description: '', published: true, file: pdf('rules') });
    await P.savePolicy(h.db, by, { id: first!.id, title: 'Cancellations', description: '', published: false, file: null });
    expect(await P.policyFile(h.db, 'cancellations')).toBeNull(); // hidden
    await P.movePolicy(h.db, first!.id, 1);
    expect((await P.policyList(h.db)).map((r) => r.title)).toEqual(['House rules', 'Cancellations']);
    await P.deletePolicy(h.db, by, first!.id);
    expect((await P.policyList(h.db)).map((r) => r.title)).toEqual(['House rules']);
  });
});
