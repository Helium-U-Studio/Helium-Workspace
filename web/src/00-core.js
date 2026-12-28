(() => {
  'use strict';
  const R = window.Recur;
  const Remind = window.Remind;
  const Exporter = window.Exporter;
  const Calc = window.Calc;
  const Srs = window.Srs;
  const api = window.calendarAPI || null; // null when opened in a plain browser (dev)

  const COLORS = ['#7c9cff', '#5b6cf0', '#3ec3d6', '#2fa8a0', '#3fc59a', '#8fcf4f', '#f0d35a', '#f0b35a', '#f08a4b',
    '#ef6b67', '#e5487f', '#f07fbd', '#b58cff', '#8a6bd8', '#a3866a', '#8a90a0'];
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const DOW_SHORT_JS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MON = MONTHS.map((m) => m.slice(0, 3));
  const UNIT = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' };
  const VIEWS = ['day', 'week', 'month', 'year'];
  const TABS = ['upcoming', 'tasks', 'cats'];
  const HOUR = 48; // must match --hour in styles.css
  const MIN = 60000;
  const TASK_MINUTES = 30; // how tall a timed task is drawn
  const DEFAULT_SETTINGS = {
    theme: 'dark', accent: '#7c9cff', zoom: 1, h12: false, clockSeconds: true, grabScroll: true, weekStart: 1,
    eventMinutes: 60, eventReminder: 10, taskReminder: 0, notify: true, inApp: true, snooze: 10,
    splash: true, closeToTray: true,
    musicVolume: 0.6, musicLast: 'lofi', musicResume: false, spellcheck: false,
    worldClocks: ['New York|America/New_York', 'Oslo|Europe/Oslo', 'Mecca|Asia/Riyadh', 'Tokyo|Asia/Tokyo', 'Moscow|Europe/Moscow'],
    weatherOn: false, weatherUnits: 'c', weatherSky: 'live', // weather is the one thing that uses the internet, so it starts off
    backupEvery: 'daily', backupKeep: 14, // scheduled copies of the data file, kept in <data>/backups
    onlineLibrary: false, // the online library (search and download papers and books) uses the internet, so it starts off
    // the subject sources (INSPIRE, preprints, Stack Overflow, DevForum) start off; a subject preset switches them on
    onlineSources: { europepmc: true, arxiv: true, gutenberg: true, pubmed: true, crossref: true, doaj: true, openlibrary: true, inspire: false, preprints: false, stackexchange: false, devforum: false, ads: false, mdn: false }, onlineTopics: [],
    onlineView: 'papers', bookSources: {}, // Library › Online: papers or books; a collection of books that is off is false
    litPreset: '', searchScopes: ['google', 'scholar'], searchSites: [], // Ctrl+K web searches (opens the browser)
    onlineEmail: '', // sent only to Unpaywall, which asks for one with each request
    gmailOn: false, gmailEmail: '', gmailLast: 0, // Gmail alerts: on, the address, the newest message already told about
    look: 'current', // 'current' | 'glass' | 'water' (3.3.2, 76-looks.js)
    lookClear: 'balanced', // 'clear' | 'balanced' | 'frosted': how much shows through Glass and Water
    scrollBars: 'fade', // 'fade' | 'always' (77-feel.js)
    contrast: 'normal', // 'normal' | 'high' (2.7)
    motion: 'system', // 'system' | 'reduce' | 'full' (2.7)
    lockIdle: 0, // the workspace lock: minutes of no input before it locks (0: never)
    lockOnHide: false, // the workspace lock: lock when the window is minimised or hidden
    assistants: { on: false, areas: {} }, // 3.0: what Claude may read or add through helium-mcp (72-assistants.js)
    codeLspOff: [], // 2.9: languages whose server is turned off in Library › Code
    codeAutoSave: true, // Library › Code saves a moment after you stop typing
    ytReroute: 'off', // 'off' | 'mute' | 'keep': YouTube re-played from Helium's own process (Windows, reroute.rs)
    privatePlayer: false, // true: YouTube plays in the hidden Helium Player window, out of window shares
    startOn: 'desktop', // 'desktop' or 'last': which section the app opens on
    onlineSearch: true, // offer web searches in Ctrl + K (they open your browser; nothing is sent until one is picked)
    focusWork: 25, focusBreak: 5, // focus timer lengths, minutes
    sheetChart: true, // Sheets: the chart is shown under the sheet
    focusChartBy: 'day', // the focus log chart: 'day' (14 days) or 'week' (12 weeks)
    notesBg: '', // background colour of the notes space; '' = the theme's own
    ytVolume: 80, dockPos: null, // YouTube player volume (0-100) and where the online player was dragged to
    newsOn: false, // the News card in Widgets fetches nothing until this is on
    quickCapture: true, // Ctrl + Alt + H from anywhere opens the quick-capture box
    autostartAsked: false, // the one-time "start with the computer?" question has been answered
    updates: 'ask', // 'ask' (not answered yet) | 'on' (look once a day) | 'off' (only when asked) (73-updates.js)
    updateSkip: '', updateLooked: 0, // a version not to mention again; when Helium last looked (ms)
  };
  // A part of a split view is this page in a frame (74-split.js, 75-pane.js): PANE is its id there
  // and HOST what the outer page lets it ask for. Both null in the ordinary window.
  const PANE = (() => { const m = /^#pane=(p\d+)$/.exec(location.hash); try { return m && window.parent !== window && window.parent.heliumHost ? m[1] : null; } catch { return null; } })();
  const HOST = PANE ? window.parent.heliumHost : null;
  const DEFAULT_LISTS = ['To Do', 'In Progress', 'Done'];

  const state = {
    events: [], // events and tasks; tasks have type: 'task'. A card is a task with board + list.
    categories: [], // { id, name, color, hidden }
    workspaces: [], // projects: { id, name, about?, boards: [{ id, name, lists: [{ id, name }] }], docColumns? [{ id, name }] }
    pages: [], // project documentation, one object per page (web/pages.js says what is in it)
    projectId: null, // the project on show in Projects
    projTab: 'boards', // its section: 'overview' | 'boards' | 'docs' | 'backlog' | 'roadmap'
    hideUncat: false,
    mode: 'desktop', // 'desktop' | 'calendar' | 'boards' | 'notes' | 'library' | 'office' | 'lab' | 'portfolio' | 'watch' | 'settings'
    view: 'week',
    tab: 'upcoming',
    boardId: null,
    boardFilter: '',
    boardHideDone: false,
    notesView: { x: 0, y: 0, z: 1 }, // pan and zoom of the sticky-notes space
    alarms: [], // { id, time 'HH:MM', label, days [0-6] (none = once), on, snooze minutes, last }
    stopwatch: { running: false, start: 0, acc: 0, laps: [] },
    weather: { places: [], current: null, cache: {} }, // places { id, name, area, lat, lon }; cache[id] = { at, data }
    online: [], // YouTube / Spotify links for the music player: { id, kind, ref, name }
    library: { items: [], shelves: ['Books', 'Journals & papers', 'Documents', 'Personal'], trash: [] },
    life: { topics: [], posts: [] },
    flash: { decks: [], cards: [] }, // flashcards: decks { id, name }, cards { id, deck, front, back, ease, interval, reps, lapses, due, created }
    focus: { phase: 'idle', running: false, endsAt: 0, left: 0, task: null, project: null }, // the focus timer; phase idle | work | break
    downloads: [], // files saved from the internet into the Library, the last few (28b-downloads.js)
    lit: { topics: {} }, // hot topics: name -> { at, items, notes }, the last fetch kept for offline reading
    seqRuns: [], // Lab › Sequence ID runs (39-seqid.js)
    lab: { timers: [], plates: [], notebook: [] }, // Lab bench tools (46-lab.js)
    habits: [], // habit tracker (49-habits.js)
    boxes: [], // things with a lock of their own, sealed (41c-boxes.js); what is open is in the lists above
    folios: [], // portfolios (55-portfolio.js; web/folio.js says what is in one)
    templates: [], // your own templates for events, cards and Life Notes (52b-templates.js)
    sheets: [], // Library → Sheets: { id, name, cells { A1: text }, chart, updated }
    desktop: { items: [], seeded: false }, // the Desktop: program icons and folders
    focusLog: [], // finished focus sessions: { day 'YYYY-MM-DD', minutes, task id | null, project? (2.8b) }
    strokes: [], // drawing on the notes space: { id, tool, color, w, pts [x, y, x, y, …] } in notes-space coordinates
    reminders: [], // standalone reminders: { id, text, at 'YYYY-MM-DDTHH:MM', repeat, done, last (ms), snoozeUntil (ms|null), created }
    cursor: R.startOfDay(new Date()),
    miniCursor: null,
    editing: null,
    dragId: null,
    dragList: null,
    boardSort: 'manual',
    focusList: null,
    notes: [], // sticky notes: { id, title, html, color, x, y, w, h, z }
    links: [], // connections between notes: { id, from, to }
    settings: { ...DEFAULT_SETTINGS },
  };
  const defRem = (t) => { const v = state.settings[t === 'task' ? 'taskReminder' : 'eventReminder']; return v == null ? '' : v; };
  const evLen = () => (state.settings.eventMinutes || 60) * MIN;
  // week start, time format: display helpers that follow Settings
  const sow = (d) => R.addDays(R.startOfDay(d), -((d.getDay() - state.settings.weekStart + 7) % 7));
  const dowLabels = () => Array.from({ length: 7 }, (_, i) => DOW_SHORT_JS[(state.settings.weekStart + i) % 7]);
  const tm = (d) => {
    if (!state.settings.h12) return R.fmtTime(d);
    const h = d.getHours();
    return `${h % 12 || 12}:${R.pad(d.getMinutes())} ${h < 12 ? 'am' : 'pm'}`;
  };
  const hourLabel = (h) => (state.settings.h12 ? `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}` : `${R.pad(h)}:00`);

  // ---------- tiny DOM helpers ----------
  const $ = (s) => document.querySelector(s);
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    // a censor bar (Stream privacy, 00b-privacy.js) becomes an element of its own
    if (text != null) { if (typeof text === 'string' && text.includes('\u2588\u2588')) pvFill(n, text); else n.textContent = text; }
    return n;
  }
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  // ---------- model helpers ----------
  const isTask = (ev) => ev.type === 'task';
  const isRepeating = (ev) => !!(ev.repeat && ev.repeat.freq && ev.repeat.freq !== 'none');
  // Repeating tasks are ticked off per day; one-off tasks (and undated cards) are simply done or not.
  const isDoneEv = (ev, dateKey) =>
    isTask(ev) && (isRepeating(ev) ? (ev.done || []).includes(dateKey) : (ev.done || []).length > 0);
  const isDone = (o) => isDoneEv(o.ev, o.start ? R.fmtDate(o.start) : '');
  const isAllDayLike = (o) => o.ev.allDay || o.end - o.start >= R.DAY;
  const bare = (ev) => ({ ev, start: null, end: null, key: ev.id }); // stand-in occurrence for an undated task
  const byId = (id) => state.events.find((e) => e.id === id);

  const catOf = (ev) => state.categories.find((c) => c.id === ev.category) || null;
  const colorOf = (ev) => ev.color || (catOf(ev) || {}).color || COLORS[0];
  const isVisible = (ev) => {
    if (pvGoneEv(ev)) return false; // on the streaming hide-list while Private is on (00b-privacy.js)
    const c = catOf(ev);
    return c ? !c.hidden : !state.hideUncat;
  };
  // Cache for expensive lookups (occurrences, task groups). Every change to the data goes through save(),
  // which bumps the version, so cached results are never stale.
  let dataVersion = 0;
  const memo = new Map();
  function cached(key, fn) {
    const k = dataVersion + '|' + key;
    if (memo.has(k)) return memo.get(k);
    const v = fn();
    if (memo.size > 80) memo.clear();
    memo.set(k, v);
    return v;
  }
  // what the calendar draws: has a date and its category isn't hidden
  const shown = () => cached('shown', () => state.events.filter((e) => e.start && isVisible(e)));
  const occIn = (tag, start, end) => cached(`occ:${tag}:${+start}:${+end}`, () =>
    R.allOccurrences(tag === 'tasks' ? shown().filter(isTask) : tag === 'events' ? shown().filter((e) => !isTask(e)) : shown(), start, end));

  const allBoards = () => state.workspaces.flatMap((w) => w.boards.map((b) => ({ w, b })));
  const findBoard = (id) => (allBoards().find((x) => x.b.id === id) || {}).b || null;
  const currentBoard = () => findBoard(state.boardId) || (allBoards()[0] || {}).b || null;
  const cardsIn = (boardId, listId) =>
    state.events
      .filter((e) => isTask(e) && e.board === boardId && e.list === listId)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  const isDoneList = (list) => !!list && /^done$/i.test(list.name.trim());
  const PRIO = ['', 'Low', 'Medium', 'High', 'Urgent'];

  // ---------- storage ----------
  async function load() {
    if (PANE) { if (api && api.privacyGet) { try { pvApply(await api.privacyGet()); } catch { pvApply({ on: true }); } } return paneLoad(); }
    let data;
    // Stream privacy first, before anything is drawn; if it cannot be read, Private is on
    if (api && api.privacyGet) { try { pvApply(await api.privacyGet()); } catch { pvApply({ on: true }); } }
    try {
      data = api ? await api.load() : JSON.parse(localStorage.getItem('calendar-data') || 'null');
    } catch (e) {
      console.error(e);
    }
    data = data || {};
    // items that could not be drawn are repaired here (recurrence.js repairWhen); others are kept as they are
    state.events = (Array.isArray(data.events) ? data.events : []).filter((e) => e && typeof e === 'object' && typeof e.id === 'string').map(R.repairWhen);
    state.categories = Array.isArray(data.categories)
      ? data.categories
      : [
          { id: uid(), name: 'Personal', color: COLORS[0], hidden: false },
          { id: uid(), name: 'Work', color: COLORS[1], hidden: false },
        ];
    state.workspaces = Array.isArray(data.workspaces) ? data.workspaces : [];
    prLoad(data); // projects and their pages (06b-projects.js)
    const s = data.settings || {};
    if (VIEWS.includes(s.view)) state.view = s.view;
    if (TABS.includes(s.tab)) state.tab = s.tab;
    // the app opens on the Desktop (its main page), or on the last section when that is chosen in Settings
    if (s.prefs && s.prefs.startOn === 'last' && ['calendar', 'boards', 'notes', 'library', 'office', 'lab', 'portfolio', 'desktop'].includes(s.mode)) state.mode = s.mode;
    state.notes = Array.isArray(data.notes) ? data.notes : [];
    state.links = Array.isArray(data.links) ? data.links : [];
    if (data.weather && Array.isArray(data.weather.places)) state.weather = { places: data.weather.places, current: data.weather.current || null, cache: data.weather.cache || {} };
    if (Array.isArray(data.online)) state.online = data.online;
    if (data.library && Array.isArray(data.library.items)) state.library = { items: data.library.items, shelves: Array.isArray(data.library.shelves) && data.library.shelves.length ? data.library.shelves : state.library.shelves, trash: data.library.trash || [],
      cases: (Array.isArray(data.library.cases) ? data.library.cases : []).filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string').map((c) => ({ id: c.id, name: c.name, shelves: Array.isArray(c.shelves) ? c.shelves.filter((s) => typeof s === 'string') : [] })) };
    state.life = data.life && Array.isArray(data.life.posts) && Array.isArray(data.life.topics) ? { topics: data.life.topics, posts: data.life.posts } : seedLife();
    if (data.flash && Array.isArray(data.flash.decks) && Array.isArray(data.flash.cards)) {
      const decks = data.flash.decks.filter((d) => d && typeof d.id === 'string' && typeof d.name === 'string');
      const ids = new Set(decks.map((d) => d.id));
      state.flash = { decks, cards: data.flash.cards.filter((c) => validCard(c) && ids.has(c.deck)).map(cleanCardImages) };
    }
    state.desktop = cleanDesktop(data.desktop);
    state.sheets = cleanSheets(data.sheets);
    state.seqRuns = cleanSeqRuns(data.seqRuns);
    state.lab = cleanLab(data.lab);
    state.habits = cleanHabits(data.habits);
    state.templates = cleanTemplates(data.templates);
    state.folios = Folio.clean(data.folios);
    state.boxes = window.Boxes.clean(data.boxes);
    if (api && api.boxClose) api.boxClose(null).catch(() => {}); // a page that loads again starts with everything locked
    state.focusLog = Array.isArray(data.focusLog) ? data.focusLog.filter((x) => x && Srs.validDay(x.day) && x.minutes > 0 && x.minutes <= 600) : [];
    const fc = s.focus;
    if (fc && ['idle', 'work', 'break'].includes(fc.phase) && Number.isFinite(fc.endsAt) && Number.isFinite(fc.left)) state.focus = { phase: fc.phase, running: !!fc.running, endsAt: fc.endsAt, left: fc.left, task: typeof fc.task === 'string' ? fc.task : null, project: typeof fc.project === 'string' && /^p[0-9a-f]{12}$/.test(fc.project) ? fc.project : null };
    state.strokes = Array.isArray(data.strokes) ? data.strokes.filter(validStroke) : [];
    state.reminders = Array.isArray(data.reminders) ? data.reminders.filter((r) => r && typeof r.id === 'string' && Remind.parts(r.at)) : [];
    state.alarms = Array.isArray(data.alarms) ? data.alarms.filter((a) => a && /^\d{2}:\d{2}$/.test(a.time)) : [];
    // tidy the media folder: files no item uses any more (only when the data really loaded)
    if (api && api.mediaPrune && Array.isArray(data.notes)) api.mediaPrune(mediaInUse(s.prefs)).catch(() => {});
    if (api && api.docMediaTidy && Array.isArray(data.pages)) api.docMediaTidy(state.pages.flatMap(window.Pages.filesIn)).catch(() => {});
    const swd = s.stopwatch;
    if (swd && typeof swd.acc === 'number') state.stopwatch = { running: !!swd.running, start: swd.start || 0, acc: swd.acc, laps: Array.isArray(swd.laps) ? swd.laps : [] };
    const nv = s.notesView;
    if (nv && [nv.x, nv.y, nv.z].every(Number.isFinite) && nv.z > 0) state.notesView = { x: nv.x, y: nv.y, z: nv.z };
    calcLoad(s.calc);
    state.settings = { ...DEFAULT_SETTINGS, ...(s.prefs || {}) };
    state.settings.streamHide = pvHideClean(state.settings.streamHide); // the streaming hide-list, as cleaned (00b-privacy.js)
    // 2.5.0-rc.1: web searches in Ctrl + K are shown by default (each one only opens the browser when picked). Once.
    if (!state.settings.webSearchShown) { state.settings.onlineSearch = true; state.settings.webSearchShown = true; }
    // 2.7: music is heard in screen shares again unless switched off (2.5 and 2.6 kept it out)
    if (!state.settings.musicShare27) { state.settings.privatePlayer = false; state.settings.musicShare27 = true; }
    if (!state.settings.onlineSources || typeof state.settings.onlineSources !== 'object') state.settings.onlineSources = { ...DEFAULT_SETTINGS.onlineSources };
    state.settings.onlineTopics = (Array.isArray(state.settings.onlineTopics) ? state.settings.onlineTopics : []).filter((t) => typeof t === 'string' && t).slice(0, 12);
    if (s.lit && s.lit.topics && typeof s.lit.topics === 'object') {
      for (const t of state.settings.onlineTopics) { const c = s.lit.topics[t]; if (c && Array.isArray(c.items) && Number.isFinite(c.at)) state.lit.topics[t] = { at: c.at, items: c.items.slice(0, 40), notes: [] }; }
    }
    state.downloads = cleanDownloads(s.downloads);
    state.boardId = s.boardId || null;
    state.projectId = typeof s.projectId === 'string' ? s.projectId : null;
    if (PR_TABS.some(([id]) => id === s.projTab)) state.projTab = s.projTab;
    state.hideUncat = !!s.hideUncat;
  }

  const SCHEMA_VERSION = 10; // must match SCHEMA_VERSION in src-tauri/src/storage.rs
  const SAVE_DELAY = 120; // ms: changes close together become one write
  const PLACE_DELAY = 1500; // ms, for save({ place: true })
  let saveTimer = 0;
  let readOnly = false; // the data file is from a newer app version, or a restore is running: nothing is written
  // Everything that is written to disk. Also what "Export backup" saves, so a backup is complete.
  // What belongs to an open lock is left out and written sealed (boxDoc, 41c-boxes.js).
  const dataDoc = () => boxDoc({
    version: SCHEMA_VERSION,
    events: state.events,
    categories: state.categories,
    workspaces: state.workspaces,
    pages: state.pages,
    notes: state.notes,
    links: state.links,
    alarms: state.alarms,
    reminders: state.reminders,
    strokes: state.strokes,
    flash: state.flash,
    focusLog: state.focusLog,
    desktop: state.desktop,
    sheets: state.sheets,
    seqRuns: state.seqRuns,
    lab: state.lab,
    habits: state.habits,
    templates: state.templates,
    folios: state.folios,
    weather: state.weather,
    online: state.online,
    library: state.library,
    life: state.life,
    settings: { view: state.view, tab: state.tab, mode: state.mode === 'settings' ? 'calendar' : state.mode === 'split' ? 'desktop' : state.mode, boardId: state.boardId, projectId: state.projectId, projTab: state.projTab,
      hideUncat: state.hideUncat, notesView: state.notesView, stopwatch: state.stopwatch, focus: state.focus, lit: state.lit, downloads: state.downloads, calc: calcSaved(), prefs: state.settings },
  });
  // One write at a time. The backend runs each save on its own worker thread, so two saves sent
  // close together could otherwise land in either order and leave the older copy on disk.
  // A change made while a write is running asks for one more write, which takes the newest data.
  let writing = null, writeAgain = false;
  async function writeOnce() {
    try {
      await boxSealAll();
      if (api) await api.save(slow('save: build the data', dataDoc));
      else localStorage.setItem('calendar-data', JSON.stringify(dataDoc()));
    } catch (e) {
      toast('Could not save: ' + (e && e.message || e));
    }
  }
  function writeData() {
    if (writing) { writeAgain = true; return writing; }
    writing = (async () => {
      do { writeAgain = false; await writeOnce(); } while (writeAgain);
    })().finally(() => { writing = null; });
    return writing;
  }
  // ----- pauses (2.9.0-alpha.5): what the page was doing when it stopped answering -----
  // slow(label, fn) runs fn and remembers it when it took long; a one-second heartbeat notices a
  // pause (while the window is showing) and hands a line to Rust for hang.log, beside the window
  // thread's own watchdog. Nothing is kept in the page but the last few slow jobs.
  const SLOW_JOB_MS = 120;
  const STALL_MS = 1200;
  const SLOW_KEEP = 6;
  const slowJobs = []; // { label, ms, at }
  function slow(label, fn) {
    const t0 = performance.now();
    try { return fn(); } finally {
      const ms = performance.now() - t0;
      if (ms >= SLOW_JOB_MS) { slowJobs.push({ label, ms: Math.round(ms), at: Math.round(t0) }); if (slowJobs.length > SLOW_KEEP) slowJobs.shift(); }
    }
  }
  let stallBeat = performance.now(), stallShown = !document.hidden, stallSent = 0;
  const STALL_NOTES_MAX = 40; // per run of the app
  setInterval(() => {
    const now = performance.now(), gap = now - stallBeat - 1000, wasShown = stallShown;
    stallBeat = now; stallShown = !document.hidden;
    // a hidden or just-shown window has its timers slowed by the browser: that is not a pause
    if (gap < STALL_MS || !wasShown || !stallShown || stallSent >= STALL_NOTES_MAX || !api || !api.pageStall) return;
    stallSent++;
    const recent = slowJobs.filter((j) => now - j.at < gap + 3000).map((j) => `${j.label} ${j.ms} ms`).join(', ') || 'none timed';
    const mem = performance.memory ? ` js heap ${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB;` : '';
    api.pageStall(`page paused ${(gap / 1000).toFixed(1)} s in ${state.mode};${mem} slow jobs: ${recent}; items ${state.events.length} events, ${state.notes.length} notes, ${state.library.items.length} library, ${state.life.posts.length} life`).catch(() => {});
  }, 1000);

  // quiet: a save the app makes by itself (a fresh forecast, fetched topics, the newest mail
  // seen). It is written to disk as usual but is not an undo step, so it skips the copy of all
  // the data that undo takes (three passes over everything: with a large workspace that was a
  // visible pause every time something refreshed in the background, 2.9 test 4).
  // place: only where you are has changed (the section, the view, the day). No undo step, what was
  // worked out from the data still holds, and the write waits until the new page has settled: all of
  // it at once, in the middle of the page sliding in, was a stutter (3.6).
  function save(opts) {
    if (readOnly) return;
    if (PANE) return paneSave(opts); // a part of a split view: the host saves
    if (opts && opts.place) {
      if (!saveTimer) saveTimer = setTimeout(() => { saveTimer = 0; writeData(); }, PLACE_DELAY);
      splitPush(opts.from);
      return;
    }
    if (!(opts && opts.quiet)) scheduleHistory();
    dataVersion++;
    memo.clear();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = 0; writeData(); }, SAVE_DELAY);
    splitPush(opts && opts.from); // the parts of a split view follow
    lockAfterSave(); // the workspace lock keeps the coming reminders readable (47-lock.js)
  }
  // Writes any change still waiting for the timer, now. Used before a backup or restore.
  async function flushSave() {
    if (PANE) return paneAsk('flushSave');
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveTimer = 0;
    await writeData();
  }

  const snapshotData = () => ({ events: state.events, categories: state.categories, workspaces: state.workspaces, pages: state.pages, notes: state.notes, links: state.links, alarms: state.alarms, reminders: state.reminders, strokes: state.strokes, flash: state.flash, desktop: state.desktop, sheets: state.sheets, seqRuns: state.seqRuns, lab: state.lab, habits: state.habits, templates: state.templates, folios: state.folios, library: state.library, life: state.life });
  const snapshot = () => JSON.stringify(snapshotData());
  // the media folder's files still in use: kept when the folder is tidied at start-up. Anything
  // that keeps a file in the media folder must be listed here, or the file goes on the next start.
  function mediaInUse(prefs) {
    // on the notes space, or attached to an event, task or card
    const used = state.notes.filter((n) => n.kind && n.kind !== 'youtube' && n.src).map((n) => n.src);
    for (const ev of state.events) for (const a of ev.attach || []) if (a && a.file) used.push(a.file);
    for (const p of state.life.posts) for (const a of p.attach || []) if (a && a.file) used.push(a.file);
    for (const p of state.folios) { if (p.cover) used.push(p.cover); for (const x of p.items) for (const m of x.media) used.push(m.file); }
    const dbg = prefs && prefs.deskBg;
    if (dbg && typeof dbg.file === 'string') used.push(dbg.file);
    // flashcard pictures and a VRM character (2.7 test 2)
    for (const c of state.flash.cards) for (const k of ['frontImg', 'backImg']) if (typeof c[k] === 'string') used.push(c[k]);
    const pp = prefs && prefs.pet;
    if (pp && typeof pp.vrm === 'string') used.push(pp.vrm);
    return used;
  }
  function undoable(msg, before) {
    toast(msg, { label: 'Undo', fn: () => undo() });
  }


  // ---------- keeping your place across a redraw ----------
  // Most of the app redraws a whole page when something on it changes (ticking a box in Sequence ID,
  // picking a chip, switching a widget on). The new page is built from scratch, so until 2.7 test 7
  // every scrollbar jumped back to the top and whatever you had just pressed lost focus. keepPlace()
  // notes where each scrolled box was and which control had focus, runs the redraw, and puts both
  // back. It matches an element to its replacement by a key: its id, its data-key/data-value (chips
  // and ticks carry those), or its tag, first class name and position among its siblings.
  function placeKey(node, root) {
    const parts = [];
    for (let n = node; n && n !== root && n.nodeType === 1; n = n.parentElement) {
      if (n.id) { parts.push(`#${n.id}`); break; }
      if (n.dataset && n.dataset.key) { parts.push(`k:${n.dataset.key}=${n.dataset.value || ''}`); continue; }
      const i = n.parentElement ? [...n.parentElement.children].indexOf(n) : 0;
      parts.push(`${n.tagName}.${String(n.className || '').split(' ')[0]}:${i}`);
    }
    return parts.reverse().join('>');
  }
  const PLACE_TEXT = new Set(['INPUT', 'TEXTAREA']);
  function keepPlace(redraw, root = document.body) {
    if (!root || typeof redraw !== 'function') return redraw ? redraw() : undefined;
    // the page of another section is on its way out (renderNow): nothing of it is to be kept, and
    // looking through it would make the browser lay it out once more
    if (keepPlace.fresh && root.id === 'view') { keepPlace.fresh = false; return redraw(); }
    const scrolled = [];
    for (const n of root.querySelectorAll('*')) {
      if (n.scrollTop > 0 || n.scrollLeft > 0) scrolled.push([placeKey(n, root), n.scrollTop, n.scrollLeft]);
    }
    const active = document.activeElement;
    const focus = active && active !== document.body && root.contains(active)
      ? { key: placeKey(active, root), start: PLACE_TEXT.has(active.tagName) ? active.selectionStart : null, end: PLACE_TEXT.has(active.tagName) ? active.selectionEnd : null }
      : null;
    const out = redraw();
    if (!scrolled.length && !focus) return out;
    const byKey = new Map();
    for (const n of root.querySelectorAll('*')) {
      const k = placeKey(n, root);
      if (!byKey.has(k)) byKey.set(k, n);
    }
    for (const [key, top, left] of scrolled) {
      const n = byKey.get(key);
      if (!n) continue;
      if (top) n.scrollTop = top;
      if (left) n.scrollLeft = left;
    }
    // focus goes back only if the redraw left it nowhere (a dialog or a new field keeps it)
    if (focus && (document.activeElement === document.body || document.activeElement === null)) {
      const n = byKey.get(focus.key);
      if (n && typeof n.focus === 'function') {
        n.focus({ preventScroll: true });
        if (focus.start != null && PLACE_TEXT.has(n.tagName)) { try { n.setSelectionRange(focus.start, focus.end); } catch { /* not a field that has a selection */ } }
      }
    }
    return out;
  }
