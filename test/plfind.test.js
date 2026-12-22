const assert = require('assert');
const F = require('../web/plfind.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const rows = (titles) => titles.map((title, i) => ({ pos: i + 1, title, ref: i }));

t('fold: case, accents, ß and spaces', () => {
  assert.strictEqual(F.fold('  Café   DEL  Mar '), 'cafe del mar');
  assert.strictEqual(F.fold('Straße'), 'strasse');
  assert.strictEqual(F.fold('Beyoncé – Halo'), 'beyonce – halo');
  assert.strictEqual(F.fold('Ｆｕｌｌ ｗｉｄｔｈ'), 'full width');
  assert.strictEqual(F.fold(null), '');
  assert.strictEqual(F.fold(undefined), '');
  assert.strictEqual(F.fold(42), '42');
});

t('a search keeps real positions and list order', () => {
  const list = rows(Array.from({ length: 400 }, (_, i) => (i === 249 ? 'Song Two Fifty' : i === 9 ? 'Ten Feet Tall' : `Track ${i + 1}`)));
  const r = F.search(list, 'fifty');
  assert.strictEqual(r.total, 1);
  assert.strictEqual(r.hits[0].pos, 250);
  const tens = F.search(list, 'te');
  assert.deepStrictEqual(tens.hits.map((h) => h.pos), [10]);
  const many = F.search(list, 'track 1');
  assert.ok(many.hits.every((h, i, a) => i === 0 || a[i - 1].pos < h.pos), 'hits stay in list order');
});

t('case- and accent-insensitive both ways', () => {
  const list = rows(['Café Society', 'CAFE RACER', 'cafés of Paris', 'Coffee']);
  assert.deepStrictEqual(F.search(list, 'cafe').hits.map((h) => h.pos), [1, 2, 3]);
  assert.deepStrictEqual(F.search(list, 'CAFÉ').hits.map((h) => h.pos), [1, 2, 3]);
});

t('no match gives an empty list and keeps the query', () => {
  const r = F.search(rows(['One', 'Two']), '  Zzz ');
  assert.strictEqual(r.total, 0);
  assert.deepStrictEqual(r.hits, []);
  assert.strictEqual(r.query, 'zzz');
});

t('untitled rows are counted, not matched', () => {
  const r = F.search(rows(['Alpha', '', null, 'Alphabet']), 'alpha');
  assert.strictEqual(r.total, 2);
  assert.strictEqual(r.untitled, 2);
});

t('cap: total counts all, hits stop at the cap', () => {
  const list = rows(Array.from({ length: 1000 }, (_, i) => `Mix ${i}`));
  const r = F.search(list, 'mix');
  assert.strictEqual(r.total, 1000);
  assert.strictEqual(r.hits.length, F.DEFAULT_CAP);
  assert.strictEqual(r.capped, true);
  assert.strictEqual(F.search(list, 'mix', 5).hits.length, 5);
  assert.strictEqual(F.search(list, 'mix', 0).hits.length, F.DEFAULT_CAP, 'a bad cap falls back to the default');
  assert.strictEqual(F.search(list, 'mix 999').capped, false);
});

t('bad input does not throw', () => {
  assert.strictEqual(F.search(null, 'x').total, 0);
  assert.strictEqual(F.search([null, 3, 'a', { pos: 1, title: 'x' }], 'x').total, 1);
  assert.strictEqual(F.search(rows(['a']), null).query, '');
});

t('the query is limited in length', () => {
  const long = 'a'.repeat(F.MAX_QUERY + 50);
  assert.strictEqual(F.clean(long).length, F.MAX_QUERY);
});

t('regex characters are plain text', () => {
  const list = rows(['What (Live)', 'What Live', 'A.B', 'AxB', 'C++ song']);
  assert.deepStrictEqual(F.search(list, '(live)').hits.map((h) => h.pos), [1]);
  assert.deepStrictEqual(F.search(list, 'a.b').hits.map((h) => h.pos), [3]);
  assert.deepStrictEqual(F.search(list, 'c++').hits.map((h) => h.pos), [5]);
});

console.log(`${n} passed`);
