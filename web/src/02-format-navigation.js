  // ---------- formatting ----------
  const dayLabel = (d) => `${DOW_SHORT_JS[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`;
  function relDay(d) {
    const diff = R.dayDiff(new Date(), d);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    return dayLabel(d);
  }
  function whenText(o) {
    if (!o.start) return 'No date';
    if (isTask(o.ev)) return o.ev.allDay ? relDay(o.start) : `${relDay(o.start)}, ${tm(o.start)}`;
    if (o.ev.allDay) {
      const lastDay = new Date(o.end - 1);
      return R.sameDay(o.start, lastDay) ? `${relDay(o.start)} · All day` : `${relDay(o.start)} – ${dayLabel(lastDay)}`;
    }
    const sameDay = R.sameDay(o.start, new Date(o.end - 1));
    return sameDay
      ? `${relDay(o.start)}, ${tm(o.start)} – ${tm(o.end)}`
      : `${relDay(o.start)} ${tm(o.start)} – ${dayLabel(o.end)} ${tm(o.end)}`;
  }

  // ---------- range / navigation ----------
  function visibleDays() {
    if (state.view === 'day') return [state.cursor];
    const ws = sow(state.cursor);
    return Array.from({ length: 7 }, (_, i) => R.addDays(ws, i));
  }

  function titleText() {
    const c = state.cursor;
    if (state.view === 'year') return String(c.getFullYear());
    if (state.view === 'month') return `${MONTHS[c.getMonth()]} ${c.getFullYear()}`;
    if (state.view === 'day') return `${DOW_LONG[c.getDay()]} ${c.getDate()} ${MONTHS[c.getMonth()]} ${c.getFullYear()}`;
    const days = visibleDays();
    const a = days[0], b = days[6];
    if (a.getMonth() === b.getMonth()) return `${a.getDate()} – ${b.getDate()} ${MON[b.getMonth()]} ${b.getFullYear()}`;
    if (a.getFullYear() === b.getFullYear()) return `${a.getDate()} ${MON[a.getMonth()]} – ${b.getDate()} ${MON[b.getMonth()]} ${b.getFullYear()}`;
    return `${a.getDate()} ${MON[a.getMonth()]} ${a.getFullYear()} – ${b.getDate()} ${MON[b.getMonth()]} ${b.getFullYear()}`;
  }

  function shift(dir) {
    const c = state.cursor;
    if (state.view === 'year' || state.view === 'month') {
      // keep the day-of-month where possible, clamp otherwise (31 Jan -> 28 Feb, 29 Feb -> 28 Feb)
      const t = state.view === 'year' ? new Date(c.getFullYear() + dir, c.getMonth(), 1) : new Date(c.getFullYear(), c.getMonth() + dir, 1);
      state.cursor = new Date(t.getFullYear(), t.getMonth(), Math.min(c.getDate(), R.daysInMonth(t.getFullYear(), t.getMonth())));
    } else {
      state.cursor = R.addDays(c, dir * (state.view === 'week' ? 7 : 1));
    }
    state.miniCursor = null;
    render();
  }

  function setView(v) {
    if (state.view === v) return;
    state.view = v;
    save({ place: true });
    render({ resetScroll: true });
  }

  function setMode(m) {
    if (m !== state.mode) raStop(); // reading aloud belongs to the section it started in
    if (state.mode === m) return;
    missionKeep(); // how this section looks now, for Mission Control (80-mission.js)
    if (PANE && !HOST.mode(PANE, m)) return toast('Internet is already open in another part. It can be in one at a time.', null, { safe: true });
    if (state.mode === 'split') splitLeave(); // the parts close; the split button brings them back
    if (state.mode === 'boards') pgLeave(); // Projects › Documentation lets its editor's timer go
    if (state.mode === 'library' && typeof codeLeave === 'function') codeLeave(); // Library › Code lets its editor go
    if (state.mode === 'office') ofLeave(); // what is not saved yet is saved now
    viewSide(state.mode, m);
    state.mode = m;
    if (m === 'boards' && !state.workspaces.length) {
      // first visit: start with one project and board so there's something to use
      const b = { id: uid(), name: 'My board', lists: DEFAULT_LISTS.map((name) => ({ id: uid(), name })) };
      const w = { id: uid(), name: 'My project', boards: [b] };
      state.workspaces.push(w);
      state.boardId = b.id;
      state.projectId = w.id;
      save();
    }
    save({ place: true });
    render({ resetScroll: true });
    viewIn();
    narMode(m);
  }
  // a section fades in when you go to it (styles.css; never with less motion, nor over a web page)
  function viewIn() {
    if (calmMotion() || watchIsShown()) return;
    const both = [$('#view'), $('.sidebar')], again = both.filter((n) => n.classList.contains('view-in'));
    // it still runs from the switch before: it starts over only after the page was laid out without it
    if (again.length) { for (const n of again) n.classList.remove('view-in'); void both[0].offsetWidth; }
    for (const n of both) n.classList.add('view-in');
    clearTimeout(viewIn.t);
    viewIn.t = setTimeout(() => document.querySelectorAll('.view-in').forEach((n) => n.classList.remove('view-in')), 260);
  }

  function goto(date, view) {
    state.cursor = R.startOfDay(date);
    state.miniCursor = null;
    let reset = false;
    if (state.mode === 'split') splitLeave();
    if (state.mode !== 'calendar') { if (PANE) HOST.mode(PANE, 'calendar'); state.mode = 'calendar'; reset = true; }
    if (view && view !== state.view) { state.view = view; reset = true; }
    if (reset) save({ place: true });
    render({ resetScroll: reset });
  }

