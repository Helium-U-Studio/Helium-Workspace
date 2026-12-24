  // ---------- a row that is dragged sideways (3.5) ----------
  // Like a row on a phone: take hold of it anywhere, words and buttons included, and it follows,
  // glides on when let go, may be pulled a little past its end and springs back. The wheel and the
  // arrow keys move it as smoothly. It has no scroll bar; its edges fade where there is more.
  //
  // glideRow(box): box scrolls sideways and has one child, the row itself, which is what moves when
  // it is past the end. Ownership: the listeners are on the box and go with it. `glide.held` is the
  // one row being dragged (nothing draws the page again under a hand); a row's animation frame ends
  // when it stands still or leaves the page.
  const GLIDE_START_PX = 5, GLIDE_KEEP = 0.955, GLIDE_STOP = 0.015, GLIDE_PAST = 64, GLIDE_SPRING = 13;
  const GLIDE_WHEEL_MS = 75; // the wheel's distance is made up at this rate
  const glide = { held: null };
  function glideRow(box) {
    const row = box.firstElementChild, track = el('div', 'glide-in'), g = { pos: 0, v: 0, to: null, wheel: 0, raf: 0, last: 0 };
    // the row moves inside a track that stays: moved by itself it would change how far the box scrolls
    row.replaceWith(track); track.append(row);
    box.classList.add('glide'); box.dataset.noGrab = ''; box.tabIndex = 0;
    const end = () => Math.max(0, box.scrollWidth - box.clientWidth);
    const edges = () => { box.classList.toggle('more-l', box.scrollLeft > 2); box.classList.toggle('more-r', box.scrollLeft < end() - 2); };
    const put = () => {
      const most = end(), inside = Math.max(0, Math.min(most, g.pos)), past = g.pos - inside;
      box.scrollLeft = inside;
      row.style.transform = past ? `translate3d(${(-past).toFixed(2)}px, 0, 0)` : '';
      edges();
    };
    const rest = () => { cancelAnimationFrame(g.raf); g.raf = 0; };
    const sync = () => { if (!g.raf && glide.held !== g) { g.pos = box.scrollLeft; g.v = 0; g.to = null; } };
    const step = (now) => {
      g.raf = 0;
      if (!box.isConnected) return;
      const ms = Math.min(48, Math.max(1, now - g.last)), most = end(); g.last = now;
      if (g.to != null) {
        if (now - g.wheel > 90) g.to = Math.max(0, Math.min(most, g.to)); // the wheel has stopped: no longer past the end
        g.pos += (g.to - g.pos) * (1 - Math.exp(-ms / GLIDE_WHEEL_MS));
        if (Math.abs(g.to - g.pos) < 0.4 && g.to >= 0 && g.to <= most) { g.pos = g.to; g.to = null; g.v = 0; return put(); }
      } else {
        for (let left = ms; left > 0; left -= 4) {
          const dt = Math.min(4, left), edge = g.pos < 0 ? 0 : g.pos > most ? most : null;
          if (edge == null) g.v *= Math.pow(GLIDE_KEEP, dt / 16);
          else { const s = GLIDE_SPRING / 1000; g.v += (s * s * (edge - g.pos) - 2 * s * g.v) * dt; }
          g.pos += g.v * dt;
          // back at the end: it stays there, whatever speed is left
          if (edge != null && (edge === 0 ? g.pos >= -0.3 && g.v >= 0 : g.pos <= edge + 0.3 && g.v <= 0)) { g.pos = edge; g.v = 0; }
        }
        if (Math.abs(g.v) < GLIDE_STOP && g.pos >= 0 && g.pos <= most) { g.v = 0; return put(); }
      }
      put();
      g.raf = requestAnimationFrame(step);
    };
    const run = () => { if (!g.raf) { g.last = performance.now(); g.raf = requestAnimationFrame(step); } };
    const go = (by, past) => {
      sync(); g.v = 0; g.wheel = performance.now();
      const most = end();
      g.to = Math.max(-past, Math.min(most + past, (g.to == null ? g.pos : g.to) + by));
      if (calmMotion()) { rest(); g.pos = Math.max(0, Math.min(most, g.to)); g.to = null; put(); } else run();
    };
    // The wheel over a row moves the row and nothing else, not even at its first or last item
    box.addEventListener('wheel', (e) => {
      if (e.ctrlKey || end() <= 1) return; // it all fits: nothing to take over
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      go(e.deltaMode === 1 ? d * 40 : d, 34);
    }, { passive: false });
    box.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1, PageUp: -4, PageDown: 4, Home: -1e5, End: 1e5 }[e.key];
      if (!d || e.target !== box || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); e.stopPropagation(); go(d * 110, 0);
    });
    box.addEventListener('scroll', edges, { passive: true });
    box.addEventListener('dragstart', (e) => e.preventDefault());
    box.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.pointerType === 'touch' || e.target.closest('input') || end() <= 1) return;
      const caught = !!g.raf && (g.to != null || Math.abs(g.v) > 0.05); // a press on a moving row only stops it
      sync(); rest(); g.to = null; g.v = 0;
      const from = g.pos, sx = e.clientX;
      let lx = sx, lt = e.timeStamp, moving = false;
      const move = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        if (ev.buttons === 0) return up(ev); // let go outside the window
        if (!moving) { if (Math.abs(ev.clientX - sx) < GLIDE_START_PX) return; moving = true; glide.held = g; box.classList.add('held'); }
        const dt = Math.max(1, ev.timeStamp - lt); // px per ms, smoothed over a few moves
        g.v += (Math.max(-4.5, Math.min(4.5, -(ev.clientX - lx) / dt)) - g.v) * Math.min(1, dt / 40);
        lx = ev.clientX; lt = ev.timeStamp;
        const raw = from - (ev.clientX - sx), most = end(), inside = Math.max(0, Math.min(most, raw));
        g.pos = inside + (calmMotion() ? 0 : rubber(raw - inside, GLIDE_PAST * 1.6, 150));
        put();
      };
      const up = (ev) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); window.removeEventListener('blur', up);
        box.classList.remove('held');
        if (glide.held === g) glide.held = null;
        if (moving || caught) { // the click that ends a drag presses nothing
          const stop = (c) => { c.stopPropagation(); c.preventDefault(); };
          window.addEventListener('click', stop, { capture: true, once: true });
          setTimeout(() => window.removeEventListener('click', stop, true), 60);
        }
        if (ev.type !== 'pointerup' || ev.timeStamp - lt > 70 || calmMotion()) g.v = 0;
        run();
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('blur', up);
    });
    requestAnimationFrame(edges);
    return box;
  }
