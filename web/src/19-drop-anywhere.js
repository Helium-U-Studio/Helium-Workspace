  // ---------- files dropped anywhere (3.0.1 test 4) ----------
  // Any file dropped anywhere in Helium is kept in the Library: on the shelf shown (in the
  // Library), else Books for e-books and Documents for the rest. On the Desktop it also gets an
  // icon where it was dropped. A place that does something with a file of its own (the notes
  // wall, a card's pictures, the Library, Sequence ID, the Lab's sequence box) takes the drop
  // first; it is not saved twice. Drops on a site page (Watch, Lab › Online, Library › Browser)
  // are taken by Rust, which has the file's path (site_drop in main.rs), and reported here.
  // Ownership: one veil element and one timer, both reused; no per-drop listeners.
  const DROP_ONE_CALL_MAX = 8 * 1024 * 1024; // up to this, a file goes over in one call
  const DROP_PART = 8 * 1024 * 1024; // past it, in parts of this size
  const DROP_VEIL_MS = 350; // the veil goes this long after the last dragover (a missed leave)
  const DROP_BOOK_EXT = new Set(['epub', 'mobi', 'azw', 'azw3', 'fb2', 'djvu', 'cbz', 'cbr']);
  const dropUI = { veil: null, timer: 0, saving: 0 };
  const dropShelf = (ext) => (state.mode === 'library' ? guessShelf(ext) : DROP_BOOK_EXT.has(String(ext).toLowerCase()) ? 'Books' : 'Documents');
  const hasFiles = (e) => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));

  /** Saves one File into the Library folder: in one call, or in parts for a big one. */
  async function librarySaveFile(f) {
    if (f.size <= DROP_ONE_CALL_MAX) return api.librarySave(f);
    const token = await api.libraryUploadBegin(f.name);
    try {
      for (let at = 0; at < f.size; at += DROP_PART) await api.libraryUploadPart(token, new Uint8Array(await f.slice(at, at + DROP_PART).arrayBuffer()));
      return await api.libraryUploadEnd(token);
    } catch (e) {
      api.libraryUploadAbort(token).catch(() => {});
      throw e;
    }
  }
  /**
   * Keeps dropped files in the Library and says so. opts.desktop: also an icon on the Desktop,
   * in that folder (null: the Desktop itself). opts.quiet: no toast (the caller says its own).
   * opts.folders: how many dropped things were folders (which a page cannot read).
   */
  async function dropToLibrary(files, opts = {}) {
    if (!api || !api.librarySave) { toast('Keeping files needs the desktop app.'); return []; }
    const list = [...files].filter(Boolean);
    if (!list.length && !opts.folders) return [];
    const big = list.reduce((n, f) => n + f.size, 0) > 50 * 1024 * 1024;
    if (big && !opts.quiet) toast(`Saving ${plural(list.length, 'file')} to your Library…`);
    dropUI.saving++;
    const saved = [];
    const failed = [];
    try {
      for (const f of list) {
        try { saved.push(await librarySaveFile(f)); } catch (e) { failed.push(`${f.name}: ${e && e.message || e}`); }
      }
    } finally { dropUI.saving--; }
    const added = [];
    addLibraryFiles(saved, { shelfFor: dropShelf, added });
    if (opts.desktop !== undefined) dropOnDesktop(added, opts.desktop);
    // 3.7.3: with Office in front, a dropped document or presentation is there to be worked on
    const work = state.mode === 'office' && !opts.quiet ? added.filter((x) => ofKind(x)) : [];
    if (work.length) { await ofOpen(work[0].id); if (added.length > 1 || failed.length || opts.folders) dropSaid(added, failed, opts.folders || 0, false); } else if (!opts.quiet) dropSaid(added, failed, opts.folders || 0, opts.desktop !== undefined);
    return added;
  }
  function dropSaid(added, failed, folders, onDesktop) {
    if (added.length) {
      const shelves = [...new Set(added.map((x) => x.shelf))];
      const where = `${shelves.length === 1 ? `“${shelves[0]}”` : 'its shelves'} in your Library${onDesktop ? ' and on the Desktop' : ''}`;
      toast(`Saved ${added.length === 1 ? `“${added[0].title}”` : plural(added.length, 'file')} to ${where}.`, added.length === 1 && ofKind(added[0]) ? { label: 'Open', fn: () => ofOpen(added[0].id) } : { label: 'Show', fn: () => dropShow(added) });
    }
    if (failed.length) toast(`${plural(failed.length, 'file')} could not be kept. ${failed[0]}`);
    if (folders) toast(`${plural(folders, 'folder')} cannot be dropped whole. Open ${folders === 1 ? 'it' : 'them'} and drop the files inside, or use Library › + Add files.`);
  }
  function dropShow(added) {
    setMode('library');
    libUI.tab = 'shelves'; libUI.shelf = added.length === 1 ? added[0].shelf : 'all'; libUI.open = added.length === 1 ? added[0].id : null;
    renderLibrary();
  }
  // a Desktop icon for each file, in the folder it was dropped in (Desktop items are capped)
  function dropOnDesktop(added, folder) {
    let n = 0;
    for (const it of added) {
      if (deskItems().length >= DESKTOP_MAX) break;
      deskItems().push({ id: uid(), kind: 'file', name: String(it.title || it.file).slice(0, 80), libFile: it.file, ext: String(it.ext || '').slice(0, 12), parent: folder || null });
      n++;
    }
    if (n) { save(); if (state.mode === 'desktop') renderDesktop(); }
    if (n < added.length) toast(`The Desktop holds ${DESKTOP_MAX} icons; ${added.length - n} of these are in the Library only.`);
  }
  function dropVeil(show) {
    clearTimeout(dropUI.timer);
    if (!dropUI.veil) {
      dropUI.veil = el('div', 'drop-veil');
      dropUI.veil.setAttribute('aria-hidden', 'true');
      dropUI.veil.append(el('div', 'drop-veil-card', 'Drop to keep it in your Library'));
      document.body.append(dropUI.veil);
    }
    dropUI.veil.classList.toggle('on', show);
    if (show) {
      dropUI.veil.firstChild.textContent = state.mode === 'desktop' ? 'Drop to keep it in your Library, with an icon here' : 'Drop to keep it in your Library';
      dropUI.timer = setTimeout(() => dropVeil(false), DROP_VEIL_MS);
    }
  }
  // what was dropped: the files, and how many folders (a page cannot read a folder's files)
  function droppedFiles(e) {
    const items = [...(e.dataTransfer.items || [])];
    const entries = items.map((i) => (i.kind === 'file' && i.webkitGetAsEntry ? i.webkitGetAsEntry() : null));
    const folders = entries.filter((x) => x && x.isDirectory).length;
    const files = [...e.dataTransfer.files].filter((f, k) => !(entries[k] && entries[k].isDirectory));
    return { files, folders };
  }
  // the page's own drop targets call preventDefault first; what they leave comes here
  document.addEventListener('dragover', (e) => {
    if (!hasFiles(e) || e.defaultPrevented) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    dropVeil(true);
  });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) dropVeil(false); });
  document.addEventListener('drop', (e) => {
    dropVeil(false);
    if (!hasFiles(e) || e.defaultPrevented) return;
    e.preventDefault(); // otherwise the web view opens the file in place of Helium
    const { files, folders } = droppedFiles(e);
    dropToLibrary(files, { folders, desktop: state.mode === 'desktop' ? deskUI.folder || null : undefined });
  });
  // a drop on a site page: Rust kept the files (it had their paths); file them here
  if (api && !PANE && api.onLibraryDropped) api.onLibraryDropped((got) => {
    const added = [];
    addLibraryFiles((got && got.items) || [], { shelfFor: dropShelf, added });
    dropSaid(added, got && got.error ? [got.error] : got && got.skipped ? [`${plural(got.skipped, 'item')} (folders, or files that could not be read)`] : [], 0, false);
  });
  window.heliumDiagnostics.dropToLibrary = (files, opts) => dropToLibrary(files, opts);
