// Projects (3.1): pages, columns, the tree, the Backlog, the Overview and the Roadmap's scale
const test = require('node:test');
const assert = require('node:assert/strict');
const quick = require('./quick.js');
const P = require('../web/pages.js');

let n = 0;
const newId = () => `c${++n}`;
const cols = [{ id: 'a', name: 'Draft' }, { id: 'b', name: 'Final' }];
const pg = (id, extra = {}) => ({ id, ws: 'w', parent: null, pos: 0, column: 'a', order: 0, title: id, summary: '', banner: null, html: '', cards: [], ...extra });
const tree = (pages) => Object.fromEntries([...P.treeOf(pages, 'w')].map(([k, v]) => [k, v.map((p) => p.id).join()]));

test('columns: defaults when there are none, bad and repeated ones dropped, capped', () => {
  assert.deepEqual(P.cleanColumns(undefined, newId).map((c) => c.name), ['Draft', 'In review', 'Final']);
  assert.deepEqual(P.cleanColumns([{ id: 'x', name: ' A ' }, { id: 'x', name: 'again' }, null, { name: 'no id' }, { id: 'y' }], newId), [{ id: 'x', name: 'A' }, { id: 'y', name: 'Untitled' }]);
  assert.equal(P.cleanColumns(Array.from({ length: 90 }, (_, i) => ({ id: `k${i}`, name: 'n' })), newId).length, P.COLUMNS_MAX);
});

test('pages: damaged ones are repaired, unknown fields kept, none lost for a bad link', () => {
  const by = new Map([['w', cols], ['v', [{ id: 'z', name: 'Only' }]]]);
  const out = P.cleanPages([
    { id: 'one', ws: 'gone', column: 'gone', title: 5, banner: '../../x.png', cards: ['c', 'c', 7], future: { x: 1 } },
    { id: 'two', ws: 'v', parent: 'one', column: 'a', banner: '17.webp' }, { id: 'one' }, null, 'text', { id: '' }, { id: 'three', ws: 'w', parent: 'nobody' }], by);
  assert.deepEqual(out.map((p) => p.id), ['one', 'two', 'three']);
  assert.deepEqual([out[0].ws, out[0].column, out[0].title, out[0].banner, out[0].cards, out[0].future], ['w', 'a', '', null, ['c'], { x: 1 }]);
  assert.deepEqual([out[1].column, out[1].banner, out[1].parent], ['z', '17.webp', null], 'a parent in another project is let go');
  assert.equal(out[2].parent, null);
  assert.deepEqual(P.cleanPages([{ id: 'x' }], new Map()), []);
  assert.deepEqual(P.cleanPages({ not: 'a list' }, by), []);
});

test('pages: a loop of parents is broken and every page stays reachable', () => {
  const by = new Map([['w', cols]]);
  for (const loop of [[['a', 'a']], [['a', 'b'], ['b', 'a']], [['a', 'b'], ['b', 'c'], ['c', 'b'], ['d', 'a']]]) {
    const out = P.cleanPages(loop.map(([id, parent]) => ({ id, ws: 'w', parent })), by);
    const top = out.filter((p) => !p.parent);
    assert.ok(top.length >= 1);
    const seen = new Set(top.flatMap((p) => [...P.withChildren(out, p.id)]));
    assert.equal(seen.size, loop.length);
  }
});

test('tree: moving under, before, to the top, and never inside itself', () => {
  let p = [pg('1', { pos: 0 }), pg('2', { pos: 1 }), pg('3', { pos: 2 })];
  p = P.nest(p, '3', '1', null);
  assert.deepEqual(tree(p), { '': '1,2', 1: '3' });
  p = P.nest(p, '2', '1', '3');
  assert.deepEqual(tree(p), { '': '1', 1: '2,3' });
  assert.equal(P.nest(p, '1', '3', null), null, 'inside its own child');
  assert.equal(P.nest(p, '1', '1', null), null, 'inside itself');
  assert.equal(P.nest(p, 'nobody', null, null), null);
  assert.equal(P.nest([...p, pg('o', { ws: 'other' })], '2', 'o', null), null, 'another project');
  p = P.nest(p, '3', null, '1');
  assert.deepEqual(tree(p), { '': '3,1', 1: '2' });
  assert.deepEqual(P.pathOf(p, '2').map((x) => x.id), ['1']);
});

test('tree: deleting one page lifts the ones under it into its place; deleting a branch takes all', () => {
  const p = [pg('1', { pos: 0 }), pg('2', { pos: 1 }), pg('3', { pos: 2 }), pg('2a', { parent: '2', pos: 0 }), pg('2b', { parent: '2', pos: 1 }), pg('2aa', { parent: '2a' })];
  assert.deepEqual(tree(P.removePage(p, '2')), { '': '1,2a,2b,3', '2a': '2aa' });
  assert.deepEqual(P.removeTree(p, '2').map((x) => x.id), ['1', '3']);
  assert.equal(P.removePage(p, 'nobody'), p);
});

test('columns: moving a page, and deleting a column never deletes a page', () => {
  let p = [pg('1', { order: 0 }), pg('2', { order: 1 }), pg('3', { column: 'b', order: 4 })];
  const ids = (c) => P.inColumn(p, 'w', c).map((x) => x.id).join();
  p = P.toColumn(p, '1', 'b', '3');
  assert.deepEqual([ids('a'), ids('b')], ['2', '1,3']);
  p = P.toColumn(p, '3', 'b', '1');
  assert.equal(ids('b'), '3,1');
  const r = P.removeColumn(p, cols, 'w', 'b');
  p = r.pages;
  assert.deepEqual([r.moved, r.columns.length, ids('a')], [2, 1, '2,3,1']);
  assert.equal(P.removeColumn(p, r.columns, 'w', 'a').columns.length, 1, 'the last column stays');
  const three = [...cols, { id: 'c', name: 'x' }];
  assert.equal(P.moveColumn(three, 'a', 'c', true).map((c) => c.id).join(), 'b,c,a');
  assert.equal(P.moveColumn(three, 'c', 'a', false).map((c) => c.id).join(), 'c,a,b');
  assert.equal(P.moveColumn(three, 'a', 'zz', false), three);
});

test('random moves never lose a page, make a loop or repeat a place', () => {
  let seed = 7; const rnd = (k) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % k; };
  let p = Array.from({ length: 30 }, (_, i) => pg(`p${i}`, { pos: i, order: i }));
  for (let i = 0; i < 2000; i++) {
    const id = `p${rnd(30)}`, to = rnd(4) ? `p${rnd(30)}` : null;
    p = P.nest(p, id, to, null) || p;
    p = P.toColumn(p, `p${rnd(30)}`, rnd(2) ? 'a' : 'b', `p${rnd(30)}`);
  }
  assert.equal(p.length, 30);
  assert.deepEqual(P.cleanPages(p, new Map([['w', cols]])), p, 'already clean: no loop, nothing to repair');
  for (const c of ['a', 'b']) { const o = P.inColumn(p, 'w', c).map((x) => x.order); assert.equal(new Set(o).size, o.length); }
});

test('what a page holds: its pictures, its links, its words', () => {
  const page = pg('1', { banner: '5.png', html: '<img data-file="7.jpg"><img data-file="../7.jpg"><img data-file="5.png"><a href="#page:two">x</a><a href="#page:<b>">y</a><a href="https://a.b/#page:no">z</a>' });
  assert.deepEqual(P.filesIn(page), ['5.png', '7.jpg']);
  assert.deepEqual(P.linksIn(page.html), ['two']);
  assert.deepEqual(P.backlinks([page, pg('two', { html: '<a href="#page:two">me</a>' })], 'two').map((x) => x.id), ['1']);
  assert.equal(P.linkHref('a"b'), '');
  assert.equal(P.countWords("Don't  re-use 3 äpfel — ok?"), 5);
  assert.equal(P.countWords(''), 0);
  for (const bad of ['1.svg', 'x.png', '1.png ', '1.png\n', '', null, '1/2.png']) assert.equal(P.fileOk(bad), false, String(bad));
});

const row = (id, x = {}) => ({ id, title: id, board: 'B', boardId: 'b', list: 'L', done: false, due: '', priority: 0, milestone: '', milestoneName: '', updated: '', ...x });
test('overview: overdue, this week and the next milestone, on the day itself and either side', () => {
  const rows = [row('y', { due: '2026-12-20' }), row('t', { due: '2026-12-21' }), row('wk', { due: '2026-12-28' }), row('later', { due: '2026-12-29' }), row('d', { due: '2026-01-01', done: true }), row('none')];
  const s = P.summary(rows, [{ id: 'm1', end: '2026-12-20', done: false }, { id: 'm2', end: '2027-02-28', done: false }, { id: 'm3', end: '2026-12-21', done: false }, { id: 'm4', end: '2026-12-21', done: true }], '2026-12-21');
  assert.deepEqual([s.total, s.done, s.percent], [6, 1, 17]);
  assert.deepEqual([s.overdue.map((r) => r.id), s.soon.map((r) => r.id)], [['y'], ['t', 'wk']]);
  assert.deepEqual([s.next.id, s.late.map((m) => m.id)], ['m3', ['m1']]);
  assert.deepEqual(P.summary([], [], '2026-12-21').next, null);
  assert.equal(P.summary([], [], '2026-12-21').percent, 0);
  assert.deepEqual(P.progressOf([row('1', { milestone: 'm', done: true }), row('2', { milestone: 'm' }), row('3')], 'm'), { total: 2, done: 1, percent: 50 });
});

test('backlog: sorting is stable, empty dates come last both ways, filters combine', () => {
  const rows = [row('b10', { due: '2027-01-02', priority: 1 }), row('b9', { due: '' }), row('A', { due: '2026-12-30', priority: 4 }), row('c', { priority: 1, done: true, milestone: 'm', milestoneName: 'Alpha' })];
  const s = (k, d) => P.sortRows(rows, k, d).map((r) => r.id).join();
  assert.equal(s('title', 'asc'), 'A,b9,b10,c');
  assert.equal(s('due', 'asc'), 'A,b10,b9,c');
  assert.equal(s('due', 'desc'), 'b10,A,b9,c');
  assert.equal(s('priority', 'desc'), 'A,b10,c,b9');
  assert.equal(s('milestone', 'asc'), 'c,b10,b9,A');
  assert.equal(s('__proto__', 'desc'), s('priority', 'desc'), 'an unknown column falls back');
  const f = (o) => P.filterRows(rows, o).map((r) => r.id).join();
  assert.equal(f({ hideDone: true, text: 'B' }), 'b10,b9,A', 'the board name counts');
  assert.equal(f({ text: 'alpha' }), 'c');
  assert.equal(f({ milestone: 'none', text: 'b1' }), 'b10');
  assert.equal(f({ board: 'other' }), '');
});

test('roadmap: whole months, leap February, year ends, far-off dates left out and counted', () => {
  assert.deepEqual(P.span([], '2026-12-21'), { from: '2026-12-01', to: '2027-02-28', days: 90, left: 0 });
  const s = P.span(['2028-02-29', '2026-11-30'], '2026-12-21');
  assert.deepEqual([s.from, s.to], ['2026-11-01', '2028-02-29']);
  const far = P.span(['2206-01-01', 'soon', '2026-12-25'], '2026-12-21');
  assert.deepEqual([far.left, far.to], [1, '2027-02-28']);
  const m = P.months('2027-12-01', '2028-02-29');
  assert.deepEqual(m, [{ label: '2027-12', at: 0, days: 31 }, { label: '2028-01', at: 31, days: 31 }, { label: '2028-02', at: 62, days: 29 }]);
  // across both UK clock changes a day is still one day
  assert.equal(P.offset('2027-03-27', '2027-03-29'), 2);
  assert.equal(P.offset('2027-10-30', '2027-11-01'), 2);
  assert.equal(P.addDays('2026-12-28', 7), '2027-01-04');
  assert.equal(P.addDays('2028-02-28', 1), '2028-02-29');
});

test('ten thousand pages and cards stay quick', () => {
  const p = Array.from({ length: 10000 }, (_, i) => pg(`p${i}`, { parent: i ? `p${(i - 1) >> 1}` : null, pos: i, order: i }));
  const t = performance.now();
  P.cleanPages(p, new Map([['w', cols]])); P.nest(p, 'p9000', 'p3', null); P.toColumn(p, 'p1', 'b', null);
  P.sortRows(Array.from({ length: 10000 }, (_, i) => row(`r${i}`, { due: `2027-01-${String((i % 28) + 1).padStart(2, '0')}` })), 'due', 'asc');
  quick(t, 1500);
});

test('sending pages: only what is meant to leave, and links between them still work at the other end', () => {
  const html = '<p><a href="#page:b">B</a> <a href="#page:zz">gone</a> <a href="#lib:L">item</a> <a href="https://x.org/">web</a></p><img data-file="12.png">';
  const all = [pg('a', { title: 'A', html, cards: ['card'], banner: '7.jpg', icon: '🧭', cover: 'mint', marks: [{ id: 'm' }] }), pg('b', { parent: 'a', title: 'B', html: '<a href="#page:a">A</a>' }), pg('c', { title: 'C' })];
  const one = P.toShare(all, 'a', false), two = P.toShare(all, 'a', true);
  assert.equal(one.length, 1); assert.equal(two.length, 2);
  assert.equal(one[0].html, '<p>B gone item <a href="https://x.org/">web</a></p><img data-file="12.png">');
  assert.ok(!('cards' in two[0]) && !('column' in two[0]) && !('marks' in two[0]) && !JSON.stringify(two).includes('card'));
  assert.equal(P.toShare(all, 'nope', true), null);
  let n = 0;
  const o = { id: () => `new-${++n}`, html: (h) => h, file: (f) => ({ '12.png': '99.png' }[f] || ''), ws: 'w', column: 'k', now: 'T' };
  const got = P.fromShare(two, o);
  assert.deepEqual(got.map((p) => [p.id, p.parent, p.title, p.banner, p.column, p.cards.length, p.icon || '', p.cover || '']), [['new-1', null, 'A', null, 'k', 0, '🧭', 'mint'], ['new-2', 'new-1', 'B', null, 'k', 0, '', '']]);
  assert.ok(got[0].html.includes('href="#page:new-2"') && got[0].html.includes('data-file="99.png"') && got[1].html.includes('#page:new-1'));
});
test('a damaged or hostile page file gives nothing, or something harmless', () => {
  const o = { id: (() => { let n = 0; return () => `n${++n}`; })(), html: (h) => h, file: () => '../../etc', ws: 'w', column: 'k', now: 'T' };
  for (const bad of [null, {}, [], [null, 3, {}], [{ id: '' }]]) assert.equal(P.fromShare(bad, o), null);
  const loop = P.fromShare([{ id: 'a', parent: 'b', title: 5, banner: '../x', html: '<img data-file="1.png"><img src="http://x">', cover: 'x"y' }, { id: 'b', parent: 'a' }, { id: 'a' }], o);
  assert.equal(loop.length, 2);
  assert.ok(loop.some((p) => p.parent === null) && loop[0].banner === null && loop[0].title === '' && !/<img/.test(loop[0].html) && !('cover' in loop[0]));
});
