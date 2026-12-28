const test = require('node:test');
const assert = require('node:assert');
const quick = require('./quick.js');
const { sudoku, blocks, four, words, spot } = require('../web/games2.js');

const seeded = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

test('sudoku: a full board is valid, every puzzle has one solution and the right number of givens', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const full = sudoku.fill(seeded(seed));
    assert.ok(sudoku.solved(full), `seed ${seed}: full board valid`);
    for (const level of sudoku.LEVELS) {
      const t = performance.now();
      const p = sudoku.make(level, seeded(seed * 7));
      assert.strictEqual(sudoku.count(p.puzzle, 2), 1, `seed ${seed} ${level}: unique`);
      const givens = p.puzzle.filter(Boolean).length;
      assert.ok(givens >= ({ easy: 40, medium: 32, hard: 26 }[level] || 22), `${level}: ${givens} givens`);
      assert.ok(p.puzzle.every((v, i) => !v || v === p.solution[i]), 'givens match the solution');
      assert.strictEqual(sudoku.grade(p.puzzle), { easy: 1, medium: 1, hard: 1, expert: 2, master: 3, extreme: 4 }[level], `seed ${seed} ${level}: the thinking it needs`);
      quick(t, 3000, level);
    }
  }
});

test('sudoku: grades known puzzles, and counts solutions right', () => {
  const read = (s) => [...s].map(Number);
  assert.strictEqual(sudoku.grade(read('530070000600195000098000060800060003400803001700020006060000280000419005000080079')), 1); // one step at a time
  assert.strictEqual(sudoku.grade(read('100000569492056108056109240009640801064010000218035604040500016905061402621000005')), 3); // an X-wing
  assert.strictEqual(sudoku.grade(read('005300000800000020070010500400005300010070006003200080060500009004000030000009700')), 4); // more than patterns
  assert.strictEqual(sudoku.count(Array(81).fill(0), 5), 5); // an empty board has any number of them
  const b = sudoku.fill(seeded(4)), two = [...b]; two[0] = two[1]; assert.strictEqual(sudoku.count(b, 2), 1); assert.strictEqual(sudoku.count(two, 2), 0);
  assert.deepStrictEqual(sudoku.LEVELS, ['easy', 'medium', 'hard', 'expert', 'master', 'extreme']); assert.strictEqual(sudoku.make('nonsense', seeded(2)).level, 'easy');
});

test('sudoku: clashes find repeats in rows, columns and boxes', () => {
  const b = Array(81).fill(0);
  b[0] = 5; b[8] = 5; // same row
  b[80] = 3; b[71] = 3; // same column
  b[30] = 7; b[40] = 7; // same box (rows 3-4, columns 3-4)
  assert.deepStrictEqual([...sudoku.clashes(b)].sort((x, y) => x - y), [0, 8, 30, 40, 71, 80]);
  assert.ok(!sudoku.solved(b));
});

test('blocks: pieces move, turn against walls, land, and full rows clear with points', () => {
  let s = blocks.start(seeded(3));
  assert.ok(!s.over && s.piece && blocks.TYPES.includes(s.next));
  for (let i = 0; i < 20; i++) s = blocks.move(s, -1);
  assert.ok(blocks.cellsOf(s.piece).every(([x]) => x >= 0), 'stops at the left wall');
  const r0 = s.piece.r;
  s = blocks.rotate(s);
  assert.ok(blocks.fits(s, s.piece), 'a turn at the wall still fits');
  assert.ok(s.piece.t === 'O' || s.piece.r !== r0);
  // a row with one gap, then an I piece standing in the gap clears it
  let t = blocks.start(seeded(9));
  const cells = Array(200).fill(0);
  for (let x = 0; x < 10; x++) if (x !== 4) cells[19 * 10 + x] = 2;
  t = { ...t, cells, piece: { t: 'I', r: 1, x: 2, y: 10 } };
  assert.deepStrictEqual(blocks.cellsOf(t.piece).map(([x]) => x), [4, 4, 4, 4]);
  t = blocks.drop(t, seeded(1));
  assert.strictEqual(t.lines, 1);
  assert.ok(t.score >= 100);
  assert.strictEqual(t.cells.slice(190).filter(Boolean).length, 1, 'only the I piece is left in the bottom row');
  // stacking to the top ends the game
  let u = blocks.start(seeded(5));
  for (let i = 0; i < 60 && !u.over; i++) u = blocks.drop(u, seeded(i + 2));
  assert.ok(u.over);
  assert.ok(blocks.delay({ lines: 0 }) > blocks.delay({ lines: 50 }));
});

test('four in a row: dropping, winning lines, a full board, and the computer blocks and wins', () => {
  let s = four.start(1);
  for (const c of [0, 1, 0, 1, 0, 1]) s = four.play(s, c);
  assert.strictEqual(s.win, null);
  s = four.play(s, 0);
  assert.strictEqual(s.win.who, 1);
  assert.strictEqual(s.win.cells.length, 4);
  // a diagonal
  let d = four.start(1);
  for (const c of [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]) d = four.play(d, c);
  assert.strictEqual(d.win && d.win.who, 1, 'diagonal win');
  // the computer (2) takes a winning move, and blocks one
  let w = four.start(2);
  for (const c of [4, 0, 4, 1, 4]) w = four.play(w, c);
  assert.strictEqual(w.turn, 1);
  w = four.play(w, 6);
  assert.strictEqual(four.best(w, 4, seeded(1)), 4, 'computer completes its column');
  let b = four.start(1);
  for (const c of [0, 6, 1, 6, 2]) b = four.play(b, c);
  assert.strictEqual(four.best(b, 4, seeded(1)), 3, 'computer blocks three in a row');
  // a full column refuses more
  let f = four.start(1);
  for (let i = 0; i < 6; i++) f = four.play(f, 5);
  assert.ok(!four.open(f, 5));
  assert.strictEqual(four.play(f, 5), f);
});

test('words: marks handle repeated letters, and a game ends after six guesses or a win', () => {
  assert.deepStrictEqual(words.mark('apple', 'apple'), ['hit', 'hit', 'hit', 'hit', 'hit']);
  assert.deepStrictEqual(words.mark('lemon', 'melon'), ['near', 'hit', 'near', 'hit', 'hit']);
  assert.deepStrictEqual(words.mark('eerie', 'there'), ['near', 'miss', 'near', 'miss', 'hit'], 'only as many e as the answer has: the last e is placed, one more is near, the third misses');
  assert.deepStrictEqual(words.mark('aaaaa', 'abbey'), ['hit', 'miss', 'miss', 'miss', 'miss']);
  assert.ok(words.WORDS.length > 400 && words.WORDS.every((x) => /^[a-z]{5}$/.test(x)));
  let s = { ...words.start(seeded(2)), answer: 'crane' };
  s = words.guess(s, 'NO');
  assert.strictEqual(s.guesses.length, 0, 'not five letters');
  for (const g of ['apple', 'brick', 'stone', 'pilot', 'quiet']) s = words.guess(s, g);
  assert.ok(!s.done);
  s = words.guess(s, 'zebra');
  assert.ok(s.done && !s.won);
  let t = { ...words.start(seeded(4)), answer: 'crane' };
  t = words.guess(t, 'crate');
  assert.strictEqual(words.keys(t).c, 'hit');
  assert.strictEqual(words.keys(t).t, 'miss');
  t = words.guess(t, 'crane');
  assert.ok(t.done && t.won);
});

test('spot it: rounds grow harder, and the odd tile always differs', () => {
  const a = spot.round(0, seeded(1)), b = spot.round(14, seeded(1));
  assert.ok(b.n > a.n && b.diff < a.diff);
  for (let level = 0; level < 30; level++) {
    const r = spot.round(level, seeded(level + 3));
    assert.ok(r.odd >= 0 && r.odd < r.n * r.n);
    assert.ok(r.diff >= 3);
    const c = spot.colours(r);
    assert.notStrictEqual(c.base, c.odd);
  }
});
