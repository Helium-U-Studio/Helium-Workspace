  // ---------- search everything and run commands: Ctrl/Cmd + K ----------
  // Results come from the Rust full-text index. While that index is being built (or if it
  // could not be made) the palette matches titles itself, so search never just fails.
  const PALETTE_DEBOUNCE = 80; // ms between the last key press and the search
  const PALETTE_MIN_CHARS = 2;
  const PALETTE_LIMIT = 30;
  const KIND_ORDER = ['event', 'task', 'card', 'page', 'reminder', 'note', 'life', 'library', 'folio', 'flash'];
  const KIND_NAME = { event: 'Events', task: 'Tasks', card: 'Board cards', page: 'Project pages', reminder: 'Reminders', note: 'Sticky notes', life: 'Life Notes', library: 'Library', folio: 'Portfolio', flash: 'Flashcards', action: 'Actions' };
  const MARK_OPEN = '\u0001', MARK_CLOSE = '\u0002'; // set by Rust around the matched words
  let palTimer = 0, palSeq = 0, palRows = [], palIndex = 0;

  const paletteActions = () => [
    { title: 'New event', hint: 'N', fn: () => { setMode('calendar'); openEditor(null, defaultSlot(state.cursor, 'event')); } },
    { title: 'New task', hint: 'K', fn: () => { setMode('calendar'); openEditor(null, defaultSlot(state.cursor, 'task')); } },
    { title: 'New reminder', hint: 'R', fn: () => openReminders() },
    { title: 'Quick capture', hint: 'Ctrl+Alt+H', fn: () => openQuick('') },
    ...(api && api.boxMake ? [{ title: 'Open something locked…', fn: () => boxAsk() }, ...(boxUI.open.size ? [{ title: 'Lock everything that is open now', hint: 'Ctrl+Shift+L', fn: () => boxShutAll().then(() => toast('Locked.')) }] : [])] : []),
    ...(api && api.phoneStatus ? [{ title: 'Show my iPhone’s screen here (needs Wi-Fi, no internet)', fn: () => phOpen() }] : []),
    ...(api && api.narratorLine ? [{ title: NAR().on ? 'Turn the narrator off' : 'Turn the narrator on', fn: () => narSwitch() }] : []),
    { title: 'What’s new and what’s coming', fn: () => openNews('changes') },
    { title: 'Check for updates (needs internet)', fn: () => { setMode('settings'); updCheck(false); } },
    { title: 'Show or hide the online player', fn: () => (onlineNow ? tuckDock(!dockTucked()) : toast('Nothing is playing from YouTube or Spotify.')) },
    { title: 'New sticky note', fn: () => newNote() },
    { title: 'New document in the Library', fn: () => { libUI.tab = 'shelves'; newDocument(); } },
    { title: 'Record a voice note', fn: () => $('#btn-voice').click() },
    { title: 'New Life Note', fn: () => { setMode('library'); libUI.tab = 'life'; renderLibrary(); newLifePost(); } },
    { title: 'Go to today', hint: 'T', fn: () => goto(new Date()) },
    { title: 'Open Calendar', fn: () => setMode('calendar') },
    { title: 'Open Projects', hint: 'B', fn: () => setMode('boards') },
    ...PR_TABS.map(([id, name]) => ({ title: `Projects: ${name}`, fn: () => prSection(id) })),
    { title: 'New project page', fn: () => { prSection('docs'); pgNew(); } },
    { title: 'Open Notes', fn: () => setMode('notes') },
    { title: 'Open Library', hint: 'L', fn: () => setMode('library') },
    { title: 'Day agenda (full screen)', hint: 'G', fn: () => agendaOpen() },
    { title: 'Open the Lab', fn: () => setMode('lab') },
    { title: 'Open Office', fn: () => setMode('office') },
    { title: 'New document', fn: () => ofNew('word', 'blank') },
    { title: 'New presentation', fn: () => ofNew('slides', 'paper') },
    { title: 'New spreadsheet', fn: () => ofNew('cells', 'blank') },
    { title: 'Open Portfolio', fn: () => setMode('portfolio') },
    { title: 'New portfolio', fn: () => { if (state.mode !== 'portfolio') setMode('portfolio'); pfNew('blank'); } },
    { title: 'R: scripts and console', fn: () => { if (state.mode !== 'lab') setMode('lab'); goLabSection('r'); } },
    { title: 'Lock Helium now', hint: 'Ctrl+Shift+L', fn: () => lockNowAction() },
    { title: 'Private (streaming safe): on or off', hint: 'Ctrl+Shift+H', fn: () => pvToggle() },
    { title: 'Open Settings', hint: 'Ctrl ,', fn: () => setMode('settings') },
    { title: 'Play or pause music', hint: 'P', fn: () => musicToggle() },
    { title: 'Alarms', hint: 'A', fn: () => openAlarms(true, 'alarms') },
    { title: 'Search papers and books online', fn: () => { libUI.tab = 'online'; if (state.mode !== 'library') setMode('library'); else render(); } },
    { title: `Open ${taskManagerName()}`, fn: () => openTaskManager() },
    { title: api && api.platform === 'darwin' ? 'Open Terminal' : 'Open PowerShell', fn: () => openTerminal(false) },
    { title: 'Control Centre', hint: 'Q', fn: () => ccOpen(true) },
    { title: 'Mission Control: all sections at once', hint: 'F3', fn: () => openMission() },
    ...LOOKS.map(([id, label]) => ({ title: `Look: ${label}`, fn: () => setPref('look', id) })),
    { title: 'Focus timer', fn: () => openAlarms(true, 'focus') },
    { title: 'Year in review', fn: () => yrOpen() },
    { title: 'Import a Trello board', fn: () => importTrello() },
    { title: 'Import a Markdown or Obsidian folder', fn: () => importMarkdown() },
    { title: 'Import calendar files (.ics)', fn: () => importIcsFiles() },
    { title: 'Today', fn: () => agendaOpen() },
    { title: 'Study flashcards', fn: () => { libUI.tab = 'cards'; if (state.mode !== 'library') setMode('library'); else render(); } },
    { title: 'Stopwatch', fn: () => openAlarms(true, 'stopwatch') },
    { title: 'World clock', fn: () => openAlarms(true, 'world') },
    { title: 'Calculator', hint: 'C', fn: () => openCalc(true) },
    { title: 'Draw on the notes space', fn: () => { if (state.mode !== 'notes') setMode('notes'); setInkTool('pen'); } },
    { title: 'Widgets', hint: 'W', fn: () => openWidgets() },
    { title: 'Back up now', fn: () => backupNow() },
    { title: 'Restore from a backup', fn: () => openRestore() },
    { title: 'Undo', hint: 'Ctrl Z', fn: () => undo() },
    { title: 'Redo', hint: 'Ctrl Y', fn: () => redo() },
  ];

  const words = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const hasAll = (hay, ws) => { const h = hay.toLowerCase(); return ws.every((w) => h.includes(w)); };

  // title-only search over what is in memory: the fallback while the index is not ready
  function searchTitles(text) {
    const ws = words(text);
    if (!ws.length) return [];
    const out = [];
    const add = (kind, id, title) => { if (out.length < PALETTE_LIMIT && title && hasAll(title, ws)) out.push({ kind, id, title, snippet: '' }); };
    for (const ev of state.events) add(ev.board ? 'card' : isTask(ev) ? 'task' : 'event', ev.id, evT(ev));
    for (const p of state.pages) add('page', p.id, pvItem(p, p.title));
    for (const r of state.reminders) add('reminder', r.id, r.text);
    for (const n of state.notes) add('note', n.id, pvItem(n, n.title));
    for (const p of LIFE().posts) add('life', p.id, pvItem(p, p.title));
    for (const it of LIB().items) add('library', it.id, pvItem(it, it.title));
    for (const f of vFolios()) for (const x of f.items) add('folio', x.id, x.title);
    for (const c of FLASH().cards) add('flash', c.id, c.front);
    return out;
  }

  // Opens the thing a result points at. False when it no longer exists (deleted since).
  function openResult(kind, id) {
    if (kind === 'event' || kind === 'task' || kind === 'card') {
      const ev = byId(id);
      if (!ev) return false;
      if (ev.board) {
        prOpenBoard(ev.board);
        openEditor(bare(ev));
      } else if (ev.start) {
        const start = R.parse(ev.start);
        goto(start);
        openEditor({ ev, start, end: R.parse(ev.end || ev.start), key: ev.id + '|' + R.fmtDate(start) });
      } else {
        setMode('calendar');
        openEditor(bare(ev));
      }
      return true;
    }
    if (kind === 'page') return pgOpen(id);
    if (kind === 'reminder') {
      const r = state.reminders.find((x) => x.id === id);
      if (!r) return false;
      openReminders(r);
      return true;
    }
    if (kind === 'note') {
      const n = state.notes.find((x) => x.id === id);
      if (!n) return false;
      if (state.mode !== 'notes') setMode('notes');
      const wall = wallEl();
      if (wall) {
        // bring the note to the middle of the space and select it
        const box = wall.getBoundingClientRect(), v = state.notesView;
        v.x = box.width / 2 - (n.x + (n.w || 0) / 2) * v.z;
        v.y = box.height / 2 - (n.y + (n.h || 0) / 2) * v.z;
        applyView();
        saveView();
      }
      noteSel.clear();
      noteSel.add(n.id);
      paintSel();
      return true;
    }
    if (kind === 'folio') {
      const f = vFolios().find((q) => q.items.some((x) => x.id === id));
      if (!f) return false;
      pfUI.id = f.id; pfUI.words = pfUI.skill = '';
      if (state.mode !== 'portfolio') setMode('portfolio'); else render();
      pfOpen(f, id);
      return true;
    }
    if (kind === 'life') {
      if (!LIFE().posts.some((p) => p.id === id)) return false;
      libUI.tab = 'life';
      lifeUI.topic = 'all';
      lifeUI.post = id;
      if (state.mode !== 'library') setMode('library'); else render();
      return true;
    }
    if (kind === 'flash') {
      const c = FLASH().cards.find((x) => x.id === id);
      if (!c) return false;
      libUI.tab = 'cards';
      Object.assign(flashUI, { deck: c.deck, study: null, editing: c.id });
      if (state.mode !== 'library') setMode('library'); else render();
      return true;
    }
    if (kind === 'library') {
      if (!libItem(id)) return false;
      libUI.tab = 'shelves';
      if (state.mode !== 'library') setMode('library'); else render();
      openLibrary(id);
      return true;
    }
    return false;
  }

  // a preview line with the matched words marked, built from text nodes only (never HTML)
  function snippetNode(snippet) {
    const line = el('div', 'pal-snippet');
    for (const part of String(snippet).split(MARK_OPEN)) {
      const [hit, rest] = part.includes(MARK_CLOSE) ? part.split(MARK_CLOSE) : ['', part];
      if (hit) line.append(el('mark', null, hit));
      if (rest) line.append(rest);
    }
    return line;
  }

  function paintPalette(rows, note) {
    palRows = rows;
    palIndex = Math.min(palIndex, Math.max(0, rows.length - 1));
    const list = $('#pal-list');
    list.replaceChildren();
    let lastKind = null;
    rows.forEach((r, i) => {
      if (r.kind !== lastKind) { lastKind = r.kind; list.append(el('div', 'pal-group', KIND_NAME[r.kind] || r.kind)); }
      const row = el('div', 'pal-row' + (i === palIndex ? ' on' : ''));
      row.setAttribute('role', 'option');
      row.id = `pal-row-${i}`;
      row.setAttribute('aria-selected', i === palIndex ? 'true' : 'false');
      const main = el('div', 'pal-main');
      main.append(el('div', 'pal-title', r.title || '(Untitled)'));
      if (r.snippet) main.append(snippetNode(r.snippet));
      row.append(main);
      if (r.hint) row.append(el('kbd', 'pal-hint', r.hint));
      row.onmousemove = () => { if (palIndex !== i) { palIndex = i; markPaletteRow(); } };
      row.onclick = () => runPaletteRow(i);
      list.append(row);
    });
    $('#pal-note').textContent = note || '';
    $('#pal-input').setAttribute('aria-activedescendant', rows.length ? `pal-row-${palIndex}` : '');
  }
  function markPaletteRow() {
    document.querySelectorAll('#pal-list .pal-row').forEach((row, i) => {
      row.classList.toggle('on', i === palIndex);
      row.setAttribute('aria-selected', i === palIndex ? 'true' : 'false');
      if (i === palIndex) row.scrollIntoView({ block: 'nearest' });
    });
    $('#pal-input').setAttribute('aria-activedescendant', palRows.length ? `pal-row-${palIndex}` : '');
  }
  function runPaletteRow(i) {
    const r = palRows[i];
    if (!r) return;
    openPalette(false);
    if (r.kind === 'action') return r.fn();
    if (!openResult(r.kind, r.id)) toast('That item is no longer there.');
  }

  // Stream privacy: a result for an item that is hidden now (its title, or a snippet of its text,
  // came from the search index, which knows nothing of Private)
  function palHidden(r) {
    if (!PV.on || !r || !r.id) return false;
    if (r.kind === 'event' || r.kind === 'task' || r.kind === 'card') { const ev = state.events.find((e) => e.id === r.id); return !ev || pvEvHidden(ev) || pvGoneEv(ev); }
    if (r.kind === 'page') { const p = state.pages.find((x) => x.id === r.id); return !p || pvItemHidden(p, 'title') || pvItemHidden(p, 'body') || pvGonePage(p); }
    if (r.kind === 'folio') return !vFolios().some((f) => f.items.some((x) => x.id === r.id));
    const it = r.kind === 'note' ? state.notes.find((n) => n.id === r.id) : r.kind === 'life' ? LIFE().posts.find((p) => p.id === r.id) : r.kind === 'library' ? LIB().items.find((x) => x.id === r.id) : null;
    if (r.kind === 'note' || r.kind === 'life' || r.kind === 'library') return !it || pvItemHidden(it, 'title') || pvItemHidden(it, 'body') || (r.kind === 'note' ? pvGoneNote(it) : r.kind === 'life' ? pvGonePost(it) : pvGoneLib(it));
    // the rest by their words (the snippet may hold them) and their id
    if (pvGone(r.id, r.title, r.snippet, r.label)) return true;
    if (r.kind === 'flash') { const c = (state.flash.cards || []).find((x) => x.id === r.id); const d = c && state.flash.decks.find((x) => x.id === c.deck); if (d && pvGoneDeck(d)) return true; }
    return PV.level === 'strict' && ['flash', 'reminder', 'sheet'].includes(r.kind);
  }
  const byKind = (rows) => [...rows].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)); // stable: best match first inside a kind

  async function runPaletteSearch() {
    const seq = ++palSeq;
    const raw = $('#pal-input').value;
    const text = raw.trim();
    palIndex = 0;
    // "> event lunch friday 1pm": one row that makes it (2.8c item 15)
    const nl = /^>\s*event\s+(.+)$/i.exec(text);
    if (nl) {
      const r = nlRead(nl[1]);
      const title = r.error === 'no-when' ? `New event: ${r.title} (opens the editor)` : r.error ? 'That ends before it starts.' : `Add event: ${nlSummary(r)}`;
      return paintPalette([{ kind: 'action', title, fn: () => nlCreate(nl[1]) }], '');
    }
    if (text.startsWith('>') || !text) {
      const ws = words(text.replace(/^>/, ''));
      const acts = paletteActions().filter((a) => hasAll(a.title, ws)).map((a) => ({ ...a, kind: 'action' }));
      return paintPalette(acts, acts.length ? (text ? '' : 'Type to search everything · > for actions') : 'No action matches.');
    }
    // "?" first: only the web searches, so the browser is one Enter away
    const web = WEB_PREFIX.exec(text);
    if (web) {
      const words = text.slice(web[0].length).trim();
      if (!words) return paintPalette([], 'Type what to search the web for. It opens in your browser.');
      return paintPalette(webRows(words), '');
    }
    if (text.length < PALETTE_MIN_CHARS) return paintPalette([], `Type ${PALETTE_MIN_CHARS} or more letters to search, or start with ? to search the web.`);
    let rows = null, note = '';
    if (api && api.search) {
      try {
        const res = await api.search(text, PALETTE_LIMIT);
        if (seq !== palSeq) return; // a newer search has started
        if (res.status === 'ready') rows = res.results.filter((r) => KIND_ORDER.includes(r.kind));
        else note = res.status === 'indexing' ? 'Indexing… showing title matches for now.' : 'Full search is unavailable; showing title matches.';
      } catch (e) {
        if (seq !== palSeq) return;
        console.error(e);
        note = 'Full search is unavailable; showing title matches.';
      }
    }
    if (!rows) rows = searchTitles(text);
    // what has a lock of its own is never in the index on the disk: while it is open its titles are found here
    if (boxUI.open.size) rows = [...rows.filter((r) => !boxHas(r.id)), ...searchTitles(text).filter((r) => boxHas(r.id))];
    rows = byKind(rows.filter((r) => !palHidden(r))); // Stream privacy: hidden items are not offered at all
    // web searches (shown unless switched off in Settings): they hand the words to the browser, nothing is fetched here.
    // With nothing found in the workspace they come first, so Enter goes straight to the web.
    if (state.settings.onlineSearch) rows = rows.length ? [...rows, ...webRows(text)] : webRows(text);
    paintPalette(rows, rows.length ? note : (note ? note + ' ' : '') + 'Nothing found.');
  }

  function openPalette(show, preset) {
    if (PANE) return paneAsk('openPalette', show, preset);
    const o = $('#palette');
    const open = show === undefined ? o.hidden : !!show;
    clearTimeout(palTimer);
    palSeq++; // drop any answer still on its way
    o.hidden = !open;
    if (!open) { $('#pal-list').replaceChildren(); palRows = []; return; }
    closeMenu();
    const input = $('#pal-input');
    input.value = preset || '';
    runPaletteSearch();
    input.focus();
  }

  function wirePalette() {
    const input = $('#pal-input');
    input.addEventListener('input', () => { clearTimeout(palTimer); palTimer = setTimeout(runPaletteSearch, PALETTE_DEBOUNCE); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!palRows.length) return;
        palIndex = (palIndex + (e.key === 'ArrowDown' ? 1 : -1) + palRows.length) % palRows.length;
        markPaletteRow();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        // Enter straight after typing: don't act on results for an older query
        if (palTimer) { clearTimeout(palTimer); palTimer = 0; runPaletteSearch().then(() => runPaletteRow(palIndex)); } else runPaletteRow(palIndex);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        openPalette(false);
      }
    });
    $('#palette').addEventListener('mousedown', (e) => { if (e.target.id === 'palette') openPalette(false); });
    $('#btn-search').onclick = () => openPalette(true);
  }

  // ---------- web searches offered in Ctrl+K, the Widgets card and the Desktop (they open the browser; nothing is fetched here) ----------
  const SEARCH_SCOPES_MAX_SITES = 10;
  const WEB_PREFIX = /^\?\s*/;
  // where results open: your browser, or (Show results here) a tab in Internet
  const webInApp = () => !!(watchHas() && state.settings.webInApp);
  function webSearch(scope, text) {
    const words = String(text || '').trim().slice(0, 500);
    if (!words) return toast('Type what to search for first.');
    if (!api) return toast('This needs the desktop app.');
    if (webInApp()) { if (!$('#palette').hidden) openPalette(false); return browseHere(scope.url(words), 'watch', words); }
    api.openExternal(scope.url(words)).then(() => { if (!$('#palette').hidden) openPalette(false); }).catch(() => toast('Could not open the browser.'));
  }
  const webRows = (text) => searchScopes().map((sc) => ({ kind: 'action', title: `${sc.label} for “${text.slice(0, 60)}”`, hint: webInApp() ? 'opens here' : 'opens browser', fn: () => webSearch(sc, text) }));
  // A search box for the web: words, which site, and Search. Used by the Widgets card and the Desktop.
  // the one magnifying glass, for every search box
  function magnifier() {
    const ic = el('span', 'web-ic');
    ic.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
    return ic;
  }
  function webSearchBox(cls) {
    const form = el('form', 'web-box' + (cls ? ' ' + cls : ''));
    form.setAttribute('role', 'search');
    const bar = el('div', 'web-bar');
    const ic = magnifier();
    const input = el('input', 'web-input');
    input.type = 'search'; input.placeholder = 'Search the web…'; input.maxLength = 500; input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Search the web');
    const pick = el('select', 'web-scope');
    pick.setAttribute('aria-label', 'Where to search');
    const scopes = searchScopes().length ? searchScopes() : [{ label: 'Search Google', url: (t) => gq(t) }];
    scopes.forEach((sc, i) => { const o = el('option', null, sc.label.replace(/^Search (the )?/, '')); o.value = String(i); pick.append(o); });
    const go = el('button', 'web-go');
    go.type = 'submit'; go.title = 'Search'; go.setAttribute('aria-label', 'Search');
    go.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';
    bar.append(ic, input, pick, go);
    const opts = el('div', 'web-opts');
    const here = el('label', 'web-here');
    const tick = el('input');
    tick.type = 'checkbox'; tick.checked = webInApp(); tick.disabled = !watchHas();
    tick.onchange = () => { state.settings.webInApp = tick.checked; save(); document.querySelectorAll('.web-here input').forEach((t) => { t.checked = tick.checked; }); };
    here.append(tick, document.createTextNode(' Show results here'));
    here.title = 'Open results in a tab in Internet, inside Helium, instead of your browser';
    const more = el('button', 'web-more', 'Sites…');
    more.type = 'button'; more.title = 'Choose the sites listed here'; more.setAttribute('aria-label', 'Choose the sites listed here');
    more.onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); searchScopesMenu(r.left, r.bottom + 4); };
    form.onsubmit = (e) => { e.preventDefault(); webSearch(scopes[Number(pick.value)] || scopes[0], input.value); };
    opts.append(here, more, el('span', 'web-note', 'needs internet'));
    form.append(bar, opts);
    return form;
  }
  const gq = (text, site) => 'https://www.google.com/search?q=' + encodeURIComponent(site ? `${text} site:${site}` : text);
  const SEARCH_SCOPES = [
    ['google', 'Search Google', (t) => gq(t)],
    ['scholar', 'Search Google Scholar', (t) => 'https://scholar.google.com/scholar?q=' + encodeURIComponent(t)],
    ['robloxdocs', 'Search the Roblox Creator docs', (t) => gq(t, 'create.roblox.com/docs')],
    ['devforum', 'Search the Roblox DevForum', (t) => gq(t, 'devforum.roblox.com')],
    ['luau', 'Search luau.org', (t) => gq(t, 'luau.org')],
    ['stackoverflow', 'Search Stack Overflow', (t) => gq(t, 'stackoverflow.com')],
    ['pubmed', 'Search PubMed', (t) => 'https://pubmed.ncbi.nlm.nih.gov/?term=' + encodeURIComponent(t)],
    // programming documentation (2.7)
    ['mdn', 'Search MDN Web Docs', (t) => 'https://developer.mozilla.org/en-US/search?q=' + encodeURIComponent(t)],
    ['docsrs', 'Search docs.rs (Rust)', (t) => 'https://docs.rs/releases/search?query=' + encodeURIComponent(t)],
    ['pydocs', 'Search the Python docs', (t) => 'https://docs.python.org/3/search.html?q=' + encodeURIComponent(t)],
    ['mslearn', 'Search Microsoft Learn', (t) => 'https://learn.microsoft.com/en-us/search/?terms=' + encodeURIComponent(t)],
  ];
  // a site name the user typed: letters, digits, dots, hyphens and an optional path, nothing else
  const cleanSite = (text) => { const s = String(text || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase(); return /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[a-z0-9._~-]+)*$/.test(s) && s.length <= 100 ? s : ''; };
  function searchScopes() {
    const on = new Set(Array.isArray(state.settings.searchScopes) ? state.settings.searchScopes : ['google']);
    const mine = (Array.isArray(state.settings.searchSites) ? state.settings.searchSites : []).map(cleanSite).filter(Boolean).slice(0, SEARCH_SCOPES_MAX_SITES);
    return [...SEARCH_SCOPES.filter(([id]) => on.has(id)).map(([, label, url]) => ({ label, url })), ...mine.map((site) => ({ label: `Search ${site}`, url: (t) => gq(t, site) }))];
  }
  function searchScopesMenu(x, y) {
    const on = new Set(Array.isArray(state.settings.searchScopes) ? state.settings.searchScopes : []);
    const toggle = (id) => { if (on.has(id)) on.delete(id); else on.add(id); state.settings.searchScopes = [...on]; save(); searchScopesMenu(x, y); };
    const sites = Array.isArray(state.settings.searchSites) ? state.settings.searchSites : [];
    showMenu(x, y, [
      ...SEARCH_SCOPES.map(([id, label]) => ({ label: `${on.has(id) ? '✓' : '  '} ${label}`, fn: () => toggle(id) })),
      null,
      ...sites.map((site) => ({ label: `✕ Remove ${site}`, fn: () => { state.settings.searchSites = sites.filter((s2) => s2 !== site); save(); } })),
      { label: 'Add a site of your own…', disabled: sites.length >= SEARCH_SCOPES_MAX_SITES, fn: () => askName({ heading: 'A site to search', name: '', maxLength: 100, placeholder: 'e.g. docs.python.org',
        onSave: (t) => { const site = cleanSite(t); if (!site) return toast('Type just the site name, like docs.python.org'); if (!sites.includes(site)) state.settings.searchSites = [...sites, site]; save(); } }) },
    ]);
  }
