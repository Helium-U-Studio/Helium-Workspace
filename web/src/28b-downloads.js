  // ---------- downloads (3.3.1): one list of everything being saved into the Library ----------
  // Where it is drawn: the Downloads box (the arrow in the browser bar, the button in Library ›
  // Online) and, for a search result, its own row. The files themselves are fetched and checked by
  // Rust (online.rs `download`), which reports progress. The list keeps the last DL_KEEP; it is in
  // the data file so a failed one can be tried again another day, and it is not an undo step.
  const DL_KEEP = 40;
  const DL_AT_ONCE = 3; // the rest wait their turn, to be polite to the sites
  const DL_STATES = ['running', 'waiting', 'done', 'failed', 'stopped'];
  const dlUI = { got: {}, listening: false };

  const cleanDownloads = (list) => (Array.isArray(list) ? list : []).filter((d) => d && typeof d.id === 'string' && typeof d.title === 'string' && DL_STATES.includes(d.state)).slice(-DL_KEEP).map((d) => ({
    id: d.id, title: d.title.slice(0, 200), url: safeLink(d.url), others: (Array.isArray(d.others) ? d.others : []).map(safeLink).filter(Boolean).slice(0, 5), ext: ['pdf', 'epub', 'txt'].includes(d.ext) ? d.ext : 'pdf',
    // one that was running when Helium closed did not finish
    state: d.state === 'running' || d.state === 'waiting' ? 'stopped' : d.state, error: String(d.error || '').slice(0, 300), at: Number.isFinite(d.at) ? d.at : 0, item: typeof d.item === 'string' ? d.item : null,
    shelf: typeof d.shelf === 'string' ? d.shelf : '', origin: d.origin && typeof d.origin === 'object' ? d.origin : null, page: safeLink(d.page), ...(d.folder === true ? { folder: true } : {}) }));
  const dlFind = (id) => state.downloads.find((d) => d.id === id) || null;
  const dlFor = (key) => [...state.downloads].reverse().find((d) => d.origin && d.origin.key === key) || null;
  const dlLive = () => state.downloads.filter((d) => d.state === 'running' || d.state === 'waiting');

  function dlListen() {
    if (dlUI.listening || !api || !api.onDownloadProgress) return;
    dlUI.listening = true;
    api.onDownloadProgress(({ id, got, total }) => { if (!dlFind(id)) return; dlUI.got[id] = { got, total }; dlPaint(); });
  }
  // Starts one. { url, ext, title, others?, shelf?, origin?, page? }. Resolves to the Library item, or null.
  function dlStart(o) {
    if (!api || !api.onlineDownload) { toast('This needs the desktop app.'); return Promise.resolve(null); }
    const url = safeLink(o.url);
    if (!url) { toast('That file has no address to download from.'); return Promise.resolve(null); }
    const same = state.downloads.find((d) => d.url === url && (d.state === 'running' || d.state === 'waiting'));
    if (same) { dlOpen(); return Promise.resolve(null); }
    const d = cleanDownloads([{ ...o, url, id: uid(), title: String(o.title || 'Download'), state: 'done', at: Date.now() }])[0];
    d.state = 'waiting';
    state.downloads = [...state.downloads, d].slice(-DL_KEEP);
    return dlRun(d);
  }
  async function dlRun(d) {
    dlListen();
    d.error = '';
    d.state = 'waiting';
    d.at = Date.now();
    state.downloads = [...state.downloads.filter((x) => x !== d), d]; // tried again: at the top of the list
    dlPaint();
    while (state.downloads.filter((x) => x.state === 'running').length >= DL_AT_ONCE) {
      await new Promise((r) => setTimeout(r, 300));
      if (d.state !== 'waiting') return null; // stopped while it waited
    }
    d.state = 'running';
    dlPaint();
    let item = null;
    try {
      const f = await api.onlineDownload({ id: d.id, url: d.url, others: d.others, ext: d.ext, title: d.title });
      item = { id: uid(), file: f.file, title: d.title, ext: f.ext || d.ext, size: f.size || 0, shelf: allShelves().includes(d.shelf) ? d.shelf : allShelves()[0], tags: ['downloaded'], added: new Date().toISOString(), pos: null };
      if (d.origin) item.origin = d.origin;
      LIB().items.push(item);
      d.state = 'done';
      d.item = item.id;
      const done = item.id;
      toast(`Saved “${d.title.slice(0, 60)}” to your Library. It now works offline.`, { label: 'Open', fn: () => openLibrary(done) });
    } catch (e) {
      const why = litError(e);
      d.state = why === 'stopped' ? 'stopped' : 'failed';
      d.error = why === 'stopped' ? '' : why;
      if (d.state === 'failed') toast(`Could not download: ${why}`, { label: 'Details', fn: () => dlOpen() });
    }
    delete dlUI.got[d.id];
    save(item ? undefined : { quiet: true });
    dlPaint();
    if (state.mode === 'library' && (libUI.tab === 'online' || libUI.tab === 'shelves') && !libUI.open) renderLibrary();
    return item;
  }
  function dlStop(id) {
    const d = dlFind(id);
    if (!d) return;
    if (d.state === 'waiting') { d.state = 'stopped'; return dlPaint(); }
    if (d.state === 'running' && api.onlineDownloadStop) api.onlineDownloadStop(id).catch(() => {});
  }
  // a file saved by the browser itself (a tab).
  // it is already in the Library, or (`folder`) in the Downloads folder under this name
  function dlNote(title, item, folder = false) {
    state.downloads = [...state.downloads, { id: uid(), ...(folder ? { folder: true } : {}), title: String(title).slice(0, 200), url: '', others: [], ext: 'pdf', state: 'done', error: '', at: Date.now(), item, shelf: '', origin: null, page: '' }].slice(-DL_KEEP);
    save({ quiet: true });
    dlPaint();
  }

  const dlShow = (name) => api.downloadShow(name).catch((e) => toast(String(e && e.message || e)));
  const dlHidden = (d) => (d.item && libItem(d.item) ? pvItemHidden(libItem(d.item)) || pvGoneLib(libItem(d.item)) : pvHides('title') || pvWordHit(d.title));
  function dlWords(d) {
    if (d.state === 'waiting') return 'Waiting for its turn';
    if (d.state === 'done' && d.folder) return 'In your Downloads folder';
    if (d.state === 'done') return d.item && libItem(d.item) ? 'In your Library' : 'Saved, and removed since';
    if (d.state === 'stopped') return 'Stopped';
    if (d.state === 'failed') return d.error || 'Failed';
    const p = dlUI.got[d.id];
    if (!p || !p.got) return 'Starting…';
    return p.total ? `${Math.min(99, Math.floor((p.got / p.total) * 100))}% of ${fmtBytes(p.total)}` : fmtBytes(p.got);
  }
  function dlActs(d, small) {
    const acts = el('div', 'dl-acts');
    const act = (label, cls, fn, tip) => { const b = el('button', `btn ${cls}${small ? ' wg-mini' : ''}`, label); b.type = 'button'; if (tip) b.title = tip; b.onclick = fn; acts.append(b); };
    if (d.state === 'running' || d.state === 'waiting') act('Stop', 'ghost', () => dlStop(d.id));
    else if (d.state === 'done' && d.item && libItem(d.item)) act('Open', 'primary', () => { dlClose(); openLibrary(d.item); });
    else if (d.state === 'done' && d.folder) act('Show it', 'primary', () => dlShow(d.title), 'Opens your Downloads folder with this file selected');
    else {
      if (d.url) act('Try again', 'primary', () => dlRun(d));
      if (d.page) act('Open its page', 'ghost', () => { dlClose(); browseHere(d.page, 'library', d.title); }, 'Opens the page here, in Library › Browser. A PDF you save there goes into your Library too.');
    }
    return acts;
  }
  function dlRow(d) {
    const row = el('div', `dl-row dl-${d.state}`);
    row.dataset.dl = d.id;
    const main = el('div', 'dl-main');
    const p = dlUI.got[d.id];
    main.append(el('div', 'dl-title', dlHidden(d) ? PV_BAR : d.title), el('div', 'set-hint', dlWords(d)));
    if (d.state === 'running') {
      const bar = el('progress', 'dl-bar');
      if (p && p.total) { bar.max = p.total; bar.value = p.got; }
      bar.setAttribute('aria-label', 'Download progress');
      main.append(bar);
    }
    row.append(main, dlActs(d));
    return row;
  }
  // The Downloads box. Built when opened and emptied when closed, so nothing of it stays behind.
  function dlOpen() {
    const o = $('#dl-overlay');
    o.hidden = false;
    dlPaint();
    const x = $('#dl-close');
    x.onclick = dlClose;
    o.onmousedown = (e) => { if (e.target === o) dlClose(); };
    o.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dlClose(); } };
    $('#dl-clear').onclick = () => { state.downloads = dlLive(); save({ quiet: true }); dlPaint(); };
    x.focus();
  }
  function dlClose() {
    const o = $('#dl-overlay');
    if (o.hidden) return;
    o.hidden = true;
    $('#dl-list').replaceChildren();
    o.onmousedown = o.onkeydown = null;
  }
  window.heliumDiagnostics.saved = () => state.downloads.filter((d) => d.folder).map((d) => d.title);
  // everything on screen that shows a download, painted where it is
  function dlPaint() {
    if (!$('#dl-overlay').hidden) {
      const list = [...state.downloads].reverse();
      const box = $('#dl-list');
      const focus = document.activeElement && box.contains(document.activeElement);
      box.replaceChildren(...(list.length ? list.map(dlRow) : [el('p', 'set-hint dl-none', 'Nothing yet. Papers and books you download from Library › Online or from a web page show here.')]));
      $('#dl-clear').hidden = list.length === dlLive().length;
      if (focus) $('#dl-close').focus();
    }
    for (const n of document.querySelectorAll('.lit-dl[data-lit-dl]')) { const d = dlFor(n.dataset.litDl); if (d) litDlFill(n, d); }
    bookProgress();
    dlBadge();
  }
  function dlBadge() {
    const n = dlLive().length;
    for (const b of document.querySelectorAll('#tab-downloads, #lit-downloads')) { b.classList.toggle('busy', n > 0); b.title = n ? `Downloads (${n} running)` : 'Downloads'; }
  }
  // the line under a search result while its file is being fetched, or when it could not be
  function litDlFill(box, d) {
    const p = dlUI.got[d.id];
    box.className = `lit-dl dl-${d.state}`;
    box.replaceChildren();
    if (d.state === 'done') return;
    box.append(el('span', 'set-hint', d.state === 'failed' ? `Could not download it: ${d.error}` : dlWords(d)));
    if (d.state === 'running') { const bar = el('progress', 'dl-bar'); if (p && p.total) { bar.max = p.total; bar.value = p.got; } bar.setAttribute('aria-label', 'Download progress'); box.append(bar); }
    box.append(dlActs(d, true));
  }
  window.heliumDiagnostics.downloads = () => state.downloads.map((d) => ({ ...d }));
