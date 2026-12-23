  // ---------- Projects › Roadmap: milestones and dated cards on a timeline ----------
  // A milestone is one all-day event marked with its project, so moving it in the Calendar moves
  // it here. One with a start and an end is drawn as a bar (a phase), one day as a diamond. Under
  // each, a dot for every card in it that has a due date. Days are counted in UTC (web/pages.js),
  // so clock changes never shift anything.
  const RM_ZOOM = [['14', 'Weeks'], ['5', 'Months'], ['2', 'Quarters']]; // pixels per day
  const RM_DOTS = 300; // dots drawn per row
  const rmUI = { px: 5, placed: '' }; // memory only; placed: the project already scrolled to today
  function rmNew() {
    const w = prNow();
    if (!w) return;
    const start = R.startOfDay(R.addDays(new Date(), 14));
    openEditor(null, { type: 'event', allDay: true, start, end: start, reminder: null, roadmap: w.id });
    f('title').placeholder = 'Milestone, e.g. Vertical slice';
  }
  function rmSection(w) {
    const ms = prMilestones(w), today = prToday();
    const dated = prRows(w).filter((r) => r.due);
    const sp = PG.span([...ms.flatMap((m) => [m.start, m.end]), ...dated.map((r) => r.due)], today);
    const px = rmUI.px, width = sp.days * px;
    const root = el('div', 'road-main');
    const bar = el('div', 'pr-tools');
    const add = el('button', 'btn primary', '+ Milestone');
    add.title = 'New milestone (N). It also shows in the Calendar';
    add.onclick = rmNew;
    const zoom = el('div', 'views');
    zoom.setAttribute('role', 'group');
    zoom.setAttribute('aria-label', 'Zoom');
    for (const [v, name] of RM_ZOOM) { const b = el('button', Number(v) === px ? 'active' : '', name); b.setAttribute('aria-pressed', String(Number(v) === px)); b.onclick = () => { rmUI.px = Number(v); rmUI.placed = ''; renderBoards(); }; zoom.append(b); }
    const now = el('button', 'btn ghost', 'Today');
    now.onclick = () => { rmUI.placed = ''; rmAfterDraw(); };
    bar.append(add, zoom, now);
    if (sp.left) bar.append(el('span', 'set-hint', `${plural(sp.left, 'date')} more than three years away ${sp.left === 1 ? 'is' : 'are'} not drawn.`));
    root.append(bar);
    if (!ms.length && !dated.length) {
      const e = el('div', 'pg-empty');
      e.append(el('b', null, 'No dates yet.'), el('span', null, 'Add a milestone such as “Vertical slice” or “Closed test”, then put cards in it from the card itself or the Backlog. Cards with a due date show here too.'));
      root.append(e);
      return root;
    }
    const wrap = el('div', 'road-wrap');
    wrap.tabIndex = 0;
    wrap.setAttribute('aria-label', 'Timeline. Scrolls sideways.');
    const grid = el('div', 'road-grid');
    grid.style.setProperty('--road-w', `${width}px`);
    const at = (day) => PG.offset(sp.from, day) * px;
    const row = (cls) => { const r = el('div', `road-row ${cls}`), label = el('div', 'road-label'), track = el('div', 'road-track'); r.append(label, track); grid.append(r); return [label, track]; };
    const [corner, months] = row('road-head');
    corner.append(el('span', 'set-hint', plural(ms.length, 'milestone')));
    for (const m of PG.months(sp.from, sp.to)) {
      const [y, n] = m.label.split('-').map(Number);
      const c = el('span', 'road-month', px < 4 && n !== 1 ? MON[n - 1][0] : `${MON[n - 1]}${n === 1 || !m.at ? ` ${y}` : ''}`);
      c.style.left = `${m.at * px}px`;
      c.style.width = `${m.days * px}px`;
      months.append(c);
    }
    const dots = (track, cards) => {
      for (const r of cards.slice(0, RM_DOTS)) {
        if (r.due < sp.from || r.due > sp.to) continue;
        const d = el('button', 'road-dot' + (r.done ? ' done' : r.due < today ? ' late' : ''));
        const text = `${r.title.includes(PV_BAR) ? PV_SPOKEN : r.title}, due ${prDay(r.due)}${r.done ? ', done' : r.due < today ? ', overdue' : ''}`;
        d.title = text;
        d.setAttribute('aria-label', text);
        d.style.left = `${at(r.due) + px / 2}px`;
        d.onclick = () => openEditor(occOf(r.ev));
        track.append(d);
      }
    };
    const rows = prRows(w);
    for (const m of ms) {
      const [label, track] = row(m.done ? 'done' : '');
      const p = PG.progressOf(rows, m.id);
      const t = el('button', 'name', m.title);
      t.onclick = () => openEditor(occOf(m.ev));
      const reach = el('input');
      reach.type = 'checkbox';
      reach.checked = m.done;
      reach.title = 'Reached';
      reach.setAttribute('aria-label', `${m.title.includes(PV_BAR) ? PV_SPOKEN : m.title}: reached`);
      reach.onchange = () => { const before = snapshot(); state.events = state.events.map((x) => { if (x.id !== m.id) return x; const n = { ...x, updated: new Date().toISOString() }; if (reach.checked) n.reached = true; else delete n.reached; return n; }); save(); render(); undoable(reach.checked ? `Reached “${m.title}”` : `“${m.title}” is open again`, before); };
      label.append(reach, t, el('span', m.end < today && !m.done ? 'over' : 'set-hint', prDay(m.end)), prMeter(p.done, p.total), el('span', 'set-hint', p.total ? `${p.done}/${p.total}` : ''));
      if (m.start >= sp.from && m.end <= sp.to) {
        const long = m.start !== m.end;
        const b = el('button', long ? 'road-bar' : 'road-gem', long ? m.title : '');
        const say = `${m.title.includes(PV_BAR) ? PV_SPOKEN : m.title}: ${long ? `${prDay(m.start)} to ` : ''}${prDay(m.end)}${m.done ? ', reached' : ''}`;
        b.title = say;
        b.setAttribute('aria-label', say);
        b.style.left = `${at(m.start) + (long ? 0 : px / 2)}px`;
        if (long) b.style.width = `${(PG.offset(m.start, m.end) + 1) * px}px`;
        b.style.setProperty('--ms', colorOf(m.ev));
        b.onclick = () => openEditor(occOf(m.ev));
        track.append(b);
      }
      dots(track, dated.filter((r) => r.milestone === m.id));
    }
    const rest = dated.filter((r) => !r.milestone);
    if (rest.length) { const [label, track] = row('road-rest'); label.append(el('span', 'name', ms.length ? 'Cards in no milestone' : 'Cards with a date'), el('span', 'set-hint', String(rest.length))); dots(track, rest); }
    const line = el('i', 'road-today');
    line.style.setProperty('--at', `${at(today) + px / 2}px`);
    grid.append(line);
    wrap.append(grid);
    root.append(wrap);
    return root;
  }
  // the first look at a project's roadmap starts a little before today
  function rmAfterDraw() {
    const wrap = $('.road-wrap'), line = $('.road-today'), w = prNow();
    if (!wrap || !line || !w || rmUI.placed === `${w.id}:${rmUI.px}`) return;
    rmUI.placed = `${w.id}:${rmUI.px}`;
    wrap.scrollLeft = Math.max(0, parseFloat(line.style.getPropertyValue('--at')) - 120);
  }
  // ----- for the in-app checks and for measuring by hand (heliumDiagnostics, 01-history.js) -----
  window.heliumDiagnostics.pageMarkdown = (title) => { const p = state.pages.find((x) => x.title === title); return p ? pgMd(p) : ''; };
  // the answer an assistant would get, or the words it would be refused with
  window.heliumDiagnostics.asstTool = (name, args) => { try { return ASST_TOOLS[name](args, 'check'); } catch (e) { return String(e && e.message || e); } };
  window.heliumDiagnostics.projectSeed = (cards, pages) => {
    const w = prNow(), b = w.boards[0], now = new Date().toISOString();
    const made = { cards: new Set(), pages: new Set() };
    for (let i = 0; i < cards; i++) { const day = PG.addDays(prToday(), (i % 400) - 200); const c = prAddCardSeed(b, b.lists[i % b.lists.length], `Seed card ${i}`, i, `${day}T00:00`, now); state.events.push(c); made.cards.add(c.id); }
    for (let i = 0; i < pages; i++) { const p = { id: uid(), ws: w.id, parent: null, pos: 100 + i, column: prColumns(w)[i % prColumns(w).length].id, order: 100 + i, title: `Seed page ${i}`, summary: 'Seed', banner: null, html: '<p>Seed text</p>', cards: [], created: now, updated: now }; state.pages.push(p); made.pages.add(p.id); }
    save(); render();
    return made;
  };
  const prAddCardSeed = (b, l, title, order, start, now) => ({ id: uid(), type: 'task', title, start, end: start, allDay: true, color: null, category: null, repeat: { freq: 'none' }, reminder: null, notes: '', exceptions: [], checklist: [], done: [], board: b.id, list: l.id, order, created: now, updated: now });
  window.heliumDiagnostics.projectUnseed = (made) => { state.events = state.events.filter((e) => !made.cards.has(e.id)); state.pages = state.pages.filter((p) => !made.pages.has(p.id)); prShown.clear(); save(); render(); };
  // what each part of drawing the open section costs now, in ms
  window.heliumDiagnostics.projectTimes = () => {
    const w = prNow(), t = (fn) => { const a = performance.now(); fn(); return Math.round(performance.now() - a); };
    dataVersion++; memo.clear();
    return { side: t(() => renderWorkspaces(null)), rows: t(() => prRows(w)), docs: t(() => pgSection(w)), backlog: t(() => blSection(w)), overview: t(() => ovSection(w)), roadmap: t(() => rmSection(w)) };
  };
