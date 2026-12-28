// A letter that leaves its paragraph in shape does not lay the document out again (3.8.1, office/src/shape.mjs).
// That the shortcut always equals the full layout is checked with real documents by test/office-pages/run.py.
const test = require('node:test');
const assert = require('node:assert');
const load = () => import('../office/src/shape.mjs');
const PER_LINE = 10, HIGH = 20;
const para = (id, text, more = {}) => ({ kind: 'paragraph', id, runs: [{ text }], ...more });
/** A plain layout: ten letters to a line, lines of 20 px. */
const lines = (p) => { const text = p.runs.map((r) => r.text).join(''), out = []; for (let i = 0; i === 0 || i < text.length; i += PER_LINE) out.push({ yPx: out.length * HIGH, heightPx: HIGH, fragments: [{ text: text.slice(i, i + PER_LINE) }], sourceStart: i }); return out; };
const laid = (p) => ({ lines: lines(p), contentHeightPx: lines(p).length * HIGH, pageBreakAfterLine: new Set(), columnBreakAfterLine: new Set() });
const box = (p, yPx = 0) => ({ kind: 'paragraph', blockId: p.id, yPx, lines: lines(p) });
const table = (id, text, more = {}) => ({ kind: 'table', id, rows: [{ cells: [{ paragraphs: [para(`${id}a`, text)] }, { paragraphs: [para(`${id}b`, 'fixed')] }] }], ...more });
const place = (b) => (b.kind === 'paragraph' ? box(b) : { kind: 'table', blockId: b.id, rows: b.rows.map((r) => ({ yPx: 0, cells: r.cells.map((c) => c.paragraphs.map((p) => box(p))), geometry: r.cells.map(() => ({ widthPx: 110, paddingLeftPx: 5, paddingRightPx: 5 })) })) });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** One document through `shaped`, version after version. How often it was laid out in full is counted. */
async function run(versions, tools = {}, memory = {}) {
  const { shaped } = await load(); let full = 0, last;
  for (const blocks of versions) {
    const input = { sections: [{ blocks }] }, make = () => ({ pages: [{ columns: [{ widthPx: 100, blocks: blocks.map(place) }] }] });
    last = shaped(input, memory, { full: () => { full++; return make(); }, keys: () => ['k'], same, paragraph: laid, table: (t) => ({ widthPx: 220, rows: t.rows.map((r) => ({ cells: r.cells.map(() => ({ widthPx: 110, xPx: 0 })) })) }), ...tools });
    if (!tools.keys) assert.deepEqual(last, make(), 'the shortcut gives what the full layout gives');
  }
  return { full, last, memory };
}

test('shape: a letter within the same lines is not a new layout; a new line is', async () => {
  assert.equal((await run([[para('a', 'one'), para('b', 'two')], [para('a', 'onex'), para('b', 'two')], [para('a', 'onexy'), para('b', 'two')]])).full, 1);
  assert.equal((await run([[para('a', 'ten letter')], [para('a', 'ten letters')]])).full, 2, 'one more line');
  assert.equal((await run([[para('a', 'one'), para('b', 'two')], [para('a', 'one'), para('b', 'two'), para('c', '')]])).full, 2, 'one more paragraph');
  assert.equal((await run([[para('a', 'one'), para('b', 'two')], [para('a', 'onex'), para('b', 'twox')]])).full, 2, 'two at once');
});
test('shape: nothing changed is no layout, and what is not known goes the full way', async () => {
  assert.equal((await run([[para('a', 'one')], [para('a', 'one')]])).full, 1);
  for (const more of [{ floats: [{}] }, { footnotes: [{}] }, { textFrame: {} }]) assert.equal((await run([[para('a', 'one', more)], [para('a', 'onex', more)]])).full, 2, JSON.stringify(more));
  assert.equal((await run([[para('a', 'one', { align: 'left' })], [para('a', 'onex', { align: 'right' })]])).full, 2, 'another look');
  assert.equal((await run([[para('a', 'x')], [para('a', '')]])).full, 2, 'a line that became empty');
  assert.equal((await run([[para('a', 'one')], [para('a', 'onex')]], { paragraph: (p, w, note) => { note('approximate'); return laid(p); } })).full, 2, 'a layout with a note about it');
});
test('shape: other page settings, or none that can be named, mean a full layout', async () => {
  const { shaped } = await load(), memory = {}; let full = 0, key = 'a4'; const go = (text, keys = () => [key]) => shaped({ sections: [{ blocks: [para('a', text)] }] }, memory, { full: () => { full++; return { pages: [{ columns: [{ widthPx: 100, blocks: [box(para('a', text))] }] }] }; }, keys, same, paragraph: laid });
  go('a'); go('ab'); assert.equal(full, 1); key = 'a5'; go('abc'); assert.equal(full, 2); go('abcd', () => null); assert.equal(full, 3); go('abcde'); assert.equal(full, 4, 'nothing is remembered of it');
});
test('shape: a letter in a cell of a table; not when its columns get other widths', async () => {
  assert.equal((await run([[table('t', 'one')], [table('t', 'onex')]])).full, 1);
  assert.equal((await run([[table('t', 'one')], [table('t', 'one is now two lines')]])).full, 2);
  assert.equal((await run([[table('t', 'one', { autofit: {} })], [table('t', 'onex', { autofit: {} })]])).full, 1, 'same widths');
  const wider = (t) => ({ widthPx: 220, rows: t.rows.map((r) => ({ cells: r.cells.map((c) => ({ widthPx: 100 + c.paragraphs[0].runs[0].text.length, xPx: 0 })) })) });
  assert.equal((await run([[table('t', 'one', { autofit: {} })], [table('t', 'onex', { autofit: {} })]], { table: wider })).full, 2, 'wider columns');
  assert.equal((await run([[table('t', 'one', { floating: {} })], [table('t', 'onex', { floating: {} })]])).full, 2);
});
test('shape: the pages before are not changed by the pages after', async () => {
  const memory = {}, one = (await run([[para('a', 'one'), table('t', 'x')]], {}, memory)).last, before = JSON.stringify(one);
  await run([[para('a', 'onex'), table('t', 'x')], [para('a', 'onex'), table('t', 'xy')]], {}, memory); assert.equal(JSON.stringify(one), before);
});
test('shape: when the footer took more room, the pages the editor kept are made anew', async () => {
  const { shaped } = await load(), memory = {}; let inset = 10, full = 0; const page = (n) => ({ footerInsetPx: n, columns: [{ widthPx: 100, blocks: [box(para('a', 'one'))] }] });
  const go = () => shaped({ sections: [{ blocks: [para('a', 'one')] }], storyMargins: () => ({ footerInsetPx: inset }) }, memory, { full: () => { full++; const kept = memory.last; memory.last = kept || { pages: [page(inset)] }; return { pages: memory.last.pages }; }, keys: () => ['k'], same, paragraph: laid });
  go(); assert.equal(full, 1); inset = 30; assert.equal(go().pages[0].footerInsetPx, 30); assert.equal(full, 3); go(); assert.equal(full, 3);
});
