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
