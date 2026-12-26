  // ---------- books (3.7.0): Library › Online › Books. Needs internet, off until turned on ----------
  // Free books from public collections, as a shelf of covers. The searching is Rust's
  // (src-tauri/src/books.rs and bookmore.rs); downloads go through the one Downloads list (28b-downloads.js) and end
  // up in the Library, where they open like any other book and work offline.
  // The covers are drawn here from the title: no picture is fetched, so no other site is told what
  // was looked for.
  // A collection marked 'read' has books to read on its own page only (3.7.2); that page opens in Library › Browser.
  const BOOK_SOURCES = [['gutenberg', 'Project Gutenberg', 'Books out of copyright, typed and proofread. EPUB'],
    ['archive', 'Internet Archive', 'Scans that libraries made of books printed before 1930. PDF, often large'],
    ['openlibrary', 'Open Library', 'Its records that have a scan anyone may keep. PDF'],
    ['oapen', 'OAPEN Library', 'University books their publishers have made free. PDF or EPUB'],
    ['wikisource', 'Wikisource', 'Books typed by volunteers, in English. Found by title. EPUB'],
    ['openstax', 'OpenStax', 'University textbooks, free for everyone. PDF'],
    ['wellcome', 'Wellcome Collection', 'Medicine and its history, scanned. PDF, a few only to read online'],
    ['loc', 'Library of Congress', 'Old books it has scanned. PDF'],
    ['bookshelf', 'NCBI Bookshelf', 'Medicine and life sciences: textbooks, guidelines, StatPearls', 'read'],
    ['wikibooks', 'Wikibooks', 'Textbooks and manuals by volunteers. Found by title', 'read'],
    ['norway', 'National Library of Norway', 'Books out of copyright, mostly in Norwegian. Off until you tick it', 'read']];
  const BOOK_OFF = ['norway']; // not asked until it is ticked: few of its books are in English
  const BOOK_KINDS = [['all', 'All'], ['keep', 'To download'], ['read', 'To read online']];
  const BOOK_SUBJECTS = [['Adventure', 'adventure'], ['Mystery', 'detective'], ['Science fiction', 'science fiction'], ['Fantasy', 'fantasy'], ['Ghosts', 'ghost stories'], ['Classics', 'classic'], ['Poetry', 'poetry'], ['Plays', 'drama'],
    ['Children', 'children'], ['Fairy tales', 'fairy tales'], ['Myths', 'mythology'], ['History', 'history'], ['Philosophy', 'philosophy'], ['Psychology', 'psychology'], ['Biology', 'biology'], ['Medicine', 'medicine'], ['Botany', 'botany'],
    ['Astronomy', 'astronomy'], ['Physics', 'physics'], ['Mathematics', 'mathematics'], ['Art', 'art'], ['Music', 'music'], ['Travel', 'travel'], ['Sea', 'sea stories'], ['Cooking', 'cooking'], ['Gardening', 'gardening']];
  // cloth and gold: [cloth, darker cloth, lettering]
  const BOOK_CLOTHS = [['#274b45', '#17322e', '#e6cf96'], ['#6b2a2d', '#46181b', '#f0d3a1'], ['#26385f', '#172440', '#dfd3b0'], ['#7a5327', '#523515', '#f6e3b8'], ['#4b3560', '#2f1f40', '#e7cfe0'], ['#34502b', '#20351a', '#ecdca4'],
    ['#8a4630', '#5e2c1c', '#f8dfbd'], ['#1f4d63', '#123344', '#cfe3dc'], ['#3a3a40', '#232328', '#d9c79a'], ['#c9b48a', '#a08a60', '#3d2c18'], ['#a9bdb1', '#7f978b', '#1f3a31'], ['#b56b6b', '#8a4949', '#fff0dc']];
  const BOOK_TOOLS = 5; // the kinds of stamped pattern in books.css
  const BOOKS_MAX = 400; // books kept from one search, however many more pages are asked for
  const bookUI = { q: '', subject: '', for: '', items: [], notes: [], more: {}, page: 0, busy: false, seq: 0, top: 0, kind: 'all' };
  const BOOK_IDS = BOOK_SOURCES.map((x) => x[0]);
  const bookOn = (id) => (state.settings.bookSources || {})[id] ?? !BOOK_OFF.includes(id);
  const bookKeep = (it) => !!it.fileExt; // there is a file to download; otherwise it is read on its page
  const bookName = (id) => (BOOK_SOURCES.find((x) => x[0] === id) || [id, id])[1];
  const litBooks = () => state.settings.onlineView === 'books';
  const bookHash = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };

  // the names as they are said: "Darwin, Charles, 1809-1882" → "Charles Darwin"
  const bookPeople = (text) => String(text || '').split(/;\s*/).filter(Boolean).slice(0, 3).map((n) => {
    const bits = n.replace(/\([^)]*\)/g, '').split(',').map((x) => x.trim()).filter((x) => x && !/\d/.test(x));
    return bits.length === 2 ? `${bits[1]} ${bits[0]}` : bits.join(', ');
  }).filter(Boolean).join(', ');

  function bookCover(it, cls = '') {
    const h = bookHash(it.title.toLowerCase()), [cloth, dark, gold] = BOOK_CLOTHS[h % BOOK_CLOTHS.length];
    const c = el('div', `bw-cover bw-tool${(h >>> 8) % BOOK_TOOLS} ${cls}`);
    c.style.setProperty('--cloth', cloth); c.style.setProperty('--cloth2', dark); c.style.setProperty('--gold', gold);
    const [head, ...rest] = it.title.split(/[:;]\s+| or, /i);
    // small enough for its longest word: a word is never broken over two lines
    const t = el('strong', null, head), long = Math.max(...head.split(/[\s-]+/).map((w) => w.length));
    t.style.fontSize = `${Math.min(head.length > 60 ? 11.5 : head.length > 28 ? 13.5 : 16, Math.max(7.5, 160 / long))}px`;
    c.append(t);
    if (rest.length && head.length < 40) c.append(el('em', null, rest.join(': ').slice(0, 90)));
    c.append(el('i', 'bw-orn'), el('span', null, bookPeople(it.authors)));
    c.setAttribute('aria-hidden', 'true'); // the title and author are written under it too
    return c;
  }
  const bookState = (it) => {
    if (litInLibrary(it)) return 'have';
    const d = dlFor(litKey(it));
    return d && d.state !== 'done' ? d.state : '';
  };
  const booksShown = () => state.mode === 'library' && libUI.tab === 'online' && litBooks();

  // ----- asking -----
  async function bookFind(more) {
    const words = bookUI.q.trim(), subject = words ? '' : bookUI.subject;
    if (!words && !subject) { Object.assign(bookUI, { items: [], notes: [], more: {}, page: 0, for: '' }); return renderLibrary(); }
    const srcs = BOOK_IDS.filter((id) => bookOn(id) && (!more || bookUI.more[id]));
    if (!srcs.length) return toast('Turn on at least one collection.');
    const seq = ++bookUI.seq, page = more ? bookUI.page + 1 : 1;
    if (!more) bookUI.top = 0;
    Object.assign(bookUI, { busy: true, page, for: words ? `“${words}”` : (BOOK_SUBJECTS.find((x) => x[1] === subject) || [subject])[0], ...(more ? {} : { items: [], notes: [], more: {} }) });
    renderLibrary();
    // each collection's books are put up as they come: a slow one keeps nobody waiting
    let left = srcs.length;
    await Promise.all(srcs.map(async (source) => {
      let got = [], why = '';
      try { const r = await api.onlineBooks({ source, words, subject, page }); got = (r.items || []).map(litClean).filter((x) => x && (x.fileUrl || x.pageUrl)); if (seq === bookUI.seq) bookUI.more[source] = !!r.more; }
      catch (e) { why = litError(e); if (seq === bookUI.seq) bookUI.more[source] = false; }
      if (seq !== bookUI.seq) return; // something else was asked for meanwhile
      left--;
      if (why) bookUI.notes.push(why.includes(bookName(source)) ? why : `${bookName(source)}: ${why}`);
      bookUI.items = bookMix(bookUI.items, got).slice(0, BOOKS_MAX);
      bookUI.busy = left > 0;
      if (booksShown()) bookPaint();
    }));
  }
  // The same book from two collections is one book: the first one stays, the other becomes its
  // second place to download from when it is the same kind of file.
  function bookMix(had, got) {
    const plain = (x) => `${x.title.toLowerCase().split(/[:;(]/)[0].replace(/^(the|a|an) /, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}|${bookPeople(x.authors).toLowerCase().split(/[ ,]+/).pop()}`;
    const seen = new Map(had.map((x) => [plain(x), x])), out = [...had];
    for (const it of got) {
      const k = plain(it), same = seen.get(k);
      if (!same) { seen.set(k, it); out.push(it); continue; }
      if (!bookKeep(same) && bookKeep(it)) { seen.set(k, it); out[out.indexOf(same)] = it; if (!it.summary) it.summary = same.summary; continue; } // one to keep beats one to look at
      if (same.fileExt === it.fileExt && same.source !== it.source) same.otherUrls = [...new Set([...(same.otherUrls || []), it.fileUrl])].filter((u) => u !== same.fileUrl).slice(0, 5);
      if (!same.summary) same.summary = it.summary;
      if (!same.year) same.year = it.year;
    }
    return out;
  }

  // ----- one book -----
  function bookPop(anchor, it) {
    paperPop(anchor, it.title, (box) => {
      box.classList.add('bw-pop');
      const mine = litInLibrary(it), st = bookState(it);
      const facts = el('div', 'bw-facts');
      const line = (cls, text) => { if (text) facts.append(el('div', cls, text)); };
      line('bw-t', it.title); line('bw-a', bookPeople(it.authors)); line('set-hint', [it.year, bookName(it.source), bookKeep(it) ? it.fileExt.toUpperCase() : 'Read online'].filter(Boolean).join(' · '));
      const top = el('div', 'bw-top'); top.append(bookCover(it, 'mini'), facts);
      box.append(top);
      if (it.summary) box.append(el('p', 'bw-about', it.summary));
      const acts = el('div', 'bw-acts');
      const act = (label, cls, fn, tip) => { const b = el('button', `btn ${cls}`, label); b.type = 'button'; if (tip) b.title = tip; b.onclick = fn; acts.append(b); return b; };
      const readThere = () => { paperPopClose(); browseHere(it.pageUrl, 'library', it.title); };
      if (!bookKeep(it)) {
        act('Read online', 'primary', readThere, 'Opens it inside Helium, in Library › Browser. Needs internet');
        if (mine) act('Open in Library', 'ghost', () => { paperPopClose(); openLibrary(mine.id); }, 'The title and link you saved');
      } else if (mine) act('Read', 'primary', () => { paperPopClose(); openLibrary(mine.id); }, 'It is in your Library');
      else if (st === 'running' || st === 'waiting') act('Downloading…', 'ghost', () => { paperPopClose(); dlOpen(); }, 'Shows your downloads');
      else act(st === 'failed' || st === 'stopped' ? 'Try again' : 'Download', 'primary', () => { paperPopClose(true); litDownload(it); }, 'Puts it in your Library, to read without internet');
      if (it.pageUrl) {
        if (bookKeep(it)) act('See its page', 'ghost', readThere, 'Shows the collection’s page for it in Library › Browser');
        if (!mine) act('Save for later', 'ghost', () => { paperPopClose(); litSaveCitation(it); }, 'Keeps the title and link in your Library');
      }
      const d = !mine && dlFor(litKey(it));
      if (d && d.state === 'failed') box.append(el('p', 'bw-why', `Could not download it: ${d.error}`));
      if (!bookKeep(it)) box.append(el('p', 'set-hint bw-only', 'Only to read online: its collection does not offer it as a file.'));
      box.append(acts);
    });
    const go = document.querySelector('.bw-pop .btn.primary');
    if (go) go.focus({ preventScroll: true });
  }
  function bookCard(it) {
    const b = el('button', 'bw'), st = bookState(it), who = bookPeople(it.authors);
    b.type = 'button';
    b.dataset.book = litKey(it);
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-label', [it.title, who && `by ${who}`, it.year, st === 'have' ? 'in your Library' : ''].filter(Boolean).join(', '));
    const wrap = el('div', 'bw-wrap'); wrap.append(bookCover(it));
    b.dataset.st = st;
    if (st) { const s = el('span', `bw-st bw-${st}`, { have: bookKeep(it) ? '✓ In Library' : '✓ Link saved', running: 'Downloading…', waiting: 'Waiting…', failed: 'Did not download', stopped: 'Stopped' }[st]); wrap.append(s); }
    const d = st === 'running' && dlFor(litKey(it));
    if (d) { const box = el('div', 'bw-dl'); box.dataset.bookDl = litKey(it); wrap.append(box); }
    b.append(wrap, el('span', 'bw-name', it.title), el('span', 'bw-who', [who, it.year].filter(Boolean).join(' · ')), el('span', 'bw-src', `${bookName(it.source)} · ${bookKeep(it) ? it.fileExt.toUpperCase() : 'Read online'}`));
    b.onclick = () => { const have = bookKeep(it) && litInLibrary(it); if (have) return openLibrary(have.id); bookPop(b, it); };
    b.oncontextmenu = (e) => { e.preventDefault(); bookPop(b, it); };
    return b;
  }

  // ----- the page -----
  function bookPaint() {
    const body = document.querySelector('#bw-body');
    if (!body) return;
    const top = bookUI.top, kids = [];
    if (!bookUI.for) {
      // nothing asked for yet: the subjects, and what is already here
      const mine = LIB().items.filter((x) => x.origin && BOOK_IDS.includes(x.origin.source) && x.file).slice(-12).reverse();
      kids.push(el('h3', 'bw-h', 'Look through a subject'));
      const grid = el('div', 'bw-subjects');
      for (const [name, key] of BOOK_SUBJECTS) {
        const b = el('button', 'bw-sub', name), [cloth, dark, gold] = BOOK_CLOTHS[bookHash(name) % BOOK_CLOTHS.length];
        b.type = 'button'; b.dataset.subject = key;
        b.style.setProperty('--cloth', cloth); b.style.setProperty('--cloth2', dark); b.style.setProperty('--gold', gold);
        b.onclick = () => { Object.assign(bookUI, { q: '', subject: key }); bookFind(); };
        grid.append(b);
      }
      kids.push(grid);
      if (mine.length) {
        kids.push(el('h3', 'bw-h', 'Books you have downloaded'));
        const row = el('div', 'bw-grid');
        for (const x of mine) row.append(bookCard({ id: x.origin.key.split('|').slice(1).join('|'), source: x.origin.source, title: x.title, authors: x.origin.authors || '', year: x.origin.year || '', fileExt: x.ext, fileUrl: '', pageUrl: safeLink(x.origin.url), summary: '' }));
        kids.push(row);
      }
      kids.push(el('p', 'set-hint bw-note', 'Every book here is free. Those to download are out of copyright in the USA, or their publisher made them free; in another country an old book may still be in copyright, and the collection’s page for it says more. Those marked “Read online” open inside Helium on their own page.'));
    } else {
      const head = el('div', 'lit-head bw-head');
      const back = el('button', 'btn ghost', '← Subjects');
      back.type = 'button';
      back.onclick = () => { bookUI.seq++; Object.assign(bookUI, { q: '', subject: '', for: '', items: [], notes: [], more: {}, busy: false, page: 0, top: 0 }); renderLibrary(); };
      const n = bookUI.items.length, keep = bookUI.items.filter(bookKeep).length, many = { all: n, keep, read: n - keep };
      const shown = bookUI.items.filter((x) => bookUI.kind === 'all' || bookKeep(x) === (bookUI.kind === 'keep'));
      head.append(back, el('strong', null, bookUI.for), el('span', 'set-hint', `${n} ${n === 1 ? 'book' : 'books'}${bookUI.busy ? ' so far…' : ''}`));
      if (n) {
        const seg = el('div', 'lit-switch bw-kind'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Which books to show');
        for (const [id, name] of BOOK_KINDS) {
          const b = el('button', bookUI.kind === id ? 'on' : '', `${name} ${many[id]}`);
          b.type = 'button'; b.dataset.kind = id; b.setAttribute('aria-pressed', String(bookUI.kind === id));
          b.onclick = () => { bookUI.kind = id; bookUI.top = 0; bookPaint(); const again = document.querySelector(`.bw-kind [data-kind=${id}]`); if (again) again.focus(); };
          seg.append(b);
        }
        head.append(seg);
      }
      kids.push(head);
      for (const x of bookUI.notes) kids.push(el('div', 'wx-offline', x));
      const grid = el('div', 'bw-grid'); grid.id = 'bw-grid';
      for (const it of shown) grid.append(bookCard(it));
      if (bookUI.busy) for (let i = 0; i < (n ? 3 : 10); i++) { const g = el('div', 'bw bw-ghost'); g.append(el('div', 'bw-cover')); g.setAttribute('aria-hidden', 'true'); grid.append(g); }
      kids.push(grid);
      if (n && !shown.length && !bookUI.busy) kids.push(el('p', 'lib-empty', bookUI.kind === 'keep' ? 'None of these can be downloaded, only read online.' : 'All of these can be downloaded.'));
      if (!n && !bookUI.busy) kids.push(el('p', 'lib-empty', bookUI.notes.length ? 'None of the collections could be reached.' : 'No free book was found for that. Try the author’s last name, or fewer words.'));
      if (!bookUI.busy && n && n < BOOKS_MAX && Object.values(bookUI.more).some(Boolean)) {
        const m = el('button', 'btn ghost bw-more', 'More books'); m.type = 'button'; m.id = 'bw-more'; m.onclick = () => bookFind(true);
        kids.push(m);
      }
    }
    // the same book keeps the keyboard's place while more come in
    const at = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.book;
    body.replaceChildren(...kids);
    body.scrollTop = top;
    if (at) { const again = [...body.querySelectorAll('.bw')].find((x) => x.dataset.book === at); if (again) again.focus({ preventScroll: true }); }
    bookProgress();
  }
  // called for every change to a download: the bar moves, and a card whose state changed is drawn again
  function bookProgress() {
    if ([...document.querySelectorAll('.bw[data-book]')].some((b) => { const d = dlFor(b.dataset.book); return d && d.state !== 'done' && d.state !== b.dataset.st; }) && !bookUI.drawing) {
      bookUI.drawing = true;
      try { bookPaint(); } finally { bookUI.drawing = false; }
    }
    for (const box of document.querySelectorAll('[data-book-dl]')) {
      const d = dlFor(box.dataset.bookDl), p = d && dlUI.got[d.id];
      box.style.setProperty('--done', p && p.total ? String(Math.min(1, p.got / p.total)) : '0');
    }
  }
  function litSwitch() {
    const g = el('div', 'lit-switch');
    g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'What to look for');
    for (const [id, name] of [['papers', 'Papers'], ['books', 'Books']]) {
      const on = litBooks() === (id === 'books'), b = el('button', on ? 'on' : '', name);
      b.type = 'button'; b.dataset.lit = id; b.setAttribute('aria-pressed', String(on));
      b.onclick = () => { if (on) return; state.settings.onlineView = id; save({ quiet: true }); renderLibrary(); const again = document.querySelector(`.lit-switch [data-lit=${id}]`); if (again) again.focus(); };
      g.append(b);
    }
    return g;
  }
  function renderBooks() {
    const main = el('div', 'lib-main lit-main-view bw-root');
    const bar = el('form', 'lib-bar'), input = el('input', 'plain-input lib-search');
    input.type = 'search'; input.id = 'bw-q'; input.maxLength = 200; input.value = bookUI.q;
    input.placeholder = 'Title or author'; input.setAttribute('aria-label', 'Search for free books');
    input.oninput = () => { bookUI.q = input.value; };
    const go = el('button', 'btn primary', 'Search'); go.type = 'submit';
    bar.onsubmit = (e) => { e.preventDefault(); if (bookUI.q.trim()) { bookUI.subject = ''; bookFind(); } };
    const dls = el('button', 'tab-btn'); dls.type = 'button'; dls.id = 'lit-downloads'; dls.setAttribute('aria-label', 'Downloads'); dls.append(tabIcon('down')); dls.onclick = () => dlOpen();
    bar.append(litSwitch(), input, el('span', 'lit-net', 'needs internet'), go, dls);
    const body = el('div', 'lit-body bw-body'); body.id = 'bw-body';
    body.onscroll = () => { if (body.isConnected) bookUI.top = body.scrollTop; };
    main.append(bar, body);
    queueMicrotask(bookPaint); // it looks the body up in the page
    return main;
  }
  function bookSide(side) {
    let was = null;
    for (const [id, name, what, kind = 'keep'] of BOOK_SOURCES) {
      if (kind !== was) side.append(el('h3', 'lib-h', kind === 'keep' ? 'Books to download' : 'Books to read online'));
      was = kind;
      const lab = el('label', 'lit-source'), cb = el('input');
      cb.type = 'checkbox'; cb.checked = bookOn(id); cb.dataset.bookSource = id;
      cb.onchange = () => { state.settings.bookSources = { ...(state.settings.bookSources || {}), [id]: cb.checked }; save(); };
      const t = el('span'); t.append(name, el('small', 'bw-what', what));
      lab.append(cb, t); side.append(lab);
    }
  }
  window.heliumDiagnostics.books = () => ({ on: litBooks(), for: bookUI.for, busy: bookUI.busy, page: bookUI.page, notes: [...bookUI.notes], items: bookUI.items.map((x) => ({ source: x.source, title: x.title, ext: x.fileExt, others: (x.otherUrls || []).length, state: bookState(x) })), kind: bookUI.kind });
