// Graphs: what is drawn, from which cells, for every kind (web/plot.js).
const test = require('node:test'), assert = require('node:assert');
const P = require('../web/plot.js'), S = require('../web/sheet.js');
const grid = (rows) => { const c = {}; rows.forEach((r, i) => r.forEach((v, j) => { if (v !== '' && v !== null) c[S.refName(j, i)] = String(v); })); return S.evaluate(c); };
const ALL = [...P.KIND.keys()], count = (svg, re) => (svg.match(re) || []).length, sound = (d, what) => { assert.ok(d.svg.startsWith('<svg') && d.svg.endsWith('</svg>'), what); assert.doesNotMatch(d.svg, /NaN|undefined|Infinity/, what); };
const REPS = grid([['Hour', 'WT 1', 'WT 2', 'WT 3', 'KO 1', 'KO 2', 'KO 3'], [0, 1, 1.2, 1.1, 1, 0.9, 1.1], [1, 2, 2.4, 2.1, 1.4, 1.3, 1.6], [2, 4, 4.4, 4.2, 2, 1.8, 2.1]]);
const GROUPS = grid([['A', 'B', 'C'], [1, 4, 9], [2, 5, 8], [1.5, 4.5, 9.5], [1.2, 5.2, 8.8]]);

test('every kind draws sound pictures from ordinary, odd and empty cells', () => {
  const sheets = { ordinary: REPS, groups: GROUPS, empty: {}, words: grid([['a', 'b'], ['c', 'd']]), one: grid([[5]]), same: grid([['A', 'B'], [2, 2], [2, 2], [2, 2]]), zero: grid([['A', 'B'], [0, 0], [0, 0]]), minus: grid([['x', 'A', 'B'], [-3, -5, 2], [0, 4, -7], [3, 1, 1]]), huge: grid([['A', 'B'], [1e12, 1e-9], [3e12, 2e-9], [2e12, 5e-9]]), errors: S.evaluate({ A1: '1', B1: '=1/0', A2: '2', B2: '3', A3: '4', B3: '5' }), gaps: grid([['t', 'A', 'B'], [0, '', 3], [1, 2, ''], [2, '', ''], [3, 5, 1]]) };
  const more = [{}, { sig: 'tukey', over: true, err: 'ci95', nums: true, panels: true }, { logX: true, logY: true, fit: 'linear', band: true, eq: true }, { by: 'rows', leg: 'right', grid: 'both' }, { y0: 1, y1: 2, x0: 0, x1: 1, ref: 1.5 }];
  for (const type of ALL) for (const [name, v] of Object.entries(sheets)) for (const m of more) sound(P.draw({ type, ...m }, v), `${type}, ${name}, ${JSON.stringify(m)}`);
});
test('every fit and every comparison draws', () => {
  for (const fit of P.FITS) sound(P.draw({ type: 'scatter', fit, band: true, eq: true }, REPS), fit);
  for (const sig of P.FIELDS.sig.list) { const d = P.draw({ type: 'means', sig }, GROUPS); sound(d, sig); }
});
test('replicates: by their names, and only when that is what they are', () => {
  const f = (...n) => P.families(n).map((g) => `${g.name}:${g.cols.length}`);
  assert.deepStrictEqual(f('KO 1', 'KO 2', 'Wild Type 1', 'Wild Type 2'), ['KO:2', 'Wild Type:2']);
  assert.deepStrictEqual(f('WT_rep1', 'WT_rep2'), ['WT:2'], 'the word replicate is enough'); assert.deepStrictEqual(f('WT', 'WT', 'KO', 'KO'), ['WT:2', 'KO:2']);
  assert.deepStrictEqual(f('Gene 1', 'Gene 2', 'Gene 3'), ['Gene 1:1', 'Gene 2:1', 'Gene 3:1'], 'three genes are three things'); assert.deepStrictEqual(f('Strain A', 'Strain B'), ['Strain A:1', 'Strain B:1']);
  assert.deepStrictEqual(f('KO 1', 'KO 2', 'Blank'), ['KO:2', 'Blank:1']); assert.deepStrictEqual(P.families(['Gene 1', 'Gene 2'], 'avg').map((g) => g.name), ['Gene']); assert.strictEqual(P.families(['a 1', 'a 2', 'b 1', 'b 2'], 'sep').length, 4);
});
test('a line of replicates: mean, shade or bars, single values', () => {
  const d = P.draw({ type: 'line', yName: 'OD600' }, REPS), g = d.data.groups;
  assert.deepStrictEqual(g.map((r) => [r.name, r.n]), [['WT', 3], ['KO', 3]]); assert.ok(Math.abs(g[0].mean[0] - 1.1) < 1e-12 && Math.abs(g[0].spread[0][0] - 0.1) < 1e-12);
  assert.match(d.svg, /Points = replicates \(n = 3\) {2}\| {2}line = mean {2}\| {2}error bars = ± SD/); assert.match(P.draw({ type: 'line', errAs: 'band', err: 'sem' }, REPS).svg, /shaded = ± SEM/);
  assert.strictEqual(count(P.draw({ type: 'line', pts: 'lines' }, REPS).svg, /stroke-opacity="\.55"/g), 6, 'one thin line for each replicate');
  const p = P.draw({ type: 'line', panels: true }, REPS).svg; assert.strictEqual(count(p, /<clipPath/g), 2); assert.doesNotMatch(P.draw({ type: 'line', rep: 'sep' }, REPS).svg, /= mean/);
  assert.deepStrictEqual(d.hits[0].items.map((i) => i.text), ['1.1 ± 0.1', '1 ± 0.1']);
});
test('the same time written three times is three readings', () => {
  const d = P.draw({ type: 'line' }, grid([['h', 'A'], [0, 1], [0, 2], [0, 3], [1, 4], [1, 5]])).data; assert.deepStrictEqual([d.xs, d.groups[0].mean, d.groups[0].n], [[0, 1], [2, 4.5], 3]);
});
test('groups: columns of values, or one row for each measurement', () => {
  const d = P.draw({ type: 'means' }, GROUPS); assert.deepStrictEqual(d.groups.panels[0].groups.map((g) => [g.name, g.v.length]), [['A', 4], ['B', 4], ['C', 4]]);
  const long = grid([['Strain', 'OD', 'Lag'], ['WT', 1, 3], ['WT', 2, 'NA'], ['KO', 3, 5], ['KO', 4, 6]]), l = P.draw({ type: 'means' }, long); assert.deepStrictEqual(l.groups.panels.map((p) => [p.name, p.groups.map((g) => g.v)]), [['OD', [[1, 2], [3, 4]]], ['Lag', [[3], [5, 6]]]]);
  assert.ok(l.notes.some((n) => /1 cell with words left out/.test(n)), 'NA is left out and said so, never NaN');
  assert.deepStrictEqual(P.draw({ type: 'box' }, grid([['Time', 'A', 'B'], [0, 1, 2], [1, 3, 4]])).groups.panels[0].groups.map((g) => g.name), ['A', 'B'], 'time is not a group');
});
test('significance comes from the cells as they are now', () => {
  const far = P.draw({ type: 'means', sig: 'tukey' }, GROUPS), near = P.draw({ type: 'means', sig: 'tukey' }, grid([['A', 'B'], [1, 1.1], [2, 1.9], [3, 3.2]]));
  assert.strictEqual(count(far.svg, />\*{4}</g), 3); assert.ok(near.notes.some((n) => /no two groups differ/.test(n)) && !/>\*+</.test(near.svg));
  assert.strictEqual(count(P.draw({ type: 'means', sig: 'dunnett', ctl: 'C' }, GROUPS).svg, />\*+</g), 2, 'only against the chosen group'); assert.match(P.draw({ type: 'means', sig: 'tukey', sigAs: 'p' }, GROUPS).svg, /p &lt; 0\.0001/);
});
test('pies, sizes and logs say what they leave out', () => {
  const pie = P.draw({ type: 'pie' }, grid([['a', 1], ['b', 3], ['c', -2]])); assert.match(pie.svg, /a {2}25\.0%/); assert.ok(pie.notes.some((n) => /1 value of zero or less/.test(n)));
  assert.ok(P.draw({ type: 'growth' }, grid([['t', 'A'], [0, 0], [1, 2], [2, 4]])).notes.some((n) => /1 value of zero or less left out/.test(n)));
  assert.match(P.draw({ type: 'survival' }, grid([['t', 'e'], [1, 2], [2, 1]])).svg, /should hold 1/);
});
test('text from a cell is never markup', () => {
  const bad = '<img src=x onerror=alert(1)>"\'&', v = grid([[bad, `${bad}1`, `${bad}2`], ['<b>x</b>', 1, 2], ['<i>y</i>', 3, 4], ['z', 5, 6]]);
  for (const type of ALL) { const d = P.draw({ type, title: bad, sub: bad, xName: bad, yName: bad, sig: 'tukey' }, v); assert.doesNotMatch(d.svg, /<img|<b>|<i>|onerror=alert\(1\)>/, type); }
});
test('settings from a broken file cannot break a graph', () => {
  assert.deepStrictEqual(P.clean(null), { type: 'line', from: '', to: '', title: '' });
  assert.deepStrictEqual(P.clean({ type: 'nope', from: 'A1', to: 'zz', err: 'x', bins: 'many', panels: 'yes', y0: NaN, sig: {}, evil: 1 }), { type: 'line', from: 'A1', to: '', title: '' });
  const full = { type: 'means', from: 'A1', to: 'C5', title: 'T', err: 'sem', sig: 'tukey', panels: true, y0: 0, xName: 'x' }; assert.deepStrictEqual(P.clean(full), full);
});
test('a figure of several graphs keeps their clip shapes apart', () => {
  const a = P.draw({ type: 'line' }, REPS).svg, f = P.figure([a, a, a], { cols: 2, title: 'Fig <1>' }); assert.strictEqual(f.W, 2 * 900 + 18); assert.match(f.svg, />A<.*>B<.*>C</s); assert.match(f.svg, /Fig &lt;1&gt;/);
  const ids = f.svg.match(/id="[^"]+"/g); assert.strictEqual(new Set(ids).size, ids.length);
});
test('a full sheet is drawn quickly', () => {
  const rows = [['t', ...Array.from({ length: 9 }, (_, i) => `S${'abc'[i % 3]}x ${Math.floor(i / 3) + 1}`)]]; for (let r = 0; r < 1900; r++) rows.push([r, ...Array.from({ length: 9 }, (_, i) => Math.sin(r / 50 + i).toFixed(3))]); const v = grid(rows);
  for (const type of ['line', 'means', 'box', 'violin', 'hist', 'density', 'heat', 'corr', 'pca']) { P.draw({ type }, v); const t = process.hrtime.bigint(); P.draw({ type }, v); const ms = Number(process.hrtime.bigint() - t) / 1e6; assert.ok(ms < 600, `${type}: ${ms.toFixed(0)} ms`); }
});
