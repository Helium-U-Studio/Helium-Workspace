// The physics behind the fidget toys: a spinner that slows down and a ball that bounces in a
// box. Pure functions of (state, seconds), so they can be unit-tested and never read a clock.
(function (root) {
  'use strict';

  const SPIN_DRAG = 0.55; // share of the speed lost each second (air)
  const SPIN_STOP = 6; // degrees per second below which the spinner is at rest
  const SPIN_MAX = 2880; // degrees per second: eight turns a second, however hard it is flicked
  const GRAVITY = 1800; // pixels per second squared
  const BOUNCE = 0.72; // share of the speed kept after hitting a wall
  const ROLL_DRAG = 1.6; // share of sideways speed lost each second while on the floor
  const BALL_REST = 14; // pixels per second below which a ball on the floor stops
  const BALL_MAX = 3000; // pixels per second: a throw is capped so the ball cannot tunnel
  const STEP_MAX = 1 / 30; // a late frame is treated as at most this long

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const finite = (v) => (Number.isFinite(v) ? v : 0);

  // { angle (degrees), speed (degrees/second) } -> the same, `dt` seconds later
  function spinStep(s, dt, drag = SPIN_DRAG) {
    const t = clamp(finite(dt), 0, STEP_MAX);
    let speed = clamp(finite(s.speed), -SPIN_MAX, SPIN_MAX) * Math.pow(1 - clamp(drag, 0, 0.99), t);
    if (Math.abs(speed) < SPIN_STOP) speed = 0;
    return { angle: (((finite(s.angle) + speed * t) % 360) + 360) % 360, speed };
  }

  // { x, y (centre), vx, vy } in a box { w, h } with a ball of radius r -> `dt` seconds later.
  // `rest` is true once the ball lies still on the floor.
  // `bounce` (0..1) is how lively the thing is: a rubber ball keeps most of its speed, a soft toy little.
  function ballStep(b, dt, box, r, bounce = BOUNCE) {
    const keep = clamp(finite(bounce), 0, 0.95);
    const t = clamp(finite(dt), 0, STEP_MAX);
    const maxX = Math.max(r, box.w - r), maxY = Math.max(r, box.h - r);
    let vx = clamp(finite(b.vx), -BALL_MAX, BALL_MAX), vy = clamp(finite(b.vy), -BALL_MAX, BALL_MAX) + GRAVITY * t;
    let x = finite(b.x) + vx * t, y = finite(b.y) + vy * t;
    let hit = 0; // the speed of the hardest knock this step, for anything that wants to react to it
    if (x < r) { x = r; hit = Math.abs(vx); vx = Math.abs(vx) * keep; } else if (x > maxX) { x = maxX; hit = Math.abs(vx); vx = -Math.abs(vx) * keep; }
    if (y < r) { y = r; hit = Math.max(hit, Math.abs(vy)); vy = Math.abs(vy) * keep; }
    let rest = false;
    if (y >= maxY) {
      y = maxY;
      if (Math.abs(vy) > GRAVITY * t * 2 + BALL_REST) hit = Math.max(hit, Math.abs(vy));
      vy = -Math.abs(vy) * keep;
      if (Math.abs(vy) < GRAVITY * t * 2 + BALL_REST) vy = 0; // too slow to leave the floor again
      vx *= Math.pow(1 - clamp(ROLL_DRAG / 2, 0, 0.99), t * 2);
      if (vy === 0 && Math.abs(vx) < BALL_REST) { vx = 0; rest = true; }
    }
    return { x, y, vx, vy, rest, hit };
  }

  // A damped spring pulling `p` back to 0: the jiggle of a soft body after a knock, or the
  // swing of something dangling from a hand. { p, v } -> the same, `dt` seconds later.
  // Stepped in slices of at most 1/120 s so stiff springs stay stable on a late frame.
  function springStep(s, dt, stiffness, damping) {
    let p = finite(s.p), v = finite(s.v), left = clamp(finite(dt), 0, STEP_MAX);
    while (left > 1e-9) {
      const h = Math.min(left, 1 / 120);
      v += (-stiffness * p - damping * v) * h;
      p += v * h;
      left -= h;
    }
    if (Math.abs(p) < 0.0005 && Math.abs(v) < 0.005) return { p: 0, v: 0 };
    return { p, v };
  }

  const api = { spinStep, ballStep, springStep, SPIN_MAX, BALL_MAX, STEP_MAX };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Fidget = api;
})(typeof self !== 'undefined' ? self : this);
