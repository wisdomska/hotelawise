// Content › Policies (D-77): policy documents guests can open from the website.
import 'server-only';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import * as s from '@/server/db/schema';
import type { AnyDb } from '@/server/services/holds';
import { audit } from '@/server/services/audit';
import { AdminError } from './act';
import type { Who } from './bookings';

export const POLICY_MAX_BYTES = 10 * 1024 * 1024;

/** Accepted files, checked by extension and by the file's first bytes, not the browser's say-so. */
const KINDS = [
  { ext: 'pdf', type: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  { ext: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: [0x50, 0x4b, 0x03, 0x04] },
  { ext: 'doc', type: 'application/msword', magic: [0xd0, 0xcf, 0x11, 0xe0] },
] as const;

export type PolicyRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  fileName: string;
  size: number;
  published: boolean;
  updatedAt: string;
};

export type PolicyFile = { name: string; bytes: Uint8Array };

/** The file's kind, or null if it isn't a PDF or Word document. */
export function policyKind(f: PolicyFile) {
  const ext = f.name.toLowerCase().split('.').pop() ?? '';
  const k = KINDS.find((x) => x.ext === ext);
  if (!k || f.bytes.length < 4 || !k.magic.every((b, i) => f.bytes[i] === b)) return null;
  return k;
}

const cols = {
  id: s.policyDocuments.id,
  slug: s.policyDocuments.slug,
  title: s.policyDocuments.title,
  description: s.policyDocuments.description,
  fileName: s.policyDocuments.fileName,
  size: s.policyDocuments.size,
  published: s.policyDocuments.published,
  updatedAt: s.policyDocuments.updatedAt,
};

export async function policyList(d: AnyDb): Promise<PolicyRow[]> {
  const rows = await d.select(cols).from(s.policyDocuments).orderBy(asc(s.policyDocuments.position), asc(s.policyDocuments.createdAt));
  return rows.map((r) => ({ ...r, updatedAt: new Date(r.updatedAt).toISOString() }));
}

function slugify(title: string) {
  return (
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'policy'
  );
}

async function freeSlug(d: AnyDb, title: string, except?: string) {
  const base = slugify(title);
  for (let i = 1; i < 50; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const [hit] = await d
      .select({ id: s.policyDocuments.id })
      .from(s.policyDocuments)
      .where(except ? and(eq(s.policyDocuments.slug, slug), ne(s.policyDocuments.id, except)) : eq(s.policyDocuments.slug, slug));
    if (!hit) return slug;
  }
  throw new AdminError('Pick a different title.', { title: 'Pick a different title.' });
}

function toBase64(bytes: Uint8Array) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

export function fromBase64(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function checkFile(file: PolicyFile) {
  if (file.bytes.length > POLICY_MAX_BYTES) throw new AdminError('That file is over 10 MB.', { file: 'Up to 10 MB.' });
  const kind = policyKind(file);
  if (!kind) throw new AdminError('Upload a PDF or Word document.', { file: 'PDF or Word (.docx, .doc) only.' });
  return kind;
}

/** Adds a document (a file is required) or updates one (a new file is optional). */
export async function savePolicy(
  d: AnyDb,
  by: Who,
  input: { id: string | null; title: string; description: string; published: boolean; file: PolicyFile | null },
) {
  const file = input.file
    ? (() => {
        const kind = checkFile(input.file);
        return {
          fileName: input.file.name.replace(/[^\w.\- ()]/g, '_').slice(0, 120),
          contentType: kind.type,
          size: input.file.bytes.length,
          data: toBase64(input.file.bytes),
        };
      })()
    : null;
  if (!input.id) {
    if (!file) throw new AdminError('Choose the file to upload.', { file: 'Choose a PDF or Word file.' });
    const [m] = await d.select({ n: sql<number>`coalesce(max(${s.policyDocuments.position}), 0)::int` }).from(s.policyDocuments);
    const [row] = await d
      .insert(s.policyDocuments)
      .values({
        slug: await freeSlug(d, input.title),
        title: input.title,
        description: input.description,
        published: input.published,
        position: (m?.n ?? 0) + 1,
        ...file,
      })
      .returning({ id: s.policyDocuments.id, slug: s.policyDocuments.slug });
    await audit(d, { actor: by, action: 'Added policy document', entity: 'policy_document', entityId: row!.id, target: input.title });
    return row!;
  }
  const [old] = await d.select(cols).from(s.policyDocuments).where(eq(s.policyDocuments.id, input.id));
  if (!old) throw new AdminError('That document no longer exists.');
  const slug = old.title === input.title ? old.slug : await freeSlug(d, input.title, input.id);
  await d
    .update(s.policyDocuments)
    .set({ slug, title: input.title, description: input.description, published: input.published, ...(file ?? {}) })
    .where(eq(s.policyDocuments.id, input.id));
  await audit(d, {
    actor: by,
    action: 'Edited policy document',
    entity: 'policy_document',
    entityId: input.id,
    target: input.title,
    before: { title: old.title, published: old.published, file: old.fileName },
    after: { title: input.title, published: input.published, file: file?.fileName ?? old.fileName },
  });
  return { id: input.id, slug };
}

export async function deletePolicy(d: AnyDb, by: Who, id: string) {
  const [row] = await d.delete(s.policyDocuments).where(eq(s.policyDocuments.id, id)).returning({ title: s.policyDocuments.title });
  if (!row) throw new AdminError('That document no longer exists.');
  await audit(d, { actor: by, action: 'Deleted policy document', entity: 'policy_document', entityId: id, target: row.title });
}

/** Swaps a document with its neighbour in the list. */
export async function movePolicy(d: AnyDb, id: string, dir: -1 | 1) {
  const rows = await policyList(d);
  const i = rows.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return;
  const order = rows.map((r) => r.id);
  [order[i], order[j]] = [order[j]!, order[i]!];
  for (const [pos, rid] of order.entries())
    await d
      .update(s.policyDocuments)
      .set({ position: pos + 1 })
      .where(eq(s.policyDocuments.id, rid));
}

/** One published document's file, for /policies/<slug>. */
export async function policyFile(d: AnyDb, slug: string) {
  const [row] = await d
    .select({
      fileName: s.policyDocuments.fileName,
      contentType: s.policyDocuments.contentType,
      data: s.policyDocuments.data,
      updatedAt: s.policyDocuments.updatedAt,
    })
    .from(s.policyDocuments)
    .where(and(eq(s.policyDocuments.slug, slug), eq(s.policyDocuments.published, true)));
  return row ?? null;
}
