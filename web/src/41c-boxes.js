  // ---------- locks for one thing at a time (3.8, decision 077; the rules are in web/boxes.js, the keys in boxes.rs) ----------
  // While something is locked it is not in `state` at all: state.boxes holds its sealed contents and, if you want,
  // its name. So nothing in Helium can show, find, share or ring it. While it is open it is in `state` like anything
  // else, but every document that is written (dataDoc) has it taken out again and sealed first.
  // Undo starts afresh whenever something is opened or locked: a step from before would bring it back, or lose it.
  const BOX_IDLE_MIN = 10, BOX_PASS_MIN = 8;
  const boxUI = PANE ? HOST.boxes() : { open: new Map(), ids: new Set(), chain: Promise.resolve(), closing: false }; // open: lock id -> { key, kind, id, was: [[folder, now, before]], text, sealed: Set }
  const boxLog = (e) => String((e && e.message) || e);
  /** Whether something belongs to an open lock: kept from assistants, and treated as Sensitive while Private is on. */
  const boxHas = (id) => boxUI.ids.has(id);
  const boxRefs = () => [...boxUI.open.values()];
  const boxWord = (kind) => window.Boxes.NAMES[kind] || 'thing';
  const boxNewId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, '0')).join('');
  // One thing at a time: opening, locking and changing a lock wait for each other.
  const boxOnce = (fn) => { const p = boxUI.chain.then(fn); boxUI.chain = p.catch(() => {}); return p; };

  /** The document for the disk: without what belongs to a lock, and with the sealed copies. */
  function boxDoc(doc) {
    const out = boxUI.open.size ? window.Boxes.strip(doc, boxRefs()).doc : doc;
    return { ...out, boxes: state.boxes };
  }
  function boxAdopt(doc) { for (const k of Object.keys(doc)) if (state[k] !== doc[k]) state[k] = doc[k]; }
  const boxFiles = (data) => window.Boxes.files(data, window.Pages.filesIn);
  /** Brings the sealed copies up to date. Before every write: what is open is only ever written sealed. Throws when it cannot. */
  async function boxSealAll() {
    if (!boxUI.open.size) return;
    const { doc, data } = window.Boxes.strip({ ...state }, boxRefs()), ids = new Set();
    let rest = null;
    for (const o of boxRefs()) {
      const d = data.get(o.key), b = state.boxes.find((x) => x.id === o.key);
      if (!b) continue;
      if (!d) { o.gone = true; continue; } // deleted while open: the last sealed copy stays until it is locked, for Undo
      o.gone = false;
      for (const id of window.Boxes.idsIn(d)) ids.add(id);
      const text = JSON.stringify({ data: d, was: o.was });
      if (text === o.text && b.enc) continue;
      const fresh = boxFiles(d).filter((f) => !o.sealed.has(`${f.folder}/${f.file}`));
      if (fresh.length) {
        // a file that something outside uses as well stays readable for that
        rest = rest || JSON.stringify(doc);
        const mine = fresh.filter((f) => !rest.includes(JSON.stringify(f.file).slice(1, -1)));
        if (mine.length) await api.boxSealFiles(o.key, mine.map((f) => [f.folder, f.file]), false);
        for (const f of mine) o.sealed.add(`${f.folder}/${f.file}`);
      }
      const enc = await api.boxSeal(o.key, text);
      const face = b.show === 'name' ? window.Boxes.face('name', o, window.Boxes.find(state, o) || { name: b.name, it: {} }) : {};
      const next = { ...b, ...face, enc, rings: b.ring ? window.Boxes.rings(d, Date.now(), R) : [] };
      o.text = text;
      state.boxes = state.boxes.map((x) => (x.id === o.key ? next : x));
    }
    boxUI.ids = ids;
  }
  // files with their new names, in the data and in the words it holds
  function boxRenamed(d, moved) { return JSON.parse(window.Boxes.rename(JSON.stringify(d), moved.filter((m) => m.file !== m.now).map((m) => [m.file, m.now]))); }
  // what is on screen from it is let go: open documents are saved, editors closed
  async function boxLeave(ids) {
    for (const s of [...ofUI.open.values()]) if (ids.has(s.id)) { await ofSave(s); await ofClose(s, { drop: true, stay: true }); }
    if (pdfNow && ids.has(pdfNow.id)) pdfClose();
    if (state.mode === 'boards') pgLeave();
    if (libUI.open && ids.has(libUI.open)) libUI.open = null;
    if (lifeUI.post && ids.has(lifeUI.post)) lifeUI.post = null;
    if (labUI.note && ids.has(labUI.note)) labUI.note = null;
    if (flashUI.deck && ids.has(flashUI.deck)) { flashUI.deck = 'all'; flashUI.study = null; }
    if (pgUI.open && ids.has(pgUI.open)) pgUI.open = null;
    noteSel.clear();
    // words about it that are still on the page, seen or not: the last message, and an open menu
    $('#toast').replaceChildren(); $('#toast').hidden = true; closeMenu(); $('#ctx-menu').replaceChildren();
  }
  // after something went away or came back
  function boxDone() {
    if (!allBoards().some((x) => x.b.id === state.boardId)) state.boardId = null;
    if (!state.workspaces.some((w) => w.id === state.projectId)) state.projectId = null;
    historyReset(); save({ quiet: true }); render(); boxButton();
  }

  /** Gives `ref` ({ kind, id }) a lock. It stays open. Resolves with { key, recovery }. */
  const boxMake = (ref, password, { show = 'hidden', ring = false } = {}) => boxOnce(async () => {
    const found = window.Boxes.find(state, ref); if (!found) throw new Error('It is not there any more.');
    if (boxRefs().some((o) => o.kind === ref.kind && o.id === ref.id)) throw new Error('It has a lock already.');
    if (ref.kind === 'item') await boxLeave(new Set([ref.id])); else if (ref.kind === 'page' || ref.kind === 'project') await boxLeave(new Set());
    await flushSave();
    const key = boxNewId(), made = await api.boxMake(key, password); let moved = [];
    try {
      const t = window.Boxes.take({ ...state }, ref), rest = JSON.stringify(t.doc);
      const mine = boxFiles(t.data).filter((f) => !rest.includes(JSON.stringify(f.file).slice(1, -1)));
      moved = mine.length ? await api.boxSealFiles(key, mine.map((f) => [f.folder, f.file]), true) : [];
      boxAdopt(window.Boxes.put(t.doc, boxRenamed(t.data, moved)));
      const o = { key, ...ref, was: moved.map((m) => [m.folder, m.now, m.file]), text: '', sealed: new Set(moved.map((m) => `${m.folder}/${m.now}`)) };
      state.boxes = [...state.boxes, { id: key, ...window.Boxes.face(show, ref, found), ring, head: made.head, enc: null, rings: [] }];
      boxUI.open.set(key, o);
      await boxSealAll();
    } catch (e) {
      // put everything back as it was: names, files, no lock
      boxUI.open.delete(key); state.boxes = state.boxes.filter((b) => b.id !== key);
      if (moved.length) {
        const back = await api.boxFreeFiles(key, moved.map((m) => [m.folder, m.now, m.file])).catch(() => []), t = window.Boxes.take({ ...state }, ref);
        if (t.data) boxAdopt(window.Boxes.put(t.doc, boxRenamed(t.data, back)));
      }
      api.boxClose(key).catch(() => {}); throw e;
    }
    await api.boxForgetSearch(); boxDone(); await flushSave();
    return { key, recovery: made.recovery };
  });

  /** Takes it out of the older copies of the data as well (backups), and puts the sealed contents in its place. */
  const boxCopies = (key) => boxOnce(async () => {
    const o = boxUI.open.get(key), b = state.boxes.find((x) => x.id === key), done = { cleaned: 0, unreadable: 0 }; if (!o || !b) return done;
    const head = { ...b, enc: null, rings: [] }, names = o.was.map(([, now, before]) => [before, now]);
    for (const name of await api.boxCopies()) {
      try {
        const v = await api.boxCopyRead(name); if (!v) { done.unreadable++; continue; }
        const t = window.Boxes.take(v, o); if (!t.data) continue;
        const d = JSON.parse(window.Boxes.rename(JSON.stringify(t.data), names));
        const enc = await api.boxSeal(key, JSON.stringify({ data: d, was: o.was }));
        await api.boxCopyWrite(name, { ...t.doc, ...(t.doc.version === 9 ? { version: 10 } : {}), boxes: [...window.Boxes.clean(t.doc.boxes).filter((x) => x.id !== key), { ...head, enc }] });
        done.cleaned++;
      } catch (e) { console.warn('box copies', e); done.unreadable++; }
    }
    return done;
  });

  /** Locks it: sealed, gone from the page, the key forgotten. */
  const boxShut = (key) => boxOnce(async () => {
    const o = boxUI.open.get(key); if (!o) return;
    boxUI.closing = true;
    try {
      let d = window.Boxes.strip({ ...state }, boxRefs()).data.get(key);
      await boxLeave(d ? window.Boxes.idsIn(d) : new Set());
      await flushSave(); await boxSealAll();
      d = window.Boxes.strip({ ...state }, boxRefs()).data.get(key);
      let boxes = state.boxes;
      if (!d) { boxes = boxes.filter((b) => b.id !== key); await api.boxDropFiles(key); } // it was deleted while open
      else {
        // files that came in while it was open get a name that says nothing, now that nothing uses them
        const late = boxFiles(d).filter((f) => o.sealed.has(`${f.folder}/${f.file}`)), moved = late.length ? (await api.boxSealFiles(key, late.map((f) => [f.folder, f.file]), true)).filter((m) => m.file !== m.now) : [];
        const was = [...o.was, ...moved.map((m) => [m.folder, m.now, m.file])], enc = await api.boxSeal(key, JSON.stringify({ data: boxRenamed(d, moved), was }));
        boxes = state.boxes.map((b) => (b.id === key ? { ...b, enc, rings: b.ring ? window.Boxes.rings(d, Date.now(), R) : [] } : b));
      }
      const { doc } = window.Boxes.strip({ ...state }, boxRefs());
      // the others that are open go back at once: only this one leaves
      const others = window.Boxes.strip({ ...state }, boxRefs()).data; let out = doc;
      for (const x of boxRefs()) if (x.key !== key && others.get(x.key)) out = window.Boxes.put(out, others.get(x.key));
      boxUI.open.delete(key); boxAdopt(out); state.boxes = boxes;
      await api.boxClose(key);
      boxUI.ids = new Set(boxRefs().flatMap((x) => (others.get(x.key) ? [...window.Boxes.idsIn(others.get(x.key))] : [])));
      boxDone(); await flushSave();
    } finally { boxUI.closing = false; }
  });
  async function boxShutAll() {
    if (PANE) return paneAsk('boxShutAll');
    for (const key of [...boxUI.open.keys()]) await boxShut(key);
  }

  /**
   * Opens what `secret` (a password or a recovery key) fits: the lock `key`, or, without one, every hidden lock.
   * Resolves with [{ key, kind, id, name }], or { needs } when the project it belongs to is not there.
   */
  const boxOpen = (key, secret, { alone = false } = {}) => boxOnce(async () => {
    const tries = state.boxes.filter((b) => !boxUI.open.has(b.id) && window.Boxes.usable(b) && (key ? b.id === key : b.show !== 'name')), got = [];
    for (const b of tries) {
      const text = await api.boxOpen(b.id, b.head, b.enc, secret); if (text === null || text === undefined) continue;
      const { data, was } = JSON.parse(text), ws = window.Boxes.needs(state, data);
      if (ws && !alone) { await api.boxClose(b.id); return { needs: ws, key: b.id }; }
      if (ws) state.workspaces = [...state.workspaces, { id: ws, name: 'Opened without its project', boards: [] }];
      boxAdopt(window.Boxes.put({ ...state }, data));
      boxUI.open.set(b.id, { key: b.id, kind: data.kind, id: data.id, was: Array.isArray(was) ? was : [], text, sealed: new Set(boxFiles(data).map((f) => `${f.folder}/${f.file}`)) });
      got.push({ key: b.id, kind: data.kind, id: data.id, name: (window.Boxes.find(state, data) || {}).name || '' });
    }
    if (got.length) { prLoad(state); await boxSealAll(); boxDone(); }
    return got;
  });

  /** Takes the lock off: everything is ordinary again. It must be open. */
  const boxFree = (key) => boxOnce(async () => {
    const o = boxUI.open.get(key); if (!o) throw new Error('Open it first.');
    const all = window.Boxes.strip({ ...state }, boxRefs()).data.get(key); if (!all) throw new Error('It is not there any more.');
    await boxLeave(window.Boxes.idsIn(all));
    const d = window.Boxes.take({ ...state }, o).data, before = new Map(o.was.map(([f, now, b]) => [`${f}/${now}`, b]));
    const back = await api.boxFreeFiles(key, boxFiles(d).map((f) => [f.folder, f.file, before.get(`${f.folder}/${f.file}`) || f.file]));
    const t = window.Boxes.take({ ...state }, o); boxAdopt(window.Boxes.put(t.doc, boxRenamed(t.data, back)));
    boxUI.open.delete(key); state.boxes = state.boxes.filter((b) => b.id !== key); await api.boxClose(key);
    boxUI.ids = new Set(); boxDone(); await flushSave();
  });

  /** Reminders of what is locked: only that there is one. */
  function boxRing(from, to) {
    for (const b of state.boxes) {
      if (boxUI.open.has(b.id) || !b.ring || !(b.rings || []).some((t) => t > from && t <= to)) continue;
      const title = b.show === 'name' ? `Reminder in “${b.name}”` : 'A reminder', body = 'It is locked. Open it to see what it is.';
      if (state.settings.notify && api) api.notify({ title: pvText(title, 'personal') === title ? title : PV_GENERIC, body: PV.on ? '' : body, date: R.fmtDate(new Date(to)) });
      if (state.settings.inApp) toast(`🔔 ${title}. ${body}`, b.show === 'name' ? { label: 'Open', fn: () => boxAsk(b.id) } : undefined);
    }
  }

  // ----- the dialogs -----
  const boxFoot = (close, go) => { const f = el('div', 'modal-foot'), c = el('button', 'btn ghost', 'Cancel'); c.type = 'button'; c.onclick = close; f.append(el('div', 'spacer'), c, go); return f; };
  const boxMsg = () => { const m = el('p', 'lock-msg'); m.setAttribute('aria-live', 'polite'); return m; };
  const boxGo = (label) => { const b = el('button', 'btn primary', label); b.type = 'submit'; return b; };
  function boxChoice(name, options, value) {
    const box = el('div', 'box-choice'); box.setAttribute('role', 'radiogroup');
    for (const [v, label, hint] of options) {
      const l = el('label', 'box-opt'), r = el('input'), t = el('span'); r.type = 'radio'; r.name = name; r.value = v; r.checked = v === value;
      t.append(el('b', null, label), el('small', null, hint)); l.append(r, t); box.append(l);
    }
    return { box, get: () => (box.querySelector('input:checked') || {}).value };
  }
  const boxTick = (text, on) => { const l = el('label', 'lock-tick'), i = el('input'); i.type = 'checkbox'; i.checked = on; l.append(i, document.createTextNode(` ${text}`)); return { l, i }; };

  /** “Lock with a password…” */
  function boxNew(ref) {
    if (PANE) return paneAsk('boxNew', ref);
    const found = window.Boxes.find(state, ref); if (!found) return;
    const word = boxWord(ref.kind);
    lockDialog(`Lock this ${word}`, (box, close) => {
      const p1 = pwField(`Password for this ${word} (${BOX_PASS_MIN} or more characters)`), p2 = pwField('Password again'), msg = boxMsg(), go = boxGo('Lock it');
      const show = boxChoice('box-show', [['hidden', 'Hide it completely', 'Nobody can see that it exists. You open it with Ctrl + K › Open something locked.'], ['name', 'Show its name with a padlock', 'Its name stays visible, nothing in it does.']], 'hidden');
      const ring = boxTick('Ring its reminders while it is locked, without saying what they are', false), old = boxTick('Take it out of my older backups on this computer too', true);
      box.append(el('p', null, `“${pvText(found.name, 'personal')}” ${{ category: 'and everything in it', project: ', its boards and its pages', board: 'and its cards', page: 'and the pages below it', deck: 'and its cards' }[ref.kind] || ''} will be encrypted on this computer with a password of its own. Its files are encrypted too.`.replace(' ,', ',').replace('  ', ' ')), p1, p2, show.box, ring.l, old.l, msg, boxFoot(close, go));
      box.onsubmit = async (e) => {
        e.preventDefault();
        if (p1.value !== p2.value) { msg.textContent = 'The two passwords are not the same.'; return; }
        if (p1.value.length < BOX_PASS_MIN) { msg.textContent = `Use at least ${BOX_PASS_MIN} characters.`; return; }
        go.disabled = true; msg.textContent = 'Encrypting…';
        try {
          const { key, recovery } = await boxMake(ref, p1.value, { show: show.get(), ring: ring.i.checked });
          let note = '';
          if (old.i.checked) { msg.textContent = 'Taking it out of your backups…'; const c = await boxCopies(key); if (c.cleaned) note = ` It was taken out of ${c.cleaned} older ${c.cleaned === 1 ? 'copy' : 'copies'} too.`; if (c.unreadable) note += ` ${c.unreadable} could not be read and ${c.unreadable === 1 ? 'was' : 'were'} left alone.`; }
          box.replaceChildren(lockShowRecovery(recovery, `This key opens it if you forget the password.${note}`, () => { close(); boxShut(key).then(() => toast('Locked.')).catch((err) => toast(`Could not lock it: ${boxLog(err)}`)); }));
          const last = box.querySelector('.btn.primary'); last.textContent = 'Lock it now';
          const later = el('button', 'btn ghost', 'Keep it open for now'); later.type = 'button'; later.disabled = true; later.onclick = close; last.after(later);
          box.querySelector('#lock-saved').addEventListener('change', (ev) => { later.disabled = !ev.target.checked; });
          box.querySelector('.set-hint').textContent = `It is shown only now. Without your password or this key nobody can open this ${word}, not even Helium U Studios.`;
        } catch (err) { msg.textContent = boxLog(err); go.disabled = false; }
      };
    });
  }
  /** Asks for the password of one lock, or (no key) opens whatever hidden thing it fits. */
  function boxAsk(key) {
    if (PANE) return paneAsk('boxAsk', key);
    const b = key ? state.boxes.find((x) => x.id === key) : null;
    lockDialog(b ? `Open “${pvText(b.name, 'personal')}”` : 'Open something locked', (box, close) => {
      const pw = secretInput('password', 'Password or recovery key'), msg = boxMsg(), go = boxGo('Open'); let alone = false; pw.autocomplete = 'current-password';
      if (!b) box.append(el('p', 'set-hint', 'Type its password. Everything hidden that it fits opens.'));
      box.append(pw, msg, boxFoot(close, go));
      if (b) { const f = el('button', 'link', 'Lost the password and the recovery key?'); f.type = 'button'; f.onclick = () => { close(); boxDrop(b); }; box.append(f); }
      box.onsubmit = async (e) => {
        e.preventDefault(); if (!pw.value) return;
        go.disabled = true; msg.textContent = 'Checking…';
        try {
          const got = await boxOpen(key || null, pw.value, { alone });
          if (got.needs) { msg.textContent = 'The project it belongs to is locked too, or was deleted. Open that first, or press Open again to have it without its project.'; alone = true; go.disabled = false; return; }
          if (!got.length) { msg.textContent = b ? 'That is not right.' : 'Nothing opens with that.'; pw.select(); go.disabled = false; return; }
          close(); boxShow(got[0]);
          const mins = boxIdle(); toast(`${got.length === 1 ? `“${pvText(got[0].name, 'personal')}” is open.` : `${got.length} things are open.`}${mins ? ` Locks by itself after ${mins} minutes without use.` : ''}`, { label: 'Lock now', fn: () => boxShutAll() });
        } catch (err) { msg.textContent = boxLog(err); go.disabled = false; }
      };
    });
  }
  // goes to what was opened
  function boxShow({ kind, id }) {
    if (kind === 'project') { const w = state.workspaces.find((x) => x.id === id); if (w) { setMode('boards'); prOpen(w); } }
    else if (kind === 'board') { setMode('boards'); prOpenBoard(id); }
    else if (kind === 'page') { const p = state.pages.find((x) => x.id === id); if (p) { setMode('boards'); state.projectId = p.ws; state.projTab = 'docs'; pgUI.open = id; render(); } }
    else if (kind === 'category') { state.tab = 'cats'; setMode('calendar'); render(); }
    else if (kind === 'note') setMode('notes');
    else if (kind === 'folio') setMode('portfolio');
    else if (kind === 'entry') { labUI.tab = 'notebook'; labUI.note = id; setMode('lab'); render(); }
    else { libUI.tab = { item: 'shelves', post: 'life', deck: 'cards', sheet: 'sheets' }[kind] || 'shelves'; setMode('library'); render(); }
  }
  function boxDrop(b) {
    askConfirm(`Delete “${pvText(b.name, 'personal')}” for good? Without its password or recovery key nobody can open it. This cannot be undone.`, 'Delete it', () => boxOnce(async () => {
      if (boxUI.open.has(b.id)) return;
      await api.boxDropFiles(b.id); state.boxes = state.boxes.filter((x) => x.id !== b.id); boxDone();
      toast('Deleted.');
    }).catch((e) => toast(boxLog(e))));
  }
  function boxRekey(key) {
    if (PANE) return paneAsk('boxRekey', key);
    lockDialog('Change its password', (box, close) => {
      const p1 = pwField(`New password (${BOX_PASS_MIN} or more characters)`), p2 = pwField('New password again'), msg = boxMsg(), go = boxGo('Change');
      box.append(p1, p2, el('p', 'set-hint', 'Older backups still open with the old password.'), msg, boxFoot(close, go));
      box.onsubmit = async (e) => {
        e.preventDefault(); if (p1.value !== p2.value) { msg.textContent = 'The two passwords are not the same.'; return; }
        go.disabled = true; msg.textContent = 'Changing…';
        try {
          const r = await api.boxRekey(key, p1.value);
          state.boxes = state.boxes.map((b) => (b.id === key ? { ...b, head: r.head } : b)); save({ quiet: true }); await flushSave();
          box.replaceChildren(lockShowRecovery(r.recovery, 'The password is changed. The old recovery key no longer works; this is the new one.', close));
        } catch (err) { msg.textContent = boxLog(err); go.disabled = false; }
      };
    });
  }
  // switches between hidden and name shown, or rings on and off
  async function boxFace(key, change) {
    if (PANE) return paneAsk('boxFace', key, change);
    const o = boxUI.open.get(key); if (!o) return;
    state.boxes = state.boxes.map((b) => {
      if (b.id !== key) return b;
      const n = { ...b, ...change }; if (n.show !== 'name') for (const k of ['kind', 'name', 'parent', 'color']) delete n[k];
      return n;
    });
    o.text = ''; save({ quiet: true });
  }
  const boxOf = (kind, id) => boxRefs().find((o) => o.kind === kind && o.id === id);

  /** The row for a right-click menu: lock it, or what can be done with its lock. */
  function boxRow(id) {
    if (!id || !api || !api.boxMake || readOnly) return false;
    const kind = window.Boxes.kindOf(state, id); if (!kind) return false;
    const o = boxOf(kind, id);
    return o ? { label: '🔓 Its lock…', fn: () => boxMenu(o.key) } : { label: '🔒 Lock with a password…', fn: () => boxNew({ kind, id }) };
  }
  function boxMenu(key) {
    if (PANE) return paneAsk('boxMenu', key);
    const b = state.boxes.find((x) => x.id === key); if (!b) return;
    lockDialog('Its lock', (box, close) => {
      const row = (label, fn, cls = 'btn') => { const x = el('button', cls, label); x.type = 'button'; x.onclick = () => { close(); fn(); }; box.append(x); };
      row('Lock it now', () => boxShut(key).catch((e) => toast(boxLog(e))), 'btn primary');
      row(b.show === 'name' ? 'Hide its name too while it is locked' : 'Show its name with a padlock while it is locked', () => { boxFace(key, { show: b.show === 'name' ? 'hidden' : 'name' }); toast('Changed.'); });
      row(b.ring ? 'Do not ring its reminders while it is locked' : 'Ring its reminders while it is locked, without saying what', () => { boxFace(key, { ring: !b.ring }); toast('Changed.'); });
      row('Change its password…', () => boxRekey(key));
      row('Take the lock off', () => askConfirm('Take the lock off? It is kept readable again, like everything else.', 'Take it off', () => boxFree(key).then(() => toast('The lock is off.')).catch((e) => toast(boxLog(e)))));
      row('Close', () => {}, 'btn ghost');
    });
  }

  // ----- what shows of them -----
  /** Buttons for what is locked with its name shown: `kinds`, and of one project when `parent` is given. */
  function boxStubs(kinds, parent) {
    return state.boxes.filter((b) => b.show === 'name' && !boxUI.open.has(b.id) && kinds.includes(b.kind) && (parent === undefined || b.parent === parent)).map((b) => {
      const r = el('button', 'box-stub'), name = pvText(b.name, 'personal'); r.dataset.box = b.id;
      r.append(el('span', 'box-pad', '🔒'), el('span', 'name', name)); r.title = `Locked ${boxWord(b.kind)}. Press to open it.`; r.setAttribute('aria-label', `${name}, locked ${boxWord(b.kind)}`);
      r.onclick = (e) => { e.stopPropagation(); boxAsk(b.id); };
      return r;
    });
  }
  // the padlock in the title bar: only while something is open or shows its name. A hidden lock is never hinted at.
  function boxButton() {
    if (PANE) return;
    const n = boxUI.open.size, named = state.boxes.filter((b) => b.show === 'name').length, b = $('#btn-boxes'); if (!b) return;
    b.hidden = !n && !named; b.classList.toggle('on', n > 0); b.textContent = n ? '🔓' : '🔒';
    b.title = n ? `${n} locked ${n === 1 ? 'thing is' : 'things are'} open. Press to lock or open.` : 'Locked things'; b.setAttribute('aria-label', b.title);
    b.onclick = () => {
      const r = b.getBoundingClientRect(), rows = boxRefs().map((o) => { const f = window.Boxes.find(state, o); return { label: `Lock “${pvText(f ? f.name : 'it', 'personal')}” now`, fn: () => boxShut(o.key).then(() => toast('Locked.')).catch((e) => toast(boxLog(e))) }; });
      if (rows.length > 1) rows.push({ label: 'Lock all of them now', fn: () => boxShutAll().then(() => toast('Locked.')) });
      const closed = state.boxes.filter((x) => x.show === 'name' && !boxUI.open.has(x.id)).map((x) => ({ label: `Open “${pvText(x.name, 'personal')}”…`, fn: () => boxAsk(x.id) }));
      showMenu(r.left, r.bottom + 6, [...rows, ...(rows.length && closed.length ? [null] : []), ...closed, null, { label: 'Open something hidden…', fn: () => boxAsk() }]);
    };
  }
  const boxIdle = () => (Number.isFinite(state.settings.boxIdle) ? state.settings.boxIdle : BOX_IDLE_MIN);
  function boxSettingsRows() {
    if (!api || !api.boxMake) return [];
    return [
      { label: 'Lock single things', hint: 'Right-click a calendar category, project, board, page, Library item, sheet or note › Lock with a password. Each has a password of its own and is encrypted on this computer', button: 'Open something locked…', action: () => boxAsk() },
      { key: 'boxIdle', label: 'Lock them again after', hint: 'No typing or clicking in Helium for this long. Ctrl + Shift + L locks them at once', options: [[0, 'Never'], [2, '2 minutes'], [5, '5 minutes'], [10, '10 minutes'], [30, '30 minutes'], [60, '1 hour']], fallback: BOX_IDLE_MIN },
    ];
  }
  // by itself after a while without use, but not from under an open dialog
  function wireBoxes() {
    setInterval(() => {
      const mins = boxIdle();
      if (!boxUI.open.size || boxUI.closing || !mins || Date.now() - lockUI.last < mins * MIN || document.querySelector('.overlay:not([hidden])')) return;
      boxShutAll().then(() => toast('Locked again after a while without use.')).catch((e) => toast(`Could not lock: ${boxLog(e)}`));
    }, LOCK_IDLE_CHECK_MS);
    boxButton();
  }
  window.heliumDiagnostics.boxes = () => ({ open: boxRefs().map((o) => ({ key: o.key, kind: o.kind, id: o.id, was: o.was })), boxes: state.boxes, ids: boxUI.ids.size });
  window.heliumDiagnostics.boxDo = { make: boxMake, copies: boxCopies, shut: boxShut, open: boxOpen, free: boxFree, seal: boxSealAll, ring: boxRing, face: boxFace };
  // for the scripted tests: a look at and a change of the data, and what would be found or given out
  window.heliumDiagnostics.editState = (fn) => { const r = fn(state); save(); render(); return r; };
  window.heliumDiagnostics.titles = (text) => searchTitles(text).map((r) => r.id);
  window.heliumDiagnostics.asstMay = (kind, id) => asstShared(kind, byId(id), state);
  window.heliumDiagnostics.undo = () => undo();
