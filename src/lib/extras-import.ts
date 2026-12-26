// Turns rows from an uploaded sheet into Extras items (D-93). The same rules run in the browser for
// the preview and on the server before saving, so what the preview shows is what gets saved.

export const IMPORT_CATEGORIES = ['Drinks', 'Toiletries', 'Other'] as const;
export type ImportCategory = (typeof IMPORT_CATEGORIES)[number];

/** A field left blank is null: an existing item keeps its value, a new one gets the default. */
export type ImportItem = {
  line: number;
  name: string;
  category: ImportCategory | null;
  price: number | null;
  stock: number | null;
  lowAt: number | null;
};

export const IMPORT_MAX_ROWS = 500;

const HEADERS: Record<keyof Omit<ImportItem, 'line'>, RegExp> = {
  name: /^(item|items|name|item name|product|product name|description|drink)s?$/,
  category: /^(type|category|kind|group)$/,
  price: /^(price|selling price|unit price|cost|amount|price \(ghs\)|price ghs|ghs)$/,
  stock: /^(stock|qty|quantity|units|in stock|units in stock|count|on hand|stock on hand)$/,
  lowAt: /^(low|running low|running low at|low at|warn at|reorder|reorder level|reorder at|minimum|min|low stock)$/,
};

const norm = (s: string) => s.toLowerCase().replace(/[_*:]/g, ' ').replace(/\s+/g, ' ').trim();

export function categoryOf(v: string): ImportCategory | null {
  const t = norm(v);
  if (!t) return null;
  if (/^(drink|drinks|beverage|beverages|water|soft drinks?|minerals?)$/.test(t)) return 'Drinks';
  if (/^(toiletr(y|ies)|toiletries|bathroom|personal care)$/.test(t)) return 'Toiletries';
  return 'Other';
}

const money = (v: string): number | null | 'bad' => {
  const t = v.replace(/ghs|gh₵|₵|cedis?|,|\s/gi, '');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 'bad';
};
const whole = (v: string): number | null | 'bad' => {
  const t = v.replace(/[,\s]/g, '');
  if (!t) return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 0 && n <= 100_000 ? n : 'bad';
};

export type Mapped = { items: ImportItem[]; problems: { line: number; message: string }[]; error?: string };

/** Finds the header row (the first with an item-name column), then reads every row under it. */
export function mapExtrasRows(rows: string[][]): Mapped {
  const headerAt = rows.slice(0, 10).findIndex((r) => r.some((c) => HEADERS.name.test(norm(c))));
  if (headerAt < 0) return { items: [], problems: [], error: 'Add a header row with an “Item” or “Name” column.' };
  const head = rows[headerAt]!.map(norm);
  const col = (k: keyof typeof HEADERS) => head.findIndex((h) => HEADERS[k].test(h));
  const at = { name: col('name'), category: col('category'), price: col('price'), stock: col('stock'), lowAt: col('lowAt') };
  const items: ImportItem[] = [];
  const problems: Mapped['problems'] = [];
  const seen = new Map<string, number>();
  const body = rows.slice(headerAt + 1);
  if (body.length > IMPORT_MAX_ROWS) return { items: [], problems: [], error: `Up to ${IMPORT_MAX_ROWS} items per file.` };
  body.forEach((r, i) => {
    const line = headerAt + i + 2;
    const get = (k: keyof typeof at) => (at[k] >= 0 ? String(r[at[k]] ?? '').trim() : '');
    const name = get('name').replace(/\s+/g, ' ');
    if (!name) return;
    if (name.length < 2 || name.length > 60) return problems.push({ line, message: `“${name}”: names are 2 to 60 characters.` });
    const key = name.toLowerCase();
    if (seen.has(key)) return problems.push({ line, message: `“${name}” is already on line ${seen.get(key)}.` });
    const price = money(get('price'));
    const stock = whole(get('stock'));
    const lowAt = whole(get('lowAt'));
    if (price === 'bad') return problems.push({ line, message: `“${name}”: the price “${get('price')}” isn’t a number.` });
    if (stock === 'bad') return problems.push({ line, message: `“${name}”: the stock “${get('stock')}” isn’t a whole number.` });
    if (lowAt === 'bad')
      return problems.push({ line, message: `“${name}”: the running-low level “${get('lowAt')}” isn’t a whole number.` });
    seen.set(key, line);
    items.push({ line, name, category: categoryOf(get('category')), price, stock, lowAt });
  });
  if (!items.length && !problems.length) return { items, problems, error: 'No items found under the header row.' };
  return { items, problems };
}

export const TEMPLATE_CSV =
  'Item,Type,Price (GHS),Stock,Running low at\nVoltic water 500ml,Drinks,5,48,12\nCoca-Cola 330ml,Drinks,10,24,6\nToothpaste,Toiletries,8,10,3\n';
