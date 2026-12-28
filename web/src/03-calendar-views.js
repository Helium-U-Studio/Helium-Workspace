  // ---------- render ----------
  // videos and YouTube players hold on to decoders and memory until told to let go
  // Sound and video players on the notes space are kept between redraws (so a song keeps playing
  // while you add notes, and nothing piles up); they're let go when their item is removed.
  const mediaCache = new Map(); // item id -> { src, kind, body }
  function dropMedia(id) {
    const c = mediaCache.get(id);
    if (!c) return;
    c.body.querySelectorAll('video, audio').forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); });
    mediaCache.delete(id);
  }
  function releaseMedia() {
    // leaving the notes space: videos pause (sound keeps playing); YouTube players stop
    if (state.mode !== 'notes') mediaCache.forEach((c) => c.body.querySelectorAll('video').forEach((v) => v.pause()));
    $('#view').querySelectorAll('.note-media iframe').forEach((f) => { f.src = 'about:blank'; });
  }

  // every redraw of a page keeps its scroll position and focus (00-core.js)
  function render(opts = {}) { return slow(`draw ${state.mode}`, () => renderNow(opts)); }
  function renderNow(opts = {}) {
    // another section than the one shown: nothing of the old page to keep, so it is not looked through
    const same = renderNow.shown === state.mode;
    renderNow.shown = state.mode;
    if (same) return keepPlace(() => renderPage(opts), $('#view'));
    keepPlace.fresh = true;
    try { return renderPage(opts); } finally { keepPlace.fresh = false; }
  }
  function renderPage(opts = {}) {
    releaseMedia();
    if (state.mode !== 'library') { pdfClose(); vaultClear(); } // the PDF reader lets its document go; nothing from the vault stays shown
    const m = state.mode;
    document.body.dataset.mode = m;
    wheelMode();
    document.querySelectorAll('#mode button').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
    // a small window: the strip scrolls. Asked once the new page is there: asked here, the browser
    // would have to lay out the page as it is halfway, for nothing (up to 20 ms)
    cancelAnimationFrame(renderPage.strip);
    renderPage.strip = requestAnimationFrame(() => { const s = $('#mode'), on = s.querySelector('button.active'); if (on && s.scrollWidth > s.clientWidth) on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
    $('#cal-nav').hidden = m !== 'calendar';
    $('#views').hidden = m !== 'calendar';
    $('#board-nav').hidden = m !== 'boards';
    $('#notes-nav').hidden = m !== 'notes';
    $('#settings-nav').hidden = m !== 'settings';
    // the calendar's panel belongs to the Calendar; the Desktop has its own; Notes and Settings use the full width
    $('#side-cal').hidden = m !== 'calendar';
    $('#side-desk').hidden = m !== 'desktop';
    $('#side-lab').hidden = m !== 'lab';
    $('#lab-nav').hidden = m !== 'lab';
    $('#side-office').hidden = m !== 'office';
    $('#office-nav').hidden = m !== 'office';
    if (m !== 'office') ofHost(); // the open files are put away, and stay as they are
    $('#side-portfolio').hidden = m !== 'portfolio';
    $('#portfolio-nav').hidden = m !== 'portfolio';
    $('#watch-nav').hidden = m !== 'watch';
    $('#side-watch').hidden = m !== 'watch';
    // tabs are hidden (not closed) wherever the browser is not on screen: Watch, Lab › Online,
    // Library › Browser (3.0.1)
    if (m !== 'watch' && !(m === 'lab' && labUI.tab === 'online') && !(m === 'library' && libUI.tab === 'browser')) watchLeave();
    stageCheck(); // Stage mode ends with the video it was showing
    if (m !== 'lab') labPhotoRelease(); // a plate photo is only held while the Lab is open
    applyDeskBg();
    $('#side-library').hidden = m !== 'library';
    $('#library-nav').hidden = m !== 'library';
    if (m !== 'library') libSel.clear();
    $('#side-boards').hidden = m !== 'boards';
    if (m === 'split') return splitPaint(); // up to four sections side by side (74-split.js)
    if (m === 'boards') return renderBoards();
    if (m === 'library') { document.title = `${libUI.tab === 'life' ? 'Life Notes' : libUI.tab === 'cards' ? 'Flashcards' : libUI.tab === 'sheets' ? 'Sheets' : libUI.tab === 'code' ? 'Code' : libUI.tab === 'vault' ? 'Vault' : libUI.tab === 'online' ? 'Online library' : 'Library'} — Helium Workspace`; return renderLibrary(); }
    if (m === 'desktop') { document.title = 'Desktop — Helium Workspace'; return renderDesktop(); }
    if (m === 'lab') return renderLab();
    if (m === 'portfolio') return renderPortfolio();
    if (m === 'office') return renderOffice();
    if (m === 'watch') return renderWatch('watch'); // Watch's own surface, whichever was drawn last
    if (m === 'notes' || m === 'settings') {
      document.title = `${m === 'notes' ? 'Sticky notes' : 'Settings'} — Helium Workspace`;
      if (m === 'notes') renderNotes();
      else renderSettings();
      renderMini();
      renderSidePanel();
      return;
    }

    $('#title').textContent = titleText();
    document.title = `${titleText()} — Helium Workspace`;
    document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('active', b.dataset.view === state.view));

    const view = $('#view');
    const prevScroll = view.querySelector('.tg-scroll');
    const keepScroll = !opts.resetScroll && prevScroll ? prevScroll.scrollTop : null;

    view.replaceChildren(
      state.view === 'year' ? renderYear() : state.view === 'month' ? renderMonth() : renderTimeGrid(visibleDays())
    );

    const sc = view.querySelector('.tg-scroll');
    if (sc) {
      if (keepScroll != null) sc.scrollTop = keepScroll;
      else {
        const showsToday = visibleDays().some((d) => R.sameDay(d, new Date()));
        const h = showsToday ? Math.max(0, new Date().getHours() - 2) : 7;
        sc.scrollTop = h * HOUR;
      }
    }
    renderMini();
    renderSidePanel();
  }

  // round tick-box for tasks
  function tick(o) {
    const b = el('span', 'tick');
    const done = isDone(o);
    b.setAttribute('role', 'checkbox');
    b.setAttribute('aria-checked', String(done));
    b.title = done ? 'Mark not done' : 'Mark complete';
    b.onclick = (e) => {
      e.stopPropagation();
      toggleDone(o);
    };
    return b;
  }

  // ---------- drag and drop ----------
  function makeDraggable(node, id) {
    node.draggable = true;
    node.addEventListener('dragstart', (e) => {
      state.dragId = id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', id);
      node.classList.add('dragging');
    });
    node.addEventListener('dragend', () => {
      state.dragId = null;
      node.classList.remove('dragging');
      document.querySelectorAll('.drop').forEach((n) => n.classList.remove('drop'));
    });
  }
  function dropTarget(node, onDrop) {
    node.addEventListener('dragover', (e) => {
      if (!state.dragId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      node.classList.add('drop');
    });
    node.addEventListener('dragleave', (e) => {
      if (!node.contains(e.relatedTarget)) node.classList.remove('drop');
    });
    node.addEventListener('drop', (e) => {
      if (!state.dragId) return;
      e.preventDefault();
      node.classList.remove('drop');
      const id = state.dragId;
      state.dragId = null;
      onDrop(id, e);
    });
  }

  // Drop an item on a calendar day. minutes = null keeps its time (or makes an undated task all-day).
  function dropOnDay(id, day, minutes) {
    const ev = byId(id);
    if (!ev) return;
    if (isRepeating(ev)) return toast('Repeating items can’t be dragged. Open it to change its dates.');
    const before = snapshot();
    let patch;
    if (!ev.start) {
      const s = minutes == null ? R.startOfDay(day) : new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
      const e = minutes == null ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59) : new Date(s.getTime() + TASK_MINUTES * MIN);
      patch = { start: R.fmt(s), end: R.fmt(e), allDay: minutes == null, reminder: ev.reminder != null ? ev.reminder : defRem('task') === '' ? null : defRem('task') };
    } else {
      const s = R.startOf(ev), e = R.endOf(ev); // real moments, so an event pinned to a time zone lands where it is dropped
      const delta = R.dayDiff(s, day);
      let ns = R.addDays(s, delta);
      if (minutes != null && !ev.allDay) ns = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
      if (ns.getTime() === s.getTime()) return;
      const ne = ev.allDay ? R.addDays(e, delta) : new Date(ns.getTime() + (e - s));
      patch = { start: R.fmtFor(ev, ns), end: R.fmtFor(ev, ne) };
    }
    state.events = state.events.map((x) => (x.id === id ? { ...x, ...patch, updated: new Date().toISOString() } : x));
    save();
    render();
    undoable(`Moved “${ev.title}” to ${dayLabel(day)}`, before);
  }

  // ----- year -----
  function renderYear() {
    const y = state.cursor.getFullYear();
    const ys = new Date(y, 0, 1), ye = new Date(y + 1, 0, 1);
    const today = new Date();
    const count = cached('yearCount:' + y, () => {
      const m = new Map();
      for (const o of occIn('all', ys, ye)) {
        if (isDone(o)) continue;
        const last = isTask(o.ev) || o.end <= o.start ? o.start : new Date(o.end - 1);
        for (let d = R.startOfDay(o.start); d <= last && d < ye; d = R.addDays(d, 1)) {
          if (d < ys) continue;
          const k = R.fmtDate(d);
          m.set(k, (m.get(k) || 0) + 1);
        }
      }
      return m;
    });
    const dow = dowLabels().map((d) => `<div class="dow">${d[0]}</div>`).join('');
    let html = '';
    for (let m = 0; m < 12; m++) {
      const cur = y === today.getFullYear() && m === today.getMonth() ? ' cur' : '';
      let cells = '';
      const lead = (new Date(y, m, 1).getDay() - state.settings.weekStart + 7) % 7;
      for (let i = 0; i < lead; i++) cells += '<div></div>';
      for (let day = 1; day <= R.daysInMonth(y, m); day++) {
        const d = new Date(y, m, day), k = R.fmtDate(d), n = count.get(k) || 0;
        const cls = (n ? (n >= 5 ? 'l3' : n >= 3 ? 'l2' : 'l1') : '') + (R.sameDay(d, today) ? ' today' : '');
        cells += `<button class="${cls}" data-date="${k}" title="${dayLabel(d)}${n ? ` · ${n} item${n === 1 ? '' : 's'}` : ''}">${day}</button>`;
      }
      html += `<div class="ym"><button class="ym-name${cur}" data-month="${m}" title="Open month">${MONTHS[m]}</button><div class="ym-grid">${dow}${cells}</div></div>`;
    }
    const root = el('div', 'year');
    root.innerHTML = html; // built only from numbers and fixed labels, never from user text
    root.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.month != null) goto(new Date(y, +b.dataset.month, 1), 'month');
      else if (b.dataset.date) goto(R.parse(b.dataset.date), 'day');
    };
    return root;
  }

  // ----- month -----
  function renderMonth() {
    const c = state.cursor;
    const first = new Date(c.getFullYear(), c.getMonth(), 1);
    const gs = sow(first);
    const ge = R.addDays(gs, 42);
    const today = new Date();
    const occ = occIn('all', gs, ge);

    const byDay = new Map();
    for (const o of occ) {
      const last = isTask(o.ev) || o.end <= o.start ? o.start : new Date(o.end - 1); // tasks live on their due day only
      for (let d = R.startOfDay(o.start); d <= last && d < ge; d = R.addDays(d, 1)) {
        if (d < gs) continue;
        const k = R.fmtDate(d);
        if (!byDay.has(k)) byDay.set(k, []);
        byDay.get(k).push(o);
      }
    }

    const root = el('div', 'month');
    const dow = el('div', 'month-dow');
    dowLabels().forEach((d) => dow.append(el('div', null, d)));
    const grid = el('div', 'month-grid');
    root.append(dow, grid);

    const mainH = $('#view').clientHeight || 700;
    const rowH = (mainH - 32) / 6;
    const maxChips = Math.max(1, Math.floor((rowH - 32) / 20));

    for (let i = 0; i < 42; i++) {
      const d = R.addDays(gs, i);
      const cell = el('div', 'cell');
      if (d.getMonth() !== c.getMonth()) cell.classList.add('out');
      if (R.sameDay(d, today)) cell.classList.add('today');
      const num = el('div', 'num', d.getDate() === 1 ? `${d.getDate()} ${MON[d.getMonth()]}` : d.getDate());
      if (d.getDate() === 1) { num.style.width = 'auto'; num.style.borderRadius = '12px'; num.style.padding = '0 8px'; }
      num.title = 'Open day';
      num.onclick = (e) => { e.stopPropagation(); goto(d, 'day'); };
      cell.append(num);

      const list = (byDay.get(R.fmtDate(d)) || []).sort(
        (a, b) => isAllDayLike(b) - isAllDayLike(a) || isDone(a) - isDone(b) || a.start - b.start
      );
      const shownN = list.length > maxChips ? maxChips - 1 : list.length;
      list.slice(0, shownN).forEach((o) => cell.append(chip(o)));
      if (list.length > shownN) {
        const more = el('div', 'more', `+${list.length - shownN} more`);
        more.onclick = (e) => { e.stopPropagation(); goto(d, 'day'); };
        cell.append(more);
      }
      cell.onclick = () => openEditor(null, defaultSlot(d, 'event'));
      cell.dataset.date = R.fmtDate(d);
      dropTarget(cell, (id) => dropOnDay(id, d, null));
      grid.append(cell);
    }
    return root;
  }

  function chip(o) {
    const c = colorOf(o.ev);
    const task = isTask(o.ev);
    const node = el('div', 'chip');
    node.dataset.id = o.ev.id;
    if (evSel.has(o.ev.id)) node.classList.add('picked');
    node.title = pvEvHidden(o.ev) ? PV_SPOKEN : `${task ? 'Task: ' : ''}${o.ev.title}\n${whenText(o)}`;
    if (task) node.classList.add('task');
    if (isDone(o)) node.classList.add('done');
    if (isAllDayLike(o)) {
      node.classList.add('solid');
      node.style.background = c;
      node.style.color = inkFor(c);
      node.style.setProperty('--tick-ink', inkFor(c) === '#ffffff' ? '#0f1115' : '#ffffff');
      if (task) node.append(tick(o));
      node.append(el('span', 'n', evT(o.ev)));
    } else {
      if (task) {
        const t = tick(o);
        t.style.color = c;
        node.append(t);
      } else {
        const dot = el('span', 'dot');
        dot.style.background = c;
        node.append(dot);
      }
      node.append(el('span', 't', tm(o.start)), el('span', 'n', evT(o.ev)));
    }
    node.onclick = (e) => { e.stopPropagation(); openEditor(o); };
    if (!isRepeating(o.ev)) makeDraggable(node, o.ev.id);
    return node;
  }

  // ----- week / day -----
  function layoutColumns(items) {
    items.sort((a, b) => a.s - b.s || b.e - a.e);
    let cluster = [], clusterEnd = -1;
    const flush = () => {
      const cols = [];
      for (const it of cluster) {
        let c = cols.findIndex((end) => end <= it.s);
        if (c < 0) { c = cols.length; cols.push(0); }
        cols[c] = it.ve;
        it.col = c;
      }
      cluster.forEach((it) => (it.ncol = cols.length));
      cluster = [];
    };
    for (const it of items) {
      it.ve = Math.max(it.e, it.s + 25); // visual end, so tiny items still get room
      if (cluster.length && it.s >= clusterEnd) { flush(); clusterEnd = -1; }
      cluster.push(it);
      clusterEnd = Math.max(clusterEnd, it.ve);
    }
    if (cluster.length) flush();
    return items;
  }

  function renderTimeGrid(days) {
    const today = new Date();
    const rs = days[0];
    const re = R.addDays(days[days.length - 1], 1);
    const occ = occIn('all', rs, re);

    const root = el('div', 'tg');
    root.style.setProperty('--cols', days.length);

    const head = el('div', 'tg-row tg-head');
    head.append(el('div'));
    days.forEach((d) => {
      const h = el('div', 'dh');
      if (R.sameDay(d, today)) h.classList.add('today');
      h.append(el('span', 'w', DOW_SHORT_JS[d.getDay()]), el('span', 'd', d.getDate()));
      h.onclick = () => goto(d, 'day');
      head.append(h);
    });

    const allday = el('div', 'tg-row tg-allday');
    allday.append(el('div', 'lbl', 'all-day'));
    const adCells = days.map((d) => {
      const c = el('div', 'ad');
      c.ondblclick = () => openEditor(null, { ...defaultSlot(d, 'event'), allDay: true });
      c.dataset.date = R.fmtDate(d);
      dropTarget(c, (id) => dropOnDay(id, d, null));
      allday.append(c);
      return c;
    });

    const scroll = el('div', 'tg-scroll');
    const body = el('div', 'tg-row tg-body');
    const gutter = el('div', 'tg-gutter');
    for (let h = 1; h < 24; h++) {
      const s = el('span', null, hourLabel(h));
      s.style.top = `${h * HOUR}px`;
      gutter.append(s);
    }
    body.append(gutter);

    days.forEach((d, i) => {
      const dayStart = d;
      const dayEnd = R.addDays(d, 1);
      const col = el('div', 'tg-col');
      if (R.sameDay(d, today)) col.classList.add('today');

      const items = [];
      for (const o of occ) {
        if (isTask(o.ev) && !R.sameDay(o.start, d)) continue; // tasks live on their due day only
        if (o.end <= dayStart || o.start >= dayEnd) {
          if (!(o.start.getTime() === o.end.getTime() && o.start >= dayStart && o.start < dayEnd)) continue;
        }
        if (isAllDayLike(o)) { adCells[i].append(chip(o)); continue; }
        const s = Math.max(o.start, dayStart), e = Math.min(o.end, dayEnd);
        items.push({ o, s: (s - dayStart) / MIN, e: (e - dayStart) / MIN });
      }

      for (const it of layoutColumns(items)) {
        const o = it.o;
        const task = isTask(o.ev);
        const node = el('div', 'tg-ev');
        node.dataset.id = o.ev.id;
        if (evSel.has(o.ev.id)) node.classList.add('picked');
        if (task) node.classList.add('task');
        if (isDone(o)) node.classList.add('done');
        const h = Math.max(((it.e - it.s) / 60) * HOUR - 2, 18);
        node.style.top = `${(it.s / 60) * HOUR + 1}px`;
        node.style.height = `${h}px`;
        node.style.left = `calc(${(it.col / it.ncol) * 100}% + 2px)`;
        node.style.width = `calc(${100 / it.ncol}% - 5px)`;
        node.style.background = colorOf(o.ev);
        node.style.color = inkFor(colorOf(o.ev));
        node.style.setProperty('--tick-ink', inkFor(colorOf(o.ev)) === '#ffffff' ? '#0f1115' : '#ffffff');
        node.title = pvEvHidden(o.ev) ? PV_SPOKEN : `${task ? 'Task: ' : ''}${o.ev.title}\n${whenText(o)}${o.ev.notes ? '\n\n' + o.ev.notes : ''}`;
        const name = el('div', 'n');
        if (task) name.append(tick(o));
        name.append(el('span', null, evT(o.ev)));
        const time = el('div', 't', task ? tm(o.start) : `${tm(o.start)} – ${tm(o.end)}`);
        if (h < 34) node.classList.add('short');
        node.append(name, time);
        if (isRepeating(o.ev) && h >= 50) node.append(el('div', 'rep', '↻ repeats'));
        node.onclick = (e) => { e.stopPropagation(); openEditor(o); };
        if (!isRepeating(o.ev)) makeDraggable(node, o.ev.id);
        col.append(node);
      }

      if (R.sameDay(d, today)) {
        const line = el('div', 'now-line');
        line.style.top = `${((today - dayStart) / MIN / 60) * HOUR}px`;
        col.append(line);
      }

      col.onclick = (e) => {
        if (e.target !== col) return;
        const mins = Math.floor(((e.offsetY / HOUR) * 60) / 30) * 30;
        const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, mins);
        openEditor(null, { start, end: new Date(start.getTime() + evLen()), allDay: false, type: 'event' });
      };
      col.dataset.date = R.fmtDate(d);
      col.dataset.timed = '1';
      dropTarget(col, (id, e) => {
        const y = e.clientY - col.getBoundingClientRect().top;
        const mins = Math.min(23 * 60 + 30, Math.max(0, Math.floor(((y / HOUR) * 60) / 30) * 30));
        dropOnDay(id, d, mins);
      });
      body.append(col);
    });

    scroll.append(body);
    root.append(head, allday, scroll);
    return root;
  }

  // ----- sidebar (calendar mode) -----
  function renderMini() {
    const base = state.miniCursor || state.cursor;
    const first = new Date(base.getFullYear(), base.getMonth(), 1);
    const gs = sow(first);
    const ge = R.addDays(gs, 42);
    const today = new Date();
    const busy = cached('busy:' + +gs, () => {
      const set = new Set();
      for (const o of occIn('all', gs, ge)) {
        if (isDone(o)) continue;
        const last = isTask(o.ev) || o.end <= o.start ? o.start : new Date(o.end - 1);
        for (let d = R.startOfDay(o.start); d <= last && d < ge; d = R.addDays(d, 1)) set.add(R.fmtDate(d));
      }
      return set;
    });
    const weekStart = sow(state.cursor);

    const root = $('#mini');
    const head = el('div', 'mini-head');
    const prev = el('button', 'icon-btn', '‹');
    const next = el('button', 'icon-btn', '›');
    prev.onclick = () => shiftMini(-1);
    next.onclick = () => shiftMini(1);
    const nav = el('div');
    nav.append(prev, next);
    head.append(el('strong', null, `${MONTHS[first.getMonth()]} ${first.getFullYear()}`), nav);

    const grid = el('div', 'mini-grid');
    dowLabels().forEach((d) => grid.append(el('div', 'dow', d[0])));
    for (let i = 0; i < 42; i++) {
      const d = R.addDays(gs, i);
      const b = el('button', null, d.getDate());
      if (d.getMonth() !== first.getMonth()) b.classList.add('out');
      if (R.sameDay(d, today)) b.classList.add('today');
      if (busy.has(R.fmtDate(d))) b.classList.add('has');
      if (R.sameDay(d, state.cursor)) b.classList.add('selected');
      else if (state.view === 'week' && d >= weekStart && d < R.addDays(weekStart, 7)) b.classList.add('in-range');
      b.onclick = () => goto(d);
      grid.append(b);
    }
    root.replaceChildren(head, grid);
  }

  function shiftMini(dir) {
    const base = state.miniCursor || state.cursor;
    state.miniCursor = new Date(base.getFullYear(), base.getMonth() + dir, 1);
    renderMini();
  }

  function renderSidePanel() {
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
    $('#upcoming').hidden = state.tab !== 'upcoming';
    $('#tasks').hidden = state.tab !== 'tasks';
    $('#cats').hidden = state.tab !== 'cats';
    if (state.tab === 'upcoming') renderUpcoming();
    if (state.tab === 'cats') renderCats();
    if (state.tab === 'tasks') renderTasks();
    else updateTaskBadge(taskGroups());
  }
  function updateTaskBadge({ overdue, todays }) {
    const badge = $('#task-badge');
    const due = overdue.length + todays.length;
    badge.hidden = !due;
    badge.textContent = due;
    badge.classList.toggle('over', overdue.length > 0);
  }

  function renderUpcoming() {
    const now = new Date();
    const from = new Date(Math.floor(now / MIN) * MIN); // to the minute, so it can be cached
    const list = occIn('events', from, R.addDays(R.startOfDay(now), 15)).filter((o) => o.end > now)
      .sort((a, b) => a.start - b.start)
      .slice(0, 10);
    const ul = $('#upcoming');
    ul.replaceChildren();
    if (!list.length) {
      ul.append(el('li', 'empty', 'No events in the next two weeks.'));
      return;
    }
    for (const o of list) {
      const li = el('li');
      const bar = el('span', 'bar');
      bar.style.background = colorOf(o.ev);
      const txt = el('div');
      txt.style.minWidth = '0';
      txt.append(el('div', 'u-title', evT(o.ev)), el('div', 'u-when', whenText(o)));
      li.append(bar, txt);
      li.onclick = () => { goto(o.start); openEditor(o); };
      ul.append(li);
    }
  }

  // Open tasks grouped like Google Tasks: Overdue / Today / Upcoming, plus undated ones.
  // Repeating tasks only show their latest missed and next upcoming occurrence.
  function taskGroups() {
    return cached('taskGroups:' + R.fmtDate(new Date()), buildTaskGroups);
  }
  function buildTaskGroups() {
    const today = R.startOfDay(new Date());
    const tomorrow = R.addDays(today, 1);
    const occ = occIn('tasks', R.addDays(today, -365), R.addDays(today, 61))
      .filter((o) => !isDone(o))
      .sort((a, b) => a.start - b.start);

    const overdue = [], todays = [], upcoming = [];
    const lastMissed = new Map(), nextUp = new Set();
    for (const o of occ) {
      if (o.start < today) {
        if (!isRepeating(o.ev)) overdue.push(o);
        else if (o.start >= R.addDays(today, -7)) lastMissed.set(o.ev.id, o);
      } else if (o.start < tomorrow) {
        todays.push(o);
      } else if (!isRepeating(o.ev) || !nextUp.has(o.ev.id)) {
        if (isRepeating(o.ev) && todays.some((t) => t.ev.id === o.ev.id)) continue;
        nextUp.add(o.ev.id);
        upcoming.push(o);
      }
    }
    overdue.push(...lastMissed.values());
    overdue.sort((a, b) => a.start - b.start);
    const undated = state.events.filter((e) => isTask(e) && !e.start && isVisible(e) && !isDoneEv(e, '')).map(bare);
    return { overdue, todays, upcoming: upcoming.slice(0, 20), undated: undated.slice(0, 30) };
  }

  function renderTasks() {
    const groups = taskGroups();
    const { overdue, todays, upcoming, undated } = groups;
    updateTaskBadge(groups);

    const root = $('#tasks');
    root.replaceChildren();
    const add = el('button', 'add-task', '+ Add a task');
    add.onclick = () => openEditor(null, defaultSlot(new Date(), 'task'));
    root.append(add);

    if (!overdue.length && !todays.length && !upcoming.length && !undated.length) {
      root.append(el('div', 'task-empty', 'No open tasks. Nice.'));
      return;
    }
    const group = (label, list, over, hint) => {
      if (!list.length) return;
      const g = el('div', 'task-group');
      const h = el('h3', over ? 'over' : null, label);
      if (hint) h.title = hint;
      g.append(h);
      for (const o of list) {
        const row = el('div', 'task-row');
        const t = tick(o);
        t.style.color = colorOf(o.ev);
        const body = el('div', 'body');
        const board = o.ev.board && findBoard(o.ev.board);
        const sub = o.start ? whenText(o) + (isRepeating(o.ev) ? ' · ↻' : '') : board ? board.name : 'Drag onto a day';
        body.append(el('div', 'u-title', evT(o.ev)), el('div', 'u-when' + (over ? ' over' : ''), sub));
        row.append(t, body);
        row.onclick = () => { if (o.start) goto(o.start); openEditor(o); };
        if (!isRepeating(o.ev)) makeDraggable(row, o.ev.id);
        g.append(row);
      }
      root.append(g);
    };
    group('Overdue', overdue, true);
    group('Today', todays);
    group('Upcoming', upcoming);
    group('No date', undated, false, 'Drag one onto the calendar to give it a date');
  }

  // ----- categories -----
  function renderCats() {
    const root = $('#cats');
    root.replaceChildren();
    const counts = new Map();
    for (const e of vEvents()) {
      const k = catOf(e) ? e.category : '';
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const row = (name, color, visible, n, onToggle, onEdit, items, id) => {
      const r = el('div', 'cat-row' + (visible ? '' : ' off'));
      const box = el('span', 'box', visible ? '✓' : '');
      box.style.borderColor = color;
      if (visible) box.style.background = color;
      r.append(box, el('span', 'name', name), el('span', 'count', n || ''));
      if (onEdit) {
        const ed = el('button', 'row-edit', '✎');
        ed.title = 'Rename, recolour or delete';
        ed.onclick = (e) => { e.stopPropagation(); onEdit(); };
        r.append(ed);
      }
      const sh = el('button', 'row-edit', '↗');
      sh.title = 'Share this category as a calendar file';
      sh.onclick = (e) => { e.stopPropagation(); shareCategory(name, items()); };
      r.append(sh);
      r.title = visible ? 'Click to hide' : 'Click to show';
      r.onclick = onToggle;
      if (id) r.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [{ label: 'Edit…', fn: onEdit }, pvHideRow(id, render, 'this category and its items'), boxRow(id)]); };
      root.append(r);
    };
    for (const c of vCats()) {
      row(c.name, c.color, !c.hidden, counts.get(c.id),
        () => { c.hidden = !c.hidden; save(); render(); },
        () => editCategory(c),
        () => state.events.filter((e) => e.category === c.id), c.id);
    }
    row('No category', '#8a90a0', !state.hideUncat, counts.get(''), () => { state.hideUncat = !state.hideUncat; save(); render(); },
      null, () => state.events.filter((e) => !catOf(e)));
    root.append(...boxStubs(['category']));
    const add = el('button', 'add-task', '+ New category');
    add.onclick = () => editCategory(null);
    root.append(add);
    if (state.categories.some((c) => c.hidden) || state.hideUncat) {
      root.append(el('div', 'cat-hint', 'Hidden categories stay off the calendar and lists. Their reminders still fire.'));
    }
  }

  function editCategory(c) {
    askName({
      heading: c ? 'Edit category' : 'New category',
      name: c ? c.name : '',
      color: c ? c.color : COLORS[state.categories.length % COLORS.length],
      onSave: (name, color) => {
        if (c) { c.name = name; c.color = color; }
        else state.categories.push({ id: uid(), name, color, hidden: false });
      },
      onDelete: c && (() => {
        const before = snapshot();
        state.categories = state.categories.filter((x) => x.id !== c.id);
        state.events = state.events.map((e) => (e.category === c.id ? { ...e, category: null, color: e.color || c.color } : e));
        return { msg: `Deleted category “${c.name}”. Its items were kept.`, before };
      }),
    });
  }

  function setTab(t) {
    state.tab = t;
    save();
    renderSidePanel();
  }

