  // ---------- the Desktop's cards where you put them (3.3.2) ----------
  // Drag a card by its top line, or pull its corner. The first time, the cards keep exactly the
  // places they had and from then on lie where they are put (state.desktop.look.free and .place;
  // the rules are web/cardgrid.js). the keyboard does the same from the handle on each card, and
  // right-click has it all as a menu. On a narrow window the cards flow in reading order.
  //
  // Ownership: a drag holds one card, one marker and one animation frame, all let go at its end.
  const FREE_ROW = 44; // height of one row; the gap between rows is the grid's own
  const FREE_MIN_PX = 861; // as in styles.css: narrower than this the cards flow
  const FREE_DRAG_PX = 6;
  const FREE_EDGE_PX = 56, FREE_EDGE_STEP = 14; // near the top or bottom the page scrolls along
  const hdName = (id) => (HD_CARDS.find((c) => c[0] === id) || [id, id])[1];
  const freeWide = (grid) => grid.clientWidth >= FREE_MIN_PX - 80;
  function freeUnit(grid) {
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 14;
    return { col: (grid.clientWidth + gap) / CardGrid.COLS, row: FREE_ROW + gap, gap };
  }
  const freeCards = (grid) => [...grid.querySelectorAll(':scope > .hd-card')];
  // the places of the cards on show; one with no place yet goes in the first gap
  function freePlaces(ids) {
    const look = deskLook(), size = (id) => ({ w: { today: 5, focus: 3 }[id] || 4, h: 4 });
    const on = Object.fromEntries(ids.filter((id) => look.place[id]).map((id) => [id, look.place[id]]));
    return CardGrid.fill(CardGrid.settle(on), ids, size);
  }
  function freePut(grid, map) {
    grid.classList.add('free');
    for (const c of freeCards(grid)) {
      const p = map[c.dataset.card];
      if (!p) continue;
      c.style.setProperty('--gx', String(p.x + 1)); c.style.setProperty('--gw', String(p.w));
      c.style.setProperty('--gy', String(p.y + 1)); c.style.setProperty('--gh', String(p.h));
    }
    if (wall.gl) wallLater();
  }
  // cards that change place glide there
  function freeGlide(grid, map, but) {
    const before = new Map(freeCards(grid).map((c) => [c, c.getBoundingClientRect()]));
    freePut(grid, map);
    if (calmMotion()) return;
    for (const [c, a] of before) {
      if (c === but) continue;
      const b = c.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) + Math.abs(dy) < 2) continue;
      c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.2, .8, .25, 1)' });
    }
    wallFollow(260);
  }
  // the places of the cards as they are on the screen, for the first time one is moved
  function freeFromScreen(grid) {
    const look = deskLook(), ids = freeCards(grid).map((c) => c.dataset.card);
    if (look.free) return freePlaces(ids);
    const g = grid.getBoundingClientRect(), u = freeUnit(grid), boxes = {};
    for (const c of freeCards(grid)) { const r = c.getBoundingClientRect(); boxes[c.dataset.card] = { x: r.left - g.left, y: r.top - g.top, w: r.width + u.gap, h: r.height + u.gap }; }
    return CardGrid.fromBoxes(boxes, u.col, u.row);
  }
  function freeSave(map) {
    // a hidden card keeps its place for when it comes back
    state.desktop.look = cleanDeskLook({ ...deskLook(), free: true, place: { ...deskLook().place, ...map } });
    save();
  }
  function freeChange(id, fn) {
    const grid = $('#view .hd-grid');
    if (!grid || !grid.querySelector(`[data-card="${id}"]`)) return;
    if (!freeWide(grid)) return toast('The window is too narrow to place cards. Make it wider first.', null, { safe: true });
    const map = fn(freeFromScreen(grid));
    freeGlide(grid, map);
    freeSave(map);
  }
  function freeOff() { state.desktop.look = cleanDeskLook({ ...deskLook(), free: false, place: {} }); save(); renderDesktop(); }

  function freeMenu(id, x, y) {
    const by = (dx, dy) => () => freeChange(id, (m) => CardGrid.move(m, id, m[id].x + dx, m[id].y + dy));
    const size = (dw, dh) => () => freeChange(id, (m) => CardGrid.resize(m, id, m[id].w + dw, m[id].h + dh));
    showMenu(x, y, [
      { label: 'Wider', key: 'Shift →', fn: size(1, 0) }, { label: 'Narrower', key: 'Shift ←', fn: size(-1, 0) },
      { label: 'Taller', key: 'Shift ↓', fn: size(0, 1) }, { label: 'Shorter', key: 'Shift ↑', fn: size(0, -1) },
      null,
      { label: 'Move left', key: '←', fn: by(-1, 0) }, { label: 'Move right', key: '→', fn: by(1, 0) }, { label: 'Move up', key: '↑', fn: by(0, -1) }, { label: 'Move down', key: '↓', fn: by(0, 1) },
      null,
      deskLook().free && { label: 'Close the gaps', fn: () => freeChange(id, (m) => CardGrid.tidy(m)) },
      deskLook().free && { label: 'Lay the cards out by themselves', fn: freeOff },
      { label: 'Hide this card', fn: () => { hdToggle(id); toast(`${hdName(id)} is hidden. Customise brings it back.`, null, { safe: true }); } },
      { label: 'Customise…', fn: () => openDeskCustomise() },
    ]);
  }

  // A card smaller than what is in it scrolls inside, without a bar: a soft edge shows that there is
  // more above or below. One observer for the cards on show; it is let go when they are drawn anew.
  let freeEdgeWatch = null, freeEdgeAdded = null;
  const FREE_EDGE_LEAST = 12; // less than this is only the space under the last line
  function freeEdge(b) {
    const more = b.scrollHeight - b.clientHeight;
    b.classList.toggle('above', more > 2 && b.scrollTop > 2);
    b.classList.toggle('below', b.scrollTop < more - FREE_EDGE_LEAST);
  }
  function freeEdges(grid) {
    if (freeEdgeWatch) freeEdgeWatch.disconnect();
    if (freeEdgeAdded) freeEdgeAdded.disconnect();
    freeEdgeWatch = new ResizeObserver((all) => { for (const b of new Set(all.map((x) => x.target.closest('.hd-body')))) if (b) freeEdge(b); });
    freeEdgeAdded = new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if (n.nodeType === 1) freeEdgeWatch.observe(n); }); // a card that adds a row to itself
    for (const b of grid.querySelectorAll('.hd-body')) {
      freeEdgeWatch.observe(b);
      freeEdgeAdded.observe(b, { childList: true });
      for (const n of b.children) freeEdgeWatch.observe(n);
      b.addEventListener('scroll', () => freeEdge(b), { passive: true });
    }
  }

  // the handle at the top and the corner every card has, and its drag
  function freeWire(c) {
    const id = c.dataset.card, head = c.querySelector('.hd-head');
    const dots = el('button', 'hd-dots');
    dots.type = 'button';
    dots.title = 'Drag to move · press for more';
    dots.setAttribute('aria-label', `Move or resize ${hdName(id)}: arrow keys move it, Shift and arrows resize it`);
    dots.onclick = () => { const r = dots.getBoundingClientRect(); freeMenu(id, r.left, r.bottom + 4); };
    dots.onkeydown = (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); e.stopPropagation();
      freeChange(id, (m) => (e.shiftKey ? CardGrid.resize(m, id, m[id].w + d[0], m[id].h + d[1]) : CardGrid.move(m, id, m[id].x + d[0], m[id].y + d[1])));
    };
    head.append(dots);
    const grip = el('span', 'hd-grip');
    grip.setAttribute('aria-hidden', 'true'); // the handle does the same from the keyboard
    c.append(grip);
    head.addEventListener('pointerdown', (e) => { if (!e.target.closest('button:not(.hd-dots)')) freeDrag(c, e, false); });
    grip.addEventListener('pointerdown', (e) => freeDrag(c, e, true));
    c.addEventListener('contextmenu', (e) => { if (e.target.closest('input, a, .hd-link')) return; e.preventDefault(); e.stopPropagation(); freeMenu(id, e.clientX, e.clientY); });
  }
  function freeDrag(c, e, sizing) {
    const grid = c.parentElement;
    if (e.button !== 0 || e.pointerType === 'touch' || !freeWide(grid)) return;
    const id = c.dataset.card, page = grid.closest('.dt-wrap'), from = { x: e.clientX, y: e.clientY, top: page.scrollTop };
    const at = { x: e.clientX, y: e.clientY };
    let d = null, frame = 0;
    const start = () => {
      closeMenu();
      const base = freeFromScreen(grid);
      freePut(grid, base);
      const slot = el('div', 'hd-slot'); slot.setAttribute('aria-hidden', 'true');
      grid.append(slot);
      page.addEventListener('scroll', wheel, { passive: true });
      d = { base, map: base, slot, box: c.getBoundingClientRect(), was: { ...base[id] } };
      c.classList.add(sizing ? 'sizing' : 'lifted');
      document.body.classList.add('hd-dragging');
      put(base[id]);
    };
    const put = (p) => { d.slot.style.setProperty('--gx', String(p.x + 1)); d.slot.style.setProperty('--gw', String(p.w)); d.slot.style.setProperty('--gy', String(p.y + 1)); d.slot.style.setProperty('--gh', String(p.h)); };
    const step = () => {
      frame = 0;
      if (!d) return;
      // only towards the edge it is moving to: a corner taken hold of near the top must not run away
      const v = page.getBoundingClientRect(), near = at.y > v.bottom - FREE_EDGE_PX && at.y > from.y ? 1 : at.y < v.top + FREE_EDGE_PX && at.y < from.y ? -1 : 0;
      if (near) { const was = page.scrollTop; page.scrollTop += near * FREE_EDGE_STEP; if (page.scrollTop !== was) frame = requestAnimationFrame(step); }
      const u = freeUnit(grid), dx = at.x - from.x, dy = at.y - from.y + page.scrollTop - from.top, w = d.was;
      const next = sizing ? CardGrid.resize(d.base, id, w.w + Math.round(dx / u.col), w.h + Math.round(dy / u.row)) : CardGrid.move(d.base, id, w.x + Math.round(dx / u.col), w.y + Math.round(dy / u.row));
      const p = next[id], had = d.map[id];
      if (p.x !== had.x || p.y !== had.y || p.w !== had.w || p.h !== had.h) { d.map = next; freeGlide(grid, next, c); put(p); }
      if (sizing) return;
      // the card itself stays under the pointer, wherever its place has got to
      c.style.transform = '';
      const r = c.getBoundingClientRect();
      c.style.transform = `translate(${d.box.left + (at.x - from.x) - r.left}px, ${d.box.top + (at.y - from.y) - r.top}px) scale(1.02)`;
      if (wall.gl) wallLater();
    };
    // the wheel scrolls the page under a card that is held: the card stays at the pointer
    const wheel = () => { if (d && !frame) frame = requestAnimationFrame(step); };
    const move = (ev) => {
      at.x = ev.clientX; at.y = ev.clientY;
      if (!d) { if (Math.hypot(at.x - from.x, at.y - from.y) < FREE_DRAG_PX) return; start(); }
      if (!frame) frame = requestAnimationFrame(step);
    };
    const end = (ok) => {
      for (const [n, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', cancel]]) document.removeEventListener(n, f, true);
      document.removeEventListener('keydown', esc, true);
      page.removeEventListener('scroll', wheel);
      if (!d) return;
      if (frame) { cancelAnimationFrame(frame); step(); cancelAnimationFrame(frame); }
      const a = c.getBoundingClientRect(), g = d;
      d = null;
      g.slot.remove();
      c.style.transform = '';
      c.classList.remove('lifted', 'sizing');
      document.body.classList.remove('hd-dragging');
      if (ok) freeSave(g.map); else if (deskLook().free) freeGlide(grid, g.base, c); else renderDesktop();
      const b = c.getBoundingClientRect();
      if (!calmMotion() && ok) c.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(1.02)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .9, .3, 1.15)' });
      wallFollow(300);
      // the press that ended the drag must not also open the menu
      const swallow = (ev) => { ev.preventDefault(); ev.stopImmediatePropagation(); };
      document.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', swallow, true), 60);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    const esc = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); end(false); } };
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', cancel, true);
    document.addEventListener('keydown', esc, true);
    if (sizing) e.preventDefault();
  }
  window.heliumDiagnostics.freeCards = () => { const l = deskLook(); return { free: l.free, place: l.place, shown: [...document.querySelectorAll('.hd-grid > .hd-card')].map((c) => c.dataset.card) }; };
