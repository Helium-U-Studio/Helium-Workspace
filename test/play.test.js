const test = require('node:test');
const assert = require('node:assert');
const Pet = require('../web/pet.js');
const G = require('../web/g2048.js');

test('the character picks a mood from what is going on', () => {
  const base = { now: 1000000, lastTouch: 1000000 - 1000, hour: 14 };
  assert.strictEqual(Pet.mood(base), 'idle');
  assert.strictEqual(Pet.mood({ ...base, held: true, flying: true, dizzyUntil: base.now + 1 }), 'held', 'in the hand beats everything');
  assert.strictEqual(Pet.mood({ ...base, flying: true }), 'flying');
  assert.strictEqual(Pet.mood({ ...base, dizzyUntil: base.now + 1, happyUntil: base.now + 1 }), 'dizzy');
  assert.strictEqual(Pet.mood({ ...base, happyUntil: base.now + 1 }), 'happy');
  assert.strictEqual(Pet.mood({ ...base, happyUntil: base.now }), 'idle', 'happiness wears off');
  assert.strictEqual(Pet.mood({ ...base, music: true }), 'dancing');
  assert.strictEqual(Pet.mood({ ...base, lastTouch: base.now - Pet.BORED_AFTER_MS }), 'bored');
  assert.strictEqual(Pet.mood({ ...base, lastTouch: base.now - Pet.BORED_AFTER_MS, music: true }), 'dancing');
  assert.strictEqual(Pet.mood({ ...base, lastTouch: base.now - Pet.NAP_AFTER_MS, music: true }), 'asleep', 'it sleeps through music');
  assert.strictEqual(Pet.mood({ ...base, lastTouch: base.now - Pet.NAP_AFTER_MS / 3, hour: 23 }), 'asleep', 'sooner late at night');
  assert.strictEqual(Pet.mood({ ...base, lastTouch: base.now - Pet.NAP_AFTER_MS / 3, hour: 4 }), 'asleep');
  assert.strictEqual(Pet.mood({ ...base, lastTouch: base.now - Pet.NAP_AFTER_MS / 3, hour: 5 }), 'bored');
});

test('eyes follow the pointer without leaving the face; wandering stays inside the window', () => {
  assert.deepStrictEqual(Pet.gaze(100, 100, 100, 100), { x: 0, y: 0 });
  const far = Pet.gaze(100, 100, 5000, 100);
  assert.ok(Math.abs(far.x - 1) < 1e-9 && Math.abs(far.y) < 1e-9);
  const near = Pet.gaze(100, 100, 100, 60);
  assert.ok(near.y < 0 && near.y > -0.5 && near.x === 0);
  for (const [px, py] of [[-9999, 9999], [0, 0], [NaN, 3]]) { const g = Pet.gaze(100, 100, px, py); assert.ok(Math.hypot(g.x, g.y) <= 1 + 1e-9); }
  for (const r of [0, 0.3, 0.5, 0.99, 1, 7, -2]) for (const x of [0, 400, 904]) {
    const t = Pet.wanderTarget(x, 1000, 96, r);
    assert.ok(t >= 0 && t <= 904 && Math.abs(t - x) >= 96, `from ${x} with ${r} -> ${t}`);
  }
  assert.strictEqual(Pet.wanderTarget(0, 50, 96, 0.5), 0, 'a window narrower than the character: stay put');
});

const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };
test('2048: tiles slide and merge once per move', () => {
  const b = [2, 2, 4, 0, 2, 2, 2, 2, 4, 0, 0, 4, 0, 0, 0, 0];
  assert.deepStrictEqual(G.move(b, 'left'), { board: [4, 4, 0, 0, 4, 4, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0], gained: 4 + 8 + 8, moved: true });
  assert.deepStrictEqual(G.move(b, 'right').board, [0, 0, 4, 4, 0, 0, 4, 4, 0, 0, 0, 8, 0, 0, 0, 0]);
  assert.deepStrictEqual(G.move(b, 'up').board, [4, 4, 4, 2, 4, 0, 2, 4, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepStrictEqual(G.move(b, 'down').board, [0, 0, 0, 0, 0, 0, 0, 0, 4, 0, 4, 2, 4, 4, 2, 4]);
  assert.deepStrictEqual(G.move([4, 4, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'left').board.slice(0, 4), [8, 8, 0, 0], 'a merged tile does not merge again in the same move');
  const stuck = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
  assert.ok(!G.move(stuck, 'left').moved && !G.canMove(stuck));
  assert.ok(G.canMove([2, 2, ...stuck.slice(2)]));
  assert.ok(!G.move(b, 'sideways').moved);
  assert.deepStrictEqual(b, [2, 2, 4, 0, 2, 2, 2, 2, 4, 0, 0, 4, 0, 0, 0, 0], 'the board passed in is not changed');
});

test('2048: new tiles, winning and checking a saved board', () => {
  const s = G.start(seq(0, 0.5, 0.99, 0.05));
  assert.strictEqual(s.filter(Boolean).length, 2);
  assert.deepStrictEqual([s[0], s[15]], [2, 4], 'first empty cell gets a 2, last gets a 4 (one in ten)');
  const full = new Array(16).fill(2);
  assert.deepStrictEqual(G.addTile(full, seq(0.5)), full, 'a full board gets nothing');
  assert.deepStrictEqual(G.addTile(new Array(16).fill(0), seq(0.9999999, 0.5))[15], 2, 'the random number never points past the end');
  assert.ok(G.won([0, 2048, ...new Array(14).fill(0)]) && !G.won(s));
  assert.ok(G.valid(s) && G.valid(new Array(16).fill(0)));
  for (const bad of [null, [], new Array(15).fill(0), [3, ...new Array(15).fill(0)], [-2, ...new Array(15).fill(0)], [1, ...new Array(15).fill(0)], ['2', ...new Array(15).fill(0)], [2 ** 30, ...new Array(15).fill(0)]]) assert.ok(!G.valid(bad));
});

test('the character has several things to say for each occasion', () => {
  for (const kind of ['pet', 'hover', 'wake', 'thrown', 'wall', 'floor', 'music', 'idle']) {
    const seen = new Set();
    for (let i = 0; i < 100; i++) seen.add(Pet.line(kind, i / 100));
    assert.ok(seen.size >= 3, `${kind} has ${seen.size} lines`);
    assert.ok([...seen].every((t) => typeof t === 'string' && t.length > 0 && t.length <= 30));
    assert.ok(Pet.line(kind, 1) && Pet.line(kind, 5) && Pet.line(kind, -1) && Pet.line(kind, NaN), 'odd numbers still give a line');
  }
  assert.strictEqual(Pet.line('nothing', 0.5), '');
});

test('after an impact it looks shocked, then dizzy, then cross, and a pat makes up', () => {
  const t = 5000000, base = { now: t, lastTouch: t, hour: 12 };
  assert.strictEqual(Pet.mood({ ...base, flying: true, shockUntil: t + 1 }), 'shocked', 'a knock shows even in mid-air');
  assert.strictEqual(Pet.mood({ ...base, held: true, shockUntil: t + 1 }), 'held');
  assert.strictEqual(Pet.mood({ ...base, dizzyUntil: t + 1, crossUntil: t + 9 }), 'dizzy');
  assert.strictEqual(Pet.mood({ ...base, dizzyUntil: t, crossUntil: t + 9, happyUntil: t + 9 }), 'cross', 'sulking outlasts a cheer');
  assert.strictEqual(Pet.mood({ ...base, crossUntil: 0, happyUntil: t + 9 }), 'happy', 'a pat clears it (the page zeroes crossUntil)');
  assert.ok(Pet.SHOCK_MS < Pet.DIZZY_MS && Pet.CROSS_MS > Pet.DIZZY_MS);
  assert.ok(Pet.line('cross', 0.1));
});
