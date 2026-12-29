  // ---------- games that run by the clock, on one canvas engine (3.8, decision 079) ----------
  // Until 3.7 Snake and Blocks were a page of small boxes that were all painted again at each step of the rules, 6 to 14
  // times a second. Now one canvas is drawn with every frame of the screen, and what moves glides between two steps.
  // Bricks, Rocks, Rally and Climb have their rules in web/arcade.js; those of Snake and Blocks are where they were.
  // Ownership: arUI.on is the one game that runs. Its frame callback ends by itself when it is paused, over, or cannot be
  // seen (gameSeen), and keeps nothing. An idle game draws only when something changed.
  const AR_DPR = 2, AR_WIDE = 1700, AR_LONG_MS = 50, AR_SPARKS = 220, AR_HUES = ['#4fc3f7', '#81c784', '#ffd54f', '#ffb74d', '#ef6f6c', '#ba7bd8', '#64b5f6'];
  const AR_PRESS_MS = 400;
  // what a game takes from the rest while it runs: the moving background, the live sky and the blur behind the panel rest
  function arRoom() { document.body.classList.toggle('arcade-on', !!arUI.on); wallRun(); if (!arUI.on) wxSkyRun(); }
  const arUI = { on: null, all: new Map(), ms: 0, frames: 0, press: -1e9 };
  document.addEventListener('pointerdown', (e) => { if (!arUI.on || e.target !== arUI.on.c) arUI.press = performance.now(); }, { capture: true, passive: true });
  const AR_KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', ' ': 'fire' };

  /**
   * One game on a canvas. o: { id, w, h, label, cls, step(a, dt), draw(a, g, dt), key(a, name, e), up(a, name), start(a), note(a) }.
   * Gives a: { on, held, inp, sparks, … }, with play(on), paint(), spark(…), shake(n), say(text), flash(…).
   */
  function arGame(p, o) {
    const c = el('canvas', `ar-board ${o.cls || ''}`), g = c.getContext('2d', { alpha: false }), foot = el('div', 'fg-foot'), note = el('span', 'set-hint ar-note'), best = el('span', 'set-hint ar-best');
    c.tabIndex = 0; c.setAttribute('role', 'application'); c.setAttribute('aria-label', o.label); c.style.aspectRatio = `${o.w} / ${o.h}`; foot.append(note, best);
    const a = { p, c, o, on: false, held: new Set(), inp: { x: null, y: null, tap: false }, sparks: [], words: [], jolt: 0, t: 0, last: 0, raf: 0, dirty: true, pal: null, foot, k: 0 };
    a.follow = (e) => { if (e.target === c || a.inp.x !== null) arPoint(a, e); }; // a hand that leaves the board still steers; one that plays with keys is left alone
    a.say = (text, top) => { if (note.textContent !== text) note.textContent = text; if (top !== undefined && best.textContent !== top) best.textContent = top; };
    a.spark = (x, y, n, hue, force = 90, life = 0.5) => { if (calmMotion()) return; for (let i = 0; i < n && a.sparks.length < AR_SPARKS; i++) { const w = Math.random() * Math.PI * 2, v = force * (0.3 + Math.random() * 0.9); a.sparks.push({ x, y, vx: Math.cos(w) * v, vy: Math.sin(w) * v, t: life * (0.5 + Math.random() * 0.5), life, hue, r: 1 + Math.random() * 1.8 }); } };
    a.pop = (x, y, text, hue) => { if (!calmMotion()) a.words.push({ x, y, text, hue, t: 0.7 }); };
    a.shake = (n) => { if (!calmMotion()) a.jolt = Math.max(a.jolt, n); };
    a.paint = () => { a.dirty = true; if (!a.raf) a.raf = requestAnimationFrame((t) => { a.raf = 0; if (!a.on) arDraw(a, g, 0, t); }); };
    a.play = (on) => {
      if (on === a.on) return; if (on && arUI.on && arUI.on !== a) arUI.on.play(false);
      a.on = on; arUI.on = on ? a : arUI.on === a ? null : arUI.on; a.held.clear(); a.inp.tap = false; a.last = 0; arRoom(); if (on && state.settings.fidgetSound !== false) try { sfxCtx(); } catch { /* no sound device */ } // opening it takes a moment: before the first ball, not at it
      if (o.point) window[on ? 'addEventListener' : 'removeEventListener']('pointermove', a.follow, { passive: true });
      cancelAnimationFrame(a.raf); a.raf = 0; if (on) a.raf = requestAnimationFrame(a.frame); else a.paint(); if (o.paused) o.paused(a, on);
    };
    a.frame = (t) => {
      a.raf = 0; if (!a.on) return; if (!gameSeen(o.id)) { a.play(false); return; }
      const dt = a.last ? Math.min(AR_LONG_MS, t - a.last) / 1000 : 1 / 60; a.last = t; const at = performance.now();
      o.step(a, dt); arDraw(a, g, dt, t); arUI.ms += (performance.now() - at - arUI.ms) * 0.05; arUI.frames++;
      if (a.on && !a.raf) a.raf = requestAnimationFrame(a.frame);
    };
    const name = (e) => (o.keys && o.keys[e.key]) || AR_KEYS[e.key] || AR_KEYS[e.key.toLowerCase && e.key.toLowerCase()];
    c.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key === 'p' || e.key === 'P' ? 'pause' : name(e); if (!k) return;
      e.preventDefault(); e.stopPropagation(); if (!e.repeat) { a.held.add(k); a.inp.x = a.inp.y = null; } if (!(o.key && o.key(a, k, e))) arKey(a, k, e.repeat);
    });
    c.addEventListener('keyup', (e) => { const k = name(e); if (k) { a.held.delete(k); if (o.up) o.up(a, k); } });
    // The panel draws itself again now and then and takes the focus with it: the game takes it back. A press somewhere else,
    // another window or another field ends it for now.
    c.addEventListener('blur', () => setTimeout(() => {
      const here = document.activeElement; if (here === c) return;
      if (a.on && c.isConnected && document.hasFocus() && (!here || here === document.body) && performance.now() - arUI.press > AR_PRESS_MS) { c.focus({ preventScroll: true }); return; }
      a.held.clear(); if (o.up) o.up(a, null); if (a.on) a.play(false);
    }, 0));
    c.addEventListener('pointerdown', (e) => { c.focus(); if (o.point && !e.button) { arPoint(a, e); if (a.on) a.inp.tap = true; else arKey(a, 'fire', false); } });
    if (o.point) c.addEventListener('pointermove', (e) => { if (!a.on) arPoint(a, e); });
    new ResizeObserver(() => { a.dirty = true; a.k = 0; if (!a.on) a.paint(); }).observe(c); // goes with the canvas, which lives as long as the page
    p.append(c, foot); arUI.all.set(o.id, a);
    return a;
  }
  function arPoint(a, e) { const r = a.c.getBoundingClientRect(), part = (v) => Math.max(0, Math.min(1, v || 0)); a.inp.x = part((e.clientX - r.left) / r.width) * a.o.w; a.inp.y = part((e.clientY - r.top) / r.height) * a.o.h; }
  /** Space (or a press) starts, goes on, or begins anew; P pauses. */
  function arKey(a, k, again) {
    if (again) return; const over = a.o.over(a);
    if (k === 'pause') { if (!over) a.play(!a.on); return; }
    if (a.on) { if (k === 'fire') a.inp.tap = true; return; }
    if (k !== 'fire' && over) return; // an arrow that is still held does not throw the end away
    if (over) a.o.start(a); a.play(true);
  }
  // the colours as they are in this look, read when the size or the look changes and not with every frame
  function arColours(a) { const s = getComputedStyle(a.p), v = (n, d) => s.getPropertyValue(n).trim() || d; return { text: v('--text', '#eee'), muted: v('--muted', '#999'), accent: v('--accent', '#7c9cff'), light: document.body.classList.contains('light') }; }
  function arDraw(a, g, dt, t) {
    const { o, c } = a; a.t = t / 1000;
    if (!a.k || a.dirty) {
      a.dirty = false; a.pal = arColours(a);
      const zoom = parseFloat(a.p.style.zoom) || 1, wide = c.clientWidth; if (!wide) return;
      const w = Math.round(Math.min(AR_WIDE, wide * zoom * Math.min(AR_DPR, devicePixelRatio || 1))), h = Math.round((w * o.h) / o.w); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } a.k = w / o.w;
    }
    a.jolt = Math.max(0, a.jolt - dt * 26); const j = a.jolt; a.dx = j ? (Math.random() - 0.5) * j * a.k : 0; a.dy = j ? (Math.random() - 0.5) * j * a.k : 0; g.setTransform(a.k, 0, 0, a.k, a.dx, a.dy);
    g.fillStyle = a.pal.light ? '#eef1f7' : '#10131b'; g.fillRect(-9, -9, o.w + 18, o.h + 18);
    o.draw(a, g, dt);
    for (const s of a.sparks) { s.t -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 160 * dt; g.globalAlpha = Math.max(0, s.t / s.life); g.fillStyle = s.hue; g.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2); }
    if (a.sparks.length) a.sparks = a.sparks.filter((s) => s.t > 0);
    for (const w of a.words) { w.t -= dt; w.y -= 26 * dt; g.globalAlpha = Math.max(0, Math.min(1, w.t * 2.4)); arText(g, w.text, w.x, w.y, 12, w.hue, 700); }
    if (a.words.length) a.words = a.words.filter((w) => w.t > 0);
    g.globalAlpha = 1;
    if (!a.on) { const over = o.over(a); g.fillStyle = a.pal.light ? 'rgba(238,241,247,.72)' : 'rgba(10,12,18,.62)'; g.fillRect(-9, -9, o.w + 18, o.h + 18); arText(g, over ? o.ends(a) : a.begun ? 'Paused' : o.name, o.w / 2, o.h / 2 - 12, 21, a.pal.text, 700); arText(g, over ? 'Space to play again' : a.begun ? 'Space goes on' : o.how, o.w / 2, o.h / 2 + 13, 10.5, a.pal.muted, 500); if (a.sparks.length || a.words.length || a.jolt) { a.sparks = []; a.words = []; a.jolt = 0; } } else a.begun = true;
  }
  /** What stays the same for many frames (a board, a wall) is painted once, on a canvas of its own, and copied. `key`: a new one paints it again. */
  function arLayer(a, g, key, paint) {
    const { c } = a, look = `${c.width} ${c.height} ${a.pal.light} ${a.pal.accent}`, l = a.layer || (a.layer = { c: document.createElement('canvas') });
    if (l.key !== key || l.look !== look) { l.key = key; l.look = look; l.c.width = c.width; l.c.height = c.height; const q = l.c.getContext('2d'); q.setTransform(a.k, 0, 0, a.k, 0, 0); paint(q); arUI.layers = (arUI.layers || 0) + 1; }
    g.setTransform(1, 0, 0, 1, a.dx, a.dy); g.drawImage(l.c, 0, 0); g.setTransform(a.k, 0, 0, a.k, a.dx, a.dy);
  }
  function arText(g, text, x, y, size, colour, weight = 600, align = 'center') { g.font = `${weight} ${size}px ${arText.face || (arText.face = getComputedStyle(document.body).fontFamily)}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = colour; g.fillText(text, x, y); }
  function arRound(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  const arHearts = (n) => '♥'.repeat(Math.max(0, n));
  /** Keeps a best result. True when it is a new one. */
  function arBest(key, v) { const g = gBest(); if (!(v > (g[key] || 0))) return false; g[key] = v; gSave(); return true; }
  const arLast = (key, unit = '') => (gBest()[key] ? `Best ${gBest()[key]}${unit}` : '');
  function arEnd(a, key, v) { const record = arBest(key, v); a.play(false); // the line below it already says the new best
    if (record) { petReact('New record!'); sfx('win'); } else sfx('lose'); }

  // ---- Snake: the rules step from cell to cell, the picture glides between them ----
  const SN = 20, SN_LATE = 0.45, SN_NUDGE = 45; // how far into a step a turn still counts for it; how fast the picture follows then (1/s)
  function snakePaint() { const a = arUI.all.get('snake'); if (!a) return; const s = gx.snake; a.say(s.over ? (s.won ? `You filled the board! ${s.score}` : `Game over: ${s.score}. Space to play again`) : a.on ? `Score ${s.score}` : 'Arrows or W A S D. Space or P pauses', `Best ${gBest().snakeBest || 0}`); if (!a.on) a.paint(); }
  function snakeTurn(dir) {
    const s = gx.snake, q = gx.snakeTurns, from = q.length ? q[q.length - 1] : s.next || s.dir;
    if (q.length < 3 && dir !== from && Games.snake.turn({ ...s, dir: from }, dir).next === dir) q.push(dir); // quick turns wait for each other instead of getting lost
  }
  /** A turn that comes just after a step still counts for that step, when it went straight on: no waiting for the next cell. */
  function snakeLate(a, dir) {
    const w = a.back, s = gx.snake; if (!w || gx.snakeTurns.length || gx.snakeAt > (Games.snake.delay(s) / 1000) * SN_LATE) return false;
    const now = Games.snake.late(w, s, dir, Math.random); if (!now) return false;
    const f = Math.min(1, gx.snakeAt / (Games.snake.delay(s) / 1000)), x = (i) => (i % 16) * SN, y = (i) => Math.floor(i / 16) * SN; a.nudge = [(x(s.body[0]) - x(now.body[0])) * f, (y(s.body[0]) - y(now.body[0])) * f];
    snakeNow(a, w, now); a.back = null; return true;
  }
  function snakeNow(a, s, now) {
    gx.snake = now; a.back = now.score > s.score || now.over ? null : s;
    if (now.score > s.score) { const x = (now.body[0] % 16) * SN + SN / 2, y = Math.floor(now.body[0] / 16) * SN + SN / 2; a.spark(x, y, 14, '#ff6b6b', 100, 0.45); a.pop(x, y - 10, '+1', a.pal.text); sfx('pop'); }
    if (now.over) { a.shake(9); const g = gBest(); a.play(false); if (now.score > (g.snakeBest || 0)) { g.snakeBest = now.score; gSave(); petReact('New record!'); sfx('win'); } else sfx('lose'); }
    snakePaint();
  }
  const snakeGame = {
    id: 'snake', w: 16 * SN, h: 12 * SN, cls: 's-grid', name: 'Snake', how: 'Arrow keys, W A S D', label: 'Snake. Arrow keys steer, Space starts and pauses',
    over: () => gx.snake.over, ends: () => (gx.snake.won ? 'You filled the board!' : `${gx.snake.score} eaten`),
    start(a) { gx.snake = Games.snake.start(16, 12, Math.random); gx.snakeTurns = []; gx.snakeAt = 0; a.tail = a.back = a.nudge = null; },
    paused(a, on) { gx.snakeRun = on; gx.snakeTimer = on; if (on && !a.begun) gx.snakeAt = 1e9; snakePaint(); },
    key(a, k, e) {
      if (k === 'fire') { if (a.on) a.play(false); else arKey(a, 'fire', e.repeat); return true; }
      if (k === 'pause' || e.repeat) return false; if (gx.snake.over) return true;
      if (!a.on || !snakeLate(a, k)) snakeTurn(k); if (!a.on) a.play(true); return true;
    },
    step(a, dt) {
      const s = gx.snake, wait = Games.snake.delay(s) / 1000; gx.snakeAt += dt; if (gx.snakeAt < wait) return;
      gx.snakeAt = Math.min(gx.snakeAt - wait, wait * 0.5); if (!Number.isFinite(gx.snakeAt) || gx.snakeAt > wait) gx.snakeAt = 0;
      const next = gx.snakeTurns.shift(), before = next ? { ...s, next } : s, now = Games.snake.step(before, Math.random); a.tail = s.body[s.body.length - 1]; snakeNow(a, s, now);
    },
    draw(a, g, dt) {
      const s = gx.snake, f = a.on ? Math.min(1, gx.snakeAt / (Games.snake.delay(s) / 1000)) : 1, at = (i) => [(i % 16) * SN + SN / 2, Math.floor(i / 16) * SN + SN / 2], mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], pal = a.pal;
      arLayer(a, g, 'board', (q) => { q.fillStyle = pal.light ? '#e3e8f2' : '#151a25'; for (let y = 0; y < 12; y++) for (let x = y % 2; x < 16; x += 2) q.fillRect(x * SN, y * SN, SN, SN); });
      if (s.food >= 0) { const [x, y] = at(s.food), r = 6.2 + (a.on ? Math.sin(a.t * 5) * 0.8 : 0); g.fillStyle = '#ff5d5d'; g.beginPath(); g.arc(x, y + 0.5, r, 0, 7); g.fill(); g.fillStyle = '#ffffff55'; g.beginPath(); g.arc(x - 2, y - 1.6, 1.9, 0, 7); g.fill(); g.strokeStyle = '#5fbf6b'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, y - r + 1); g.quadraticCurveTo(x + 1, y - r - 3, x + 4, y - r - 3); g.stroke(); }
      const b = s.body, head = b.length > 1 && !s.over ? mix(at(b[1]), at(b[0]), f) : at(b[0]), pts = [head, ...b.slice(1).map(at)]; if (a.tail !== null && a.tail !== undefined && a.tail !== b[b.length - 1] && f < 1) pts.push(mix(at(a.tail), at(b[b.length - 1]), f));
      if (a.nudge) { const n = a.nudge, k = Math.exp(-dt * SN_NUDGE); n[0] *= k; n[1] *= k; if (s.over || Math.abs(n[0]) + Math.abs(n[1]) < 0.2) a.nudge = null; else { head[0] += n[0]; head[1] += n[1]; } }
      g.lineCap = g.lineJoin = 'round'; const line = (w, colour) => { g.strokeStyle = colour; g.lineWidth = w; g.beginPath(); g.moveTo(...pts[0]); for (const q of pts.slice(1)) g.lineTo(...q); g.stroke(); };
      line(15, s.over && !s.won ? '#8a93a6' : pal.accent); line(5, '#ffffff2e');
      const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[s.dir], [x, y] = head; g.fillStyle = s.over && !s.won ? '#8a93a6' : pal.accent; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
      for (const k of [-1, 1]) { const ex = x + dx * 3 - dy * 4 * k, ey = y + dy * 3 + dx * 4 * k; g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey, 2.9, 0, 7); g.fill(); g.fillStyle = '#11151d'; g.beginPath(); g.arc(ex + dx * 1.1, ey + dy * 1.1, 1.5, 0, 7); g.fill(); }
    },
  };
  function snakePane() { const p = pane('snake'); gx.snakeTurns = []; gx.snakeAt = 0; gx.snake = Games.snake.start(16, 12, Math.random); arGame(p, snakeGame); snakePaint(); return p; }

  // ---- Blocks ----
  const BK = 16, BK_SIDE = 74, BK_FIRST = 0.14, BK_AGAIN = 0.033, BK_DOWN = 0.042, BK_CLEAR = 0.2, BK_ASIDE = 140, BK_FALL = 55; // the last two: how fast the picture follows the rules (1/s); aside, a key is there with the next frame
  const BK_HUES = [null, '#4fc3f7', '#ffd54f', '#ba68c8', '#81c784', '#ef6f6c', '#64b5f6', '#ffb74d'];
  function blPaint() { const a = arUI.all.get('blocks'), s = gy.bl; if (!a) return; a.say(s.over ? `Game over: ${s.score}. Space to play again` : a.on ? `${s.score} · ${s.lines} lines` : 'Arrows; ↑ turns, Space drops, P pauses', `Best ${gBest().blocksBest || 0}`); if (!a.on) a.paint(); }
  /** Puts the next state in place of the last, and shows what came of it: a landing, full rows, the end. */
  function blNow(a, next, drop) {
    const B = Games2.blocks, was = gy.bl; if (next === was) return false; gy.bl = next;
    if (next.piece !== was.piece && (next.cells !== was.cells || next.over)) {
      const p = drop ? B.ghost(was) : was.piece, set = B.cellsOf(p), cells = [...was.cells], hue = BK_HUES[B.TYPES.indexOf(p.t) + 1]; for (const [x, y] of set) if (y >= 0) cells[y * was.w + x] = B.TYPES.indexOf(p.t) + 1;
      if (drop) { a.shake(3.5); for (const [x, y] of set) if (!set.some(([q, r]) => q === x && r === y - 1)) a.trails.push({ x: x * BK, y0: was.piece.y * BK, y1: y * BK, hue, t: 0.2 }); }
      a.fresh = { set, t: 0.18 };
      if (next.lines > was.lines) { const rows = []; for (let y = 0; y < was.h; y++) if (cells.slice(y * was.w, (y + 1) * was.w).every(Boolean)) rows.push(y); a.clear = { rows, cells, t: BK_CLEAR }; a.fresh = null; for (const y of rows) for (let x = 0; x < 10; x++) a.spark(x * BK + 8, y * BK + 8, 2, BK_HUES[cells[y * was.w + x]], 110, 0.6); a.pop(80, rows[0] * BK, ['', 'Line!', 'Double!', 'Triple!', 'Four!'][rows.length], a.pal.text); if (rows.length === 4) a.shake(8); sfx(rows.length === 4 ? 'win' : 'pop'); } else sfx('click', 0.5);
      a.see = null; gy.blAt = 0;
    }
    if (next.over) { a.play(false); if (next.score > (gBest().blocksBest || 0)) { gBest().blocksBest = next.score; gSave(); petReact('New record!'); } sfx('lose'); }
    blPaint(); return true;
  }
  const blocksGame = {
    id: 'blocks', w: 10 * BK + BK_SIDE, h: 20 * BK, cls: 'bl-grid', name: 'Blocks', how: '← → move · ↑ turns · ↓ faster · Space drops', label: 'Blocks. Left and right move, Up turns, Down goes faster, Space drops, P pauses',
    over: () => gy.bl.over, ends: () => `${gy.bl.score} points`,
    start(a) { gy.bl = Games2.blocks.start(Math.random); gy.blAt = 0; a.see = a.clear = a.fresh = null; a.trails = []; },
    paused(a, on) { gy.blRun = on; gy.blTimer = on; a.slide = null; blPaint(); },
    key(a, k, e) {
      const B = Games2.blocks; if (k === 'pause') return false; if (gy.bl.over || !a.on) { if (k === 'fire' || !gy.bl.over) arKey(a, 'fire', e.repeat); if (k === 'fire' || !a.on) return true; }
      if (e.repeat) return true; // the game repeats by itself, faster and at an even pace
      if (k === 'fire') { blNow(a, B.drop(gy.bl, Math.random), true); a.slide = null; } else if (k === 'up') { if (blNow(a, B.rotate(gy.bl))) sfx('tick', 0.3); } else if (k === 'down') { blNow(a, B.step(gy.bl, Math.random)); a.fast = BK_FIRST * 0.6; } else { const d = k === 'left' ? -1 : 1; if (blNow(a, B.move(gy.bl, d))) sfx('tick', 0.1); a.slide = { d, t: BK_FIRST }; }
      return true;
    },
    up(a, k) { if (!k || (a.slide && k === (a.slide.d < 0 ? 'left' : 'right'))) a.slide = null; },
    step(a, dt) {
      const B = Games2.blocks;
      if (a.clear) { a.clear.t -= dt; if (a.clear.t <= 0) a.clear = null; else return; } // the full rows go first
      if (a.slide) { a.slide.t -= dt; while (a.slide && a.slide.t <= 0) { if (!blNow(a, B.move(gy.bl, a.slide.d))) { a.slide.t = 0; break; } a.slide.t += BK_AGAIN; } }
      if (a.held.has('down')) { a.fast -= dt; while (a.fast <= 0 && a.on) { a.fast += BK_DOWN; const p = gy.bl.piece; blNow(a, B.step(gy.bl, Math.random)); if (gy.bl.piece.t !== p.t || gy.bl.piece.y < p.y) { a.held.delete('down'); break; } } gy.blAt = 0; return; }
      gy.blAt += dt * 1000; if (gy.blAt >= B.delay(gy.bl)) { gy.blAt = 0; blNow(a, B.step(gy.bl, Math.random)); }
    },
    draw(a, g, dt) {
      const B = Games2.blocks, s = gy.bl, pal = a.pal, box = (x, y, hue, alpha = 1, k = 1, to = g) => { const g = to; const q = (BK * (1 - k)) / 2; g.globalAlpha = alpha; g.fillStyle = hue; arRound(g, x + 0.7 + q, y + 0.7 + q, BK * k - 1.4, BK * k - 1.4, 3); g.fill(); g.fillStyle = '#ffffff3d'; g.fillRect(x + 3 + q, y + 2 + q, BK * k - 6, 2); g.fillStyle = '#00000026'; g.fillRect(x + 3 + q, y + BK * k - 4 + q, BK * k - 6, 2); g.globalAlpha = 1; };
      const cl = a.clear, cells = cl ? cl.cells : s.cells, gone = cl ? 1 - cl.t / BK_CLEAR : 0;
      arLayer(a, g, cl || cells, (q) => {
        q.fillStyle = pal.light ? '#e2e7f1' : '#161b27'; q.fillRect(0, 0, 160, 320); q.fillStyle = pal.light ? '#d5dcea' : '#1c2231'; for (let x = 1; x < 10; x++) q.fillRect(x * BK - 0.25, 0, 0.5, 320); for (let y = 1; y < 20; y++) q.fillRect(0, y * BK - 0.25, 160, 0.5);
        for (let i = 0; i < 200; i++) if (cells[i] && !(cl && cl.rows.includes(Math.floor(i / 10)))) box((i % 10) * BK, Math.floor(i / 10) * BK, BK_HUES[cells[i]], 1, 1, q);
      });
      if (cl) for (const y of cl.rows) for (let x = 0; x < 10; x++) { const i = y * 10 + x; { const k = Math.max(0, 1 - Math.max(0, gone * 1.7 - Math.abs(x - 4.5) * 0.1)); if (k > 0) { box(x * BK, y * BK, BK_HUES[cells[i]], 1, k); g.globalAlpha = (1 - gone) * 0.6; g.fillStyle = '#fff'; g.fillRect(x * BK, y * BK, BK, BK); g.globalAlpha = 1; } } }
      a.trails = (a.trails || []).filter((q) => (q.t -= dt) > 0); for (const q of a.trails) { g.globalAlpha = q.t * 1.6; g.fillStyle = q.hue; g.fillRect(q.x + 2, q.y0, BK - 4, Math.max(0, q.y1 - q.y0)); g.globalAlpha = 1; }
      if (a.fresh) { a.fresh.t -= dt; if (a.fresh.t <= 0) a.fresh = null; else { g.globalAlpha = a.fresh.t * 3; g.fillStyle = '#fff'; for (const [x, y] of a.fresh.set) g.fillRect(x * BK, y * BK, BK, BK); g.globalAlpha = 1; } }
      if (!cl && !s.over) {
        const hue = BK_HUES[B.TYPES.indexOf(s.piece.t) + 1], near = (speed) => 1 - Math.exp(-dt * speed); if (!a.see || calmMotion()) a.see = { x: s.piece.x, y: s.piece.y }; a.see.x += (s.piece.x - a.see.x) * near(BK_ASIDE); a.see.y += (s.piece.y - a.see.y) * near(BK_FALL);
        g.lineWidth = 1.1; g.strokeStyle = hue; g.globalAlpha = 0.55; for (const [x, y] of B.cellsOf(B.ghost(s))) if (y >= 0) { arRound(g, x * BK + 1.6, y * BK + 1.6, BK - 3.2, BK - 3.2, 3); g.stroke(); } g.globalAlpha = 1;
        g.save(); g.beginPath(); g.rect(0, 0, 160, 320); g.clip(); for (const [x, y] of B.cellsOf(s.piece)) box((x + a.see.x - s.piece.x) * BK, (y + a.see.y - s.piece.y) * BK, hue); g.restore();
      }
      const cx = 160 + BK_SIDE / 2; arText(g, 'NEXT', cx, 16, 9, pal.muted, 700); if (s.next) { const set = B.cellsOf({ t: s.next, r: 0, x: 0, y: 0 }), xs = set.map((q) => q[0]), ys = set.map((q) => q[1]), ox = cx - ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * BK, oy = 50 - ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * BK; for (const [x, y] of set) box(ox + x * BK, oy + y * BK, BK_HUES[B.TYPES.indexOf(s.next) + 1]); }
      for (const [i, [t, v]] of [['SCORE', s.score], ['LINES', s.lines], ['LEVEL', Math.floor(s.lines / 10) + 1]].entries()) { arText(g, t, cx, 108 + i * 44, 9, pal.muted, 700); arText(g, String(v), cx, 123 + i * 44, 14, pal.text, 700); }
    },
  };
  function blocksPane() { const p = pane('blocks'); gy.bl = Games2.blocks.start(Math.random); gy.blAt = 0; const a = arGame(p, blocksGame); a.trails = []; blPaint(); return p; }

  // ---- Bricks, Rocks, Rally, Climb: rules in web/arcade.js ----
  /** What all four have in common: the state, the keys that are held, a step, its sounds and sparks. */
  function arRules(id, name, R, more) {
    return {
      id, name, w: R.W, h: R.H, over: (a) => a.s.over, start: (a) => { a.s = R.start(Math.random, more.level ? more.level() : undefined); more.note(a); },
      paused: (a) => more.note(a),
      step(a, dt) {
        const h = a.held, inp = { left: h.has('left'), right: h.has('right'), up: h.has('up'), down: h.has('down'), up2: h.has('up2'), down2: h.has('down2'), fire: h.has('fire'), tap: a.inp.tap, x: a.inp.x, y: a.inp.y }; a.inp.tap = false;
        const n = Math.max(1, Math.ceil(dt / Arcade.MAX_DT)); let some = false;
        for (let i = 0; i < n && !a.s.over; i++) { for (const e of R.step(a.s, inp, dt / n, Math.random)) { some = true; more.on(a, e); } inp.tap = false; }
        if (some) more.note(a); if (a.s.over && a.on) more.end(a);
      },
      ...more,
    };
  }
  const BR = Arcade.bricks, DROP_LOOK = { wide: ['↔', '#4fc3f7'], balls: ['⋮', '#ffd54f'], slow: ['◷', '#81c784'], life: ['♥', '#ef6f6c'] };
  const bricksGame = arRules('bricks', 'Bricks', BR, {
    point: true, how: 'Mouse or ← →. Space sends the ball off', label: 'Bricks. The mouse or the arrow keys move the paddle, Space sends the ball off, P pauses',
    ends: (a) => `${a.s.score} points`, note: (a) => a.say(a.on || a.begun ? `${arHearts(a.s.lives)} · ${a.s.score} · wall ${a.s.level}` : 'Mouse or arrows · Space · P pauses', arLast('bricksBest')), end: (a) => arEnd(a, 'bricksBest', a.s.score),
    on(a, [what, x, y, more]) {
      if (what === 'brick') { a.spark(x, y, 9, AR_HUES[more % AR_HUES.length], 95, 0.5); sfx('pop', 0.6); } else if (what === 'tough') { a.spark(x, y, 4, '#cfd6e4', 70, 0.3); sfx('tick', 0.8); } else if (what === 'pad') { sfx('bounce', 0.35); a.bump = 1; } else if (what === 'wall') sfx('tick', 0.15);
      else if (what === 'take') { a.pop(x, y - 12, { wide: 'Wider', balls: 'More balls', slow: 'Slower', life: '+1 life' }[more], DROP_LOOK[more][1]); sfx('snap'); } else if (what === 'lost') { a.shake(8); a.trail = []; } else if (what === 'level') { a.pop(x, y, `Wall ${a.s.level}`, a.pal.text); sfx('win'); a.trail = []; }
    },
    draw(a, g, dt) {
      const s = a.s, pal = a.pal; a.bump = Math.max(0, (a.bump || 0) - dt * 7);
      arLayer(a, g, `${s.level} ${s.bricks.length} ${s.bricks.filter((k) => k.hp === 2).length}`, (g) => { for (const k of s.bricks) { const hard = !Number.isFinite(k.hp), hue = hard ? (pal.light ? '#9aa4b8' : '#59637a') : AR_HUES[k.row % AR_HUES.length]; g.fillStyle = hue; arRound(g, k.x, k.y, BR.BW, BR.BH, 3); g.fill(); g.fillStyle = '#ffffff44'; g.fillRect(k.x + 3, k.y + 1.6, BR.BW - 6, 1.8); if (k.hp === 2) { g.strokeStyle = '#ffffffb0'; g.lineWidth = 1.2; arRound(g, k.x + 2, k.y + 2, BR.BW - 4, BR.BH - 4, 2); g.stroke(); } } });
      for (const d of s.drops) { const [t, hue] = DROP_LOOK[d.kind]; g.fillStyle = hue; arRound(g, d.x - 9, d.y - 7, 18, 14, 7); g.fill(); arText(g, t, d.x, d.y + 0.5, 10, '#10131b', 800); }
      a.trail = a.trail || []; for (const b of s.balls) if (a.on && !s.held && !calmMotion()) a.trail.push({ x: b.x, y: b.y, t: 0.16 }); a.trail = a.trail.filter((q) => (q.t -= dt) > 0).slice(-90); g.fillStyle = pal.accent; for (const q of a.trail) { g.globalAlpha = q.t * 1.6; g.beginPath(); g.arc(q.x, q.y, BR.R * (0.35 + q.t * 3.6), 0, 7); g.fill(); } g.globalAlpha = 1;
      const y = BR.PAD_Y + a.bump * 2; g.fillStyle = pal.accent; arRound(g, s.pad.x - s.pad.w / 2, y, s.pad.w, BR.PAD_H, 4); g.fill(); g.fillStyle = '#ffffff55'; g.fillRect(s.pad.x - s.pad.w / 2 + 4, y + 1.4, s.pad.w - 8, 1.6);
      g.fillStyle = pal.light ? '#1b2233' : '#fff'; for (const b of s.balls) { g.beginPath(); g.arc(b.x, b.y, BR.R, 0, 7); g.fill(); }
      if (s.held && a.on) arText(g, 'Space or click', BR.W / 2, 215, 11, pal.muted);
    },
  });
  const RK = Arcade.rocks;
  const rocksGame = arRules('rocks', 'Rocks', RK, {
    how: '← → turn · ↑ push · Space shoots', label: 'Rocks. Left and right turn the ship, Up pushes, Space shoots, P pauses', ends: (a) => `${a.s.score} points`, end: (a) => arEnd(a, 'rocksBest', a.s.score),
    note: (a) => a.say(a.on || a.begun ? `${arHearts(a.s.lives)} · ${a.s.score} · wave ${a.s.level}` : '← → ↑ and Space · P pauses', arLast('rocksBest')),
    on(a, [what, x, y, more]) { if (what === 'rock') { a.spark(x, y, 5 + more * 5, a.pal.light ? '#6a7690' : '#c3cbdc', 60 + more * 22, 0.7); a.shake(more * 1.6); sfx('bounce', more / 3); } else if (what === 'shot') sfx('tick', 0.5); else if (what === 'crash') { a.spark(x, y, 34, '#ffb74d', 150, 0.9); a.shake(12); sfx('lose'); } else if (what === 'life') { a.pop(x, y - 14, '+1 ship', '#81c784'); sfx('win'); } else if (what === 'level') a.pop(x, y - 40, `Wave ${a.s.level}`, a.pal.text); },
    draw(a, g, dt) {
      const s = a.s, pal = a.pal, ink = pal.light ? '#39435a' : '#d8deeb'; if (!a.stars) a.stars = Array.from({ length: 60 }, () => [Math.random() * RK.W, Math.random() * RK.H, 0.3 + Math.random() * 0.8]);
      g.fillStyle = pal.light ? '#c3cbdc' : '#5a6580'; for (const [x, y, r] of a.stars) g.fillRect(x, y, r, r);
      g.lineJoin = 'round'; const wide = (o, r, f) => { for (const ox of [0, o.x < r ? RK.W + 2 * r : o.x > RK.W - r ? -RK.W - 2 * r : 0]) for (const oy of [0, o.y < r ? RK.H + 2 * r : o.y > RK.H - r ? -RK.H - 2 * r : 0]) { g.save(); g.translate(o.x + ox, o.y + oy); f(); g.restore(); if (!oy) continue; } };
      for (const r of s.rocks) wide(r, RK.SIZES[r.size], () => { g.rotate(r.a); g.beginPath(); r.shape.forEach((k, i) => { const w = (i / r.shape.length) * Math.PI * 2, d = RK.SIZES[r.size] * k; g.lineTo(Math.cos(w) * d, Math.sin(w) * d); }); g.closePath(); g.fillStyle = pal.light ? '#cdd4e2' : '#232b3d'; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke(); });
      g.fillStyle = '#ffd54f'; for (const b of s.shots) { g.beginPath(); g.arc(b.x, b.y, 1.9, 0, 7); g.fill(); }
      if (s.gone <= 0 && !s.over && !(s.safe && Math.sin(a.t * 22) > 0.2 && a.on)) wide(s.ship, RK.SHIP_R, () => { g.rotate(s.ship.a); if (s.push && a.on) { g.fillStyle = '#ffb74d'; g.beginPath(); g.moveTo(-6, -3); g.lineTo(-12 - Math.random() * 6, 0); g.lineTo(-6, 3); g.fill(); } g.beginPath(); g.moveTo(10, 0); g.lineTo(-7, -6.5); g.lineTo(-4, 0); g.lineTo(-7, 6.5); g.closePath(); g.fillStyle = pal.accent; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.2; g.stroke(); });
      void dt;
    },
  });
  const RY = Arcade.rally, ryTwo = () => gBest().rallyLevel === 'two';
  const rallyGame = arRules('rally', 'Rally', RY, {
    point: true, keys: {}, level: () => gBest().rallyLevel || 'good', how: 'Mouse, W S or ↑ ↓. First to seven', label: 'Rally. The mouse, W and S or the arrow keys move your bat; first to seven wins. P pauses', ends: (a) => (a.s.level === 'two' ? `${a.s.won === 1 ? 'Left' : 'Right'} wins` : a.s.won === 1 ? 'You win!' : 'The computer wins'),
    note: (a) => { const r = gBest().rally || { w: 0, l: 0 }; a.say(a.s.level === 'two' ? 'Left: W and S · Right: ↑ and ↓' : 'Hit it with the edge of the bat to send it off at an angle', a.s.level === 'two' ? '' : `Won ${r.w} · lost ${r.l}`); },
    end(a) { a.play(false); if (a.s.level !== 'two') { const g = gBest(); g.rally = g.rally && typeof g.rally === 'object' ? g.rally : { w: 0, l: 0 }; if (a.s.won === 1) g.rally.w++; else g.rally.l++; gSave(); } sfx(a.s.level === 'two' || a.s.won === 1 ? 'win' : 'lose'); if (a.s.won === 1 && a.s.level !== 'two') petReact('Well played!'); this.note(a); },
    key(a, k, e) { if (!ryTwo() || !/^Arrow(Up|Down)$/.test(e.key)) return false; const to = e.key === 'ArrowUp' ? 'up2' : 'down2'; a.held.delete(k); a.held.add(to); return true; }, // two people: the arrows are the right bat
    up(a, k) { if (k === 'up') a.held.delete('up2'); if (k === 'down') a.held.delete('down2'); },
    on(a, [what, x, y, more]) { if (what === 'bat') { a.spark(x, y, 7, more > 0 ? a.pal.accent : '#ef6f6c', 90, 0.35); sfx('bounce', Math.min(1, 0.3 + a.s.hits / 20)); a.shake(Math.min(4, a.s.hits / 6)); } else if (what === 'wall') sfx('tick', 0.2); else if (what === 'point') { a.spark(x, y, 24, more === 1 ? a.pal.accent : '#ef6f6c', 150, 0.7); a.shake(6); sfx(more === 1 ? 'pop' : 'click'); a.trail = []; } },
    draw(a, g, dt) {
      const s = a.s, pal = a.pal; g.fillStyle = pal.light ? '#cfd6e5' : '#262e40'; for (let y = 6; y < RY.H; y += 16) g.fillRect(RY.W / 2 - 1, y, 2, 8);
      arText(g, String(s.a), RY.W / 2 - 34, 26, 26, pal.light ? '#9aa6bd' : '#46506a', 800); arText(g, String(s.b), RY.W / 2 + 34, 26, 26, pal.light ? '#9aa6bd' : '#46506a', 800);
      a.trail = a.trail || []; if (a.on && s.wait <= 0 && !calmMotion()) a.trail.push({ x: s.ball.x, y: s.ball.y, t: 0.18 }); a.trail = a.trail.filter((q) => (q.t -= dt) > 0); g.fillStyle = pal.light ? '#5d6a86' : '#fff'; for (const q of a.trail) { g.globalAlpha = q.t * 1.5; g.beginPath(); g.arc(q.x, q.y, RY.R * (0.3 + q.t * 3.4), 0, 7); g.fill(); } g.globalAlpha = 1;
      g.fillStyle = pal.accent; arRound(g, RY.IN - RY.BAT_W / 2, s.l - RY.BAT_H / 2, RY.BAT_W, RY.BAT_H, 3); g.fill(); g.fillStyle = '#ef6f6c'; arRound(g, RY.W - RY.IN - RY.BAT_W / 2, s.r - RY.BAT_H / 2, RY.BAT_W, RY.BAT_H, 3); g.fill();
      if (s.wait <= 0 || Math.sin(a.t * 18) > 0) { g.fillStyle = pal.light ? '#1b2233' : '#fff'; g.beginPath(); g.arc(s.ball.x, s.ball.y, RY.R, 0, 7); g.fill(); }
    },
  });
  const CL = Arcade.climb;
  const climbGame = arRules('climb', 'Climb', CL, {
    point: true, cls: 'tall', how: '← → or the mouse. It jumps by itself', label: 'Climb. Left and right, or the mouse, steer; it jumps by itself. P pauses', ends: (a) => `${a.s.score} m high`, end: (a) => arEnd(a, 'climbBest', a.s.score),
    note: (a) => a.say(a.on || a.begun ? `${a.s.score} m` : '← → or the mouse · P pauses', arLast('climbBest', ' m')),
    on(a, [what, x, y]) { if (what === 'jump') sfx('bounce', 0.2); else if (what === 'spring') { a.spark(x, y, 12, '#81c784', 110, 0.5); sfx('snap'); } else if (what === 'break') { a.spark(x, y, 9, '#c58b5a', 80, 0.5); sfx('click'); } else if (what === 'over') a.shake(8); },
    draw(a, g) {
      const s = a.s, pal = a.pal, high = Math.min(1, -s.cam / 9000); if (!a.air) a.air = Array.from({ length: 26 }, () => [Math.random() * CL.W, Math.random() * 640, 14 + Math.random() * 34]);
      if (a.on && Math.floor(a.t * 6) !== a.said) { a.said = Math.floor(a.t * 6); this.note(a); }
      const sky = g.createLinearGradient(0, 0, 0, CL.H), mix = (p, q) => p.map((v, i) => Math.round(v + (q[i] - v) * high)).join(); if (pal.light) { sky.addColorStop(0, `rgb(${mix([178, 208, 244], [150, 160, 220])})`); sky.addColorStop(1, `rgb(${mix([232, 240, 252], [214, 216, 246])})`); } else { sky.addColorStop(0, `rgb(${mix([26, 36, 66], [10, 9, 24])})`); sky.addColorStop(1, `rgb(${mix([52, 66, 104], [30, 24, 60])})`); } g.fillStyle = sky; g.fillRect(0, 0, CL.W, CL.H);
      g.fillStyle = pal.light ? '#ffffff' : '#ffffff'; for (const [x, y, w] of a.air) { const at = (((y - s.cam * 0.25) % 640) + 640) % 640 - 160; g.globalAlpha = pal.light ? 0.5 : 0.07; arRound(g, x - w / 2, at, w, w * 0.32, w * 0.16); g.fill(); } g.globalAlpha = 1;
      for (const l of s.ledges) { const y = l.y - s.cam; g.globalAlpha = l.gone ? 0.5 : 1; g.fillStyle = { still: pal.accent, moving: '#ffb74d', weak: '#c58b5a', spring: pal.accent }[l.kind]; arRound(g, l.x, y, CL.LEDGE, CL.LEDGE_H, 3.5); g.fill(); g.fillStyle = '#ffffff4d'; g.fillRect(l.x + 4, y + 1.3, CL.LEDGE - 8, 1.5); if (l.kind === 'weak') { g.strokeStyle = '#0005'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(l.x + 18, y); g.lineTo(l.x + 23, y + 4); g.lineTo(l.x + 21, y + 7); g.stroke(); } if (l.kind === 'spring') { g.strokeStyle = '#81c784'; g.lineWidth = 2.4; g.beginPath(); for (let i = 0; i < 4; i++) g.lineTo(l.x + CL.LEDGE / 2 + (i % 2 ? 6 : -6), y - i * 2.6); g.stroke(); } g.globalAlpha = 1; }
      const q = s.squash, sx = 1 + q * 0.28 - Math.min(0.16, Math.abs(s.vy) / 3200), sy = 1 - q * 0.26 + Math.min(0.2, Math.abs(s.vy) / 2600);
      for (const ox of [0, s.x < 14 ? CL.W : s.x > CL.W - 14 ? -CL.W : 0]) { g.save(); g.translate(s.x + ox, s.y - s.cam + CL.R); g.scale(sx, sy); g.translate(0, -CL.R); g.fillStyle = '#ff8a65'; g.beginPath(); g.arc(0, 0, CL.R, 0, 7); g.fill(); g.fillStyle = '#fff'; for (const k of [-3.2, 3.2]) { g.beginPath(); g.arc(k + s.face * 1.6, -2, 2.5, 0, 7); g.fill(); } g.fillStyle = '#20242e'; for (const k of [-3.2, 3.2]) { g.beginPath(); g.arc(k + s.face * 2.5, -2 + Math.max(-1, Math.min(1, s.vy / 300)), 1.2, 0, 7); g.fill(); } g.restore(); if (!ox) continue; }
    },
  });
  function arcadePanes() {
    return [bricksGame, rocksGame, rallyGame, climbGame].map((o) => {
      const p = pane(o.id);
      if (o.id === 'rally') { const top = el('div', 'g-top'), level = el('select', 'input wg-mini g-level'); level.setAttribute('aria-label', 'Who plays'); for (const [v, t] of [['easy', 'Computer: easy'], ['good', 'Computer: good'], ['hard', 'Computer: hard'], ['two', 'Two players']]) level.append(new Option(t, v)); level.value = gBest().rallyLevel || 'good'; level.onchange = () => { gBest().rallyLevel = level.value; gSave(); const a = arUI.all.get('rally'); a.play(false); a.begun = false; o.start(a); a.paint(); a.c.focus(); }; top.append(el('span', 'set-hint', 'First to seven'), level); p.append(top); }
      const a = arGame(p, o); o.start(a); a.paint(); return p;
    });
  }
  /** The tab of a game was left, or the card changed its size. */
  function arcadeShown(tab) { for (const [id, a] of arUI.all) { if (id !== tab && a.on) a.play(false); if (id !== tab) a.layer = null; if (id === tab) { a.k = 0; if (!a.on) a.paint(); } } }
  window.heliumDiagnostics.arcade = () => ({ on: arUI.on ? arUI.on.o.id : null, ms: Math.round(arUI.ms * 100) / 100, frames: arUI.frames, games: Object.fromEntries([...arUI.all].map(([id, a]) => [id, { on: a.on, raf: !!a.raf, size: [a.c.width, a.c.height], over: a.o.over(a), score: a.s ? a.s.score : undefined, sparks: a.sparks.length }])) });
  window.heliumDiagnostics.arcadeState = (id) => { const a = arUI.all.get(id); return a && a.s; };
