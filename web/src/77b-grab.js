  // ---------- dragging the page to scroll it (3.4) ----------
  // Hold the left button on empty background and drag: the page follows, glides on when let go and
  // bounces softly at its end. Only background counts: not words, controls, cards or anything else
  // that holds something. Where dragging used to select, Shift (or Ctrl) and dragging still does.
  //
  // Ownership: `grab.now` is the one drag or glide there can be. Its listeners are on the window and
  // go when the button does; the glide's animation frame goes at the next press, wheel or key.
  const GRAB_START_PX = 5; // less is a click
  const GRAB_KEEP = 0.95; // how much of its speed a glide keeps from one frame (16 ms) to the next
  const GRAB_STOP = 0.02; // px per ms: slower than this it stands still
  const GRAB_MAX = 4.5; // px per ms
  const GRAB_STALE_MS = 70; // held still this long before letting go: no glide
  const GRAB_NOT = 'a, button, input, select, textarea, label, summary, option, video, audio, canvas, iframe, img, svg, [contenteditable="true"], [draggable="true"], [role="button"], [role="slider"], [role="separator"], [data-no-grab], .monaco-editor, .wall, .tg-col, .marquee, .titlebar, .dock-bar, .ctx-menu, .pdf-pages, .sheet-scroll, .graph, .lock-screen';
  const grab = { now: null };

  const grabOn = () => state.settings.grabScroll !== false;
  const seenColour = (c) => { const m = /[/,]\s*([\d.]+)\)$/.exec(c); return c !== 'transparent' && !(m && /^(rgba|color|oklab|oklch)/.test(c) && Number(m[1]) < 0.02); };
  // something with its own surface: a card, a row, a list. The scrolled box itself is background
  function grabHolder(n, box) {
    const s = getComputedStyle(n);
    if (!seenColour(s.backgroundColor) && s.backgroundImage === 'none' && !(parseFloat(s.borderTopWidth) && parseFloat(s.borderBottomWidth) && seenColour(s.borderTopColor))) return false;
    const r = n.getBoundingClientRect(), b = box.getBoundingClientRect();
    return r.width < b.width * 0.94 || r.height < Math.min(b.height * 0.5, 120);
  }
  // are there words right under the pointer? An empty part of a paragraph's box is background too
  function grabWords(x, y, target) {
    for (const t of target.childNodes) {
      if (t.nodeType !== 3 || !t.data.trim()) continue;
      const r = document.createRange(); r.selectNodeContents(t);
      for (const b of r.getClientRects()) if (x >= b.left - 3 && x <= b.right + 3 && y >= b.top - 2 && y <= b.bottom + 2) return true;
    }
    return false;
  }
  // what would scroll if this press became a drag: { x, y } (boxes, either may be null), or null
  function grabFrom(e) {
    const t = e.target;
    if (!grabOn() || e.button !== 0 || e.pointerType === 'touch' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || !(t instanceof Element) || t.closest(GRAB_NOT)) return null;
    let x = null, y = null;
    for (let n = t; n && n !== document.documentElement; n = n.parentElement) {
      if (!x && scrolls(n, 'x')) x = n;
      if (!y && scrolls(n, 'y')) y = n;
      if (n.matches('.modal, .widgets, #cc-pop, #view, .sidebar')) break; // never what lies behind a dialog or a panel
    }
    const box = x && y ? (x.contains(y) ? y : x) : x || y;
    if (!box) return null;
    const r = box.getBoundingClientRect();
    if (e.clientX > r.left + box.clientLeft + box.clientWidth || e.clientY > r.top + box.clientTop + box.clientHeight) return null; // the scroll bar
    for (let n = t; n && n !== box; n = n.parentElement) if (grabHolder(n, box)) return null;
    return grabWords(e.clientX, e.clientY, t) ? null : { x, y };
  }
  function grabStop() {
    const g = grab.now;
    if (!g) return;
    grab.now = null;
    cancelAnimationFrame(g.raf);
    window.removeEventListener('pointermove', g.move); window.removeEventListener('pointerup', g.up); window.removeEventListener('pointercancel', g.up); window.removeEventListener('blur', g.up);
    document.body.classList.remove('grabbing');
    if (feel.bounce) bounceBack();
  }
  // pulls the box past its end: the further, the stiffer (the same feel as the wheel's bounce)
  function grabPull(n, by) {
    if (!n || calmMotion() || n.matches(BOUNCE_NOT)) return;
    const b = bounceOn(n);
    b.held = true; b.v = 0;
    b.x = rubber(by, BOUNCE_MAX_PX * 1.6, 150);
    bounceRun(b); // drawn once, with the next frame
  }
  function grabGlide(g) {
    let last = performance.now();
    const step = (now) => {
      if (grab.now !== g) return;
      const dt = Math.min(50, now - last); last = now;
      const keep = Math.pow(GRAB_KEEP, dt / 16);
      g.vx *= keep; g.vy *= keep;
      const wasX = g.x ? g.x.scrollLeft : 0, wasY = g.y ? g.y.scrollTop : 0;
      if (g.x) { g.px -= g.vx * dt; g.x.scrollLeft = g.px; if (Math.abs(g.x.scrollLeft - g.px) > 2) g.vx = 0; }
      if (g.y) {
        g.py -= g.vy * dt; g.y.scrollTop = g.py;
        if (Math.abs(g.y.scrollTop - g.py) > 2) { // the end: what speed is left goes into a small bounce
          if (!g.y.matches(BOUNCE_NOT)) bounceHit(g.y, g.vy * 1000);
          g.vy = 0;
        }
      }
      if (Math.hypot(g.vx, g.vy) < GRAB_STOP || (!g.vx && !g.vy) || (g.x && !g.x.isConnected) || (g.y && !g.y.isConnected)) { grab.now = null; return; }
      if (wasX === (g.x ? g.x.scrollLeft : 0) && wasY === (g.y ? g.y.scrollTop : 0) && Math.hypot(g.vx, g.vy) < 0.05) { grab.now = null; return; }
      g.raf = requestAnimationFrame(step);
    };
    g.raf = requestAnimationFrame(step);
  }
  function grabStart(e) {
    grabStop();
    if (e.defaultPrevented) return;
    const on = grabFrom(e);
    if (!on) return;
    const g = { ...on, raf: 0, vx: 0, vy: 0, px: on.x ? on.x.scrollLeft : 0, py: on.y ? on.y.scrollTop : 0, moving: false };
    const sx = e.clientX, sy = e.clientY, fromX = g.px, fromY = g.py;
    let lx = sx, ly = sy, lt = e.timeStamp;
    g.move = (ev) => {
      if (ev.pointerId !== undefined && ev.pointerId !== e.pointerId) return;
      if (ev.buttons === 0) return g.up(ev); // let go outside the window
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!g.moving) {
        if (Math.hypot(dx, dy) < GRAB_START_PX) return;
        g.moving = true;
        document.body.classList.add('grabbing');
      }
      const dt = Math.max(1, ev.timeStamp - lt), k = Math.min(1, dt / 40);
      const top = (v) => Math.max(-GRAB_MAX, Math.min(GRAB_MAX, v));
      g.vx += (top((ev.clientX - lx) / dt) - g.vx) * k; g.vy += (top((ev.clientY - ly) / dt) - g.vy) * k;
      lx = ev.clientX; ly = ev.clientY; lt = ev.timeStamp;
      if (g.x) { g.x.scrollLeft = fromX - dx; g.px = g.x.scrollLeft; }
      if (g.y) {
        g.y.scrollTop = fromY - dy; g.py = g.y.scrollTop;
        const over = g.py - (fromY - dy);
        if (Math.abs(over) > 2) grabPull(g.y, over); else if (feel.bounce && feel.bounce.held) grabPull(g.y, 0);
      }
    };
    g.up = (ev) => {
      const moved = g.moving, held = ev.timeStamp - lt > GRAB_STALE_MS || ev.type !== 'pointerup';
      const over = !!feel.bounce && Math.abs(feel.bounce.x) > 1;
      grabStop();
      if (!moved) return;
      // the click that ends a drag opens nothing
      const stop = (c) => { c.stopPropagation(); c.preventDefault(); };
      window.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', stop, true), 60);
      if (held || over || calmMotion() || Math.hypot(g.vx, g.vy) < GRAB_STOP * 4) return;
      if (!g.x) g.vx = 0;
      if (!g.y) g.vy = 0;
      grab.now = g;
      grabGlide(g);
    };
    grab.now = g;
    window.addEventListener('pointermove', g.move); window.addEventListener('pointerup', g.up); window.addEventListener('pointercancel', g.up); window.addEventListener('blur', g.up);
  }
  function wireGrab() {
    document.addEventListener('pointerdown', grabStart);
    // a press on anything, the wheel or a key ends a glide
    document.addEventListener('pointerdown', () => { if (grab.now) grabStop(); }, { capture: true, passive: true });
    document.addEventListener('wheel', () => { if (grab.now && !grab.now.moving) grabStop(); else if (grab.now && grab.now.raf) grabStop(); }, { capture: true, passive: true });
    document.addEventListener('keydown', () => { if (grab.now && grab.now.raf) grabStop(); }, true);
  }

  // ---------- small things that move as on a Mac (3.4) ----------
  // The highlight of a group of tabs slides from the old choice to the new one. The group may be
  // drawn afresh by the click, so the place it was at is remembered and the new highlight starts
  // there; nothing is kept once it has arrived.
  const SLIDE_GROUPS = '.views, .cc-seg, .type-toggle, .tabs';
  const SLIDE_ON = '.active, .on';
  function wireSlide() {
    document.addEventListener('click', (e) => {
      if (calmMotion() || !(e.target instanceof Element)) return;
      const b = e.target.closest('button'), group = b && b.closest(SLIDE_GROUPS), was = group && group.querySelector(SLIDE_ON);
      if (!was || was === b) return;
      const from = was.getBoundingClientRect(), x = e.clientX, y = e.clientY;
      requestAnimationFrame(() => {
        const at = b.isConnected ? b : (document.elementFromPoint(x, y) || document.body).closest('button');
        const on = at && at.matches(SLIDE_ON) ? at : null;
        if (!on) return;
        const to = on.getBoundingClientRect();
        if (!to.width || Math.abs(to.top - from.top) + Math.abs(to.left - from.left) > 900) return;
        const water = lookNow() === 'water', dx = from.left - to.left, dy = from.top - to.top, k = from.width / to.width;
        const o = { transformOrigin: '0 0' };
        // Water: it stretches on the way, and settles
        on.animate(water
          ? [{ ...o, transform: `translate(${dx}px, ${dy}px) scale(${k}, 1)` }, { ...o, transform: `translate(${dx * 0.45}px, ${dy * 0.45 + to.height * 0.06}px) scale(${(1 + k) / 2 * 1.18}, .88)`, offset: 0.45 }, { ...o, transform: 'none' }]
          : [{ ...o, transform: `translate(${dx}px, ${dy}px) scale(${k}, 1)` }, { ...o, transform: 'none' }],
        { duration: water ? 380 : 240, easing: water ? 'cubic-bezier(.3, 1.25, .5, 1)' : 'cubic-bezier(.25, .9, .3, 1)', pseudoElement: '::before' });
      });
    }, true);
  }
  // A switch glides from one side to the other. Pressing it mostly draws its page again, and the new
  // switch would stand at the far side at once: it is given the rest of the movement of the old one.
  const SWITCH_MS = 300; // as in styles.css
  const SWITCH_LOOK_MS = 700; // a page that asks the computer first is drawn again up to this much later
  function switchGlide(input, since) {
    const done = performance.now() - since, sw = input.closest('.switch');
    if (done >= SWITCH_MS) return;
    sw.style.setProperty('--sw-late', `${-Math.round(done)}ms`); // starts part of the way
    sw.classList.add('glide');
    setTimeout(() => { sw.classList.remove('glide'); sw.style.removeProperty('--sw-late'); }, SWITCH_MS - done);
  }
  function wireSwitches() {
    document.addEventListener('change', (e) => {
      const input = e.target;
      if (calmMotion() || !(input instanceof HTMLInputElement) || !input.closest('.switch')) return;
      const r = input.closest('.switch').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, on = input.checked, key = placeKey(input, document.body);
      let now = input, since = 0;
      const look = () => {
        if (!since) since = performance.now(); // from the first frame: nothing moved while the page was being drawn
        if (!now.isConnected) {
          // the one in the same place on the screen; if something lies over it, the one in the same place on the page
          const at = document.elementFromPoint(x, y), sw = at && at.closest('.switch');
          const next = sw ? sw.querySelector('input') : [...document.querySelectorAll('.switch input')].find((n) => placeKey(n, document.body) === key);
          if (!next || next.checked !== on) return;
          now = next;
          switchGlide(now, since);
        }
        if (performance.now() - since < SWITCH_LOOK_MS) requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    }, true);
  }
  window.heliumDiagnostics.grab = () => ({ on: !!grab.now, moving: !!(grab.now && grab.now.moving), gliding: !!(grab.now && grab.now.raf), vy: grab.now ? grab.now.vy : 0 });
