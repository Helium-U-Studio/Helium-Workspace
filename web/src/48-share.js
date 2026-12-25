  // ---------- share files (2.7): .helium, and .helium-enc with a password (share.rs) ----------
  // One item (an event or task, a board with its cards, a flashcard deck, a Life Note, a Lab
  // notebook entry, a portfolio or a project page) saved as a file a friend with Helium can open. Ids are made fresh on the way
  // in, and everything read from a file is checked like the data file is.
  // Version 2 (2.7 test 2) can carry the item's pictures, videos and sounds: `files` holds them in
  // base64 (share.rs packs them, 30 MB in all at most), and attachments refer to them by name.
  // On the way in each is copied into the media folder under a new name; an attachment whose file
  // is not in the share file is dropped, so a share file can never point at a file already here.
  const SHARE_FORMAT = 'helium-share';
  const SHARE_VERSION = 2;
  const SHARE_ATTACH_MAX = 20; // on one event, card or Life Note
  const SHARE_KINDS = { event: 'event or task', board: 'board', deck: 'flashcard deck', life: 'Life Note', notebook: 'notebook entry', folio: 'portfolio', page: 'page' };
  const SHARE_MAX_ITEMS = 5000;
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const dateLike = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v) ? v : '');
  // the parts of an event a share keeps (no ids of this computer, no attachments)
  const shareAttach = (list) => (Array.isArray(list) ? list.filter((a) => a && typeof a.file === 'string').slice(0, SHARE_ATTACH_MAX).map((a) => ({ file: a.file, kind: a.kind, name: str(a.name, 120) })) : []);
  const withAttach = (o, list) => { const a = shareAttach(list); if (a.length) o.attach = a; return o; };
  const shareEvent = (e) => withAttach({ title: e.title, start: e.start, end: e.end, allDay: !!e.allDay, type: e.type, notes: e.notes || '', location: e.location || '', repeat: e.repeat || null, reminder: e.reminder ?? null, color: e.color || '', done: !!e.done, order: e.order, due: e.due }, e.attach);
  // every media file a share document refers to
  function shareFileNames(doc) {
    const it = doc.items || {}, out = [];
    const add = (o) => { for (const a of (o && o.attach) || []) out.push(a.file); };
    add(it.event); add(it.life);
    for (const c of Array.isArray(it.cards) ? it.cards : []) { add(c); if (c.frontImg) out.push(c.frontImg); if (c.backImg) out.push(c.backImg); }
    if (it.folio) { out.push(it.folio.cover); for (const x of Array.isArray(it.folio.items) ? it.folio.items : []) for (const m of (x && Array.isArray(x.media) && x.media) || []) out.push(m && m.file); }
    for (const p of Array.isArray(it.pages) ? it.pages : []) if (p) out.push(...PG.filesIn(p));
    return [...new Set(out.filter((x) => typeof x === 'string' && x))];
  }
  // the same document with the references left out (sharing without attachments)
  function shareDropFiles(doc) {
    const d = JSON.parse(JSON.stringify(doc));
    const it = d.items || {};
    for (const o of [it.event, it.life, ...(Array.isArray(it.cards) ? it.cards : [])]) if (o) { delete o.attach; delete o.frontImg; delete o.backImg; }
    if (it.folio) { it.folio.cover = ''; for (const x of it.folio.items) x.media = []; }
    if (it.pages) for (const p of it.pages) { delete p.banner; p.html = p.html.replace(/<img\b[^>]*\bdata-file=[^>]*>/g, ''); }
    delete d.files;
    d.version = 1; // nothing in it needs version 2
    return d;
  }
  // copies a share file's files into the media folder: old name -> { file, kind } for those that came in
  async function shareUnpackFiles(doc) {
    const map = new Map();
    const files = doc && doc.files && typeof doc.files === 'object' ? doc.files : {};
    if (doc && doc.kind === 'page') return pgUnpack(shareFileNames(doc), files);
    if (!api || !api.shareUnpack) return map;
    for (const name of shareFileNames(doc)) {
      const f = files[name];
      if (!f || typeof f.data !== 'string') continue;
      try { const r = await api.shareUnpack(name, f.data); if (r && r.file) map.set(name, r); } catch (e) { console.warn('share file', name, e); }
    }
    return map;
  }
  // an item's attachments from a share file, with their new names; others are dropped
  const shareTakeAttach = (list, map) => (Array.isArray(list) ? list.slice(0, SHARE_ATTACH_MAX).filter((a) => a && map.has(a.file) && ['image', 'video', 'audio'].includes(map.get(a.file).kind)).map((a) => ({ file: map.get(a.file).file, kind: map.get(a.file).kind, name: str(a.name, 120) || 'Attachment' })) : []);

  function shareDoc(kind, item) {
    let items;
    if (kind === 'event') items = { event: shareEvent(item) };
    else if (kind === 'board') {
      const cards = state.events.filter((e) => e.board === item.id);
      items = { board: { name: item.name, lists: item.lists.map((l) => ({ id: l.id, name: l.name })) }, cards: cards.map((c) => ({ ...shareEvent(c), list: c.list })) };
    } else if (kind === 'deck') items = { deck: { name: item.name }, cards: FLASH().cards.filter((c) => c.deck === item.id).map((c) => ({ front: c.front, back: c.back, ...(c.frontImg ? { frontImg: c.frontImg } : {}), ...(c.backImg ? { backImg: c.backImg } : {}) })) };
    else if (kind === 'life') items = { life: withAttach({ title: item.title, html: item.html, tags: item.tags || [] }, item.attach) };
    else if (kind === 'folio') items = { folio: Folio.toShare(item) };
    else if (kind === 'page') items = { pages: PG.toShare(vPages().filter((p) => p.id === item.id || (!pvItemHidden(p) && !pvItemHidden(p, 'body') && !p.sensitive)), item.id, item.inside) }; // a Sensitive page inside does not leave with it
    else if (kind === 'notebook') items = { entry: { title: item.title, date: item.date, tags: item.tags, body: item.body } };
    return { format: SHARE_FORMAT, version: SHARE_VERSION, app: 'Helium Workspace', publisher: 'Helium U Studios', kind, created: new Date().toISOString(), items };
  }
  const shareTitle = (kind, item) => (kind === 'event' || kind === 'life' || kind === 'notebook' || kind === 'page' ? item.title : item.name) || 'Shared';

  // "Share as a file…": a plain .helium, or a .helium-enc with a password of its own
  function shareAsFile(kind, item) {
    if (!api || !api.saveFile) return toast('Saving files needs the desktop app.');
    if (item.locked) return toast('Unlock the note first: a locked note is not put in a share file.');
    lockDialog(`Share “${shareTitle(kind, item).slice(0, 60)}” as a file`, (box, close) => {
      const tick = el('input'); tick.type = 'checkbox'; tick.id = 'share-pw';
      const lab = el('label', 'lock-tick'); lab.htmlFor = 'share-pw'; lab.append(tick, document.createTextNode(' Protect it with a password'));
      const p1 = pwField('Password for this file (8 or more characters)'), p2 = pwField('Password again');
      const pws = el('div', 'lock-dlg'); pws.append(p1, p2); pws.hidden = true;
      tick.onchange = () => { pws.hidden = !tick.checked; if (tick.checked) p1.focus(); };
      const msg = el('p', 'lock-msg'); msg.setAttribute('aria-live', 'polite');
      const foot = el('div', 'modal-foot');
      const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button'; cancel.onclick = close;
      const go = el('button', 'btn primary', 'Save file'); go.type = 'submit';
      foot.append(el('div', 'spacer'), cancel, go);
      const doc0 = shareDoc(kind, item);
      const names = shareFileNames(doc0);
      const fTick = el('input'); fTick.type = 'checkbox'; fTick.id = 'share-files'; fTick.checked = true;
      const fLab = el('label', 'lock-tick'); fLab.htmlFor = 'share-files';
      fLab.append(fTick, document.createTextNode(` Include its pictures, videos and sounds (${plural(names.length, 'file')}, up to 30 MB in all)`));
      fLab.hidden = !names.length;
      box.append(el('p', null, `A file your friend opens in Helium (Import › Helium share file). It holds this ${SHARE_KINDS[kind]} only.${kind === 'folio' ? ' Entries marked “Only for you” and files from your Library are not in it.' : kind === 'page' ? ' The cards it is linked to, and your bookmarks, are not in it.' : ''}`), fLab, lab, pws, msg, foot);
      box.onsubmit = async (e) => {
        e.preventDefault();
        let doc, skipped = 0;
        if (names.length && fTick.checked) {
          go.disabled = true; msg.textContent = 'Packing the files…';
          try {
            const packed = kind === 'page' ? await pgPack(names) : await api.sharePack(names);
            doc = { ...doc0, files: packed.files || {} };
            // pictures of a portfolio that did not fit go in smaller, as they do on its web page
            const left = kind === 'folio' ? await pfPackSmall(item, packed) : packed.skipped || [];
            skipped = left.length;
          } catch (err) { msg.textContent = String(err && err.message || err); go.disabled = false; return; }
          go.disabled = false; msg.textContent = '';
        } else doc = shareDropFiles(doc0);
        if (!doc.files || !Object.keys(doc.files).length) doc = shareDropFiles(doc);
        const left = skipped ? ` ${plural(skipped, 'file')} did not fit (30 MB in all) or could not be read, so ${skipped === 1 ? 'it was' : 'they were'} left out.` : '';
        const text = JSON.stringify(doc);
        try {
          if (tick.checked) {
            if (p1.value !== p2.value) { msg.textContent = 'The two passwords are not the same.'; return; }
            go.disabled = true; msg.textContent = 'Encrypting…';
            const sealed = await api.shareSeal(text, p1.value);
            if (await api.saveFile({ name: `${safeName(shareTitle(kind, item))}.helium-enc`, text: sealed })) { close(); toast(`Saved. Send the file, and tell your friend the password another way.${left}`); }
          } else if (await api.saveFile({ name: `${safeName(shareTitle(kind, item))}.helium`, text })) { close(); toast(`Saved. Send the file to a friend with Helium.${left}`); }
        } catch (err) { msg.textContent = String(err && err.message || err); }
        go.disabled = false;
      };
    });
  }

  // ----- bringing one in -----
  async function importIcsFiles() {
    if (!api) return toast('Importing needs the desktop app.');
    try {
      const files = await api.importIcs();
      if (files.length) icsPreview(files); // 2.8c: shows what will be added first
    } catch (e) {
      toast('Could not import: ' + e.message);
    }
  }
  async function importShare() {
    if (!api || !api.importShare) return toast('This needs the desktop app.');
    let files;
    try { files = await api.importShare(); } catch (e) { return toast(String(e && e.message || e)); }
    for (const f of files || []) {
      let doc;
      try { doc = JSON.parse(f.text); } catch { toast(`“${f.name}” is not a Helium share file.`); continue; }
      if (doc && doc.format === 'helium-share-enc') {
        const text = await shareAskOpen(f.name, f.text);
        if (!text) continue;
        try { doc = JSON.parse(text); } catch { toast(`“${f.name}” is damaged.`); continue; }
      }
      const files = doc && doc.format === SHARE_FORMAT && (Number(doc.version) || 0) <= SHARE_VERSION ? await shareUnpackFiles(doc) : new Map();
      const r = shareAdd(doc, files);
      toast(r.error ? `“${f.name}”: ${r.error}` : r.done);
    }
  }
  function shareAskOpen(name, text) {
    return new Promise((resolve) => {
      lockDialog(`“${name.slice(0, 60)}” has a password`, (box, close) => {
        const pw = pwField('The file’s password'); pw.autocomplete = 'off';
        const msg = el('p', 'lock-msg'); msg.setAttribute('aria-live', 'polite');
        const foot = el('div', 'modal-foot');
        const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button'; cancel.onclick = () => { close(); resolve(null); };
        const go = el('button', 'btn primary', 'Open'); go.type = 'submit';
        foot.append(el('div', 'spacer'), cancel, go);
        box.append(pw, msg, foot);
        box.onsubmit = async (e) => {
          e.preventDefault();
          go.disabled = true; msg.textContent = 'Opening…';
          try { const t = await api.shareOpen(text, pw.value); if (t) { close(); resolve(t); return; } msg.textContent = 'That password is not right.'; } catch (err) { msg.textContent = String(err && err.message || err); }
          go.disabled = false;
        };
      });
    });
  }
  // a cleaned event from a share file, with a fresh id
  function shareCleanEvent(e) {
    if (!e || typeof e !== 'object') return null;
    const start = dateLike(e.start);
    const ev = { id: uid(), title: str(e.title, 300) || 'Untitled', start, end: dateLike(e.end) || start, allDay: !!e.allDay, notes: str(e.notes, 20000), location: str(e.location, 300), color: /^#[0-9a-f]{6}$/i.test(e.color || '') ? e.color : '', done: !!e.done };
    if (e.type === 'task') ev.type = 'task';
    if (Number.isFinite(e.reminder) && e.reminder >= 0 && e.reminder <= 40320) ev.reminder = e.reminder;
    if (e.repeat && typeof e.repeat === 'object') ev.repeat = JSON.parse(JSON.stringify(e.repeat));
    if (dateLike(e.due)) ev.due = e.due;
    return R.repairWhen(ev);
  }
  // adds what a share file holds: { done: message } or { error }
  function shareAdd(doc, files = new Map()) {
    if (!doc || doc.format !== SHARE_FORMAT || !doc.items || typeof doc.items !== 'object') return { error: 'not a Helium share file.' };
    if ((Number(doc.version) || 0) > SHARE_VERSION) return { error: 'it was made by a newer Helium. Update Helium to open it.' };
    const it = doc.items;
    const before = snapshot();
    if (doc.kind === 'event') {
      const ev = shareCleanEvent(it.event);
      if (!ev || !ev.start) return { error: 'the event in it has no date.' };
      const at = shareTakeAttach(it.event.attach, files);
      if (at.length) ev.attach = at;
      state.events.push(ev);
      save(); render(); undoable(`Added “${ev.title}” to your calendar.`, before);
      return { done: `Added “${ev.title}”.` };
    }
    if (doc.kind === 'board') {
      const src = it.board && typeof it.board === 'object' ? it.board : null;
      if (!src || !Array.isArray(src.lists)) return { error: 'the board in it is damaged.' };
      const listIds = new Map(src.lists.slice(0, 100).map((l) => [String(l.id), uid()]));
      const b = { id: uid(), name: str(src.name, 120) || 'Shared board', lists: src.lists.slice(0, 100).map((l) => ({ id: listIds.get(String(l.id)), name: str(l.name, 120) || 'List' })) };
      if (!state.workspaces.length) state.workspaces.push({ id: uid(), name: 'Shared', boards: [] });
      state.workspaces[0].boards.push(b);
      let n = 0;
      for (const c of (Array.isArray(it.cards) ? it.cards : []).slice(0, SHARE_MAX_ITEMS)) {
        const list = listIds.get(String(c && c.list));
        if (!list) continue;
        const ev = shareCleanEvent({ ...c, start: c.start || '' }) || null;
        if (!ev) continue;
        Object.assign(ev, { board: b.id, list, order: Number.isFinite(c.order) ? c.order : n });
        const at = shareTakeAttach(c.attach, files);
        if (at.length) ev.attach = at;
        if (!ev.start) delete ev.start;
        state.events.push(ev); n++;
      }
      prShowBoard(b.id);
      save(); render(); undoable(`Added the board “${b.name}” with ${plural(n, 'card')}.`, before);
      return { done: `Added the board “${b.name}”.` };
    }
    if (doc.kind === 'deck') {
      const d = { id: uid(), name: str(it.deck && it.deck.name, 80) || 'Shared deck' };
      FLASH().decks.push(d);
      let n = 0;
      for (const c of (Array.isArray(it.cards) ? it.cards : []).slice(0, SHARE_MAX_ITEMS)) {
        if (!c || typeof c.front !== 'string' || typeof c.back !== 'string') continue;
        const card = addFlashCard(d.id, c.front, c.back);
        if (!card) break;
        for (const k of ['frontImg', 'backImg']) { const m = files.get(c[k]); if (m && m.kind === 'image') card[k] = m.file; }
        n++;
      }
      save(); undoable(`Added the deck “${d.name}” with ${plural(n, 'card')}.`, before);
      return { done: `Added the deck “${d.name}”.` };
    }
    if (doc.kind === 'life') {
      const s = it.life || {};
      const now = new Date().toISOString();
      const p = { id: uid(), topic: (LIFE().topics[0] || {}).id || '', title: str(s.title, 140) || 'Shared note', html: sanitize(str(s.html, 400000)), tags: (Array.isArray(s.tags) ? s.tags : []).filter((t) => typeof t === 'string').map((t) => t.slice(0, 40).toLowerCase()).slice(0, 12), attach: shareTakeAttach(s.attach, files), created: now, updated: now };
      LIFE().posts.unshift(p);
      save(); undoable(`Added the Life Note “${p.title}”.`, before);
      return { done: `Added the Life Note “${p.title}”.` };
    }
    if (doc.kind === 'notebook') {
      const s = it.entry || {};
      const n = labNoteNew(str(s.body, LAB_NOTE_CHARS));
      if (!n) return { error: 'the notebook is full.' };
      n.title = str(s.title, 200) || 'Shared entry'; n.tags = str(s.tags, 200);
      if (/^\d{4}-\d{2}-\d{2}$/.test(s.date || '')) n.date = s.date;
      save(); undoable(`Added “${n.title}” to the Lab notebook.`, before);
      return { done: `Added “${n.title}” to the Lab notebook.` };
    }
    if (doc.kind === 'folio') {
      if (state.folios.length >= Folio.MAX.folios) return { error: `there is room for ${Folio.MAX.folios} portfolios.` };
      const p = Folio.fromShare(it.folio, { id: uid, html: (h) => sanitize(str(h, Folio.MAX.html)), file: (n) => files.get(n), now: new Date().toISOString() });
      if (!p) return { error: 'the portfolio in it is damaged.' };
      state.folios.push(p); pfUI.id = p.id; pfUI.words = pfUI.skill = '';
      if (state.mode !== 'portfolio') setMode('portfolio');
      save(); render(); undoable(`Added the portfolio “${p.name}” with ${pfCount(p.items.length)}.`, before);
      return { done: `Added the portfolio “${p.name}”.` };
    }
    if (doc.kind === 'page') {
      if (!state.workspaces.length) state.workspaces.push({ id: uid(), name: 'Shared', boards: [] });
      const w = prNow() || state.workspaces[0], got = PG.fromShare(it.pages, { id: uid, html: (h) => sanitize(h, { pages: true }), file: (n) => (files.has(n) ? files.get(n).file : ''), ws: w.id, column: prColumns(w)[0].id, now: new Date().toISOString() });
      if (!got) return { error: 'the page in it is damaged.' };
      const pos = state.pages.reduce((m, p) => (p.ws === w.id ? Math.max(m, p.pos + 1, p.order + 1) : m), 0);
      for (const p of got) { p.pos += pos; p.order += pos; if (Paper.cleanIcon(p.icon)) p.icon = Paper.cleanIcon(p.icon); else delete p.icon; }
      state.pages.push(...got);
      const first = got.find((p) => !p.parent);
      save(); undoable(`Added the page “${first.title || 'Untitled page'}” to “${w.name}”.`, before);
      pgOpen(first.id);
      return { done: `Added the page “${first.title || 'Untitled page'}” to “${w.name}”.` };
    }
    return { error: 'it holds something this version does not know.' };
  }
  window.heliumDiagnostics.share = { doc: (kind, i) => shareDoc(kind, kind === 'event' ? state.events[i] : kind === 'deck' ? FLASH().decks[i] : kind === 'life' ? LIFE().posts[i] : kind === 'notebook' ? state.lab.notebook[i] : kind === 'folio' ? state.folios[i] : kind === 'page' ? { ...state.pages[i], inside: true } : allBoards()[i].b), add: (doc) => shareAdd(doc), import: () => importShare(), names: (doc) => shareFileNames(doc), addWithFiles: async (doc) => shareAdd(doc, await shareUnpackFiles(doc)) };
  // for the scripted tests: open the Share as a file dialog for an event id or a deck, and make a deck
  window.shareAsFileForTest = (kind, x) => shareAsFile(kind, kind === 'event' ? state.events.find((e) => e.id === x) : x);
  window.shareDeckForTest = (name, pairs) => { const d = { id: uid(), name }; FLASH().decks.push(d); for (const [f, b] of pairs) addFlashCard(d.id, f, b); save(); return d; };
