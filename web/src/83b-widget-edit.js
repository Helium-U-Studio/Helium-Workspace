  // ---------- the Widgets panel as you want it (3.5) ----------
  // Its left side is held to make it wider. In Edit, a widget is dragged to its place, its corner
  // pulled to size it, and − takes it away; those not shown wait at the top with a +. Everything
  // also works from the keyboard: arrows move, Shift and arrows size, Delete removes.
  //
  // Kept: settings.widgets (which, in what order), settings.widgetsW (px) and settings.widgetSizes
  // { id: { w, h } }: w in columns; h in columns for the square ones, in px for the others (a card
  // shorter than what is in it scrolls inside). Cards of different heights are packed: the grid has
  // rows of 4 px and each card takes as many as it is high.
  //
  // Ownership: `wgEd.held` is the one card or side being dragged; nothing draws the panel again
  // meanwhile. Its listeners are on the window and go when the button does.
  const WG_W = 440, WG_W_MIN = 320, WG_W_MAX = 1000, WG_GAP = 12, WG_ROW = 4;
  const WG_COL_PX = 205; // about this wide; there are always at least two
  const WG_SQUARE = new Set(['clock', 'day', 'month', 'next', 'rings', 'progress']);
  const WG_NARROW = new Set([...WG_SQUARE, 'today', 'clocktools', 'tools', 'self', 'reminders', 'music', 'habits', 'search']); // fine in one column
  const WG_H_MIN = 110;
  const wgEd = { held: null, ro: null, cols: 2, col: 200 };
  const wgName = (id) => (WIDGETS.find((w) => w[0] === id) || [id, id])[1];
  const wgItems = () => [...$('#widgets-body').children].filter((n) => n.dataset.wg);
  const wgCard = (n) => (n.classList.contains('wg-slot') ? n.firstElementChild : n);
  /** The size a widget has now: what was chosen, as far as the panel is wide enough for it. */
  function wgSize(id, cols = wgEd.cols) {
    const s = (state.settings.widgetSizes || {})[id] || {}, sq = WG_SQUARE.has(id), whole = (v, or) => (Number.isFinite(v) ? Math.round(v) : or);
    const w = Math.max(WG_NARROW.has(id) ? 1 : 2, Math.min(cols, sq ? 2 : cols, whole(s.w, sq ? 1 : 2)));
    return { w, h: sq ? Math.max(1, Math.min(2, whole(s.h, 1))) : s.h > 0 ? Math.max(WG_H_MIN, whole(s.h, 0)) : 0 };
  }
  function wgResize(id, w, h) {
    const all = { ...(state.settings.widgetSizes || {}) };
    all[id] = { w, ...(h ? { h } : {}) };
    state.settings.widgetSizes = all;
  }
  // columns first, then every card's place; heights are read once, after all widths are set
  function widgetsLayout() {
    const body = $('#widgets-body'), items = wgItems();
    if (!body || !items.length) return;
    const st = getComputedStyle(body), inner = body.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
    if (inner <= 0) return;
    wgEd.cols = Math.max(2, Math.round((inner + WG_GAP) / (WG_COL_PX + WG_GAP))); wgEd.col = (inner - (wgEd.cols - 1) * WG_GAP) / wgEd.cols;
    body.style.setProperty('--cols', String(wgEd.cols));
    for (const n of items) {
      const id = n.dataset.wg, s = wgSize(id), c = wgCard(n);
      n.style.gridColumn = `span ${s.w}`; n.classList.toggle('one', s.w === 1);
      if (WG_SQUARE.has(id) && c.classList.contains('wg-sq')) {
        const big = s.w === 2 && s.h === 2 ? 2 : 1; // four times the room: the same picture, twice the size
        c.style.zoom = big === 2 ? '2' : '';
        c.style.height = `${(s.h * wgEd.col + (s.h - 1) * WG_GAP) / big}px`;
      } else { c.classList.toggle('cut', !!s.h); c.style.maxHeight = s.h ? `${s.h}px` : ''; }
    }
    wgPack(items);
  }
  function wgPack(items) {
    const top = $('#widgets-body > .wg-edit');
    if (top) items = [top, ...items];
    const high = items.map((n) => wgCard(n).getBoundingClientRect().height);
    items.forEach((n, i) => { const v = `span ${Math.max(1, Math.ceil((high[i] + WG_GAP) / WG_ROW))}`; if (n.style.gridRowEnd !== v) n.style.gridRowEnd = v; });
  }
  // a card that grows or shrinks by itself (a forecast arrives, a list gets longer) is packed again
  function wgWatch() {
    if (!wgEd.ro) wgEd.ro = new ResizeObserver((list) => { if (list.some((e) => e.target.id === 'widgets-body')) widgetsLayout(); else wgPack(wgItems()); });
    wgEd.ro.disconnect();
    wgEd.ro.observe($('#widgets-body'));
    for (const n of wgItems()) wgEd.ro.observe(wgCard(n));
    if (widgetEdit) wgEd.ro.observe($('#widgets-body > .wg-edit'));
  }
  // cards that change place glide there; `but` is under the hand and stays with it
  function wgGlide(change, but) {
    const before = new Map(wgItems().map((n) => [n.dataset.wg, n.getBoundingClientRect()]));
    change();
    if (calmMotion()) return;
    for (const n of wgItems()) {
      const a = before.get(n.dataset.wg);
      if (!a || n === but) continue;
      const b = n.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) + Math.abs(dy) > 2) n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .25, 1)' });
    }
    if (wall.gl) wallFollow(280);
  }
  function wgFocus(id) { const n = $(`#widgets-body .wg-slot[data-wg="${id}"] .wg-hold`); if (n) n.focus({ preventScroll: false }); }
  function wgSet(ids, focus) { wgGlide(() => { state.settings.widgets = ids; save(); paintWidgetsNow(); }); if (focus) wgFocus(focus); }
  function wgRemove(id) {
    const ids = widgetIds(), i = ids.indexOf(id), left = ids.filter((x) => x !== id);
    wgSet(left, widgetEdit ? left[Math.min(i, left.length - 1)] : null);
    toast(`${wgName(id)} is gone from Widgets. Edit brings it back.`, null, { safe: true });
  }
  function wgBy(id, dw, dh) {
    const s = wgSize(id), sq = WG_SQUARE.has(id), n = $(`#widgets-body [data-wg="${id}"]`);
    const had = s.h || (n ? Math.round(wgCard(n).getBoundingClientRect().height) : 0);
    wgGlide(() => { wgResize(id, s.w + dw, sq ? s.h + dh : dh ? had + dh * 60 : s.h); const now = wgSize(id); wgResize(id, now.w, now.h); wgFit(id); save(); widgetsLayout(); });
  }
  // a card made higher than what is in it is simply as high as that
  function wgFit(id) {
    if (WG_SQUARE.has(id)) return;
    const s = wgSize(id), n = $(`#widgets-body [data-wg="${id}"]`), c = n && wgCard(n);
    if (!s.h || !c) return;
    const was = c.style.maxHeight; c.style.maxHeight = 'none';
    if (s.h >= c.getBoundingClientRect().height - 4) wgResize(id, s.w, 0);
    c.style.maxHeight = was;
  }

  // ----- Edit -----
  function widgetEditor() {
    const top = el('section', 'wg wg-edit'), on = widgetIds(), off = WIDGETS.filter((w) => !on.includes(w[0]));
    top.append(el('p', 'set-hint', 'Drag a widget to move it. Pull its corner to change its size. Hold the left side of the panel to make it wider.'));
    const add = el('div', 'wg-adds');
    for (const [id, name] of off) {
      const b = el('button', 'wg-add'); b.type = 'button'; b.dataset.we = `add-${id}`;
      b.append(el('span', 'wg-plus', '+'), el('span', null, name)); b.setAttribute('aria-label', `Add ${name}`);
      b.onclick = () => { wgSet([id, ...on], id); $('#widgets-body').scrollTo({ top: 0, behavior: calmMotion() ? 'auto' : 'smooth' }); };
      add.append(b);
    }
    top.append(off.length ? add : el('p', 'set-hint', 'Every widget is shown. Take one away with −, and it waits here.'));
    const all = el('button', 'btn ghost', 'Put everything back as it was at first'); all.type = 'button'; all.dataset.we = 'reset';
    all.onclick = () => wgGlide(() => { delete state.settings.widgets; delete state.settings.widgetSizes; delete state.settings.widgetsW; save(); widgetsWidth(); paintWidgetsNow(); });
    top.append(all);
    return [top, ...widgetList().map(wgSlot)];
  }
  function wgSlot(card) {
    const id = card.dataset.wg, slot = el('div', 'wg-slot'), hold = el('div', 'wg-hold'), rm = el('button', 'wg-rm', '−'), corner = el('span', 'wg-corner');
    slot.dataset.wg = id; card.inert = true;
    hold.tabIndex = 0; hold.setAttribute('role', 'group'); hold.setAttribute('aria-label', `${wgName(id)}. Arrow keys move it, Shift and arrow keys change its size, Delete removes it`);
    rm.type = 'button'; rm.dataset.we = `rm-${id}`; rm.title = `Remove ${wgName(id)}`; rm.setAttribute('aria-label', rm.title); rm.onclick = () => wgRemove(id);
    corner.title = 'Pull to change the size · double-click for the usual size'; corner.setAttribute('aria-hidden', 'true');
    corner.ondblclick = () => wgGlide(() => { const s = { ...(state.settings.widgetSizes || {}) }; delete s[id]; state.settings.widgetSizes = s; save(); widgetsLayout(); });
    hold.onkeydown = (e) => {
      if (e.target !== hold || e.ctrlKey || e.metaKey || e.altKey) return;
      const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key], side = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
      if (e.key === 'Delete' || e.key === 'Backspace') wgRemove(id);
      else if (!d) return;
      else if (e.shiftKey) wgBy(id, side ? d : 0, side ? 0 : d);
      else { const ids = widgetIds(), i = ids.indexOf(id); if (ids[i + d]) { [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; wgSet(ids, id); } }
      e.preventDefault(); e.stopPropagation();
    };
    hold.addEventListener('pointerdown', (e) => { if (e.target !== rm && e.target !== corner) wgDrag(slot, e); });
    corner.addEventListener('pointerdown', (e) => wgPull(slot, e));
    hold.append(rm, corner); slot.append(card, hold);
    return slot;
  }
  // what a drag has in common: the window's listeners, one frame at a time, and an end
  function wgHold(e, { start, step, end, undo, slack = 5 }) {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    if (e.currentTarget && e.currentTarget.focus) e.currentTarget.focus({ preventScroll: true });
    const at = { x: e.clientX, y: e.clientY, fromX: e.clientX, fromY: e.clientY };
    let raf = 0, on = false;
    const frame = () => { raf = 0; if (step(at) && on) raf = requestAnimationFrame(frame); };
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      at.x = ev.clientX; at.y = ev.clientY;
      if (!on) { if (Math.hypot(at.x - at.fromX, at.y - at.fromY) < slack) return; on = true; wgEd.held = e.pointerId; document.body.classList.add('wg-dragging'); start(at); }
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const up = (ev) => {
      for (const n of ['pointermove', 'pointerup', 'pointercancel', 'blur']) window.removeEventListener(n, n === 'pointermove' ? move : up);
      cancelAnimationFrame(raf); raf = 0;
      document.body.classList.remove('wg-dragging'); wgEd.held = null;
      window.removeEventListener('keydown', esc, true);
      if (on) { if (ev.type === 'pointerup') step(at); else if (ev.type === 'keydown') undo(); end(); }
      on = false;
    };
    // Esc puts it back as it was, and closes nothing
    const esc = (ev) => { if (ev.key !== 'Escape' || !on) return; ev.preventDefault(); ev.stopImmediatePropagation(); up(ev); };
    window.addEventListener('keydown', esc, true);
    window.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(n, up);
  }
  function wgDrag(slot, e) {
    const body = $('#widgets-body'), next = slot.nextElementSibling; let off = null;
    const place = (n) => { const t = n.style.transform; n.style.transform = ''; const r = n.getBoundingClientRect(); n.style.transform = t; return r; };
    wgHold(e, {
      start: (at) => { const r = slot.getBoundingClientRect(); off = { x: at.fromX - r.left, y: at.fromY - r.top }; slot.classList.add('lifted'); },
      step: (at) => {
        const b = body.getBoundingClientRect(), was = body.scrollTop, near = at.y > b.bottom - 50 ? 1 : at.y < b.top + 50 ? -1 : 0;
        if (near) body.scrollTop += near * 12;
        // over another card: it goes before that one when it comes from below, after it from above
        const items = wgItems(), over = items.find((n) => { if (n === slot) return false; const r = { l: b.left + n.offsetLeft, t: b.top + n.offsetTop - body.scrollTop }; return at.x > r.l && at.x < r.l + n.offsetWidth && at.y > r.t && at.y < r.t + n.offsetHeight; });
        const mine = place(slot), inside = at.x > mine.left && at.x < mine.right && at.y > mine.top && at.y < mine.bottom;
        if (over && !inside && over !== wgEd.last) { wgEd.last = over; wgGlide(() => { if (items.indexOf(over) > items.indexOf(slot)) over.after(slot); else over.before(slot); }, slot); } else if (!over || inside) wgEd.last = null;
        const now = place(slot);
        slot.style.transform = `translate(${at.x - off.x - now.left}px, ${at.y - off.y - now.top}px) scale(1.03)`;
        return near && body.scrollTop !== was;
      },
      undo: () => { const p = slot.parentElement; if (p) wgGlide(() => p.insertBefore(slot, next && next.parentElement === p ? next : null), slot); },
      end: () => {
        const t = slot.style.transform; slot.style.transform = ''; slot.classList.remove('lifted'); wgEd.last = null;
        if (!calmMotion() && t) slot.animate([{ transform: t }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2, .9, .3, 1)' });
        state.settings.widgets = wgItems().map((n) => n.dataset.wg); save();
        $('#widgets-body .wg-hold') && wgFocus(slot.dataset.wg);
      },
    });
  }
  function wgPull(slot, e) {
    const id = slot.dataset.wg, sq = WG_SQUARE.has(id), first = wgSize(id); let was = null;
    wgHold(e, {
      slack: 3,
      start: () => { const r = wgCard(slot).getBoundingClientRect(); was = { w: r.width, h: r.height }; slot.classList.add('sizing'); },
      step: (at) => {
        const cell = wgEd.col + WG_GAP, w = Math.round((was.w + at.x - at.fromX + WG_GAP) / cell), high = was.h + at.y - at.fromY;
        const old = wgSize(id);
        wgResize(id, Math.max(1, w), sq ? Math.max(1, Math.round((high + WG_GAP) / cell)) : Math.max(WG_H_MIN, Math.round(high)));
        const now = wgSize(id); wgResize(id, now.w, now.h); wgFit(id);
        if (now.w !== old.w || now.h !== old.h) { if (now.w !== old.w || sq) wgGlide(widgetsLayout, slot); else widgetsLayout(); }
        return false;
      },
      undo: () => { wgResize(id, first.w, first.h); wgGlide(widgetsLayout, slot); },
      end: () => { slot.classList.remove('sizing'); save(); if (wall.gl) wallLater(); },
    });
  }

  // ----- the panel's own side -----
  const wgMaxW = () => Math.max(WG_W_MIN, Math.min(WG_W_MAX, window.innerWidth - 60));
  function widgetsWidth() {
    const w = Number(state.settings.widgetsW) || WG_W, p = $('#widgets'), edge = $('#widgets-edge');
    p.style.setProperty('--wg-w', `${Math.max(WG_W_MIN, Math.min(wgMaxW(), Math.round(w)))}px`);
    if (edge) { edge.setAttribute('aria-valuenow', String(Math.round(Math.min(w, wgMaxW())))); edge.setAttribute('aria-valuemin', String(WG_W_MIN)); edge.setAttribute('aria-valuemax', String(wgMaxW())); }
  }
  function wireWidgetEdit() {
    const edge = $('#widgets-edge'), body = $('#widgets-body'), set = (w) => { state.settings.widgetsW = Math.max(WG_W_MIN, Math.min(wgMaxW(), Math.round(w))); widgetsWidth(); widgetsLayout(); if (wall.gl) wallLater(); };
    let from = 0;
    edge.addEventListener('pointerdown', (e) => wgHold(e, { slack: 2, start: () => { from = $('#widgets').offsetWidth; }, step: (at) => { set(from + at.fromX - at.x); return false; }, end: () => save() }));
    edge.addEventListener('dblclick', () => { delete state.settings.widgetsW; save(); widgetsWidth(); widgetsLayout(); });
    edge.addEventListener('keydown', (e) => { const d = { ArrowLeft: 20, ArrowRight: -20 }[e.key]; if (!d) return; e.preventDefault(); set($('#widgets').offsetWidth + d); save(); });
    window.addEventListener('resize', () => { if (!$('#widgets').hidden) widgetsWidth(); });
    // right-click a widget: its size, Edit, or away with it
    body.addEventListener('contextmenu', (e) => {
      const n = e.target.closest('#widgets-body > [data-wg]');
      if (!n || e.defaultPrevented || e.target.closest('input, textarea, a, [contenteditable="true"], .wx-place, iframe')) return;
      e.preventDefault(); e.stopPropagation();
      const id = n.dataset.wg, sq = WG_SQUARE.has(id), s = wgSize(id);
      showMenu(e.clientX, e.clientY, [
        s.w < Math.min(wgEd.cols, sq ? 2 : wgEd.cols) && { label: 'Wider', fn: () => wgBy(id, 1, 0) }, s.w > (WG_NARROW.has(id) ? 1 : 2) && { label: 'Narrower', fn: () => wgBy(id, -1, 0) },
        sq ? { label: s.h > 1 ? 'Shorter' : 'Taller', fn: () => wgBy(id, 0, s.h > 1 ? -1 : 1) } : { label: 'Shorter', fn: () => wgBy(id, 0, -1) },
        !sq && !!s.h && { label: 'As high as what is in it', fn: () => wgGlide(() => { wgResize(id, s.w, 0); save(); widgetsLayout(); }) },
        null,
        { label: widgetEdit ? 'Done editing' : 'Edit widgets', fn: () => $('#widgets-edit').click() },
        { label: 'Remove this widget', fn: () => wgRemove(id) },
      ].filter((x) => x !== false));
    });
    widgetsWidth();
  }
  window.heliumDiagnostics.widgets = () => ({ width: $('#widgets').offsetWidth, cols: wgEd.cols, ids: widgetIds(), sizes: state.settings.widgetSizes || {}, held: wgEd.held !== null });
