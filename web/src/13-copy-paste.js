  // ---------- copy & paste ----------
  // Ctrl + C copies the note, task, event or card under the pointer (or the selected note).
  // Ctrl + V pastes a blank one in the same style: colour, size, category, list and so on, but none
  // of its contents. Ctrl + D pastes a full copy, contents and all (or duplicates the item under
  // the pointer when nothing has been copied). Pasted items land where the pointer is: a spot on
  // the notes space, a day in the calendar, or a list on a board.
  let copied = null; // { type: 'note' | 'event', item }
  let pointer = { x: -1, y: -1 };
  document.addEventListener('pointermove', (e) => { pointer = { x: e.clientX, y: e.clientY }; }, { passive: true });
  // Space held = "hand" for moving around the notes space
  let spaceDown = false;
  // Is this somewhere text goes? The one test every shortcut asks before it acts on a plain key.
  // The code editor counts by its own class: on Chromium 121 and later it types through EditContext,
  // whose element is an ordinary <div> with no contenteditable, so W, R and A used to open panels.
  const TYPING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), .monaco-editor, .native-edit-context';
  const isTyping = (t) => !!(t instanceof Element && (t.closest(TYPING) || t.isContentEditable || t.editContext));
  document.addEventListener('keydown', (e) => { if (e.key === ' ' && !isTyping(e.target) && state.mode === 'notes') { spaceDown = true; e.preventDefault(); const w = wallEl(); if (w) w.classList.add('hand'); } });
  document.addEventListener('keyup', (e) => { if (e.key === ' ') { spaceDown = false; const w = wallEl(); if (w) w.classList.remove('hand'); } });
  window.addEventListener('blur', () => { spaceDown = false; });
  const COPY_MARK = 'calendar-copy:';
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const underPointer = () => (pointer.x >= 0 ? document.elementFromPoint(pointer.x, pointer.y) : null);

  function itemUnderPointer(forCopy) {
    const t = underPointer();
    const node = t && t.closest('.note[data-id], .card[data-id], .chip[data-id], .tg-ev[data-id]');
    if (state.mode !== 'notes' && evSel.size > 1 && (!node || evSel.has(node.dataset.id))) {
      return { type: 'events', items: state.events.filter((x) => evSel.has(x.id)) };
    }
    // several items selected on the notes space: they go together
    if (state.mode === 'notes' && noteSel.size > 1 && (!node || (node.classList.contains('note') && noteSel.has(node.dataset.id)))) {
      return { type: 'notes', items: state.notes.filter((x) => noteSel.has(x.id)) };
    }
    if (node && forCopy) {
      // text selected inside this very item: let Ctrl + C copy the text as usual
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && String(sel).trim() && sel.containsNode(node, true)) return null;
    }
    if (node) {
      if (node.classList.contains('note')) {
        const n = state.notes.find((x) => x.id === node.dataset.id);
        if (n) return { type: 'note', item: n };
      } else {
        const ev = byId(node.dataset.id);
        if (ev) return { type: 'event', item: ev };
      }
    }
    if (state.mode === 'notes' && noteSel.size === 1) {
      const n = state.notes.find((x) => noteSel.has(x.id));
      if (n) return { type: 'note', item: n };
    }
    return null;
  }
  const kindName = (hit) => hit.type === 'events' ? `${hit.items.length} items` : hit.type === 'notes' ? `${hit.items.length} items` : hit.type === 'note'
    ? (hit.item.kind ? ({ image: 'picture', audio: 'sound', youtube: 'YouTube video' }[hit.item.kind] || 'video') : 'note')
    : hit.item.board ? 'card' : isTask(hit.item) ? 'task' : 'event';

  function pasteSpot() {
    const t = underPointer();
    const out = {};
    if (!t) return out;
    const day = t.closest('[data-date]');
    if (day) {
      out.date = R.parse(day.dataset.date);
      if (day.dataset.timed) {
        const y = pointer.y - day.getBoundingClientRect().top;
        out.mins = Math.min(23 * 60 + 30, Math.max(0, Math.floor(((y / HOUR) * 60) / 30) * 30));
      }
    }
    const list = t.closest('.bl[data-list]');
    if (list) out.list = list.dataset.list;
    if (t.closest('.notes-wall')) out.space = toSpace(pointer.x, pointer.y);
    return out;
  }

  function copyItem() {
    const hit = itemUnderPointer(true);
    if (!hit) return false;
    if (hit.type === 'notes') {
      const ids = new Set(hit.items.map((x) => x.id));
      copied = { type: 'notes', items: clone(hit.items), links: clone(state.links.filter((l) => ids.has(l.from) && ids.has(l.to))) };
    } else if (hit.type === 'events') copied = { type: 'events', items: clone(hit.items) };
    else copied = { type: hit.type, item: clone(hit.item) };
    if (api) api.copyText(COPY_MARK + (hit.item ? hit.item.id : 'group')).catch(() => {});
    toast(hit.type === 'events' ? `Copied ${kindName(hit)}. Ctrl + V pastes copies where the pointer is.` : `Copied ${kindName(hit)}. Ctrl + V pastes a blank one in the same style, Ctrl + D a full copy.`);
    return true;
  }

  // the board a list belongs to
  const boardOfList = (listId) => (allBoards().find(({ b }) => b.lists.some((l) => l.id === listId)) || {}).b || null;

  // several notes / pictures at once, keeping their layout and the connections between them
  function pasteGroup(src, full) {
    const spot = pasteSpot();
    const minX = Math.min(...src.items.map((x) => x.x)), minY = Math.min(...src.items.map((x) => x.y));
    const at = spot.space ? { x: spot.space.x - 30, y: spot.space.y - 14 } : { x: minX + 36, y: minY + 36 };
    const before = snapshot();
    const now = new Date().toISOString();
    const ids = new Map();
    let z = topZ();
    noteSel.clear();
    for (const it of src.items) {
      const copy = full ? clone(it) : { html: '', color: it.kind ? NOTE_COLORS[0] : it.color, w: it.w, h: it.h };
      copy.id = uid();
      copy.x = Math.round(at.x + it.x - minX);
      copy.y = Math.round(at.y + it.y - minY);
      copy.z = ++z;
      copy.created = copy.updated = now;
      ids.set(it.id, copy.id);
      state.notes.push(copy);
      noteSel.add(copy.id);
    }
    if (full) for (const l of src.links || []) state.links.push({ id: uid(), from: ids.get(l.from), to: ids.get(l.to) });
    save();
    if (state.mode !== 'notes') setMode('notes'); else renderNotes();
    paintSel();
    undoable(`Pasted ${src.items.length} items`, before);
  }

  function pasteItem(src, full) {
    if (src.type === 'notes') return pasteGroup(src, full);
    if (src.type === 'events') return pasteEvents(src);
    const spot = pasteSpot();
    if (src.type === 'note') {
      const n = src.item;
      const at = spot.space || (state.mode === 'notes' ? { x: n.x + 36, y: n.y + 36 } : null);
      if (!full) return newNote(at, { color: n.kind ? NOTE_COLORS[0] : n.color, w: n.w, h: n.h });
      const before = snapshot();
      const copy = clone(n);
      copy.id = uid();
      copy.z = topZ() + 1;
      copy.created = copy.updated = new Date().toISOString();
      if (at) { copy.x = Math.round(spot.space ? at.x - 30 : at.x); copy.y = Math.round(spot.space ? at.y - 14 : at.y); }
      state.notes.push(copy);
      noteSel.clear();
      noteSel.add(copy.id);
      save();
      if (state.mode !== 'notes') setMode('notes'); else renderNotes();
      return undoable('Pasted a copy', before);
    }
    // tasks, events and cards
    const ev = src.item;
    const task = isTask(ev);
    let start = ev.start ? R.startOf(ev) : null;
    let end = ev.end ? R.endOf(ev) : null;
    if (spot.date && state.mode === 'calendar') {
      const base = start || R.startOfDay(spot.date);
      const len = start && end ? end - start : 0;
      start = new Date(spot.date.getFullYear(), spot.date.getMonth(), spot.date.getDate(), base.getHours(), base.getMinutes());
      if (spot.mins != null && !ev.allDay) start = new Date(spot.date.getFullYear(), spot.date.getMonth(), spot.date.getDate(), 0, spot.mins);
      end = new Date(start.getTime() + len);
    }
    let board = ev.board || null, list = ev.list || null;
    if (spot.list && state.mode === 'boards') {
      const b = boardOfList(spot.list);
      if (b) { board = b.id; list = spot.list; }
    }
    if (!full) {
      return openEditor(null, {
        type: task ? 'task' : 'event',
        start: start || undefined, end: end || undefined, nodate: !start, allDay: !!ev.allDay,
        color: ev.color || null, category: catOf(ev) ? ev.category : null, priority: ev.priority || 0,
        reminder: ev.reminder, board, list,
      });
    }
    const before = snapshot();
    const copy = clone(ev);
    delete copy.uid;
    copy.id = uid();
    copy.created = copy.updated = new Date().toISOString();
    if (start) { copy.start = R.fmtFor(ev, start); copy.end = R.fmtFor(ev, end); }
    copy.board = board;
    copy.list = list;
    if (!board) { delete copy.board; delete copy.list; }
    if (task) {
      copy.done = [];
      if (board) copy.order = cardsIn(board, list).reduce((m, c) => Math.max(m, (c.order || 0) + 1), 0);
    }
    state.events.push(copy);
    save();
    render();
    undoable(`Pasted a copy of “${ev.title}”`, before);
  }

  // Del: the selected notes, or the task / event / card / board under the pointer
  function onDeleteKey() {
    if (state.mode === 'notes') {
      if (noteSel.size) return deleteNotes([...noteSel]);
      const hit = itemUnderPointer();
      if (hit && hit.type === 'note') return deleteNotes([hit.item.id]);
      return;
    }
    const t = underPointer();
    const boardRow = t && t.closest('.ws-board[data-board]');
    if (boardRow || (t && t.closest('#board-title') && state.projTab === 'boards')) {
      const id = boardRow ? boardRow.dataset.board : state.boardId;
      const found = allBoards().find(({ b }) => b.id === id);
      if (!found) return;
      const { w, b } = found;
      const n = cardCount([b.id]);
      return askConfirm(`Delete the board “${b.name}”${n ? ` and its ${plural(n, 'card')}` : ''}?`, 'Delete board', () => {
        const before = snapshot();
        w.boards = w.boards.filter((x) => x.id !== b.id);
        state.events = state.events.filter((e) => e.board !== b.id);
        if (state.boardId === b.id) state.boardId = (allBoards()[0] || { b: {} }).b.id || null;
        save();
        render();
        undoable(`Deleted board “${b.name}”`, before);
      });
    }
    if (evSel.size) return deleteEvents([...evSel]);
    if (typeof libraryDeleteKey === 'function' && libraryDeleteKey()) return;
    const hit = itemUnderPointer();
    if (!hit || hit.type !== 'event') return;
    const ev = hit.item;
    if (isRepeating(ev)) return openEditor({ ev, start: ev.start ? R.parse(ev.start) : null, end: ev.end ? R.parse(ev.end) : null, key: ev.id }), toast('This one repeats: choose “Delete this one” or “Delete all” here.');
    const before = snapshot();
    state.events = state.events.filter((x) => x.id !== ev.id);
    save();
    render();
    undoable(`Deleted “${ev.title}”`, before);
  }

  // a small "are you sure?" box
  function askConfirm(text, yes, onYes, no = 'Cancel') {
    const o = $('#confirm-overlay');
    $('#confirm-text').textContent = text;
    $('#confirm-yes').textContent = yes;
    $('#confirm-no').textContent = no;
    // red only when the button deletes something
    $('#confirm-yes').className = /^delete/i.test(yes) ? 'btn danger' : 'btn primary';
    o.hidden = false;
    $('#confirm-yes').focus();
    const close = () => { o.hidden = true; $('#confirm-yes').onclick = $('#confirm-no').onclick = null; };
    $('#confirm-yes').onclick = () => { close(); onYes(); };
    $('#confirm-no').onclick = close;
  }

  async function onPasteKey() {
    // something from outside the app, like a screenshot or a YouTube link, goes onto the notes space
    let clip = null;
    try { clip = api ? await api.clipboardPeek() : null; } catch { /* no clipboard */ }
    const ours = clip && typeof clip.text === 'string' && clip.text.startsWith(COPY_MARK);
    if (!ours && clip && state.mode === 'notes') {
      const spot = pasteSpot();
      if (clip.image) {
        const it = await api.mediaFromClipboard().catch(() => null);
        if (it) return addMedia([it], spot.space);
      }
      const text = (clip.text || '').trim();
      const yt = /youtu\.?be/.test(text) ? youTubeId(text) : null;
      if (yt) return addMedia([{ kind: 'youtube', src: yt, name: '' }], spot.space);
    }
    if (copied) return pasteItem(copied, false);
    toast('Nothing copied yet. Point at a note, task or card and press Ctrl + C.');
  }
  function onDuplicateKey() {
    if (state.mode === 'notes' && noteSel.size > 1) {
      const items = state.notes.filter((x) => noteSel.has(x.id));
      return pasteGroup({ type: 'notes', items: clone(items), links: clone(state.links.filter((l) => noteSel.has(l.from) && noteSel.has(l.to))) }, true);
    }
    if (state.mode !== 'notes' && evSel.size > 1) return pasteEvents({ type: 'events', items: clone(state.events.filter((x) => evSel.has(x.id))) });
    if (copied) return pasteItem(copied, true);
    const hit = itemUnderPointer();
    if (hit && hit.type === 'notes') return pasteGroup({ type: 'notes', items: clone(hit.items), links: clone(state.links.filter((l) => hit.items.some((x) => x.id === l.from) && hit.items.some((x) => x.id === l.to))) }, true);
    if (hit) return pasteItem({ type: hit.type, item: clone(hit.item) }, true);
    toast('Point at a note, task or card, then press Ctrl + D to copy it with its contents.');
  }

