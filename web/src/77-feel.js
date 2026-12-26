  // ---------- how things move (3.3.2) ----------
  // Three things a Mac does: scroll bars that are only there while they are needed, a soft bounce
  // at the end of a scroll, and windows that grow out of what was pressed. All three are quiet
  // additions: with "Less motion" nothing bounces or grows, and bars can be set to stay.
  //
  // Ownership: no element is held for longer than its fade or bounce. `feel.bars` is a WeakMap.
  const BAR_STAY_MS = 900; // how long a scroll bar stays after the last movement
  const BAR_EDGE_PX = 16; // the pointer this near the edge brings it back, so it can be held
  const BOUNCE_MAX_PX = 46;
  const BOUNCE_MOST_PX = 90; // never further than this, however hard it is thrown
  const BOUNCE_PULL_MAX = 260; // more turns of the wheel than this change nothing
  const BOUNCE_W = 15; // the spring, in 1/s: higher is stiffer. It is damped just enough not to swing
  const BOUNCE_HOLD_MS = 90; // no wheel for this long: the pull starts to give…
  const BOUNCE_LET_MS = 90; // …and is down to a third after this
  const BOUNCE_HIT_MIN = 500; // px per second: arriving slower than this does not bounce
  const BOUNCE_HIT_MAX = 1100;
  // what never bounces: text being written, canvases with their own panning, dialogs, calendars (the
  // wheel turns the page there), and web pages
  const BOUNCE_NOT = '.monaco-editor, .modal, textarea, input, select, [contenteditable="true"], .wall, .month, .year, .tg-scroll, .split, .ctx-menu, .sheet-scroll, .board, canvas';
  const feel = { bars: new WeakMap(), near: null, bounce: null, wheel: 0 };

  // ----- scroll bars that fade -----
  function barShow(n) {
    if (!n || n.nodeType !== 1) return;
    n.classList.add('sb-on');
    clearTimeout(feel.bars.get(n));
    feel.bars.set(n, setTimeout(() => { if (feel.near === n) return barShow(n); n.classList.remove('sb-on'); }, BAR_STAY_MS));
  }
  const scrolls = (n, axis) => { const s = getComputedStyle(n), o = axis === 'x' ? s.overflowX : s.overflowY; return (o === 'auto' || o === 'scroll') && (axis === 'x' ? n.scrollWidth > n.clientWidth + 1 : n.scrollHeight > n.clientHeight + 1); };
  function wireBars() {
    document.addEventListener('scroll', (e) => { if (state.settings.scrollBars !== 'always') barShow(e.target); }, { passive: true, capture: true });
    let last = 0;
    document.addEventListener('pointermove', (e) => {
      const now = performance.now();
      if (now - last < 60 || state.settings.scrollBars === 'always' || !(e.target instanceof Element)) return;
      last = now;
      let near = null;
      for (let n = e.target; n && n !== document.body; n = n.parentElement) {
        const r = n.getBoundingClientRect(), right = r.right - e.clientX < BAR_EDGE_PX, low = r.bottom - e.clientY < BAR_EDGE_PX;
        if ((right && scrolls(n, 'y')) || (low && scrolls(n, 'x'))) { near = n; break; }
      }
      feel.near = near;
      if (near) barShow(near);
    }, { passive: true });
    document.addEventListener('pointerleave', () => { feel.near = null; });
  }

  // ----- the bounce at the end -----
  // Macs do this themselves. Elsewhere the wheel's leftover movement pulls the scrolled box a little
  // way, less the further it goes, and a spring takes it back when the wheel stops.
  function bouncer(from) {
    for (let n = from; n && n !== document.body; n = n.parentElement) {
      if (n.matches(BOUNCE_NOT)) return null;
      if (scrolls(n, 'y')) return n;
    }
    return null;
  }
  // One spring does all of it (3.4.1): `pull` is how far the wheel asks the box to go, `x` where it
  // is and `v` how fast. A new pull, a flick that arrives at the end and letting go only change what
  // the spring is drawn towards, so nothing ever starts again from nought or jumps. It is worked out
  // on every frame the screen shows, whatever its rate.
  const rubber = (pull, most, soft) => Math.sign(pull) * most * (1 - Math.exp(-Math.abs(pull) / soft)); // stiffer the further it is pulled
  // A box that is cut off by clip-path takes the blur away from everything in it that is see-through: the browser then
  // blurs only what is inside the box. So where the page holds such parts it is not cut off (3.7.2), and slides under the
  // title bar instead. (In the Control Centre only the sheet behind the scrolled tiles is blurred.)
  const BOUNCE_SOFT = '.hd-card, .hd-hero, .dt-panel, .hd-find, .web-bar, .hd-act, .pj-strip';
  function bounceClip(n) {
    if (n.id !== 'view') return true;
    const some = n.querySelector(BOUNCE_SOFT), s = some && getComputedStyle(some);
    return !s || (s.backdropFilter || s.webkitBackdropFilter || 'none') === 'none';
  }
  function bounceOn(n) {
    if (feel.bounce && feel.bounce.n === n) return feel.bounce;
    bounceEnd();
    const b = (feel.bounce = { n, x: 0, v: 0, pull: 0, held: false, wheel: 0, last: 0, raf: 0 });
    b.clip = bounceClip(n);
    if (!b.clip && n.id === 'view') document.body.classList.add('view-bounce');
    n.style.willChange = 'transform'; // a layer of its own meanwhile: moving it paints nothing
    return b;
  }
  function bounceEnd() {
    const b = feel.bounce;
    if (!b) return;
    cancelAnimationFrame(b.raf);
    feel.bounce = null;
    b.n.style.transform = ''; b.n.style.willChange = ''; b.n.style.clipPath = ''; document.body.classList.remove('view-bounce');
  }
  function bounceRun(b) {
    if (b.raf) return;
    b.last = performance.now();
    const step = (now) => {
      b.raf = 0;
      if (feel.bounce !== b) return;
      if (!b.n.isConnected || calmMotion()) return bounceEnd();
      const ms = Math.min(48, Math.max(0, now - b.last)); b.last = now;
      wall.busy = Math.max(wall.busy, now + WALL_BUSY_MS); // how fast the living wallpaper is drawn is not judged by this
      if (!b.held) {
        if (now - b.wheel > BOUNCE_HOLD_MS) b.pull *= Math.exp(-ms / BOUNCE_LET_MS);
        const to = rubber(b.pull, BOUNCE_MAX_PX, 90);
        // in steps of at most 4 ms, so that a late frame lands where the frames it missed would have
        for (let left = ms / 1000; left > 0; left -= 0.004) {
          const dt = Math.min(0.004, left);
          b.v += (BOUNCE_W * BOUNCE_W * (to - b.x) - 2 * BOUNCE_W * b.v) * dt;
          b.x += b.v * dt;
        }
        b.x = Math.max(-BOUNCE_MOST_PX, Math.min(BOUNCE_MOST_PX, b.x));
        if (Math.abs(b.x) < 0.15 && Math.abs(b.v) < 3 && Math.abs(to) < 0.15) return bounceEnd();
      }
      b.n.style.transform = `translate3d(0, ${b.x.toFixed(2)}px, 0)`;
      // cut off where the box really ends, or it would slide over the bar above it or the one below
      if (b.clip) b.n.style.clipPath = b.x < 0 ? `inset(${(-b.x).toFixed(2)}px 0 0 0)` : `inset(0 0 ${b.x.toFixed(2)}px 0)`;
      if (!b.held) b.raf = requestAnimationFrame(step);
    };
    b.raf = requestAnimationFrame(step);
  }
  // let go: the spring takes it back from where it is
  function bounceBack() { const b = feel.bounce; if (!b) return; b.held = false; b.pull = 0; bounceRun(b); }
  // arrived at the end at `speed` px per second (positive: downwards on the screen)
  function bounceHit(n, speed) {
    if (calmMotion() || Math.abs(speed) < BOUNCE_HIT_MIN) return;
    const b = bounceOn(n);
    b.v += Math.max(-BOUNCE_HIT_MAX, Math.min(BOUNCE_HIT_MAX, speed * 0.4));
    bounceRun(b);
  }
  function wireBounce() {
    if (api && api.platform === 'darwin') return;
    document.addEventListener('wheel', (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.shiftKey || calmMotion() || !(e.target instanceof Element) || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const n = bouncer(e.target);
      const d = px(e, e.deltaY);
      feel.wheel = performance.now();
      if (!n || !d) return;
      const b = feel.bounce && feel.bounce.n === n ? feel.bounce : null;
      if (canScroll(n, d)) { if (b) b.pull = 0; return; }
      const to = b || bounceOn(n);
      if (Math.sign(to.pull) === Math.sign(d)) to.pull = 0; // turned round
      to.pull = Math.max(-BOUNCE_PULL_MAX, Math.min(BOUNCE_PULL_MAX, to.pull - d * 0.42));
      to.wheel = feel.wheel;
      bounceRun(to);
    }, { passive: true });
    // the speed of a wheel's or touchpad's scroll goes into the bounce when it reaches the end
    const run = { n: null, top: 0, at: 0, v: 0 };
    document.addEventListener('scroll', (e) => {
      const n = e.target, now = performance.now();
      if (!(n instanceof Element)) return;
      const dt = now - run.at, top = n.scrollTop;
      if (run.n !== n || dt > 120) { run.n = n; run.v = 0; } else if (dt > 0) run.v += ((top - run.top) / dt - run.v) * Math.min(1, dt / 24);
      const was = run.top; run.top = top; run.at = now;
      if (now - feel.wheel > 500 || top === was || (feel.bounce && feel.bounce.held)) return;
      if ((run.v > 0 && !canScroll(n, 1)) || (run.v < 0 && !canScroll(n, -1))) { if (bouncer(n) === n) bounceHit(n, -run.v * 1000); run.v = 0; }
    }, { passive: true, capture: true });
  }

  // ----- windows that grow out of what was pressed -----
  const GROW_FROM_MS = 700; // a dialog opened later than this has nothing to do with the press
  function wireGrow() {
    const root = document.documentElement.style;
    let timer = 0;
    document.addEventListener('pointerdown', (e) => {
      if (!(e.target instanceof Element) || e.target.closest('.modal')) return; // a dialog from a dialog opens in the middle
      root.setProperty('--from-x', `${Math.round((e.clientX - window.innerWidth / 2) * 0.86)}px`);
      root.setProperty('--from-y', `${Math.round((e.clientY - window.innerHeight / 2) * 0.86)}px`);
      root.setProperty('--from-s', '.16');
      clearTimeout(timer);
      timer = setTimeout(() => { for (const k of ['--from-x', '--from-y', '--from-s']) root.removeProperty(k); }, GROW_FROM_MS);
    }, { passive: true, capture: true });
  }
  // the way a section comes in: from the side it lies on in the bar at the top
  function viewSide(from, to) {
    const list = [...document.querySelectorAll('#mode button[data-mode]')].map((b) => b.dataset.mode);
    const a = list.indexOf(from), b = list.indexOf(to);
    document.body.style.setProperty('--in-x', a < 0 || b < 0 || a === b ? '0px' : a < b ? '26px' : '-26px');
  }
  function wireFeel() { wireBars(); wireBounce(); wireGrow(); wireGrab(); wireSlide(); wireSwitches(); wireFsBar(); }
  window.heliumDiagnostics.feel = () => ({ bouncing: !!feel.bounce, at: feel.bounce ? feel.bounce.x : 0, v: feel.bounce ? feel.bounce.v : 0, bars: document.querySelectorAll('.sb-on').length });
