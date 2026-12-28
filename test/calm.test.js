// What makes Office quick (3.7.4): the comparing, the waiting, and the packing of workbooks. That a page brought up
// to date in place equals one drawn in full is checked in a browser by test/office-pages/run.py.
const test = require('node:test');
const assert = require('node:assert');
const zlib = require('node:zlib');
const load = (n) => import(`../office/src/${n}.mjs`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('same: equal data is equal, anything else is not', async () => {
  const { same } = await load('calm');
  const line = () => ({ kind: 'paragraph', lines: [{ yPx: 1.5, fragments: [{ text: 'a', style: { b: true } }] }], none: undefined, nan: NaN });
  assert.ok(same(line(), line())); assert.ok(same(null, null)); assert.ok(same([], []));
  for (const change of [(x) => { x.lines[0].fragments[0].style.b = false; }, (x) => { x.lines.push({}); }, (x) => { x.extra = undefined; }, (x) => { delete x.none; }, (x) => { x.lines = { 0: x.lines[0] }; }, (x) => { x.lines[0].yPx = '1.5'; }, (x) => { x.lines = null; }]) {
    const other = line(); change(other); assert.equal(same(line(), other), false, String(change));
  }
  assert.equal(same(new Map(), new Map()), false, 'what cannot be compared counts as changed'); assert.equal(same(new Uint8Array(1), new Uint8Array(1)), false);
});

test('calm: many calls become one shortly after the last, but the wait has an end', async () => {
  const { calm } = await load('calm'); let n = 0; const f = calm(() => { n++; }, undefined, 40);
  for (let i = 0; i < 10; i++) { f(); await wait(5); }
  assert.equal(n, 0); await wait(80); assert.equal(n, 1); await wait(80); assert.equal(n, 1, 'nothing goes on by itself');
  let m = 0; const g = calm(() => { m++; }, undefined, 60); const end = Date.now() + 1500; while (Date.now() < end) { g(); await wait(20); }
  assert.equal(m, 1, 'once after 1.2 seconds, while the calls go on');
});

test('calm: waits while something is held (a drag), then runs once', async () => {
  const { calm } = await load('calm'); let n = 0, held = true; const f = calm(() => { n++; }, () => held, 20);
  f(); await wait(120); assert.equal(n, 0); held = false; await wait(60); assert.equal(n, 1);
});

test('layoutWait: none after a quick layout, room for a key after a slow one, never long', async () => {
  const { layoutWait, lazy } = await load('calm');
  assert.equal(layoutWait(5), 0); assert.ok(layoutWait(40) > 15); assert.ok(layoutWait(4000) <= 48);
  let made = 0; const f = lazy(() => { made++; return (x) => x + 1; }); assert.equal(made, 0); assert.equal(f(1) + f(2), 5); assert.equal(made, 1);
});

test('crc32: the same as zlib, whole or in pieces', async () => {
  const { crc32 } = await load('pack'), data = Buffer.from('Größe,Wert\n'.repeat(5000)); let c = 0;
  for (let i = 0; i < data.length; i += 777) c = crc32(data.subarray(i, i + 777), c);
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926); assert.equal(crc32(Buffer.alloc(0)), 0); assert.equal(c, crc32(data)); if (zlib.crc32) assert.equal(c, zlib.crc32(data));
});

test('pack: every larger part comes back whole, pictures and small parts are left to the editor, what is kept is used again', async () => {
  const { pack, crc32 } = await load('pack'), big = '<c r="A1"><v>12.5</v></c>'.repeat(40000), raw = Buffer.from('é'.repeat(3000)), kept = new Map(); let asked = 0;
  const memo = { lookup: (n) => { asked++; return kept.get(n); }, remember: (n, r, c, l, d) => { assert.equal(l, 3); assert.equal(c, crc32(r)); kept.set(n, d); } };
  const parts = new Map([['xl/worksheets/sheet1.xml', big], ['xl/x.bin', raw], ['xl/media/image1.png', Buffer.alloc(9000)], ['small.xml', '<a/>']]);
  const o = await pack(parts, { level: 3, compressedParts: memo });
  assert.deepEqual([...o.ready.keys()], ['xl/worksheets/sheet1.xml', 'xl/x.bin']); assert.equal(o.level, 3);
  for (const [name, r] of o.ready) { const want = Buffer.from(parts.get(name)); assert.ok(zlib.inflateRawSync(r.data).equals(want)); assert.equal(r.crc, crc32(want)); assert.equal(r.raw.length, want.length); }
  assert.ok(o.ready.get('xl/worksheets/sheet1.xml').data.length < big.length / 20); assert.equal(kept.size, 1);
  const again = await pack(parts, { level: 3, compressedParts: memo }); assert.equal(again.ready.get('xl/worksheets/sheet1.xml').data, o.ready.get('xl/worksheets/sheet1.xml').data); assert.equal(asked, 2);
});

test('pack: a packer that is missing or fails leaves the work to the editor', async () => {
  const { pack } = await load('pack'), was = globalThis.CompressionStream, say = console.warn, parts = new Map([['a.xml', 'x'.repeat(5000)]]);
  try {
    globalThis.CompressionStream = undefined; assert.equal((await pack(parts, { level: 3 })).ready, undefined);
    console.warn = () => {}; globalThis.CompressionStream = class { constructor() { throw new Error('no'); } }; assert.equal((await pack(parts, { level: 3 })).ready.size, 0);
  } finally { globalThis.CompressionStream = was; console.warn = say; }
});

test('moot: a role written again as it was, or other words on a button, call for nothing', async () => {
  const { moot } = await load('calm'), at = (inside, value) => ({ closest: () => (inside ? {} : null), getAttribute: () => value }), text = { nodeType: 3 }, box = { nodeType: 1 };
  const words = (target, addedNodes, removedNodes = []) => moot({ type: 'childList', target, addedNodes, removedNodes }, 'x');
  assert.ok(moot({ type: 'attributes', attributeName: 'role', oldValue: 'group', target: at(false, 'group') }, 'x')); assert.ok(!moot({ type: 'attributes', attributeName: 'role', oldValue: null, target: at(false, 'group') }, 'x'));
  assert.ok(words(at(false), [text], [text])); assert.ok(!words(at(true), [text]), 'words in a panel of fields count'); assert.ok(!words(at(false), [box])); assert.ok(!words(at(false), [text], [box]));
});
test('dataBytes: the bytes in a data address', async () => {
  const { dataBytes } = await load('calm'), raw = Uint8Array.from({ length: 256 }, (_, i) => i); assert.deepEqual(dataBytes(`data:font/ttf;base64,${Buffer.from(raw).toString('base64')}`), raw);
});
