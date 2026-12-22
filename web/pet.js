// What the desktop character feels like doing. Pure: given what has happened and the time,
// it answers with a mood, so the behaviour can be unit-tested without a page or a clock.
(function (root) {
  'use strict';

  const NAP_AFTER_MS = 90 * 1000; // left alone this long, it dozes off
  const BORED_AFTER_MS = 25 * 1000; // left alone this long, it may wander
  const HAPPY_MS = 2500; // how long being petted or praised shows
  const DIZZY_MS = 1800; // how long a hard landing shows
  const SHOCK_MS = 650; // how long the wide-eyed look after an impact lasts
  const CROSS_MS = 3500; // how long it sulks once the dizziness passes
  const DIZZY_SPEED = 1400; // pixels per second at landing that makes it dizzy
  const LATE_FROM = 23, LATE_UNTIL = 5; // hours of the night when it gets sleepy sooner

  // ctx: { now, lastTouch, happyUntil, dizzyUntil, held, flying, music, hour }
  function mood(ctx) {
    if (ctx.held) return 'held';
    if (ctx.now < (ctx.shockUntil || 0)) return 'shocked'; // the instant after hitting something
    if (ctx.flying) return 'flying';
    if (ctx.now < (ctx.dizzyUntil || 0)) return 'dizzy';
    if (ctx.now < (ctx.crossUntil || 0)) return 'cross'; // sulking after a rough landing
    if (ctx.now < (ctx.happyUntil || 0)) return 'happy';
    const alone = ctx.now - (ctx.lastTouch || 0);
    const late = ctx.hour >= LATE_FROM || ctx.hour < LATE_UNTIL;
    if (alone >= (late ? NAP_AFTER_MS / 3 : NAP_AFTER_MS)) return 'asleep';
    if (ctx.music) return 'dancing';
    if (alone >= BORED_AFTER_MS) return 'bored';
    return 'idle';
  }
  // Where the pupils sit, as a fraction (-1..1) of their travel, for a pointer at (px, py)
  // seen from the face centre (cx, cy). Far-away pointers do not pull harder than near ones.
  function gaze(cx, cy, px, py) {
    const dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy);
    if (!Number.isFinite(d) || d < 1) return { x: 0, y: 0 };
    const pull = Math.min(1, d / 160);
    return { x: (dx / d) * pull, y: (dy / d) * pull };
  }
  // A place to wander to along the floor: somewhere else, inside the window. `r` is 0..1.
  function wanderTarget(x, width, size, r) {
    const max = Math.max(0, width - size);
    const t = Math.round(Math.max(0, Math.min(1, r)) * max);
    return Math.abs(t - x) < size ? Math.max(0, Math.min(max, x < max / 2 ? x + size * 2 : x - size * 2)) : t;
  }

  // Things it says. Short, friendly, and never about the person's data.
  const LINES = {
    pet: ['♥', 'Hehe', 'That tickles!', 'Again!', 'Aww'],
    hover: ['Hm?', 'Hi!', 'Oh, hello', 'Need me?', '…?'],
    wake: ['Mm… I was dreaming', 'Huh? I’m up!', '*yawn*'],
    thrown: ['Wheee!', 'Whoa!', 'Not agaaain!', 'I can fly!'],
    wall: ['Oof!', 'Ow!', 'Bonk.', 'I’m okay!'],
    cross: ['Hmph!', 'Rude.', 'Gentler, please!', 'I felt that.'],
    floor: ['Oof.', 'Landed!', 'Ta-da!', 'Soft landing… ish'],
    music: ['I like this one', '♪ ♫', 'Turn it up?', 'La la la'],
    idle: ['Sip of water?', 'Stretch your shoulders', 'You’re doing fine', 'What are we working on?', 'Nice and steady', 'Blink. Your eyes need it', 'One thing at a time', 'I’m right here', 'Small steps count', 'Sit up straight!'],
  };
  // one line of a kind; `r` is 0..1. An unknown kind says nothing.
  function line(kind, r) {
    const list = LINES[kind];
    if (!list) return '';
    return list[Math.min(list.length - 1, Math.floor(Math.max(0, Number.isFinite(r) ? r : 0) * list.length))];
  }

  const api = { mood, gaze, wanderTarget, line, LINES, SHOCK_MS, CROSS_MS, NAP_AFTER_MS, BORED_AFTER_MS, HAPPY_MS, DIZZY_MS, DIZZY_SPEED };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Pet = api;
})(typeof self !== 'undefined' ? self : this);
