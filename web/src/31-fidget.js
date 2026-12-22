  // ---------- fidget toys (Widgets panel) ----------
  // A spinner to flick, a ball to throw and a sheet of bubbles to pop: something for a hand to
  // do while talking. Nothing is saved and nothing is fetched. The card is built once and
  // handed back on every repaint of the panel, so a spin or a throw is not cut short. One
  // animation loop runs only while something is moving and the panel can be seen.
  const FIDGET_BALL_R = 14; // pixels
  const FIDGET_POPS = 30; // bubbles on the sheet (6 across, 5 down)
  const FIDGET_FLICK_MS = 120; // a flick or throw is measured over the last this many milliseconds
  const FIDGET_TABS = [['spin', 'Spinner'], ['ball', 'Ball'], ['pop', 'Pop']];
  const fidget = { card: null, tab: 'spin', raf: 0, last: 0, spin: { angle: 0, speed: 0 }, ball: null, held: null, popped: 0, pops: 0 };
  const fidgetCalm = () => document.body.classList.contains('calm');
  const fidgetSeen = () => !!fidget.card && fidget.card.isConnected && !$('#widgets').hidden && !document.hidden;
  const fidgetMoving = () => (fidget.tab === 'spin' && fidget.spin.speed !== 0 && fidget.held !== 'spin') || (fidget.tab === 'ball' && fidget.ball && !fidget.ball.rest && fidget.held !== 'ball');

  function fidgetDraw() {
    const c = fidget.card;
    if (!c) return;
    c.querySelector('.fg-spinner').style.transform = `rotate(${fidget.spin.angle.toFixed(1)}deg)`;
    const ball = c.querySelector('.fg-ball');
    if (fidget.ball) ball.style.transform = `translate(${(fidget.ball.x - FIDGET_BALL_R).toFixed(1)}px, ${(fidget.ball.y - FIDGET_BALL_R).toFixed(1)}px)`;
  }
  const FIDGET_KNOCK = 60; // pixels per second: a softer touch on a wall makes no sound
  // a tick each time one of the three lobes passes the top (every 120 degrees turned)
  function fidgetTicks(from, to, speed) {
    if (!speed) return;
    const lobe = (a) => Math.floor(a / 120);
    if (lobe(from) !== lobe(to)) sfx('tick', Math.abs(speed) / Fidget.SPIN_MAX * 3);
  }
  function fidgetTick(now) {
    fidget.raf = 0;
    if (!fidgetSeen() || !fidgetMoving()) return; // nothing to animate: the loop ends here
    const dt = Math.min(Fidget.STEP_MAX, Math.max(0, (now - fidget.last) / 1000));
    fidget.last = now;
    if (fidget.tab === 'spin') {
      const before = fidget.spin.angle;
      fidget.spin = Fidget.spinStep(fidget.spin, dt, fidgetCalm() ? 0.97 : undefined);
      fidgetTicks(before, fidget.spin.angle, fidget.spin.speed);
    } else {
      const arena = fidget.card.querySelector('.fg-arena');
      fidget.ball = Fidget.ballStep(fidget.ball, dt, { w: arena.clientWidth, h: arena.clientHeight }, FIDGET_BALL_R);
      if (fidget.ball.hit > FIDGET_KNOCK) sfx('bounce', fidget.ball.hit / Fidget.BALL_MAX * 2);
    }
    fidgetDraw();
    fidget.raf = requestAnimationFrame(fidgetTick);
  }
  function fidgetRun() {
    if (fidget.raf || !fidgetSeen() || !fidgetMoving()) return;
    fidget.last = performance.now();
    fidget.raf = requestAnimationFrame(fidgetTick);
  }
  function fidgetShow(tab) {
    fidget.tab = tab;
    const c = fidget.card;
    c.querySelectorAll('.fg-tab').forEach((b) => { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false'); });
    c.querySelectorAll('.fg-pane').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
    if (tab === 'ball') {
      const arena = c.querySelector('.fg-arena');
      if (!fidget.ball) fidget.ball = { x: arena.clientWidth / 2 || 120, y: FIDGET_BALL_R, vx: 0, vy: 0, rest: false };
      fidgetDraw();
    }
    fidgetRun();
  }
  // ---------- sounds for the toys and games (2.7) ----------
  // Every sound is made here from tones and a little noise (no sound files, nothing fetched).
  // One audio context is made the first time a sound plays and reused; the noise is one short
  // buffer made once. At most SFX_PER_SEC sounds start a second, so a fast spin cannot pile up
  // audio nodes; each node is released by the browser once its sound has ended. If the computer
  // has no sound device, nothing happens. Off with the toys' Sound button (settings.fidgetSound).
  const SFX_PER_SEC = 30;
  const sfxState = { last: 0, count: 0, noise: null };
  function sfxCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = fidget.audio || (fidget.audio = new AC());
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function sfxNoise(ctx) {
    if (sfxState.noise) return sfxState.noise;
    const n = Math.floor(ctx.sampleRate * 0.25), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return (sfxState.noise = buf);
  }
  // one tone: frequency from f0 to f1 over `len` seconds, at volume `vol`, starting `at` seconds from now
  function sfxTone(ctx, { type = 'sine', f0, f1 = f0, len, vol, at = 0 }) {
    const t = ctx.currentTime + at, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + len);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + len);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + len + 0.01);
  }
  // a burst of filtered noise: card slides, dice rattle, the thud of a ball
  function sfxHiss(ctx, { freq, q = 1, len, vol, at = 0, type = 'bandpass' }) {
    const t = ctx.currentTime + at, src = ctx.createBufferSource(), filt = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = sfxNoise(ctx);
    filt.type = type; filt.frequency.value = freq; filt.Q.value = q;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + len);
    src.connect(filt).connect(gain).connect(ctx.destination);
    src.start(t, Math.random() * 0.1);
    src.stop(t + len + 0.01);
  }
  // `kind`: pop, tick (spinner), bounce (ball), card, deal, dice, snap, win, lose, click. `strength` 0..1.
  function sfx(kind, strength = 1) {
    if (state.settings.fidgetSound === false) return;
    const now = performance.now();
    if (now - sfxState.last > 1000) { sfxState.last = now; sfxState.count = 0; }
    if (++sfxState.count > SFX_PER_SEC) return;
    const v = Math.min(1, Math.max(0.05, strength));
    try {
      const ctx = sfxCtx();
      if (!ctx) return;
      if (kind === 'pop') sfxTone(ctx, { f0: 520 + Math.random() * 160, f1: 140, len: 0.09, vol: 0.16 });
      else if (kind === 'tick') { sfxTone(ctx, { type: 'triangle', f0: 1700 + 900 * v, f1: 900, len: 0.025, vol: 0.03 + 0.05 * v }); }
      else if (kind === 'bounce') { sfxTone(ctx, { f0: 190 + 120 * v, f1: 70, len: 0.12, vol: 0.12 + 0.25 * v }); sfxHiss(ctx, { freq: 500, len: 0.05, vol: 0.05 + 0.12 * v, type: 'lowpass' }); }
      else if (kind === 'card') sfxHiss(ctx, { freq: 2600, q: 0.8, len: 0.07, vol: 0.12 });
      else if (kind === 'deal') { for (let i = 0; i < 6; i++) sfxHiss(ctx, { freq: 2400 + i * 80, q: 0.8, len: 0.05, vol: 0.09, at: i * 0.06 }); }
      else if (kind === 'dice') { const n = 5 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) sfxHiss(ctx, { freq: 1800 + Math.random() * 1600, q: 4, len: 0.035, vol: 0.08 + Math.random() * 0.08, at: i * (0.045 + Math.random() * 0.04) }); }
      else if (kind === 'snap') { sfxHiss(ctx, { freq: 3200, q: 0.6, len: 0.06, vol: 0.2 }); sfxTone(ctx, { type: 'square', f0: 880, f1: 660, len: 0.08, vol: 0.05 }); }
      else if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => sfxTone(ctx, { type: 'triangle', f0: f, len: 0.22, vol: 0.09, at: i * 0.09 }));
      else if (kind === 'lose') [392, 330, 262].forEach((f, i) => sfxTone(ctx, { type: 'triangle', f0: f, len: 0.25, vol: 0.08, at: i * 0.12 }));
      else sfxTone(ctx, { type: 'triangle', f0: 660, f1: 440, len: 0.05, vol: 0.06 });
      fidget.sounds = (fidget.sounds || 0) + 1;
      sfxState.kinds = sfxState.kinds || {};
      sfxState.kinds[kind] = (sfxState.kinds[kind] || 0) + 1;
    } catch { /* no sound device: the toy or game still works */ }
  }
  window.heliumDiagnostics.sfx = () => ({ ...(sfxState.kinds || {}) });
  function fidgetPopSound() { sfx('pop'); }
  function fidgetPopCount() {
    const c = fidget.card;
    c.querySelector('.fg-count').textContent = fidget.popped === FIDGET_POPS ? 'All popped. Turn the sheet over.' : `${fidget.popped} of ${FIDGET_POPS} popped`;
  }
  function fidgetCard() {
    if (fidget.card) { queueMicrotask(fidgetRun); return fidget.card; }
    const card = el('section', 'wg fg');
    fidget.card = card;
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Fidget'));
    const tabs = el('div', 'fg-tabs');
    tabs.setAttribute('role', 'tablist');
    for (const [key, label] of FIDGET_TABS) {
      const b = el('button', 'fg-tab', label);
      b.type = 'button';
      b.dataset.tab = key;
      b.setAttribute('role', 'tab');
      b.onclick = () => fidgetShow(key);
      tabs.append(b);
    }
    head.append(tabs);
    card.append(head);

    // spinner: drag round the centre to turn it, let go to keep it spinning
    const spinPane = el('div', 'fg-pane fg-spin-pane');
    spinPane.dataset.pane = 'spin';
    const spinner = el('button', 'fg-spinner');
    spinner.type = 'button';
    spinner.setAttribute('aria-label', 'Spinner. Drag to spin, or press Space for a flick');
    for (let i = 0; i < 3; i++) { const lobe = el('span', 'fg-lobe'); lobe.style.transform = `rotate(${i * 120}deg) translateY(-34px)`; spinner.append(lobe); }
    spinner.append(el('span', 'fg-hub'));
    const angleAt = (e) => { const r = spinPane.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
    let trail = [];
    const turn = (a, b) => { let d = b - a; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };
    spinner.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      fidget.held = 'spin';
      fidget.spin.speed = 0;
      trail = [{ t: performance.now(), a: angleAt(e) }];
      try { spinner.setPointerCapture(e.pointerId); } catch { /* the drag still works while the pointer stays on the spinner */ }
    });
    spinner.addEventListener('pointermove', (e) => {
      if (fidget.held !== 'spin') return;
      const now = performance.now(), a = angleAt(e), prev = trail[trail.length - 1];
      const was = fidget.spin.angle;
      fidget.spin.angle = (((fidget.spin.angle + turn(prev.a, a)) % 360) + 360) % 360;
      fidgetTicks(was, fidget.spin.angle, 600); // turning it by hand ticks too
      trail.push({ t: now, a });
      while (trail.length > 2 && now - trail[0].t > FIDGET_FLICK_MS) trail.shift();
      fidgetDraw();
    });
    const letGoSpin = () => {
      if (fidget.held !== 'spin') return;
      fidget.held = null;
      const first = trail[0], last = trail[trail.length - 1];
      let total = 0;
      for (let i = 1; i < trail.length; i++) total += turn(trail[i - 1].a, trail[i].a);
      const secs = Math.max(0.016, (last.t - first.t) / 1000);
      fidget.spin.speed = trail.length > 1 ? Math.max(-Fidget.SPIN_MAX, Math.min(Fidget.SPIN_MAX, total / secs)) : 0;
      fidgetRun();
    };
    spinner.addEventListener('pointerup', letGoSpin);
    spinner.addEventListener('pointercancel', letGoSpin);
    spinner.addEventListener('lostpointercapture', letGoSpin);
    spinner.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); fidget.spin.speed = Math.min(Fidget.SPIN_MAX, Math.abs(fidget.spin.speed) + 900); fidgetRun(); } });
    spinPane.append(spinner);

    // ball: pick it up, throw it, watch it bounce off the walls
    const ballPane = el('div', 'fg-pane');
    ballPane.dataset.pane = 'ball';
    const arena = el('div', 'fg-arena');
    const ball = el('button', 'fg-ball');
    ball.type = 'button';
    ball.setAttribute('aria-label', 'Ball. Drag and let go to throw it, or press Space to toss it');
    let path = [];
    const spot = (e) => { const r = arena.getBoundingClientRect(); return { x: Math.max(FIDGET_BALL_R, Math.min(r.width - FIDGET_BALL_R, e.clientX - r.left)), y: Math.max(FIDGET_BALL_R, Math.min(r.height - FIDGET_BALL_R, e.clientY - r.top)) }; };
    ball.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      fidget.held = 'ball';
      path = [{ t: performance.now(), ...spot(e) }];
      try { ball.setPointerCapture(e.pointerId); } catch { /* as for the spinner */ }
    });
    ball.addEventListener('pointermove', (e) => {
      if (fidget.held !== 'ball') return;
      const now = performance.now(), p = spot(e);
      fidget.ball = { x: p.x, y: p.y, vx: 0, vy: 0, rest: false };
      path.push({ t: now, ...p });
      while (path.length > 2 && now - path[0].t > FIDGET_FLICK_MS) path.shift();
      fidgetDraw();
    });
    const letGoBall = () => {
      if (fidget.held !== 'ball') return;
      fidget.held = null;
      const a = path[0], b = path[path.length - 1], secs = Math.max(0.016, (b.t - a.t) / 1000);
      const cap = (v) => Math.max(-Fidget.BALL_MAX, Math.min(Fidget.BALL_MAX, v));
      fidget.ball = { ...fidget.ball, vx: path.length > 1 ? cap((b.x - a.x) / secs) : 0, vy: path.length > 1 ? cap((b.y - a.y) / secs) : 0, rest: false };
      fidgetRun();
    };
    ball.addEventListener('pointerup', letGoBall);
    ball.addEventListener('pointercancel', letGoBall);
    ball.addEventListener('lostpointercapture', letGoBall);
    ball.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); fidget.ball = { ...fidget.ball, vx: (fidget.pops++ % 2 ? -1 : 1) * 520, vy: -900, rest: false }; fidgetRun(); } });
    arena.append(ball);
    ballPane.append(arena);

    // pop sheet: press each bubble in; when all are in, turn the sheet over
    const popPane = el('div', 'fg-pane');
    popPane.dataset.pane = 'pop';
    const sheet = el('div', 'fg-sheet');
    for (let i = 0; i < FIDGET_POPS; i++) {
      const b = el('button', 'fg-pop');
      b.type = 'button';
      b.setAttribute('aria-label', `Bubble ${i + 1}`);
      b.setAttribute('aria-pressed', 'false');
      b.onclick = () => {
        if (b.classList.contains('in')) return;
        b.classList.add('in');
        fidgetPopSound();
        b.setAttribute('aria-pressed', 'true');
        fidget.popped++;
        fidgetPopCount();
      };
      // dragging across the sheet with the button held pops as it goes
      b.addEventListener('pointerenter', (e) => { if (e.buttons === 1) b.click(); });
      sheet.append(b);
    }
    const foot = el('div', 'fg-foot');
    const flip = el('button', 'btn ghost wg-mini', 'Turn over');
    flip.type = 'button';
    flip.title = 'Start again with every bubble out';
    flip.onclick = () => { sheet.querySelectorAll('.fg-pop').forEach((b) => { b.classList.remove('in'); b.setAttribute('aria-pressed', 'false'); }); fidget.popped = 0; fidgetPopCount(); };
    const sound = el('button', 'btn ghost wg-mini', state.settings.fidgetSound === false ? 'Sound off' : 'Sound on');
    sound.type = 'button';
    sound.id = 'fg-sound';
    sound.setAttribute('aria-pressed', state.settings.fidgetSound === false ? 'false' : 'true');
    sound.onclick = () => { state.settings.fidgetSound = state.settings.fidgetSound === false; save(); sound.textContent = state.settings.fidgetSound ? 'Sound on' : 'Sound off'; sound.setAttribute('aria-pressed', String(state.settings.fidgetSound)); };
    const btns = el('span', 'g-tools');
    btns.append(sound, flip);
    foot.append(el('span', 'set-hint fg-count'), btns);
    popPane.append(sheet, foot);

    card.append(spinPane, ballPane, popPane);
    fidgetPopCount();
    fidgetShow(fidget.tab);
    return card;
  }
  function wireFidget() {
    // coming back to the window or the panel picks a spin or a throw up where it stopped
    document.addEventListener('visibilitychange', fidgetRun);
    window.heliumDiagnostics.fidget = () => ({ tab: fidget.tab, running: !!fidget.raf, angle: fidget.spin.angle, speed: fidget.spin.speed, ball: fidget.ball ? { ...fidget.ball } : null, popped: fidget.popped, sounds: fidget.sounds || 0 });
  }
