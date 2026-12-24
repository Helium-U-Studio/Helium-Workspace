const test = require('node:test');
const assert = require('node:assert');
const S = require('../web/sheet.js');

test('cell names', () => {
  assert.deepStrictEqual([S.colName(0), S.colName(25), S.colName(26), S.colName(51)], ['A', 'Z', 'AA', 'AZ']);
  assert.deepStrictEqual([S.colIndex('a'), S.colIndex('AZ'), S.colIndex('BA'), S.colIndex('A1')], [0, 51, -1, -1]);
  assert.deepStrictEqual(S.parseRef('$B$3'), { c: 1, r: 2 });
  for (const bad of ['A0', 'A', '1', 'ZZZ1', 'A99999', '']) assert.strictEqual(S.parseRef(bad), null, bad);
  assert.deepStrictEqual(S.rangeCells('B2', 'A1'), ['A1', 'B1', 'A2', 'B2']);
});

test('formulas: arithmetic, references, ranges and functions', () => {
  const v = S.evaluate({ A1: '2', A2: '3', A3: '4', B1: '=A1+A2*A3', B2: '=SUM(A1:A3)', B3: '=AVERAGE(A1:A3)', B4: '=(A1+A2)^2/5', B5: '=-A1+ +A2', B6: '=MAX(A1:A3, 10)', B7: '=ROUND(10/3, 2)', B8: '=STDEV(A1:A3)', B9: '=MEDIAN(A1:A3)', C1: 'label', C2: '=COUNT(A1:C1)', C3: '=LOG(1000)', C4: '=SQRT(16)+ABS(-1)', C5: '=1.5e2', C6: '=a1*2', C7: '=$A$1' });
  assert.deepStrictEqual([v.B1, v.B2, v.B3, v.B4, v.B5, v.B6, v.B7, v.B8, v.B9], [14, 9, 3, 5, 1, 10, 3.33, 1, 3]);
  assert.deepStrictEqual([v.C1, v.C2, v.C3, v.C4, v.C5, v.C6, v.C7], ['label', 2, 3, 5, 150, 4, 2]);
  assert.strictEqual(S.evaluate({ A1: '=B1', B1: '' }).A1, 0, 'an empty cell counts as 0');
});

test('formula errors are shown, not thrown, and cycles are caught', () => {
  const v = S.evaluate({ A1: '=1/0', A2: '=A3', A3: '=A2', A4: '=NOPE(1)', A5: '=1+', A6: '=B1+1', B1: 'text', A7: '=A1+1', A8: '=SQRT(-1)', A9: '=AVERAGE(C1:C3)', A10: '=1 # 2', A11: '=ZZZ9' });
  assert.deepStrictEqual([v.A1, v.A2, v.A3, v.A4, v.A5, v.A6, v.A7, v.A8, v.A9, v.A10, v.A11], ['#DIV/0', '#CYCLE', '#CYCLE', '#NAME', '#ERR', '#VALUE', '#DIV/0', '#NUM', '#DIV/0', '#ERR', '#NAME']);
  const deep = {};
  for (let i = 1; i <= 500; i++) deep[`A${i}`] = i === 500 ? '1' : `=A${i + 1}+1`;
  assert.strictEqual(S.evaluate(deep).A1, '#CYCLE', 'a very long chain is cut off, not a stack overflow');
});

test('what cells show', () => {
  assert.deepStrictEqual([S.show(3), S.show(0.1 + 0.2), S.show(1e-7), S.show(2e13), S.show(null), S.show('x')], ['3', '0.3', '1.0000e-7', '20000000000000', '', 'x']);
});

test('CSV in and out', () => {
  const rows = S.parseCsv('\uFEFFTime,OD600\r\n0,0.05\n1,"0,1"\n2,"say ""hi"""\n');
  assert.deepStrictEqual(rows, [['Time', 'OD600'], ['0', '0.05'], ['1', '0,1'], ['2', 'say "hi"']]);
  assert.deepStrictEqual(S.parseCsv('a;b\n1;2'), [['a', 'b'], ['1', '2']], 'semicolons, as some European spreadsheets write');
  assert.deepStrictEqual(S.parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']], 'tabs, as pasted from a spreadsheet');
  const cells = S.fromRows(rows);
  assert.strictEqual(cells.B2, '0.05');
  assert.deepStrictEqual(S.used(cells), { cols: 2, rows: 4 });
  assert.deepStrictEqual(S.toRows({ A1: '1', B2: '=A1*2' }, S.evaluate({ A1: '1', B2: '=A1*2' })), [['1', ''], ['', '2']]);
});

test('FASTA summary', () => {
  const f = S.fasta('>seq1 E. coli 16S\nATGC\ngcgc\n;comment\n>empty\n\n>rna\nAUGUNN\n');
  assert.deepStrictEqual(f, [{ name: 'seq1', length: 8, gc: 75 }, { name: 'empty', length: 0, gc: 0 }, { name: 'rna', length: 6, gc: 25 }]);
  assert.deepStrictEqual(S.fasta('no header line'), []);
});

test('chart data from a range', () => {
  const values = S.evaluate({ A1: 'Hour', B1: 'Strain A', C1: 'Strain B', A2: '0', B2: '0.05', C2: '0.04', A3: '2', B3: '0.2', C3: 'n/a', A4: '4', B4: '0.8', C4: '0.5' });
  const d = S.chartData(values, 'A1', 'C4');
  assert.deepStrictEqual(d.labels, ['0', '2', '4']);
  assert.deepStrictEqual(d.xs, [0, 2, 4]);
  assert.deepStrictEqual(d.series.map((s) => s.name), ['Strain A', 'Strain B']);
  assert.deepStrictEqual(d.series[1].values, [0.04, null, 0.5], 'text in a number column is a gap');
  const one = S.chartData(S.evaluate({ B1: '3', B2: '5' }), 'B1', 'B2');
  assert.deepStrictEqual([one.labels, one.series[0].values, one.xs], [['1', '2'], [3, 5], null]);
  assert.strictEqual(S.chartData(values, 'A1', 'nope'), null);
  assert.deepStrictEqual(S.ticks(0, 0.8, 4), [0, 0.2, 0.4, 0.6, 0.8]);
  assert.deepStrictEqual(S.ticks(3, 3), [3, 3.2, 3.4, 3.6, 3.8, 4]);
});

// 3.4.2: rows of numbers as they are typed, with more cells selected than were filled
const grid = (rows, c0 = 0, r0 = 0) => { const cells = {}; rows.forEach((row, r) => row.forEach((v, c) => { if (v !== '') cells[S.refName(c0 + c, r0 + r)] = String(v); })); return S.evaluate(cells); };

test('a chart leaves out the empty rows and columns of a selection', () => {
  const v = grid([[1, 2, 3, 4], [2, 3, 4, 5], [3, 4, 5, 6], [4, 5, 6, 7], [5, 6, 7, 8]]);
  const d = S.chartData(v, 'A1', 'F10');
  assert.deepStrictEqual(d.series.map((s) => s.name), ['Column B', 'Column C', 'Column D'], 'no E and F');
  assert.deepStrictEqual([d.labels.length, d.xs], [5, [1, 2, 3, 4, 5]], 'empty rows do not turn the numbers into words');
  assert.deepStrictEqual([d.box, d.axis], [['A1', 'D5'], 0]);
  const gap = S.chartData(grid([['t', 'od'], [0, 1], ['', ''], [2, 3]]), 'A1', 'C9');
  assert.deepStrictEqual([gap.xs, gap.series[0].values, gap.xName], [[0, 2], [1, 3], 't']);
  assert.deepStrictEqual(S.chartData({}, 'A1', 'C3').series, []);
});

test('the first column is the bottom axis only when it can be one, or when asked', () => {
  const v = grid([[1, 2, 3, 4], [2, 3, 4, 5], [3, 4, 5, 6], [4, 5, 6, 7], [1, 6, 7, 8]]);
  const auto = S.chartData(v, 'A1', 'D5');
  assert.deepStrictEqual(auto.series.map((s) => s.name), ['Column A', 'Column B', 'Column C', 'Column D'], '1 2 3 4 1 is data');
  assert.deepStrictEqual([auto.labels, auto.xs, auto.first], [['1', '2', '3', '4', '5'], null, false]);
  const asked = S.chartData(v, 'A1', 'D5', { x: 'first', sort: true });
  assert.deepStrictEqual([asked.xs, asked.series[0].values], [[1, 1, 2, 3, 4], [2, 6, 3, 4, 5]], 'drawn in order of the axis');
  assert.strictEqual(S.chartData(grid([[1, 2], [2, 3]]), 'A1', 'B2', { x: 'count' }).series.length, 2);
  assert.strictEqual(S.chartData(grid([['Temp', 'Rate'], [37, 3], [20, 1]]), 'A1', 'B3').first, true, 'a heading says what it is');
  assert.deepStrictEqual(S.chartData(grid([['Mon', 3], ['Tue', 5]]), 'A1', 'B2').labels, ['Mon', 'Tue']);
});

test('headings, titles, words and errors in a chart', () => {
  const years = S.chartData(grid([['', 2024, 2025], ['North', 3, 4], ['South', 5, 6]]), 'A1', 'C3');
  assert.deepStrictEqual(years.series.map((s) => [s.name, s.values]), [['2024', [3, 5]], ['2025', [4, 6]]]);
  const titled = S.chartData(grid([['My experiment', '', ''], ['Hour', 'A', 'Notes'], [0, 1, 'ok'], [1, 2, '']]), 'A1', 'C4');
  assert.deepStrictEqual([titled.series.map((s) => s.name), titled.left, titled.xs], [['A'], ['Column C'], [0, 1]]);
  const one = S.chartData(grid([['Weight'], [70], [71]]), 'A1', 'A3');
  assert.deepStrictEqual([one.series[0].name, one.series[0].values, one.labels], ['Weight', [70, 71], ['1', '2']]);
  const err = S.chartData(S.evaluate({ A1: '1', B1: '=1/0', A2: '2', B2: '4' }), 'A1', 'B2');
  assert.deepStrictEqual([err.header, err.series[0].values], [false, [4]], 'an error is not a heading, and a point without a number is not drawn');
});

test('rows as series', () => {
  const d = S.chartData(grid([['', 'Jan', 'Feb', 'Mar'], ['Rent', 5, 6, 7], ['Food', 2, 3, 4]]), 'A1', 'E4', { by: 'rows' });
  assert.deepStrictEqual([d.labels, d.series.map((s) => [s.name, s.at, s.values])], [['Jan', 'Feb', 'Mar'], [['Rent', 1, [5, 6, 7]], ['Food', 2, [2, 3, 4]]]]);
});

test('the block around a cell, and the one a new chart shows', () => {
  const v = { ...grid([[1, 2], [3, 4]], 1, 1), ...grid([[9, 9]], 6, 7) };
  assert.deepStrictEqual(S.chartRange(v), ['B2', 'C3'], 'the first block, not everything on the sheet');
  assert.deepStrictEqual(S.blockAround(v, 1, 1), ['B2', 'C3']);
  assert.deepStrictEqual(S.blockAround(v, 7, 7), ['G8', 'H8']);
  assert.strictEqual(S.blockAround(v, 20, 20), null);
  assert.strictEqual(S.chartRange({ A1: 'only words' }), null);
  const tall = {}; for (let r = 1; r <= S.MAX_ROWS; r++) { tall[`A${r}`] = r; tall[`B${r}`] = r * 2; }
  const t0 = process.hrtime.bigint();
  assert.deepStrictEqual(S.chartRange(tall), ['A1', `B${S.MAX_ROWS}`]);
  assert.ok(Number(process.hrtime.bigint() - t0) / 1e6 < 500, 'a tall table is found quickly');
});

test('steps of a log axis', () => {
  assert.deepStrictEqual(S.logTicks(2, 8), [2, 5, 10]);
  assert.deepStrictEqual(S.logTicks(0.05, 0.8), [0.05, 0.1, 0.2, 0.5, 1]);
  assert.deepStrictEqual(S.logTicks(1, 1e6), [1, 10, 100, 1000, 10000, 100000, 1000000]);
  for (const [a, b] of [[3, 3], [1, 1], [1e-9, 1e9], [0.3, 4e5], [10, 100]]) { const t = S.logTicks(a, b); assert.ok(t.length >= 2 && t.length < 12 && t[0] <= a && t[t.length - 1] >= b, `${a}–${b}: ${t}`); }
});
