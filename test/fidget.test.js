const test = require('node:test');
const assert = require('node:assert');
const F = require('../web/fidget.js');

test('a flicked spinner slows down and stops, and never exceeds its top speed', () => {
  let s = { angle: 350, speed: 99999 };
  s = F.spinStep(s, 1 / 60);
  assert.ok(s.speed <= F.SPIN_MAX && s.speed > 0);
  assert.ok(s.angle >= 0 && s.angle < 360);
  let frames = 0, last = s.speed;
  while (s.speed !== 0 && frames < 60 * 120) { s = F.spinStep(s, 1 / 60); assert.ok(Math.abs(s.speed) <= Math.abs(last)); last = s.speed; frames++; }
  assert.strictEqual(s.speed, 0, 'comes to rest');
  assert.ok(frames > 60 && frames < 60 * 60, `spins for a while, not for ever (${frames} frames)`);
  const back = F.spinStep({ angle: 5, speed: -720 }, 1 / 60);
  assert.ok(back.angle > 300 && back.speed < 0, 'spins the other way and wraps round');
  assert.deepStrictEqual(F.spinStep({ angle: NaN, speed: Infinity }, NaN), { angle: 0, speed: 0 });
});

test('a thrown ball stays in the box, loses energy and comes to rest on the floor', () => {
  const box = { w: 300, h: 180 }, r = 14;
  let b = { x: 150, y: 60, vx: 99999, vy: -99999 };
  let frames = 0, peak = Infinity;
  while (!b.rest && frames < 60 * 60) {
    b = F.ballStep(b, 1 / 60, box, r);
    assert.ok(b.x >= r && b.x <= box.w - r && b.y >= r && b.y <= box.h - r, `inside at frame ${frames}: ${b.x}, ${b.y}`);
    assert.ok(Math.abs(b.vx) <= F.BALL_MAX);
    frames++;
  }
  assert.ok(b.rest && b.vx === 0 && b.vy === 0 && b.y === box.h - r, `rests on the floor after ${frames} frames`);
  assert.ok(frames > 30, 'it bounces for a while first');
  // each bounce is lower than the one before
  b = { x: 150, y: 20, vx: 0, vy: 0 };
  let top = box.h, rising = false, tops = [];
  for (let i = 0; i < 60 * 20 && !b.rest; i++) {
    const n = F.ballStep(b, 1 / 60, box, r);
    if (n.vy < 0) { rising = true; top = Math.min(top, n.y); } else if (rising) { tops.push(top); top = box.h; rising = false; }
    b = n;
  }
  assert.ok(tops.length >= 3, `several bounces (${tops.length})`);
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] >= tops[i - 1] - 0.01, 'bounces get lower');
  assert.ok(peak === Infinity);
  // a late frame cannot throw the ball through a wall, and odd input is harmless
  const late = F.ballStep({ x: 150, y: 90, vx: 3000, vy: 3000 }, 5, box, r);
  assert.ok(late.x <= box.w - r && late.y <= box.h - r);
  const odd = F.ballStep({ x: NaN, y: NaN, vx: NaN, vy: NaN }, 1 / 60, { w: 10, h: 10 }, 14);
  assert.ok(Number.isFinite(odd.x) && Number.isFinite(odd.y));
});

test('a soft toy bounces less than a ball, and knocks are reported', () => {
  const box = { w: 400, h: 400 }, r = 20;
  const drop = (bounce) => { let b = { x: 200, y: 30, vx: 0, vy: 0 }, n = 0, hits = []; while (!b.rest && n < 60 * 30) { b = F.ballStep(b, 1 / 60, box, r, bounce); if (b.hit) hits.push(b.hit); n++; } return { n, hits }; };
  const ball = drop(undefined), soft = drop(0.4);
  assert.ok(soft.n < ball.n && soft.hits.length < ball.hits.length, `soft ${soft.n} frames, ball ${ball.n}`);
  assert.ok(soft.hits[0] > 1000 && soft.hits.every((h, i) => i === 0 || h < soft.hits[i - 1]), 'the first knock is the hardest');
  assert.strictEqual(F.ballStep({ x: 200, y: 200, vx: 0, vy: 0 }, 1 / 60, box, r).hit, 0, 'no knock in mid-air');
  assert.ok(F.ballStep({ x: 395, y: 200, vx: 900, vy: 0 }, 1 / 60, box, r).hit > 800, 'walls count too');
});

test('a spring jiggles, dies away and stays stable on a late frame', () => {
  let s = { p: 0, v: 3 }, peak = 0, crossings = 0, last = 0, n = 0;
  while ((s.p !== 0 || s.v !== 0) && n < 60 * 20) { s = F.springStep(s, 1 / 60, 220, 9); peak = Math.max(peak, Math.abs(s.p)); if (last && Math.sign(s.p) !== Math.sign(last) && s.p !== 0) crossings++; last = s.p || last; n++; }
  assert.deepStrictEqual(s, { p: 0, v: 0 }, 'comes to rest exactly');
  assert.ok(peak > 0.1 && peak < 0.3, `a visible but small wobble (${peak.toFixed(3)})`);
  assert.ok(crossings >= 3, `it overshoots a few times (${crossings})`);
  assert.ok(n < 60 * 4, `and is over within a few seconds (${n} frames)`);
  const late = F.springStep({ p: 0.2, v: 0 }, 10, 5000, 2);
  assert.ok(Math.abs(late.p) <= 0.2 + 1e-9, 'a very stiff spring and a very late frame do not blow up');
  assert.deepStrictEqual(F.springStep({ p: NaN, v: Infinity }, NaN, 200, 9), { p: 0, v: 0 });
});
