  // ---------- split view (3.3.1): up to four sections side by side in the one window ----------
  // How it works (docs/decisions/050): each part is this same page again, in a frame of its own, so
  // a part is the whole section with everything it can do. This page (the host) keeps the data, the
  // file, undo, reminders and every timer; a part holds the same objects by reference and hands each
  // change to the host, which saves it and tells the other parts (75-pane.js is the part's side).
  //
  // Ownership: splitUI.parts holds the frames; closing one stops it first (its listeners, tabs and
  // editors go), then copies the shared data into this page's own objects, so nothing keeps the
  // closed page alive in memory. The drag layer exists only while something is dragged.
  const SPLIT_MODES = ['desktop', 'calendar', 'boards', 'notes', 'library', 'office', 'lab', 'portfolio', 'watch', 'settings'];
  // the data every part shares with the host, by reference
  const SPLIT_SHARED = ['events', 'categories', 'workspaces', 'pages', 'notes', 'links', 'alarms', 'reminders', 'strokes', 'stopwatch', 'weather', 'online', 'library', 'life', 'flash', 'focus', 'focusLog',
    'lit', 'downloads', 'seqRuns', 'lab', 'habits', 'templates', 'folios', 'boxes', 'sheets', 'desktop', 'settings', 'hideUncat'];
  // where a section was, kept with the host so a part opens where you left that section
  const SPLIT_PLACE = { calendar: ['view', 'tab'], boards: ['boardId', 'projectId', 'projTab'], notes: ['notesView'] };
  const SPLIT_DRAG_PX = 7; // how far a press moves before it is a drag
  const splitUI = { now: null, parts: [], drag: null, dragId: null, last: null, full: null, max: 0 };
  const splitOn = () => state.mode === 'split';
  const splitTabOf = (m) => (m === 'library' ? libUI.tab : m === 'lab' ? labUI.tab : '');
  const splitTab = (t) => (typeof t === 'string' && /^[a-z0-9-]{1,20}$/.test(t) ? t : '');
  const splitSaved = () => Splits.cleanSaved(state.settings.splits, SPLIT_MODES);

  // ----- opening, changing and leaving -----
  // s: { layout, cols?, rows?, panes: [{ mode, tab?, open? } | null] }
  function splitOpen(s) {
    const now = Splits.clean(s, SPLIT_MODES);
    if (!now) return;
    if (!api && !window.parent) return;
    splitCloseParts();
    splitUI.now = now;
    splitUI.full = null;
    const was = state.mode;
    if (was !== 'split') { if (was === 'boards') pgLeave(); if (was === 'library') codeLeave(); }
    raStop();
    const v = $('#view');
    v.replaceChildren(); // drawn from nothing (splitPaint)
    state.mode = 'split';
    splitRemember();
    render({ resetScroll: true });
  }
  function splitRemember() {
    const n = splitUI.now;
    if (!n) return;
    const s = { layout: n.layout, cols: n.cols, rows: n.rows, panes: n.panes };
    state.settings.splitLast = JSON.parse(JSON.stringify(s));
    save({ quiet: true });
  }
  // another section was picked: the parts close, and the button at the top brings them back
  function splitLeave() {
    if (!splitUI.now) return;
    splitCloseParts();
    splitUI.now = null;
    document.body.classList.remove('split-full');
    const v = $('#view');
    if (v) v.replaceChildren();
  }
  function splitCloseParts() {
    if (!splitUI.parts.length) return;
    for (const p of splitUI.parts) splitStop(p);
    splitUI.parts = [];
    splitReown();
  }
  function splitStop(p) {
    if (!p) return;
    try { if (p.pane) p.pane.stop(); } catch (e) { console.error(e); }
    p.pane = null;
    if (p.frame) { p.frame.remove(); p.frame = null; }
  }
  // The shared data copied into objects made by this page: what a closed part had made would
  // otherwise hold that part's whole page in memory.
  function splitReown() {
    for (const k of SPLIT_SHARED) if (state[k] && typeof state[k] === 'object') state[k] = JSON.parse(JSON.stringify(state[k]));
    dataVersion++;
    memo.clear();
    for (const p of splitUI.parts) if (p.pane) p.pane.adopt(splitShare());
  }
  const splitShare = () => Object.fromEntries(SPLIT_SHARED.map((k) => [k, state[k]]));

  // Puts a section into cell `i` of the split showing, or starts one
  function splitPut(i, mode, layoutId) {
    if (!SPLIT_MODES.includes(mode)) return;
    const place = { mode, ...(splitTab(splitTabOf(mode)) ? { tab: splitTabOf(mode) } : {}) };
    if (!splitOn() || !splitUI.now) {
      // the section on screen takes the first free part, beside the one dragged in
      const l = Splits.layout(layoutId) || Splits.LAYOUTS[0];
      const panes = l.cells.map(() => null);
      panes[i] = place;
      const cur = state.mode;
      const free = panes.findIndex((p) => !p);
      if (free >= 0 && SPLIT_MODES.includes(cur) && cur !== mode) panes[free] = { mode: cur, ...(splitTab(splitTabOf(cur)) ? { tab: splitTabOf(cur) } : {}) };
      return splitOpen({ layout: l.id, panes });
    }
    if (layoutId && layoutId !== splitUI.now.layout) return splitRelay(layoutId, i, place);
    if (mode === 'watch' && splitUI.now.panes.some((p, k) => p && p.mode === 'watch' && k !== i)) return toast('Internet is already open in another part. It can be in one at a time.', null, { safe: true });
    const part = splitUI.parts[i];
    if (part && part.pane) { part.pane.go(mode); return; }
    splitUI.now.panes[i] = place;
    splitRemember();
    splitFill(i);
  }
  // Another layout. The parts that are open keep running and only move: a frame that is taken out of
  // the page and put back would load again and lose its place. `cell`, `place`: a section to put
  // there (one already open is moved); `from`: the part being moved, when it was dragged itself.
  function splitRelay(layoutId, cell, place, from) {
    const l = Splits.layout(layoutId);
    if (!l) return;
    const open = splitUI.parts.filter((p) => p && p.frame);
    const cells = l.cells.map(() => null);
    const lead = from || (place && open.find((p) => splitUI.now.panes[p.i].mode === place.mode)) || null;
    if (lead) cells[cell] = lead; else if (place) cells[cell] = place;
    for (const p of open) { if (p === lead) continue; const free = cells.findIndex((c) => !c); if (free >= 0) cells[free] = p; }
    splitArrange(l, cells);
  }
  // cells: for each part of layout l, the open part that goes there, a place to open, or null
  function splitArrange(l, cells) {
    const was = splitUI.parts, place = new Map(was.filter((p) => p && p.frame).map((p) => [p, splitUI.now.panes[p.i]]));
    let closed = false;
    for (const p of was) if (p && !cells.includes(p)) { if (p.frame) { splitStop(p); closed = true; } p.el.remove(); }
    splitUI.now = { layout: l.id, cols: [...l.cols], rows: [...l.rows], panes: cells.map((c) => (!c ? null : place.has(c) ? place.get(c) : c)) };
    splitUI.parts = cells.map((c) => (place.has(c) ? c : null));
    splitUI.parts.forEach((p, i) => { if (p) p.i = i; });
    if (closed) splitReown();
    cells.forEach((c, i) => { if (!splitUI.parts[i]) splitFill(i); });
    splitRemember();
    splitPlace();
  }
  // the split as it is now, with where each part has got to
  function splitNow() {
    const n = splitUI.now;
    return { layout: n.layout, cols: [...n.cols], rows: [...n.rows], panes: n.panes.map((p, i) => { const part = splitUI.parts[i]; if (!p || !part || !part.pane) return p; return part.pane.place(); }) };
  }
  function splitClosePart(i) {
    const n = splitUI.now;
    if (!n) return;
    const left = splitUI.parts.filter((p, k) => p && p.frame && k !== i);
    if (left.length <= 1) return left.length ? splitFull(left[0].pane ? left[0].pane.place() : n.panes[left[0].i]) : setMode('desktop');
    // the others move together: a layout with that many parts
    splitArrange(Splits.LAYOUTS.find((x) => x.cells.length === left.length), left);
  }
  // one part becomes the whole window
  function splitFull(p) {
    if (p.tab && p.mode === 'library') { libUI.tab = p.tab; libUI.open = p.open || null; }
    if (p.tab && p.mode === 'lab') labUI.tab = p.tab;
    setMode(p.mode);
  }
  function splitSwap(a, b) {
    const n = splitUI.now;
    if (!n || a === b) return;
    const now = splitNow();
    [now.panes[a], now.panes[b]] = [now.panes[b], now.panes[a]];
    n.panes = now.panes;
    // the frames themselves change places, so nothing is loaded again
    [splitUI.parts[a], splitUI.parts[b]] = [splitUI.parts[b], splitUI.parts[a]];
    splitUI.parts.forEach((p, i) => { if (p) p.i = i; });
    splitRemember();
    splitPlace();
  }

  // ----- drawing -----
  function splitPaint() {
    document.title = 'Split view — Helium Workspace';
    const view = $('#view');
    if (view.querySelector(':scope > .split')) return splitPlace(); // already there: only its places
    const box = el('div', 'split');
    box.id = 'split';
    view.replaceChildren(box);
    splitUI.parts = [];
    splitUI.now.panes.forEach((_, i) => splitFill(i));
    splitPlace();
  }
  let splitSeq = 0;
  function splitFill(i) {
    const box = $('#split'), n = splitUI.now;
    if (!box || !n) return;
    const old = splitUI.parts[i];
    if (old) { splitStop(old); old.el.remove(); }
    const part = { id: `p${++splitSeq}`, i, el: el('section', 'split-part'), frame: null, pane: null, head: null };
    splitUI.parts[i] = part;
    box.append(part.el);
    const p = n.panes[i];
    if (!p) { part.el.append(splitPicker(part)); splitPlace(); return; }
    part.head = el('div', 'split-head');
    const frame = el('iframe', 'split-frame');
    frame.title = `${APP_ICONS[p.mode][0]}, part ${i + 1}`;
    frame.src = `index.html#pane=${part.id}`;
    part.frame = frame;
    part.el.append(part.head, frame);
    splitHead(part);
    splitPlace();
  }
  function splitHead(part) {
    const p = splitUI.now && splitUI.now.panes[part.i];
    if (!p || !part.head) return;
    const pick = el('button', 'split-name');
    pick.type = 'button';
    pick.title = 'Choose another section for this part, or drag it onto another part to swap them';
    pick.append(appIcon(p.mode), el('span', null, APP_ICONS[p.mode][0]), el('span', 'split-caret', '▾'));
    pick.onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); showMenu(r.left, r.bottom + 4, splitPartMenu(part)); };
    splitDragSource(pick, null, part);
    const btn = (label, icon, tip, fn) => { const b = el('button', 'split-btn', icon); b.type = 'button'; b.title = tip; b.setAttribute('aria-label', label); b.onclick = fn; return b; };
    part.head.replaceChildren(pick, btn('Side panel', '☰', 'Show or hide this part’s side panel', () => { if (part.pane) part.pane.side(); }), el('span', 'spacer'),
      btn('Whole window', '⤢', 'Open this part in the whole window', () => splitFull(part.pane ? part.pane.place() : p)), btn('Close this part', '✕', 'Close this part', () => splitClosePart(part.i)));
  }
  function splitPartMenu(part) {
    const n = splitUI.now;
    return [
      ...SPLIT_MODES.map((m) => ({ label: `${n.panes[part.i] && n.panes[part.i].mode === m ? '✓' : '  '} ${APP_ICONS[m][0]}`, fn: () => splitPut(part.i, m) })),
      null,
      ...n.panes.map((p, k) => k !== part.i && { label: `Swap with ${p ? APP_ICONS[p.mode][0] : 'the empty part'} (${k + 1})`, fn: () => splitSwap(part.i, k) }),
      null,
      { label: 'Open in the whole window', fn: () => splitFull(part.pane ? part.pane.place() : n.panes[part.i]) },
      { label: 'Close this part', fn: () => splitClosePart(part.i) },
    ];
  }
  // an empty part asks what goes in it, as Windows does
  function splitPicker(part) {
    const box = el('div', 'split-pick');
    box.append(el('p', null, 'What goes here?'));
    const grid = el('div', 'split-pick-grid');
    for (const m of SPLIT_MODES) {
      const b = el('button', 'split-choice');
      b.type = 'button'; b.dataset.pick = m;
      b.disabled = m === 'watch' && splitUI.now.panes.some((p) => p && p.mode === 'watch');
      b.append(appIcon(m), el('span', null, APP_ICONS[m][0]));
      b.onclick = () => splitPut(part.i, m);
      grid.append(b);
    }
    const x = el('button', 'btn ghost', 'Close this part'); x.type = 'button'; x.onclick = () => splitClosePart(part.i);
    box.append(grid, x);
    return box;
  }
  // every part onto its place, and the lines between them
  function splitPlace() {
    const box = $('#split'), n = splitUI.now;
    if (!box || !n) return;
    const at = Splits.rects(n.layout, n.cols, n.rows);
    splitUI.parts.forEach((p, i) => { if (!p || !at[i]) return; const r = at[i]; Object.assign(p.el.style, { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }); p.el.dataset.cell = i; });
    box.querySelectorAll('.split-line').forEach((l) => l.remove());
    for (const l of Splits.lines(n.layout, n.cols, n.rows)) {
      const d = el('div', `split-line ${l.axis}`);
      d.tabIndex = 0;
      d.setAttribute('role', 'separator');
      d.setAttribute('aria-orientation', l.axis === 'x' ? 'vertical' : 'horizontal');
      d.setAttribute('aria-valuenow', String(Math.round(l.at * 100)));
      d.setAttribute('aria-label', 'Drag, or use the arrow keys, to resize the parts');
      if (l.axis === 'x') Object.assign(d.style, { left: `${l.at * 100}%`, top: `${l.from * 100}%`, height: `${(l.to - l.from) * 100}%` });
      else Object.assign(d.style, { top: `${l.at * 100}%`, left: `${l.from * 100}%`, width: `${(l.to - l.from) * 100}%` });
      const key = l.axis === 'x' ? 'cols' : 'rows';
      const set = (v) => { n[key] = Splits.moveLine(n[key], l.i, v); };
      d.onkeydown = (e) => {
        const dir = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
        if (!dir) return;
        e.preventDefault(); e.stopPropagation();
        set(l.at + dir * 0.03); splitRemember(); splitPlace();
        const again = [...box.querySelectorAll(`.split-line.${l.axis}`)][l.i]; if (again) again.focus();
      };
      d.ondblclick = () => { n[key] = [...Splits.layout(n.layout)[key]]; splitRemember(); splitPlace(); };
      d.onpointerdown = (e) => {
        e.preventDefault();
        try { d.setPointerCapture(e.pointerId); } catch { /* a made-up pointer in a test */ }
        document.body.classList.add('split-sizing'); // the frames let the pointer through
        splitTellParts('dragging', true); // a web page makes way at once: it is drawn above this page
        const b = box.getBoundingClientRect();
        const move = (ev) => {
          set(l.axis === 'x' ? (ev.clientX - b.left) / b.width : (ev.clientY - b.top) / b.height);
          const r = Splits.rects(n.layout, n.cols, n.rows);
          splitUI.parts.forEach((p, i) => { if (p) Object.assign(p.el.style, { left: `${r[i].x * 100}%`, top: `${r[i].y * 100}%`, width: `${r[i].w * 100}%`, height: `${r[i].h * 100}%` }); });
          const li = Splits.lines(n.layout, n.cols, n.rows).find((x) => x.axis === l.axis && x.i === l.i);
          d.style[l.axis === 'x' ? 'left' : 'top'] = `${li.at * 100}%`;
        };
        const up = () => { d.removeEventListener('pointermove', move); d.removeEventListener('pointerup', up); d.removeEventListener('pointercancel', up); document.body.classList.remove('split-sizing'); splitRemember(); splitPlace(); splitTellParts('dragging', false); };
        d.addEventListener('pointermove', move); d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up);
      };
      box.append(d);
    }
  }

  // ----- dragging a section into place -----
  // From the bar at the top, the Dock, or a part's own name. The press is followed here, not with
  // the browser's drag and drop, because a frame would swallow that.
  function splitDragSource(node, mode, part) {
    node.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || PANE) return;
      const from = { x: e.clientX, y: e.clientY };
      const swallow = (c) => { c.preventDefault(); c.stopImmediatePropagation(); };
      const move = (ev) => {
        if (!splitUI.drag) {
          if (Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < SPLIT_DRAG_PX) return;
          splitDragStart(part ? null : (mode || node.dataset.mode), part);
          node.addEventListener('click', swallow, true); // the click that ends a drag must not also open the section
        }
        splitDragMove(ev.clientX, ev.clientY);
      };
      const done = (ev) => { document.removeEventListener('pointermove', move, true); document.removeEventListener('pointerup', done, true); document.removeEventListener('pointercancel', stop, true); document.removeEventListener('keydown', esc, true); dragSwallowEnd(node, swallow, ev.type === 'cancel'); if (splitUI.drag) splitDragEnd(ev.type === 'pointerup'); };
      const stop = () => { if (splitUI.drag) splitUI.drag.drop = null; done({ type: 'cancel' }); };
      const esc = (ev) => { if (ev.key === 'Escape' && splitUI.drag) { ev.preventDefault(); ev.stopImmediatePropagation(); stop(); } };
      document.addEventListener('pointermove', move, true);
      document.addEventListener('pointerup', done, true);
      document.addEventListener('pointercancel', stop, true);
      document.addEventListener('keydown', esc, true);
    });
  }
  function splitDragStart(mode, part) {
    closeMenu();
    const layer = $('#split-layer');
    const m = part ? splitUI.now.panes[part.i].mode : mode;
    const ghost = el('div', 'split-ghost'); ghost.append(appIcon(m), el('span', null, APP_ICONS[m][0]));
    const zone = el('div', 'split-zone'); zone.hidden = true;
    layer.replaceChildren(zone, splitBoxes('split-bar', (id, cell, b) => { b.dataset.cell = `${id}:${cell}`; }), ghost);
    layer.hidden = false;
    document.body.classList.add('split-dragging');
    splitUI.drag = { mode: m, part: part || null, layer, ghost, zone, drop: null };
    if (state.mode === 'watch' || watchIsShown()) watchSync(); // a web page is drawn above this one: it makes way
    splitTellParts('dragging', true);
  }
  // the layouts as little pictures whose cells can be aimed at or pressed
  function splitBoxes(cls, wire) {
    const bar = el('div', cls);
    for (const l of Splits.LAYOUTS) {
      const pic = el('div', 'split-mini');
      pic.title = l.name;
      Splits.rects(l.id).forEach((r, i) => {
        const b = el('button', 'split-cell');
        b.type = 'button';
        b.setAttribute('aria-label', `${l.name}, part ${i + 1}`);
        Object.assign(b.style, { left: `calc(${r.x * 100}% + 2px)`, top: `calc(${r.y * 100}% + 2px)`, width: `calc(${r.w * 100}% - 4px)`, height: `calc(${r.h * 100}% - 4px)` });
        wire(l.id, i, b);
        pic.append(b);
      });
      bar.append(pic);
    }
    return bar;
  }
  function splitDragMove(x, y) {
    const d = splitUI.drag;
    d.ghost.style.transform = `translate(${x + 12}px, ${y + 14}px)`;
    const over = [...d.layer.querySelectorAll('.split-cell')].find((c) => { const r = c.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
    d.layer.querySelectorAll('.split-cell.on').forEach((c) => c.classList.remove('on'));
    const full = splitArea();
    let drop = null, rect = null;
    if (over) {
      over.classList.add('on');
      const [layout, cell] = over.dataset.cell.split(':');
      drop = { layout, cell: Number(cell) };
      rect = Splits.rects(layout)[drop.cell];
    } else {
      const fx = (x - full.left) / full.width, fy = (y - full.top) / full.height;
      const part = splitOn() ? splitUI.parts.findIndex((p) => { if (!p) return false; const r = p.el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }) : -1;
      const e = splitOn() ? null : Splits.edge(fx, fy);
      if (part >= 0 && !(d.part && d.part.i === part)) { drop = { cell: part }; rect = Splits.rects(splitUI.now.layout, splitUI.now.cols, splitUI.now.rows)[part]; }
      else if (e) { drop = e; rect = Splits.rects(e.layout)[e.cell]; }
    }
    d.drop = drop;
    d.zone.hidden = !rect;
    if (rect) Object.assign(d.zone.style, { left: `${full.left + rect.x * full.width + 6}px`, top: `${full.top + rect.y * full.height + 6}px`, width: `${rect.w * full.width - 12}px`, height: `${rect.h * full.height - 12}px` });
  }
  // where a split lies: everything under the bar at the top
  function splitArea() { const t = $('.titlebar').getBoundingClientRect(); return { left: 0, top: t.bottom, width: innerWidth, height: innerHeight - t.bottom }; }
  function splitDragEnd(ok) {
    const d = splitUI.drag;
    splitUI.drag = null;
    d.layer.hidden = true;
    d.layer.replaceChildren();
    document.body.classList.remove('split-dragging');
    splitTellParts('dragging', false);
    if (watchIsShown()) { watchUI.last = ''; watchSync(); }
    if (!ok || !d.drop) return;
    if (d.part) { if (d.drop.layout) return splitRelay(d.drop.layout, d.drop.cell, null, d.part); return splitSwap(d.part.i, d.drop.cell); }
    splitPut(d.drop.cell, d.mode, d.drop.layout);
  }

  // ----- the button at the top: layouts to press, saved ones, and saving this one -----
  function splitMenu(open) {
    const pop = $('#split-pop');
    if (open === false || (open !== true && !pop.hidden)) { pop.hidden = true; pop.replaceChildren(); return; }
    const saved = splitSaved();
    const h = (t) => el('h3', 'split-h', t);
    pop.replaceChildren(h('Side by side'), splitBoxes('split-bar in-pop', (id, cell, b) => { b.onclick = () => { splitMenu(false); if (splitOn()) splitRelay(id); else splitStart(id, cell); }; }),
      el('p', 'set-hint', 'Or drag Desktop, Calendar, Projects… from the bar at the top to a side, a corner, or a box.'));
    if (saved.length) {
      pop.append(h('Saved layouts'));
      for (const s of saved) {
        const row = el('div', 'split-saved');
        const go = el('button', 'split-saved-go'); go.type = 'button';
        go.append(splitPicture(s), el('span', 'split-saved-name', s.name), el('span', 'set-hint', s.panes.filter(Boolean).map((p) => APP_ICONS[p.mode][0]).join(', ')));
        go.onclick = () => { splitMenu(false); splitOpen(s); };
        const x = el('button', 'icon-btn', '✕'); x.type = 'button'; x.title = 'Remove this layout'; x.setAttribute('aria-label', `Remove the layout ${s.name}`);
        x.onclick = () => { state.settings.splits = splitSaved().filter((k) => k.id !== s.id); save(); splitMenu(true); };
        row.append(go, x);
        pop.append(row);
      }
    }
    const foot = el('div', 'split-foot');
    if (splitOn()) {
      const keep = el('button', 'btn primary', 'Save this layout…'); keep.type = 'button'; keep.onclick = () => { splitMenu(false); splitSave(); };
      const end = el('button', 'btn ghost', 'Close the split'); end.type = 'button';
      end.onclick = () => { splitMenu(false); const p = splitNow().panes.find(Boolean); if (p) splitFull(p); else setMode('desktop'); };
      foot.append(keep, end);
    } else if (Splits.clean(state.settings.splitLast, SPLIT_MODES)) {
      const back = el('button', 'btn primary', 'Back to the last split'); back.type = 'button'; back.id = 'split-back'; back.onclick = () => { splitMenu(false); splitBack(); };
      foot.append(back);
    }
    if (foot.childElementCount) pop.append(foot);
    pop.hidden = false;
    const first = pop.querySelector('button');
    if (first) first.focus();
  }
  function splitPicture(s) {
    const pic = el('span', 'split-mini small');
    Splits.rects(s.layout, s.cols, s.rows).forEach((r) => { const c = el('span', 'split-cell'); Object.assign(c.style, { left: `calc(${r.x * 100}% + 1px)`, top: `calc(${r.y * 100}% + 1px)`, width: `calc(${r.w * 100}% - 2px)`, height: `calc(${r.h * 100}% - 2px)` }); pic.append(c); });
    return pic;
  }
  // a layout pressed in the menu: the section on screen goes where you pressed, the rest ask
  function splitStart(id, cell = 0) {
    const l = Splits.layout(id);
    const panes = l.cells.map(() => null);
    const cur = SPLIT_MODES.includes(state.mode) ? state.mode : 'desktop';
    panes[cell] = { mode: cur, ...(splitTab(splitTabOf(cur)) ? { tab: splitTabOf(cur) } : {}), ...(cur === 'library' && libUI.open ? { open: libUI.open } : {}) };
    splitOpen({ layout: id, panes });
  }
  const splitBack = () => { const s = Splits.clean(state.settings.splitLast, SPLIT_MODES); if (s) splitOpen(s); else splitMenu(true); };
  function splitSave() {
    const saved = splitSaved();
    if (saved.length >= Splits.SAVED_MAX) return toast(`That is ${Splits.SAVED_MAX} saved layouts. Remove one first.`);
    const s = splitNow();
    askName({ heading: 'Save this layout', name: '', maxLength: Splits.NAME_MAX, placeholder: 'e.g. Study, Coding, Morning', onSave: (name) => {
      const n = String(name || '').trim();
      if (!n) return;
      state.settings.splits = [...splitSaved().filter((k) => k.name.toLowerCase() !== n.toLowerCase()), { ...s, id: uid(), name: n }];
      save();
      toast(`Saved the layout “${n}”. It is under the split button at the top.`);
    } });
  }

  // ----- what a part may ask of this page (75-pane.js) -----
  const splitTellParts = (what, ...a) => { for (const p of splitUI.parts) if (p && p.pane) { try { p.pane[what](...a); } catch (e) { console.error(e); } } };
  // a change made here (a reminder, an assistant, undo): the parts take it over and redraw
  function splitPush(from) {
    if (!splitUI.parts.length) return;
    const refs = splitShare();
    for (const p of splitUI.parts) if (p && p.pane && p.id !== from) { try { p.pane.adopt(refs); } catch (e) { console.error(e); } }
  }
  const splitPart = (id) => splitUI.parts.find((p) => p && p.id === id) || null;
  // things that belong to the whole window, or that only one page may do, are done here whichever
  // part asks for them
  const SPLIT_RUN = {
    openWidgets, closeWidgets, openTaskManager, openMission, ccOpen, openAlarms, openMusic, musicToggle, openReminders, openCalc, openPalette, agendaOpen, openQuick, yrOpen, undo, redo, flushSave, lockNowAction, petReact, petApply,
    labSchedule, labTimersStart, seqSchedule, gmailSchedule, applySettings, pvSet, pvToggle, appFullscreen, checkReminders, splitBack, splitMenu, boxNew, boxAsk, boxMenu, boxRekey, boxFace, boxShutAll, phOpen, nar, narSwitch,
    seen: (ev) => { lockUI.last = Date.now(); if (ev === 'keydown') narUI.key = lockUI.last; },
    // a press inside a part is a press outside whatever this page has open: the clock, music, Widgets
    outside: () => { for (const type of ['pointerdown', 'mousedown']) $('#view').dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true })); },
  };
  function splitHost() {
    window.heliumHost = {
      config: (id) => { const p = splitPart(id); const place = p && splitUI.now ? splitUI.now.panes[p.i] : null; return { place, state: Object.fromEntries(['view', 'tab', 'boardId', 'projectId', 'projTab', 'notesView', 'hideUncat'].map((k) => [k, state[k]])), tabs: place && ['watch', 'library', 'lab'].includes(place.mode) ? watchHandOver() : null }; },
      share: splitShare,
      ready: (id, pane) => { const p = splitPart(id); if (!p) return; p.pane = pane; splitUI.max = Math.max(splitUI.max, splitUI.parts.filter((x) => x && x.pane).length); },
      saved: (id, refs, place, opts) => {
        for (const k of SPLIT_SHARED) if (k in refs && state[k] !== refs[k]) state[k] = refs[k];
        for (const [k, v] of Object.entries(place || {})) state[k] = v;
        save({ ...(opts || {}), from: id });
        // timers a part started are kept here
        labSchedule();
        seqSchedule();
        checkFocus();
      },
      // a part changed its own section; false when it may not
      mode: (id, m) => {
        const p = splitPart(id), n = splitUI.now;
        if (!p || !n || !SPLIT_MODES.includes(m)) return false;
        if (m === 'watch' && n.panes.some((x, k) => x && x.mode === 'watch' && k !== p.i)) return false;
        n.panes[p.i] = { mode: m };
        splitHead(p);
        splitRemember();
        return true;
      },
      run: (name, args) => (Object.hasOwn(SPLIT_RUN, name) ? SPLIT_RUN[name](...(args || [])) : undefined),
      dragId: (v) => { if (v !== undefined) splitUI.dragId = v; return splitUI.dragId; },
      // where a part lies in the window, for the web pages laid over it; null while something covers it
      offset: (id) => { const p = splitPart(id); if (!p || !p.frame || watchCovered() || splitUI.drag || document.body.classList.contains('split-sizing')) return null; const r = p.frame.getBoundingClientRect(); return { x: r.left, y: r.top }; },
      full: (id, on) => { const p = splitPart(id); splitUI.parts.forEach((x) => { if (x) x.el.classList.toggle('full', on && x === p); }); document.body.classList.toggle('split-full', !!on); },
      // one web tab shows in one part: the part that had it lets it go
      take: (id, label) => { for (const p of splitUI.parts) if (p && p.pane && p.id !== id) p.pane.lost(label); },
      keepTabs: (t) => watchTakeOver(t),
      lock: () => lockUI.st,
      boxes: () => boxUI,
      readOnly: () => readOnly,
    };
  }
  function wireSplit() {
    splitHost();
    document.querySelectorAll('#mode button').forEach((b) => splitDragSource(b, b.dataset.mode));
    $('#btn-split').onclick = () => splitMenu();
    document.addEventListener('pointerdown', (e) => { if (!$('#split-pop').hidden && !e.target.closest('#split-pop, #btn-split')) splitMenu(false); }, true);
    $('#split-pop').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); splitMenu(false); $('#btn-split').focus(); } });
  }
  window.heliumDiagnostics.split = () => ({ on: splitOn(), now: splitUI.now && JSON.parse(JSON.stringify(splitNow())), parts: splitUI.parts.map((p) => (p ? { id: p.id, ready: !!p.pane } : null)), saved: splitSaved(), frames: document.querySelectorAll('iframe.split-frame').length });
  window.heliumDiagnostics.splitOpen = (s) => splitOpen(s);
