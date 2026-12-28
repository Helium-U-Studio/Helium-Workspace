const test = require('node:test');
const assert = require('node:assert');
const quick = require('./quick.js');
const { reversi, draughts, picture } = require('../web/games4.js');

const seeded = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

test('reversi: the opening, turning over, passing, the end', () => {
  let s = reversi.start(); assert.deepStrictEqual(reversi.moves(s.b, 1), [19, 26, 37, 44]);
  assert.strictEqual(reversi.play(s, 0), s, 'not a move'); s = reversi.play(s, 19); assert.deepStrictEqual([s.n[1], s.n[2], s.turn, s.flipped.join()], [4, 1, 2, '27']);
  // the known number of games after 1 to 5 moves
  const count = (t, d) => (d ? reversi.moves(t.b, t.turn).reduce((n, i) => n + count(reversi.play(t, i), d - 1), 0) : 1); assert.deepStrictEqual([1, 2, 3, 4, 5].map((d) => count(reversi.start(), d)), [4, 12, 56, 244, 1396]);
  // white has no move and black has: black goes again
  const b = Array(64).fill(0); b[0] = 1; b[1] = 2; b[8] = 0; b[63] = 1; b[62] = 2; const p = reversi.play({ ...reversi.start(), b, turn: 1 }, 2); assert.ok(p.passed && p.turn === 1 && !p.over); assert.ok(reversi.play(p, 61).over);
});

test('reversi: the good player beats the easy one', () => {
  let won = 0; for (let g = 0; g < 6; g++) { const rnd = seeded(g + 1), good = g % 2 ? 1 : 2; let s = reversi.start(); while (!s.over) { let looked = 0; s = reversi.play(s, reversi.best(s, s.turn === good ? 'good' : 'easy', rnd, () => looked++, 1500)); } if (s.n[good] > s.n[3 - good]) won++; } assert.ok(won >= 5, `${won} of 6`);
});

test('draughts: moves, captures that must be made and gone on with, kings', () => {
  const s = draughts.start(); assert.strictEqual(s.b.filter((x) => x === 1).length, 12); assert.strictEqual(draughts.moves(s.b, 1).length, 7);
  const count = (t, d) => (d ? draughts.moves(t.b, t.turn).reduce((n, m) => n + count(draughts.play(t, m), d - 1), 0) : 1); assert.deepStrictEqual([1, 2, 3, 4, 5, 6].map((d) => count(draughts.start(), d)), [7, 49, 302, 1469, 7361, 36768]); // the known numbers
  const at = (x, y) => y * 8 + x, b = Array(64).fill(0); b[at(1, 6)] = 1; b[at(2, 5)] = -1; b[at(4, 3)] = -1; b[at(6, 7)] = 1;
  const m = draughts.moves(b, 1); assert.strictEqual(m.length, 1); assert.deepStrictEqual(m[0].path, [at(1, 6), at(3, 4), at(5, 2)]); const t = draughts.play({ ...s, b }, m[0]); assert.ok(t.over && t.won === 1);
  const c = Array(64).fill(0); c[at(1, 2)] = 1; c[at(2, 1)] = -1; c[at(4, 1)] = -1; const k = draughts.moves(c, 1); assert.deepStrictEqual(k[0].path, [at(1, 2), at(3, 0)], 'a new king stops'); assert.ok(draughts.play({ ...s, b: c }, k[0]).crowned);
});

test('draughts: the good player beats the easy one; kings alone end in a draw', () => {
  let score = 0; for (let g = 0; g < 4; g++) { const rnd = seeded(g + 3), good = g % 2 ? 1 : -1; let s = draughts.start(), n = 0; while (!s.over && n++ < 300) { let looked = 0; s = draughts.play(s, draughts.best(s, s.turn === good ? 'good' : 'easy', rnd, () => looked++, 3000)); /* counted, not timed: a busy computer plays no worse here */ } score += s.won === good ? 1 : s.won ? -1 : 0; } assert.ok(score >= 3, `${score} of 4`);
  const b = Array(64).fill(0); b[1] = -2; b[62] = 2; let s = { ...draughts.start(), b }; for (let i = 0; i < 200 && !s.over; i++) { const all = draughts.moves(s.b, s.turn); s = draughts.play(s, all.find((m) => draughts.moves(draughts.play(s, m).b, -s.turn).every((x) => !x.took.length)) || all[0]); } assert.ok(s.over);
});

test('picture logic: a line is worked out like by hand, and compared with trying everything', () => {
  assert.deepStrictEqual(picture.solveLine([-1, -1, -1, -1, -1], [3]), [-1, -1, 1, -1, -1]); assert.deepStrictEqual(picture.solveLine([-1, -1, -1, -1, -1], [2, 2]), [1, 1, 0, 1, 1]); assert.deepStrictEqual(picture.solveLine([-1, -1], [0]), [0, 0]); assert.strictEqual(picture.solveLine([0, 0, -1], [2]), null);
  const rnd = seeded(7); for (let t = 0; t < 1500; t++) {
    const n = 1 + Math.floor(rnd() * 9), real = Array.from({ length: n }, () => (rnd() < 0.55 ? 1 : 0)), clue = picture.runs(real), line = real.map((v) => (rnd() < 0.35 ? v : -1)), all = [];
    for (let m = 0; m < 1 << n; m++) { const x = Array.from({ length: n }, (_, i) => (m >> i) & 1); if (picture.runs(x).join() === clue.join() && x.every((v, i) => line[i] === -1 || line[i] === v)) all.push(x); }
    assert.deepStrictEqual(picture.solveLine(line, clue), line.map((_, i) => (all.every((x) => x[i] === all[0][i]) ? all[0][i] : -1)), `${line} ${clue}`);
  }
});

test('picture logic: every puzzle can be solved by its lines, in every size, quickly', () => {
  for (const n of picture.SIZES) for (let seed = 1; seed <= 12; seed++) { const t = performance.now(), p = picture.make(n, seeded(seed * 31)); quick(t, 1500, `${n}`); assert.deepStrictEqual(picture.solve(p, n), p.cells); assert.ok(picture.done(p, p.cells) && !picture.done(p, p.cells.map((v, i) => (i ? v : 1 - v)))); assert.ok(p.rows.concat(p.cols).reduce((k, r) => k + r.length, 0) >= n * 2.4, 'more than a frame'); }
});
