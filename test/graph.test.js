const test = require('node:test');
const assert = require('node:assert');
const G = require('../web/graph.js');

const doc = (id, title, links = [], shelf = 'Notes') => ({ id, title, shelf, written: true, html: links.map((l) => `<a href="#lib:${l}">x</a>`).join(' ') });
const items = [
  doc('a', 'State machine', ['b', 'c', 'b', 'missing', 'a']),
  doc('b', 'Parry', ['a']),
  doc('c', 'Stagger', [], 'Combat'),
  doc('d', 'Alone'),
  { id: 'e', title: 'A PDF', shelf: 'Papers' },
];

test('nodes are the linked items, most linked first; each link once; links to nothing or to itself ignored', () => {
  const g = G.build(items);
  assert.deepStrictEqual(g.nodes.map((n) => [n.title, n.degree]), [['State machine', 2], ['Parry', 1], ['Stagger', 1]]);
  assert.strictEqual(g.edges.length, 2, 'a→b and b→a are one link');
  assert.strictEqual(g.alone, 2, 'Alone and the PDF');
  assert.strictEqual(g.capped, false);
});

test('a filter by title or shelf keeps only links between matching items', () => {
  assert.deepStrictEqual(G.build(items, { shelf: 'Notes' }).nodes.map((n) => n.title), ['Parry', 'State machine']);
  assert.strictEqual(G.build(items, { q: 'zzz' }).nodes.length, 0);
});

test('the layout is the same every time, inside the box, and linked items sit closer than unlinked ones', () => {
  const many = [];
  for (let i = 0; i < 12; i++) many.push(doc(`n${i}`, `Note ${i}`, [`n${(i + 1) % 6}`].filter(() => i < 6)));
  for (let i = 6; i < 12; i++) many[i].html = `<a href="#lib:n${i === 11 ? 6 : i + 1}">x</a>`;
  const g = G.build(many);
  const p1 = G.layout(g, 800, 600), p2 = G.layout(g, 800, 600);
  assert.deepStrictEqual(p1, p2);
  assert.ok(p1.every((p) => p.x >= 10 && p.x <= 790 && p.y >= 10 && p.y <= 590));
  const dist = (a, b) => Math.hypot(p1[a].x - p1[b].x, p1[a].y - p1[b].y);
  const linked = g.edges.map(([a, b]) => dist(a, b));
  const avgLinked = linked.reduce((s, x) => s + x, 0) / linked.length;
  let all = 0, n = 0;
  for (let a = 0; a < p1.length; a++) for (let b = a + 1; b < p1.length; b++) { all += dist(a, b); n++; }
  assert.ok(avgLinked < all / n, `${avgLinked} < ${all / n}`);
  assert.deepStrictEqual(G.layout({ nodes: [], edges: [] }), []);
  assert.deepStrictEqual(G.layout({ nodes: [{ id: 'x' }], edges: [] }, 100, 50), [{ x: 50, y: 25 }]);
});

test('over 500 items, the most linked are kept and it says so', () => {
  const big = [doc('hub', 'Hub', Array.from({ length: 600 }, (_, i) => `x${i}`))];
  for (let i = 0; i < 600; i++) big.push(doc(`x${i}`, `Leaf ${String(i).padStart(3, '0')}`));
  const g = G.build(big);
  assert.strictEqual(g.nodes.length, G.MAX_NODES);
  assert.strictEqual(g.capped, true);
  assert.strictEqual(g.nodes[0].title, 'Hub');
  assert.strictEqual(g.edges.length, G.MAX_NODES - 1);
});

test('the layout in slices gives the same picture as all at once', () => {
  const its = [];
  for (let i = 0; i < 20; i++) its.push(doc(`s${i}`, `S ${i}`, [`s${(i + 1) % 20}`, `s${(i + 7) % 20}`]));
  const g = G.build(its);
  const st = G.start(g, 640, 480);
  let slices = 0;
  while (!st.done) { G.run(st, 25); slices++; }
  assert.strictEqual(slices, Math.ceil(G.STEPS / 25));
  assert.deepStrictEqual(G.positions(st), G.layout(g, 640, 480));
});

test('project pages: their links, what they are inside of, and links between a page and an item', () => {
  const pages = [{ id: 'a', ws: 'w', title: 'Engine', html: '<a href="#page:b">B</a> <a href="#lib:L">notes</a>' }, { id: 'b', ws: 'w', parent: 'a', title: 'Net', html: '' }, { id: 'c', ws: 'w', parent: 'b', title: 'Packets', html: '' }, { id: 'd', ws: 'x', title: 'Other', html: '<a href="#page:gone">x</a>' }, { id: 'L', ws: 'x', title: 'Same id as an item', html: '<a href="#page:d">d</a>' }];
  const items = [doc('L', 'Notes'), doc('M', 'More', ['L'])];
  const g = G.build(items, { pages });
  const name = (i) => g.nodes[i].title, lines = g.edges.map(([a, b], k) => `${[name(a), name(b)].sort().join('-')}${g.under.has(k) ? ' under' : ''}`).sort();
  assert.deepEqual(lines, ['Engine-Net', 'Engine-Notes', 'More-Notes', 'Net-Packets under', 'Other-Same id as an item']);
  assert.equal(g.nodes.find((n) => n.title === 'Engine').page, 'a');
  assert.equal(g.nodes.find((n) => n.title === 'Notes').page, undefined);
  const one = G.build(items, { pages, ws: 'w' });
  assert.deepEqual(one.nodes.map((n) => n.title).sort(), ['Engine', 'Net', 'Notes', 'Packets']);
  assert.deepEqual(G.build(items, { pages, q: 'net' }).nodes, []);
});
