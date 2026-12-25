  // ---------- the online library (Library › Online): needs internet, off until turned on ----------
  // Searches Europe PMC (PubMed and PubMed Central), arXiv and Project Gutenberg through Rust
  // (src-tauri/src/online.rs), shows what can be downloaded, read on the web, or only bought,
  // and saves free files into the Library for offline reading. "Hot topics" keeps the newest
  // items for the topics you pick. Nothing is fetched until you turn this on.
  const LIT_SOURCES = [['europepmc', 'PubMed & PubMed Central', 'Journals and papers in medicine and the life sciences, through Europe PMC'],
    ['arxiv', 'arXiv', 'Preprints in physics, maths, computing and quantitative biology'],
    ['gutenberg', 'Project Gutenberg', 'Public-domain books'],
    ['pubmed', 'PubMed (direct)', 'PubMed itself, through NCBI: records and links, without summaries'],
    ['crossref', 'Crossref', 'Journals and books from every field, by DOI. Use “Find a free copy” on its results'],
    ['doaj', 'Open-access journals (DOAJ)', 'Articles from journals that are free to read'],
    ['openlibrary', 'Open Library', 'A catalogue of books; public-domain scans can be downloaded'],
    ['inspire', 'INSPIRE (physics)', 'High-energy physics papers; those with an arXiv copy download as PDF'],
    ['preprints', 'Preprints (bioRxiv, medRxiv…)', 'New life-science and medical preprints, through Europe PMC'],
    ['stackexchange', 'Stack Overflow', 'Programming questions and answers, read on the site'],
    ['devforum', 'Roblox DevForum', 'Roblox and Luau discussions, read on the forum'],
    ['ads', 'NASA ADS', 'Astronomy and physics papers. Needs your own free API token: Settings › Online'],
    ['mdn', 'MDN Web Docs', 'Documentation for JavaScript, HTML, CSS and web APIs, read on the site']];
  // a subject sets which sources are ticked and offers topics to follow
  const LIT_PRESETS = [
    ['physics', 'Physics', ['arxiv', 'inspire', 'ads', 'crossref', 'doaj'], ['quantum computing', 'dark matter', 'condensed matter', 'gravitational waves']],
    ['programming', 'Programming', ['stackexchange', 'mdn', 'arxiv', 'crossref'], ['rust programming', 'compilers', 'game engines', 'machine learning']],
    ['luau', 'Roblox Luau', ['devforum', 'stackexchange'], ['luau', 'roblox networking', 'roblox datastore', 'roblox animation']],
    ['forensics', 'Forensics', ['europepmc', 'pubmed', 'crossref', 'doaj', 'preprints'], ['forensic toxicology', 'DNA profiling', 'digital forensics', 'forensic anthropology']],
    ['forensicmicro', 'Forensic microbiology', ['europepmc', 'pubmed', 'preprints', 'crossref', 'doaj'], ['microbial forensics', 'postmortem microbiome', 'thanatomicrobiome', 'bioterrorism attribution']],
  ];
  const litPresetOf = () => LIT_PRESETS.find((p) => p[0] === state.settings.litPreset) || null;
  const litSourceOn = (id) => (state.settings.onlineSources[id] ?? DEFAULT_SETTINGS.onlineSources[id]) !== false;
  function litUsePreset(id) {
    const p = LIT_PRESETS.find((x) => x[0] === id);
    state.settings.litPreset = p ? id : '';
    // a subject ticks its sources; "Everything" ticks every source
    state.settings.onlineSources = Object.fromEntries(LIT_SOURCES.map(([s]) => [s, p ? p[2].includes(s) : true]));
    save();
    renderLibrary();
  }
  const LIT_ACCESS = { download: ['Free download', 'Can be saved into your Library and read offline'], online: ['Free to read online', 'Free on the web; there is no file to keep'],
    paid: ['Publisher’s page', 'Only on the publisher’s site, which may ask for payment or a login'], listing: ['Listing only', 'A record with no full text anywhere we can point to'] };
  const LIT_TOPIC_MAX = 12; // topics you can follow
  const LIT_TOPIC_KEEP = 12; // newest items kept per topic
  const LIT_STALE_MS = 6 * 60 * MIN; // a topic older than this is refreshed when you look at it
  const LIT_SUGGESTED = ['microbiology', 'medicine', 'neuroscience', 'antibiotic resistance', 'philosophy', 'machine learning'];
  const litUI = { q: '', filter: 'all', results: null, notes: [], counts: [], busy: false, topic: null, open: new Set(), seq: 0, loading: new Set(), from: '', to: '', freeBusy: false };
  const LIT_FREE_PAGE_MAX = 20; // "Find free copies on this page" asks Unpaywall about this many at most
  const LIT_FREE_GAP_MS = 400; // and waits this long between them, to be polite
  const LIT_RANK = { download: 0, online: 1, paid: 2, listing: 3 };
  // The same paper often comes back from several sources. One row per paper (same DOI, or same
  // title and year): the one with the
  // best access stays, gaps filled in from the others, and the other sources are named.
  function litMerge(items) {
    const out = [], byDoi = new Map();
    for (const it of items) {
      // the DOI when there is one, else the title (letters and digits only) with the year
      const plain = it.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const doi = it.doi.trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '') || (plain.length >= 12 ? `t:${plain}|${it.year}` : '');
      if (!doi) { out.push(it); continue; }
      const had = byDoi.get(doi);
      if (!had) { const copy = { ...it, also: [] }; byDoi.set(doi, copy); out.push(copy); continue; }
      const better = LIT_RANK[it.access] < LIT_RANK[had.access];
      const [keep, other] = better ? [{ ...it, also: had.also }, had] : [had, it];
      for (const k of ['summary', 'authors', 'year', 'venue', 'pageUrl']) if (!keep[k] && other[k]) keep[k] = other[k];
      keep.also = [...new Set([...keep.also, other.source].filter((x) => x !== keep.source))];
      // every free copy any source knew of: the download tries them in turn (28b-downloads.js)
      keep.otherUrls = [...new Set([...(keep.otherUrls || []), ...(other.fileExt === keep.fileExt ? [other.fileUrl, ...(other.otherUrls || [])] : [])])].filter((u) => u && u !== keep.fileUrl).slice(0, 5);
      if (better) { out[out.indexOf(had)] = keep; byDoi.set(doi, keep); }
    }
    return out;
  }
  const litInYears = (it) => { const y = parseInt(it.year, 10); if (!litUI.from && !litUI.to) return true; if (!Number.isFinite(y)) return false; return (!litUI.from || y >= Number(litUI.from)) && (!litUI.to || y <= Number(litUI.to)); };
  const LIT = () => state.lit;
  const litOn = () => !!state.settings.onlineLibrary;
  const litSources = () => LIT_SOURCES.map((x) => x[0]).filter(litSourceOn);
  const litSourceName = (id) => (LIT_SOURCES.find((x) => x[0] === id) || [id, id])[1];
  const litKey = (it) => `${it.source}|${it.id}`;
  const litInLibrary = (it) => LIB().items.find((x) => x.origin && x.origin.key === litKey(it)) || null;
  // a search result is data from the internet: keep only the fields we know, as text
  const litClean = (it) => (it && typeof it.id === 'string' && typeof it.title === 'string' && LIT_ACCESS[it.access]
    ? { source: String(it.source), id: it.id, title: it.title, authors: String(it.authors || ''), year: String(it.year || ''), venue: String(it.venue || ''), summary: String(it.summary || ''),
      access: it.access, fileUrl: safeLink(it.fileUrl), fileExt: ['pdf', 'epub', 'txt'].includes(it.fileExt) ? it.fileExt : '', otherUrls: (Array.isArray(it.otherUrls) ? it.otherUrls : []).map(safeLink).filter(Boolean).slice(0, 5), pageUrl: safeLink(it.pageUrl), doi: String(it.doi || '') } : null);
  const litError = (e) => { const m = String(e && e.message || e); return m === 'offline' ? 'no internet connection' : m; };

  async function litFetch(query, newest) {
    const out = { items: [], notes: [], counts: [] };
    const srcs = litSources();
    const answers = await Promise.allSettled(srcs.map((src) => api.onlineSearch(src, query, newest)));
    answers.forEach((a, i) => {
      const src = srcs[i];
      if (a.status === 'fulfilled') { const got = (a.value.items || []).map(litClean).filter(Boolean); out.items.push(...got); out.counts.push([src, got.length, '']); }
      else { out.notes.push(`${litSourceName(src)}: ${litError(a.reason)}`); out.counts.push([src, 0, litError(a.reason)]); }
    });
    out.items = litMerge(out.items);
    return out;
  }
  async function litSearch() {
    const q = litUI.q.trim();
    if (!q) { litUI.results = null; litUI.notes = []; return renderLibrary(); }
    if (!litSources().length) return toast('Turn on at least one source.');
    const seq = ++litUI.seq;
    litUI.busy = true;
    renderLibrary();
    const r = await litFetch(q, false);
    if (seq !== litUI.seq) return; // a newer search has started
    Object.assign(litUI, { busy: false, results: r.items, notes: r.notes, counts: r.counts });
    if (state.mode === 'library' && libUI.tab === 'online') renderLibrary();
  }
  async function litRefreshTopic(topic, force) {
    const cached = LIT().topics[topic];
    if (!api || !litOn() || litUI.loading.has(topic) || (!force && cached && Date.now() - cached.at < LIT_STALE_MS)) return;
    litUI.loading.add(topic);
    if (state.mode === 'library' && libUI.tab === 'online') renderLibrary();
    try {
      const r = await litFetch(topic, true);
      // keep what we had if every source failed (offline): old news beats an empty page
      if (r.items.length || !cached) LIT().topics[topic] = { at: r.items.length ? Date.now() : 0, items: r.items.slice(0, LIT_TOPIC_KEEP * 3), notes: r.notes };
      else cached.notes = r.notes;
      save({ quiet: true });
    } finally {
      litUI.loading.delete(topic);
      if (state.mode === 'library' && libUI.tab === 'online') renderLibrary();
    }
  }
  function litAddTopic(name) {
    const t = name.trim().toLowerCase().slice(0, 60);
    if (!t) return;
    const topics = state.settings.onlineTopics;
    if (topics.includes(t)) { litUI.topic = t; return; }
    if (topics.length >= LIT_TOPIC_MAX) return toast(`You can follow ${LIT_TOPIC_MAX} topics. Remove one first.`);
    topics.push(t);
    litUI.topic = t;
  }
  function litRemoveTopic(t) {
    state.settings.onlineTopics = state.settings.onlineTopics.filter((x) => x !== t);
    delete LIT().topics[t];
    if (litUI.topic === t) litUI.topic = null;
    save();
    renderLibrary();
  }

  function litCitationHtml(it) {
    const line = [it.authors, it.year && `(${it.year})`, it.venue].filter(Boolean).join(' ');
    const link = it.pageUrl ? `<p><a href="${escH(it.pageUrl)}">${escH(it.pageUrl)}</a></p>` : '';
    return sanitize(`<p>${escH(line)}</p>${it.doi ? `<p>DOI: ${escH(it.doi)}</p>` : ''}${link}<h3>Summary</h3><p>${escH(it.summary || 'No summary was given.')}</p><h3>My notes</h3><p><br></p>`);
  }
  const litOrigin = (it) => ({ key: litKey(it), source: it.source, authors: it.authors, year: it.year, venue: it.venue, doi: it.doi, url: it.pageUrl || '' });
  const litShelf = (it) => (BOOK_IDS.includes(it.source) ? 'Books' : 'Journals & papers');
  function litSaveCitation(it) {
    if (litInLibrary(it)) return toast('That is already in your Library.');
    const now = new Date().toISOString();
    const html = litCitationHtml(it);
    LIB().items.push({ id: uid(), file: '', written: true, title: it.title, html, ext: 'page', size: html.length, shelf: allShelves().includes(litShelf(it)) ? litShelf(it) : allShelves()[0], tags: ['citation'], added: now, updated: now, pos: null, origin: litOrigin(it) });
    save();
    renderLibrary();
    toast('Saved to your Library as a citation you can add notes to.');
  }
  function litDownload(it) {
    if (!it.fileUrl || !it.fileExt) return;
    const p = dlStart({ url: it.fileUrl, others: it.otherUrls, ext: it.fileExt, title: it.title, shelf: litShelf(it), origin: litOrigin(it), page: it.pageUrl });
    if (state.mode === 'library' && libUI.tab === 'online') renderLibrary(); // its row now shows how far it is
    return p;
  }

  // Unpaywall looks a DOI up and says whether a free copy exists. It asks for an email address.
  function litFreeCopy(it, btn) {
    const email = String(state.settings.onlineEmail || '').trim();
    if (!email) {
      return askName({ heading: 'Email for Unpaywall', name: '', maxLength: 120, placeholder: 'you@example.org',
        onSave: (text) => { if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text.trim())) return toast('That doesn’t look like an email address.'); state.settings.onlineEmail = text.trim(); toast('Saved. Press “Find a free copy” again.'); } });
    }
    btn.disabled = true;
    btn.textContent = 'Looking…';
    api.onlineFreeCopy(it.doi, email).then((r) => {
      const fileUrl = safeLink(r && r.fileUrl), pageUrl = safeLink(r && r.pageUrl);
      if (r && r.access === 'download' && fileUrl) { Object.assign(it, { access: 'download', fileUrl, fileExt: 'pdf' }); toast('A free copy exists. Press Download.'); }
      else if (r && r.access === 'online' && pageUrl) { Object.assign(it, { access: 'online', pageUrl }); toast('A free copy can be read online.'); }
      else toast('No free copy is known. The publisher’s page is the only route.');
    }).catch((e) => toast('Could not check: ' + litError(e))).finally(() => { if (state.mode === 'library' && libUI.tab === 'online') renderLibrary(); });
  }
  // "Find free copies on this page": asks Unpaywall about each publisher-only result with a DOI, one at a time
  async function litFreeAll(items) {
    const email = String(state.settings.onlineEmail || '').trim();
    if (!email) return toast('Set the email for Unpaywall first (Settings › Online), then try again.');
    const todo = items.filter((it) => it.access === 'paid' && it.doi && !litInLibrary(it)).slice(0, LIT_FREE_PAGE_MAX);
    if (!todo.length) return toast('No publisher-only results with a DOI on this page.');
    litUI.freeBusy = true;
    renderLibrary();
    let found = 0;
    for (const it of todo) {
      try {
        const r = await api.onlineFreeCopy(it.doi, email);
        const fileUrl = safeLink(r && r.fileUrl), pageUrl = safeLink(r && r.pageUrl);
        if (r && r.access === 'download' && fileUrl) { Object.assign(it, { access: 'download', fileUrl, fileExt: 'pdf' }); found++; }
        else if (r && r.access === 'online' && pageUrl) { Object.assign(it, { access: 'online', pageUrl }); found++; }
      } catch (e) { if (litError(e) === 'no internet connection') break; }
      await new Promise((res) => setTimeout(res, LIT_FREE_GAP_MS));
    }
    litUI.freeBusy = false;
    toast(found ? `Free copies found for ${found} of ${todo.length}.` : `No free copies are known for these ${todo.length}.`);
    if (state.mode === 'library' && libUI.tab === 'online') renderLibrary();
  }
  // a download that a tab, or a web app's window, put into the Library
  function readerSaved(m) {
    if (!m || typeof m !== 'object') return;
    if (Array.isArray(m.library) && m.library.length) {
      addLibraryFiles(m.library);
      const item = LIB().items.find((x) => x.file === m.library[0].file);
      if (item) dlNote(item.title, item.id);
      toast(`Saved to your Library: ${m.library.map((x) => `“${x.name || x.file}”`).join(', ')}`, item ? { label: 'Open', fn: () => openLibrary(item.id) } : undefined);
    }
    else if (m.downloads) { if (m.ok !== false) dlNote(m.downloads, null, true); toast(m.ok === false ? `Could not save “${m.downloads}”.` : `Saved to your Downloads folder: “${m.downloads}”`, m.ok === false ? undefined : { label: 'Show it', fn: () => dlShow(m.downloads) }); }
    else if (m.error) toast('The download did not work: ' + m.error);
  }
  // one small search per ticked source, to see which answer from this computer's network
  async function litCheckSources() {
    if (!api) return;
    const srcs = litSources();
    if (!srcs.length) return toast('Tick at least one source.');
    toast('Checking each source…');
    const answers = await Promise.allSettled(srcs.map((src) => api.onlineSearch(src, 'cell', false)));
    const lines = answers.map((a, i) => `${litSourceName(srcs[i])}: ${a.status === 'fulfilled' ? 'answered' : litError(a.reason)}`);
    litUI.notes = lines;
    litUI.counts = [];
    if (state.mode === 'library' && libUI.tab === 'online') renderLibrary();
  }
  function litRow(it) {
    const row = el('div', 'lit-row');
    row.dataset.lit = litKey(it);
    const badge = el('span', `lit-badge lit-${it.access}`, LIT_ACCESS[it.access][0]);
    badge.title = LIT_ACCESS[it.access][1];
    const title = el('button', 'lit-title', it.title);
    title.type = 'button';
    title.title = 'Show or hide the summary';
    title.setAttribute('aria-expanded', litUI.open.has(litKey(it)) ? 'true' : 'false');
    // shown and hidden in place, so the list stays where it was scrolled to
    title.onclick = () => {
      const k = litKey(it);
      const open = !litUI.open.has(k);
      if (open) litUI.open.add(k); else litUI.open.delete(k);
      title.setAttribute('aria-expanded', open ? 'true' : 'false');
      const had = main.querySelector('.lit-summary');
      if (had) had.remove();
      if (open) main.append(el('p', 'lit-summary', it.summary || 'No summary was given.'));
    };
    const from = [litSourceName(it.source), ...(it.also || []).map(litSourceName)].join(', ');
    const meta = el('div', 'set-hint', [...new Set([it.authors, it.venue, it.year, (it.also || []).length ? `found in ${from}` : from].filter(Boolean))].join(' · '));
    const main = el('div', 'lit-main');
    main.append(title, meta);
    if (litUI.open.has(litKey(it))) main.append(el('p', 'lit-summary', it.summary || 'No summary was given.'));
    const acts = el('div', 'lit-acts');
    const mine = litInLibrary(it);
    const act = (label, cls, fn, tip) => { const b = el('button', 'btn ' + cls, label); b.type = 'button'; if (tip) b.title = tip; b.onclick = () => fn(b); acts.append(b); };
    if (mine) act('Open', 'primary', () => openLibrary(mine.id), 'It is in your Library');
    else if (it.access === 'download' && !(dlFor(litKey(it)) && dlFor(litKey(it)).state !== 'done')) // else its row has Stop or Try again
      act('Download', 'primary', () => litDownload(it), 'Save it into your Library for offline reading');
    if (it.pageUrl) act('View in Library', 'ghost', () => browseHere(it.pageUrl, 'library', it.title), 'Shows the page here, in Library › Browser. A PDF you save there goes into your Library');
    if (it.pageUrl) act(it.access === 'paid' ? 'Publisher’s page' : it.access === 'online' ? 'Read online' : 'Open page', 'ghost', () => api.openExternal(it.pageUrl).catch(() => toast('Could not open the page.')), 'Opens in your web browser');
    if (!mine && it.access === 'paid' && it.doi) act('Find a free copy', 'ghost', (b) => litFreeCopy(it, b), 'Asks Unpaywall whether a free, legal copy exists anywhere');
    if (!mine) act('Save citation', 'ghost', () => litSaveCitation(it), 'Keep the details and summary in your Library, with room for your notes');
    const dl = !mine && dlFor(litKey(it));
    if (dl) { const box = el('div'); box.dataset.litDl = litKey(it); litDlFill(box, dl); main.append(box); }
    row.append(badge, main, acts);
    return row;
  }
  function litList(items) {
    const box = el('div', 'lit-list');
    const shown = items.filter((it) => (litUI.filter === 'all' || it.access === litUI.filter) && litInYears(it));
    if (!shown.length) box.append(el('p', 'set-hint lit-none', items.length ? 'Nothing here matches that filter.' : 'Nothing found.'));
    for (const it of shown) box.append(litRow(it));
    return box;
  }

  function litSide(side) {
    if (!litOn() || !litBooks()) side.append(el('h3', 'lib-h', 'Sources'));
    if (!litOn()) { side.append(el('p', 'set-hint lib-side-note', 'The online library is off. Nothing is fetched from the internet.')); return; }
    if (litBooks()) { bookSide(side); return litSideEnd(side); }
    for (const [id, name, what] of LIT_SOURCES) {
      const lab = el('label', 'lit-source');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = litSourceOn(id);
      cb.onchange = () => { state.settings.onlineSources = { ...state.settings.onlineSources, [id]: cb.checked }; save(); };
      lab.title = what;
      lab.append(cb, el('span', null, name));
      side.append(lab);
    }
    side.append(el('h3', 'lib-h', 'Show'));
    for (const [id, label] of [['all', 'Everything'], ...Object.entries(LIT_ACCESS).map(([k, v]) => [k, v[0]])]) {
      const b = el('button', 'lib-shelf' + (litUI.filter === id ? ' active' : ''));
      b.dataset.litFilter = id;
      b.append(el('span', 'name', label));
      if (LIT_ACCESS[id]) b.title = LIT_ACCESS[id][1];
      b.onclick = () => { litUI.filter = id; renderLibrary(); };
      side.append(b);
    }
    // years: a range kept for this run of the app
    side.append(el('h3', 'lib-h', 'Years'));
    const years = el('div', 'lit-years');
    const yr = (key, label) => { const i = el('input', 'input'); i.type = 'number'; i.min = '1500'; i.max = '2100'; i.placeholder = label; i.value = litUI[key]; i.id = `lit-${key}`; i.setAttribute('aria-label', label); i.onchange = () => { const v = i.value.trim(); litUI[key] = /^\d{4}$/.test(v) ? v : ''; renderLibrary(); }; return i; };
    years.append(yr('from', 'From'), el('span', 'set-hint', 'to'), yr('to', 'To'));
    side.append(years);
    const check = el('button', 'add-task', 'Check sources');
    check.id = 'lit-check';
    check.title = 'Runs one small search on each ticked source and says which answered';
    check.onclick = litCheckSources;
    side.append(check);
    litSideEnd(side);
  }
  function litSideEnd(side) {
    const off = el('button', 'add-task', 'Turn the online library off');
    off.onclick = () => { state.settings.onlineLibrary = false; litUI.results = null; save(); renderLibrary(); };
    side.append(off, el('p', 'set-hint lib-side-note', 'Needs internet. Only your search words are sent. What you download is kept on this computer.'));
  }

  function renderOnline() {
    const main = el('div', 'lib-main lit-main-view');
    if (!api) { main.append(el('div', 'lib-empty', 'The online library needs the desktop app.')); return main; }
    if (!litOn()) {
      const box = el('div', 'lib-empty lit-off');
      const on = el('button', 'btn primary', 'Turn on the online library');
      on.onclick = () => { state.settings.onlineLibrary = true; save(); renderLibrary(); };
      box.append(el('h2', null, 'Find papers and books online'), el('p', null, 'Search PubMed and PubMed Central, arXiv, Crossref, open-access journals and more, and look through free books from Project Gutenberg, the Internet Archive, Open Library, OAPEN and Wikisource. See what is free to download, free to read on the web, or only on a publisher’s page, and save the free ones into your Library to read offline.'),
        el('p', 'set-hint', 'This part needs internet and is off until you turn it on. Only the words you search for are sent. The rest of Helium Workspace keeps working offline either way.'), on);
      main.append(box);
      return main;
    }
    if (litBooks()) return renderBooks();
    const bar = el('form', 'lib-bar');
    const input = el('input', 'plain-input lib-search');
    input.type = 'search';
    input.id = 'lit-q';
    input.placeholder = 'Search papers, preprints and books online';
    input.maxLength = 300;
    input.value = litUI.q;
    input.setAttribute('aria-label', 'Search the online library');
    input.oninput = () => { litUI.q = input.value; };
    const go = el('button', 'btn primary', litUI.busy ? 'Searching…' : 'Search');
    go.type = 'submit';
    go.disabled = litUI.busy;
    bar.onsubmit = (e) => { e.preventDefault(); litSearch(); };
    const dls = el('button', 'tab-btn'); dls.type = 'button'; dls.id = 'lit-downloads'; dls.setAttribute('aria-label', 'Downloads'); dls.append(tabIcon('down')); dls.onclick = () => dlOpen();
    bar.append(litSwitch(), input, el('span', 'lit-net', 'needs internet'), go, dls);
    main.append(bar);
    const subjects = el('div', 'lit-subjects');
    subjects.setAttribute('role', 'group');
    subjects.setAttribute('aria-label', 'Subject');
    subjects.append(el('span', 'set-hint', 'Subject:'));
    for (const [id, label] of [['', 'Everything'], ...LIT_PRESETS]) {
      const b = el('button', 'btn ghost wg-mini' + ((state.settings.litPreset || '') === id ? ' on' : ''), label);
      b.type = 'button';
      b.dataset.preset = id;
      b.setAttribute('aria-pressed', (state.settings.litPreset || '') === id ? 'true' : 'false');
      b.onclick = () => litUsePreset(id);
      subjects.append(b);
    }
    main.append(subjects);
    const body = el('div', 'lit-body');
    main.append(body);
    for (const n of litUI.notes) body.append(el('div', 'wx-offline', n));
    if (litUI.results) {
      const head = el('div', 'lit-head');
      const back = el('button', 'btn ghost', '← Hot topics');
      back.onclick = () => { Object.assign(litUI, { q: '', results: null, notes: [] }); renderLibrary(); };
      const counts = Object.keys(LIT_ACCESS).map((k) => [k, litUI.results.filter((x) => x.access === k).length]).filter((x) => x[1]).map(([k, n]) => `${n} ${LIT_ACCESS[k][0].toLowerCase()}`).join(' · ');
      head.append(back, el('span', 'set-hint', litUI.results.length ? counts : ''));
      const per = (litUI.counts || []).map(([src, n, err]) => (err ? `${litSourceName(src)} failed` : `${litSourceName(src)} ${n}`)).join(' · ');
      if (per) head.append(el('span', 'set-hint lit-per', per));
      if (litUI.results.some((x) => x.access === 'paid' && x.doi)) {
        const free = el('button', 'btn ghost wg-mini', litUI.freeBusy ? 'Looking…' : 'Find free copies on this page');
        free.id = 'lit-free-all'; free.disabled = litUI.freeBusy;
        free.title = 'Asks Unpaywall about each publisher-only result with a DOI (up to 20)';
        free.onclick = () => litFreeAll(litUI.results.filter(litInYears));
        head.append(free);
      }
      body.append(head, litList(litUI.results));
      return main;
    }
    // hot topics: the newest items for the topics you follow
    const topics = state.settings.onlineTopics;
    if (!litUI.topic || !topics.includes(litUI.topic)) litUI.topic = topics[0] || null;
    const chips = el('div', 'lit-topics');
    chips.append(el('h3', 'lib-h', 'Hot topics'));
    for (const t of topics) {
      const chip = el('span', 'lit-chip' + (t === litUI.topic ? ' on' : ''));
      const pick = el('button', 'lit-chip-pick', t);
      pick.type = 'button';
      pick.onclick = () => { litUI.topic = t; renderLibrary(); };
      const x = el('button', 'lit-chip-x', '✕');
      x.type = 'button';
      x.setAttribute('aria-label', `Stop following ${t}`);
      x.onclick = () => litRemoveTopic(t);
      chip.append(pick, x);
      chips.append(chip);
    }
    const add = el('button', 'btn ghost wg-mini', '+ Topic');
    add.onclick = () => askName({ heading: 'Follow a topic', name: '', maxLength: 60, placeholder: 'e.g. bacteriophage therapy', onSave: litAddTopic });
    chips.append(add);
    body.append(chips);
    if (!topics.length) {
      const sug = el('div', 'lit-suggest');
      sug.append(el('p', 'set-hint', 'Pick a few topics and the newest papers, preprints and books for each will be waiting here. Some to start with:'));
      for (const t of litPresetOf() ? litPresetOf()[3] : LIT_SUGGESTED) { const b = el('button', 'btn ghost wg-mini', t); b.onclick = () => { litAddTopic(t); save(); renderLibrary(); }; sug.append(b); }
      body.append(sug);
      return main;
    }
    const cached = LIT().topics[litUI.topic];
    const head = el('div', 'lit-head');
    const loading = litUI.loading.has(litUI.topic);
    const refresh = el('button', 'btn ghost wg-mini', loading ? 'Updating…' : 'Refresh');
    refresh.disabled = loading;
    refresh.onclick = () => litRefreshTopic(litUI.topic, true);
    head.append(el('span', 'set-hint', cached && cached.at ? `Newest for “${litUI.topic}” · updated ${untilAgo(cached.at)} · refreshes by itself every 6 hours while the app is running` : loading ? 'Fetching the newest…' : 'Not fetched yet'), refresh);
    body.append(head);
    for (const n of (cached && cached.notes) || []) body.append(el('div', 'wx-offline', n));
    if (cached && cached.items.length) body.append(litList(cached.items.map(litClean).filter(Boolean)));
    litRefreshTopic(litUI.topic, false); // does nothing when the copy is fresh
    return main;
  }
  // Keeps followed topics fresh in the background: one stale topic per pass, so the services
  // are never hit in a burst. Does nothing while the online library is off.
  const LIT_AUTO_MS = 20 * MIN;
  function litAutoRefresh() {
    if (!api || !litOn()) return;
    const stale = state.settings.onlineTopics.find((t) => !LIT().topics[t] || Date.now() - LIT().topics[t].at >= LIT_STALE_MS);
    if (stale) litRefreshTopic(stale, false);
  }
  function wireOnline2() {
    setInterval(litAutoRefresh, LIT_AUTO_MS);
    setTimeout(litAutoRefresh, 20000); // shortly after start, once the app has settled
  }
