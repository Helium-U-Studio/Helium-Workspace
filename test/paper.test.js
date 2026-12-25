// Covers, icons and reading settings of documents (web/paper.js).
const test = require('node:test');
const assert = require('node:assert');
const P = require('../web/paper.js');

test('every cover is a whole picture, always the same for one document, small, and with nothing from outside', () => {
  for (const [id, , motif] of P.COVERS) {
    const a = P.coverSvg(id, 'doc-1'), b = P.coverSvg(id, 'doc-2');
    assert.equal(a, P.coverSvg(id, 'doc-1'));
    assert.notEqual(a, b, id);
    assert.ok(/^<svg [^>]+>.*<\/svg>$/.test(a) && !/NaN|undefined|Infinity/.test(a), id);
    assert.ok(a.length < (motif === 'tiles' ? 40000 : 9000), `${id}: ${a.length}`);
    for (const m of a.matchAll(/url\(#([^)]+)\)/g)) assert.ok(a.includes(`id="${m[1]}"`), `${id}: ${m[1]}`);
  }
  assert.ok(!/<script|onload/i.test(P.coverSvg('dawn', '"><script>')));
  assert.ok(!/["'()]/.test(P.coverUrl('dusk', 'x').slice(5, -2)));
});
test('the cover: chosen, none, or one that follows from the id; all are used', () => {
  assert.equal(P.coverOf({ id: 'a', cover: 'mint' }), 'mint');
  assert.equal(P.coverOf({ id: 'a', cover: 'none' }), '');
  assert.equal(P.coverOf({ id: 'a', cover: 'evil' }), P.coverOf({ id: 'a' }));
  assert.ok(P.COVER_IDS.has(P.coverOf(null)));
  assert.equal(P.coverOf({ id: 'a', cover: 'cat' }), 'cat');
  assert.deepEqual(P.PAINTED, require('../web/painted.js').SCENES.map((s) => s[0]));
  assert.equal(new Set(Array.from({ length: 400 }, (_, i) => P.coverOf({ id: `id-${i}` }))).size, P.COVERS.length);
});
test('an icon is one emoji, whole, or two letters', () => {
  for (const x of P.ICONS) assert.equal(P.cleanIcon(x), x);
  assert.equal(P.cleanIcon('👩‍🔬 and more'), '👩‍🔬');
  assert.equal(P.cleanIcon('ABC'), 'AB');
  assert.equal(P.cleanIcon('<b>'), 'b');
  assert.equal(P.cleanIcon(7), '');
  assert.equal(P.cleanIcon('  '), '');
});
test('reading settings: what is not one of them is the usual', () => {
  assert.deepEqual(P.cleanLook(null), { font: 'sans', width: 'normal', paper: 'auto', space: 'normal', size: 16, side: true });
  assert.deepEqual(P.cleanLook({ font: 'serif', width: 'wide', paper: 'cream', space: 'airy', size: 99, side: false }), { font: 'serif', width: 'wide', paper: 'cream', space: 'airy', size: 24, side: false });
  assert.equal(P.cleanLook({ size: NaN, font: 'x' }).size, 16);
});
test('minutes to read, and the heading you are under', () => {
  assert.deepEqual([0, 1, 220, 2200].map(P.minutes), [0, 1, 1, 10]);
  assert.deepEqual([[[], 5], [[10, 50, 90], 5], [[10, 50, 90], 50], [[10, 50, 90], 999]].map(([a, b]) => P.current(a, b)), [-1, -1, 1, 2]);
});
test('a bookmark finds its place again after the text was changed', () => {
  const T = ['One', 'The engine loads its data first', 'Two', 'The engine loads its data first', 'Three'];
  const at = (n, words, t = T) => P.findMark(t, { n, words });
  assert.equal(at(1, 'The engine loads its data first'), 1);
  assert.equal(at(4, 'The engine loads its data first'), 3);
  assert.equal(at(0, 'The engine loads its data first', ['New', 'x', ...T]), 3);
  assert.equal(at(1, 'The engine loads its data fast, and then'), 1);
  assert.equal(at(2, 'gone'), 2);
  assert.equal(at(99, ''), 4);
  assert.equal(P.findMark([], { n: 0, words: '' }), -1);
  const m = P.cleanMarks([{ id: 'a', n: 2, words: ' a  b ', cover: 'mint', at: 'x' }, { id: 'a' }, null, { id: 'b', n: -4, cover: 'evil', ch: 3 }]);
  assert.deepEqual(m, [{ id: 'a', n: 2, words: 'a b', cover: 'mint', at: 'x' }, { id: 'b', n: 0, words: '', cover: 'dawn', ch: 3, at: '' }]);
  assert.equal(P.cleanMarks(Array.from({ length: 99 }, (_, i) => ({ id: `i${i}` }))).length, P.MARKS_MAX);
  assert.notEqual(P.nextCover(m), 'mint');
});
