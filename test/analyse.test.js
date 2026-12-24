// The statistics panel's results in words (web/analyse.js). The arithmetic is in stats.test.js.
const test = require('node:test'), assert = require('node:assert');
const A = require('../web/analyse.js'), S = require('../web/sheet.js'), P = require('../web/plot.js'), { StatsError } = require('../web/stats.js');
const grid = (rows) => { const c = {}; rows.forEach((r, i) => r.forEach((v, j) => { if (v !== '' && v !== null) c[S.refName(j, i)] = String(v); })); return S.evaluate(c); };
const G = grid([['WT', 'KO', 'Mut'], [1.575, 0.93, 1.07], [1.42, 0.905, 1.04], [1.21, 0.88, 1.01], [1.16, 0.85, 0.735]]);
const text = (r) => A.toText(r);

test('every test gives a sound result or says in words why not, whatever is on the sheet', () => {
  const sheets = [G, {}, grid([['a', 'b'], ['c', 'd']]), grid([[5]]), grid([['A', 'B'], [2, 2], [2, 2]]), grid([['Group', 'x', 'y'], ['p', 1, 3], ['p', 2, 'NA'], ['q', 4, 5], ['q', 7, 6], ['q', 5, 9]]), grid([['', 'Yes', 'No'], ['Drug', 8, 2], ['None', 1, 9]]), grid([['Time', 'A 1', 'A 2', 'B 1', 'B 2'], ...Array.from({ length: 12 }, (_, i) => [i, 0.1 * 2 ** (i / 2), 0.11 * 2 ** (i / 2), 0.1 * 2 ** (i / 3), 0.12 * 2 ** (i / 3)])]), grid([['t', 'e'], [1, 1], [2, 0], [3, 1], [4, 1]])]; let ran = 0;
  for (const id of A.TEST.keys()) for (const v of sheets) { let r; try { r = A.run({ test: id }, v); } catch (e) { assert.ok(e instanceof StatsError, `${id}: ${e.stack}`); assert.match(e.message, /^\S.{10,}\.$/, `${id}: ${e.message}`); continue; } ran++; assert.doesNotMatch(text(r), /NaN|undefined|null|\[object/, `${id}: ${text(r)}`); if (r.graph) assert.match(P.draw({ ...r.graph }, v).svg, /<svg/); for (const t of r.tables) for (const q of t.rows) assert.strictEqual(q.length, t.head.length, `${id}: ${t.head} / ${q}`); }
  assert.ok(ran > 80, String(ran));
});
test('groups: the sentence, the numbers and which pairs', () => {
  const r = A.run({ test: 'anova' }, G); assert.match(r.lead, /At least one group differs.*F\(2, 9\) = .*p = .*KO is lower than WT/); assert.strictEqual(r.tables[1].rows.length, 3); assert.deepStrictEqual([r.graph.type, r.graph.sig], ['means', 'tukey']);
  assert.strictEqual(A.run({ test: 'anova', ctl: 'WT', post: 'dunnett' }, G).tables[1].rows.length, 2); assert.match(A.run({ test: 'welch', a: 'KO', b: 'WT' }, G).lead, /^KO is lower than WT by 0\.45/);
  const same = A.run({ test: 'welch' }, grid([['A', 'B'], [1, 1.1], [2, 1.9], [3, 3.2]])); assert.match(same.lead, /do not clearly differ.*does not show that they are the same/);
});
test('one row for each measurement: each column of numbers is tested, missing ones counted', () => {
  const r = A.run({ test: 'anova' }, grid([['Strain', 'OD', 'Lag'], ['WT', 1, 3], ['WT', 2, 'NA'], ['WT', 1.5, 3.4], ['KO', 3, 5], ['KO', 4, 6]])); assert.deepStrictEqual(r.tables[0].rows.map((q) => q[0]), ['OD', 'Lag']); assert.ok(r.notes.some((n) => /1 cell holds words/.test(n)) && r.notes.some((n) => /one by one/.test(n)));
});
test('counts', () => {
  const v = grid([['', 'Yes', 'No'], ['Drug', 8, 2], ['None', 1, 9]]); assert.match(A.run({ test: 'fisher' }, v).lead, /linked.*p = 0\.00548.*Odds ratio/); assert.ok(A.run({ test: 'chi' }, v).notes.some((n) => /below 5.*Fisher/.test(n)));
  assert.match(A.run({ test: 'gof' }, grid([['Round', 315], ['Wrinkled', 101], ['Green', 108], ['Both', 32]].map((r, i) => [...r, [9, 3, 3, 1][i]]))).lead, /The counts fit.*p = 0\.925/, 'Mendel’s peas'); assert.throws(() => A.run({ test: 'fisher' }, G), /whole numbers/);
});
test('growth numbers become a sheet the graph can read', () => {
  const rows = [['Time (h)', 'WT 1', 'WT 2', 'KO 1', 'KO 2']]; for (let t = 0; t <= 12; t += 0.5) rows.push([t, ...[0.8, 0.78, 0.4, 0.42].map((k) => 0.05 + 0.02 * Math.exp(k * Math.min(t, 5)))]); const r = A.run({ test: 'growth' }, grid(rows)); assert.match(r.lead, /4 wells in 2 groups\. The fastest is WT 1, doubling every/);
  const d = P.draw(r.sheet.chart, grid(r.sheet.rows)); assert.strictEqual(d.groups.panels.length, 6); assert.deepStrictEqual(d.groups.panels[0].groups.map((g) => [g.name, g.v.length]), [['WT', 2], ['KO', 2]]);
});
test('suggestions lead to tests that run', () => {
  for (const v of [G, grid([['A', 'B'], [1, 2], [3, 4], [2, 7]]), grid([['', 'Yes', 'No'], ['Drug', 8, 2], ['None', 1, 9]])]) { const r = A.run({ test: 'auto' }, v); assert.ok(r.tables[0].picks.length); for (const id of r.tables[0].picks) A.run({ test: id }, v); }
});
test('settings are cleaned, and results are escaped', () => {
  assert.deepStrictEqual(A.clean({ test: 'x', mu: 'a', d: -1, model: 'constructor', post: 'games', a: 5 }), { test: 'auto' }); assert.deepStrictEqual(A.clean({ test: 'one', mu: 3, from: 'A1', to: 'B9' }), { test: 'one', from: 'A1', to: 'B9', mu: 3 });
  assert.doesNotMatch(A.toHtml(A.run({ test: 'describe' }, grid([['<img src=x onerror=a>', 'B'], [1, 2], [3, 4]]))), /<img/);
});
test('how many samples', () => { assert.match(A.run({ test: 'power', d: 0.5 }, {}).lead, /you need 64 in each group/); });
