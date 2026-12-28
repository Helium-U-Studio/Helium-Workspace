// Games that run by the clock (3.8): Bricks, Rocks, Rally and Climb. Pure: no page, no timers; the time that has passed,
// what is pressed and the random numbers (rnd() gives 0..1) are passed in, so Node can play them.
// Each game: start(rnd) gives its state, step(s, inp, dt, rnd) moves that state on by dt seconds (at most MAX_DT) and gives
// what happened as [name, x, y, …], for sounds and sparks. inp: { left, right, up, down, fire, tap, x, y }: held keys,
// tap true only in the step after a press, x and y of the pointer in the game's own measure, or null.
(function (root) {
  'use strict';
  const MAX_DT = 1 / 60, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sign = (v) => (v < 0 ? -1 : 1);

  // ---------- Bricks: a ball, a paddle, a wall of bricks ----------
  const B = { W: 320, H: 300, PAD_Y: 278, PAD_H: 8, PAD_W: 58, PAD_SPEED: 380, R: 4.5, SPEED: 205, FASTEST: 390, COLS: 10, BW: 29, BH: 12, TOP: 34, GAP: 2.4, DROP: 82, DROP_CHANCE: 0.15, WIDE_S: 14, SLOW_S: 8, BALLS: 9 };
  const DROPS = ['wide', 'balls', 'slow', 'life'];
  // the walls: one letter a brick; 2 needs two hits, # never breaks
  const WALLS = [
    ['1111111111', '1111111111', '1111111111', '1111111111'],
    ['..111111..', '.11111111.', '1122112211', '.11111111.', '..111111..'],
    ['1.1.1.1.1.', '.2.2.2.2.2', '1.1.1.1.1.', '.2.2.2.2.2', '1.1.1.1.1.'],
    ['1111..1111', '12.1..1.21', '1111..1111', '#..1111..#', '1111..1111'],
    ['2........2', '12......21', '112....211', '1112..2111', '1111221111'],
    ['.#.1111.#.', '1111221111', '1122222211', '1111221111', '.1.1111.1.', '1.1.11.1.1'],
  ];
  const bricks = {
    ...B, W: B.W, H: B.H, WALLS: WALLS.length,
    wall(level) {
      const rows = WALLS[(level - 1) % WALLS.length], out = [], side = (B.W - B.COLS * B.BW - (B.COLS - 1) * B.GAP) / 2;
      rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') out.push({ x: side + c * (B.BW + B.GAP), y: B.TOP + r * (B.BH + B.GAP), hp: ch === '#' ? Infinity : Number(ch), row: r }); }));
      return out;
    },
    start() { return bricks.level({ level: 0, score: 0, lives: 3, over: false }); },
    level(s) { return Object.assign(s, { level: s.level + 1, bricks: bricks.wall(s.level + 1), pad: { x: B.W / 2, w: B.PAD_W }, balls: [{ x: B.W / 2, y: B.PAD_Y - B.R, vx: 0, vy: 0 }], held: true, drops: [], wide: 0, slow: 0 }); },
    speed: (s) => Math.min(B.FASTEST, B.SPEED + (s.level - 1) * 14),
    step(s, inp, dt, rnd) {
      const out = []; if (s.over) return out;
      dt = Math.min(dt, MAX_DT);
      s.wide = Math.max(0, s.wide - dt); s.slow = Math.max(0, s.slow - dt);
      const want = s.wide ? B.PAD_W * 1.6 : B.PAD_W; s.pad.w += (want - s.pad.w) * Math.min(1, dt * 12);
      if (Number.isFinite(inp.x)) s.pad.x = inp.x; else s.pad.x += ((inp.right ? 1 : 0) - (inp.left ? 1 : 0)) * B.PAD_SPEED * dt;
      s.pad.x = clamp(s.pad.x, s.pad.w / 2, B.W - s.pad.w / 2);
      if (s.held) {
        s.balls[0].x = s.pad.x; s.balls[0].y = B.PAD_Y - B.R;
        if (inp.tap) { const a = -Math.PI / 2 + (rnd() - 0.5) * 0.7, v = bricks.speed(s); Object.assign(s.balls[0], { vx: Math.cos(a) * v, vy: Math.sin(a) * v }); s.held = false; out.push(['serve', s.pad.x, B.PAD_Y]); }
        return out;
      }
      const slow = s.slow ? 0.62 : 1;
      for (const b of s.balls) {
        // in pieces shorter than the ball, so that it never goes through a brick
        const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * slow * dt) / (B.R * 0.8)));
        for (let i = 0; i < n && !b.gone; i++) bricks.move(s, b, (dt * slow) / n, out, rnd);
      }
      s.balls = s.balls.filter((b) => !b.gone);
      for (const d of s.drops) {
        d.y += B.DROP * dt;
        if (d.y > B.PAD_Y - 6 && d.y < B.PAD_Y + 12 && Math.abs(d.x - s.pad.x) < s.pad.w / 2 + 8) { d.gone = true; out.push(['take', d.x, d.y, d.kind]); bricks.take(s, d.kind); } else if (d.y > B.H + 10) d.gone = true;
      }
      s.drops = s.drops.filter((d) => !d.gone);
      if (!s.balls.length) {
        s.lives--; out.push(['lost', s.pad.x, B.H - 6]);
        if (s.lives <= 0) { s.over = true; out.push(['over', B.W / 2, B.H / 2]); } else Object.assign(s, { balls: [{ x: s.pad.x, y: B.PAD_Y - B.R, vx: 0, vy: 0 }], held: true, drops: [], wide: 0, slow: 0 });
      } else if (!s.bricks.some((k) => Number.isFinite(k.hp))) { s.score += 100 * s.level; out.push(['level', B.W / 2, B.H / 2]); bricks.level(s); }
      return out;
    },
    take(s, kind) {
      s.score += 15;
      if (kind === 'wide') s.wide = B.WIDE_S; else if (kind === 'slow') s.slow = B.SLOW_S; else if (kind === 'life') s.lives = Math.min(5, s.lives + 1);
      else for (const b of [...s.balls]) for (const turn of [-0.45, 0.45]) if (s.balls.length < B.BALLS) { const v = Math.hypot(b.vx, b.vy), a = Math.atan2(b.vy, b.vx) + turn; s.balls.push(bricks.lively({ x: b.x, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v })); }
    },
    // never so flat that it goes on for ever between the two sides
    lively(b) { const v = Math.hypot(b.vx, b.vy), least = v * 0.24; if (Math.abs(b.vy) < least) { b.vy = sign(b.vy) * least; b.vx = sign(b.vx) * Math.sqrt(v * v - least * least); } return b; },
    move(s, b, dt, out, rnd) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < B.R || b.x > B.W - B.R) { b.x = clamp(b.x, B.R, B.W - B.R); b.vx = (b.x < B.W / 2 ? 1 : -1) * Math.abs(b.vx); out.push(['wall', b.x, b.y]); }
      if (b.y < B.R) { b.y = B.R; b.vy = Math.abs(b.vy); out.push(['wall', b.x, b.y]); }
      if (b.y > B.H + 12) { b.gone = true; return; }
      if (b.vy > 0 && b.y > B.PAD_Y - B.R && b.y < B.PAD_Y + B.PAD_H && Math.abs(b.x - s.pad.x) < s.pad.w / 2 + B.R) {
        const at = clamp((b.x - s.pad.x) / (s.pad.w / 2), -1, 1), v = Math.min(B.FASTEST, Math.max(bricks.speed(s), Math.hypot(b.vx, b.vy) * 1.012)), a = -Math.PI / 2 + at * 1.08; // where it lands says where it goes
        b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.y = B.PAD_Y - B.R; out.push(['pad', b.x, b.y, at]); return;
      }
      let hit = null, near = B.R;
      for (const k of s.bricks) { const dx = b.x - clamp(b.x, k.x, k.x + B.BW), dy = b.y - clamp(b.y, k.y, k.y + B.BH), d = Math.hypot(dx, dy); if (d < near) { near = d; hit = { k, dx, dy, d }; } }
      if (!hit) return;
      const { k, dx, dy, d } = hit, side = d === 0 ? Math.min(b.x - k.x, k.x + B.BW - b.x) < Math.min(b.y - k.y, k.y + B.BH - b.y) : Math.abs(dx) > Math.abs(dy);
      if (side) { const to = d === 0 ? sign(b.x - k.x - B.BW / 2) : sign(dx); b.vx = to * Math.abs(b.vx); b.x = to > 0 ? k.x + B.BW + B.R : k.x - B.R; } else { const to = d === 0 ? sign(b.y - k.y - B.BH / 2) : sign(dy); b.vy = to * Math.abs(b.vy); b.y = to > 0 ? k.y + B.BH + B.R : k.y - B.R; }
      bricks.lively(b); b.x = clamp(b.x, B.R, B.W - B.R);
      k.hp--; const cx = k.x + B.BW / 2, cy = k.y + B.BH / 2;
      if (k.hp > 0) { k.hurt = true; out.push(['tough', cx, cy, k.row]); return; }
      s.bricks.splice(s.bricks.indexOf(k), 1); s.score += 10 + 2 * s.level; out.push(['brick', cx, cy, k.row]);
      if (rnd() < B.DROP_CHANCE) { const r = rnd(); s.drops.push({ x: cx, y: cy, kind: DROPS[r < 0.35 ? 0 : r < 0.65 ? 1 : r < 0.92 ? 2 : 3] }); }
    },
  };

  // ---------- Rocks: a small ship among drifting rocks ----------
  const K = { W: 320, H: 260, TURN: 4.4, PUSH: 230, DRAG: 0.55, FASTEST: 240, SHOT: 340, SHOT_S: 0.85, SHOTS: 5, EVERY: 0.17, SAFE_S: 2.2, SHIP_R: 7, SIZES: [0, 9, 17, 29], WORTH: [0, 100, 50, 20], EXTRA: 5000 };
  const wrap = (o, r) => { if (o.x < -r) o.x += K.W + 2 * r; if (o.x > K.W + r) o.x -= K.W + 2 * r; if (o.y < -r) o.y += K.H + 2 * r; if (o.y > K.H + r) o.y -= K.H + 2 * r; };
  const rocks = {
    ...K,
    rock(size, x, y, level, rnd) {
      const a = rnd() * TAU, v = (22 + rnd() * 30 + level * 4) * (1 + (3 - size) * 0.45);
      return { size, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: rnd() * TAU, spin: (rnd() - 0.5) * 2, shape: Array.from({ length: 10 }, () => 0.76 + rnd() * 0.34) };
    },
    start(rnd) { return rocks.wave({ level: 0, score: 0, lives: 3, over: false, next: K.EXTRA, shots: [], ship: { x: K.W / 2, y: K.H / 2, vx: 0, vy: 0, a: -Math.PI / 2 }, safe: K.SAFE_S, wait: 0, gone: 0 }, rnd); },
    wave(s, rnd) {
      s.level++; s.rocks = [];
      while (s.rocks.length < Math.min(9, 2 + s.level)) { const x = rnd() * K.W, y = rnd() * K.H; if (Math.hypot(x - s.ship.x, y - s.ship.y) > 90) s.rocks.push(rocks.rock(3, x, y, s.level, rnd)); }
      return s;
    },
    step(s, inp, dt, rnd) {
      const out = []; if (s.over) return out;
      dt = Math.min(dt, MAX_DT); const p = s.ship;
      s.wait = Math.max(0, s.wait - dt); s.push = false;
      for (const r of s.rocks) { r.x += r.vx * dt; r.y += r.vy * dt; r.a += r.spin * dt; wrap(r, K.SIZES[r.size]); }
      if (s.gone > 0) {
        s.gone -= dt; // a moment to see what happened, and only back when there is room
        if (s.gone <= 0) { if (s.rocks.some((r) => Math.hypot(r.x - K.W / 2, r.y - K.H / 2) < K.SIZES[r.size] + 34)) s.gone = 0.1; else { Object.assign(p, { x: K.W / 2, y: K.H / 2, vx: 0, vy: 0, a: -Math.PI / 2 }); s.safe = K.SAFE_S; } }
      } else {
        s.safe = Math.max(0, s.safe - dt);
        p.a += ((inp.right ? 1 : 0) - (inp.left ? 1 : 0)) * K.TURN * dt;
        if (inp.up) { s.push = true; p.vx += Math.cos(p.a) * K.PUSH * dt; p.vy += Math.sin(p.a) * K.PUSH * dt; }
        const slow = Math.exp(-K.DRAG * dt), v = Math.hypot(p.vx, p.vy) * slow, k = v > K.FASTEST ? (K.FASTEST / v) * slow : slow; p.vx *= k; p.vy *= k;
        p.x += p.vx * dt; p.y += p.vy * dt; wrap(p, K.SHIP_R);
        if ((inp.fire || inp.tap) && !s.wait && s.shots.length < K.SHOTS) { s.wait = K.EVERY; const c = Math.cos(p.a), n = Math.sin(p.a); s.shots.push({ x: p.x + c * 9, y: p.y + n * 9, vx: c * K.SHOT + p.vx, vy: n * K.SHOT + p.vy, t: K.SHOT_S }); out.push(['shot', p.x, p.y]); }
      }
      for (const b of s.shots) {
        b.x += b.vx * dt; b.y += b.vy * dt; b.t -= dt; wrap(b, 2);
        const r = s.rocks.find((x) => Math.hypot(x.x - b.x, x.y - b.y) < K.SIZES[x.size] + 2); if (!r) continue;
        b.t = 0; rocks.split(s, r, rnd, out); s.score += K.WORTH[r.size];
        if (s.score >= s.next) { s.next += K.EXTRA; s.lives++; out.push(['life', p.x, p.y]); }
      }
      s.shots = s.shots.filter((b) => b.t > 0);
      if (s.gone <= 0 && !s.safe) {
        const r = s.rocks.find((x) => Math.hypot(x.x - p.x, x.y - p.y) < K.SIZES[x.size] * 0.88 + K.SHIP_R * 0.75);
        if (r) { out.push(['crash', p.x, p.y]); rocks.split(s, r, rnd, out); s.lives--; if (s.lives <= 0) { s.over = true; out.push(['over', p.x, p.y]); } else s.gone = 1.1; }
      }
      if (!s.rocks.length && !s.over) { rocks.wave(s, rnd); s.safe = Math.max(s.safe, 1); out.push(['level', K.W / 2, K.H / 2]); }
      return out;
    },
    split(s, r, rnd, out) { s.rocks.splice(s.rocks.indexOf(r), 1); out.push(['rock', r.x, r.y, r.size]); if (r.size > 1) for (let i = 0; i < 2; i++) s.rocks.push(rocks.rock(r.size - 1, r.x, r.y, s.level, rnd)); },
  };

  // ---------- Rally: two bats, one ball, first to seven ----------
  const P = { W: 320, H: 220, BAT_H: 44, BAT_W: 6, IN: 12, R: 4.5, SPEED: 190, FASTEST: 430, BAT_SPEED: 290, TO: 7 };
  // how fast the computer moves, how far off it may aim, and from where it starts to look at the ball
  const RIVAL = { easy: { v: 120, off: 26, from: 0.62 }, good: { v: 185, off: 15, from: 0.4 }, hard: { v: 265, off: 9, from: 0.12 } };
  const rally = {
    ...P, LEVELS: Object.keys(RIVAL),
    start(rnd, level = 'good') { return rally.serve({ l: P.H / 2, r: P.H / 2, a: 0, b: 0, level, over: false, hits: 0, off: 0 }, rnd() < 0.5 ? 1 : -1, rnd); },
    serve(s, to, rnd) { return Object.assign(s, { ball: { x: P.W / 2, y: P.H * (0.3 + rnd() * 0.4), vx: 0, vy: 0 }, to, wait: 0.8, hits: 0 }); },
    /** Where the ball will be when it gets to x, with the walls in between. */
    meets(ball, x) { const h = P.H - 2 * P.R, t = (x - ball.x) / ball.vx, y = ((ball.y - P.R + ball.vy * t) % (2 * h) + 2 * h) % (2 * h); return P.R + (y > h ? 2 * h - y : y); },
    step(s, inp, dt, rnd) {
      const out = []; if (s.over) return out;
      dt = Math.min(dt, MAX_DT); const b = s.ball, half = P.BAT_H / 2, keep = (y) => clamp(y, half, P.H - half), two = s.level === 'two';
      if (Number.isFinite(inp.y)) s.l = keep(inp.y); else s.l = keep(s.l + ((inp.down ? 1 : 0) - (inp.up ? 1 : 0)) * P.BAT_SPEED * dt);
      if (two) s.r = keep(s.r + ((inp.down2 ? 1 : 0) - (inp.up2 ? 1 : 0)) * P.BAT_SPEED * dt);
      else { const c = RIVAL[s.level] || RIVAL.good, sees = b.vx > 0 && b.x > P.W * c.from, to = sees ? rally.meets(b, P.W - P.IN) + s.off : P.H / 2, d = to - s.r; s.r = keep(s.r + sign(d) * Math.min(Math.abs(d), c.v * (sees ? 1 : 0.5) * dt)); }
      if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0) { const a = (rnd() - 0.5) * 0.9; b.vx = s.to * Math.cos(a) * P.SPEED; b.vy = Math.sin(a) * P.SPEED; out.push(['serve', b.x, b.y]); } return out; }
      const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / P.R));
      for (let i = 0; i < n; i++) {
        b.x += (b.vx * dt) / n; b.y += (b.vy * dt) / n;
        if (b.y < P.R || b.y > P.H - P.R) { b.y = clamp(b.y, P.R, P.H - P.R); b.vy = (b.y < P.H / 2 ? 1 : -1) * Math.abs(b.vy); out.push(['wall', b.x, b.y]); }
        for (const [x, y, to] of [[P.IN, s.l, 1], [P.W - P.IN, s.r, -1]]) {
          if (b.vx * to > 0 || Math.abs(b.x - x) > P.R + P.BAT_W / 2 || Math.abs(b.y - y) > half + P.R) continue;
          const at = clamp((b.y - y) / half, -1, 1), v = Math.min(P.FASTEST, Math.hypot(b.vx, b.vy) * 1.045), a = at * 0.95;
          b.vx = to * Math.cos(a) * v; b.vy = Math.sin(a) * v; b.x = x + to * (P.R + P.BAT_W / 2); s.hits++; s.off = (rnd() - 0.5) * 2 * (RIVAL[s.level] || RIVAL.good).off * (1 + s.hits / 14); out.push(['bat', b.x, b.y, to]);
        }
      }
      if (b.x < -10 || b.x > P.W + 10) {
        const mine = b.x > P.W; if (mine) s.a++; else s.b++; out.push(['point', clamp(b.x, 4, P.W - 4), b.y, mine ? 1 : 2]);
        if (Math.max(s.a, s.b) >= P.TO) { s.over = true; s.won = mine ? 1 : 2; out.push(['over', P.W / 2, P.H / 2, s.won]); } else rally.serve(s, mine ? 1 : -1, rnd);
      }
      return out;
    },
  };

  // ---------- Climb: jump from ledge to ledge, as high as you can ----------
  const C = { W: 240, H: 320, G: 760, JUMP: 372, SPRING: 600, RUN: 210, GRIP: 11, R: 9, LEDGE: 46, LEDGE_H: 7 };
  const climb = {
    ...C,
    start(rnd) {
      const s = { x: C.W / 2, y: C.H - 60, vx: 0, vy: -C.JUMP, cam: 0, top: 0, score: 0, over: false, face: 1, ledges: [{ x: C.W / 2 - C.LEDGE / 2, y: C.H - 34, kind: 'still' }], next: C.H - 34, squash: 0 };
      climb.grow(s, rnd); return s;
    },
    // how far up the next ledge may be: always within one jump
    gap: (height) => 34 + Math.min(44, height / 260),
    grow(s, rnd) {
      while (s.next > s.cam - 60) {
        const high = C.H - s.next; s.next -= climb.gap(high) * (0.72 + rnd() * 0.28);
        const hard = Math.min(1, high / 9000), r = rnd(), kind = r < 0.05 + hard * 0.02 ? 'spring' : r < 0.07 + hard * 0.4 ? 'moving' : r < 0.09 + hard * 0.62 ? 'weak' : 'still';
        s.ledges.push({ x: rnd() * (C.W - C.LEDGE), y: s.next, kind, v: kind === 'moving' ? (rnd() < 0.5 ? -1 : 1) * (28 + rnd() * 50) : 0 });
        // a weak one is never the only way on
        if (kind === 'weak' && rnd() < 0.55) { const o = s.ledges[s.ledges.length - 1]; s.ledges.push({ x: (o.x + C.W / 2) % (C.W - C.LEDGE), y: s.next + 6, kind: 'still', v: 0 }); }
      }
    },
    step(s, inp, dt, rnd) {
      const out = []; if (s.over) return out;
      dt = Math.min(dt, MAX_DT); let way = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (Number.isFinite(inp.x)) { let d = inp.x - s.x; if (Math.abs(d) > C.W / 2) d -= sign(d) * C.W; way = clamp(d / 26, -1, 1); }
      s.vx += (way * C.RUN - s.vx) * Math.min(1, C.GRIP * dt); if (Math.abs(way) > 0.1) s.face = sign(way);
      s.vy += C.G * dt; s.squash = Math.max(0, s.squash - dt * 5);
      const feet = s.y + C.R; s.x = (s.x + s.vx * dt + C.W) % C.W; s.y += s.vy * dt;
      for (const l of s.ledges) {
        if (l.v) { l.x += l.v * dt; if (l.x < 0 || l.x > C.W - C.LEDGE) { l.x = clamp(l.x, 0, C.W - C.LEDGE); l.v = -l.v; } }
        if (l.gone) { l.fall = (l.fall || 0) + 420 * dt; l.y += l.fall * dt; continue; }
        if (s.vy > 0 && feet <= l.y + 1.5 && s.y + C.R >= l.y && s.x > l.x - 5 && s.x < l.x + C.LEDGE + 5) {
          s.y = l.y - C.R; s.vy = -(l.kind === 'spring' ? C.SPRING : C.JUMP); s.squash = 1; if (l.kind === 'weak') l.gone = true;
          out.push([l.kind === 'spring' ? 'spring' : l.kind === 'weak' ? 'break' : 'jump', s.x, l.y]); break;
        }
      }
      s.cam = Math.min(s.cam, s.y - C.H * 0.42); s.top = Math.max(s.top, C.H - 60 - s.y); s.score = Math.floor(s.top / 10);
      climb.grow(s, rnd); s.ledges = s.ledges.filter((l) => l.y < s.cam + C.H + 30);
      if (s.y > s.cam + C.H + 24) { s.over = true; out.push(['over', s.x, s.cam + C.H - 4]); }
      return out;
    },
  };

  const api = { MAX_DT, bricks, rocks, rally, climb };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Arcade = api;
})(typeof self !== 'undefined' ? self : this);
