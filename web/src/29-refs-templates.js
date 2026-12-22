  // ---------- Library: templates, links between items, notes on items, citation export ----------
  // The pure parts (citation text, finding links) live in refs.js. This part is the buttons and panels.
  const TEMPLATE_MAX = 50; // saved templates; the built-in ones do not count
  const ITEM_NOTE_MAX = 500; // notes on one Library item
  const ITEM_NOTE_CHARS = 2000;
  const LINK_CHOICES = 12; // how many matches the "Link to item" menu offers
  const BUILT_IN_TEMPLATES = [
    { name: 'Meeting notes', title: 'Meeting notes', html: '<h2>Who was there</h2><p><br></p><h2>What we talked about</h2><ul><li><br></li></ul><h2>Decisions</h2><ul><li><br></li></ul><h2>Who does what, by when</h2><ul><li><br></li></ul>' },
    { name: 'Lab notebook entry', title: 'Lab notebook', html: '<h2>Aim</h2><p><br></p><h2>Materials and method</h2><ol><li><br></li></ol><h2>Observations</h2><p><br></p><h2>Results</h2><p><br></p><h2>What to change next time</h2><p><br></p>' },
    { name: 'Paper summary', title: 'Paper summary', html: '<h2>Reference</h2><p><br></p><h2>The question</h2><p><br></p><h2>Method in one paragraph</h2><p><br></p><h2>Main findings</h2><ul><li><br></li></ul><h2>Limits and doubts</h2><ul><li><br></li></ul><h2>Why it matters to me</h2><p><br></p>' },
    { name: 'Study notes (cue, notes, summary)', title: 'Study notes', html: '<h2>Topic</h2><p><br></p><h2>Notes</h2><ul><li><br></li></ul><h2>Questions to test myself</h2><ol><li><br></li></ol><h2>Summary in three sentences</h2><p><br></p>' },
    { name: 'Weekly review', title: 'Weekly review', html: '<h2>What went well</h2><ul><li><br></li></ul><h2>What did not</h2><ul><li><br></li></ul><h2>What I learned</h2><p><br></p><h2>Three things for next week</h2><ol><li><br></li><li><br></li><li><br></li></ol>' },
  ];
  const libTemplates = () => LIB().templates || (LIB().templates = []);

  function templateMenu(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const mine = libTemplates();
    showMenu(r.left, r.bottom + 4, [
      { label: 'Blank document', fn: () => newDocument() },
      null,
      ...BUILT_IN_TEMPLATES.map((t) => ({ label: t.name, fn: () => newDocument(t) })),
      mine.length ? null : false,
      ...mine.map((t) => ({ label: t.name, key: 'yours', fn: () => newDocument({ title: t.name, html: t.html }) })),
      mine.length ? { label: 'Delete one of your templates…', danger: true, fn: () => showMenu(r.left, r.bottom + 4, mine.map((t) => ({ label: t.name, danger: true, fn: () => askConfirm(`Delete the template “${t.name}”? Documents made from it stay.`, 'Delete', () => { LIB().templates = libTemplates().filter((x) => x.id !== t.id); save(); toast('Template deleted.'); }) }))) } : false,
    ]);
  }
  function saveAsTemplate(it) {
    if (libTemplates().length >= TEMPLATE_MAX) return toast(`You have ${TEMPLATE_MAX} templates. Delete one first.`);
    askName({ heading: 'Save as a template', name: (it.title || '').slice(0, 60), maxLength: 60, placeholder: 'Template name',
      onSave: (text) => {
        const name = text.trim();
        if (!name) return;
        libTemplates().push({ id: uid(), name, html: sanitize(it.html) });
        save();
        toast('Saved. It is under “+ New document” from now on.');
      } });
  }

  // ---- links between Library items ----
  function linkToItem(from, body) {
    askName({ heading: 'Link to a Library item', name: '', maxLength: 80, stay: true, placeholder: 'Type part of its title',
      onSave: (text) => {
        const q = text.trim().toLowerCase();
        const found = vLibItems().filter((x) => x.id !== from.id && (x.title || 'Untitled').toLowerCase().includes(q)).slice(0, LINK_CHOICES);
        if (!found.length) return toast('Nothing in your Library has that in its title.');
        const put = (x) => { const href = window.Refs.linkHref(x.id); if (href) rtApply(body, 'insertHTML', `<a href="${href}">${escH(x.title || 'Untitled')}</a>&nbsp;`); };
        if (found.length === 1) return put(found[0]);
        const r = body.getBoundingClientRect();
        showMenu(r.left + 24, r.top + 24, found.map((x) => ({ label: (x.title || 'Untitled').slice(0, 60), key: isWritten(x) ? 'document' : x.ext, fn: () => put(x) })));
      } });
  }
  // true when the click was on an in-app link (and has been dealt with)
  function followItemLink(a) {
    const id = window.Refs.linkId(a.getAttribute('href'));
    if (!id) return false;
    if (libItem(id)) openLibrary(id);
    else toast('That item is no longer in your Library.');
    return true;
  }
  function backlinksPanel(it) {
    const from = window.Refs.backlinks(vLibItems(), it.id);
    const box = el('div', 'lib-links');
    if (!from.length) { box.hidden = true; return box; }
    box.append(el('span', 'set-hint', 'Linked from:'));
    for (const d of from) {
      const b = el('button', 'link', d.title || 'Untitled document');
      b.onclick = () => openLibrary(d.id);
      box.append(b);
    }
    return box;
  }

  // ---- notes on an item (annotations): { id, where, text, at } kept on the item itself ----
  function itemNotesPanel(it) {
    const box = el('details', 'lib-notes');
    box.open = libUI.notesOpen !== false && !!(it.notes && it.notes.length) || libUI.notesOpen === true;
    box.addEventListener('toggle', () => { libUI.notesOpen = box.open; });
    const sum = el('summary');
    const list = el('div', 'lib-notes-list');
    const paint = () => {
      const notes = it.notes || [];
      sum.textContent = notes.length ? `Your notes on this (${notes.length})` : 'Your notes on this';
      list.replaceChildren();
      for (const n of notes) {
        const row = el('div', 'lib-note');
        if (n.where) row.append(el('span', 'lib-note-where', n.where));
        row.append(el('span', 'lib-note-text', n.text));
        const del = el('button', 'icon-btn', '×');
        del.title = 'Delete this note';
        del.setAttribute('aria-label', 'Delete this note');
        del.onclick = () => {
          const at = it.notes.indexOf(n);
          it.notes.splice(at, 1);
          save(); paint();
          toast('Note deleted.', { label: 'Undo', fn: () => { (it.notes || (it.notes = [])).splice(Math.min(at, it.notes.length), 0, n); save(); paint(); } });
        };
        row.append(del);
        list.append(row);
      }
    };
    const form = el('form', 'lib-note-add');
    const where = el('input', 'plain-input');
    where.placeholder = 'Page or place (optional)';
    where.maxLength = 40;
    where.setAttribute('aria-label', 'Page or place the note is about');
    const text = el('input', 'plain-input');
    text.placeholder = 'Add a note, a quote or a thought';
    text.maxLength = ITEM_NOTE_CHARS;
    text.setAttribute('aria-label', 'Note');
    const add = el('button', 'btn', 'Add note');
    add.type = 'submit';
    form.append(where, text, add);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const t = text.value.trim();
      if (!t) return;
      if ((it.notes || []).length >= ITEM_NOTE_MAX) return toast(`That is ${ITEM_NOTE_MAX} notes on one item. Put more in a document and link it.`);
      (it.notes || (it.notes = [])).push({ id: uid(), where: where.value.trim(), text: t, at: new Date().toISOString() });
      text.value = '';
      save(); paint();
    });
    paint();
    box.append(sum, list, form);
    return box;
  }

  // ---- citation export ----
  const citeItems = () => LIB().items.filter(inLibraryFilter);
  function citationMenu(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const items = citeItems();
    const scope = libUI.shelf === 'all' ? 'the whole Library' : 'what this shelf shows';
    const go = (ext, build) => { if (!items.length) return toast('There is nothing here to cite.'); exportText(`Helium Workspace citations ${stampName()}.${ext}`, () => build(items)); };
    showMenu(r.left, r.bottom + 4, [
      { label: `RIS, for Zotero, EndNote and Mendeley (${items.length})`, fn: () => go('ris', window.Refs.toRis) },
      { label: `BibTeX, for LaTeX (${items.length})`, fn: () => go('bib', window.Refs.toBibtex) },
      null,
      { label: `Exports ${scope}`, disabled: true, fn: () => {} },
    ]);
  }
