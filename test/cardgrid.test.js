const test = require('node:test');
const assert = require('node:assert');
const G = require('../web/cardgrid.js');

const none = (map) => { const all = Object.values(map); for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!G.hit(all[i], all[j]), JSON.stringify(map)); };

test('a place from a file is made safe', () => {
  assert.deepStrictEqual(G.place({ x: -3, y: -1, w: 99, h: 99 }), { x: 0, y: 0, w: 12, h: 16 });
  assert.deepStrictEqual(G.place({ x: 11, y: 2.4, w: 4, h: 1 }), { x: 8, y: 2, w: 4, h: 2 });
  assert.deepStrictEqual(G.place(null), { x: 0, y: 0, w: 4, h: 4 });
  assert.deepStrictEqual(G.place({ x: NaN, y: Infinity, w: '4', h: {} }), { x: 0, y: 0, w: 4, h: 4 });
});
test('unknown cards are dropped and overlaps are pulled apart', () => {
  const m = G.clean({ today: { x: 0, y: 0, w: 6, h: 4 }, tasks: { x: 3, y: 1, w: 6, h: 4 }, evil: { x: 0, y: 0, w: 1, h: 1 }, __proto__: { a: 1 } }, ['today', 'tasks']);
  assert.deepStrictEqual(Object.keys(m).sort(), ['tasks', 'today']);
  none(m);
  assert.deepStrictEqual(G.clean('nonsense', ['today']), {});
});
test('a dragged card stays where it is put; the ones under it go down, and gaps are kept', () => {
  const m = { a: { x: 0, y: 0, w: 6, h: 4 }, b: { x: 6, y: 0, w: 6, h: 4 }, c: { x: 0, y: 4, w: 6, h: 3 } };
  const n = G.move(m, 'b', 0, 0);
  assert.deepStrictEqual(n.b, { x: 0, y: 0, w: 6, h: 4 });
  assert.deepStrictEqual([n.a.y, n.c.y], [4, 8]);
  none(n);
  assert.strictEqual(G.move(m, 'c', 6, 10).c.y, 10, 'a hole above it is fine');
  assert.strictEqual(G.move(m, 'nope', 0, 0), m);
  assert.strictEqual(m.b.x, 6, 'the old places are not touched');
});
test('resizing keeps the corner, stays inside the columns and pushes others down', () => {
  const m = { a: { x: 6, y: 0, w: 3, h: 3 }, b: { x: 6, y: 3, w: 6, h: 3 } };
  const n = G.resize(m, 'a', 40, 5);
  assert.deepStrictEqual(n.a, { x: 6, y: 0, w: 6, h: 5 });
  assert.strictEqual(n.b.y, 5);
  assert.deepStrictEqual(G.resize(m, 'a', 0, 0).a, { x: 6, y: 0, w: 2, h: 2 });
});
test('a card with no place yet goes in the first gap it fits', () => {
  const m = G.fill({ a: { x: 0, y: 0, w: 5, h: 4 }, b: { x: 9, y: 0, w: 3, h: 4 } }, ['a', 'b', 'c', 'd'], () => ({ w: 4, h: 4 }));
  assert.deepStrictEqual(m.c, { x: 5, y: 0, w: 4, h: 4 });
  assert.deepStrictEqual(m.d, { x: 0, y: 4, w: 4, h: 4 });
  none(m);
});
test('tidy closes the gaps and keeps the order', () => {
  const m = { a: { x: 0, y: 5, w: 6, h: 2 }, b: { x: 6, y: 9, w: 6, h: 2 }, c: { x: 0, y: 20, w: 12, h: 3 } };
  const n = G.tidy(m);
  assert.deepStrictEqual([n.a.y, n.b.y, n.c.y], [0, 0, 2]);
  assert.deepStrictEqual(G.order(n), ['a', 'b', 'c']);
});
test('places read from the screen match what was there', () => {
  const m = G.fromBoxes({ a: { x: 0, y: 0, w: 482, h: 200 }, b: { x: 500, y: 0, w: 380, h: 200 }, c: { x: 0, y: 218, w: 1182, h: 118 } }, 100, 60);
  assert.deepStrictEqual(m.a, { x: 0, y: 0, w: 5, h: 4 });
  assert.deepStrictEqual(m.b, { x: 5, y: 0, w: 4, h: 4 });
  assert.strictEqual(m.c.w, 12);
  none(m);
});
test('any mix of moves and sizes leaves nothing overlapping', () => {
  let s = 7;
  const rnd = (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s % n; };
  let m = G.fill({}, 'abcdefghijk'.split(''), () => ({ w: 2 + rnd(5), h: 2 + rnd(5) }));
  for (let i = 0; i < 400; i++) {
    const id = 'abcdefghijk'[rnd(11)];
    m = rnd(2) ? G.move(m, id, rnd(14) - 1, rnd(20) - 1) : G.resize(m, id, rnd(14), rnd(9));
    none(m);
    assert.strictEqual(Object.keys(m).length, 11);
    for (const p of Object.values(m)) assert.ok(p.x >= 0 && p.x + p.w <= 12 && p.y >= 0 && Number.isInteger(p.y));
  }
});
