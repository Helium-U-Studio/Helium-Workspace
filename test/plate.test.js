// Plate reader files (web/plate.js), in the layouts machines write.
const test = require('node:test'), assert = require('node:assert');
const quick = require('./quick.js');
const P = require('../web/plate.js');
const short = (r) => [r.layout, r.wells.join(), r.times && r.times.map((t) => Number(t.toFixed(4))), r.data[r.wells[0]]];

test('wells, readings and times as machines write them', () => {
  assert.deepStrictEqual(['A1', 'a01', 'H12', 'P24', 'A0', 'Q1', 'A25', 'OD', ''].map(P.well), ['A1', 'A1', 'H12', 'P24', '', '', '', '', '']);
  assert.deepStrictEqual(['0.5', '0,512', 'OVRFLW', '', '-', '1e-3', '****'].map(P.number), [0.5, 0.512, null, null, null, 0.001, null]);
  const h = (t, u) => { const v = P.hours(t, u); return v === null ? null : Number(v.toFixed(5)); };
  assert.deepStrictEqual([h('0:10:00'), h('1.00:30:00'), h('2 h 10 min'), h('0 h'), h('600 s'), h('90', 'min'), h('3600', 's'), h('1,5'), h('A1'), h('')], [0.16667, 24.5, 2.16667, 0, 0.16667, 1.5, 1, 1.5, null, null]);
});
test('a row for each time', () => {
  assert.deepStrictEqual(short(P.read('Plate 1\n\nTime\tT° 600\tA1\tA2\tB1\n0:00:00\t37\t0.1\t0.2\t0.3\n0:10:00\t37\t0.15\t0.25\tOVRFLW\n0:20:00\t37\t0.2\t0.3\t0.5\n\nResults\n')), ['time', 'A1,A2,B1', [0, 0.1667, 0.3333], [0.1, 0.15, 0.2]]);
  const semi = P.read('Time [s];Temp;A01;A02;A03\n0;37,0;0,10;0,20;0,30\n600;37,1;0,11;0,21;0,31\n1200;37,0;0,12;0,22;0,32'); assert.deepStrictEqual(short(semi), ['time', 'A1,A2,A3', [0, 0.1667, 0.3333], [0.1, 0.11, 0.12]], 'semicolons and decimal commas');
  assert.match(P.read('Time,A1,A2,A3\n0,1,1,1\n900,1,1,1\n1800,1,1,1').guessed, /seconds/); assert.match(P.read('A1,A2,A3\n1,2,3\n4,5,6').guessed, /counted/);
});
test('a row for each well', () => {
  assert.deepStrictEqual(short(P.read('Well,Content,0 h,0 h 30 min,1 h\nA01,Sample X1,0.1,0.2,0.4\nA02,Sample X2,0.1,0.2,0.3\nB01,Blank,0.05,0.05,0.05')), ['well', 'A1,A2,B1', [0, 0.5, 1], [0.1, 0.2, 0.4]]);
  assert.deepStrictEqual(short(P.read('Well\tOD600\nA1\t0.5\nA2\t0.6\nH12\t0.7')), ['list', 'A1,A2,H12', null, [0.5]]);
});
test('the plate as it lies, once and for each time', () => {
  const g = (t, k) => `${t}\n<>,1,2,3,4\nA,${k},2,3,4\nB,5,6,7,8\nC,9,10,11,\n`;
  assert.deepStrictEqual(short(P.read(g('Raw data', 1))), ['grid', 'A1,A2,A3,A4,B1,B2,B3,B4,C1,C2,C3', null, [1]]);
  assert.deepStrictEqual(short(P.read(g('Time: 0 min', 1) + g('Time: 30 min', 1.5) + g('Time: 60 min', 2))).slice(2), [[0, 0.5, 1], [1, 1.5, 2]]); assert.match(P.read(g('', 1) + g('', 2)).guessed, /counted/);
});
test('to a sheet: replicate columns, blanks taken off', () => {
  const p = P.read('Time (h),A1,A2,A3,H1,H2\n0,0.2,0.3,0.4,0.1,0.1\n1,0.5,0.6,0.8,0.1,0.2'), map = { A1: 'WT', A2: 'WT', A3: 'KO', H1: 'Blank', H2: 'Blank' };
  assert.deepStrictEqual(P.toRows(p, map), [['Time (h)', 'WT 1', 'WT 2', 'KO', 'Blank 1', 'Blank 2'], ['0', '0.2', '0.3', '0.4', '0.1', '0.1'], ['1', '0.5', '0.6', '0.8', '0.1', '0.2']]);
  assert.deepStrictEqual(P.toRows(p, map, { subtract: true }), [['Time (h)', 'WT 1', 'WT 2', 'KO'], ['0', '0.1', '0.2', '0.3'], ['1', '0.35', '0.45', '0.65']]);
  assert.deepStrictEqual(P.toRows(P.read('Well,OD\nA1,1\nA2,2\nA3,3'), { A1: 'x', A2: 'x', A3: 'y' }), [['x', 'y'], ['1', '3'], ['2', '']]); assert.deepStrictEqual(P.toRows(p, {}), []);
});
test('anything else is refused in words, and quickly', () => {
  for (const t of ['', 'hello', '1,2,3\n4,5,6', '\u0000\u0001\u0002', '{"a":1}', 'x'.repeat(200000), 'a,b\n'.repeat(20000)]) { const t0 = performance.now(); assert.match(P.read(t).error || '', /No wells were found/); quick(t0, 1500); }
  let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, bits = ['A1', 'B2', 'H12', '1', '2', '3', '0.5', 'Time', '0:10:00', ',', ',', ',', '\t', ';', '\n', '\n', 'A', 'B', '"', '<>', ''];
  for (let i = 0; i < 3000; i++) { const r = P.read(Array.from({ length: 60 }, () => bits[Math.floor(rnd() * bits.length)]).join('')); if (!r.error) for (const w of r.wells) assert.strictEqual(r.data[w].length, r.times ? r.times.length : r.data[r.wells[0]].length); }
});
