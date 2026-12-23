'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../web/splits.js');
const near = (a, b) => Math.abs(a - b) < 1e-9;
const MODES = ['desktop', 'calendar', 'boards', 'notes', 'library', 'lab', 'watch', 'settings'];

test('every layout fills the window once: no gap, no overlap, two to four parts', () => {
  for (const l of S.LAYOUTS) {
    const r = S.rects(l.id);
    assert.ok(r.length >= 2 && r.length <= S.MAX, l.id);
    assert.ok(near(r.reduce((n, c) => n + c.w * c.h, 0), 1), `${l.id} area`);
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      const w = Math.min(r[i].x + r[i].w, r[j].x + r[j].w) - Math.max(r[i].x, r[j].x);
      const h = Math.min(r[i].y + r[i].h, r[j].y + r[j].h) - Math.max(r[i].y, r[j].y);
      assert.ok(w < 1e-9 || h < 1e-9, `${l.id}: ${i} over ${j}`);
    }
  }
  assert.deepEqual(S.rects('nope'), []);
});

test('dividers: where they are, and only where no part lies across them', () => {
  assert.deepEqual(S.lines('halves').map((l) => [l.axis, l.at]), [['x', 0.5]]);
  assert.equal(S.lines('thirds').length, 2);
  const lt = S.lines('left-two');
  const row = lt.find((l) => l.axis === 'y');
  assert.deepEqual([row.from, row.to], [0.5, 1], 'the row line only crosses the right half');
  assert.equal(S.lines('quarters').length, 2);
});

test('a divider moves the two shares beside it and never makes a part too thin', () => {
  const half = S.moveLine([0.5, 0.5], 0, 0.3);
  assert.ok(near(half[0], 0.3) && near(half[1], 0.7));
  for (const at of [-5, 0, 0.01, 0.99, 7]) for (const v of S.moveLine([0.5, 0.5], 0, at)) assert.ok(v >= S.MIN_SHARE - 1e-9);
  const t = S.moveLine([1 / 3, 1 / 3, 1 / 3], 1, 0.6);
  assert.ok(near(t[0], 1 / 3) && near(t.reduce((a, b) => a + b, 0), 1));
});

test('shares from a file are repaired', () => {
  assert.deepEqual(S.shares([1, 1], [0.5, 0.5]), [0.5, 0.5]);
  for (const bad of [null, [1], [NaN, 1], [0, 1], [-1, 2], ['a', 'b'], [0.01, 0.99]]) assert.deepEqual(S.shares(bad, [0.66, 0.34]), [0.66, 0.34]);
});

test('an edge is a half, a corner is a quarter, the middle is nothing', () => {
  assert.deepEqual(S.edge(0.02, 0.5), { layout: 'halves', cell: 0 });
  assert.deepEqual(S.edge(0.99, 0.5), { layout: 'halves', cell: 1 });
  assert.deepEqual(S.edge(0.02, 0.05), { layout: 'quarters', cell: 0 });
  assert.deepEqual(S.edge(0.99, 0.95), { layout: 'quarters', cell: 3 });
  assert.deepEqual(S.edge(0.5, 0.97), { layout: 'stack', cell: 1 });
  for (const [x, y] of [[0.5, 0.5], [-0.1, 0.5], [0.5, 2], [NaN, 0]]) assert.equal(S.edge(x, y), null);
});

test('saved layouts are cleaned: known sections, one Internet, names, a limit', () => {
  const good = { id: 'a', name: ' Study ', layout: 'halves', cols: [0.3, 0.7], rows: [1], panes: [{ mode: 'library', tab: 'life', open: 'x1' }, { mode: 'watch' }] };
  assert.deepEqual(S.clean(good, MODES), { layout: 'halves', cols: [0.3, 0.7], rows: [1], panes: [{ mode: 'library', tab: 'life', open: 'x1' }, { mode: 'watch' }], id: 'a', name: 'Study' });
  const two = S.clean({ layout: 'thirds', panes: [{ mode: 'watch' }, { mode: 'watch' }, { mode: 'bad' }] }, MODES);
  assert.deepEqual(two.panes, [{ mode: 'watch' }, null, null]);
  for (const bad of [null, 3, {}, { layout: 'nope', panes: [] }, { layout: 'halves' }]) assert.equal(S.clean(bad, MODES), null);
  assert.equal(S.cleanSaved([good, { ...good, name: '' }, { ...good, id: 5 }], MODES).length, 1);
  assert.equal(S.cleanSaved(Array.from({ length: 40 }, (_, i) => ({ ...good, id: 'k' + i })), MODES).length, S.SAVED_MAX);
});
