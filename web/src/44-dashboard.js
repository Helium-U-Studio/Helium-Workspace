  // ---------- the Desktop's dashboard: the home of the whole app ----------
  // Cards that each show something live from one part of the app and open it with a click. The
  // user picks which cards show (state.desktop.cards.hidden). Everything is built from state on
  // each render; the big clock is one timeout, re-armed each minute only while it is on screen.
  const HD_CARDS = [['today', 'Today'], ['tasks', 'Tasks'], ['focus', 'Focus'], ['boards', 'Projects'], ['reading', 'Continue reading'], ['flash', 'Flashcards'], ['notes', 'Notes'], ['life', 'Life Notes'], ['habits', 'Habits'], ['news', 'News'], ['status', 'At a glance'], ['clock', 'Clock'], ['controls', 'Controls'], ['mixer', 'Sound mixer']];
  const HD_ROWS = 5; // rows in a list card
  const HD_TASKS = 6;
  const hd = { clock: 0 };

  const hdHidden = () => new Set((state.desktop.cards && state.desktop.cards.hidden) || []);
  function hdToggle(id) {
    const h = hdHidden();
    if (h.has(id)) h.delete(id); else h.add(id);
    state.desktop.cards = { ...(state.desktop.cards || {}), hidden: [...h] };
    save();
    renderDesktop();
  }
  const greeting = (d) => (d.getHours() < 5 ? 'Good night' : d.getHours() < 12 ? 'Good morning' : d.getHours() < 18 ? 'Good afternoon' : 'Good evening');
  const textOf = (html) => { const d = document.createElement('div'); d.innerHTML = sanitize(html || ''); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
  function goLibrary(tab, then) {
    libUI.tab = tab; libUI.open = null;
    if (state.mode !== 'library') setMode('library'); else renderLibrary();
    if (then) then();
  }

  function hdCard(id, title, icon, open, ...body) {
    const c = el('section', `hd-card hd-${id === 'clock' ? 'faces-card' : id}`); // .hd-clock is the large time at the top: its see-through letters are not for this card
    c.dataset.card = id;
    const head = el('div', 'hd-head');
    head.append(APP_ICONS[id] ? appIcon(id, 'hd-ic') : el('span', 'hd-ic', icon), el('h3', null, title));
    if (open) {
      const b = el('button', 'btn ghost wg-mini hd-open', open[0]);
      b.onclick = open[1];
      head.append(b);
    }
    // only this part scrolls: the line to drag the card by and its corner stay where they are
    const inner = el('div', 'hd-body');
    inner.append(...body.filter(Boolean));
    c.append(head, inner);
    return c;
  }
  // the clock from Widgets, and the places of the world clock beside it
  function hdClockCard() {
    const row = el('div', 'hd-faces'), here = el('span', 'wg-city'); here.append(clockWidget(), el('b', null, 'Here')); row.append(here); // built like the others, so that all stand in one line
    for (const [name, , tz] of savedCities().slice(0, CARD_CITIES)) { const c = el('span', 'wg-city'); c.append(clockWidget(`${name}|${tz}`), el('b', null, name)); row.append(c); }
    return hdCard('clock', 'Clock', '◷', null, row);
  }
  function hdRow(text, hint, onClick, dot) {
    const r = el(onClick ? 'button' : 'div', 'hd-row' + (onClick ? ' hd-link' : ''));
    if (dot) { const d = el('span', 'wg-dot'); d.style.background = dot; r.append(d); }
    r.append(el('span', 'hd-text', text));
    if (hint) r.append(el('span', 'set-hint hd-hint', hint));
    if (onClick) r.onclick = onClick;
    return r;
  }
  const hdBar = (frac) => { const b = el('div', 'hd-bar'); const f = el('div', 'hd-bar-fill'); f.style.width = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`; b.append(f); b.setAttribute('role', 'progressbar'); b.setAttribute('aria-valuenow', String(Math.round(frac * 100))); b.setAttribute('aria-valuemin', '0'); b.setAttribute('aria-valuemax', '100'); return b; };
  const hdEmpty = (t) => el('p', 'set-hint hd-empty', t);

  // a line from history, a new one every day; a click shows another (quotes.js)
  let quoteMore = 0;
  function quoteLine(now) {
    const day = Math.floor(R.startOfDay(now) / R.DAY);
    const b = el('button', 'hd-quote');
    b.type = 'button'; b.title = 'Show another';
    const paint = () => {
      const q = window.Quotes.forDay(day, quoteMore);
      b.replaceChildren(el('q', null, q.text), el('span', 'hd-quote-who', `${q.who}, ${q.src || 'attributed'}`));
    };
    b.onclick = () => { quoteMore++; paint(); if (!calmMotion()) b.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' }); };
    paint();
    return b;
  }

  // ---- the top: greeting, clock, note to self, search, quick actions ----
  function hdHero() {
    const now = new Date();
    const hero = el('section', 'hd-hero');
    const left = el('div', 'hd-hero-left');
    const clock = el('div', 'hd-clock', tm(now));
    clock.setAttribute('aria-label', `The time is ${tm(now)}`);
    const look = deskLook();
    hero.dataset.clock = look.clock;
    left.append(...[look.greet ? el('div', 'hd-greet', look.name && !PV.on ? `${greeting(now)}, ${look.name}` : greeting(now)) : null, look.clock === 'off' ? null : clock].filter(Boolean), el('div', 'hd-date', now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })));
    if (look.quote) left.append(quoteLine(now));
    const self = vPosts().filter((p) => p.pinned && textOf(p.html));
    if (self.length) {
      const day = Math.floor(R.startOfDay(now) / R.DAY);
      const p = self[day % self.length];
      const line = el('button', 'hd-self', pvItemHidden(p, 'body') ? PV_BAR : `Note to self: ${p.title || textOf(p.html).slice(0, 90)}`);
      line.title = 'Your pinned note to self: open it';
      line.onclick = () => goLibrary('life', () => { lifeUI.topic = 'all'; lifeUI.post = p.id; renderLibrary(); });
      left.append(line);
    }
    const right = el('div', 'hd-hero-right');
    const app = el('button', 'hd-find');
    app.append(magnifier(), el('span', null, 'Search everything in the app'), el('kbd', null, 'Ctrl K'));
    app.onclick = () => openPalette(true);
    const acts = el('div', 'hd-acts');
    const act = (label, fn, tip, icon) => { const b = el('button', 'hd-act'); b.type = 'button'; if (icon) b.append(appIcon(icon, 'hd-act-ic')); b.append(el('span', null, label)); b.title = tip || label; b.onclick = fn; acts.append(b); };
    act('+ Event', () => openEditor(null, { type: 'event' }), 'New event (N)', 'calendar');
    act('+ Task', () => openEditor(null, { type: 'task' }), 'New task (K)', 'tasks');
    act('+ Note', () => newNote(), 'New sticky note', 'notes');
    act('+ Document', () => { goLibrary('shelves'); newDocument(); }, 'New document in the Library', 'library');
    act('Day agenda', () => agendaOpen(), 'Today on one full screen (G)', 'today');
    act('Quick capture', () => openQuick(), 'Jot something down (Ctrl + Alt + H from anywhere)', 'life');
    act('Widgets', () => openWidgets(), 'Widgets (W)', 'status');
    const custom = el('button', 'hd-act ghost', 'Customise');
    custom.id = 'hd-customise';
    custom.title = 'Cards, their order and size, card style, the clock and more';
    custom.onclick = () => openDeskCustomise();
    const bgBtn = el('button', 'hd-act ghost', 'Background');
    bgBtn.title = 'Choose the Desktop background';
    bgBtn.onclick = () => openDeskBg();
    if (!look.acts) acts.replaceChildren();
    acts.append(custom, bgBtn);
    right.append(...[look.web ? webSearchBox('dt-web hd-web') : null, app, acts].filter(Boolean));
    hero.append(left, right);
    // the big clock follows the minute while the Desktop is shown
    clearTimeout(hd.clock);
    const tick = () => {
      if (!clock.isConnected) { hd.clock = 0; return; }
      const d = new Date();
      clock.textContent = tm(d);
      clock.setAttribute('aria-label', `The time is ${tm(d)}`);
      hd.clock = setTimeout(tick, 60000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
    };
    hd.clock = setTimeout(tick, 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50);
    return hero;
  }

  // ---- the cards ----
  function hdToday() {
    const now = new Date(), from = R.startOfDay(now), to = R.addDays(from, 1);
    const occ = R.allOccurrences(vEvents().filter((e) => e.start && !e.board), from, to)
      .filter((o) => !isDone(o) && (o.ev.allDay || isTask(o.ev) || o.end > now)).sort((x, y) => x.start - y.start);
    const rem = (state.reminders || []).filter((x) => !x.done && x.at && new Date(x.at) < to && !pvGone(x.id, x.text));
    const rows = [
      ...occ.slice(0, HD_ROWS).map((o) => hdRow(evT(o.ev, '(untitled)'), whenText(o), () => openEditor(o), colorOf(o.ev))),
      ...rem.slice(0, HD_ROWS).map((x) => hdRow(`⏰ ${x.text}`, new Date(x.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))),
    ];
    const more = occ.length + rem.length - rows.length;
    const next = !occ.length && R.allOccurrences(vEvents().filter((e) => e.start && !e.board), to, R.addDays(from, 8)).filter((o) => !isDone(o)).sort((x, y) => x.start - y.start)[0];
    return hdCard('today', 'Today', '◷', ['Calendar ›', () => setMode('calendar')],
      el('div', 'hd-big', occ.length + rem.length ? `${occ.length + rem.length} to do today` : 'A clear day'),
      ...rows, more > 0 ? el('div', 'set-hint', `and ${more} more`) : null,
      !rows.length ? hdEmpty(next ? `Next: ${evT(next.ev)} · ${next.start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}` : 'Nothing planned. Press + Event to add something.') : null);
  }
  function hdTasks() {
    const open = vEvents().filter((e) => isTask(e) && !e.board && !isRepeating(e) && !(e.done || []).length);
    open.sort((a, b) => (a.start ? 0 : 1) - (b.start ? 0 : 1) || String(a.start || '').localeCompare(String(b.start || '')));
    const list = el('div', 'hd-list');
    for (const ev of open.slice(0, HD_TASKS)) {
      const row = el('label', 'hd-row hd-task');
      const box = el('input');
      box.type = 'checkbox';
      box.setAttribute('aria-label', pvEvHidden(ev) ? `Done: ${PV_SPOKEN}` : `Done: ${ev.title}`);
      box.onchange = () => { toggleDone({ ev, start: ev.start ? R.parse(ev.start) : null }); renderDesktop(); };
      const due = ev.start ? R.parse(ev.start) : null;
      const late = due && due < R.startOfDay(new Date());
      row.append(...[box, el('span', 'hd-text', evT(ev, '(untitled)')), due ? el('span', 'set-hint hd-hint' + (late ? ' hd-late' : ''), late ? 'overdue' : due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })) : null].filter(Boolean)); // append(null) would add the word "null"
      list.append(row);
    }
    return hdCard('tasks', 'Tasks', '☑', ['All tasks ›', () => { state.tab = 'tasks'; setMode('calendar'); }],
      el('div', 'hd-big', open.length ? `${open.length} open` : 'All done'), open.length ? list : hdEmpty('No open tasks. Nice.'));
  }
  function hdFocus() {
    const day = R.fmtDate(new Date());
    const log = state.focusLog || [];
    const mins = log.filter((x) => x.day === day).reduce((n, x) => n + (x.minutes || 0), 0);
    const week = new Set([...Array(7).keys()].map((k) => R.fmtDate(R.addDays(R.startOfDay(new Date()), -k))));
    const weekMins = log.filter((x) => week.has(x.day)).reduce((n, x) => n + (x.minutes || 0), 0);
    let streak = 0;
    for (let k = 0; k < 365; k++) { const d = R.fmtDate(R.addDays(R.startOfDay(new Date()), -k)); if (log.some((x) => x.day === d)) streak++; else if (k > 0) break; }
    const f = state.focus || {};
    const go = el('button', 'btn primary wg-mini', f.phase && f.phase !== 'idle' ? (f.running ? 'Pause' : 'Resume') : `Start ${state.settings.focusWork || 25} min`);
    go.onclick = () => { focusToggle(); renderDesktop(); };
    return hdCard('focus', 'Focus', '◎', null,
      el('div', 'hd-big', `${mins} min today`), el('div', 'set-hint', `${weekMins} min this week${streak > 1 ? ` · ${streak}-day streak` : ''}`), focusChart({ mini: true }),
      f.phase && f.phase !== 'idle' ? el('div', 'hd-phase', f.phase === 'work' ? 'Focusing now' : 'On a break') : null, go);
  }
  function hdBoards() {
    const boards = state.workspaces.flatMap((w) => w.boards.map((b) => ({ w, b }))).filter(({ w, b }) => !pvGoneBoard(b, w));
    const rows = boards.map(({ b }) => {
      const cards = vEvents().filter((e) => e.board === b.id);
      const done = cards.filter((e) => (e.done || []).length || isDoneList(b.lists.find((l) => l.id === e.list))).length;
      return { b, total: cards.length, done };
    }).filter((x) => x.total).sort((x, y) => y.total - x.total).slice(0, 4);
    const list = el('div', 'hd-list');
    for (const r of rows) {
      const row = el('button', 'hd-row hd-link hd-board');
      row.append(el('span', 'hd-text', boardName(r.b)), el('span', 'set-hint hd-hint', `${r.done}/${r.total}`), hdBar(r.total ? r.done / r.total : 0));
      row.onclick = () => prOpenBoard(r.b.id);
      list.append(row);
    }
    return hdCard('boards', 'Projects', '▤', ['Projects ›', () => setMode('boards')], rows.length ? list : hdEmpty(boards.length ? 'Your boards have no cards yet.' : 'No boards yet.'));
  }
  function hdReading() {
    const items = vLibItems().filter((x) => x.pos && x.pos.pct > 0.01 && x.pos.pct < 0.99).sort((a, b) => (b.pos.at || 0) - (a.pos.at || 0)).slice(0, 4);
    const list = el('div', 'hd-list');
    for (const it of items) {
      const row = el('button', 'hd-row hd-link hd-read');
      row.append(el('span', 'hd-text', pvItem(it, it.title)), el('span', 'set-hint hd-hint', `${Math.round(it.pos.pct * 100)}%`), hdBar(it.pos.pct));
      row.onclick = () => goLibrary('shelves', () => openLibrary(it.id));
      list.append(row);
    }
    const n = vLibItems().length;
    return hdCard('reading', 'Continue reading', '▥', ['Library ›', () => goLibrary('shelves')],
      items.length ? list : hdEmpty(n ? `${plural(n, 'item')} in your Library. What you start reading shows here.` : 'Your Library is empty. Add PDFs, books and papers.'));
  }
  function hdFlash() {
    const due = dueCards('all').length, total = deckCards('all').length;
    const study = el('button', 'btn primary wg-mini', 'Study now');
    study.disabled = !due;
    study.onclick = () => goLibrary('cards', () => { flashUI.deck = 'all'; startStudy(); });
    return hdCard('flash', 'Flashcards', '❏', ['Decks ›', () => goLibrary('cards')],
      el('div', 'hd-big', due ? `${due} due today` : 'Nothing due'), el('div', 'set-hint', total ? `${plural(total, 'card')} in ${plural(vDecks().length, 'deck')}` : 'No cards yet.'), total ? study : null);
  }
  function hdNotes() {
    const notes = vNotes().filter((n) => !n.kind && (n.title || textOf(n.html))).sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || ''))).slice(0, HD_ROWS - 1);
    const grid = el('div', 'hd-notegrid');
    for (const n of notes) {
      const b = el('button', 'hd-note');
      b.style.setProperty('--note', n.color || 'var(--panel-2)');
      if (n.title) b.append(el('b', null, pvItem(n, n.title)));
      b.append(el('span', null, pvItem(n, textOf(n.html).slice(0, 80), 'title'))); // a note's text is its title
      b.onclick = () => setMode('notes');
      grid.append(b);
    }
    return hdCard('notes', 'Notes', '✎', ['Notes ›', () => setMode('notes')], notes.length ? grid : hdEmpty('No sticky notes yet.'));
  }
  function hdLife() {
    const posts = [...vPosts()].sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || ''))).slice(0, HD_ROWS - 1);
    return hdCard('life', 'Life Notes', '❦', ['Life Notes ›', () => goLibrary('life')],
      ...posts.map((p) => hdRow(pvItem(p, p.title || 'Untitled note'), p.updated ? new Date(p.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '', () => goLibrary('life', () => { lifeUI.topic = 'all'; lifeUI.post = p.id; renderLibrary(); }))),
      !posts.length ? hdEmpty('Nothing written yet.') : null);
  }
  function hdStatus() {
    const rows = [];
    // music
    const st = typeof Music !== 'undefined' && Music.state ? Music.state() : null;
    const playing = (typeof onlineNow !== 'undefined' && onlineNow) ? onlineNow.name : st && st.playing ? st.name : '';
    const m = hdRow(playing ? `♪ ${playing}` : '♪ Nothing playing', playing ? 'Open the player' : 'Music', () => openMusic(true));
    rows.push(m);
    // the vault: whether it is locked; never a file name
    const vs = vaultUI.st;
    rows.push(hdRow(vs && vs.open ? `🔓 Vault unlocked · ${plural(vs.files.length, 'file')}` : vs && vs.exists ? '🔒 Vault locked' : '🔒 Vault', vs && vs.open ? 'Lock it from the Vault tab' : 'Library › Vault', () => goLibrary('vault')));
    if (!vs && api && api.vaultStatus && !vaultUI.loading) vaultRefresh().then(() => { if (state.mode === 'desktop') renderDesktop(); });
    // weather from the last forecast kept (nothing is fetched here)
    if (state.settings.weatherOn) {
      const p = wxPlace(), c = p && WX().cache[p.id], cur = c && c.data && c.data.current;
      rows.push(hdRow(cur ? `${temp(cur.temperature_2m)} · ${WX_TEXT[cur.weather_code] || ''}` : 'Weather', p ? pvText(p.name) : 'Add a place in Widgets', () => openWidgets()));
    }
    // the newest Sequence ID run
    const run = [...(state.seqRuns || [])].sort((a, b) => String(b.created || '').localeCompare(String(a.created || '')))[0];
    if (run) rows.push(hdRow(`🧬 ${run.name || 'Sequence ID run'}`, { done: run.lca ? run.lca : 'finished', waiting: 'searching…', submitting: 'sending…', fetching: 'reading results…', failed: 'failed', draft: 'draft' }[run.status] || run.status, () => goLab('seqid')));
    // speech-to-text ready?
    if (sttUI.st) rows.push(hdRow(sttUI.st.model ? '🎙 Speech to text ready' : '🎙 Speech to text', sttUI.st.model ? 'offline' : 'get the model in Settings', sttUI.st.model ? () => openWidgets() : () => setMode('settings')));
    return hdCard('status', 'At a glance', '✦', null, ...rows);
  }

  // the latest headlines on the Desktop (2.7 test 5); the feeds and the switch stay in Widgets
  const HD_NEWS_SHOWN = 5;
  function hdNews() {
    if (!state.settings.newsOn) {
      return hdCard('news', 'News', '◫', ['Turn it on ›', () => { state.settings.newsOn = true; save(); newsRefresh(false); renderDesktop(); }],
        hdEmpty('Headlines from the feeds you choose. Nothing is fetched until you turn it on.'));
    }
    const items = newsItems(newsState(), '').slice(0, HD_NEWS_SHOWN);
    const list = el('div', 'hd-list');
    for (const x of items) {
      list.append(hdRow(x.title, `${newsSource(x.feed)}${x.at ? ` · ${fmtAgo(x.at)}` : ''}`, () => {
        const url = safeLink(x.link);
        if (url && api) api.openExternal(url).catch(() => toast('Could not open the link.'));
      }));
    }
    queueMicrotask(() => newsRefresh(false));
    return hdCard('news', 'News', '◫', ['Widgets ›', () => $('#btn-widgets').click()],
      items.length ? list : hdEmpty(newsUI.busy ? 'Fetching…' : 'No headlines yet. Open Widgets › News and press Refresh.'));
  }
  function deskDash() {
    const look = deskLook();
    const dash = el('div', `hd hd-style-${lookNow() === 'current' ? look.style : 'frost'} hd-${look.density}`);
    const hidden = hdHidden();
    const makers = { today: hdToday, tasks: hdTasks, focus: hdFocus, boards: hdBoards, reading: hdReading, flash: hdFlash, notes: hdNotes, life: hdLife, habits: hdHabits, news: hdNews, status: hdStatus, clock: hdClockCard, controls: () => hdCard('controls', 'Controls', '⌘', null, sysBox('controls')), mixer: () => hdCard('mixer', 'Sound mixer', '♫', null, sysBox('mixer')) };
    const grid = el('div', 'hd-grid');
    // placed by hand: the cards are in the page in the order they are read (78-free-cards.js)
    const shown = look.order.filter((id) => !hidden.has(id) && makers[id]);
    const places = look.free ? freePlaces(shown) : null;
    for (const id of places ? CardGrid.order(places) : shown) {
      let c;
      try { c = makers[id](); } catch (e) { console.error(e); c = hdCard(id, HD_CARDS.find((x) => x[0] === id)[1], '!', null, hdEmpty('This card could not be shown.')); }
      if (look.size[id] && !places) c.dataset.size = look.size[id];
      freeWire(c);
      grid.append(c);
    }
    if (places) freePut(grid, places);
    freeEdges(grid);
    dash.append(hdHero(), grid, projectsStrip(), el('h2', 'hd-apps-h', 'Your programs'));
    return dash;
  }
  window.heliumDiagnostics.dashboard = () => ({ cards: [...document.querySelectorAll('.hd-card')].map((c) => c.dataset.card), hidden: [...hdHidden()], clock: !!hd.clock });
