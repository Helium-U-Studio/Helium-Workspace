  // ---------- selecting tasks, events, cards and library items; right-click menus ----------
  // Drag a box over empty space (boards, month view, library) or Ctrl / Shift + click to pick
  // several things, then Del, Ctrl + C, Ctrl + V, Ctrl + D or right-click act on all of them.
  const evSel = new Set();
  const libSel = new Set();
  const PICKABLE = '.card[data-id], .chip[data-id], .tg-ev[data-id], .lib-item[data-lib]';
  function paintPicked() {
    $('#view').querySelectorAll(PICKABLE).forEach((n) => n.classList.toggle('picked', n.dataset.lib ? libSel.has(n.dataset.lib) : evSel.has(n.dataset.id)));
  }
  function clearPicked() {
    if (!evSel.size && !libSel.size) return;
    evSel.clear(); libSel.clear(); paintPicked();
  }
  const occOf = (ev) => (ev.start ? { ev, start: R.parse(ev.start), end: R.parse(ev.end), key: ev.id + '|' + ev.start.slice(0, 10) } : bare(ev));
  function deleteEvents(ids) {
    const set = new Set(ids);
    const items = state.events.filter((e) => set.has(e.id));
    const repeating = items.filter(isRepeating).length;
    const gone = items.filter((e) => !isRepeating(e));
    if (!gone.length) return toast('Repeating items are deleted from inside the item, so you can choose one or all.');
    const before = snapshot();
    const goneIds = new Set(gone.map((e) => e.id));
    state.events = state.events.filter((e) => !goneIds.has(e.id));
    evSel.clear();
    save();
    render();
    undoable(`Deleted ${plural(gone.length, 'item')}${repeating ? ` (${repeating} repeating left alone)` : ''}`, before);
  }
  // full copies of several tasks / events / cards, moved to the day or list under the pointer
  function pasteEvents(src) {
    const spot = pasteSpot();
    const before = snapshot();
    const dated = src.items.filter((e) => e.start).map((e) => R.startOfDay(R.parse(e.start)).getTime());
    const delta = spot.date && state.mode === 'calendar' && dated.length ? R.dayDiff(new Date(Math.min(...dated)), spot.date) : 0;
    const b = spot.list && state.mode === 'boards' ? boardOfList(spot.list) : null;
    evSel.clear();
    for (const ev of src.items) {
      const copy = clone(ev);
      delete copy.uid;
      copy.id = uid();
      copy.created = copy.updated = new Date().toISOString();
      if (copy.start && delta) { copy.start = R.fmt(R.addDays(R.parse(copy.start), delta)); copy.end = R.fmt(R.addDays(R.parse(copy.end), delta)); }
      if (b) { copy.board = b.id; copy.list = spot.list; }
      if (isTask(copy)) {
        copy.done = [];
        if (copy.board) copy.order = cardsIn(copy.board, copy.list).reduce((m, c) => Math.max(m, (c.order || 0) + 1), 0);
      }
      state.events.push(copy);
      evSel.add(copy.id);
    }
    save();
    render();
    undoable(`Pasted ${plural(src.items.length, 'item')}`, before);
  }

  function wirePicking() {
    const view = $('#view');
    const boxable = () => (state.mode === 'boards' && state.projTab === 'boards') || state.mode === 'library' || (state.mode === 'calendar' && state.view === 'month');
    // Ctrl / Shift + click adds or removes one item
    view.addEventListener('click', (e) => {
      if (!(e.ctrlKey || e.shiftKey || e.metaKey)) return;
      const n = e.target.closest(PICKABLE);
      if (!n || e.target.closest('.tick')) return;
      e.preventDefault();
      e.stopPropagation();
      const set = n.dataset.lib ? libSel : evSel, id = n.dataset.lib || n.dataset.id;
      if (set.has(id)) set.delete(id); else set.add(id);
      paintPicked();
    }, true);
    view.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !boxable()) return;
      if (grabFrom(e)) return; // plain dragging scrolls where there is something to scroll (77b-grab.js); Shift + drag selects
      if (e.target.closest(`${PICKABLE}, button, input, select, textarea, a, [contenteditable], .bl-head, .num, .lib-reader, .life`)) return;
      const sx = e.clientX, sy = e.clientY, additive = e.shiftKey || e.ctrlKey || e.metaKey;
      const baseEv = new Set(additive ? evSel : []), baseLib = new Set(additive ? libSel : []);
      let box = null;
      const move = (ev) => {
        if (!box) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
          box = el('div', 'marquee fixed');
          document.body.append(box);
          try { view.setPointerCapture(e.pointerId); } catch { /* synthetic events in tests */ }
        }
        const x1 = Math.min(sx, ev.clientX), y1 = Math.min(sy, ev.clientY), x2 = Math.max(sx, ev.clientX), y2 = Math.max(sy, ev.clientY);
        Object.assign(box.style, { left: `${x1}px`, top: `${y1}px`, width: `${x2 - x1}px`, height: `${y2 - y1}px` });
        evSel.clear(); baseEv.forEach((i) => evSel.add(i));
        libSel.clear(); baseLib.forEach((i) => libSel.add(i));
        view.querySelectorAll(PICKABLE).forEach((n) => {
          const r = n.getBoundingClientRect();
          if (r.width && r.left < x2 && r.right > x1 && r.top < y2 && r.bottom > y1) (n.dataset.lib ? libSel : evSel).add(n.dataset.lib || n.dataset.id);
        });
        paintPicked();
      };
      const up = () => {
        view.removeEventListener('pointermove', move);
        view.removeEventListener('pointerup', up);
        view.removeEventListener('pointercancel', up);
        if (box) {
          box.remove();
          // the click that ends a drag shouldn't also open something
          const stop = (c) => { c.stopPropagation(); c.preventDefault(); };
          view.addEventListener('click', stop, { capture: true, once: true });
          setTimeout(() => view.removeEventListener('click', stop, true), 60);
        } else if (!additive) clearPicked();
      };
      view.addEventListener('pointermove', move);
      view.addEventListener('pointerup', up);
      view.addEventListener('pointercancel', up);
    });
  }

  // ----- right-click menus
  function closeMenu() { const m = $('#ctx-menu'); if (m) m.hidden = true; }
  function showMenu(x, y, items) {
    const m = $('#ctx-menu');
    m.replaceChildren();
    for (const it of items.filter((i) => i !== false)) {
      if (!it) { m.append(el('div', 'ctx-sep')); continue; }
      const b = el('button', 'ctx-item' + (it.danger ? ' danger' : ''));
      b.append(el('span', null, it.label));
      if (it.key) b.append(el('span', 'ctx-key', it.key));
      b.disabled = !!it.disabled;
      b.onclick = () => { closeMenu(); pointer = { x, y }; it.fn(); };
      m.append(b);
    }
    m.hidden = false;
    const r = m.getBoundingClientRect();
    m.style.left = `${Math.max(4, Math.min(x, window.innerWidth - r.width - 6))}px`;
    m.style.top = `${Math.max(4, Math.min(y, window.innerHeight - r.height - 6))}px`;
  }
  function menuFor(t) {
    const copyRows = (n) => [
      { label: n > 1 ? `Copy ${n} items` : 'Copy', key: 'Ctrl+C', fn: copyItem },
      { label: n > 1 ? `Duplicate ${n} items` : 'Duplicate', key: 'Ctrl+D', fn: () => { const keep = copied; copied = null; onDuplicateKey(); copied = keep; } },
    ];
    const pasteRows = () => [
      { label: 'Paste (same style, blank)', key: 'Ctrl+V', fn: onPasteKey, disabled: !copied },
      { label: 'Paste full copy', key: 'Ctrl+D', fn: () => copied && pasteItem(copied, true), disabled: !copied },
    ];
    // notes space
    const note = t.closest('.note[data-id]');
    if (note) {
      if (!noteSel.has(note.dataset.id)) { noteSel.clear(); noteSel.add(note.dataset.id); paintSel(); }
      const n = noteSel.size;
      const one = state.notes.find((x) => x.id === note.dataset.id);
      return [...copyRows(n), null,
        n === 1 && { label: 'Bring to front', fn: () => { one.z = topZ() + 1; save(); renderNotes(); } },
        n === 1 && { label: 'Send to back', fn: () => { one.z = Math.min(...state.notes.map((x) => x.z || 0)) - 1; save(); renderNotes(); } },
        n === 1 && !one.kind && !pvItemHidden(one) && { label: 'Make habits from this note…', fn: () => habitsFromNote(noteLines(one), 'note') },
        pvSensitiveRow([...noteSel].map((id) => state.notes.find((x) => x.id === id)), renderNotes),
        n === 1 && pvHideRow(one.id, () => { noteSel.clear(); renderNotes(); }, 'this note'), boxRow(n === 1 && one.id),
        n === 1 && null,
        { label: n > 1 ? `Delete ${n} items` : 'Delete', key: 'Del', danger: true, fn: () => deleteNotes([...noteSel]) }];
    }
    if (t.closest('.notes-wall')) {
      const at = toSpace(pointer.x, pointer.y);
      return [{ label: 'New note here', fn: () => newNote(at) }, { label: 'Add picture, video or sound…', fn: pickMedia }, { label: 'Add YouTube video…', fn: askYouTube }, null,
        ...pasteRows(), null,
        { label: 'Select all', key: 'Ctrl+A', fn: () => { vNotes().forEach((n) => noteSel.add(n.id)); paintSel(); }, disabled: !state.notes.length },
        { label: 'Show everything', fn: fitNotes }];
    }
    // tasks, events, cards
    const item = t.closest('.card[data-id], .chip[data-id], .tg-ev[data-id]');
    if (item) {
      const ev = byId(item.dataset.id);
      if (!ev) return null;
      if (!evSel.has(ev.id)) { evSel.clear(); paintPicked(); }
      const n = evSel.size > 1 ? evSel.size : 1;
      return [n === 1 && { label: 'Open', fn: () => openEditor(occOf(ev)) },
        n === 1 && isTask(ev) && !isRepeating(ev) && { label: isDone(occOf(ev)) ? 'Mark not done' : 'Mark complete', fn: () => toggleDone(occOf(ev)) },
        n === 1 && null, ...copyRows(n), null,
        { label: n > 1 ? `Delete ${n} items` : 'Delete', key: 'Del', danger: true, fn: () => (n > 1 ? deleteEvents([...evSel]) : onDeleteKey()) }];
    }
    const boardRow = t.closest('.ws-board[data-board]');
    if (boardRow) {
      const found = allBoards().find(({ b }) => b.id === boardRow.dataset.board);
      if (!found) return null;
      return [{ label: 'Open', fn: () => prOpenBoard(found.b.id) }, { label: 'Rename…', fn: () => editBoard(found.w, found.b) }, { label: 'Share as a file…', fn: () => shareAsFile('board', found.b) }, null, { label: 'Delete board…', key: 'Del', danger: true, fn: onDeleteKey }];
    }
    const list = t.closest('.bl[data-list]');
    if (list && state.mode === 'boards') {
      return [{ label: 'New card here', fn: () => { const b = boardOfList(list.dataset.list); if (b) openEditor(null, { type: 'task', nodate: true, board: b.id, list: list.dataset.list }); } }, null, ...pasteRows()];
    }
    const day = t.closest('[data-date]');
    if (day && state.mode === 'calendar') {
      const d = R.parse(day.dataset.date);
      return [{ label: 'New event here', fn: () => openEditor(null, { ...defaultSlot(d, 'event'), allDay: !day.dataset.timed }) }, { label: 'New task here', fn: () => openEditor(null, defaultSlot(d, 'task')) }, null, ...pasteRows()];
    }
    return typeof libraryMenu === 'function' ? libraryMenu(t) : null;
  }
  function wireMenus() {
    document.addEventListener('contextmenu', (e) => {
      // an element that showed its own menu (Watch tabs, Projects, the Vault, Desktop pins) has
      // already handled the right-click: closing "the" menu here would close theirs (fixed in 2.9)
      if (e.defaultPrevented) return;
      const t = e.target instanceof Element ? e.target : null;
      if (!t || isTyping(t) || t.closest('.wx-place, #ctx-menu, iframe, video, audio')) { closeMenu(); return; } // text boxes keep their own menu
      pointer = { x: e.clientX, y: e.clientY };
      const items = menuFor(t);
      e.preventDefault();
      if (items && items.length) showMenu(e.clientX, e.clientY, items); else closeMenu();
    });
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest || !e.target.closest('#ctx-menu')) closeMenu(); }, true);
    document.addEventListener('wheel', closeMenu, { passive: true, capture: true });
    window.addEventListener('blur', closeMenu);
  }

