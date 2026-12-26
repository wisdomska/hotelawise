'use client';
// Rooms & rates modals from Admin.dc.html buildModal: room type, rate rule,
// promo code and blocked dates, plus adding a room and changing its type.
import { useEffect, useState } from 'react';
import {
  addRoomAction,
  addRoomTypeAction,
  blockDatesAction,
  changeRoomTypeAction,
  removeRoomAction,
  loadRoomNumbers,
  loadRoomTypeOptions,
  savePromoAction,
  saveRoomTypeAction,
  saveRuleAction,
} from '@/app/admin/(app)/rooms/actions';
import { todayInAccra, type IsoDate } from '@/lib/dates';
import { formatGhs } from '@/lib/money';
import { useAdmin } from '../context';
import { AreaField, ConfirmModal, DateField, FieldGrid, Lines, ModalFrame, SelectField, TextField } from '../modal';
import { useAction } from '../use-action';

/** "All rooms" or a room type's name, for rules and promo codes (types come from the database, D-66). */
export const roomsLabel = (v: string | readonly string[] | null | undefined, types: readonly { code: string; name: string }[] = []) => {
  const codes = (typeof v === 'string' ? [v] : (v ?? [])).filter((x) => x && x !== 'all');
  return codes.length ? codes.map((c) => types.find((t) => t.code === c)?.name ?? c).join(', ') : 'All rooms';
};

/* Stay length in nights, entered as nights, weeks or months (a month counts as 30 nights) (D-78). */
const UNITS = [
  { value: 'nights', label: 'Nights', n: 1 },
  { value: 'weeks', label: 'Weeks', n: 7 },
  { value: 'months', label: 'Months', n: 30 },
] as const;
const asUnit = (nights: number | null | undefined): [string, string] =>
  !nights
    ? ['', 'nights']
    : nights % 30 === 0
      ? [String(nights / 30), 'months']
      : nights % 7 === 0
        ? [String(nights / 7), 'weeks']
        : [String(nights), 'nights'];
const toNights = (v: string, unit: string) => {
  if (v.trim() === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.round(n * (UNITS.find((u) => u.value === unit)?.n ?? 1))) : 'x';
};
export const stayLabel = (min: number | null | undefined, max: number | null | undefined) => {
  const one = (n: number) => {
    const [v, u] = asUnit(n);
    return `${v} ${Number(v) === 1 ? u.slice(0, -1) : u}`;
  };
  if (min && max) return min === max ? `stays of ${one(min)}` : `stays of ${one(min)} to ${one(max)}`;
  if (min) return `stays of ${one(min)} or more`;
  if (max) return `stays of up to ${one(max)}`;
  return '';
};
function useRoomOpts() {
  const o = useRoomTypes();
  return [{ value: 'all', label: 'All rooms' }, ...(o?.types ?? [])];
}

function useForm<T extends Record<string, string>>(init: T) {
  const { run, busy, errors, setErrors } = useAction();
  const [f, setF] = useState(init);
  const set = (k: keyof T) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    if (errors[k as string]) setErrors({ ...errors, [k]: '' });
  };
  return { f, set, run, busy, errors, setErrors };
}

export type RoomTypeSpec = {
  code: string;
  displayCode: string;
  name: string;
  note: string | null;
  price: number;
  sleeps: number;
  includedGuests: number;
  beds: string;
  bathroom: string;
  bestFor: string;
  amenities: string[];
  tier: boolean;
  /** The name of the variant a tier borrows its details from. */
  parent?: string;
};

export function RoomTypeModal({ t, focus }: { t: RoomTypeSpec; focus?: string }) {
  const { closeModal } = useAdmin();
  // Every room type, tiers included, has the same two steps (D-76). Price and amenities are on the second.
  const [step, setStep] = useState(focus === 'Price per night' || focus === 'Amenities' ? 1 : 0);
  const { f, set, run, busy, errors, setErrors } = useForm({
    name: t.name,
    displayCode: t.displayCode,
    note: t.note ?? '',
    price: String(t.price / 100),
    beds: t.beds,
    sleeps: String(t.sleeps),
    includedGuests: String(t.includedGuests),
    bathroom: t.bathroom,
    bestFor: t.bestFor,
    amenities: t.amenities.join('\n'),
  });
  const save = () => run(() => saveRoomTypeAction({ code: t.code, tier: t.tier, ...f }));
  const priceErr = Math.round(Number(f.price)) > 0 ? '' : 'Enter a price above 0.';
  return (
    <ModalFrame
      title={`Edit ${t.name} room`}
      sub={
        t.tier
          ? `A tier of the ${t.parent ?? 'base'} room, with its own details. Photos come from ${t.parent ?? 'the base room'}.`
          : 'Changes show on the website and checkout straight away. Photos are in Content › Photos.'
      }
      steps={{ labels: ['Details', 'Amenities & price'], idx: step, go: setStep }}
      focus={focus}
      confirm={step === 0 ? 'Continue' : 'Save room'}
      busy={busy}
      secondary={step > 0 ? { label: 'Back', on: () => setStep(0) } : { label: 'Cancel', on: closeModal }}
      onConfirm={() => {
        const err: Record<string, string> = {};
        if (step === 0) {
          if (f.name.trim().length < 2) err.name = 'Give the room a name.';
          if (!f.beds.trim()) err.beds = 'Describe the beds.';
          if (!f.bathroom.trim()) err.bathroom = 'Describe the bathroom.';
          if (Object.keys(err).length) return setErrors(err);
          return setStep(1);
        }
        if (!f.amenities.split('\n').some((x) => x.trim())) err.amenities = 'Add at least one amenity.';
        if (priceErr) err.price = priceErr;
        if (Object.keys(err).length) return setErrors(err);
        void save().then((r) => {
          if (!r.ok && r.fields && ['name', 'beds', 'bathroom'].some((k) => r.fields![k])) setStep(0);
        });
      }}
    >
      {step === 0 ? (
        <FieldGrid>
          <TextField label="Name" value={f.name} onChange={set('name')} placeholder="e.g. Standard" err={errors.name} />
          <TextField
            label="Short code"
            value={f.displayCode}
            onChange={set('displayCode')}
            placeholder="e.g. TWN"
            err={errors.displayCode}
          />
          {t.tier && <TextField label="Short line under the name" value={f.note} onChange={set('note')} wide />}
          <TextField label="Beds" value={f.beds} onChange={set('beds')} placeholder="e.g. 1 queen bed" err={errors.beds} />
          <SelectField
            label="Sleeps (most guests)"
            value={f.sleeps}
            onChange={set('sleeps')}
            options={['1', '2', '3', '4', '5', '6', '7', '8']}
          />
          <SelectField
            label="Price covers (guests)"
            value={f.includedGuests}
            onChange={set('includedGuests')}
            options={['1', '2', '3', '4', '5', '6', '7', '8']}
          />
          <TextField
            label="Bathroom"
            value={f.bathroom}
            onChange={set('bathroom')}
            placeholder="e.g. Private shower room"
            err={errors.bathroom}
          />
          <TextField label="Best for" value={f.bestFor} onChange={set('bestFor')} placeholder="e.g. Solo trips, short stays" wide />
        </FieldGrid>
      ) : (
        <FieldGrid>
          <AreaField
            label="Amenities"
            value={f.amenities}
            onChange={set('amenities')}
            placeholder={'Air-conditioning\nWi-Fi\nFlat-screen TV'}
            hint="One per line. Shown on the room page."
            err={errors.amenities}
            rows={6}
            wide
          />
          <TextField label="Price per night (GHS)" value={f.price} onChange={set('price')} numeric err={errors.price} />
        </FieldGrid>
      )}
    </ModalFrame>
  );
}

export type RuleSpec = {
  id: string;
  name: string;
  kind: 'range' | 'weekend' | 'longstay';
  monthDayFrom: string | null;
  monthDayTo: string | null;
  minNights: number | null;
  maxNights: number | null;
  appliesTo: string[] | null;
  direction: 'up' | 'down';
  unit: 'pct' | 'ghs';
  amount: number;
};

export function RuleModal({ r, example, focus }: { r: RuleSpec | null; example: { name: string; price: number }; focus?: string }) {
  const roomOpts = useRoomOpts();
  const { closeModal } = useAdmin();
  const [step, setStep] = useState(focus && ['Which rooms', 'Raise or lower'].includes(focus) ? 1 : 0);
  const Y = todayInAccra().slice(0, 4);
  const { f, set, run, busy, errors, setErrors } = useForm({
    name: r?.name ?? '',
    kind: r?.kind ?? 'range',
    from: r?.monthDayFrom ? `${Y}-${r.monthDayFrom}` : '',
    to: r?.monthDayTo ? `${Y}-${r.monthDayTo}` : '',
    minN: asUnit(r ? r.minNights : 7)[0],
    minU: asUnit(r ? r.minNights : 7)[1],
    maxN: asUnit(r?.maxNights)[0],
    maxU: asUnit(r?.maxNights)[1],
    rooms: r?.appliesTo?.length ? r.appliesTo.join(',') : 'all',
    direction: r?.direction ?? 'up',
    unit: r?.unit ?? 'pct',
    amount: r ? String(r.unit === 'ghs' ? r.amount / 100 : r.amount) : '',
  });
  const amt = Number(f.amount) || 0;
  const delta = f.unit === 'pct' ? Math.round((example.price * amt) / 100) : amt * 100;
  const after = Math.max(0, example.price + (f.direction === 'down' ? -delta : delta));
  return (
    <ModalFrame
      title={r ? 'Edit rate rule' : 'New rate rule'}
      sub="Rules change the nightly price on the website and checkout automatically."
      steps={{ labels: ['When', 'Price change'], idx: step, go: setStep }}
      focus={focus}
      confirm={step === 0 ? 'Continue' : 'Save rule'}
      busy={busy}
      secondary={step > 0 ? { label: 'Back', on: () => setStep(0) } : { label: 'Cancel', on: closeModal }}
      onConfirm={() => {
        if (step === 0) {
          const err: Record<string, string> = {};
          if (f.name.trim().length < 2) err.name = 'Give the rule a name.';
          const lo = toNights(f.minN, f.minU);
          const hi = toNights(f.maxN, f.maxU);
          if (lo === 'x') err.minNights = 'Enter a number.';
          else if (f.kind === 'longstay' && !(Number(lo) >= 2)) err.minNights = 'Enter 2 nights or more.';
          if (hi === 'x') err.maxNights = 'Enter a number.';
          else if (hi && lo && Number(hi) < Number(lo)) err.maxNights = 'Make it at least the minimum.';
          if (f.kind === 'range' && !f.from) err.from = 'Pick a date.';
          if (f.kind === 'range' && !f.to) err.to = 'Pick a date.';
          if (Object.keys(err).length) return setErrors(err);
          return setStep(1);
        }
        const { minN, minU, maxN, maxU, ...rest } = f;
        const stay = { minNights: toNights(minN, minU), maxNights: toNights(maxN, maxU) };
        void run(() => saveRuleAction({ id: r?.id ?? null, ...rest, ...stay })).then((res) => {
          if (!res.ok && res.fields && ['name', 'from', 'to', 'minNights', 'maxNights'].some((k) => res.fields![k])) setStep(0);
        });
      }}
    >
      {step === 0 ? (
        <FieldGrid>
          <TextField label="Rule name" value={f.name} onChange={set('name')} placeholder="e.g. Easter weekend" err={errors.name} wide />
          <SelectField
            label="When does it apply?"
            value={f.kind}
            onChange={set('kind')}
            wide
            options={[
              { value: 'range', label: 'On set dates, every year' },
              { value: 'weekend', label: 'Every Friday and Saturday night' },
              { value: 'longstay', label: 'When guests stay longer' },
            ]}
          />
          {f.kind === 'range' && (
            <>
              <DateField label="From" value={f.from} onChange={set('from')} min={`${Y}-01-01`} err={errors.from} />
              <DateField label="To" value={f.to} onChange={set('to')} min={`${Y}-01-01`} hint="Can run past New Year." err={errors.to} />
            </>
          )}
          {/* Any rule can be limited to a stay length, like 7 nights to 1 month (D-78). Blank = no limit. */}
          <TextField
            label="Shortest stay"
            value={f.minN}
            onChange={set('minN')}
            numeric
            err={errors.minNights}
            placeholder={f.kind === 'longstay' ? 'e.g. 7' : 'Any'}
          />
          <SelectField
            label="Shortest stay in"
            value={f.minU}
            onChange={set('minU')}
            options={UNITS.map(({ value, label }) => ({ value, label }))}
          />
          <TextField
            label="Longest stay"
            value={f.maxN}
            onChange={set('maxN')}
            numeric
            err={errors.maxNights}
            placeholder="No limit"
            hint="Leave blank for no limit. A month counts as 30 nights."
          />
          <SelectField
            label="Longest stay in"
            value={f.maxU}
            onChange={set('maxU')}
            options={UNITS.map(({ value, label }) => ({ value, label }))}
          />
        </FieldGrid>
      ) : (
        <>
          <FieldGrid>
            <SelectField
              label="Which rooms?"
              value={f.rooms}
              multiple
              onChange={(v) => {
                // Pick any number of room types; "All rooms" clears the others, and picking a type clears "All rooms".
                const had = f.rooms.split(',');
                const now = v.split(',').filter(Boolean);
                const next = now.includes('all') && !had.includes('all') ? ['all'] : now.filter((x) => x !== 'all');
                set('rooms')(next.length ? next.join(',') : 'all');
              }}
              options={roomOpts}
              wide
            />
            <SelectField
              label="Raise or lower?"
              value={f.direction}
              onChange={set('direction')}
              options={[
                { value: 'up', label: 'Raise the price' },
                { value: 'down', label: 'Lower the price' },
              ]}
            />
            <SelectField
              label="By"
              value={f.unit}
              onChange={set('unit')}
              options={[
                { value: 'pct', label: 'A percentage' },
                { value: 'ghs', label: 'An amount (GHS a night)' },
              ]}
            />
            <TextField
              label={f.unit === 'pct' ? 'Percentage' : 'Amount (GHS)'}
              value={f.amount}
              onChange={set('amount')}
              numeric
              err={errors.amount}
            />
          </FieldGrid>
          {amt > 0 && (
            <Lines
              lines={[
                {
                  k: `EXAMPLE · ${example.name.toUpperCase()} AT ${formatGhs(example.price)}`,
                  v: `${formatGhs(after)} a night`,
                  weight: 500,
                },
              ]}
            />
          )}
        </>
      )}
    </ModalFrame>
  );
}

export type PromoSpec = {
  id: string;
  code: string;
  type: 'pct' | 'ghs' | 'breakfast';
  value: number;
  endsOn: string | null;
  appliesTo: string | null;
  minNights: number | null;
};

export function PromoModal({ p, focus }: { p: PromoSpec | null; focus?: string }) {
  const roomOpts = useRoomOpts();
  const { closeModal } = useAdmin();
  const [step, setStep] = useState(focus && ['Ends', 'Which rooms'].includes(focus) ? 1 : 0);
  const { f, set, run, busy, errors, setErrors } = useForm({
    code: p?.code ?? '',
    type: p?.type ?? 'pct',
    value: p ? String(p.type === 'ghs' ? p.value / 100 : p.value) : '',
    ends: p?.endsOn ? 'date' : p ? 'never' : 'date',
    until: p?.endsOn ?? '',
    rooms: p?.appliesTo ?? 'all',
    minNights: String(p?.minNights ?? 0),
  });
  return (
    <ModalFrame
      title={p ? 'Edit promo code' : 'New promo code'}
      sub="Guests enter the code at checkout. It works straight away."
      steps={{ labels: ['Code', 'Limits'], idx: step, go: setStep }}
      focus={focus}
      confirm={step === 0 ? 'Continue' : 'Save code'}
      busy={busy}
      secondary={step > 0 ? { label: 'Back', on: () => setStep(0) } : { label: 'Cancel', on: closeModal }}
      onConfirm={() => {
        if (step === 0) {
          const err: Record<string, string> = {};
          const code = f.code.trim().toUpperCase();
          if (!/^[A-Z0-9]{3,12}$/.test(code)) err.code = 'Use 3 to 12 letters or numbers, no spaces.';
          if (f.type !== 'breakfast') {
            const v = Number(f.value);
            if (!(v > 0)) err.value = 'Enter a number above 0.';
            else if (f.type === 'pct' && v > 90) err.value = 'Keep it at 90% or less.';
          }
          if (Object.keys(err).length) return setErrors(err);
          set('code')(code);
          return setStep(1);
        }
        void run(() => savePromoAction({ id: p?.id ?? null, ...f })).then((r) => {
          if (!r.ok && r.fields && ['code', 'value'].some((k) => r.fields![k])) setStep(0);
        });
      }}
    >
      {step === 0 ? (
        <FieldGrid>
          <TextField
            label="Code"
            value={f.code}
            onChange={set('code')}
            hint="Letters and numbers, 3 to 12 characters. Guests type this at checkout."
            err={errors.code}
            wide
          />
          <SelectField
            label="Discount"
            value={f.type}
            onChange={set('type')}
            options={[
              { value: 'pct', label: 'Percentage off the room' },
              { value: 'ghs', label: 'Amount off (GHS)' },
              { value: 'breakfast', label: 'Free breakfast' },
            ]}
          />
          {f.type !== 'breakfast' && (
            <TextField
              label={f.type === 'pct' ? 'Percentage' : 'Amount (GHS)'}
              value={f.value}
              onChange={set('value')}
              numeric
              err={errors.value}
            />
          )}
        </FieldGrid>
      ) : (
        <FieldGrid>
          <SelectField
            label="Ends"
            value={f.ends}
            onChange={set('ends')}
            options={[
              { value: 'date', label: 'On a date' },
              { value: 'never', label: 'No end date' },
            ]}
          />
          {f.ends === 'date' && (
            <DateField label="Last day" value={f.until} onChange={set('until')} min={todayInAccra()} err={errors.until} />
          )}
          <SelectField label="Which rooms?" value={f.rooms} onChange={set('rooms')} options={roomOpts} />
          <TextField
            label="Minimum nights"
            value={f.minNights}
            onChange={set('minNights')}
            numeric
            hint="0 means any stay."
            err={errors.minNights}
          />
        </FieldGrid>
      )}
    </ModalFrame>
  );
}

export function BlackoutModal() {
  const today = todayInAccra();
  const [rooms, setRooms] = useState<string[]>([]);
  const { f, set, run, busy, errors, setErrors } = useForm({ from: today as string, to: today as string, room: 'all', reason: '' });
  useEffect(() => {
    void loadRoomNumbers().then((r) => setRooms(r ?? []));
  }, []);
  return (
    <ModalFrame
      title="Block dates"
      sub="Blocked nights can’t be booked online. Existing bookings are not affected."
      confirm="Block dates"
      busy={busy}
      onConfirm={() => {
        const err: Record<string, string> = {};
        if (f.to < f.from) err.to = 'End date must be on or after the start.';
        if (!f.reason.trim()) err.reason = 'Add a short reason.';
        if (Object.keys(err).length) return setErrors(err);
        void run(() => blockDatesAction(f));
      }}
    >
      <FieldGrid>
        <DateField label="From" value={f.from as IsoDate} onChange={set('from')} min={today} err={errors.from} />
        <DateField label="To" value={f.to as IsoDate} onChange={set('to')} min={f.from} err={errors.to} />
        <SelectField
          label="Rooms"
          value={f.room}
          onChange={set('room')}
          options={[{ value: 'all', label: 'All rooms' }, ...rooms.map((n) => ({ value: n, label: `Room ${n}` }))]}
        />
        <TextField label="Reason" value={f.reason} onChange={set('reason')} placeholder="e.g. Repainting" err={errors.reason} />
      </FieldGrid>
    </ModalFrame>
  );
}

type RoomTypeOpts = { types: { value: string; label: string; numbers: string[] }[]; removed: string[] };

// Rooms & rates hands its room types and removed rooms straight to these forms (modals render
// outside the page, so no context reaches them). Elsewhere (the bookings drawer) they're fetched.
let pageRoomTypes: RoomTypeOpts | null = null;
export function shareRoomTypes(types: readonly { code: string; name: string; numbers: string[] }[], removed: string[]) {
  pageRoomTypes = { types: types.map((t) => ({ value: t.code, label: t.name, numbers: t.numbers })), removed };
}

function useRoomTypes() {
  const [o, setO] = useState<RoomTypeOpts | null>(pageRoomTypes);
  useEffect(() => {
    void loadRoomTypeOptions()
      .then((x) => x && setO(x))
      .catch(() => {});
  }, []);
  return o;
}

/** Pick a room already in the system (a removed one to bring back, or one to move from another type), or create one. */
export function AddRoomModal({ type: preset = '' }: { type?: string } = {}) {
  const o = useRoomTypes();
  const { f, set, run, busy, errors, setErrors } = useForm({ room: '', number: '', type: preset });
  const [creating, setCreating] = useState(false);
  const type = f.type || o?.types[0]?.value || '';
  const others = (o?.types ?? []).filter((t) => t.value !== type);
  const roomOpts = [
    ...(o?.removed ?? []).map((n) => ({ value: `r:${n}`, label: `${n} · removed, bring it back` })),
    ...others.flatMap((t) => t.numbers.map((n) => ({ value: `m:${n}`, label: `${n} · move from ${t.label}` }))),
  ];
  // With nothing in the system to pick, it can only be a new room.
  const isNew = creating || (!!o && roomOpts.length === 0);
  const number = isNew ? f.number.trim() : f.room.slice(2);
  const moving = !isNew && f.room.startsWith('m:');
  const swap = (toNew: boolean) => {
    setCreating(toNew);
    setErrors({});
  };
  return (
    <ModalFrame
      title="Add a room"
      sub={
        moving
          ? 'The room moves to this type and takes its price. Not possible while it has a guest or upcoming stays.'
          : 'It goes on the room board and can be booked on the website straight away, at its type’s price.'
      }
      confirm={moving ? 'Move room' : 'Add room'}
      busy={busy}
      onConfirm={() => {
        if (!type) return setErrors({ type: 'Pick a room type.' });
        if (!number) return setErrors(isNew ? { number: 'Enter the new room’s number.' } : { room: 'Pick a room.' });
        void run(() => (moving ? changeRoomTypeAction(number, type) : addRoomAction({ number, type })));
      }}
    >
      <FieldGrid>
        <SelectField label="Room type" value={type} onChange={set('type')} options={o?.types ?? []} err={errors.type} />
        {isNew ? (
          <TextField label="New room number" value={f.number} onChange={set('number')} placeholder="e.g. 209" err={errors.number} />
        ) : (
          <SelectField label="Room" value={f.room} onChange={set('room')} options={roomOpts} err={errors.room} />
        )}
      </FieldGrid>
      {!!roomOpts.length && (
        <button
          type="button"
          onClick={() => swap(!isNew)}
          style={{
            alignSelf: 'flex-start',
            padding: 0,
            border: 'none',
            background: 'transparent',
            color: 'var(--ink)',
            fontSize: 13,
            textDecoration: 'underline',
            textUnderlineOffset: 3,
            cursor: 'pointer',
          }}
        >
          {isNew ? 'Pick an existing room instead' : 'Create a new room instead'}
        </button>
      )}
    </ModalFrame>
  );
}

export function ChangeRoomTypeModal({ number, current }: { number: string; current: string }) {
  const o = useRoomTypes();
  const { f, set, run, busy } = useForm({ type: current });
  return (
    <ModalFrame
      title={`Change room ${number}’s type`}
      sub="The room takes the new type’s price and details. Not possible while it has a guest or upcoming stays."
      confirm="Change type"
      busy={busy}
      onConfirm={() => void run(() => changeRoomTypeAction(number, f.type))}
    >
      <FieldGrid>
        <SelectField label="Room type" value={f.type} onChange={set('type')} options={o?.types ?? []} wide />
      </FieldGrid>
    </ModalFrame>
  );
}

/** A new room type with its own details, or a tier of an existing one (D-66). */
type TypeDetails = {
  code: string;
  name: string;
  tier: boolean;
  beds?: string;
  sleeps?: number;
  includedGuests?: number;
  bathroom?: string;
  bestFor?: string;
  amenities?: string[];
};

/** Same two steps as editing a room type (D-76). Picking "a tier of" fills its details from that type, to change. */
export function AddRoomTypeModal({ types }: { types: TypeDetails[] }) {
  const { closeModal } = useAdmin();
  const [step, setStep] = useState(0);
  const { f, set, run, busy, errors, setErrors } = useForm({
    parent: '',
    name: '',
    displayCode: '',
    price: '',
    beds: '',
    sleeps: '2',
    includedGuests: '2',
    bathroom: '',
    bestFor: '',
    amenities: '',
  });
  const tier = !!f.parent;
  const pickKind = (v: string) => {
    set('parent')(v);
    const p = types.find((x) => x.code === v);
    if (!p) return;
    set('beds')(p.beds ?? '');
    set('sleeps')(String(p.sleeps ?? 2));
    set('includedGuests')(String(p.includedGuests ?? 2));
    set('bathroom')(p.bathroom ?? '');
    set('bestFor')(p.bestFor ?? '');
    set('amenities')((p.amenities ?? []).join('\n'));
  };
  return (
    <ModalFrame
      title="Add a room type"
      sub="It shows on the website once you add rooms to it. Photos are in Content › Photos."
      steps={{ labels: ['Details', 'Amenities & price'], idx: step, go: setStep }}
      confirm={step === 0 ? 'Continue' : 'Add room type'}
      busy={busy}
      secondary={step > 0 ? { label: 'Back', on: () => setStep(0) } : { label: 'Cancel', on: closeModal }}
      onConfirm={() => {
        const err: Record<string, string> = {};
        if (step === 0) {
          if (f.name.trim().length < 2) err.name = 'Give it a name.';
          if (!/^[A-Za-z0-9+]{2,6}$/.test(f.displayCode.trim())) err.displayCode = 'Use 2–6 letters, numbers or +, like TWN.';
          if (!f.beds.trim()) err.beds = 'Describe the beds.';
          if (!f.bathroom.trim()) err.bathroom = 'Describe the bathroom.';
          if (Object.keys(err).length) return setErrors(err);
          return setStep(1);
        }
        if (!f.amenities.split('\n').some((x) => x.trim())) err.amenities = 'Add at least one amenity.';
        if (!(Number(f.price) > 0)) err.price = 'Enter a price above 0.';
        if (Object.keys(err).length) return setErrors(err);
        void run(() => addRoomTypeAction(f)).then((r) => {
          if (r && !r.ok && r.fields && ['name', 'displayCode', 'beds', 'bathroom'].some((k) => r.fields![k])) setStep(0);
        });
      }}
    >
      {step === 0 ? (
        <FieldGrid>
          <SelectField
            label="Kind"
            value={f.parent}
            onChange={pickKind}
            options={[
              { value: '', label: 'A new room type' },
              ...types.filter((t) => !t.tier).map((t) => ({ value: t.code, label: `A tier of ${t.name}` })),
            ]}
            wide
          />
          <TextField
            label="Name"
            value={f.name}
            onChange={set('name')}
            placeholder={tier ? 'e.g. Standard Plus' : 'e.g. Family'}
            err={errors.name}
          />
          <TextField
            label="Short code"
            value={f.displayCode}
            onChange={set('displayCode')}
            placeholder={tier ? 'e.g. STD+' : 'e.g. FAM'}
            err={errors.displayCode}
          />
          <TextField label="Beds" value={f.beds} onChange={set('beds')} placeholder="e.g. 2 double beds" err={errors.beds} />
          <SelectField
            label="Sleeps (most guests)"
            value={f.sleeps}
            onChange={set('sleeps')}
            options={['1', '2', '3', '4', '5', '6', '7', '8']}
          />
          <SelectField
            label="Price covers (guests)"
            value={f.includedGuests}
            onChange={set('includedGuests')}
            options={['1', '2', '3', '4', '5', '6', '7', '8']}
          />
          <TextField
            label="Bathroom"
            value={f.bathroom}
            onChange={set('bathroom')}
            placeholder="e.g. Private shower room"
            err={errors.bathroom}
          />
          <TextField label="Best for" value={f.bestFor} onChange={set('bestFor')} placeholder="e.g. Families" wide />
        </FieldGrid>
      ) : (
        <FieldGrid>
          <AreaField
            label="Amenities"
            value={f.amenities}
            onChange={set('amenities')}
            placeholder={'Air-conditioning\nWi-Fi\nFlat-screen TV'}
            hint="One per line. Shown on the room page."
            err={errors.amenities}
            rows={6}
            wide
          />
          <TextField label="Price per night (GHS)" value={f.price} onChange={set('price')} numeric err={errors.price} />
        </FieldGrid>
      )}
    </ModalFrame>
  );
}

/** One room type's rooms: add a number, move a room to another type, or remove it. */
export function TypeRoomsModal({ code, name, numbers }: { code: string; name: string; numbers: string[] }) {
  const { openModal, closeModal } = useAdmin();
  return (
    <ModalFrame
      title={`${name} rooms`}
      sub={
        numbers.length
          ? 'Move a room to another type, take it out, or add another.'
          : 'No rooms yet. Add one and the type shows on the website.'
      }
      confirm="Add a room"
      secondary={{ label: 'Close', on: closeModal }}
      onConfirm={() => openModal(<AddRoomModal type={code} />)}
    >
      {numbers.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {numbers.map((n) => (
            <div
              key={n}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 10px',
                border: '1px solid var(--line2)',
                borderRadius: 8,
              }}
            >
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 14, flex: 1 }}>Room {n}</span>
              <button type="button" onClick={() => openModal(<ChangeRoomTypeModal number={n} current={code} />)} style={smallBtn}>
                Move to…
              </button>
              <button
                type="button"
                onClick={() =>
                  openModal(
                    <ConfirmModal
                      title={`Remove room ${n}?`}
                      sub="It comes off the room board and the website. Past bookings keep the room number."
                      confirm="Remove room"
                      run={() => removeRoomAction(n)}
                    />,
                  )
                }
                style={{ ...smallBtn, color: 'var(--red)' }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </ModalFrame>
  );
}

const smallBtn: React.CSSProperties = {
  height: 32,
  padding: '0 10px',
  borderRadius: 8,
  border: '1px solid var(--line2)',
  background: 'transparent',
  fontSize: 12.5,
};
