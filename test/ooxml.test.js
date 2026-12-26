// The Word documents and decks Helium writes itself, and turning one into the other (3.7.3).
const test = require('node:test');
const assert = require('node:assert');
const zlib = require('node:zlib');
const O = require('../web/ooxml.js');

/** Reads a zip the way another program would: from its list at the end, every checksum compared. */
function unzip(bytes) {
  const b = Buffer.from(bytes), end = b.length - 22, out = {}; assert.equal(b.readUInt32LE(end), 0x06054b50);
  let at = b.readUInt32LE(end + 16); const n = b.readUInt16LE(end + 10);
  for (let i = 0; i < n; i++) {
    assert.equal(b.readUInt32LE(at), 0x02014b50); const how = b.readUInt16LE(at + 10), crc = b.readUInt32LE(at + 16), size = b.readUInt32LE(at + 20), full = b.readUInt32LE(at + 24), nl = b.readUInt16LE(at + 28), local = b.readUInt32LE(at + 42), name = b.toString('utf8', at + 46, at + 46 + nl);
    const from = local + 30 + b.readUInt16LE(local + 26), raw = b.subarray(from, from + size), data = how ? zlib.inflateRawSync(raw) : raw; assert.equal(data.length, full, name);
    if (zlib.crc32) assert.equal(zlib.crc32(data), crc, name); out[name] = data; at += 46 + nl;
  }
  return out;
}
const R = (text, x) => [{ text, ...x }];
const words = (xml) => [...String(xml).matchAll(/<[wa]:t(?: [^>]*)?>([^<]*)</g)].map((m) => m[1]).join('|');
/** Every tag is closed in order: enough to notice a broken part, without a parser of our own to trust. */
function sound(name, xml) {
  const open = []; for (const m of String(xml).matchAll(/<(\/?)([A-Za-z][\w:.-]*)((?:"[^"]*"|[^">])*?)(\/?)>/g)) { if (m[1]) assert.equal(open.pop(), m[2], name); else if (!m[4]) open.push(m[2]); }
  assert.deepEqual(open, [], name);
}
function whole(parts) { // every part is listed, every relationship leads to a part, every part is sound
  for (const [n, d] of Object.entries(parts)) {
    if (/\.(xml|rels)$/.test(n)) sound(n, d); if (!n.endsWith('.rels')) continue;
    const dir = n.replace(/_rels\/[^/]+$/, '');
    for (const m of String(d).matchAll(/<Relationship ([^>]*)\/>/g)) { if (/TargetMode="External"/.test(m[1])) continue; const t = /Target="([^"]*)"/.exec(m[1])[1], p = new URL(t, `http://x/${dir}`).pathname.slice(1); assert.ok(parts[p], `${n} → ${p}`); }
  }
  for (const m of String(parts['[Content_Types].xml']).matchAll(/PartName="\/([^"]*)"/g)) assert.ok(parts[m[1]], m[1]);
  for (const m of String(parts['[Content_Types].xml']).matchAll(/ContentType="([^"]*)"/g)) assert.match(m[1], /^(application\/(xml|vnd\.openxml[\w.-]+\+xml)|image\/\w+)$/); // doubled once, and no program opened the file
}
const PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
const REPORT = [
  { t: 'h', l: 0, runs: R('Salt & "stress" <in> E. coli') }, { t: 'p', style: 'subtitle', runs: R('A report') }, { t: 'h', l: 1, runs: R('Introduction') },
  { t: 'p', runs: [{ text: 'Bacteria meet salt often. ' }, { text: 'They answer', b: true }, { text: ' in minutes, e.g. with potassium.' }] }, { t: 'h', l: 1, runs: R('Methods') }, { t: 'h', l: 2, runs: R('Culture') },
  { t: 'li', l: 0, o: true, runs: R('Grow') }, { t: 'li', l: 1, o: false, runs: R('shake') }, { t: 'li', l: 0, o: true, runs: R('Dilute') }, { t: 'p', runs: R('Then:') }, { t: 'li', l: 0, o: true, runs: R('Read') },
  { t: 'h', l: 1, runs: R('Results') }, { t: 'table', rows: [[R('NaCl'), R('Rate')], ...Array.from({ length: 12 }, (_, i) => [R(String(i)), R('0.5')])] }, { t: 'p', style: 'caption', runs: R('Table 1. Rates.') },
  { t: 'img', data: PNG, type: 'image/png', w: 400, h: 200, alt: 'A curve', mark: 'helium-graph:sheet:a:b' }, { t: 'p', style: 'caption', runs: R('Figure 1. The curve.') },
  { t: 'h', l: 1, runs: R('References') }, ...Array.from({ length: 9 }, (_, i) => ({ t: 'p', style: 'reference', runs: R(`Author ${i}`) })),
];

test('a document: whole, escaped, and nothing in it runs or leads out unasked', async () => {
  const p = unzip(await O.docx([...REPORT, { t: 'p', runs: [{ text: 'good', link: 'https://example.org/?a=1&b=2' }, { text: 'bad', link: 'javascript:alert(1)' }, { text: 'ctrl\u0001\u0000end' }] }], { look: 'science', title: 'T <1>', author: 'A & B', header: 'Head', when: '2026-12-26T10:00:00Z' })); whole(p);
  const x = String(p['word/document.xml']); assert.ok(x.includes('Salt &amp; &quot;stress&quot; &lt;in&gt; E. coli')); assert.ok(words(x).includes('ctrlend')); assert.ok(!Object.values(p).some((d) => String(d).includes('javascript:')));
  assert.equal((String(p['word/_rels/document.xml.rels']).match(/TargetMode="External"/g) || []).length, 1); assert.ok(x.includes('title="helium-graph:sheet:a:b"') && x.includes('descr="A curve"'));
  assert.ok(String(p['word/footer1.xml']).includes(' PAGE ')); assert.ok(String(p['docProps/core.xml']).includes('A &amp; B'));
});

test('each new numbered list begins at one; a list inside a list does not begin the outer one again', async () => {
  const x = String(unzip(await O.docx(REPORT, {}))['word/document.xml']), nums = [...x.matchAll(/<w:ilvl w:val="(\d)"\/><w:numId w:val="(\d+)"\/>/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(nums, ['0:3', '1:1', '0:3', '0:4']);
});

test('a deck in every look: whole, with the notes and the pictures', async () => {
  for (const theme of Object.keys(O.THEMES)) {
    const p = unzip(await O.pptx(O.toSlides(REPORT, { author: 'A' }), { theme, title: 'T' })); whole(p);
    assert.ok(p['ppt/media/image1.png'] && Object.keys(p).some((n) => n.startsWith('ppt/notesSlides/notesSlide'))); assert.ok(String(p['ppt/theme/theme1.xml']).includes(O.THEMES[theme].accents[0]));
  }
  whole(unzip(await O.pptx([{ layout: 'title', title: [], body: [] }], { theme: 'nonsense' })));
});

test('a document as slides: one for each heading, the whole text in the notes, long tables and lists go on', () => {
  const s = O.toSlides(REPORT), t = s.map((x) => O.textOf(x.title));
  assert.deepEqual(t, ['Salt & "stress" <in> E. coli', 'Introduction', 'Methods', 'Culture', 'Results', 'Results (continued)', 'Figure 1. The curve.', 'References', 'References (continued)']);
  assert.equal(O.textOf(s[0].body[0].runs), 'A report'); assert.equal(O.textOf(s[1].body[0].runs), 'Bacteria meet salt often'); assert.equal(s[1].notes, 'Bacteria meet salt often. They answer in minutes, e.g. with potassium.');
  assert.equal(s[2].layout, 'section'); assert.equal(s[4].table.rows.length, 10); assert.equal(s[5].table.rows.length, 4); assert.equal(O.textOf(s[5].table.rows[0][0]), 'NaCl', 'the head is there again'); assert.ok(s[7].small && s[7].body.length === 7);
  assert.deepEqual(O.toSlides([], { title: 'Empty' }).map((x) => x.layout), ['title']);
});

test('the point of a paragraph is its first sentence, and an abbreviation does not end it', () => {
  assert.equal(O.point('Cells, e.g. E. coli, grow. Then they stop.'), 'Cells, e.g. E. coli, grow');
  assert.equal(O.point('See Fig. 2 for the curve. It falls.'), 'See Fig. 2 for the curve');
  const long = O.point('word '.repeat(80)); assert.ok(long.length <= 131 && long.endsWith('…'));
});

test('slides as a handout: titles as headings, the notes in full, a point that the notes say is not said twice', () => {
  const b = O.toHandout([{ title: 'Talk', blocks: [{ t: 'p', runs: R('By A') }], notes: '' }, { title: 'One', blocks: [{ t: 'li', l: 0, runs: R('Bacteria meet salt often') }, { t: 'li', l: 0, runs: R('Only here') }], notes: 'Bacteria meet salt often. They answer.\nMore.' }]);
  assert.deepEqual(b.map((x) => `${x.t}${x.l ?? ''}:${O.textOf(x.runs)}`), ['h0:Talk', 'p:By A', 'h1:One', 'li0:Only here', 'p:Bacteria meet salt often. They answer.', 'p:More.']);
});

test('a workbook: numbers, formulas and texts each as what they are, names Excel takes, a heading that stays', async () => {
  const b = await O.xlsx([{ name: 'A/B: [1]?', widths: [20], foot: true, rows: [['What', 'n'], ['x <&> "y"', '12.5'], ['=A2', '=SUM(B2:B2)'], ['Total', '-3e2']] }, { name: 'a b   1', rows: [['007x', '']], plain: true }, { name: '', rows: [] }, { name: 'a'.repeat(50), rows: [] }, { name: 'a'.repeat(50), rows: [] }], { title: 'T & t' });
  const f = unzip(b); whole(f); const s1 = String(f['xl/worksheets/sheet1.xml']), wb = String(f['xl/workbook.xml']);
  assert.match(s1, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">x &lt;&amp;&gt; &quot;y&quot;<\/t>/); assert.match(s1, /<c r="B2"><v>12\.5<\/v>/); assert.match(s1, /<c r="B3"><f>SUM\(B2:B2\)<\/f>/); assert.match(s1, /<c r="B4" s="2"><v>-300<\/v>/); assert.match(s1, /<pane ySplit="1"/);
  const s2 = String(f['xl/worksheets/sheet2.xml']); assert.match(s2, /007x/); assert.doesNotMatch(s2, /<pane/);
  const names = [...wb.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]); assert.equal(names.length, 5); assert.equal(new Set(names.map((n) => n.toLowerCase())).size, 5); assert.ok(names.every((n) => n.length <= 31 && !/[[\]:*?/\\]/.test(n)));
});
test('a workbook of 2,000 rows and 60 columns has the right addresses', async () => {
  const rows = Array.from({ length: 2000 }, (_, r) => Array.from({ length: 60 }, (_, c) => String(r * 60 + c))), s = String(unzip(await O.xlsx([{ name: 'big', rows, plain: true }]))['xl/worksheets/sheet1.xml']);
  assert.match(s, /<c r="Z1"><v>25<\/v><\/c><c r="AA1"><v>26<\/v>/); assert.match(s, /<c r="BH2000"><v>119999<\/v>/);
});
