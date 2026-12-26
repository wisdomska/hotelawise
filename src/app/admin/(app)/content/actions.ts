'use server';
// Content › photos, gallery, copy, venues, FAQ, testimonials and the banner.
import { z } from 'zod';
import { done, fail } from '@/lib/admin/result';
import { act, read } from '@/server/admin/act';
import { signUpload } from '@/server/admin/cloudinary';
import {
  addGalleryPhotos,
  CATEGORIES,
  deleteFaq,
  deleteGalleryItem,
  deleteTestimonial,
  moveItem,
  saveCopy,
  saveFaq,
  saveTestimonial,
  setSlotPhoto,
  setTestimonialLive,
  updateGalleryItem,
} from '@/server/admin/content';
import { deletePolicy, movePolicy, POLICY_MAX_BYTES, savePolicy } from '@/server/admin/policies';
import { BANNER_KEYS, saveSettings } from '@/server/admin/settings';

const uuid = z.string().uuid();
const SITE = { site: true } as const;

export async function signPhotoUpload(area: 'photos' | 'gallery') {
  return read('content.edit', () => signUpload(z.enum(['photos', 'gallery']).parse(area)));
}

export async function saveCopyAction(section: string, patch: Record<string, string | boolean>) {
  const p = z.record(z.string().max(80), z.string().max(4000)).parse(patch);
  return act(
    'content.edit',
    async (tx, who) => {
      await saveCopy(tx, who, section.slice(0, 60), p);
      return done(`${section} saved.`, 'Live on the website now.');
    },
    SITE,
  );
}

export async function saveBannerAction(patch: Record<string, string | boolean>) {
  return act(
    'content.edit',
    async (tx, who) => {
      await saveSettings(tx, who, 'Announcement banner', patch, BANNER_KEYS);
      return done('Announcement banner saved.', 'Live on the website now.');
    },
    SITE,
  );
}

export async function setSlotAction(slot: string, imageId: string | null, label: string) {
  return act(
    'content.edit',
    async (tx, who) => {
      await setSlotPhoto(tx, who, z.string().max(40).parse(slot), imageId === null ? null : z.string().max(200).parse(imageId));
      return done(imageId ? 'Photo replaced.' : 'Original photo back.', `${label.slice(0, 60)} · live on the website now.`);
    },
    SITE,
  );
}

export async function addGalleryAction(ids: string[]) {
  const list = z.array(z.string().max(200)).max(30).parse(ids);
  return act(
    'content.edit',
    async (tx, who) => {
      await addGalleryPhotos(tx, who, list);
      return done(`${list.length} photo${list.length > 1 ? 's' : ''} uploaded.`, 'Add alt text to publish them on the site.');
    },
    SITE,
  );
}

export async function saveGalleryAction(id: string, patch: { alt: string; category: string; published: boolean }) {
  const p = z.object({ alt: z.string().max(300), category: z.enum(CATEGORIES), published: z.boolean() }).parse(patch);
  return act(
    'content.edit',
    async (tx, who) => {
      await updateGalleryItem(tx, who, uuid.parse(id), p);
      return done('Photo saved.', p.published ? 'Showing in the gallery.' : 'Hidden from the gallery.');
    },
    SITE,
  );
}

export async function deleteGalleryAction(id: string) {
  return act(
    'content.delete',
    async (tx, who) => {
      await deleteGalleryItem(tx, who, uuid.parse(id));
      return done('Photo deleted.');
    },
    SITE,
  );
}

export async function moveAction(kind: 'faq' | 'testimonial' | 'gallery', id: string, dir: -1 | 1) {
  const k = z.enum(['faq', 'testimonial', 'gallery']).parse(kind);
  return act(
    'content.edit',
    async (tx, who) => {
      const moved = await moveItem(tx, who, k, uuid.parse(id), dir < 0 ? -1 : 1);
      return done(moved ? 'Order saved.' : dir < 0 ? 'Already at the top.' : 'Already at the bottom.');
    },
    SITE,
  );
}

export async function saveFaqAction(input: { id: string | null; q: string; a: string; published: boolean }) {
  const p = z.object({ id: uuid.nullable(), q: z.string().max(400), a: z.string().max(4000), published: z.boolean() }).parse(input);
  return act(
    'content.edit',
    async (tx, who) => {
      const { created } = await saveFaq(tx, who, p);
      return done(created ? 'Question added.' : 'Question saved.', p.published ? 'Live on the Contact page.' : 'Saved as hidden.');
    },
    SITE,
  );
}

export async function deleteFaqAction(id: string) {
  return act(
    'content.delete',
    async (tx, who) => {
      await deleteFaq(tx, who, uuid.parse(id));
      return done('Question deleted.');
    },
    SITE,
  );
}

export async function saveTestimonialAction(input: { id: string | null; quote: string; from: string; live: boolean }) {
  const p = z.object({ id: uuid.nullable(), quote: z.string().max(800), from: z.string().max(200), live: z.boolean() }).parse(input);
  return act(
    'content.edit',
    async (tx, who) => {
      await saveTestimonial(tx, who, p);
      return done(p.id ? 'Testimonial saved.' : 'Testimonial added.', p.live ? 'Live on the home page.' : 'Saved as a draft.');
    },
    SITE,
  );
}

export async function testimonialLiveAction(id: string, live: boolean) {
  return act(
    'content.edit',
    async (tx, who) => {
      const from = await setTestimonialLive(tx, who, uuid.parse(id), !!live);
      return done(live ? 'Testimonial published.' : 'Testimonial unpublished.', from);
    },
    SITE,
  );
}

export async function deleteTestimonialAction(id: string) {
  return act(
    'content.delete',
    async (tx, who) => {
      await deleteTestimonial(tx, who, uuid.parse(id));
      return done('Testimonial deleted.');
    },
    SITE,
  );
}

/* ── policy documents (D-77) ── */

/** Takes FormData so the file comes as a File: id, title, description, published ('1'/'0') and file. */
export async function savePolicyAction(form: FormData) {
  const str = (k: string) => (typeof form.get(k) === 'string' ? (form.get(k) as string) : '');
  const id = str('id') ? uuid.parse(str('id')) : null;
  const title = str('title').trim().slice(0, 100);
  const description = str('description').trim().slice(0, 300);
  const f = form.get('file');
  const errs: Record<string, string> = {};
  if (title.length < 2) errs.title = 'Give the document a title.';
  if (!id && !(f instanceof File && f.size)) errs.file = 'Choose a PDF or Word file.';
  if (f instanceof File && f.size > POLICY_MAX_BYTES) errs.file = 'Up to 10 MB.';
  if (Object.keys(errs).length) return fail('Check the highlighted fields.', errs);
  const file = f instanceof File && f.size ? { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } : null;
  return act(
    'content.edit',
    async (tx, who) => {
      await savePolicy(tx, who, { id, title, description, published: str('published') !== '0', file });
      return done(id ? 'Document saved.' : 'Document added.', 'Guests can open it from Policies on the website.');
    },
    SITE,
  );
}

export async function deletePolicyAction(id: string) {
  return act(
    'content.delete',
    async (tx, who) => {
      await deletePolicy(tx, who, uuid.parse(id));
      return done('Document deleted.', 'It’s off the website.');
    },
    SITE,
  );
}

export async function movePolicyAction(id: string, dir: number) {
  return act(
    'content.edit',
    async (tx) => {
      await movePolicy(tx, uuid.parse(id), dir < 0 ? -1 : 1);
      return done('Order saved.');
    },
    SITE,
  );
}
