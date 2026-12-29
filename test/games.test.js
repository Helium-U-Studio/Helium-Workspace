const test = require('node:test');
const assert = require('node:assert');
const { mines, snake, memory, shuffle } = require('../web/games.js');

const seeded = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

test('minesweeper: the first cell is always safe, and counts are right', () => {
  for (let seed = 1; seed < 40; seed++) {
    let s = mines.start(9, 9, 10);
    s = mines.reveal(s, 40, seeded(seed));
    assert.ok(!s.over, `seed ${seed}: first click was safe`);
    assert.strictEqual(s.mines.filter(Boolean).length, 10);
    for (const j of [40, ...mines.around(s, 40)]) assert.ok(!s.mines[j], 'no mine next to the first click');
    assert.strictEqual(mines.near(s, 40), 0);
    assert.ok(s.open.filter(Boolean).length > 1, 'a zero opens its neighbours');
    for (let i = 0; i < 81; i++) if (s.open[i]) assert.ok(!s.mines[i], 'nothing opened holds a mine');
  }
  assert.deepStrictEqual(mines.around(mines.start(9, 9), 0).sort((a, b) => a - b), [1, 9, 10]);
  assert.strictEqual(mines.around(mines.start(9, 9), 40).length, 8);
});

test('minesweeper: flags, losing and winning', () => {
  let s = mines.reveal(mines.start(5, 5, 3), 12, seeded(7));
  const mine = s.mines.indexOf(true);
  s = mines.toggleFlag(s, mine);
  assert.strictEqual(mines.flagsLeft(s), 2);
  assert.strictEqual(mines.reveal(s, mine, seeded(1)), s, 'a flagged cell cannot be opened');
  s = mines.toggleFlag(s, mine);
  const lost = mines.reveal(s, mine, seeded(1));
  assert.ok(lost.over && !lost.won);
  assert.strictEqual(mines.reveal(lost, 0, seeded(1)), lost, 'nothing happens after the end');
  let w = s;
  for (let i = 0; i < 25; i++) if (!w.mines[i]) w = mines.reveal(w, i, seeded(1));
  assert.ok(w.won && !w.over);
  assert.strictEqual(mines.start(3, 3, 50).count, 0, 'never more mines than the safe first click allows');
});

test('snake: moves, eats, grows, and ends at walls or itself', () => {
  const rnd = seeded(3);
  let s = snake.start(10, 8, rnd);
  assert.strictEqual(s.body.length, 3);
  assert.ok(!s.body.includes(s.food));
  const head = s.body[0];
  s = { ...s, food: head + 1 };
  s = snake.step(s, rnd);
  assert.strictEqual(s.body[0], head + 1);
  assert.strictEqual(s.body.length, 4, 'eating grows it');
  assert.strictEqual(s.score, 1);
  assert.ok(!s.body.includes(s.food), 'new food never lands on the snake');
  assert.strictEqual(snake.turn(s, 'left').next, 'right', 'turning straight back is ignored');
  assert.strictEqual(snake.turn(s, 'sideways'), s);
  s = { ...s, food: -2 };
  let n = 0;
  while (!s.over && n < 50) { s = snake.step(s, rnd); n++; }
  assert.ok(s.over && n <= 10, `it hits the right wall (${n} steps)`);
  // a tight turn into its own body
  let c = { w: 10, h: 8, body: [44, 43, 42, 41, 51, 52, 53, 54, 55], dir: 'right', next: 'right', food: 0, over: false, score: 0 };
  c = snake.turn(c, 'down'); c = snake.step(c, rnd);
  assert.ok(c.over, 'running into itself ends the game');
  let t = { w: 10, h: 8, body: [44, 43, 42, 41, 51, 52, 53, 54], dir: 'right', next: 'down', food: 0, over: false, score: 0 };
  t = snake.step(t, rnd);
  assert.ok(!t.over, 'moving into the cell the tail is leaving is allowed');
  assert.ok(snake.delay({ score: 0 }) > snake.delay({ score: 30 }) && snake.delay({ score: 999 }) === 70);
});

test('memory: pairs stay up, a wrong pair turns back over, and the game ends', () => {
  const syms = ['A', 'B', 'C', 'D'];
  let s = memory.start(syms, seeded(5));
  assert.strictEqual(s.cards.length, 8);
  assert.deepStrictEqual([...s.cards].sort(), ['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D']);
  const pairOf = (i) => s.cards.findIndex((c, j) => j !== i && c === s.cards[i]);
  const other = s.cards.findIndex((c) => c !== s.cards[0]);
  s = memory.pick(s, 0); s = memory.pick(s, other);
  assert.deepStrictEqual(s.shown, [0, other].sort((a, b) => a - b));
  assert.strictEqual(s.moves, 1);
  s = memory.pick(s, pairOf(0));
  assert.ok(!s.up[other], 'the wrong card turned back');
  assert.ok(s.up[0] === false && s.up[pairOf(0)] === true, 'the first wrong card turned back too; the new pick shows');
  s = memory.pick(s, 0);
  assert.ok(s.done[0] && s.done[pairOf(0)], 'a matching pair stays up');
  assert.strictEqual(memory.pick(s, 0), s, 'a finished card ignores clicks');
  for (let i = 0; i < 8; i++) if (!s.done[i]) { s = memory.pick(s, i); s = memory.pick(s, pairOf(i)); }
  assert.ok(memory.won(s));
  assert.strictEqual(shuffle([1, 2, 3], seeded(1)).length, 3);
});

test('snake: a turn that comes just after a step still counts for it', () => {
  const S = snake, zero = () => 0, was = { ...S.start(16, 12, zero), food: 0 }, now = S.step(was, zero);
  const up = S.late(was, now, 'up', zero); assert.equal(up.dir, 'up'); assert.equal(up.body[0], was.body[0] - 16); assert.equal(up.body.length, was.body.length); assert.deepEqual(up, S.step(S.turn(was, 'up'), zero), 'the same as pressing in time');
  assert.equal(S.late(was, now, 'right', zero), null, 'no turn'); assert.equal(S.late(was, now, 'left', zero), null, 'straight back'); assert.equal(S.late(was, now, 'nowhere', zero), null);
  assert.equal(S.late(was, S.step(S.turn(was, 'up'), zero), 'left', zero), null, 'the step had already turned');
  const ate = { ...was, food: was.body[0] + 1 }; assert.equal(S.late(ate, S.step(ate, zero), 'up', zero), null, 'what is eaten stays eaten');
  const top = { ...was, body: [3, 2, 1] }; assert.equal(S.late(top, S.step(top, zero), 'up', zero), null, 'never into a wall');
  const eats = { ...was, food: was.body[0] - 16 }; assert.equal(S.late(eats, S.step(eats, zero), 'up', zero).score, 1);
});
