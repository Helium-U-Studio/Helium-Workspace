  // ---------- full-screen day agenda (2.7), the Today screen (2.8c item 14) ----------
  // The day as one big list: all-day items, then everything with a time (events, tasks, reminders,
  // alarms and lab timers) in order, a line at "now", and the day's habits. G opens it (and Today
  // on the Desktop); arrows go to the day before and after; Escape closes. It repaints every 30
  // seconds while open. For today it also shows the weather (from the last fetch), overdue tasks,
  // and focus time; tasks can be ticked in place. It writes nothing of its own to the data file.
  const AGENDA_TICK_MS = 30 * 1000;
  const AGENDA_OVERDUE_MAX = 8; // the rest are one press away in Tasks
  const agenda = { day: null, timer: 0, box: null };
  function agendaItems(day) {
    const from = R.startOfDay(day), to = R.addDays(from, 1), out = [];
    for (const o of R.allOccurrences(vEvents().filter((e) => e.start && !e.board), from, to)) {
      out.push({ at: o.ev.allDay ? null : o.start, end: o.end, title: evT(o.ev, '(untitled)'), kind: isTask(o.ev) ? 'task' : 'event', occ: isTask(o.ev) ? o : null, done: isDone(o), color: colorOf(o.ev), open: () => { agendaClose(); openEditor(o); } });
    }
    for (const r of state.reminders) {
      for (let at = Remind.next(r, from.getTime() - 1), k = 0; at && at < to && k < 50; at = Remind.next(r, at.getTime()), k++) out.push({ at, title: r.text, kind: 'reminder', done: !!r.done && at < new Date() });
    }
    for (const a of state.alarms) {
      const at = nextRing(a, new Date(from.getTime() - 1));
      if (at && at < to) out.push({ at, title: a.label || 'Alarm', kind: 'alarm' });
    }
    for (const t of state.lab.timers) if (t.endsAt && t.endsAt >= from.getTime() && t.endsAt < to.getTime()) out.push({ at: new Date(t.endsAt), title: `${t.name} (lab timer)`, kind: 'timer' });
    return out.sort((a, b) => (a.at ? a.at.getTime() : -1) - (b.at ? b.at.getTime() : -1));
  }
  const AGENDA_ICONS = { event: '●', task: '☐', reminder: '⏰', alarm: '🔔', timer: '⚗' };
  function agendaPaint() {
    const box = agenda.box;
    if (!box) return;
    const day = agenda.day, now = new Date(), isToday = R.sameDay ? R.sameDay(day, now) : R.startOfDay(day).getTime() === R.startOfDay(now).getTime();
    box.querySelector('.ag-date').textContent = day.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    box.querySelector('.ag-clock').textContent = isToday ? tm(now) : '';
    const list = box.querySelector('.ag-list');
    list.replaceChildren();
    const items = agendaItems(day);
    const allDay = items.filter((x) => !x.at), timed = items.filter((x) => x.at);
    if (allDay.length) {
      const g = el('div', 'ag-allday');
      for (const x of allDay) g.append(agendaRow(x, false));
      list.append(g);
    }
    let nowShown = !isToday;
    for (const x of timed) {
      if (!nowShown && x.at > now) { list.append(el('div', 'ag-now', `Now · ${tm(now)}`)); nowShown = true; }
      list.append(agendaRow(x, isToday && (x.end ? x.end < now : x.at < now)));
    }
    if (!nowShown) list.append(el('div', 'ag-now', `Now · ${tm(now)}`));
    if (!items.length) list.append(el('p', 'ag-empty', isToday ? 'Nothing planned today.' : 'Nothing planned.'));
    agendaToday(box.querySelector('.ag-today'), isToday, now);
    const hb = box.querySelector('.ag-habits');
    const k = Habits.key(day), due = state.habits.filter((h) => Habits.due(h, k));
    hb.replaceChildren(...(due.length ? [el('h3', null, 'Habits'), ...due.map((h) => {
      const b = el('button', 'ag-habit' + (h.log.includes(k) ? ' on' : ''), `${h.log.includes(k) ? '✓' : '○'} ${h.emoji ? h.emoji + ' ' : ''}${h.name}`);
      b.setAttribute('aria-pressed', String(h.log.includes(k)));
      b.onclick = () => { habitTick(h, k); agendaPaint(); };
      return b;
    })] : []));
  }
  function agendaRow(x, past) {
    // a task row is not one button: its tick is its own control, so it can be ticked in place
    const asButton = x.open && !x.occ;
    const r = el(asButton ? 'button' : 'div', `ag-row ag-${x.kind}` + (past ? ' past' : '') + (x.done ? ' done' : ''));
    if (asButton) { r.type = 'button'; r.onclick = x.open; }
    const time = el('span', 'ag-time', x.at ? tm(x.at) : 'All day');
    let dot;
    if (x.occ) {
      dot = agendaTick(x.occ, x.title);
    } else {
      dot = el('span', 'ag-ic', AGENDA_ICONS[x.kind] || '•');
    }
    if (x.color) dot.style.color = x.color;
    let title = el('span', 'ag-title', x.title);
    if (x.occ && x.open) { title = el('button', 'ag-title ag-open', x.title); title.type = 'button'; title.onclick = x.open; }
    r.append(time, dot, title, el('span', 'ag-end', x.at && x.end && x.kind === 'event' ? `until ${tm(x.end)}` : ''));
    return r;
  }
  function agendaTick(o, title) {
    const done = isDone(o);
    const b = el('button', 'ag-ic ag-tick' + (done ? ' on' : ''), done ? '☑' : '☐');
    b.type = 'button';
    b.setAttribute('role', 'checkbox');
    b.setAttribute('aria-checked', String(done));
    b.setAttribute('aria-label', `${done ? 'Mark not done' : 'Mark done'}: ${title}`);
    b.onclick = (e) => { e.stopPropagation(); toggleDone(o); agendaPaint(); const t = agenda.box && agenda.box.querySelector(`.ag-tick[aria-label$="${CSS.escape(title)}"]`); if (t) t.focus(); };
    return b;
  }

  // today's extras: weather (cached only), overdue tasks, focus time
  function agendaToday(box, isToday, now) {
    box.replaceChildren();
    if (!isToday) return;
    const sec = (name, ...kids) => { const d = el('section', 'ag-sec'); d.append(el('h3', null, name), ...kids); box.append(d); };
    const p = state.settings.weatherOn && wxPlace(), c = p && WX().cache[p.id], cur = c && c.data && c.data.current;
    if (cur) {
      const line = el('div', 'ag-weather');
      line.append(wxIcon(cur.weather_code, !!cur.is_day, 22), el('span', null, `${p.name}: ${WX_TEXT[cur.weather_code] || ''}, ${temp(cur.temperature_2m)}`));
      line.title = `From the last weather check, ${new Date(c.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      sec('Weather', line);
    }
    const over = taskGroups().overdue;
    if (over.length) {
      const list = el('div', 'ag-over');
      for (const o of over.slice(0, AGENDA_OVERDUE_MAX)) {
        const r = el('div', 'ag-row ag-task ag-small');
        const name = el('button', 'ag-title ag-open', evT(o.ev, '(untitled)'));
        name.type = 'button';
        name.onclick = () => { agendaClose(); openEditor(o); };
        r.append(el('span', 'ag-time over', o.start ? o.start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''), agendaTick(o, o.ev.title || '(untitled)'), name, el('span', 'ag-end', ''));
        list.append(r);
      }
      if (over.length > AGENDA_OVERDUE_MAX) list.append(el('p', 'ag-empty-small', `and ${over.length - AGENDA_OVERDUE_MAX} more in Tasks`));
      sec('Overdue', list);
    } else sec('Overdue', el('p', 'ag-empty-small', 'Nothing overdue.'));
    const key = Srs.dayKey(now);
    const mine = state.focusLog.filter((x) => x && x.day === key && x.minutes > 0);
    const total = mine.reduce((n, x) => n + Math.min(600, x.minutes), 0);
    const parts = [el('p', 'ag-focus-total', total ? `${Math.floor(total / 60) ? `${Math.floor(total / 60)} h ` : ''}${total % 60 ? `${total % 60} min` : ''}`.trim() + ' focused today' : 'No focus time yet today.')];
    const byProject = new Map();
    for (const x of mine) if (x.project) byProject.set(x.project, (byProject.get(x.project) || 0) + Math.min(600, x.minutes));
    for (const [id, m] of byProject) {
      const pr = (pjUI.list || []).find((y) => y.id === id);
      parts.push(el('p', 'ag-empty-small', `${pr ? pr.name : 'A project not on this computer'}: ${m} min`));
    }
    const go = el('button', 'btn', 'Start focus');
    go.type = 'button';
    go.onclick = () => { agendaClose(); openAlarms(true, 'focus'); };
    sec('Focus', ...parts, go);
  }
  function agendaOpen(day = new Date()) {
    if (PANE) return paneAsk('agendaOpen', day);
    agenda.day = R.startOfDay(day);
    if (!agenda.box) {
      const box = el('div', 'agenda-full');
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Day agenda');
      box.tabIndex = -1;
      const head = el('div', 'ag-head');
      const nav = el('div', 'ag-nav');
      const btn = (label, aria, fn) => { const b = el('button', 'btn ghost', label); b.type = 'button'; b.setAttribute('aria-label', aria); b.onclick = fn; nav.append(b); };
      btn('‹', 'Day before', () => { agenda.day = R.addDays(agenda.day, -1); agendaPaint(); });
      btn('Today', 'Today', () => { agenda.day = R.startOfDay(new Date()); agendaPaint(); });
      btn('›', 'Day after', () => { agenda.day = R.addDays(agenda.day, 1); agendaPaint(); });
      btn('✕', 'Close', agendaClose);
      const left = el('div');
      left.append(el('div', 'ag-clock'), el('h2', 'ag-date'));
      head.append(left, nav);
      const body = el('div', 'ag-body');
      const side = el('div', 'ag-side');
      side.append(el('div', 'ag-today'), el('div', 'ag-habits'));
      body.append(el('div', 'ag-list'), side);
      box.append(head, body);
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); agendaClose(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); agenda.day = R.addDays(agenda.day, -1); agendaPaint(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); agenda.day = R.addDays(agenda.day, 1); agendaPaint(); }
      });
      document.body.append(box);
      agenda.box = box;
    }
    agendaPaint();
    agenda.box.focus();
    clearInterval(agenda.timer);
    agenda.timer = setInterval(() => { if (!document.hidden) agendaPaint(); }, AGENDA_TICK_MS);
  }
  function agendaClose() {
    clearInterval(agenda.timer); agenda.timer = 0;
    if (agenda.box) { agenda.box.remove(); agenda.box = null; }
  }
  window.heliumDiagnostics.agenda = () => ({ open: !!agenda.box, timer: !!agenda.timer, rows: agenda.box ? agenda.box.querySelectorAll('.ag-list .ag-row').length : 0, today: agenda.box ? [...agenda.box.querySelectorAll('.ag-today h3')].map((h) => h.textContent) : [], now: agenda.box ? !!agenda.box.querySelector('.ag-now') : false, day: agenda.day && agenda.day.toDateString() });
