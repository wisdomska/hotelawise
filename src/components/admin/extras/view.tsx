'use client';
// Extras (D-88): the hotel's own stock of drinks, water and toiletries sold to staying
// guests. Items with price and stock, deliveries, count corrections, and the latest moves.
import { useState } from 'react';
import { changeStockAction, retireExtraAction, saveExtraAction } from '@/app/admin/(app)/extras/actions';
import { formatGhs } from '@/lib/money';
import type { ExtraMove, ExtraRow } from '@/server/admin/extras';
import { useAdmin } from '../context';
import { ConfirmModal, FieldGrid, ModalFrame, Note, SelectField, TextField } from '../modal';
import { KpiGrid, PageHeader } from '../page-parts';
import { c, col, DataTable } from '../table';
import type { Action } from '../ui';
import { useAction } from '../use-action';

const CATEGORIES = ['Drinks', 'Toiletries', 'Other'] as const;
const low = (it: ExtraRow) => it.stock <= it.lowAt;
const KIND = { sale: 'Sold', restock: 'Delivery', adjust: 'Count corrected' } as const;
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Accra' });

export function ExtrasView({ items, moves }: { items: ExtraRow[]; moves: ExtraMove[] }) {
  const { can, openModal } = useAdmin();
  const canEdit = can('extras.edit');
  const canStock = can('extras.stock');
  const short = items.filter(low);
  const value = items.reduce((t, i) => t + i.stock * i.price, 0);
  const actions: Action[] = canEdit
    ? [{ label: 'Add item', icon: 'plus', kind: 'primary', on: () => openModal(<ExtraModal item={null} />) }]
    : [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader
        title="Extras"
        sub="Drinks, water and toiletries sold to guests. Selling one from Record a payment adds it to the bill and takes it out of stock."
        actions={actions}
      />
      <KpiGrid
        kpis={[
          { label: 'Items', value: String(items.length), sub: `${items.reduce((t, i) => t + i.stock, 0)} units in stock` },
          { label: 'Sold today', value: String(items.reduce((t, i) => t + i.soldToday, 0)), sub: 'units charged to rooms' },
          { label: 'Stock value', value: formatGhs(value), sub: 'at selling price' },
          {
            label: 'Running low',
            value: String(short.length),
            sub: short.map((i) => i.name).join(', ') || 'Nothing',
            subColor: short.length ? 'var(--amber-ink)' : 'var(--green)',
          },
        ]}
      />
      <DataTable
        title="Items"
        count={String(items.length)}
        minW={760}
        cols={[col('ITEM'), col('TYPE'), col('PRICE', 'right'), col('IN STOCK', 'right'), col('SOLD TODAY', 'right')]}
        rows={items.map((it) => {
          const acts: Action[] = [];
          if (canStock)
            acts.push({ label: 'Delivery', icon: 'plus', iconOnly: true, on: () => openModal(<StockModal item={it} mode="restock" />) });
          if (canEdit) {
            acts.push({
              label: 'Correct the count',
              icon: 'clipboard',
              iconOnly: true,
              on: () => openModal(<StockModal item={it} mode="count" />),
            });
            acts.push({ label: 'Edit item', icon: 'edit', iconOnly: true, on: () => openModal(<ExtraModal item={it} />) });
            acts.push({
              label: 'Remove item',
              icon: 'trash',
              iconOnly: true,
              on: () =>
                openModal(
                  <ConfirmModal
                    title={`Remove ${it.name}?`}
                    sub="It stops showing on Record a payment. Past sales keep their records."
                    confirm="Remove"
                    run={() => retireExtraAction(it.id)}
                  />,
                ),
            });
          }
          return {
            key: it.id,
            on: canEdit ? () => openModal(<ExtraModal item={it} />) : undefined,
            cells: [
              c(it.name, undefined, it.price ? undefined : 'No price yet'),
              c(it.category, 'mute'),
              c(it.price ? formatGhs(it.price) : '—', 'money'),
              c(it.stock, 'num', low(it) ? (it.stock ? 'Running low' : 'Out of stock') : undefined),
              c(it.soldToday, 'num'),
            ],
            actions: acts,
          };
        })}
        empty={{ icon: 'coffee', text: 'No extras yet', sub: 'Add drinks, water and toiletries you sell.' }}
      />
      <DataTable
        title="Latest stock moves"
        count={String(moves.length)}
        minW={760}
        cols={[col('WHEN'), col('ITEM'), col('MOVE'), col('UNITS', 'right'), col('BOOKING'), col('BY')]}
        rows={moves.map((m) => ({
          key: m.id,
          cells: [
            c(when(m.at), 'mono'),
            c(m.item, undefined, m.note || undefined),
            c(KIND[m.kind], 'chip', undefined, m.kind === 'sale' ? 'mid' : m.kind === 'restock' ? 'green' : 'amber'),
            c(m.delta > 0 ? `+${m.delta}` : String(m.delta), 'num'),
            c(m.booking ?? '—', 'mono'),
            c(m.by ?? '—', 'mute'),
          ],
        }))}
        empty={{ icon: 'clipboard', text: 'No moves yet', sub: 'Sales, deliveries and corrections show here.' }}
      />
    </div>
  );
}

export function ExtraModal({ item }: { item: ExtraRow | null }) {
  const { run, busy, errors, setErrors } = useAction();
  const [f, setF] = useState({
    name: item?.name ?? '',
    category: item?.category ?? 'Drinks',
    price: item?.price ? String(item.price / 100) : '',
    lowAt: String(item?.lowAt ?? 5),
    stock: '',
  });
  const set = (k: keyof typeof f) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors({ ...errors, [k]: '' });
  };
  return (
    <ModalFrame
      title={item ? 'Edit item' : 'Add an extra'}
      sub={item ? 'A new price applies to sales from now on.' : 'It shows on Record a payment once it has a price.'}
      confirm={item ? 'Save' : 'Add item'}
      busy={busy}
      onConfirm={() => {
        if (f.name.trim().length < 2) return setErrors({ name: 'Give the item a name.' });
        void run(() =>
          saveExtraAction({
            id: item?.id,
            name: f.name,
            category: f.category as (typeof CATEGORIES)[number],
            price: f.price,
            lowAt: f.lowAt,
            stock: item ? undefined : f.stock,
          }),
        );
      }}
    >
      <FieldGrid>
        <TextField label="Item name" value={f.name} onChange={set('name')} placeholder="e.g. Voltic water 500ml" err={errors.name} />
        <SelectField label="Type" value={f.category} onChange={set('category')} options={[...CATEGORIES]} />
        <TextField label="Price (GHS)" value={f.price} onChange={set('price')} numeric placeholder="e.g. 5" err={errors.price} />
        <TextField label="Warn when stock is at" value={f.lowAt} onChange={set('lowAt')} numeric hint="Shows as running low" />
        {!item && <TextField label="Units in stock now" value={f.stock} onChange={set('stock')} numeric placeholder="e.g. 24" />}
      </FieldGrid>
    </ModalFrame>
  );
}

function StockModal({ item, mode }: { item: ExtraRow; mode: 'restock' | 'count' }) {
  const { run, busy, errors, setErrors } = useAction();
  const [f, setF] = useState({ qty: '', note: '' });
  const set = (k: keyof typeof f) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors({ ...errors, [k]: '' });
  };
  const restock = mode === 'restock';
  return (
    <ModalFrame
      title={restock ? `Delivery of ${item.name}` : `Correct the ${item.name} count`}
      sub={`${item.stock} in stock now.`}
      confirm={restock ? 'Add to stock' : 'Save count'}
      busy={busy}
      onConfirm={() => run(() => changeStockAction({ id: item.id, mode, qty: f.qty, note: f.note }))}
    >
      <FieldGrid>
        <TextField
          label={restock ? 'Units received' : 'Units on the shelf'}
          value={f.qty}
          onChange={set('qty')}
          numeric
          placeholder={restock ? 'e.g. 24' : String(item.stock)}
          err={errors.qty}
        />
        <TextField
          label={restock ? 'Note (optional)' : 'Why it changed'}
          value={f.note}
          onChange={set('note')}
          placeholder={restock ? 'e.g. from the supplier, invoice 118' : 'e.g. 2 bottles broken'}
          err={errors.note}
        />
      </FieldGrid>
      <Note>{restock ? 'Logged under your name.' : 'Logged under your name with the reason, and shows in the audit log.'}</Note>
    </ModalFrame>
  );
}
