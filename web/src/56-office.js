  // ---------- Office (3.7.3): Word documents, PowerPoint decks and Excel workbooks, written and changed in Helium ----------
  // The files are ordinary .docx, .pptx and .xlsx files of the Library, so they also open from there. Each open
  // one has a page of its own (web/office.html in a frame, with the editor inside), so its keys, styles
  // and memory stay apart from Helium's, and closing it lets all of it go. A frame cannot be moved
  // without starting again, so the frames live in #office-frames (in #office-host), laid over the page while Office is shown.
  // Saving is by itself: shortly after you stop, and while you go on in the first short pause after five seconds,
  // but never later than ten: a save in the middle of a word would be felt (3.7.4)
  // (src-tauri/src/office.rs writes the file in one step, and says no when another program changed it).
  // Ownership: ofUI.open holds the sessions; ofClose ends one: timers, then the editor, then the frame.
  const OF_WORD = ['docx', 'dotx', 'docm'], OF_DECK = ['pptx', 'potx', 'pptm'], OF_BOOK = ['xlsx', 'xltx', 'xlsm', 'xls']; // .xls is made into an .xlsx first (ofOldBook)
  const OF_KINDS = { word: ['Document', 'Documents'], slides: ['Presentation', 'Presentations'], cells: ['Spreadsheet', 'Spreadsheets'] };
  const OF_MAX_OPEN = 4, OF_QUIET_MS = 1500, OF_LATEST_MS = 5000, OF_PAUSE_MS = 350, OF_MOST_MS = 10000, OF_NOTE_MS = 20000, OF_RETRY_MS = 15000, OF_READY_MS = 30000, OF_SPARE_MS = 120000, OF_SPARE_WAIT_MS = 400;
  const ofUI = { id: null, open: new Map(), q: '', kind: 'all', use: 0, missing: new Set(), note: 0, spare: null };
  const ofKind = (it) => { const x = String((it && it.ext) || '').toLowerCase(); return it && !it.written && it.file ? (OF_WORD.includes(x) ? 'word' : OF_DECK.includes(x) ? 'slides' : OF_BOOK.includes(x) ? 'cells' : '') : ''; };
  const ofItems = () => LIB().items.filter((it) => ofKind(it) && !(PV.on && it.hide));
  const ofNow = () => ofUI.open.get(ofUI.id) || null;
  const ofBtn = (cls, label, tip, fn) => { const b = el('button', cls, label); b.type = 'button'; if (tip) { b.title = tip; if (label.length < 3) b.setAttribute('aria-label', tip); } if (fn) b.onclick = fn; return b; };
  const ofName = (it) => `${String(it.title || 'Untitled').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Untitled'}`;
  const ofSay = (e) => String((e && e.message) || e || 'Something went wrong.').replace(/^Error: /, '');
  const ofLink = (u) => api.openExternal(u).catch(() => toast('Could not open the link.'));
  const OF_ICON = {
    word: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 11h6M9 14h6M9 17h4"/>', slides: '<rect x="3" y="5" width="18" height="12" rx="1.5"/><path d="M8 21h8M12 17v4M7 13l3-3 2 2 4-4"/>', cells: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9.500h18M3 14.700h18M9 4v16M15 4v16"/>',
  };
  function ofIcon(kind, cls = 'of-ic') { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', `${cls} ${kind}`); s.setAttribute('aria-hidden', 'true'); s.innerHTML = OF_ICON[kind]; return s; } // fixed shapes, nothing of yours

  // ----- the section -----
  function renderOffice() {
    for (const s of [...ofUI.open.values()]) { const it = libItem(s.id); if (!it) ofClose(s, { drop: true }); else if (pvItemHidden(it, 'body') && ofUI.id === s.id) ofUI.id = null; }
    const s = ofNow(), view = $('#view'), it = s && libItem(s.id);
    document.title = `${it ? `${pvItem(it, it.title)} — ` : ''}Office — Helium Workspace`;
    document.body.classList.toggle('of-open', !!s);
    ofTabs();
    ofHost();
    if (s) { if (view.childElementCount) view.replaceChildren(); return; }
    ofSide(); view.replaceChildren(ofHome());
    const next = ofItems().filter((x) => !x.template && !ofUI.open.has(x.id)).sort((a, b) => String(b.opened || '').localeCompare(String(a.opened || '')))[0]; if (next) setTimeout(() => { if (state.mode === 'office' && !ofNow() && !ofUI.spare) ofSpare(ofKind(next)); }, OF_SPARE_WAIT_MS);
  }
  /** Which frame is seen. Called from renderPage too, so that leaving the section puts them away. */
  function ofHost() {
    const host = $('#office-host'); if (!host) return;
    const s = state.mode === 'office' ? ofNow() : null;
    host.hidden = !s; if (state.mode !== 'office') { document.body.classList.remove('of-open'); ofSpareGone(); }
    if (!s && document.body.classList.contains('of-focus')) ofFocus(false);
    wallRun(); // the moving background rests under an open file (76-looks.js), and goes on after it
    for (const x of ofUI.open.values()) x.box.hidden = x !== s;
  }
  async function ofLeave() { for (const s of [...ofUI.open.values()]) if (s.dirty) await ofSave(s); ofNoted(); }

  function ofTabs() {
    const bar = $('#office-tabs'); if (!bar) return;
    const home = ofBtn('of-tab', '‹ All files', 'Everything in Office. What is open here stays open', () => ofGo(null));
    bar.replaceChildren(home);
    for (const s of ofUI.open.values()) {
      const it = libItem(s.id); if (!it) continue;
      const on = s.id === ofUI.id, t = el('span', `of-tab${on ? ' on' : ''}`), b = ofBtn('of-tabname', '', '', () => ofOpen(s.id));
      b.append(ofIcon(s.kind), el('span', null, pvItem(it, it.title))); b.title = PV.on ? '' : it.title; if (on) b.setAttribute('aria-current', 'true');
      const said = el('i', `of-state ${s.state}`); said.title = OF_STATE[s.state] || ''; said.setAttribute('role', 'img'); said.setAttribute('aria-label', said.title);
      t.append(b, said, ofBtn('of-tabx', '✕', `Close “${pvItem(it, it.title)}”`, (e) => { e.stopPropagation(); ofClose(s); }));
      t.onauxclick = (e) => { if (e.button === 1) ofClose(s); }; t.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, ofMenu(it)); };
      bar.append(t);
    }
    const tools = $('#office-tools'), s = ofNow(); tools.replaceChildren(); if (!s || s.state === 'opening') return;
    const it = libItem(s.id); tools.append(...ofMoreButtons(s));
    if (s.kind === 'slides') tools.append(ofBtn('btn primary', 'Present', 'Show the slides full screen (F5)', () => ofPresent(s)), ofBtn('btn ghost', 'Presenter view', 'Slides on the other screen; notes, the next slide and the clock on this one (Alt+F5)', () => ofPresenter(s)));
    if (s.kind !== 'cells') tools.append(ofBtn('btn ghost', 'PDF', 'Save it as a PDF', () => ofPdf(s)));
    tools.append(ofBtn('btn ghost', 'Print', 'Print it (Ctrl+P)', () => ofPrint(s)), ofBtn('btn ghost', '⋯', 'More', (e) => { const r = e.currentTarget.getBoundingClientRect(); showMenu(r.left, r.bottom + 4, ofMenu(it)); }));
  }
  const OF_STATE = { opening: 'Opening', clean: 'Saved', changed: 'Not saved yet', saving: 'Saving', failed: 'Not saved', conflict: 'Changed by another program' };
  function ofMark(s, st) { if (s.state === st) return; s.state = st; const it = libItem(s.id); if (st === 'clean' && s.ed && s.kind !== 'slides') s.ed.markClean(); if (it && state.mode === 'office') ofTabs(); }

  // ----- the page with every file -----
  const OF_WORDS = [
    ['blank', 'Blank document', 'clean'], ['report', 'Lab report', 'science'], ['essay', 'Essay', 'essay'], ['paper', 'Paper in two columns', 'science'], ['cv', 'CV', 'resume'], ['letter', 'Letter', 'clean'], ['minutes', 'Meeting notes', 'warm'],
  ];
  const OF_BOOKS = [['blank', 'Blank spreadsheet'], ['results', 'Results with mean and SD'], ['budget', 'Budget'], ['marks', 'Marks and weights'], ['tracker', 'To do and deadlines']];
  function ofHome() {
    const w = el('div', 'of-home'), top = el('div', 'of-new');
    const pick = (kind, id, label, look) => {
      const b = ofBtn(`of-pick ${kind}`, '', kind === 'slides' ? `New presentation in the look “${label}”` : `New: ${label.toLowerCase()}`, () => ofNew(kind, id)); b.dataset.new = id; b.onpointerenter = b.onfocus = () => ofSpare(kind);
      const p = el('span', `of-sheet ${look || ''}`); if (kind === 'slides') { const t = Ooxml.THEMES[id]; p.style.background = `#${t.lt1}`; p.style.color = `#${t.dk1}`; p.style.setProperty('--a', `#${t.accents[0]}`); p.append(el('b', null, 'Aa')); } else if (kind === 'cells') for (let i = 0; i < 20; i++) p.append(el('i', id !== 'blank' && (i < 4 || i % 4 === 0) ? 'on' : null)); else for (let i = 0; i < 6; i++) p.append(el('i'));
      b.append(p, el('span', null, label)); return b;
    };
    const words = el('div', 'of-row'), decks = el('div', 'of-row'), books = el('div', 'of-row');
    for (const [id, label, look] of OF_WORDS) words.append(pick('word', id, label, look));
    for (const [id, t] of Object.entries(Ooxml.THEMES)) decks.append(pick('slides', id, t.label));
    for (const [id, label] of OF_BOOKS) books.append(pick('cells', id, label));
    top.append(...ofTemplates()); top.append(el('h3', 'lib-h', 'New document'), words, el('h3', 'lib-h', 'New presentation'), decks, el('h3', 'lib-h', 'New spreadsheet'), books); w.append(top);
    const bar = el('div', 'lib-bar of-bar'), q = el('input', 'plain-input'); q.type = 'search'; q.placeholder = 'Find a file by its name, or by words inside it'; q.setAttribute('aria-label', q.placeholder); q.value = ofUI.q; q.oninput = () => { ofUI.q = q.value; ofInside(q.value, list); list(); };
    const add = ofBtn('btn ghost', 'Open a file…', 'Put Word, PowerPoint and Excel files of this computer in the Library, and open them here', async () => { const before = new Set(LIB().items.map((x) => x.id)); await importLibrary(); const got = LIB().items.filter((x) => !before.has(x.id) && ofKind(x)); if (got.length) ofOpen(got[0].id); });
    bar.append(q, add); w.append(bar);
    const box = el('div', 'of-files'); w.append(box);
    function list() {
      const ask = ofUI.q.trim().toLowerCase(), inside = ofUI.inside && ofUI.inside.q === ofUI.q.trim() ? ofUI.inside.hits : new Map(), all = ofItems().filter((it) => (!it.template || ask) && (ofUI.kind === 'all' || ofKind(it) === ofUI.kind) && (!ask || (!pvItemHidden(it) && (String(it.title).toLowerCase().includes(ask) || inside.has(it.file))))).sort((a, b) => String(b.opened || b.updated || b.added || '').localeCompare(String(a.opened || a.updated || a.added || '')));
      box.replaceChildren();
      if (!all.length) { box.append(el('p', 'set-hint', ask ? 'No file with that name or those words.' : 'Nothing here yet. Start a new one above, open a file, or drop a Word, PowerPoint or Excel file anywhere in Helium. They are ordinary .docx, .pptx and .xlsx files: anyone can open what you send.')); return; }
      for (const it of all) {
        const b = ofBtn('of-file', '', '', () => ofOpen(it.id)), t = el('span', 'of-ftext'); b.dataset.office = it.id;
        t.append(el('b', null, pvItem(it, it.title)), el('small', null, `${OF_KINDS[ofKind(it)][0]} · ${ofWhen(it)} · ${fmtSize(it.size || 0)}`)); const hit = ask && inside.get(it.file); if (hit && hit.snippet && !pvItemHidden(it)) t.append(el('small', 'of-hit', hit.snippet));
        b.append(ofIcon(ofKind(it)), t); b.onpointerenter = b.onfocus = () => { if (!ofUI.open.has(it.id)) ofSpare(ofKind(it)); }; if (ofUI.open.has(it.id)) b.append(el('em', null, 'open')); b.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, ofMenu(it)); }; box.append(b);
      }
    }
    list(); return w;
  }
  const ofWhen = (it) => { const d = new Date(it.updated || it.added || Date.now()); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
  function ofSide() {
    const side = $('#side-office'); if (!side) return; side.replaceChildren(el('h3', 'lib-h', 'Office'));
    const all = ofItems(), n = (k) => all.filter((it) => k === 'all' || ofKind(it) === k).length;
    for (const [k, label] of [['all', 'Everything'], ...Object.entries(OF_KINDS).map(([k, x]) => [k, x[1]])]) { const b = ofBtn(`lib-shelf${ofUI.kind === k ? ' active' : ''}`, '', '', () => { ofUI.kind = k; render(); }); if (ofUI.kind === k) b.setAttribute('aria-current', 'true'); b.append(el('span', 'name', label), el('span', 'count', n(k) || '')); side.append(b); }
    side.append(el('p', 'set-hint', 'Saved by itself in your Library’s folder. Works without internet.'));
  }
  function ofMenu(it) {
    const s = ofUI.open.get(it.id), kind = ofKind(it), hidden = pvItemHidden(it);
    return [!s && { label: 'Open', fn: () => ofOpen(it.id) }, !hidden && { label: 'Rename…', fn: () => askName({ heading: 'Rename', name: it.title, maxLength: 160, onSave: (n) => { it.title = n; save(); if (s && s.ed && s.ed.setName) s.ed.setName(`${ofName(it)}.${it.ext}`); render(); } }) },
      !hidden && { label: 'Make a copy', fn: () => ofCopy(it) }, !hidden && ofTemplateRow(it), pvSensitiveRow([it], render), null,
      { label: { word: 'Make slides of it…', slides: 'Make a handout of it', cells: 'Put this sheet in Helium’s Sheets' }[kind], fn: () => ({ word: ofToSlides, slides: ofToHandout, cells: ofToSheets })[kind](it) },
      { label: 'Save a copy outside Helium…', fn: () => ofExport(it) }, kind !== 'cells' && { label: 'Save as PDF…', fn: () => ofWith(it, ofPdf) }, { label: 'Print…', fn: () => ofWith(it, ofPrint) }, null,
      it.kept && { label: 'Back to the file as it came…', fn: () => ofOriginal(it) }, { label: 'Show in the Library', fn: () => { if (s) ofSave(s); libUI.tab = 'shelves'; libUI.shelf = 'all'; libUI.open = null; setMode('library'); } },
      { label: 'Open in its usual program', fn: async () => { if (s) await ofClose(s); api.libraryOpen(it.file).catch((e) => toast(`Could not open it: ${ofSay(e)}`)); } }, null,
      { label: 'Delete', danger: true, fn: async () => { if (s) await ofClose(s); deleteLibrary([it.id]); if (state.mode === 'office') render(); } }];
  }

  // ----- a frame made ready -----
  // Most of the time it takes to open a small file goes into reading the editor's program. One empty frame reads it
  // while the list of files is looked at, for the kind the pointer is on, and the next file opens in it. It holds
  // nothing of anybody's, and goes away when it was not needed for a while (3.8.1).
  function ofFrame() {
    const box = el('div', 'of-doc'), f = el('iframe', 'of-frame'); f.src = 'office.html'; f.allow = 'fullscreen; clipboard-read; clipboard-write'; box.append(f);
    const up = new Promise((ok, bad) => { f.onload = ok; f.onerror = () => bad(new Error('The editor did not start.')); }).then(async () => {
      for (let t = 0; f.contentWindow && !f.contentWindow.Office; t += 15) { if (t > OF_READY_MS) throw new Error('The editor did not start.'); await new Promise((r) => setTimeout(r, 15)); }
      if (!f.contentWindow) throw new Error('The editor did not start.'); return f.contentWindow;
    });
    up.catch(() => {}); $('#office-frames').append(box); return { box, frame: f, up, kinds: new Set() };
  }
  const ofReads = (x, kind) => { if (x.kinds.has(kind)) return; x.kinds.add(kind); x.up.then((w) => w.Office.ready(kind)).catch(() => x.kinds.delete(kind)); };
  function ofSpare(kind) {
    if (!kind || !api || !api.officeRead || state.mode !== 'office' || ofUI.open.size >= OF_MAX_OPEN) return;
    let x = ofUI.spare; if (!x) { x = ofUI.spare = ofFrame(); x.box.hidden = true; x.box.classList.add('of-spare'); x.frame.tabIndex = -1; x.frame.title = 'Office'; }
    clearTimeout(x.timer); x.timer = setTimeout(ofSpareGone, OF_SPARE_MS); ofReads(x, kind);
  }
  function ofSpareGone() { const x = ofUI.spare; if (!x) return; ofUI.spare = null; clearTimeout(x.timer); x.box.remove(); }
  /** The frame the next file opens in. */
  function ofTakeFrame(kind) { const x = ofUI.spare || ofFrame(); ofUI.spare = null; clearTimeout(x.timer); x.box.hidden = false; x.box.classList.remove('of-spare'); x.frame.removeAttribute('tabindex'); ofReads(x, kind); return x; }

  // ----- opening -----
  /** Opens a file of the Library here (from anywhere in Helium). Resolves with its session, or null. */
  async function ofOpen(id) {
    const it = libItem(id); if (!it || !ofKind(it)) return null;
    if (!api || !api.officeRead) { toast('Office needs the desktop app.'); return null; }
    if (pvItemHidden(it, 'body')) { toast('That is hidden while Private is on.', undefined, { safe: true }); return null; }
    if (it.ext === 'xls') return ofOldBook(it);
    const last = ofNow(); if (last && last.id !== id) ofSave(last); if (!last) nar('office');
    let s = ofUI.open.get(id);
    if (!s) {
      if (ofUI.open.size >= OF_MAX_OPEN) await ofClose([...ofUI.open.values()].sort((a, b) => a.use - b.use)[0], { stay: true }); // the one not looked at for longest
      const { box, frame, up } = ofTakeFrame(ofKind(it)), wait = el('p', 'of-wait', 'Opening…'); wait.setAttribute('role', 'status'); box.append(wait);
      s = { id, kind: ofKind(it), box, frame, up, ed: null, base: '', dirty: false, rev: 0, since: 0, last: 0, timer: 0, poll: 0, saving: null, state: 'opening', use: 0, closed: false };
      ofUI.open.set(id, s); s.ready = ofStart(s, it);
    }
    s.use = ++ofUI.use; ofUI.id = id;
    if (state.mode !== 'office') setMode('office'); else render();
    return (await s.ready) ? s : null;
  }
  /** A workbook of before 2007 is made into an .xlsx once, beside it; from then on that one opens. */
  async function ofOldBook(it) {
    const now = it.modern && libItem(it.modern); if (now) return ofOpen(now.id);
    toast('This is an Excel file of before 2007. Making an .xlsx of it…');
    const f = el('iframe'); f.hidden = true; f.src = 'office.html';
    try {
      const { bytes } = await api.officeRead(it.file, false);
      await new Promise((ok, bad) => { f.onload = ok; f.onerror = () => bad(new Error('The editor did not start.')); document.body.append(f); });
      for (let t = 0; !f.contentWindow.Office; t += 30) { if (t > OF_READY_MS) throw new Error('The editor did not start.'); await new Promise((r) => setTimeout(r, 30)); }
      const made = await ofAdd(it.title, 'xlsx', await f.contentWindow.Office.modern(bytes), { open: false }); if (!made) return null;
      it.modern = made.id; save(); return await ofOpen(made.id);
    } catch (e) { const why = ofSay(e); toast(`Could not open it: ${why.length > 160 ? 'the file is damaged.' : why}`); return null; } finally { f.remove(); }
  }
  async function ofStart(s, it) {
    try {
      const f = s.frame; f.title = `“${it.title}”`;
      const [{ print, bytes }, w] = await Promise.all([api.officeRead(it.file, false), s.up]); if (s.closed) return false;
      s.base = print;
      ofWire(s, w); ofLook(s); await ofIconsReady(); if (s.closed) return false;
      s.ed = await w.Office.open(s.kind, bytes, {
        name: `${ofName(it)}.${it.ext}`, author: state.settings.officeName || 'You', dark: ofDark(), addIns: ofRibbon(s),
        onChange: () => ofTouched(s), onPresent: (on) => { if (!on && s.shown) { s.shown(); s.shown = null; } }, onDirty: (d) => { if (d) ofTouched(s); }, onError: (e) => { console.warn('office', e); }, onFileCommand: (e) => ofFileCommand(s, e), print: (html) => ofPrintPages(html),
      });
      if (s.closed) { s.ed.destroy(); return false; }
      s.box.querySelector('.of-wait').remove(); if (document.body.classList.contains('of-focus') && s.ed.calm) s.ed.calm(true); if (it.place && s.ed.backTo) await Promise.resolve(s.ed.backTo(it.place)).catch((e) => console.warn('office place', e)); if (s.closed) return false; s.rev = s.kind === 'slides' ? s.ed.revision() : 0; s.dirty = false;
      it.opened = new Date().toISOString(); save({ quiet: true });
      if (s.kind === 'slides') s.poll = setInterval(() => { if (s.ed.revision() !== s.rev) { s.rev = s.ed.revision(); if (s.ed.isDirty()) ofTouched(s); } }, 1000); // it tells only of the first change
      ofMark(s, 'clean'); if (s.kind === 'word') ofFontsMissing(s, it);
      return true;
    } catch (e) {
      if (s.closed) return false;
      const why = ofSay(e), box = el('div', 'of-bad'); box.append(ofIcon(s.kind), el('h2', null, 'This file could not be opened'), el('p', null, why.length > 220 ? 'It is damaged, or it is not a Word, PowerPoint or Excel file.' : why));
      const row = el('div', 'modal-foot'); row.append(ofBtn('btn ghost', 'Try its usual program', '', () => api.libraryOpen(it.file).catch(() => {})), ofBtn('btn primary', 'Close', '', () => ofClose(s, { drop: true }))); box.append(row);
      s.box.replaceChildren(box); s.frame = null; s.ed = null; s.state = 'failed'; if (state.mode === 'office') ofTabs();
      return false;
    }
  }
  const ofDark = () => !document.body.classList.contains('light');
  function ofLook(s) {
    const w = s.frame && s.frame.contentWindow; if (!w || !w.Office) return;
    const c = getComputedStyle(document.body); w.Office.look(ofDark() ? 'dark' : 'light', c.getPropertyValue('--accent').trim(), c.getPropertyValue('--accent-ink').trim(), calmMotion());
    if (s.ed && s.ed.setDark) s.ed.setDark(ofDark());
  }
  const ofLooks = () => { for (const s of ofUI.open.values()) ofLook(s); };
  /** What the frame's page has to tell Helium: that someone is here, Helium's own keys, and files to save. */
  const OF_DROP = /\.(docx|dotx|docm|pptx|potx|pptm|xlsx|xltx|xlsm|xls)$/i;
  function ofWire(s, w) {
    const here = () => { lockUI.last = Date.now(); closeMenu(); };
    for (const t of ['pointerdown', 'keydown', 'wheel']) w.addEventListener(t, () => { s.last = Date.now(); if (t === 'keydown') narUI.key = s.last; here(); }, { capture: true, passive: true });
    w.addEventListener('pointermove', (e) => { if (e.buttons) s.last = Date.now(); }, { capture: true, passive: true });
    w.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      const own = mod && !e.altKey && !e.shiftKey && k === 's' ? () => ofSave(s).then((ok) => ok && toast('Saved.')) : mod && !e.shiftKey && !e.altKey && k === 'w' ? () => ofClose(s) : mod && !e.shiftKey && !e.altKey && k === 'p' ? () => ofPrint(s)
        : mod && e.shiftKey && !e.altKey && k === 'p' ? () => openPalette(true) : mod && e.shiftKey && !e.altKey && k === 'l' ? () => lockNowAction() : mod && e.altKey && !e.shiftKey && k === 'c' && s.kind === 'word' ? () => ofCite(s)
          : mod && e.altKey && !e.shiftKey && k === 'f' ? () => ofFocus() : mod && e.altKey && !e.shiftKey && e.code === 'Space' ? () => ofAloud(s) : e.altKey && !mod && !e.shiftKey && e.code === 'Backquote' && s.kind === 'word' ? () => ofDictate(s) : e.key === 'F11' ? () => api.toggleFullscreen() : e.key === 'F5' && s.kind === 'slides' && !mod && !e.shiftKey ? () => (e.altKey ? ofPresenter(s) : ofPresent(s)) : null;
      if (own) { e.preventDefault(); e.stopImmediatePropagation(); own(); }
    }, true);
    // Word, PowerPoint and Excel files dropped on an open one are opened beside it; pictures are the editor's. What nobody
    // takes stops here: otherwise the web view would show the file in place of the document.
    const office = (e) => hasFiles(e) && [...e.dataTransfer.files].some((f) => OF_DROP.test(f.name));
    w.addEventListener('drop', (e) => { if (!office(e)) return; e.preventDefault(); e.stopImmediatePropagation(); const { files, folders } = droppedFiles(e); dropToLibrary(files, { folders }); }, true);
    for (const t of ['dragover', 'drop']) w.addEventListener(t, (e) => { if (hasFiles(e) && !e.defaultPrevented) e.preventDefault(); });
    // a file the editor makes (a picture of a slide, a video, a PDF) is saved the way Helium saves: with a window that asks where
    const click = w.HTMLAnchorElement.prototype.click;
    w.HTMLAnchorElement.prototype.click = function () {
      if (!this.hasAttribute('download') || !/^(blob|data):/.test(this.href)) { if (/^https?:/i.test(this.href)) { ofLink(this.href); return undefined; } return click.call(this); }
      const name = this.download || 'File', href = this.href;
      return void w.fetch(href).then((r) => r.blob()).then((b) => ofSaveOut(name, b)).catch((e) => toast(`Could not save it: ${ofSay(e)}`));
    };
    w.open = (url, name) => {
      if (name !== 'pptx-viewer-audience') { if (/^https?:/i.test(String(url))) ofLink(String(url)); return null; }
      // the slides on another screen: a window made by Rust, which this stands in for
      const win = { closed: false, focus() {}, moveTo() {}, resizeTo() {}, close() { if (win.closed) return; win.closed = true; api.officeShowEnd().catch(() => {}); }, location: { replace: (u) => { const at = String(u).split('#')[1] || ''; api.officeShow(at).catch((e) => { win.closed = true; toast(`The second screen could not be used: ${ofSay(e)}`); }); } } };
      ofUI.second = win; return win;
    };
    w.document.addEventListener('click', (e) => { const a = e.composedPath().find((n) => n.tagName === 'A' && n.href); if (a && /^https?:/i.test(a.href) && !a.hasAttribute('download')) { e.preventDefault(); ofLink(a.href); } });
    w.document.addEventListener('fullscreenchange', () => { document.body.classList.toggle('of-show', !!w.document.fullscreenElement); });
  }
  function ofFileCommand(s, e) {
    const c = e.detail && e.detail.command, it = libItem(s.id);
    const own = { new: () => ofGo(null), open: () => ofGo(null), save: () => ofSave(s), saveAs: () => ofExport(it), print: () => ofPrint(s), close: () => ofClose(s), share: () => ofExport(it) }[c];
    if (own) { e.preventDefault(); own(); } else if (c === 'openMergedDocument' || c === 'openComparedDocument') { e.preventDefault(); ofAdd(`${it.title} (${c === 'openMergedDocument' ? 'merged' : 'compared'})`, 'docx', e.detail.bytes); }
  }
  const ofGo = (id) => { ofLeave(); ofUI.id = id; render(); };

  // ----- saving -----
  function ofTouched(s) {
    if (s.closed || !s.ed) return;
    s.dirty = true; if (!s.since) s.since = Date.now();
    if (s.state !== 'saving' && s.state !== 'conflict') ofMark(s, 'changed');
    clearTimeout(s.timer); s.timer = setTimeout(() => ofDue(s), Math.max(50, Math.min(OF_QUIET_MS, s.since + OF_LATEST_MS - Date.now())));
  }
  /** Time to save, but not between two keys or in the middle of a drag, as long as that can wait. */
  function ofDue(s) {
    const now = Date.now(), quiet = now - s.last;
    if (quiet < OF_PAUSE_MS && s.since && now - s.since < OF_MOST_MS) s.timer = setTimeout(() => ofDue(s), OF_PAUSE_MS - quiet); else ofSave(s);
  }
  /** Helium's own list keeps each file's size and date. Writing it means writing all of Helium's data, so not after every save of a file: a little later, and at once when the file is put away. */
  function ofNote() { if (!ofUI.note) ofUI.note = setTimeout(ofNoted, OF_NOTE_MS); }
  function ofNoted() { if (!ofUI.note) return; clearTimeout(ofUI.note); ofUI.note = 0; save({ quiet: true }); }
  /** Writes the file if something changed. One at a time; resolves true when what is on the disk is up to date. */
  function ofSave(s, { mine = false } = {}) {
    if (!s || !s.ed) return Promise.resolve(true);
    if (s.saving) return s.saving.then(() => (s.dirty && !s.closed ? ofSave(s) : !s.dirty));
    if (!s.dirty || (s.state === 'conflict' && !mine)) return Promise.resolve(!s.dirty);
    clearTimeout(s.timer); s.timer = 0;
    return (s.saving = (async () => {
      const it = libItem(s.id); if (!it) return false;
      ofMark(s, 'saving'); s.dirty = false; s.since = 0;
      try {
        let bytes, done = () => {}; if (s.kind !== 'slides') bytes = await s.ed.save(); else { const r = await s.ed.save(); bytes = r.bytes; done = r.done; }
        const r = await api.officeWrite(it.file, mine ? '' : s.base, !it.made, bytes);
        const first = !it.made && !it.kept; s.base = r.print; it.size = r.size; it.updated = new Date().toISOString(); if (!it.made) it.kept = true; done(); if (s.kind === 'slides') s.rev = s.ed.revision(); if (first) save({ quiet: true }); else ofNote();
        ofMark(s, s.dirty ? 'changed' : 'clean'); return true;
      } catch (e) {
        s.dirty = true; const why = ofSay(e);
        if (why === 'changed') { ofMark(s, 'conflict'); ofConflict(s); return false; }
        ofMark(s, 'failed'); if (why === 'gone') { s.base = ''; toast('The file was taken out of the Library folder. It is written again now.'); s.timer = setTimeout(() => ofSave(s), 200); return false; }
        if (s.told !== why) { s.told = why; toast(`“${it.title}” is not saved: ${why}`, { label: 'Try again', fn: () => ofSave(s) }); }
        s.timer = setTimeout(() => ofSave(s), OF_RETRY_MS); return false;
      } finally { s.saving = null; }
    })());
  }
  function ofConflict(s) {
    const it = libItem(s.id), { box, close } = shWindow('This file was changed by another program', 'of-ask');
    box.append(el('p', null, `“${it.title}” was saved by another program while you were writing in it here. Nothing is lost: choose what to keep.`));
    const foot = el('div', 'modal-foot'), go = (fn) => async () => { close(); try { await fn(); } catch (e) { toast(ofSay(e)); } };
    foot.append(ofBtn('btn ghost', 'Only the other one', 'What you wrote here since then goes', go(() => ofAgain(s))), ofBtn('btn ghost', 'Only mine', 'What the other program wrote goes', go(() => { s.state = 'changed'; return ofSave(s, { mine: true }); })),
      ofBtn('btn primary', 'Keep both', 'Yours becomes a second file', go(async () => { const b = s.kind !== 'slides' ? await s.ed.save() : (await s.ed.save()).bytes; await ofAdd(`${it.title} (mine)`, it.ext, b, { open: false }); await ofAgain(s); toast(`Yours is kept as “${it.title} (mine)”.`); })));
    box.append(foot);
  }
  /** Reads the file from the disk again, in a new frame. */
  async function ofAgain(s) { const id = s.id, on = ofUI.id === id; await ofClose(s, { drop: true, stay: true }); if (on) await ofOpen(id); }
  /** Another program may have saved a file that is open here: looked at when you come back to Helium. */
  async function ofLookAgain() {
    for (const s of [...ofUI.open.values()]) {
      const it = libItem(s.id); if (!it || s.state !== 'clean' || !s.ed) continue;
      try { const r = await api.officeLook(it.file); if (r.print !== s.base && s.state === 'clean' && !s.closed) { await ofAgain(s); toast(`“${it.title}” was changed by another program, and is shown as it is now.`); } } catch { /* gone, or in use: the next save says so */ }
    }
  }
  /** Ends one. drop: without saving. stay: without drawing the section again. */
  async function ofClose(s, { drop = false, stay = false } = {}) {
    if (!s || s.closed) return true;
    if (!drop && s.ed) {
      for (let i = 0; i < 3 && s.dirty && s.state !== 'conflict'; i++) await ofSave(s);
      if (s.dirty) { if (s.state !== 'conflict') toast('It is not closed, because it could not be saved.', { label: 'Close without saving', fn: () => ofClose(s, { drop: true }) }); else ofConflict(s); return false; }
    }
    ofPlace(s); if (ofUI.reading === s.id) { ofUI.reading = null; raStop(); }
    s.closed = true; clearTimeout(s.timer); clearInterval(s.poll); ofUI.open.delete(s.id);
    try { if (s.ed) s.ed.destroy(); } catch (e) { console.warn('office close', e); }
    s.box.remove(); s.ed = s.frame = null; ofNoted();
    if (ofUI.id === s.id) ofUI.id = null;
    if (!stay && state.mode === 'office') render();
    return true;
  }
  /** Everything saved and put away (locking Helium, closing it, a restore). */
  async function ofEnd() { ofSpareGone(); for (const s of [...ofUI.open.values()]) { await ofSave(s); await ofClose(s, { drop: true, stay: true }); } }

  // ----- new files, copies -----
  async function ofAdd(title, ext, bytes, { open = true, made = true } = {}) {
    if (!api || !api.librarySave) { toast('Office needs the desktop app.'); return null; }
    try {
      const got = [], f = await api.librarySave(new File([bytes], `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Untitled'}.${ext}`));
      addLibraryFiles([f], { added: got, shelfFor: () => (allShelves().includes('Documents') ? 'Documents' : allShelves()[0]) }); const it = got[0]; it.title = title; if (made) it.made = true; save();
      if (open) await ofOpen(it.id); else if (state.mode === 'office') render(); return it;
    } catch (e) { toast(`Could not make it: ${ofSay(e)}`); return null; }
  }
  const ofFree = (stem) => { const taken = new Set(LIB().items.map((x) => x.title)); if (!taken.has(stem)) return stem; let n = 2; while (taken.has(`${stem} ${n}`)) n++; return `${stem} ${n}`; };
  async function ofNew(kind, id) {
    const o = { author: state.settings.officeName || '', when: new Date().toISOString().slice(0, 19) + 'Z' };
    if (kind === 'slides') { const title = ofFree('Presentation'); return ofAdd(title, 'pptx', await Ooxml.pptx([{ layout: 'title', title: [], body: [] }], { ...o, theme: id, title })); }
    if (kind === 'cells') { const title = ofFree(id === 'blank' ? 'Spreadsheet' : OF_BOOKS.find((x) => x[0] === id)[1]); return ofAdd(title, 'xlsx', await Ooxml.xlsx(ofBookTemplate(id), { ...o, title })); }
    const t = OF_WORDS.find((x) => x[0] === id) || OF_WORDS[0], title = ofFree(id === 'blank' ? 'Document' : t[1]);
    return ofAdd(title, 'docx', await Ooxml.docx(ofTemplate(id), { ...o, look: t[2], title, columns: id === 'paper' ? 2 : 1, pageNumbers: !['cv', 'letter'].includes(id) }));
  }
  /** What a new workbook starts with: [{ name, rows, widths, foot }] (web/ooxml.js, xlsx). */
  function ofBookTemplate(id) {
    if (id === 'results') return [{ name: 'Results', widths: [22], rows: [['Condition', 'Replicate 1', 'Replicate 2', 'Replicate 3', 'Mean', 'SD', 'n'], ...['Control', 'Treated 1', 'Treated 2', 'Treated 3'].map((c, i) => [c, '', '', '', `=IF(G${i + 2}=0,"",AVERAGE(B${i + 2}:D${i + 2}))`, `=IF(G${i + 2}<2,"",STDEV(B${i + 2}:D${i + 2}))`, `=COUNT(B${i + 2}:D${i + 2})`])] }];
    if (id === 'budget') return [{ name: 'Budget', widths: [26, 14, 14, 14], foot: true, rows: [['What', 'Planned', 'Spent', 'Left'], ...['Rent', 'Food', 'Travel', 'Books', 'Going out', 'Other'].map((c, i) => [c, '', '', `=B${i + 2}-C${i + 2}`]), ['Total', '=SUM(B2:B7)', '=SUM(C2:C7)', '=SUM(D2:D7)']] }];
    if (id === 'marks') return [{ name: 'Marks', widths: [28, 14, 14, 16], foot: true, rows: [['Assessment', 'Mark (%)', 'Weight (%)', 'Counts for'], ...['Coursework 1', 'Coursework 2', 'Practical', 'Exam'].map((c, i) => [c, '', '', `=B${i + 2}*C${i + 2}/100`]), ['So far', '=IF(C6=0,"",D6/C6*100)', '=SUMIF(B2:B5,">=0",C2:C5)', '=SUM(D2:D5)']] }];
    if (id === 'tracker') return [{ name: 'To do', widths: [36, 16, 14, 14, 30], rows: [['What', 'For', 'By when', 'State', 'Notes'], ['', '', '', 'Not begun', '']] }];
    return [{ name: 'Sheet1', rows: [] }];
  }
  function ofTemplate(id) {
    const me = state.settings.officeName || 'Your name', R = (text, x) => [{ text, ...x }], h = (l, t) => ({ t: 'h', l, runs: R(t) }), p = (t, x = {}) => ({ t: 'p', runs: R(t), ...x }), li = (t, o) => ({ t: 'li', l: 0, o, runs: R(t) }), date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    if (id === 'report') return [h(0, 'Title of the experiment'), p(`${me} · ${date}`, { style: 'subtitle' }), h(1, 'Abstract'), p('What was asked, what was done, what was found, and what it means, in about 200 words.'), h(1, 'Introduction'), p('What is known already, with citations (Helium › Cite), and the question that is still open. End with the aim or the hypothesis.'), h(1, 'Methods'), p('What was done, in enough detail for someone else to do it again.'), h(1, 'Results'), p('What was seen, in words, with tables and graphs (Helium › Graph).'), { t: 'table', rows: [['Condition', 'Mean', 'SD', 'n'], ['Control', '', '', ''], ['Treated', '', '', '']].map((r) => r.map((c) => R(c))) }, p('Table 1. What the table shows, and how the numbers were worked out.', { style: 'caption' }), h(1, 'Discussion'), p('What the results mean, how they compare with other work, and what limits them.'), h(1, 'Conclusion'), p('')];
    if (id === 'essay') return [h(0, 'Title of the essay'), p(`${me} · Module · ${date}`, { style: 'subtitle' }), h(1, 'Introduction'), p('What the essay is about, why it matters, and the line it will take.'), h(1, 'First point'), p(''), h(1, 'Second point'), p(''), h(1, 'Conclusion'), p('')];
    if (id === 'paper') return [h(0, 'Title of the paper'), p('First Author, Second Author', { style: 'subtitle' }), h(1, 'Abstract'), p('One paragraph.', { style: 'quote' }), h(1, 'Introduction'), p(''), h(1, 'Materials and methods'), p(''), h(1, 'Results'), p(''), h(1, 'Discussion'), p(''), h(1, 'Acknowledgements'), p('')];
    if (id === 'cv') return [h(0, me), p('Town · email · telephone', { style: 'subtitle' }), h(1, 'Profile'), p('Two or three lines: who you are, what you are good at, what you are looking for.'), h(1, 'Education'), { t: 'p', runs: [{ text: 'Degree, university', b: true }, { text: '\tyears' }] }, li('Result, dissertation, modules worth naming'), h(1, 'Experience'), { t: 'p', runs: [{ text: 'Role, place', b: true }, { text: '\tyears' }] }, li('What you did, and what came of it'), li('A number that shows it, if there is one'), h(1, 'Skills'), li('Laboratory, programming, languages'), h(1, 'References'), p('On request.')];
    if (id === 'letter') return [p(`${me}\nStreet and number\nTown, postcode`, { right: true }), p(date, { right: true }), p('Name of the reader\nOrganisation\nAddress'), p('Dear Sir or Madam,'), p('Why you are writing, in the first sentence.'), p('The rest, one thought to a paragraph.'), p('Yours faithfully,'), p(''), p(me)];
    if (id === 'minutes') return [h(0, 'Meeting notes'), p(date, { style: 'subtitle' }), { t: 'p', runs: [{ text: 'There: ', b: true }, { text: 'names' }] }, h(1, 'What was talked about'), li('First point'), li('Second point'), h(1, 'Decided'), li('', true), h(1, 'To do'), { t: 'table', rows: [['What', 'Who', 'By when'], ['', '', ''], ['', '', '']].map((r) => r.map((c) => R(c))) }];
    return [p('')];
  }
  const ofBytes = async (it) => { const s = ofUI.open.get(it.id); if (s) await ofSave(s); return (await api.officeRead(it.file, false)).bytes; };
  async function ofCopy(it) { try { await ofAdd(ofFree(`${it.title} (copy)`), it.ext, await ofBytes(it), { made: !!it.made }); } catch (e) { toast(`Could not copy it: ${ofSay(e)}`); } }
  async function ofSaveOut(name, blob) {
    const dataUrl = await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(r.error); r.readAsDataURL(blob); });
    if (await api.saveFile({ name, dataUrl })) toast('Saved.');
  }
  async function ofExport(it) { try { await ofSaveOut(`${ofName(it)}.${it.ext}`, new Blob([await ofBytes(it)])); } catch (e) { toast(`Could not save it: ${ofSay(e)}`); } }
  async function ofWith(it, fn) { const s = await ofOpen(it.id); if (s) await fn(s); }
  function ofOriginal(it) {
    askConfirm(`Show “${it.title}” as it was before Helium changed it? The file as it is now is kept too, as a copy.`, 'Bring it back', async () => {
      try {
        const now = await ofBytes(it), old = (await api.officeRead(it.file, true)).bytes, s = ofUI.open.get(it.id); if (s) await ofClose(s, { drop: true, stay: true });
        await ofAdd(ofFree(`${it.title} (changed)`), it.ext, now, { open: false }); await api.officeWrite(it.file, '', false, old); await ofOpen(it.id);
      } catch (e) { toast(ofSay(e)); }
    });
  }

  // ----- PDF, printing, presenting -----
  /** The fonts of this computer that the document asks for: the PDF holds them, so it looks the same anywhere. */
  async function ofFonts(names) {
    const out = [];
    for (const family of [...new Set(names)].slice(0, 24)) for (const [bold, italic] of [[false, false], [true, false], [false, true], [true, true]]) {
      const data = await api.officeFont(family, bold, italic).catch(() => null); if (data && data.length) out.push({ family, bold, italic, data });
    }
    return out;
  }
  async function ofFontsMissing(s, it) {
    try {
      const names = s.ed.fonts(), gone = (await api.officeFontsMissing(names)).filter((n) => !/^(symbol|wingdings|courier)$/i.test(n)); if (s.closed || !gone.length) return;
      const key = gone.sort().join(); if (ofUI.missing.has(key) || it.made) return; ofUI.missing.add(key);
      toast(`This document uses ${gone.length === 1 ? `the font ${gone[0]}, which is` : `the fonts ${gone.slice(0, 4).join(', ')}, which are`} not on this computer. A similar one is shown; the file keeps the name.`);
    } catch { /* only a note */ }
  }
  async function ofPdfBytes(s) {
    if (s.kind === 'word') return (await s.ed.pdf(await ofFonts(s.ed.fonts()))).bytes;
    // the slide editor hands over its PDF as a file to save: caught here instead
    const w = s.frame.contentWindow, make = w.URL.createObjectURL; let got = null;
    w.URL.createObjectURL = (b) => { if (b && b.type === 'application/pdf') got = b; return make.call(w.URL, b); };
    const click = w.HTMLAnchorElement.prototype.click; w.HTMLAnchorElement.prototype.click = function () { if (!/\.pdf$/i.test(this.download || '')) click.call(this); };
    try { await s.ed.pdf(); if (!got) throw new Error('The PDF was not made.'); return new Uint8Array(await got.arrayBuffer()); } finally { w.URL.createObjectURL = make; w.HTMLAnchorElement.prototype.click = click; }
  }
  async function ofPdf(s) {
    const it = libItem(s.id); toast('Making the PDF…');
    try { await ofSaveOut(`${ofName(it)}.pdf`, new Blob([await ofPdfBytes(s)], { type: 'application/pdf' })); } catch (e) { toast(`Could not make the PDF: ${ofSay(e)}`); }
  }
  const OF_PRINT_PAGES = 300, OF_PRINT_WIDE = 1700;
  /** Pages the workbook editor laid out (its own HTML): put in a root of their own, so that no style leaks, and printed. */
  function ofPrintPages(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html'), pages = doc.querySelectorAll('.xve-print-page'); if (!pages.length) return void toast('There is nothing on this sheet to print.');
    const node = el('div', 'of-print cells'), root = node.attachShadow({ mode: 'open' }), css = el('style'), all = [...doc.querySelectorAll('style')].map((x) => x.textContent).join('\n');
    css.textContent = all.replace(/@page\s*\{[^}]*\}/g, '').replace(/(^|\})\s*body\s*\{/g, '$1:host{'); root.append(css);
    for (const p of [...pages].slice(0, OF_PRINT_PAGES)) root.append(document.importNode(p, true));
    const size = el('style'); size.textContent = (all.match(/@page\s*\{[^}]*\}/) || [''])[0]; document.head.append(size);
    document.body.append(node); printOnly(node, () => { node.remove(); size.remove(); });
  }
  async function ofPrint(s) {
    if (s.kind === 'cells') { try { ofPrintPages(s.ed.printable(libItem(s.id).title)); } catch (e) { toast(`Could not print it: ${ofSay(e)}`); } return; }
    toast('Getting the pages ready to print…'); let doc = null;
    try {
      const lib = await pdfLoadLib(); doc = await lib.getDocument({ data: await ofPdfBytes(s), ...pdfParts() }).promise; const node = el('div', 'of-print');
      for (let i = 1; i <= Math.min(doc.numPages, OF_PRINT_PAGES); i++) {
        const page = await doc.getPage(i), one = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: OF_PRINT_WIDE / one.width }), c = el('canvas'); c.width = v.width; c.height = v.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; const img = el('img'); img.alt = ''; img.src = c.toDataURL('image/jpeg', 0.92); await img.decode(); c.width = c.height = 0; node.append(img);
      }
      document.body.append(node); printOnly(node, () => node.remove());
    } catch (e) { toast(`Could not print it: ${ofSay(e)}`); } finally { if (doc) doc.destroy(); }
  }
  async function ofPresent(s) {
    await ofSave(s); document.body.classList.add('of-show');
    if (api.setFullscreen) api.setFullscreen(true).catch(() => {});
    const end = () => { document.body.classList.remove('of-show'); if (api.setFullscreen) api.setFullscreen(false).catch(() => {}); };
    s.shown = end;
    try { await s.ed.present(); } catch (e) { end(); toast(`Could not start the show: ${ofSay(e)}`); }
  }

  /** The slides on the other screen; here the notes, the next slide and the clock. */
  async function ofPresenter(s) {
    await ofSave(s); const many = await api.officeScreens().catch(() => 1); document.body.classList.add('of-show');
    s.shown = () => { document.body.classList.remove('of-show'); if (ofUI.second) ofUI.second.close(); ofUI.second = null; };
    try { s.ed.presenter(true); if (many < 2) toast('Only one screen is connected, so the slides are in a window of their own.'); } catch (e) { s.shown(); s.shown = null; toast(`Could not start the show: ${ofSay(e)}`); }
  }

  /** Once, at the start. */
  function wireOffice() {
    // files given with “Open with”, before or while Helium runs: copied into the Library, and the first is shown
    const come = async () => { try { const r = await api.officeArrivals(), got = []; if (!r.items.length) return; addLibraryFiles(r.items, { added: got, shelfFor: () => (allShelves().includes('Documents') ? 'Documents' : allShelves()[0]) }); await ofOpen(got[0].id); if (got.length > 1) toast(`${got.length} files are in Office now.`); } catch (e) { toast(`Could not open it: ${ofSay(e)}`); } };
    if (api && api.officeArrivals && !PANE) { api.onOfficeArrived(come); setTimeout(come, 0); }
    if (api && api.onOfficeShowClosed) api.onOfficeShowClosed(() => { if (ofUI.second) ofUI.second.closed = true; });
    window.addEventListener('blur', () => setTimeout(() => { if (!document.hasFocus()) ofLeave(); }, 0)); // not when the file itself is pressed: its page is a part of this one
    window.addEventListener('focus', () => { if (ofUI.open.size && document.hasFocus()) ofLookAgain(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) ofLeave(); });
    window.addEventListener('pagehide', () => ofLeave());
    new MutationObserver(ofLooks).observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
  }
  window.heliumDiagnostics.office = () => ({ id: ofUI.id, open: [...ofUI.open.values()].map((s) => ({ id: s.id, kind: s.kind, state: s.state, dirty: s.dirty, errors: s.frame && s.frame.contentWindow.Office ? s.frame.contentWindow.Office.errors() : [] })), frames: document.querySelectorAll('#office-host .of-doc:not(.of-spare) iframe').length, spare: ofUI.spare ? [...ofUI.spare.kinds] : null });
  window.heliumDiagnostics.officeEd = (id) => (ofUI.open.get(id || ofUI.id) || {}).ed;
