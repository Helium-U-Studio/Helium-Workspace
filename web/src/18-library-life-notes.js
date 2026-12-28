  // ---------- Library and Life Notes ----------
  // The Library keeps any file offline (copied into the app's folder). Life Notes is a small forum
  // of things learned: topics on the left, posts in the middle, the post itself on the right.
  const LIB = () => state.library;
  const LIFE = () => state.life;
  const DEFAULT_SHELVES = ['Books', 'Journals & papers', 'Documents', 'Personal'];
  const libUI = { tab: 'shelves', shelf: 'all', q: '', open: null, hits: null, sort: 'added' };
  const lifeUI = { topic: 'all', post: null, q: '' };
  const LIFE_CLIPS_MAX = 20; // recordings kept on one Life Note
  const escH = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const EXT_KIND = {
    pdf: 'pdf', epub: 'epub',
    txt: 'text', text: 'text', md: 'md', markdown: 'md', docx: 'office', dotx: 'office', docm: 'office', pptx: 'office', potx: 'office', pptm: 'office', xlsx: 'office', xltx: 'office', xlsm: 'office', xls: 'office', rtf: 'text', html: 'text', htm: 'text', xhtml: 'text', log: 'text', tex: 'text', bib: 'text', ris: 'text', srt: 'text', vtt: 'text', nfo: 'text',
    fasta: 'seq', fa: 'seq', fna: 'seq', faa: 'seq', ffn: 'seq', frn: 'seq', fas: 'seq', fastq: 'seq', fq: 'seq',
    // 3.0.1 test 4: every sequence format seqformats.js reads
    fsa: 'seq', mpfa: 'seq', seq: 'seq', gb: 'seq', gbk: 'seq', genbank: 'seq', gbff: 'seq', embl: 'seq', aln: 'seq', clustal: 'seq', sto: 'seq', stk: 'seq', nex: 'seq', nexus: 'seq', phy: 'seq', phylip: 'seq', sam: 'seq', ab1: 'seq', abi: 'seq', scf: 'seq', dna: 'seq', pir: 'seq',
    csv: 'table', tsv: 'table',
    png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', bmp: 'image', avif: 'image', svg: 'image',
    mp3: 'audio', m4a: 'audio', aac: 'audio', ogg: 'audio', oga: 'audio', wav: 'audio', flac: 'audio',
    mp4: 'video', m4v: 'video', webm: 'video', mov: 'video', ogv: 'video',
  };
  const CODE_EXT = new Set(['json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'gff', 'gff3', 'gtf', 'vcf', 'bed', 'pdb', 'nwk', 'lua', 'luau', 'py', 'js', 'ts', 'rs', 'c', 'h', 'cpp', 'java', 'cs', 'sh', 'bat', 'ps1', 'sql', 'r', 'css']);
  const kindOf = (it) => (it.written ? 'written' : EXT_KIND[it.ext]) || (CODE_EXT.has(it.ext) ? 'code' : 'other');
  const KIND_LABEL = { written: 'Written here', pdf: 'PDF', epub: 'Book', text: 'Document', md: 'Document', office: 'Office', seq: 'Sequences', table: 'Table', code: 'Data', image: 'Picture', audio: 'Sound', video: 'Video', other: 'File' };
  const KIND_COLOR = { written: '#c9a227', pdf: '#e5534b', epub: '#7c9cff', text: '#5b8def', md: '#5b8def', office: '#e8683c', seq: '#3fb67d', table: '#2fa7a0', code: '#9aa3b2', image: '#d96fb0', audio: '#e8a23b', video: '#a77bf3', other: '#6b7280' };
  const fmtSize = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : b < 1073741824 ? `${(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(2)} GB`);
  const libItem = (id) => LIB().items.find((x) => x.id === id);
  const allShelves = () => LIB().shelves;

  function guessShelf(ext) {
    if (libUI.shelf !== 'all' && allShelves().includes(libUI.shelf)) return libUI.shelf;
    return ext === 'epub' ? 'Books' : 'Documents';
  }
  function addLibraryFiles(files, opts = {}) {
    if (!files || !files.length) return 0;
    const now = new Date().toISOString();
    for (const f of files) {
      const it = { id: uid(), file: f.file, title: f.name || f.file, ext: f.ext || '', size: f.size || 0, shelf: opts.shelf || (opts.shelfFor ? opts.shelfFor(f.ext) : guessShelf(f.ext)), tags: opts.starter ? ['starter'] : [], added: now, pos: null };
      LIB().items.push(it);
      if (opts.added) opts.added.push(it); // 3.0.1 test 4: who asked gets the new items back
    }
    save();
    if (state.mode === 'library') renderLibrary(); else if (state.mode === 'office' && !ofNow()) render();
    return files.length;
  }
  async function importLibrary() {
    if (!api) return toast('The Library needs the desktop app.');
    try {
      const r = await api.libraryImport();
      const n = addLibraryFiles(r.items);
      if (n) toast(`Added ${plural(n, 'file')} to your Library.`);
      if (r.skipped) toast(`${plural(r.skipped, 'file')} couldn’t be copied.`);
    } catch (e) { toast('Could not add that: ' + (e.message || e)); }
  }
  // dropped on the Library itself: the same as anywhere else (19-drop-anywhere.js), onto the shelf shown
  const dropLibrary = (files) => dropToLibrary(files);
  function deleteLibrary(ids) {
    const set = new Set(ids);
    const gone = LIB().items.filter((x) => set.has(x.id));
    if (!gone.length) return;
    const before = snapshot();
    LIB().items = LIB().items.filter((x) => !set.has(x.id));
    LIB().trash = [...(LIB().trash || []), ...gone.map((x) => x.file).filter(Boolean)]; // files are removed at the next start, so Ctrl + Z still works
    if (set.has(libUI.open)) libUI.open = null;
    libSel.clear();
    save();
    renderLibrary();
    undoable(`Removed ${plural(gone.length, 'item')} from the Library`, before);
  }
  function libraryDeleteKey() {
    if (state.mode !== 'library') return false;
    if (libUI.tab === 'online') return true; // nothing here is yours to delete
    if (libUI.tab === 'cards' || libUI.tab === 'sheets' || libUI.tab === 'vault' || libUI.tab === 'code') return true; // deleted with their own buttons, never by a stray Del
    if (libUI.tab === 'life') {
      const row = underPointer() && underPointer().closest('.life-row[data-post]');
      if (row) deleteLifePost(row.dataset.post);
      return true;
    }
    if (libSel.size) { deleteLibrary([...libSel]); return true; }
    const n = underPointer() && underPointer().closest('.lib-item[data-lib]');
    if (n) deleteLibrary([n.dataset.lib]);
    return true;
  }
  function libraryMenu(t) {
    if (state.mode !== 'library') return null;
    if (libUI.tab === 'cards') return flashMenu(t);
    if (libUI.tab === 'code') return codeMenu(t);
    if (libUI.tab === 'sheets' || libUI.tab === 'vault') return null;
    if (libUI.tab === 'online' || libUI.tab === 'graph') return null;
    const post = t.closest('.life-row[data-post]');
    if (post) {
      const p = LIFE().posts.find((x) => x.id === post.dataset.post);
      if (!p) return null;
      return [{ label: 'Open', fn: () => { lifeUI.post = p.id; renderLibrary(); } }, { label: 'Quick Look', key: 'Space', fn: () => qlOpen({ kind: 'life', id: p.id }) }, { label: p.pinned ? 'Unpin' : 'Pin', fn: () => { p.pinned = !p.pinned; save(); renderLibrary(); } }, null,
        ...vTopics().filter((tp) => tp.id !== p.topic).map((tp) => ({ label: `Move to: ${tp.name}`, fn: () => { p.topic = tp.id; save(); renderLibrary(); } })), null,
        pvSensitiveRow([p], renderLibrary), pvHideRow(p.id, renderLibrary, 'this note'), boxRow(p.id),
        { label: 'Delete', key: 'Del', danger: true, fn: () => deleteLifePost(p.id) }];
    }
    const topic = t.closest('.lib-shelf[data-topic]');
    if (topic && topic.dataset.topic !== 'all') {
      const tp = LIFE().topics.find((x) => x.id === topic.dataset.topic);
      return tp && [{ label: 'Rename…', fn: () => askName({ heading: 'Rename topic', name: tp.name, onSave: (n) => { tp.name = n; save(); renderLibrary(); } }) },
        pvHideRow(tp.id, () => { if (PV.on && lifeUI.topic === tp.id) { lifeUI.topic = 'all'; lifeUI.post = null; } renderLibrary(); }, 'this topic and its notes'),
        { label: 'Delete topic…', danger: true, fn: () => askConfirm(`Delete the topic “${tp.name}” and its ${plural(LIFE().posts.filter((p) => p.topic === tp.id).length, 'post')}?`, 'Delete topic', () => {
          const before = snapshot();
          LIFE().posts = LIFE().posts.filter((p) => p.topic !== tp.id);
          LIFE().topics = LIFE().topics.filter((x) => x !== tp);
          lifeUI.topic = 'all'; lifeUI.post = null;
          save(); renderLibrary(); undoable('Deleted topic', before);
        }) }];
    }
    const bcNode = t.closest('.lib-case[data-case]');
    if (bcNode) { const bc = libCases().find((c) => c.id === bcNode.dataset.case); return bc ? bookcaseMenu(bc) : null; }
    const shelf = t.closest('.lib-shelf[data-shelf]');
    const shelfGone = (name) => () => { if (PV.on && libUI.shelf === name) { libUI.shelf = 'all'; libUI.open = null; } renderLibrary(); };
    if (shelf && shelf.dataset.shelf !== 'all' && DEFAULT_SHELVES.includes(shelf.dataset.shelf)) { const m = [...shelfCaseMenu(shelf.dataset.shelf), pvShelfHideRow(shelf.dataset.shelf, shelfGone(shelf.dataset.shelf))]; return m; }
    if (shelf && !['all', ...DEFAULT_SHELVES].includes(shelf.dataset.shelf)) {
      const name = shelf.dataset.shelf;
      return [...shelfCaseMenu(name), pvShelfHideRow(name, shelfGone(name)), null, { label: 'Rename…', fn: () => askName({ heading: 'Rename shelf', name, onSave: (n) => {
        if (allShelves().includes(n)) return toast('There’s already a shelf with that name.');
        LIB().shelves = allShelves().map((s) => (s === name ? n : s));
        LIB().items.forEach((x) => { if (x.shelf === name) x.shelf = n; });
        libCases().forEach((c) => { c.shelves = c.shelves.map((s) => (s === name ? n : s)); });
        if (libUI.shelf === name) libUI.shelf = n;
        save(); renderLibrary();
      } }) }, { label: 'Delete shelf (keeps its files)', danger: true, fn: () => {
        LIB().shelves = allShelves().filter((s) => s !== name);
        LIB().items.forEach((x) => { if (x.shelf === name) x.shelf = 'Documents'; });
        libCases().forEach((c) => { c.shelves = c.shelves.filter((s) => s !== name); });
        libUI.shelf = 'all';
        save(); renderLibrary();
      } }];
    }
    const node = t.closest('.lib-item[data-lib]');
    if (node) {
      if (!libSel.has(node.dataset.lib)) { libSel.clear(); paintPicked(); }
      const ids = libSel.size > 1 ? [...libSel] : [node.dataset.lib];
      const it = libItem(node.dataset.lib);
      const one = ids.length === 1;
      return [one && { label: 'Open', fn: () => openLibrary(it.id) }, one && ofKind(it) && it.ext !== 'xls' && !pvItemHidden(it, 'body') && { label: 'Read as plain text', fn: () => { libUI.open = it.id; renderLibrary(); } },
        one && isWritten(it) && !pvItemHidden(it, 'body') && { label: 'Make a Word document of it', fn: () => ofFromHtml(it.title, it.html) }, one && { label: 'Quick Look', key: 'Space', fn: () => qlOpen({ kind: 'lib', id: it.id }) },
        one && { label: 'Open in its usual program', fn: () => api && api.libraryOpen(it.file).catch((e) => toast('Could not open it: ' + e)) },
        pvSensitiveRow(ids.map(libItem), renderLibrary), one && pvHideRow(it.id, () => { if (PV.on && libUI.open === it.id) libUI.open = null; renderLibrary(); }, 'this item'), boxRow(one && it.id),
        one && !pvItemHidden(it) && { label: 'Rename…', fn: () => askName({ heading: 'Rename', name: it.title, maxLength: 160, onSave: (n) => { it.title = n; save(); renderLibrary(); } }) },
        { label: one ? 'Tags…' : `Tags for ${ids.length} items…`, fn: () => askName({ heading: 'Tags (separate with commas)', name: one ? (it.tags || []).join(', ') : '', maxLength: 200, placeholder: 'e.g. philosophy, to read', onSave: (v) => {
          const tags = [...new Set(v.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean))].slice(0, 12);
          ids.forEach((id) => { const x = libItem(id); if (x) x.tags = tags; });
          save(); renderLibrary();
        } }) }, null,
        !!(one && it.file && !isWritten(it)) && { label: 'Move to the vault…', fn: () => moveToVault(it) },
        !!(one && it.file && (it.ext || '').toLowerCase() === 'pdf') && { label: 'Save a copy with a password…', fn: () => pdfProtectForm(it) },
        ...allShelves().filter((s) => !one || s !== it.shelf).map((s) => ({ label: `Move to: ${s}`, fn: () => { ids.forEach((id) => { const x = libItem(id); if (x) x.shelf = s; }); libSel.clear(); save(); renderLibrary(); } })), null,
        { label: one ? 'Delete' : `Delete ${ids.length} items`, key: 'Del', danger: true, fn: () => deleteLibrary(ids) }];
    }
    if (t.closest('.lib-main') && libUI.tab === 'shelves') return [{ label: 'Add files…', fn: importLibrary }, { label: 'New shelf…', fn: newShelf }];
    return null;
  }
  function newShelf() {
    askName({ heading: 'New shelf', name: '', onSave: (n) => {
      if (allShelves().includes(n)) return toast('There’s already a shelf with that name.');
      LIB().shelves.push(n); libUI.shelf = n; save(); renderLibrary();
    } });
  }
  function openLibrary(id) {
    const it = LIB().items.find((x) => x.id === id);
    if (it && pvItemHidden(it, 'body')) return toast('That is hidden while Private is on.', undefined, { safe: true });
    if (it && ofKind(it)) return void ofOpen(id); // Word, PowerPoint and Excel files open in Office (56-office.js)
    libUI.open = id;
    libUI.tab = 'shelves'; // from the Online tab too, where "Open" after a download is pressed
    if (state.mode !== 'library') setMode('library'); else renderLibrary();
  }

  // ----- the side list (shelves, or Life Notes topics)
  function renderLibrarySide() {
    librarySideNow();
    $('#side-library').append(...boxStubs({ shelves: ['item'], life: ['post'], cards: ['deck'], sheets: ['sheet'] }[libUI.tab] || [])); // what is locked with its name shown
  }
  function librarySideNow() {
    const side = $('#side-library');
    side.replaceChildren();
    const row = (label, count, active, data, onClick, color) => {
      const b = el('button', 'lib-shelf' + (active ? ' active' : ''));
      Object.assign(b.dataset, data);
      if (color) { const d = el('span', 'wg-dot'); d.style.background = color; b.append(d); }
      b.append(el('span', 'name', label), el('span', 'count', count || ''));
      b.onclick = onClick;
      return b;
    };
    if (libUI.tab === 'cards') return flashSide(side);
    if (libUI.tab === 'sheets') return sheetsSide(side);
    if (libUI.tab === 'code') return codeSide(side);
    if (libUI.tab === 'vault') return vaultSide(side);
    if (libUI.tab === 'online') return litSide(side);
    if (libUI.tab === 'browser') return; // the browser's own panel (renderWatch draws it), as in Watch
    if (libUI.tab === 'life') {
      side.append(el('h3', 'lib-h', 'Topics'));
      const posts = vPosts();
      side.append(row('All notes', posts.length, lifeUI.topic === 'all', { topic: 'all' }, () => { lifeUI.topic = 'all'; lifeUI.post = null; renderLibrary(); }));
      for (const tp of vTopics()) {
        side.append(row(tp.name, posts.filter((p) => p.topic === tp.id).length, lifeUI.topic === tp.id, { topic: tp.id }, () => { lifeUI.topic = tp.id; lifeUI.post = null; renderLibrary(); }, tp.color));
      }
      const add = el('button', 'add-task', '+ New topic');
      add.onclick = () => askName({ heading: 'New topic', name: '', onSave: (n) => { const tp = { id: uid(), name: n, color: COLORS[LIFE().topics.length % COLORS.length] }; LIFE().topics.push(tp); lifeUI.topic = tp.id; save(); renderLibrary(); } });
      side.append(add);
      return;
    }
    const items = vLibItems();
    const shelfRow = (s, inside) => {
      const b = row(s, items.filter((x) => x.shelf === s).length, libUI.shelf === s, { shelf: s }, () => { libUI.shelf = s; libUI.open = null; renderLibrary(); });
      if (inside) b.classList.add('in-case');
      return b;
    };
    side.append(row('Everything', items.length, libUI.shelf === 'all', { shelf: 'all' }, () => { libUI.shelf = 'all'; libUI.open = null; renderLibrary(); }));
    // bookcases first, each with its shelves under it
    const cases = libCases().filter((c) => !pvGoneCase(c));
    if (cases.length) side.append(el('h3', 'lib-h', 'Bookcases'));
    for (const bc of cases) {
      const shelves = bc.shelves.filter((s) => allShelves().includes(s) && !pvGoneShelf(s));
      const head = el('button', 'lib-shelf lib-case' + (libUI.shelf === 'case:' + bc.id ? ' active' : ''));
      head.dataset.case = bc.id;
      head.title = 'Shows everything in this bookcase. Right-click for more.';
      head.append(el('span', 'name', bc.name), el('span', 'count', items.filter((x) => shelves.includes(x.shelf)).length || ''));
      head.onclick = () => { libUI.shelf = 'case:' + bc.id; libUI.open = null; renderLibrary(); };
      side.append(head);
      for (const s of shelves) side.append(shelfRow(s, true));
      if (!shelves.length) side.append(el('p', 'set-hint in-case lib-case-empty', 'Empty. Right-click a shelf to move it here.'));
    }
    side.append(el('h3', 'lib-h', cases.length ? 'Other shelves' : 'Shelves'));
    for (const s of allShelves().filter((x) => !caseOfShelf(x) && !pvGoneShelf(x))) side.append(shelfRow(s, false));
    const add = el('button', 'add-task', '+ New shelf');
    add.onclick = newShelf;
    const addCase = el('button', 'add-task', '+ New bookcase');
    addCase.title = 'A bookcase is a broad category that holds shelves';
    addCase.onclick = newBookcase;
    side.append(add, addCase);
    const tags = [...new Set(items.flatMap((x) => x.tags || []))].filter((t) => !pvWordHit(t) || !PV.on).sort();
    if (tags.length) {
      side.append(el('h3', 'lib-h', 'Tags'));
      const box = el('div', 'lib-tags');
      for (const tg of tags) {
        const b = el('button', 'lib-tag' + (libUI.q === `#${tg}` ? ' on' : ''), `#${tg}`);
        b.onclick = () => { libUI.q = libUI.q === `#${tg}` ? '' : `#${tg}`; libUI.hits = null; libUI.open = null; renderLibrary(); };
        box.append(b);
      }
      side.append(box);
    }
    side.append(el('p', 'set-hint lib-side-note', 'Everything here is kept on this computer and works offline.'));
  }

  let libSearchTimer = 0;
  // a redraw keeps the page where it was and the control you pressed in focus (00-core.js)
  function renderLibrary() {
    // a class and not `:has(.code-page)` in the styles: with that, every change inside #view would
    // have the browser look at the style of everything in it again
    return keepPlace(() => { const r = renderLibraryNow(); $('#view').classList.toggle('has-code', !!$('#view .code-page')); return r; }, $('#view'));
  }
  function renderLibraryNow() {
    // something picked before Private went on that is now on the hide-list: back to the start
    if (PV.on) {
      if (libUI.open && (libItem(libUI.open) ? pvGoneLib(libItem(libUI.open)) : false)) libUI.open = null;
      if (libUI.shelf.startsWith('case:') ? pvGoneCase(libCases().find((c) => c.id === libUI.shelf.slice(5))) : (libUI.shelf !== 'all' && pvGoneShelf(libUI.shelf))) libUI.shelf = 'all';
      const tp = LIFE().topics.find((t) => t.id === lifeUI.topic);
      if (tp && pvGoneTopic(tp)) { lifeUI.topic = 'all'; lifeUI.post = null; }
      const po = LIFE().posts.find((p) => p.id === lifeUI.post);
      if (po && pvGonePost(po)) lifeUI.post = null;
    }
    // a different item, tab or nothing open: the PDF reader lets its document go
    // leaving the Vault tab lets go of the file shown from it; a PDF stays only while it is shown
    if (libUI.tab !== 'browser' && watchUI.surface === 'library') watchLeave(); // its tabs are hidden, not closed
    if (libUI.tab !== 'vault') vaultClear();
    if (libUI.tab !== 'code') codeLeave(); // its editor goes; open files and their undo stay
    const pdfKept = pdfNow && ((libUI.tab === 'shelves' && libUI.open === pdfNow.id) || (libUI.tab === 'vault' && vaultUI.view && pdfNow.id === 'vault:' + vaultUI.view.id));
    if (pdfNow && !pdfKept) pdfClose();
    document.querySelectorAll('#lib-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.libTab === libUI.tab));
    const shownTab = document.querySelector('#lib-tabs button.active');
    if (shownTab) stripReveal(shownTab);
    libTabsEdges();
    renderLibrarySide();
    const view = $('#view');
    releaseLifeClips();
    if (libUI.tab === 'cards') return view.replaceChildren(renderFlash());
    if (libUI.tab === 'sheets') return view.replaceChildren(renderSheets());
    if (libUI.tab === 'code') return view.replaceChildren(renderCode());
    if (libUI.tab === 'vault') return view.replaceChildren(renderVault());
    if (libUI.tab === 'online') return view.replaceChildren(renderOnline());
    // the browser (3.0.1): the Library's own collections of sites, drawn by the Watch engine
    if (libUI.tab === 'browser') return renderWatch('library');
    if (libUI.tab === 'life') return view.replaceChildren(renderLife());
    if (libUI.tab === 'graph') return view.replaceChildren(renderGraph());
    const it = libUI.open && libItem(libUI.open);
    if (it) return view.replaceChildren(isWritten(it) ? renderDocEditor(it) : renderReader(it));
    libUI.open = null;
    const main = el('div', 'lib-main');
    const bar = el('div', 'lib-bar');
    const search = el('input', 'plain-input lib-search');
    search.type = 'search';
    search.placeholder = 'Search titles, tags and the text inside your files';
    search.value = libUI.q;
    search.addEventListener('input', () => {
      libUI.q = search.value;
      libUI.hits = null;
      clearTimeout(libSearchTimer);
      paintGrid();
      const q = search.value.trim();
      if (api && q.length >= 2 && !q.startsWith('#')) {
        libSearchTimer = setTimeout(async () => {
          try { const hits = await api.librarySearch(q); if (libUI.q.trim() === q) { libUI.hits = new Map(hits.map((h) => [h.file, h])); paintGrid(); } } catch { /* search is best-effort */ }
        }, 250);
      }
    });
    const sort = el('select', 'lib-sort');
    for (const [v, l] of [['added', 'Newest first'], ['title', 'A to Z'], ['kind', 'By kind'], ['size', 'Biggest first']]) sort.append(new Option(l, v));
    sort.value = libUI.sort;
    sort.onchange = () => { libUI.sort = sort.value; paintGrid(); };
    const add = el('button', 'btn primary', '+ Add files');
    add.title = 'Any kind of file. A copy is kept in the app’s folder.';
    add.onclick = importLibrary;
    const write = el('button', 'btn', '+ New document');
    write.title = 'Write a document here, with headings, pictures and links';
    write.onclick = templateMenu;
    const cite = el('button', 'btn ghost', 'Citations');
    cite.title = 'Export a reference list as RIS or BibTeX';
    cite.onclick = citationMenu;
    bar.append(search, sort, cite, write, add);
    const grid = el('div', 'lib-grid');
    main.append(bar, grid);
    const paintGrid = () => {
      const q = libUI.q.trim().toLowerCase();
      let items = vLibItems().filter(inLibraryFilter);
      if (q.startsWith('#')) items = items.filter((x) => (x.tags || []).includes(q.slice(1)));
      else if (q) items = items.filter((x) => x.title.toLowerCase().includes(q) || (x.tags || []).some((t) => t.includes(q)) || x.ext === q || (libUI.hits && x.file && libUI.hits.has(x.file)) || (x.written && docText(x).toLowerCase().includes(q)));
      const by = { added: (a, b) => (b.added || '').localeCompare(a.added || ''), title: (a, b) => a.title.localeCompare(b.title), kind: (a, b) => kindOf(a).localeCompare(kindOf(b)) || a.title.localeCompare(b.title), size: (a, b) => b.size - a.size }[libUI.sort];
      items = [...items].sort(by);
      grid.replaceChildren();
      if (!items.length) {
        const empty = el('div', 'lib-empty');
        empty.append(el('p', null, vLibItems().length ? 'Nothing matches.' : 'Your Library is empty.'), el('p', 'set-hint', 'Press + Add files, or drag files in here: books, papers, documents, FASTA files, pictures, recordings, videos — anything.'));
        grid.append(empty);
      }
      for (const x of items) {
        const k = kindOf(x);
        const card = el('div', 'lib-item' + (libSel.has(x.id) ? ' picked' : ''));
        card.dataset.lib = x.id;
        const badge = el('div', 'lib-badge', x.written ? 'DOC' : (x.ext || '?').slice(0, 5).toUpperCase());
        badge.style.backgroundColor = KIND_COLOR[k];
        if (['written', 'md', 'text', 'epub', 'office'].includes(k) && !pvItemHidden(x) && Paper.coverOf(x)) { badge.style.backgroundImage = coverCss(x, true); badge.classList.add('art'); }
        if (!pvItemHidden(x) && Paper.cleanIcon(x.icon)) badge.append(el('span', 'lib-face', Paper.cleanIcon(x.icon)));
        const info = el('div', 'lib-info');
        info.append(el('div', 'lib-title', pvItem(x, x.title)));
        const hit = !pvItemHidden(x) && libUI.hits && libUI.hits.get(x.file); // a snippet would show a hidden item's text
        info.append(el('div', 'set-hint', `${KIND_LABEL[k]} · ${fmtSize(x.size)} · ${x.shelf}${x.pos && x.pos.pct ? ` · ${Math.round(x.pos.pct * 100)}% read` : ''}`));
        if (hit) info.append(el('div', 'lib-snip', `“…${hit.snippet}…” (${hit.count}×)`));
        else if ((x.tags || []).length) info.append(el('div', 'lib-item-tags', x.tags.map((t) => `#${t}`).join(' ')));
        card.append(badge, info);
        card.onclick = () => openLibrary(x.id);
        grid.append(card);
      }
    };
    paintGrid();
    // files dropped in from Explorer / Finder
    main.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; main.classList.add('drop-here'); } });
    main.addEventListener('dragleave', (e) => { if (e.target === main) main.classList.remove('drop-here'); });
    main.addEventListener('drop', (e) => { main.classList.remove('drop-here'); if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); dropLibrary([...e.dataTransfer.files]); } });
    view.replaceChildren(main);
  }

  // ----- viewers
  const mdToHtml = (src) => Markdown.toHtml(src); // web/markdown.js (3.7.0); what it gives still goes through sanitize()
  // 3.0.1 test 4: the records come from seqformats.js (any format); this adds what the view shows
  function seqRecStats(parsed) {
    const recs = parsed.records.map((r) => ({ name: r.name, seq: String(r.seq).replace(/[-.~*\s]/g, '') }));
    for (const r of recs) {
      const s = r.seq.toUpperCase();
      let gc = 0, nuc = 0;
      for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c === 71 || c === 67) { gc++; nuc++; } else if (c === 65 || c === 84 || c === 85 || c === 78) nuc++; }
      r.len = s.length;
      r.nucleotide = s.length > 0 && nuc / s.length > 0.9;
      r.gc = r.nucleotide && nuc ? gc / nuc : null;
    }
    return recs;
  }
  function parseCsv(text, sep) {
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && cell === '') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; if (rows.length > 3000) break; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  let posTimer = 0;
  const savePos = (it, pos) => { it.pos = { ...(it.pos || {}), ...pos, at: Date.now() }; clearTimeout(posTimer); posTimer = setTimeout(save, 1500); };
  function trackScroll(it, box) {
    requestAnimationFrame(() => { if (it.pos && it.pos.pct && !it.pos.chapter) box.scrollTop = it.pos.pct * Math.max(0, box.scrollHeight - box.clientHeight); });
    box.addEventListener('scroll', () => { const max = box.scrollHeight - box.clientHeight; if (max > 0) savePos(it, { pct: Math.min(1, box.scrollTop / max) }); }, { passive: true });
  }
  function renderReader(it) {
    const k = kindOf(it);
    const wrap = el('div', 'lib-reader');
    const head = el('div', 'lib-bar');
    const back = el('button', 'btn ghost', '← Library');
    back.onclick = () => { libUI.open = null; renderLibrary(); };
    const ext = el('button', 'btn ghost', 'Open in its usual program');
    ext.onclick = () => api && api.libraryOpen(it.file).catch((e) => toast('Could not open it: ' + e));
    // 3.0.1 test 4: where the Library keeps it, on disk
    const where = el('button', 'btn ghost', 'Show in folder');
    where.onclick = () => api && api.libraryReveal(it.file).catch((e) => toast('Could not show it: ' + (e.message || e)));
    head.append(back, el('div', 'lib-reader-title', pvItem(it, it.title)), el('span', 'set-hint', `${KIND_LABEL[k]} · ${fmtSize(it.size)}`), ext, where);
    const body = el('div', 'lib-body'), mid = el('div', 'lib-mid');
    mid.append(body);
    wrap.append(head, mid, backlinksPanel(it), itemNotesPanel(it));
    // books and text files lie on a sheet like the documents written here (05c-paper.js)
    const sheet = (o) => paperReader(it, mid, body, { ...o, facts: [[it.shelf, 'Shelf', 'pill'], [`${KIND_LABEL[k]} · ${fmtSize(it.size)}`, 'What it is, and its size'], (it.tags || []).length ? [it.tags.map((t) => `#${t}`).join(' '), 'Tags'] : null], tools: (...n) => { ext.before(...n); ext.textContent = 'Open outside'; ext.title = 'Open in its usual program'; } });
    const editable = (title, html) => { const b = el('button', 'btn ghost', 'Edit a copy'); b.title = 'Makes a document of it that you can write in. The file stays as it is'; b.onclick = () => newDocument({ title, html }); ext.before(b); };
    const url = api ? api.libraryUrl(it.file) : '';
    const fail = (msg) => body.replaceChildren(el('div', 'lib-empty', msg));
    const loadText = async (fn) => {
      body.append(el('p', 'set-hint', 'Opening…'));
      try {
        const r = await api.libraryText(it.file);
        body.replaceChildren();
        if (r.truncated) body.append(el('div', 'wx-offline', `This file is large (${fmtSize(r.size)}): showing the first 4 MB. Use “Open in its usual program” for all of it.`));
        fn(r.text);
      } catch (e) { fail('Could not read this file: ' + (e.message || e)); }
    };
    if (k === 'pdf') {
      pdfOpen(it, body, url); // the app's own reader (40-pdf.js)
    } else if (k === 'image') {
      const img = el('img', 'lib-img');
      img.src = url; img.alt = pvAttr(it.title, pvItemHidden(it) ? 'sensitive' : 'none');
      let zoom = false;
      img.onclick = () => { zoom = !zoom; img.classList.toggle('zoom', zoom); };
      img.onerror = () => fail('This picture can’t be shown here.');
      body.append(img);
    } else if (k === 'audio' || k === 'video') {
      const m = el(k);
      m.controls = true; m.preload = 'metadata'; m.src = url;
      m.className = k === 'video' ? 'lib-video' : 'lib-audio';
      m.onloadedmetadata = () => { if (it.pos && it.pos.t && it.pos.t < m.duration - 5) m.currentTime = it.pos.t; };
      let last = 0;
      m.ontimeupdate = () => { if (Math.abs(m.currentTime - last) > 5) { last = m.currentTime; savePos(it, { t: m.currentTime, pct: m.duration ? m.currentTime / m.duration : 0 }); } };
      m.onpause = () => savePos(it, { t: m.currentTime, pct: m.duration ? m.currentTime / m.duration : 0 });
      m.onplay = () => { if (k === 'audio' && Music.state().playing) Music.stop(); };
      m.onerror = () => fail('This file can’t be played here. Try “Open in its usual program”.');
      if (k === 'audio') body.append(el('div', 'audio-icon big', '♫'));
      mediaRemember(m); // the volume you last chose (2.8, 61-stage.js)
      body.append(m);
      if (k === 'video') { const bar = el('div', 'lib-stage-bar'); bar.append(stageButtonFor(m), el('span', 'set-hint', 'T or double-click: Stage mode · Esc leaves · works offline')); body.append(bar); }
    } else if (k === 'epub') {
      body.append(el('p', 'set-hint', 'Opening…'));
      api.libraryEpub(it.file).then((chs) => {
        let i = Math.min(chs.length - 1, (it.pos && it.pos.chapter) || 0);
        body.replaceChildren();
        const name = (c, j) => c.title || `Section ${j + 1}`;
        const s = sheet({ title: pvItem(it, it.title), glyph: '📖', chapters: true, ch: () => i, go: (j) => show(j) });
        const nav = el('div', 'lib-chapters');
        const sel = el('select', 'lib-sort'); sel.setAttribute('aria-label', 'Chapter');
        chs.forEach((c, j) => sel.append(new Option(`${j + 1}. ${name(c, j)}`.slice(0, 70), String(j))));
        const prev = el('button', 'btn ghost', '← Previous'), next = el('button', 'btn ghost', 'Next →');
        const list = s.side.querySelector('.pg-chapters');
        list.append(...chs.map((c, j) => { const b = el('button', 'pg-out', name(c, j).slice(0, 80)); b.type = 'button'; b.onclick = () => show(j); return b; }));
        const next2 = el('button', 'btn', 'Next chapter →');
        const show = (j, top) => {
          i = Math.max(0, Math.min(chs.length - 1, j));
          sel.value = String(i);
          s.body.innerHTML = sanitize(chs[i].html);
          for (const n of [s.banner(), s.icon(), s.title, s.facts]) n.hidden = i > 0; // the front of the book is on its first page
          [...list.children].forEach((b, n) => b.classList.toggle('on', n === i));
          if (list.children[i]) list.children[i].scrollIntoView({ block: 'nearest' });
          prev.disabled = i === 0; next.disabled = i === chs.length - 1; next2.hidden = next.disabled;
          body.scrollTop = top || 0;
          s.outline();
          savePos(it, { chapter: i, pct: chs.length > 1 ? i / (chs.length - 1) : 1 });
        };
        sel.onchange = () => show(Number(sel.value));
        prev.onclick = () => show(i - 1);
        next.onclick = next2.onclick = () => show(i + 1);
        nav.append(prev, sel, next);
        const foot = el('div', 'lib-chapters');
        foot.append(next2);
        s.body.before(nav); s.body.after(foot);
        show(i);
      }).catch((e) => fail('Could not open this book: ' + (e.message || e)));
    } else if (k === 'seq') {
      // traces and SnapGene files are binary: read their bytes; the rest as text
      const binary = ['ab1', 'abi', 'scf', 'dna'].includes(it.ext);
      const show = (parsed) => {
        const recs = seqRecStats(parsed);
        if (!recs.length) return fail(parsed.note || 'No sequences found in this file.');
        if (parsed.format !== 'fasta' || parsed.note || parsed.truncated) body.append(el('p', 'set-hint', `Read as ${parsed.formatName}.${parsed.truncated ? ` The first ${recs.length.toLocaleString('en-GB')} of ${parsed.total.toLocaleString('en-GB')} are shown.` : ''}${parsed.note ? ' ' + parsed.note : ''}`));
        const total = recs.reduce((s, r) => s + r.len, 0);
        const gcs = recs.filter((r) => r.gc != null);
        const sum = el('div', 'seq-sum');
        const stat = (a, b) => { const d = el('div', 'seq-stat'); d.append(el('b', null, a), el('span', 'set-hint', b)); return d; };
        sum.append(stat(recs.length.toLocaleString(), recs.length === 1 ? 'sequence' : 'sequences'), stat(total.toLocaleString(), 'total length'),
          stat(Math.max(...recs.map((r) => r.len)).toLocaleString(), 'longest'), stat(Math.min(...recs.map((r) => r.len)).toLocaleString(), 'shortest'));
        if (gcs.length) sum.append(stat(`${(gcs.reduce((s, r) => s + r.gc * r.len, 0) / gcs.reduce((s, r) => s + r.len, 0) * 100).toFixed(1)}%`, 'GC content'));
        const filter = el('input', 'plain-input');
        filter.placeholder = 'Filter by name, or find a motif (e.g. ATGGC)';
        const list = el('div', 'seq-list');
        const paint = () => {
          const q = filter.value.trim().toUpperCase();
          const shown = recs.filter((r) => !q || r.name.toUpperCase().includes(q) || r.seq.toUpperCase().includes(q)).slice(0, 300);
          list.replaceChildren();
          for (const r of shown) {
            const row = el('div', 'seq-rec');
            const h = el('div', 'seq-head');
            const copy = el('button', 'btn ghost wg-mini', 'Copy');
            copy.onclick = () => api.copyText(r.seq).then(() => toast('Sequence copied.'));
            h.append(el('b', null, r.name || '(no name)'), el('span', 'set-hint', `${r.len.toLocaleString()} ${r.nucleotide ? 'bp' : 'aa'}${r.gc != null ? ` · GC ${(r.gc * 100).toFixed(1)}%` : ''}`), copy);
            if (r.nucleotide) {
              const use = el('button', 'btn ghost wg-mini', 'Use in Sequence ID');
              use.title = 'Start a new Sequence ID run with this sequence';
              use.onclick = () => seqNewRun({ name: r.name, seq: r.seq, from: `Library › ${it.title}` });
              h.append(use);
            }
            const s = el('pre', 'seq-seq', r.seq.slice(0, 600) + (r.len > 600 ? '…' : ''));
            if (r.len > 600) { s.title = 'Click to show the whole sequence'; s.onclick = () => { s.textContent = r.seq; s.onclick = null; }; }
            row.append(h, s);
            list.append(row);
          }
          if (!shown.length) list.append(el('p', 'set-hint', 'No sequence matches.'));
        };
        filter.addEventListener('input', paint);
        body.append(sum, filter, list);
        paint();
      };
      if (binary) {
        body.append(el('p', 'set-hint', 'Opening…'));
        fetch(url).then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
          .then((buf) => { body.replaceChildren(); show(SeqFormats.parseBytes(new Uint8Array(buf), it.file)); })
          .catch((e) => fail('Could not read this file: ' + (e.message || e)));
      } else loadText((text) => show(SeqFormats.parseText(text, it.file)));
    } else if (k === 'table') {
      loadText((text) => {
        const rows = parseCsv(text, it.ext === 'tsv' ? '\t' : ',');
        if (!rows.length) return fail('This table is empty.');
        const head2 = rows[0];
        let data = rows.slice(1, 2001);
        const table = el('table', 'lib-table');
        const paint = () => {
          table.replaceChildren();
          const tr = el('tr');
          head2.forEach((hd, c) => {
            const th = el('th', null, hd);
            th.title = 'Click to sort';
            th.onclick = () => {
              const num = data.every((r) => r[c] === '' || r[c] == null || !isNaN(Number(r[c])));
              const dir = th.dataset.dir === 'a' ? -1 : 1;
              data = [...data].sort((a, b) => dir * (num ? Number(a[c] || 0) - Number(b[c] || 0) : String(a[c] || '').localeCompare(String(b[c] || ''))));
              paint();
              table.querySelectorAll('th')[c].dataset.dir = dir === 1 ? 'a' : 'd';
            };
            tr.append(th);
          });
          table.append(tr);
          for (const r of data) { const row = el('tr'); head2.forEach((_, c) => row.append(el('td', null, r[c] ?? ''))); table.append(row); }
        };
        paint();
        body.append(el('p', 'set-hint', `${(rows.length - 1).toLocaleString()} rows${rows.length > 2001 ? ' (showing the first 2,000)' : ''} · ${head2.length} columns · click a heading to sort`), table);
      });
    } else if (k === 'md' || k === 'text' || k === 'office') { // a Word file's or a deck's words, when asked for as plain text
      loadText((text) => {
        const t = document.createElement('template');
        let title = pvItem(it, it.title);
        if (k === 'md') {
          t.innerHTML = sanitize(mdToHtml(text));
          const first = t.content.firstElementChild; // its own title is the sheet's
          if (first && first.tagName === 'H1' && first.textContent.trim()) { title = first.textContent.trim(); first.remove(); }
        }
        const s = sheet({ title, glyph: k === 'md' ? '📝' : '📄' });
        if (k === 'md') s.body.append(t.content); else { s.body.classList.add('plain'); s.body.textContent = text; }
        editable(title, k === 'md' ? s.body.innerHTML : text.split(/\n{2,}/).map((x) => `<p>${escH(x).replace(/\n/g, '<br>')}</p>`).join(''));
        s.outline();
        trackScroll(it, body);
      });
    } else if (k === 'code') {
      loadText((text) => { body.append(el('pre', 'lib-code', text)); trackScroll(it, body); });
    } else {
      const box = el('div', 'lib-empty');
      const b = el('button', 'btn primary', 'Open in its usual program');
      b.onclick = ext.onclick;
      box.append(el('p', null, `Helium Workspace keeps this .${it.ext || 'file'} safe, but can’t show it inside the app.`), b);
      body.append(box);
    }
    return wrap;
  }

  // ----- Life Notes
  function deleteLifePost(id) {
    const before = snapshot();
    LIFE().posts = LIFE().posts.filter((p) => p.id !== id);
    if (lifeUI.post === id) lifeUI.post = null;
    save(); renderLibrary(); undoable('Deleted note', before);
  }
  const postText = (p) => { const d = document.createElement('div'); d.innerHTML = sanitize(p.html); return d.textContent.replace(/\s+/g, ' ').trim(); };
  function newLifePost() {
    const topic = lifeUI.topic !== 'all' ? lifeUI.topic : (LIFE().topics[0] || {}).id;
    if (!topic) return toast('Make a topic first.');
    const now = new Date().toISOString();
    const p = { id: uid(), topic, title: '', html: '', tags: [], pinned: false, created: now, updated: now };
    LIFE().posts.push(p);
    lifeUI.post = p.id;
    save(); renderLibrary();
    const t = $('#view .life-title'); if (t) t.focus();
  }
  function renderLife() {
    const wrap = el('div', 'life');
    const listCol = el('div', 'life-list');
    const bar = el('div', 'lib-bar');
    const search = el('input', 'plain-input lib-search');
    search.type = 'search';
    search.placeholder = 'Search your notes';
    search.value = lifeUI.q;
    const add = el('button', 'btn primary', '+ New note');
    add.onclick = newLifePost;
    const fromTpl = lifeTplButton(null);
    fromTpl.className = 'btn ghost';
    fromTpl.textContent = 'From a template';
    bar.append(search, add, fromTpl);
    const rows = el('div', 'life-rows');
    const paint = () => {
      const q = lifeUI.q.trim().toLowerCase();
      const posts = vPosts().filter((p) => (lifeUI.topic === 'all' || p.topic === lifeUI.topic) && (!q || p.title.toLowerCase().includes(q) || (p.tags || []).some((t) => t.includes(q)) || postText(p).toLowerCase().includes(q)))
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updated || '').localeCompare(a.updated || ''));
      rows.replaceChildren();
      if (!posts.length) rows.append(el('p', 'set-hint life-none', vPosts().length ? 'No notes here yet.' : 'Write down what you learn, so you can find it again.'));
      for (const p of posts) {
        const tp = LIFE().topics.find((t) => t.id === p.topic);
        const r = el('button', 'life-row' + (lifeUI.post === p.id ? ' active' : ''));
        r.dataset.post = p.id;
        r.append(el('div', 'life-row-title', (p.pinned ? '📌 ' : '') + pvItem(p, p.title || 'Untitled note')), el('div', 'set-hint', `${tp ? tp.name : ''} · ${relDay(new Date(p.updated))}${(p.tags || []).length ? ' · ' + p.tags.map((t) => '#' + t).join(' ') : ''}`), el('div', 'life-row-text', pvItemHidden(p, 'body') ? PV_BAR : postText(p).slice(0, 110)));
        r.onclick = () => { lifeUI.post = p.id; renderLibrary(); };
        rows.append(r);
      }
    };
    search.addEventListener('input', () => { lifeUI.q = search.value; paint(); });
    paint();
    listCol.append(bar, rows);
    const postCol = el('div', 'life-post');
    const p = vPosts().find((x) => x.id === lifeUI.post);
    if (!p) {
      postCol.append(el('div', 'lib-empty', 'Pick a note, or press + New note.'));
    } else if (pvItemHidden(p, 'body')) {
      // Stream privacy: a Sensitive or locked note is not shown or edited while Private is on
      const box = el('div', 'lib-empty');
      box.append(el('p', null, 'This note is hidden while Private is on.'));
      postCol.append(box);
    } else {
      const touch = () => { p.updated = new Date().toISOString(); save(); };
      const title = el('input', 'life-title');
      title.placeholder = 'Title';
      title.maxLength = 140;
      title.value = p.title;
      title.addEventListener('input', () => { p.title = title.value; touch(); const r = rows.querySelector(`[data-post="${p.id}"] .life-row-title`); if (r) r.textContent = (p.pinned ? '📌 ' : '') + (p.title || 'Untitled note'); });
      const meta = el('div', 'life-meta');
      const topicSel = el('select', 'lib-sort');
      vTopics().forEach((t) => topicSel.append(new Option(t.name, t.id)));
      topicSel.value = p.topic;
      topicSel.onchange = () => { p.topic = topicSel.value; touch(); renderLibrarySide(); };
      const tags = el('input', 'plain-input life-tags');
      tags.placeholder = 'tags, separated by commas';
      tags.value = (p.tags || []).join(', ');
      tags.addEventListener('change', () => { p.tags = [...new Set(tags.value.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean))].slice(0, 12); touch(); });
      const pin = el('button', 'btn ghost' + (p.pinned ? ' on' : ''), p.pinned ? '📌 Pinned' : 'Pin');
      pin.title = 'Pinned notes take turns in the Widgets panel as your note to self';
      pin.onclick = () => { p.pinned = !p.pinned; touch(); renderLibrary(); };
      const del = el('button', 'btn ghost danger-text', 'Delete');
      del.onclick = () => deleteLifePost(p.id);
      const lock = el('button', 'btn ghost', p.locked ? '🔒 Unlock' : 'Lock…');
      lock.title = 'A locked note needs your workspace password to open, and is left out of search';
      lock.onclick = () => toggleLocked(p, renderLibrary, 'html');
      const share = el('button', 'btn ghost', 'Share…');
      share.title = 'Save it as a file a friend opens in Helium';
      share.onclick = () => shareAsFile('life', p);
      meta.append(topicSel, tags, pin, share, lock, del);
      if (p.locked && !lockedOpen(p.id)) {
        postCol.append(title, meta, ...lockedNotice(p, renderLibrary));
        wrap.append(listCol, postCol);
        return wrap;
      }
      const tools = el('div', 'rt-bar life-tools');
      const body = el('div', 'life-body');
      tools.append(...rtControls(() => body));
      const recBtn = el('button', 'rt-btn', '● Record');
      recBtn.type = 'button';
      recBtn.title = 'Record a voice note into this Life Note';
      recBtn.onclick = () => startVoice((clip) => { const post = LIFE().posts.find((x) => x.id === p.id); if (!post) return; post.attach = [...(post.attach || []), clip].slice(-LIFE_CLIPS_MAX); save(); if (state.mode === 'library' && libUI.tab === 'life') renderLibrary(); });
      const hbBtn = el('button', 'rt-btn', '✓ Habits');
      hbBtn.type = 'button';
      hbBtn.title = 'Make habits from the lines of this note';
      hbBtn.onclick = () => habitsFromNote(htmlLines(body.innerHTML), 'Life Note');
      tools.append(recBtn, hbBtn, lifeTplButton(p), dictateButton(() => body));
      body.contentEditable = 'true';
      body.dataset.placeholder = 'What did you learn? What do you want to remember to do?';
      body.innerHTML = sanitize(p.locked ? lockedText(p.id) : p.html);
      codeUpgrade(body);
      // an open locked note is sealed again as it is edited; its text is never kept plain
      body.addEventListener('input', () => { if (p.locked) lockedEdit(p, sanitize(body.innerHTML)); else p.html = sanitize(body.innerHTML); touch(); });
      body.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
      postCol.append(title, meta, tools, lifeClips(p, renderLibrary), body);
    }
    wrap.append(listCol, postCol);
    return wrap;
  }
  // today's note to self for the Widgets panel
  function noteToSelfCard() {
    const pool = vPosts().filter((p) => p.pinned && postText(p));
    const posts = pool.length ? pool : vPosts().filter((p) => postText(p));
    if (!posts.length) return null;
    const day = Math.floor((R.startOfDay(new Date()) - new Date(new Date().getFullYear(), 0, 1)) / R.DAY);
    const p = posts[day % posts.length];
    const card = el('section', 'wg wg-self');
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Note to self'));
    const open = el('button', 'btn ghost wg-mini', 'Open');
    open.onclick = () => { closeWidgets(); libUI.tab = 'life'; lifeUI.topic = 'all'; lifeUI.post = p.id; if (state.mode !== 'library') setMode('library'); else renderLibrary(); };
    head.append(open);
    const text = postText(p);
    card.append(head, el('div', 'wg-self-title', pvItem(p, p.title || 'Untitled note')), el('div', 'wg-self-text', pvItemHidden(p, 'body') ? PV_BAR : text.slice(0, 260) + (text.length > 260 ? '…' : '')));
    return card;
  }

  // the one note a new copy starts with; it shows what Life Notes can do and is theirs to delete
  const WELCOME_NOTE = `<p>This is a place for what you want to remember and keep doing: things you have learned, habits, ideas, notes to yourself.</p>
<ul><li><b>Write one:</b> press <b>+ New note</b>, or start from a template.</li>
<li><b>Sort them:</b> topics keep notes together. Rename these or add your own.</li>
<li><b>Pin the ones that matter most:</b> one of them appears in the Widgets panel each day.</li></ul>
<p>Everything you write stays on this computer. Delete this note whenever you like.</p>`;
  function seedLife() {
    const names = ['Brain', 'Health', 'Study', 'Coding', 'Life'];
    const topics = names.map((name, i) => ({ id: uid(), name, color: COLORS[i % COLORS.length] }));
    const now = new Date().toISOString();
    return { topics, posts: [{ id: uid(), topic: topics[topics.length - 1].id, title: 'Welcome to Life Notes', html: WELCOME_NOTE, tags: ['welcome'], pinned: true, created: now, updated: now }] };
  }
  // fades the tab strip's edge where more tabs are scrolled out of view
  // A strip that scrolls sideways fades the side with more tabs (28 px). Windows display scaling
  // makes widths fractional, so "at the end" allows a few pixels (2.9: with 1 px the last tab
  // stayed faded at 125 %). The hint beside a strip goes while the strip does not fit, rather
  // than show its first letters.
  const STRIP_FADE_PX = 28;
  const STRIP_SLACK_PX = 3;
  function libTabsEdges(sel = '#lib-tabs') {
    const t = typeof sel === 'string' ? $(sel) : sel && sel.nodeType === 1 ? sel : $('#lib-tabs'); // a selector, a row (Watch), or the scroll event
    if (!t) return;
    const over = t.scrollWidth > t.clientWidth + STRIP_SLACK_PX;
    t.classList.toggle('more-left', over && t.scrollLeft > STRIP_SLACK_PX);
    t.classList.toggle('more-right', over && t.scrollLeft + t.clientWidth < t.scrollWidth - STRIP_SLACK_PX);
    const nav = t.closest('.nav');
    if (nav) nav.classList.toggle('strip-tight', over);
  }
  // brings a tab of a strip into view clear of the fade; the first and last go right to the ends
  function stripReveal(b) {
    const t = b && b.parentElement;
    if (!t || t.scrollWidth <= t.clientWidth + STRIP_SLACK_PX) return;
    const max = t.scrollWidth - t.clientWidth;
    let to = t.scrollLeft;
    if (!b.previousElementSibling) to = 0;
    else if (!b.nextElementSibling || (b.nextElementSibling.tagName !== 'BUTTON' && !b.nextElementSibling.nextElementSibling)) to = max;
    else {
      const tr = t.getBoundingClientRect(), br = b.getBoundingClientRect();
      const left = br.left - tr.left + t.scrollLeft, right = left + br.width; // in the strip's own scroll space
      if (left - STRIP_FADE_PX < t.scrollLeft) to = left - STRIP_FADE_PX;
      else if (right + STRIP_FADE_PX > t.scrollLeft + t.clientWidth) to = right + STRIP_FADE_PX - t.clientWidth;
    }
    t.scrollLeft = Math.max(0, Math.min(max, to));
    libTabsEdges(t);
  }
  function wireLibrary() {
    $('#lib-tabs').addEventListener('scroll', libTabsEdges, { passive: true });
    window.addEventListener('resize', libTabsEdges); // both live as long as the page
    // the hint at the end of a section's bar is shown whole or not at all, never as one letter (3.7.0)
    const hints = new ResizeObserver((all) => { for (const { target: h } of all) h.classList.toggle('cut', h.scrollWidth > h.clientWidth + 1); });
    document.querySelectorAll('.nav > .hint').forEach((h) => hints.observe(h));
    document.querySelectorAll('#lib-tabs button').forEach((b) => (b.onclick = () => { libUI.tab = b.dataset.libTab; libUI.open = null; if (libUI.tab === 'code') cl.stale = true; renderLibrary(); }));
    // the wheel steps through the tabs as the strip shows them, so a new tab (Browser, 3.0.1) is never
    // left out of the loop; the tab it lands on is scrolled into view by renderLibrary
    $('#lib-tabs').addEventListener('wheel', wheelStepper((dir) => {
      const tabs = [...document.querySelectorAll('#lib-tabs button[data-lib-tab]')].map((b) => b.dataset.libTab);
      const i = Math.max(0, tabs.indexOf(libUI.tab));
      libUI.tab = tabs[(i + dir + tabs.length) % tabs.length]; libUI.open = null;
      if (libUI.tab === 'code') cl.stale = true; // as a click on the tab does
      renderLibrary();
    }), { passive: false });
    if (!api || PANE) return;
    // files removed last time are really deleted now (until then Ctrl + Z could bring them back)
    const used = new Set(LIB().items.map((x) => x.file).filter(Boolean));
    const trash = (LIB().trash || []).filter((f) => !used.has(f));
    LIB().trash = [];
    trash.forEach((f) => api.libraryRemove(f).catch(() => {}));
    // anything that ships with the app joins the Library once
    api.libraryStarter().then((items) => { if (items && items.length) addLibraryFiles(items, { starter: true, shelf: 'Books' }); }).catch(() => {});
  }

