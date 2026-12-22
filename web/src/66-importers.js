  // ---------- importers (2.8c item 16): .ics with time zones, Trello boards, Markdown folders ----------
  // Every import shows what it will add first; nothing changes until Import, and Undo takes the
  // whole import back. Reading the files is Rust (picked files and folders only); turning them into
  // records is web/importers.js and web/ics.js (pure, tested).
  const IMP_SAMPLE = 6; // titles shown in a preview

  function impPreview({ title, lines, sample, ok, onOk }) {
    const over = el('div', 'overlay');
    const box = el('div', 'modal imp-box');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'imp-title');
    const h = el('h2', null, title); h.id = 'imp-title';
    const ul = el('ul', 'imp-lines');
    for (const l of lines.filter(Boolean)) ul.append(el('li', null, l));
    box.append(h, ul);
    if (sample && sample.length) {
      box.append(el('p', 'set-hint', 'For example:'));
      const s = el('ul', 'imp-sample');
      for (const t of sample.slice(0, IMP_SAMPLE)) s.append(el('li', null, t));
      box.append(s);
    }
    const foot = el('div', 'modal-foot');
    const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button';
    const go = el('button', 'btn primary', ok); go.type = 'button';
    foot.append(el('div', 'spacer'), cancel, go);
    box.append(foot);
    over.append(box);
    const shut = () => over.remove();
    cancel.onclick = shut;
    go.onclick = () => { shut(); onOk(); };
    over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } });
    document.body.append(over);
    go.focus();
  }

  // ----- .ics: a preview, then the import that already existed (09-sharing.js importIcs)
  function icsPreview(files) {
    let add = 0, upd = 0, zoned = 0, lo = '', hi = '';
    const unknown = new Set(), titles = [];
    for (const f of files) {
      for (const it of window.Ics.fromICS(f.text).items) {
        if (it.uid && state.events.some((e) => e.uid === it.uid)) upd++; else add++;
        if (it.tz) zoned++;
        if (it.unknownZone) unknown.add(it.unknownZone);
        if (it.start) { const d = it.start.slice(0, 10); if (!lo || d < lo) lo = d; if (!hi || d > hi) hi = d; }
        if (titles.length < IMP_SAMPLE) titles.push(it.start ? `${it.title} · ${it.start.slice(0, 10)}` : it.title);
      }
    }
    if (!add && !upd) return toast('No events or tasks were found in that file.');
    const day = (k) => R.parse(k).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    impPreview({
      title: files.length === 1 ? `Import ${files[0].name}` : `Import ${files.length} calendar files`,
      lines: [
        `${plural(add, 'new item')}${upd ? `, ${upd} already here (they will be updated)` : ''}`,
        lo ? `from ${day(lo)} to ${day(hi)}` : '',
        zoned ? `${zoned === 1 ? '1 item keeps its' : `${zoned} items keep their`} own time zone, so ${zoned === 1 ? 'it shows' : 'they show'} at the right time here` : '',
        unknown.size ? `Times in ${[...unknown].slice(0, 3).join(', ')}${unknown.size > 3 ? ' and others' : ''} are kept as written: this computer does not know ${unknown.size === 1 ? 'that zone' : 'those zones'}` : '',
      ],
      sample: titles,
      ok: 'Import',
      onOk: () => importIcs(files),
    });
  }

  // ----- Trello
  async function importTrello() {
    if (!api || !api.importTrello) return toast('Importing needs the desktop app.');
    let picked;
    try { picked = await api.importTrello(); } catch (e) { return toast(String(e && e.message || e)); }
    if (!picked) return;
    let t;
    try { t = Importers.trello(JSON.parse(picked.text)); } catch (e) {
      return toast(e instanceof SyntaxError ? 'That file is not a Trello board export: it is not JSON.' : String(e.message || e));
    }
    const dated = t.cards.filter((c) => c.due).length, checks = t.cards.filter((c) => c.checklist.length).length;
    impPreview({
      title: `Import the Trello board “${t.name}”`,
      lines: [
        `a new board with ${plural(t.lists.length, 'list')} and ${plural(t.cards.length, 'card')}`,
        dated ? `${plural(dated, 'card')} with a due date (shown in the Calendar as tasks)` : '',
        checks ? `${plural(checks, 'card')} with checklists` : '',
        t.skipped.lists || t.skipped.cards ? `left out: ${plural(t.skipped.lists, 'archived list')} and ${plural(t.skipped.cards, 'archived card')}` : '',
        'Pictures and attachments on cards are not copied.',
      ],
      sample: t.cards.map((c) => c.title),
      ok: 'Import',
      onOk: () => trelloAdd(t),
    });
  }
  function trelloAdd(t) {
    const before = snapshot();
    if (!state.workspaces.length) state.workspaces.push({ id: uid(), name: 'Imported', boards: [] });
    const ws = state.workspaces[0];
    const listIds = new Map(t.lists.map((l) => [l.key, uid()]));
    const board = { id: uid(), name: t.name.slice(0, 80), lists: t.lists.map((l) => ({ id: listIds.get(l.key), name: l.name.slice(0, 80) })) };
    ws.boards.push(board);
    const now = new Date().toISOString();
    const order = new Map();
    for (const c of t.cards) {
      const list = listIds.get(c.list);
      const n = order.get(list) || 0;
      order.set(list, n + 1);
      const start = c.due ? R.fmt(c.due) : null;
      state.events.push({
        id: uid(), type: 'task', title: c.title,
        start, end: c.due ? R.fmt(new Date(c.due.getTime() + 30 * MIN)) : null, allDay: !c.due,
        color: null, category: null, repeat: { freq: 'none' }, reminder: null,
        notes: [c.notes, c.labels.length ? `Labels: ${c.labels.join(', ')}` : ''].filter(Boolean).join('\n\n'),
        desc: '', attach: [], exceptions: [],
        done: c.done ? ['x'] : [], checklist: c.checklist.map((x) => ({ id: uid(), text: x.text, done: x.done })),
        priority: 0, project: null, board: board.id, list, order: n, created: now, updated: now,
      });
    }
    prShowBoard(board.id);
    save();
    setMode('boards');
    render();
    undoable(`Imported the board “${board.name}” with ${plural(t.cards.length, 'card')}`, before);
  }

  // ----- Markdown / Obsidian
  async function importMarkdown() {
    if (!api || !api.importMarkdownFolder) return toast('Importing needs the desktop app.');
    let r;
    try { r = await api.importMarkdownFolder(); } catch (e) { return toast(String(e && e.message || e)); }
    if (!r) return;
    if (!r.files.length) return toast(`No Markdown notes (.md) were found in “${r.folder}”.`);
    // ids first, so [[links]] between the notes can point at each other
    const notes = r.files.map((f) => {
      const file = f.path.split('/').pop();
      return { id: uid(), path: f.path, base: file.replace(/\.(md|markdown)$/i, ''), title: Importers.noteTitle(file, f.text), text: f.text };
    });
    const byName = new Map();
    for (const n of notes) {
      for (const k of [n.base, n.title, n.path.replace(/\.(md|markdown)$/i, '')]) if (!byName.has(k.toLowerCase())) byName.set(k.toLowerCase(), n.id);
    }
    let links = 0, pictures = 0;
    for (const n of notes) {
      const out = Importers.markdown(n.text, (name) => { const id = byName.get(name.toLowerCase()) || ''; if (id) links++; return id; });
      n.html = sanitize(out.html);
      pictures += out.pictures;
    }
    const shelf = `Imported: ${r.folder}`.slice(0, 60);
    impPreview({
      title: `Import the notes in “${r.folder}”`,
      lines: [
        `${plural(notes.length, 'note')} as Library documents, on a new shelf “${shelf}”`,
        links ? `${plural(links, 'link')} between them kept as links` : '',
        pictures ? `${plural(pictures, 'picture')} not copied (each one is marked where it was)` : '',
        r.skipped ? `${plural(r.skipped, 'file')} left out (not text, or over 2 MB)` : '',
        r.stopped ? `Stopped at the limit (${r.stopped === 'files' ? '2,000 notes' : '64 MB'}); the rest are not imported.` : '',
      ],
      sample: notes.map((n) => n.title),
      ok: 'Import',
      onOk: () => {
        const before = snapshot();
        const now = new Date().toISOString();
        if (!LIB().shelves.includes(shelf)) LIB().shelves.push(shelf);
        for (const n of notes) {
          const dir = n.path.includes('/') ? n.path.slice(0, n.path.lastIndexOf('/')) : '';
          LIB().items.push({ id: n.id, file: '', title: n.title, ext: '', size: n.text.length, shelf, tags: dir ? [dir.slice(0, 60)] : [], added: now, updated: now, pos: null, written: true, html: n.html });
        }
        save();
        setMode('library');
        render();
        undoable(`Imported ${plural(notes.length, 'note')} onto “${shelf}”`, before);
      },
    });
  }
  window.heliumDiagnostics.importers = { trello: importTrello, markdown: importMarkdown };
