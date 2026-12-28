// The games that run by the clock (web/arcade.js), played without a screen.
const test = require('node:test');
const assert = require('node:assert');
const A = require('../web/arcade.js');

const seeded = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const sound = (v, path = 's') => { if (typeof v === 'number') assert.ok(!Number.isNaN(v), path); else if (v && typeof v === 'object') for (const k of Object.keys(v)) sound(v[k], `${path}.${k}`); };
const DT = 1 / 60;

test('bricks: played well, the walls come down one after another; nothing leaves the field', () => {
  const rnd = seeded(5), s = A.bricks.start(), seen = new Set(); let steps = 0;
  while (steps++ < 60 * 60 * 14 && s.level < 4 && !s.over) {
    const low = s.balls.reduce((a, b) => (b.vy > 0 && b.y > a.y ? b : a), { y: -1, x: s.pad.x }), ev = A.bricks.step(s, { x: low.x + Math.sin(steps / 7) * 16, tap: s.held }, DT * (0.4 + rnd()), rnd);
    for (const e of ev) seen.add(e[0]);
    for (const b of s.balls) assert.ok(b.x >= 0 && b.x <= A.bricks.W && b.y >= 0 && b.y < A.bricks.H + 40, `${b.x},${b.y}`);
  }
  assert.ok(s.level >= 3, `level ${s.level} after ${steps} steps, ${s.bricks.length} left, lives ${s.lives}`); assert.ok(['serve', 'pad', 'wall', 'brick', 'tough', 'level', 'take'].every((k) => seen.has(k)), [...seen].join()); sound(s);
});

test('bricks: the ball never goes through a brick, however fast; without a paddle it ends', () => {
  const s = A.bricks.start(); s.held = false; s.balls = [{ x: 160, y: 200, vx: 0, vy: -A.bricks.FASTEST * 3 }]; const n = s.bricks.length;
  for (let i = 0; i < 20 && s.bricks.length === n; i++) A.bricks.step(s, {}, 1, () => 0.9); // a long stop of the computer counts as one step
  assert.strictEqual(s.bricks.length, n - 1); assert.ok(s.balls[0].vy > 0 && s.balls[0].y > 80);
  let over = 0; for (let i = 0; i < 60 * 200 && !s.over; i++) if (A.bricks.step(s, { x: 0, tap: s.held }, DT, seeded(3)).some((e) => e[0] === 'over')) over++;
  assert.ok(s.over && over === 1 && s.lives === 0); assert.deepStrictEqual(A.bricks.step(s, {}, DT, Math.random), []);
  for (let l = 1; l <= A.bricks.WALLS * 2; l++) assert.ok(A.bricks.wall(l).every((k) => k.x >= 0 && k.x + A.bricks.BW <= A.bricks.W + 0.01), `wall ${l}`);
});

test('rocks: a rock breaks in two, a wave ends, a crash costs a ship, and there is time to breathe', () => {
  const rnd = seeded(9), s = A.rocks.start(rnd); assert.strictEqual(s.rocks.length, 3); assert.ok(s.rocks.every((r) => Math.hypot(r.x - s.ship.x, r.y - s.ship.y) > 90));
  s.rocks = [{ ...A.rocks.rock(3, 0, 0, 1, rnd), x: s.ship.x, y: s.ship.y - 60, vx: 0, vy: 0 }]; let ev = [];
  for (let i = 0; i < 40 && s.rocks.length === 1; i++) ev.push(...A.rocks.step(s, { tap: i === 0 }, DT, rnd));
  assert.strictEqual(s.rocks.length, 2); assert.ok(s.rocks.every((r) => r.size === 2) && s.score === 20 && ev.some((e) => e[0] === 'shot'));
  s.rocks = [{ ...A.rocks.rock(1, 0, 0, 1, rnd), x: s.ship.x, y: s.ship.y, vx: 0, vy: 0 }]; assert.ok(s.safe > 0); A.rocks.step(s, {}, DT, rnd); assert.strictEqual(s.lives, 3, 'safe at first');
  s.safe = 0; ev = A.rocks.step(s, {}, DT, rnd); assert.ok(ev.some((e) => e[0] === 'crash') && s.lives === 2 && s.gone > 0);
  assert.ok(ev.some((e) => e[0] === 'level') && s.level === 2, 'the last rock went with it');
  // an hour of random keys
  for (let i = 0; i < 60 * 600; i++) { if (s.over) Object.assign(s, A.rocks.start(rnd)); A.rocks.step(s, { left: rnd() < 0.3, right: rnd() < 0.3, up: rnd() < 0.4, fire: rnd() < 0.6 }, DT, rnd); assert.ok(Math.hypot(s.ship.vx, s.ship.vy) <= A.rocks.FASTEST + 1 && s.shots.length <= A.rocks.SHOTS); }
  sound(s);
});

test('rally: whoever is always there wins, the computer is better at each level, and two can play', () => {
  const game = (level, off, seed) => { const rnd = seeded(seed), s = A.rally.start(rnd, level); let n = 0; while (!s.over && n++ < 60 * 1200) { const b = s.ball, to = b.vx < 0 ? A.rally.meets(b, A.rally.IN) : A.rally.H / 2; A.rally.step(s, { y: to + Math.sin(n * 0.37 + seed) * off }, DT, rnd); assert.ok(b.y >= 0 && b.y <= A.rally.H); } return s; };
  assert.strictEqual(game('easy', 12, 2).won, 1);
  const against = (level) => [1, 2, 3, 4, 5, 6].map((x) => { const s = game(level, 33, x * 7); return s.a - s.b; }).reduce((a, b) => a + b, 0), e = against('easy'), g = against('good'), h = against('hard'); assert.ok(e > g && g > h, `${e} ${g} ${h}`);
  const rnd = seeded(1), s = A.rally.start(rnd, 'two'); for (let i = 0; i < 60 * 30; i++) A.rally.step(s, { up: true, up2: true }, DT, rnd); assert.ok(s.l === A.rally.BAT_H / 2 && s.r === A.rally.BAT_H / 2 && s.a + s.b > 0);
  assert.ok(Math.abs(A.rally.meets({ x: 100, y: 200, vx: 100, vy: 100 }, 200) - (2 * (A.rally.H - A.rally.R) - 300)) < 1e-9, 'off the wall');
});

test('climb: there is always a ledge within one jump, and it ends with a fall', () => {
  const jump = (A.climb.JUMP ** 2) / (2 * A.climb.G);
  for (let seed = 1; seed < 20; seed++) {
    const rnd = seeded(seed), s = A.climb.start(rnd), at = []; for (let i = 0; i < 400; i++) { s.cam -= 60; A.climb.grow(s, rnd); } for (const l of s.ledges) if (l.kind !== 'weak') at.push(l.y); at.sort((a, b) => b - a);
    const all = s.ledges.map((l) => l.y).sort((a, b) => b - a); for (let i = 1; i < all.length; i++) assert.ok(all[i - 1] - all[i] < jump - 4, `seed ${seed}: ${all[i - 1] - all[i]} of ${jump}`);
    assert.ok(new Set(s.ledges.map((l) => l.kind)).size === 4);
  }
  // steered to the next ledge above, it gets somewhere; left alone, it ends
  const rnd = seeded(4), s = A.climb.start(rnd); let n = 0; while (!s.over && n++ < 60 * 90) { const top = s.y + A.climb.R - (s.vy < 0 ? s.vy ** 2 / (2 * A.climb.G) : 0) + 6, t = s.ledges.filter((l) => !l.gone && l.y > top).sort((a, b) => a.y - b.y)[0]; A.climb.step(s, { x: t ? t.x + A.climb.LEDGE / 2 : s.x }, DT, rnd); } assert.ok(s.score > 150, `${s.score}`); sound(s);
  const f = A.climb.start(seeded(2)); f.ledges = []; f.next = -1e9; let ends = 0; for (let i = 0; i < 600; i++) ends += A.climb.step(f, {}, DT, rnd).filter((e) => e[0] === 'over').length; assert.ok(f.over && ends === 1);
});
