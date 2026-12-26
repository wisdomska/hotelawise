import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { categoryOf, mapExtrasRows, TEMPLATE_CSV } from '@/lib/extras-import';
import { parseCsv, readXlsx } from '@/lib/sheet';

/** A minimal zip (deflated entries) holding the given files. */
function zip(files: Record<string, string>): ArrayBuffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text);
    const data = deflateRawSync(raw);
    const n = Buffer.from(name);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(8, 8);
    h.writeUInt32LE(data.length, 18);
    h.writeUInt32LE(raw.length, 22);
    h.writeUInt16LE(n.length, 26);
    local.push(h, n, data);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(data.length, 20);
    c.writeUInt32LE(raw.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...local, cd, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}

describe('parseCsv', () => {
  it('reads quotes, doubled quotes, CRLF and semicolons', () => {
    expect(parseCsv('a,b\r\n"x, y","he said ""hi"""\n\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'he said "hi"'],
    ]);
    expect(parseCsv('Item;Price\nFanta;8')).toEqual([
      ['Item', 'Price'],
      ['Fanta', '8'],
    ]);
  });
});

describe('readXlsx', () => {
  it('reads shared strings, numbers, inline strings and gaps', async () => {
    const buf = zip({
      'xl/sharedStrings.xml': '<sst><si><t>Item</t></si><si><t>Price</t></si><si><r><t>Club </t></r><r><t>beer &amp; co</t></r></si></sst>',
      'xl/worksheets/sheet1.xml':
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
        '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>12.5</v></c></row>' +
        '<row r="3"><c r="A3" t="inlineStr"><is><t>Malt</t></is></c><c r="C3"><v>9</v></c></row></sheetData></worksheet>',
    });
    expect(await readXlsx(buf)).toEqual([
      ['Item', '', 'Price'],
      ['Club beer & co', '', '12.5'],
      ['Malt', '', '9'],
    ]);
  });
});

describe('mapExtrasRows', () => {
  it('maps the template', () => {
    const m = mapExtrasRows(parseCsv(TEMPLATE_CSV));
    expect(m.problems).toEqual([]);
    expect(m.items[0]).toEqual({ line: 2, name: 'Voltic water 500ml', category: 'Drinks', price: 500, stock: 48, lowAt: 12 });
  });
  it('finds a header below a title, keeps blanks as null, and reports bad rows', () => {
    const m = mapExtrasRows([
      ['Bar stock December'],
      ['Name', 'Qty', 'GHS'],
      ['Fanta', '24', 'GHS 8.50'],
      ['Sprite', '', ''],
      ['fanta', '3', '8'],
      ['Malta', 'ten', '9'],
    ]);
    expect(m.items).toEqual([
      { line: 3, name: 'Fanta', category: null, price: 850, stock: 24, lowAt: null },
      { line: 4, name: 'Sprite', category: null, price: null, stock: null, lowAt: null },
    ]);
    expect(m.problems.map((p) => p.line)).toEqual([5, 6]);
  });
  it('needs a name column', () => {
    expect(mapExtrasRows([['Price', 'Stock']]).error).toMatch(/Item/);
    expect(categoryOf('toiletries')).toBe('Toiletries');
    expect(categoryOf('snacks')).toBe('Other');
  });
});
