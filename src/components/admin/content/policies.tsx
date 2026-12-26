'use client';
// Content › Policies (D-77): upload, replace, reorder, hide and delete policy documents.
import { useRef, useState } from 'react';
import { deletePolicyAction, movePolicyAction, savePolicyAction } from '@/app/admin/(app)/content/actions';
import type { PolicyRow } from '@/server/admin/policies';
import { useAdmin } from '../context';
import { AreaField, ConfirmModal, FieldGrid, ModalFrame, TextField } from '../modal';
import { Switch } from '../page-parts';
import { c, col, DataTable } from '../table';
import { useAction } from '../use-action';

const MAX = 10 * 1024 * 1024;
const ACCEPT = '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const fileSize = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Africa/Accra', day: 'numeric', month: 'short', year: 'numeric' });

export function PolicyTable({ rows }: { rows: PolicyRow[] }) {
  const { can, openModal, toast, refresh } = useAdmin();
  const move = async (id: string, dir: -1 | 1) => {
    const r = await movePolicyAction(id, dir);
    if (!r.ok) toast(r.error);
    refresh();
  };
  return (
    <DataTable
      title="Policy documents"
      count={String(rows.length)}
      minW={760}
      empty={{ icon: 'file', text: 'No documents yet', sub: 'Upload a PDF or Word file. Guests open it from Policies on the website.' }}
      cols={[col('#'), col('TITLE'), col('FILE'), col('UPDATED'), col('STATUS')]}
      rows={rows.map((p, i) => ({
        key: p.id,
        on: () => openModal(<PolicyModal p={p} />),
        cells: [
          c(i + 1, 'mono'),
          c(p.title, 'wrap'),
          c(`${p.fileName} · ${fileSize(p.size)}`, 'mute'),
          c(day(p.updatedAt), 'mono'),
          c(p.published ? 'Live' : 'Hidden', 'chip', undefined, p.published ? 'green' : 'grey'),
        ],
        actions: [
          { label: 'Move up', icon: 'arrowup', iconOnly: true, disabled: i === 0, on: () => void move(p.id, -1) },
          { label: 'Move down', icon: 'arrowdown', iconOnly: true, disabled: i === rows.length - 1, on: () => void move(p.id, 1) },
          ...(p.published
            ? [
                {
                  label: 'Open on the website',
                  icon: 'external' as const,
                  iconOnly: true,
                  on: () => window.open(`/policies/${p.slug}`, '_blank'),
                },
              ]
            : []),
          { label: 'Edit document', icon: 'edit', iconOnly: true, on: () => openModal(<PolicyModal p={p} />) },
          ...(can('content.delete')
            ? [
                {
                  label: 'Delete document',
                  icon: 'trash' as const,
                  iconOnly: true,
                  kind: 'danger' as const,
                  on: () =>
                    openModal(
                      <ConfirmModal
                        title="Delete this document?"
                        sub={`${p.title} comes off the website.`}
                        confirm="Delete"
                        run={() => deletePolicyAction(p.id)}
                      />,
                    ),
                },
              ]
            : []),
        ],
      }))}
    />
  );
}

export function PolicyModal({ p }: { p: PolicyRow | null }) {
  const { run, busy, errors, setErrors } = useAction();
  const [title, setTitle] = useState(p?.title ?? '');
  const [description, setDescription] = useState(p?.description ?? '');
  const [live, setLive] = useState(p?.published ?? true);
  const [file, setFile] = useState<File | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const pick = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX) return setErrors({ ...errors, file: 'Up to 10 MB.' });
    if (!/\.(pdf|docx?)$/i.test(f.name)) return setErrors({ ...errors, file: 'PDF or Word (.docx, .doc) only.' });
    setErrors({ ...errors, file: '' });
    setFile(f);
    if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
  };
  return (
    <ModalFrame
      title={p ? 'Edit document' : 'Upload a policy document'}
      sub="Guests open it from Policies, linked in the website footer. PDF or Word, up to 10 MB."
      confirm={busy ? 'Uploading…' : p ? 'Save document' : 'Upload document'}
      busy={busy}
      onConfirm={() => {
        const err: Record<string, string> = {};
        if (title.trim().length < 2) err.title = 'Give the document a title.';
        if (!p && !file) err.file = 'Choose a PDF or Word file.';
        if (Object.keys(err).length) return setErrors(err);
        const form = new FormData();
        if (p) form.set('id', p.id);
        form.set('title', title);
        form.set('description', description);
        form.set('published', live ? '1' : '0');
        if (file) form.set('file', file);
        void run(() => savePolicyAction(form));
      }}
    >
      <FieldGrid>
        <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>File</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => input.current?.click()}
              style={{
                padding: '8px 14px',
                borderRadius: 8,
                border: '1px solid var(--line2)',
                background: 'var(--surface, transparent)',
                color: 'inherit',
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              {file || p ? 'Replace file' : 'Choose file'}
            </button>
            <span style={{ fontSize: 13, color: 'var(--mute)' }}>
              {file ? `${file.name} · ${fileSize(file.size)}` : p ? `${p.fileName} · ${fileSize(p.size)}` : 'No file chosen'}
            </span>
            <input ref={input} type="file" accept={ACCEPT} hidden aria-label="Policy file" onChange={(e) => pick(e.target.files?.[0])} />
          </div>
          {errors.file && <span style={{ fontSize: 12, color: 'var(--red, #B42318)' }}>{errors.file}</span>}
        </div>
        <TextField label="Title" value={title} onChange={setTitle} err={errors.title} wide placeholder="e.g. Cancellation policy" />
        <AreaField
          label="Short description"
          value={description}
          onChange={setDescription}
          wide
          rows={3}
          hint="Optional. One or two lines shown under the title."
        />
      </FieldGrid>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
        <Switch checked={live} onChange={() => setLive(!live)} label="Show on the website" size="sm" />
        <span>Show on the website</span>
      </div>
    </ModalFrame>
  );
}
