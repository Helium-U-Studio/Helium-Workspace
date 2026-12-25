  // ---------- Stream privacy: the switch, its button, the hotkey and Settings (2.9) ----------
  // On is instant and asks nothing; Off asks first, because you may be live. The hotkey only ever
  // turns it on. Rust keeps the switch (privacy.json), so it holds across restarts and on the lock
  // screen, and hides native windows (Watch tabs, web apps, the reader, Helium Player) before the
  // page has redrawn. Turning it on or off covers the window with an opaque veil until the redraw
  // is done, so nothing flashes. See 00b-privacy.js for the censoring itself.
  const PV_VEIL_FRAMES = 2;

  function pvApply(s) {
    if (!s || typeof s !== 'object') return;
    PV.on = s.on === true;
    PV.level = s.level === 'strict' ? 'strict' : 'standard';
    PV.notices = s.notices === 'hold' ? 'hold' : 'generic';
    PV.hotkey = typeof s.hotkey === 'string' && s.hotkey ? s.hotkey : 'Ctrl+Shift+H';
    PV.hideFromCapture = s.hideFromCapture === true;
    document.body.classList.toggle('pv-on', PV.on);
    PV.retitle && PV.retitle();
  }
  // everything drawn now is drawn again, under a veil, then the veil goes
  async function pvRedraw() {
    const veil = $('#pv-veil');
    veil.hidden = false;
    closeMenu();
    if (!$('#palette').hidden) openPalette(false);
    $('#toast').hidden = true;
    if (!PANE) missionForget(); // its pictures were drawn before the switch
    pvAlertsRedraw();
    paintPvButton();
    if (PV.on) for (const n of document.querySelectorAll('.dcu-nameinput')) n.remove(); // Customise may be open
    memo.clear(); // cached lists of what the calendar draws depend on Private (00-core.js)
    try { mcpPaint(); } catch (e) { console.error(e); } // the MCP panel shows paths: redrawn covered or not
    // panels of other sections stay in the page while hidden: empty them, so nothing drawn
    // before the switch is left there (each is filled again when its section is shown)
    for (const sel of ['#upcoming', '#tasks', '#cats', '#ws-tree', '#side-desk', '#side-library', '#side-lab', '#side-watch', '#mini', '#watch-groups', '#alarm-pop', '#widgets .wg-body']) { const n = $(sel); if (n && n.offsetParent === null) n.replaceChildren(); }
    try { render(); } catch (e) { console.error(e); }
    // the calendar's side panel stays in the page (hidden) in other sections: redraw it too, or
    // an upcoming title drawn before Strict would still sit in the page (2.9 test 4 check)
    if (!['calendar', 'notes', 'settings'].includes(state.mode)) { try { renderMini(); renderSidePanel(); } catch (e) { console.error(e); } }
    try { paintWidgets(); } catch { /* the panel may not be built yet */ }
    if (state.mode === 'watch') watchPrivacyApply();
    // the parts of a split view are drawn again too, before the veil goes
    await Promise.all(splitUI.parts.filter((p) => p && p.pane).map((p) => p.pane.privacy({ on: PV.on, level: PV.level, notices: PV.notices, hotkey: PV.hotkey, hideFromCapture: PV.hideFromCapture }).catch(() => {})));
    for (let i = 0; i < PV_VEIL_FRAMES; i++) await new Promise((r) => requestAnimationFrame(r));
    veil.hidden = true;
  }
  async function pvSet(on, opts = {}) {
    if (PANE) return paneAsk('pvSet', on, opts);
    if (!api || !api.privacySet) { pvApply({ ...PV, on }); return pvRedraw(); }
    const veil = $('#pv-veil');
    if (on) { veil.hidden = false; PV.on = true; document.body.classList.add('pv-on'); PV.retitle && PV.retitle(); } // on: covered before Rust even answers
    try {
      const s = await api.privacySet({ on, level: opts.level || PV.level, notices: opts.notices || PV.notices, hotkey: opts.hotkey || PV.hotkey, hideFromCapture: opts.hideFromCapture ?? PV.hideFromCapture });
      const wasOn = PV.on && !on;
      pvApply(s);
      await pvRedraw();
      if (wasOn) pvShowHeld();
      if (on) toast('Private is on: titles you marked Sensitive, secrets, personal details and notifications are hidden.', undefined, { safe: true });
    } catch (e) {
      // could not be saved: on stays on (fail closed); off is refused
      pvApply({ ...PV, on: true });
      await pvRedraw();
      toast(`Private could not be changed: ${String(e && e.message || e)}`, undefined, { safe: true });
    }
  }
  function pvToggle() {
    if (!PV.on) return pvSet(true);
    askConfirm('Show private content now? If you are live or sharing your screen, everyone watching will see it.', 'Show', () => pvSet(false), 'Stay private');
  }
  // alert cards held while on, shown now in the order they came
  function pvShowHeld() {
    const held = PV.held.splice(0);
    for (const rebuild of held) { try { rebuild(); } catch (e) { console.error(e); } }
    if (held.length) toast(`${held.length} notification${held.length === 1 ? '' : 's'} came while Private was on.`, undefined, { safe: true });
  }
  // cards already showing when Private turns on are rebuilt in their generic form
  // and, when Private goes off, cards drawn while it was on are drawn again in full
  function pvAlertsRedraw() {
    document.querySelectorAll('#alerts .alert').forEach((a) => {
      if (!PV.on) {
        const rebuild = a._pvRebuild;
        if (rebuild) { a.remove(); rebuild(); }
        else if (a._pvWords) { for (const [n, kids] of a._pvWords) n.replaceChildren(...kids); a._pvWords = null; }
        return;
      }
      if (!a._pvRebuild && a.dataset.key) a._pvRebuild = null; // one shown before Private: its words go now
      // the words leave the page and wait here (before 3.3.1 they were lost, and an empty card stayed)
      const k = a.querySelector('.a-kind');
      if (!a._pvWords && !a._pvRebuild) a._pvWords = [...a.querySelectorAll('.a-title, .a-when, .a-kind')].map((n) => [n, [...n.childNodes]]);
      a.querySelectorAll('.a-title, .a-when').forEach((n) => n.replaceChildren());
      if (k) k.textContent = PV_GENERIC;
    });
    if ($('#alarm-ring') && !$('#alarm-ring').hidden && PV.on) $('#ar-label').textContent = PV_GENERIC;
  }
  function paintPvButton() {
    const b = $('#btn-private');
    if (!b) return;
    b.classList.toggle('on', PV.on);
    b.setAttribute('aria-pressed', String(PV.on));
    b.title = PV.on ? `Private is on (streaming safe). Press to show private content again` : `Private: hide secrets, Sensitive items, personal details and notifications before you stream (${PV.hotkey} from anywhere)`;
    $('#pv-label').textContent = PV.on ? 'Private' : '';
  }

  // Settings › Stream privacy
  function pvSettingsRows() {
    const rows = [
      { label: 'Private (streaming safe)', hint: PV.on ? 'On. Turning it off asks first.' : `Off. The button at the top, or ${PV.hotkey} from any program, turns it on at once.`, button: PV.on ? 'Turn off…' : 'Turn on', action: pvToggle },
      { label: 'What Private hides', hint: 'Standard: secrets, anything marked Sensitive, locked notes, your name, email addresses, file paths, the weather place, the Gmail card, private web sites and Helium’s other windows. Strict: every title of events, tasks, notes, cards and files as well.',
        options: [['standard', 'Standard'], ['strict', 'Strict']], get: () => PV.level, set: (v) => pvSet(PV.on, { level: v }) },
      { label: 'Notifications while Private is on', hint: 'Reminders, alarms, lab timers, focus timers and Gmail alerts.',
        options: [['generic', 'Show “Notification” with no text'], ['hold', 'Hold them until Private is off']], get: () => PV.notices, set: (v) => pvSet(PV.on, { notices: v }) },
      { label: 'Hotkey that turns Private on', hint: `${PV.hotkey}. It works from any program and only ever turns Private on.`, button: 'Change…', action: pvHotkeyForm },
    ];
    // the hide-list (2.9.0-alpha.5). Its words are never shown while Private is on.
    const hl = pvHideList();
    rows.push({ label: 'Words that hide things', hint: `Anything whose title, name, tag or note text has one of these words (at the start of a word) is not drawn at all while Private is on. ${hl.words.length ? (PV.on ? `${hl.words.length} ${hl.words.length === 1 ? 'word' : 'words'} set.` : `Now: ${hl.words.join(', ')}.`) : 'None yet.'}`,
      button: 'Edit words…', action: () => {
        if (PV.on) return toast('Turn Private off to see and edit the words.', null, { safe: true });
        askName({ heading: 'Words that hide things (separate with commas)', name: hl.words.join(', '), maxLength: 1200, placeholder: 'e.g. password, bank, address', allowEmpty: true, onSave: (v) => {
          hl.words = pvHideClean({ words: String(v || '').split(',') }).words; pvHideVer++; save(); render();
        } });
      } });
    const nHidden = hl.ids.length + hl.shelves.length;
    rows.push({ label: 'Things on the hide-list', hint: `${nHidden} ${nHidden === 1 ? 'thing is' : 'things are'} set to “Hide while streaming” (right-click a topic, board, workspace, category, shelf, bookcase, collection, folder or item to add or remove it). They are not drawn at all while Private is on: no row, no bar, no count, not in Ctrl+K.`,
      button: 'Show everything again…', action: () => {
        if (!nHidden) return toast('The hide-list is empty.', null, { safe: true });
        askConfirm(`Take all ${nHidden} off the hide-list?${PV.on ? ' Private is on: they will appear at once.' : ''} The words stay.`, 'Clear the list', () => { hl.ids = []; hl.shelves = []; pvHideVer++; save(); pvRedraw(); });
      } });
    const plat = api ? api.platform : '';
    const mac = plat === 'darwin';
    if (plat === 'win32' || mac) rows.push({ key: '__pvCapture', label: 'Hide Helium from screen shares', hint: mac ? 'Asks macOS to leave Helium’s windows out of captures. Untested on a Mac.' : 'Asks Windows to leave Helium’s windows out of screenshots and screen shares (they show as black). Your own screenshots of Helium go black too while this is on.',
      options: [[false, 'Off'], [true, 'On']], get: () => PV.hideFromCapture, set: (v) => pvSet(PV.on, { hideFromCapture: v === true }) });
    rows.push({ label: 'What it cannot do', hint: 'Helium can only hide what Helium draws. When you share your whole screen, other programs’ notifications and windows still show. Share only the Helium window, or turn on Windows Focus Assist (Do not disturb) while you stream.' });
    return rows;
  }
  function pvHotkeyForm() {
    askName({ heading: 'Hotkey that turns Private on', name: PV.hotkey, maxLength: 40, placeholder: 'Ctrl+Shift+H', onSave: async (text) => {
      try { await pvSet(PV.on, { hotkey: String(text || '').trim() }); toast(`Private hotkey: ${PV.hotkey}`, undefined, { safe: true }); render(); } catch (e) { toast(String(e && e.message || e), undefined, { safe: true }); }
    } });
  }

  function wirePrivacy() {
    const b = $('#btn-private');
    if (b) b.onclick = pvToggle;
    paintPvButton();
    if (!api || !api.onPrivacyOn) return;
    // the hotkey, from any program: Rust has already hidden the native windows
    api.onPrivacyOn((s) => { pvApply(s); pvRedraw(); });
  }

  // ----- the in-app test drives these (the same functions the button and Settings use) -----
  window.heliumDiagnostics.privacySet = (opts = {}) => pvSet(opts.on ?? PV.on, opts);
  window.heliumDiagnostics.privacySetQuick = (on) => pvSet(!!on);
  // the hide-list, for the tests: read it, and set ids, shelves and words
  window.heliumDiagnostics.hideList = (set) => { const h = pvHideList(); if (set) { Object.assign(h, pvHideClean({ ...h, ...set })); pvHideVer++; save(); } return JSON.parse(JSON.stringify(h)); };
  window.heliumDiagnostics.privacyState = () => ({ ...PV, held: PV.held.length, secrets: [...PV_SECRETS] });
  // fake items carrying the test's seed words, Sensitive where they should be
  window.heliumDiagnostics.privacySeed = (S) => {
    const day = new Date(); day.setHours(0, 0, 0, 0);
    const at = (h) => R.fmt(new Date(day.getTime() + h * 3600000));
    const id = () => uid();
    const ids = { events: [], notes: [], lib: [], life: [], site: '', ws: '' };
    const ev = (title, h, extra) => { const e = { id: id(), type: 'event', title, start: at(h), end: at(h + 1), allDay: false, category: (state.categories[0] || {}).id || null, repeat: { freq: 'none', interval: 1 }, exceptions: [], notes: '', desc: '', created: new Date().toISOString(), updated: new Date().toISOString(), ...extra }; state.events.push(e); ids.events.push(e.id); return e; };
    ev(S.ev, 10, { sensitive: true });
    ev(S.plain, 13, {});
    ev(S.task, 0, { type: 'task', allDay: true, start: at(0), end: at(0), done: [], checklist: [], priority: 0, sensitive: true });
    // a board for the card
    const ws = { id: id(), name: 'Seed workspace', boards: [{ id: id(), name: 'Seed board', lists: [{ id: id(), name: 'To do' }] }] };
    state.workspaces.push(ws); ids.ws = ws.id;
    ev(S.card, 0, { type: 'task', allDay: true, start: at(0), end: at(0), done: [], checklist: [], priority: 0, board: ws.boards[0].id, list: ws.boards[0].lists[0].id, order: 0, sensitive: true });
    const n = { id: id(), x: 40, y: 40, w: 200, h: 140, z: 1, color: '#fde68a', title: '', html: `<p>${S.note}</p>`, sensitive: true };
    state.notes.push(n); ids.notes.push(n.id);
    const shelf = (LIB().shelves || [])[0] || 'Reading';
    for (const [title, extra] of [[S.doc, { file: '', written: true, html: `<p>${S.doc}</p>`, ext: 'html' }], [S.lib, { file: 'seed-file.txt', ext: 'txt', size: 10 }]]) {
      const it = { id: id(), title, shelf, tags: [], added: new Date().toISOString(), sensitive: true, ...extra };
      LIB().items.push(it); ids.lib.push(it.id);
    }
    const topic = (LIFE().topics[0] || {}).id;
    const p = { id: id(), topic, title: S.life, html: `<p>${S.life}</p>`, tags: [], pinned: false, created: new Date().toISOString(), updated: new Date().toISOString(), sensitive: true };
    LIFE().posts.push(p); ids.life.push(p.id);
    ids.look = { ...(state.desktop.look || {}) };
    state.desktop.look = { ...(state.desktop.look || {}), greet: true, name: S.name };
    ids.emails = [state.settings.onlineEmail, state.settings.gmailEmail];
    state.settings.onlineEmail = S.email;
    const w = WX();
    const place = { id: 'seedplace', name: S.place, area: S.place + ' area', lat: 51.5, lon: -0.1 };
    w.places.push(place); ids.place = place.id;
    const wp = watchPrefs();
    const site = { id: watchId(), name: S.site, url: 'https://seed-private.example/', added: new Date().toISOString() };
    wp.sites.push(site); wp.groups[0].siteIds.push(site.id); watchCommit(wp); ids.site = site.id;
    save();
    return { ...ids, siteId: site.id };
  };
  window.heliumDiagnostics.privacyUnseed = (ids) => {
    state.events = state.events.filter((e) => !ids.events.includes(e.id));
    state.workspaces = state.workspaces.filter((w) => w.id !== ids.ws);
    state.notes = state.notes.filter((n) => !ids.notes.includes(n.id));
    LIB().items = LIB().items.filter((x) => !ids.lib.includes(x.id));
    LIFE().posts = LIFE().posts.filter((x) => !ids.life.includes(x.id));
    state.desktop.look = ids.look;
    [state.settings.onlineEmail, state.settings.gmailEmail] = ids.emails;
    WX().places = WX().places.filter((p) => p.id !== ids.place);
    const wp = watchPrefs(); wp.sites = wp.sites.filter((s) => s.id !== ids.site); wp.groups.forEach((g) => { g.siteIds = g.siteIds.filter((x) => x !== ids.site); }); watchCommit(wp);
    save();
  };
  // a reminder going off now, with its notification and its card
  window.heliumDiagnostics.privacyFireReminder = (text) => {
    const keep = [state.settings.notify, state.settings.inApp];
    state.settings.notify = true; state.settings.inApp = true;
    fireReminder({ id: uid(), text, repeat: 'none', at: R.fmt(new Date()) }, new Date(), false);
    [state.settings.notify, state.settings.inApp] = keep;
  };
  // the private site: picked in Watch, it must not be opened, its name must not show
  window.heliumDiagnostics.privacyWatchCovered = async (siteId) => {
    setMode('watch');
    watchPick(siteId);
    await new Promise((r) => setTimeout(r, 800));
    const tab = document.querySelector(`#watch-tabs .watch-pick[data-site="${siteId}"] .watch-name`);
    // never shown (loaded or not), its name not on screen
    return !String(watchUI.last).endsWith('|shown') && !!tab && tab.textContent === 'Private site' && /covered while Private is on/.test(($('#view .watch-msg') || {}).textContent || '');
  };
  // items for the hide-list test: one of each kind, hidden by container, by id or by the word
  // rule "zebraword". Returns what to remove again.
  window.heliumDiagnostics.hideSeed = () => {
    const day = new Date(); day.setHours(0, 0, 0, 0);
    const at = (h) => R.fmt(new Date(day.getTime() + h * 3600000));
    const now = new Date().toISOString();
    const made = { events: [], notes: [], lib: [], posts: [], topics: [], cats: [], ws: [], boards: [], shelves: [], cases: [], groups: [], sites: [], desk: [], decks: [], cards: [], sheets: [], labNotes: [], reminders: [], habits: [] };
    const hide = [];
    const ev = (title, extra = {}) => { const e = { id: uid(), type: 'event', title, start: at(14), end: at(15), allDay: false, category: null, repeat: { freq: 'none', interval: 1 }, reminder: null, desc: '', exceptions: [], created: now, updated: now, ...extra }; state.events.push(e); made.events.push(e.id); return e; };
    const task = (title, extra = {}) => ev(title, { type: 'task', allDay: true, start: at(0), end: at(0), done: [], checklist: [], priority: 0, ...extra });
    // calendar: a hidden category, an event by id, an event by word
    const cat = { id: uid(), name: 'HIDEcat', color: '#888888', hidden: false }; state.categories.push(cat); made.cats.push(cat.id); hide.push(cat.id);
    ev('HIDEcatEvent', { category: cat.id });
    hide.push(ev('HIDEeventById').id);
    ev('Zebraword meeting ZWmarkerEvent');
    task('HIDEtaskById'); hide.push(made.events[made.events.length - 1]);
    // boards: a hidden workspace, and a hidden board in a shown workspace
    const mkBoard = (name) => ({ id: uid(), name, lists: [{ id: uid(), name: 'To do' }] });
    const ws = { id: uid(), name: 'HIDEws', boards: [mkBoard('HIDEwsBoard')] }; state.workspaces.push(ws); made.ws.push(ws.id); hide.push(ws.id);
    task('HIDEwsCard', { board: ws.boards[0].id, list: ws.boards[0].lists[0].id, order: 0 });
    const ws2 = { id: uid(), name: 'Shown workspace', boards: [mkBoard('HIDEboard'), mkBoard('Shown board')] }; state.workspaces.push(ws2); made.ws.push(ws2.id); hide.push(ws2.boards[0].id);
    task('HIDEboardCard', { board: ws2.boards[0].id, list: ws2.boards[0].lists[0].id, order: 0 });
    task('Zebraword card ZWmarkerCard', { board: ws2.boards[1].id, list: ws2.boards[1].lists[0].id, order: 0 });
    task('Shown card', { board: ws2.boards[1].id, list: ws2.boards[1].lists[0].id, order: 1 });
    // sticky notes
    const note = (html, title = '') => { const n = { id: uid(), x: 60 + made.notes.length * 30, y: 220, w: 200, h: 120, z: 1, color: '#fde68a', title, html }; state.notes.push(n); made.notes.push(n.id); return n; };
    hide.push(note('<p>HIDEnoteById</p>').id);
    note('<p>my zebraword is ZWmarkerNote</p>');
    // Life Notes: a hidden topic, a post by id, a post by a word in its text
    const topic = { id: uid(), name: 'HIDEtopic', color: '#a3e635' }; LIFE().topics.push(topic); made.topics.push(topic.id); hide.push(topic.id);
    const shownTopic = { id: uid(), name: 'Shown topic', color: '#60a5fa' }; LIFE().topics.push(shownTopic); made.topics.push(shownTopic.id);
    const post = (title, tp, html = '<p>text</p>') => { const p = { id: uid(), topic: tp, title, html, tags: [], pinned: true, created: now, updated: now }; LIFE().posts.push(p); made.posts.push(p.id); return p; };
    post('HIDEpostInTopic', topic.id);
    hide.push(post('HIDEpostById', shownTopic.id).id);
    post('ZWmarkerPost', shownTopic.id, '<p>the zebraword is here</p>');
    post('Shown post', shownTopic.id);
    // Library: a hidden shelf, a hidden bookcase with a shelf, an item by id
    const lib = (title, shelf) => { const it = { id: uid(), title, shelf, tags: [], added: now, file: '', written: true, html: `<p>${title}</p>`, ext: 'html' }; LIB().items.push(it); made.lib.push(it.id); return it; };
    for (const s of ['HIDEshelf', 'HIDEcaseShelf']) { LIB().shelves = [...allShelves(), s]; made.shelves.push(s); }
    const bc = { id: uid(), name: 'HIDEcase', shelves: ['HIDEcaseShelf'] }; libCases().push(bc); made.cases.push(bc.id); hide.push(bc.id);
    lib('HIDEshelfItem', 'HIDEshelf'); lib('HIDEcaseItem', 'HIDEcaseShelf');
    hide.push(lib('HIDElibById', 'Documents').id);
    lib('Shown document', 'Documents');
    // Watch: a hidden collection and a site by id
    const wp = watchPrefs();
    const site = (name, g) => { const s = { id: watchId(), name, url: `https://${name.toLowerCase()}.example/`, added: now, private: false }; wp.sites.push(s); g.siteIds.push(s.id); made.sites.push(s.id); return s; };
    const grp = { id: watchId(), name: 'HIDEgroup', siteIds: [] }; wp.groups.push(grp); made.groups.push(grp.id); hide.push(grp.id);
    site('HIDEgroupSite', grp);
    hide.push(site('HIDEsiteById', wp.groups[0]).id);
    watchCommit(wp);
    // Desktop: a hidden folder with an icon
    const folder = { id: uid(), kind: 'folder', name: 'HIDEfolder', parent: null }; const icon = { id: uid(), kind: 'web', name: 'HIDEfolderIcon', url: 'https://example.org/', parent: folder.id };
    state.desktop.items.push(folder, icon); made.desk.push(folder.id, icon.id); hide.push(folder.id);
    // flashcards, sheets, Lab notebook, a reminder and a habit by word
    const deck = { id: uid(), name: 'HIDEdeck' }; FLASH().decks.push(deck); made.decks.push(deck.id); hide.push(deck.id);
    const card = { id: uid(), deck: deck.id, front: 'HIDEdeckCard', back: 'b', ease: 2.5, interval: 0, reps: 0, lapses: 0, due: Srs.dayKey(new Date()), created: now }; FLASH().cards.push(card); made.cards.push(card.id);
    const sh = newSheet('HIDEsheet'); if (sh) { made.sheets.push(sh.id); hide.push(sh.id); }
    const ln = { id: uid(), date: R.fmtDate(new Date()), title: 'HIDElabNote', tags: '', body: 'x', updated: Date.now() }; lab().notebook.unshift(ln); made.labNotes.push(ln.id); hide.push(ln.id);
    const rem = { id: uid(), text: 'Zebraword reminder ZWmarkerReminder', at: at(30), repeat: 'none', done: false, last: 0, snoozeUntil: null, created: Date.now() }; state.reminders.push(rem); made.reminders.push(rem.id);
    const h = pvHideList();
    made.before = JSON.parse(JSON.stringify(h));
    h.ids.push(...hide); h.shelves.push('HIDEshelf'); h.words.push('zebraword'); pvHideVer++;
    save();
    return made;
  };
  window.heliumDiagnostics.hideUnseed = (m) => {
    const has = (a) => (x) => !a.includes(x.id);
    state.events = state.events.filter(has(m.events)); state.categories = state.categories.filter(has(m.cats)); state.workspaces = state.workspaces.filter(has(m.ws));
    state.notes = state.notes.filter(has(m.notes)); LIFE().posts = LIFE().posts.filter(has(m.posts)); LIFE().topics = LIFE().topics.filter(has(m.topics));
    LIB().items = LIB().items.filter(has(m.lib)); LIB().shelves = allShelves().filter((s) => !m.shelves.includes(s)); LIB().cases = libCases().filter(has(m.cases));
    const wp = watchPrefs(); wp.sites = wp.sites.filter(has(m.sites)); wp.groups = wp.groups.filter(has(m.groups)); wp.groups.forEach((g) => { g.siteIds = g.siteIds.filter((x) => !m.sites.includes(x)); }); watchCommit(wp);
    state.desktop.items = state.desktop.items.filter(has(m.desk)); FLASH().decks = FLASH().decks.filter(has(m.decks)); FLASH().cards = FLASH().cards.filter(has(m.cards));
    state.sheets = state.sheets.filter(has(m.sheets)); state.lab.notebook = lab().notebook.filter(has(m.labNotes)); state.reminders = state.reminders.filter(has(m.reminders));
    state.settings.streamHide = pvHideClean(m.before); pvHideVer++;
    save(); render();
  };
  // many plain events, for measuring (and removing them again)
  window.heliumDiagnostics.bulkEvents = (n) => { const ids = []; const day = new Date(); day.setHours(9, 0, 0, 0); for (let i = 0; i < n; i++) { const st = new Date(day.getTime() + (i % 365) * 86400000); const e = { id: uid(), type: 'event', title: `Bulk event ${i}`, start: R.fmt(st), end: R.fmt(new Date(st.getTime() + 3600000)), allDay: false, category: null, repeat: { freq: 'none', interval: 1 }, reminder: null, desc: '<p>Some notes for this event, long enough to weigh something.</p>', exceptions: [], created: '2026-01-01T00:00:00.000Z', updated: '2026-01-01T00:00:00.000Z' }; state.events.push(e); ids.push(e.id); } save({ quiet: true }); return ids; };
  window.heliumDiagnostics.bulkEventsRemove = (ids) => { const set = new Set(ids); state.events = state.events.filter((e) => !set.has(e.id)); save({ quiet: true }); render(); };
  window.heliumDiagnostics.quietSave = () => save({ quiet: true });
