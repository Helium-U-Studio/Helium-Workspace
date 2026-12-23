  // ---------- how things move (3.3.2) ----------
  // Three things a Mac does: scroll bars that are only there while they are needed, a soft bounce
  // at the end of a scroll, and windows that grow out of what was pressed. All three are quiet
  // additions: with "Less motion" nothing bounces or grows, and bars can be set to stay.
  //
  // Ownership: no element is held for longer than its fade or bounce. `feel.bars` is a WeakMap.
  const BAR_STAY_MS = 900; // how long a scroll bar stays after the last movement
  const BAR_EDGE_PX = 16; // the pointer this near the edge brings it back, so it can be held
  const BOUNCE_MAX_PX = 46;
  const BOUNCE_END_MS = 70; // no wheel for this long: let go
  const BOUNCE_BACK_MS = 420;
  // what never bounces: text being written, canvases with their own panning, dialogs, calendars (the
  // wheel turns the page there), and web pages
  const BOUNCE_NOT = '.monaco-editor, .modal, textarea, input, select, [contenteditable="true"], .wall, .month, .year, .tg-scroll, .split, .ctx-menu, .sheet-scroll, .board, canvas';
  const feel = { bars: new WeakMap(), near: null, bounce: null, from: null };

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
  function bounceBack() {
    const b = feel.bounce;
    if (!b) return;
    clearTimeout(b.timer);
    feel.bounce = null;
    if (!b.n.isConnected) return;
    b.n.style.transform = '';
    if (Math.abs(b.at) > 0.5) b.n.animate([{ transform: `translateY(${b.at}px)` }, { transform: 'none' }], { duration: BOUNCE_BACK_MS, easing: 'cubic-bezier(.18, .9, .28, 1.06)' });
    if (wall.gl) for (let t = 0; t <= BOUNCE_BACK_MS; t += 60) setTimeout(wallLater, t); // the panes on the wall come back with it
  }
  function wireBounce() {
    if (api && api.platform === 'darwin') return;
    document.addEventListener('wheel', (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.shiftKey || calmMotion() || !(e.target instanceof Element) || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const n = bouncer(e.target);
      const d = px(e, e.deltaY);
      if (feel.bounce && feel.bounce.n !== n) bounceBack();
      if (!n || !d) return;
      if (canScroll(n, d)) { if (feel.bounce) bounceBack(); return; }
      const b = feel.bounce || (feel.bounce = { n, pull: 0, at: 0, timer: 0 });
      b.pull -= d * 0.32;
      b.at = Math.sign(b.pull) * BOUNCE_MAX_PX * (1 - Math.exp(-Math.abs(b.pull) / 90)); // stiffer the further it is pulled
      n.style.transform = `translateY(${b.at.toFixed(1)}px)`;
      if (wall.gl) wallLater();
      clearTimeout(b.timer);
      b.timer = setTimeout(bounceBack, BOUNCE_END_MS);
    }, { passive: true });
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
  function wireFeel() { wireBars(); wireBounce(); wireGrow(); wireGrab(); wireSlide(); wireFsBar(); }
  window.heliumDiagnostics.feel = () => ({ bouncing: !!feel.bounce, at: feel.bounce ? feel.bounce.at : 0, bars: document.querySelectorAll('.sb-on').length });
