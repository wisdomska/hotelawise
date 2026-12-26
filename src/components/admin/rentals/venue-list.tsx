'use client';
// Venues & enquiries › Venues: the spaces guests can enquire about, added,
// edited and removed like rental items (D-70).
import { useState } from 'react';
import { signVenueUpload } from '@/app/admin/(app)/inventory/actions';
import { removeVenueAction, saveVenueAction } from '@/app/admin/(app)/rentals/actions';
import { formatGhs } from '@/lib/money';
import type { VenueAdminRow } from '@/server/admin/rentals';
import { useAdmin } from '../context';
import { AreaField, ConfirmModal, FieldGrid, ModalFrame, TextField } from '../modal';
import { c, col, DataTable, editable } from '../table';
import type { Action } from '../ui';
import { pickFiles, thumb, uploadPhoto } from '../upload';
import { useAction } from '../use-action';
import { PhotoField } from './inventory-view';

const guests = (v: VenueAdminRow) => (v.min && v.max ? `${v.min}–${v.max}` : v.max ? `Up to ${v.max}` : '');

export function VenueTable({ venues, canEdit }: { venues: VenueAdminRow[]; canEdit: boolean }) {
  const { openModal } = useAdmin();
  return (
    <DataTable
      title="Venues"
      count={String(venues.length)}
      minW={760}
      cols={[col('PHOTO'), col('VENUE'), col('GUESTS', 'right'), col('HIRE / DAY', 'right'), col('ENQUIRIES', 'right')]}
      rows={venues.map((v) => {
        const edit = (focus?: string) => () => openModal(<VenueModal v={v} focus={focus} />);
        const acts: Action[] = canEdit
          ? [
              { label: 'Edit venue', icon: 'edit', iconOnly: true, on: edit() },
              {
                label: `Remove ${v.name}`,
                icon: 'trash',
                kind: 'danger',
                iconOnly: true,
                on: () =>
                  openModal(
                    <ConfirmModal
                      title={`Remove ${v.name}?`}
                      sub={
                        v.enquiries
                          ? 'It comes off the website. Its past enquiries keep it on their records. Open enquiries must be finished or closed first.'
                          : 'It comes off the website.'
                      }
                      confirm="Remove"
                      run={() => removeVenueAction(v.slug)}
                    />,
                  ),
              },
            ]
          : [];
        return {
          key: v.slug,
          on: canEdit ? edit() : undefined,
          cells: [
            { t: '', img: { src: v.imageId ? thumb(v.imageId, 160) : null, alt: v.imageId ? v.name : `${v.name}, no photo` } },
            editable(c(v.name, undefined, v.label), 'Name', edit('Venue name'), canEdit),
            editable(c(guests(v), 'num'), 'Most guests', edit('Most guests'), canEdit),
            editable(c(v.hire ? formatGhs(v.hire) : 'Quoted', 'money'), 'Hire per day', edit('Hire per day'), canEdit),
            c(v.enquiries, 'num'),
          ],
          actions: acts,
        };
      })}
      empty={{ icon: 'tent', text: 'No venues yet', sub: 'Add a space guests can enquire about.' }}
    />
  );
}

export function VenueModal({ v, focus }: { v: VenueAdminRow | null; focus?: string }) {
  const { closeModal } = useAdmin();
  const { run, busy, errors, setErrors } = useAction();
  const [step, setStep] = useState(focus && ['Fewest guests', 'Most guests', 'Hire per day'].includes(focus) ? 1 : 0);
  const [f, setF] = useState({
    name: v?.name ?? '',
    label: v?.label ?? '',
    description: v?.description ?? '',
    min: v?.min == null ? '' : String(v.min),
    max: v?.max == null ? '' : String(v.max),
    hire: v ? String(v.hire / 100) : '',
  });
  const set = (k: keyof typeof f) => (val: string) => {
    setF((x) => ({ ...x, [k]: val }));
    setErrors({ ...errors, [k]: '' });
  };
  const [photo, setPhoto] = useState<{ id: string | null; fresh: boolean }>({ id: v?.imageId ?? null, fresh: false });
  const [uploading, setUploading] = useState(false);
  const pickPhoto = async () => {
    const [file] = await pickFiles();
    if (!file) return;
    setUploading(true);
    const up = await uploadPhoto(file, signVenueUpload, 2000);
    setUploading(false);
    if ('error' in up) return setErrors({ ...errors, photo: up.error });
    setErrors({ ...errors, photo: '' });
    setPhoto({ id: up.id, fresh: true });
  };
  const next = () => {
    if (step === 0) {
      if (f.name.trim().length < 2) return setErrors({ name: 'Give the venue a name.' });
      setErrors({});
      return setStep(1);
    }
    void run(() => saveVenueAction({ slug: v?.slug ?? null, ...f, imageId: photo.fresh ? photo.id : null })).then((r) => {
      if (!r.ok && (r.fields?.name || r.fields?.photo)) setStep(0);
    });
  };
  return (
    <ModalFrame
      title={v ? `Edit ${v.name}` : 'Add a venue'}
      sub={v ? 'Changes show on the website straight away.' : 'It appears on the home page and the rentals page as soon as you save.'}
      steps={{ labels: ['Details', 'Guests & price'], idx: step, go: setStep }}
      focus={focus}
      confirm={step === 0 ? 'Continue' : v ? 'Save venue' : 'Add venue'}
      onConfirm={next}
      busy={busy}
      secondary={step > 0 ? { label: 'Back', on: () => setStep(0) } : { label: 'Cancel', on: closeModal }}
    >
      <FieldGrid>
        {step === 0 ? (
          <>
            <TextField label="Venue name" value={f.name} onChange={set('name')} placeholder="e.g. Events hall" err={errors.name} />
            <TextField label="Short label" value={f.label} onChange={set('label')} placeholder="e.g. Indoor · AC" err={errors.label} />
            <AreaField
              label="Description"
              value={f.description}
              onChange={set('description')}
              placeholder="What it suits and what comes with it"
              rows={4}
              wide
            />
            <PhotoField id={photo.id} name={f.name || 'the venue'} busy={uploading} onPick={pickPhoto} err={errors.photo} />
          </>
        ) : (
          <>
            <TextField
              label="Fewest guests"
              value={f.min}
              onChange={set('min')}
              numeric
              hint="Leave empty if there’s no minimum."
              err={errors.min}
            />
            <TextField label="Most guests" value={f.max} onChange={set('max')} numeric err={errors.max} />
            <TextField
              label="Hire per day (GHS)"
              value={f.hire}
              onChange={set('hire')}
              numeric
              hint="Starts the quote. 0 if you price it case by case."
              err={errors.hire}
            />
          </>
        )}
      </FieldGrid>
    </ModalFrame>
  );
}
