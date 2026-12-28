  // ---------- Assistants: reading and editing any kind of item (3.3, decision 048) ----------
  // The rules (which kinds, which fields, what each may hold) are web/assist-kinds.js and assist.js,
  // which know nothing of the page. This part gives them a draft copy of the data and what only the
  // page knows: what may be shared, the rich-text cleaner, the choices in Settings. Nothing is kept
  // until the person has seen what would change and allowed it.
  // Settings an assistant may see and change. Not here: anything that goes online, plays, listens,
  // locks, hides, or decides what assistants themselves may do.
  const ASST_SETTINGS = ['theme', 'look', 'lookClear', 'accent', 'notesBg', 'zoom', 'h12', 'clockSeconds', 'scrollBars', 'contrast', 'motion', 'weekStart', 'eventMinutes', 'eventReminder', 'taskReminder', 'notify', 'inApp', 'snooze', 'splash', 'startOn', 'spellcheck', 'closeToTray'];
  const ASST_NO_UNDO = new Set(['settings', 'online']); // not in the undo steps (01-history.js)
  function asstSettingsList() {
    const rows = new Map(settingsSchema().flatMap(([, list]) => list).filter((r) => r && ASST_SETTINGS.includes(r.key)).map((r) => [r.key, r]));
    const out = ASST_SETTINGS.filter((k) => rows.has(k)).map((key) => { const r = rows.get(key); return { key, label: r.label, type: !r.type || r.type === 'look' ? 'choice' : r.type, options: r.options, none: r.type === 'anycolor' }; });
    const mins = (list) => list.map((m) => [m, `${m} minutes`]);
    out.push({ key: 'focusWork', label: 'Focus timer, work', type: 'choice', options: mins(FOCUS_WORK) }, { key: 'focusBreak', label: 'Focus timer, break', type: 'choice', options: mins(FOCUS_BREAK) },
      { key: 'worldClocks', label: 'World clocks', type: 'cities', cities: CITIES.map((c) => ({ id: `${c[0]}|${c[2]}`, name: c[0] })) });
    return out;
  }
  // may an item of this kind be given out? The answer is the same whether or not Private is on.
  function asstShared(kind, it, d) {
    if (!it || boxHas(it.id)) return false; // it has a lock of its own: never, open or not
    const gone = (...a) => pvAlways(() => pvGone(...a));
    switch (kind) {
      case 'event': case 'task': case 'card': case 'milestone': return asstShare.ev(it);
      case 'category': return !pvAlways(() => pvGoneCat(it));
      case 'project': return !pvAlways(() => pvGoneWs(it));
      case 'board': return asstShare.board(it, (d.workspaces.find((w) => w.boards.some((b) => b.id === it.id)) || null));
      case 'list': { const w = d.workspaces.find((x) => x.boards.some((b) => b.lists.includes(it))); return !!w && asstShare.board(w.boards.find((b) => b.lists.includes(it)), w); }
      case 'page': return asstShare.page(it);
      case 'page_column': { const w = d.workspaces.find((x) => (x.docColumns || []).includes(it)); return !!w && !boxHas(w.id) && !pvAlways(() => pvGoneWs(w)); }
      case 'sticky_note': return asstShare.note(it);
      case 'note_link': return [it.from, it.to].every((id) => { const n = d.notes.find((x) => x.id === id); return n && asstShare.note(n); });
      case 'life_note': return asstShare.post(it);
      case 'topic': return !pvAlways(() => pvGoneTopic(it));
      case 'library_item': return asstShare.lib(it);
      case 'shelf': return !pvAlways(() => pvGoneShelf(it));
      case 'bookcase': return !pvAlways(() => pvGoneCase(it));
      case 'document_template': return !gone(it.id, it.name, pvPlain(it));
      case 'deck': return !pvAlways(() => pvGoneDeck(it));
      case 'flashcard': return !gone(it.id, it.front, it.back) && !pvAlways(() => pvGoneDeck(d.flash.decks.find((x) => x.id === it.deck)));
      case 'reminder': return !gone(it.id, it.text);
      case 'template': return !gone(it.id, it.name, it.data && it.data.title);
      case 'lab_note': return !it.locked && !gone(it.id, it.title, it.tags, it.body);
      case 'alarm': case 'lab_plate': return !gone(it.id, it.label);
      case 'desktop_icon': return !pvAlways(() => pvGoneDesk(it));
      case 'sheet': case 'habit': case 'lab_timer': case 'music_link': return !it.sensitive && !gone(it.id, it.name);
      case 'setting': return true;
      default: return false; // a kind this list does not know is not shared
    }
  }
  const asstBox = (html, pages) => { const t = document.createElement('template'); t.innerHTML = sanitize(html, { pages }); return t.content; }; // inert
  // changes words where they stand, in the one piece of text that holds them
  function asstSwap(html, find, put, pages) {
    const root = asstBox(html, pages), walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), hits = [];
    const flat = (s) => s.replace(/\u00a0/g, ' ');
    let n, count = 0;
    while ((n = walk.nextNode())) { const parts = flat(n.data).split(flat(find)).length - 1; count += parts; if (parts) hits.push(n); }
    if (!count) throw new Error(`“${find.slice(0, 80)}” is not in the text as one piece (formatting may split it). Read the text again.`);
    if (count > 1) throw new Error(`“${find.slice(0, 80)}” is in the text ${count} times. Give more of the words around it.`);
    const t = hits[0], at = flat(t.data).indexOf(flat(find));
    t.data = t.data.slice(0, at) + put + t.data.slice(at + find.length);
    const out = document.createElement('div'); out.append(root);
    return out.innerHTML;
  }
  function asstCtx() {
    const now = new Date();
    return {
      can: asstOpen, shared: asstShared, uid, now: now.toISOString(), ms: now.getTime(), today: R.fmtDate(now),
      clean: (h, pages) => sanitize(h, { pages }), markdown: (h, pages) => htmlToMd(h, { pages, level: 0, asst: true }),
      pictures: (h, pages) => [...asstBox(h, pages).querySelectorAll('img')].map((x) => x.outerHTML), swap: asstSwap,
      validZone: (z) => R.validZone(z), parseMusic: parseOnline, settings: asstSettingsList(), colours: COLORS, noteColours: NOTE_COLORS, centre: viewCenter(),
      eventMinutes: state.settings.eventMinutes || 60, eventReminder: defRem('event'), taskReminder: defRem('task'),
    };
  }
  // The data the rules work on: copies of the parts a list of changes may touch, the rest as it is
  // (only read). Of the settings, only the ones in the list are there at all.
  function asstDraft(changes) {
    const d = {}, touch = new Set((Array.isArray(changes) ? changes : []).flatMap((c) => { const k = c && Object.prototype.hasOwnProperty.call(AssistKinds.KINDS, c.kind) ? AssistKinds.KINDS[c.kind] : null; return k ? k.keys : []; }));
    for (const k of ['events', 'categories', 'workspaces', 'pages', 'notes', 'links', 'alarms', 'reminders', 'flash', 'desktop', 'sheets', 'lab', 'habits', 'templates', 'online', 'library', 'life']) d[k] = touch.has(k) ? structuredClone(state[k]) : state[k];
    d.settings = Object.fromEntries(asstSettingsList().map((s) => [s.key, state.settings[s.key]]));
    return d;
  }
  // puts an allowed draft in place of the data, and lets everything that shows or times it know
  function asstKeep(keys, d) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // a field being typed in saves itself first
    if (historyTimer) recordHistory(); // what the person did just before stays its own undo step
    for (const k of keys) {
      if (k === 'settings') Object.assign(state.settings, d.settings);
      else if (k === 'online') { const old = new Map(state.online.map((m) => [m.id, m])); state.online = d.online.map((m) => (old.has(m.id) ? Object.assign(old.get(m.id), m) : m)); } // the player holds on to the one that is playing
      else state[k] = d[k];
    }
    if (pgUI.open && !pageById(pgUI.open)) { pgLeave(); pgUI.open = null; }
    if (lifeUI.post && !LIFE().posts.some((p) => p.id === lifeUI.post)) lifeUI.post = null;
    if (lifeUI.topic !== 'all' && !LIFE().topics.some((t) => t.id === lifeUI.topic)) lifeUI.topic = 'all';
    if (libUI.open && !libItem(libUI.open)) libUI.open = null;
    if (libUI.shelf !== 'all' && !libUI.shelf.startsWith('case:') && !allShelves().includes(libUI.shelf)) libUI.shelf = 'all';
    if (keys.includes('flash')) { if (flashUI.deck !== 'all' && !FLASH().decks.some((x) => x.id === flashUI.deck)) flashUI.deck = 'all'; flashUI.study = null; }
    if (keys.includes('alarms')) snoozes = snoozes.filter((s) => state.alarms.some((a) => a.id === s.alarm.id));
    save();
    recordHistory();
    if (keys.includes('settings')) applySettings();
    if (keys.includes('lab')) labSchedule();
    if (keys.includes('reminders')) repaintReminders();
    if (keys.includes('alarms') || keys.includes('settings')) paintClockAlarm();
    if (!$('#music-pop').hidden && keys.includes('online')) renderMusic();
    render();
  }

  Object.assign(ASST_TOOLS, {
    describe_items(a) { return Assist.describe(asstCtx(), asstDraft(), a); },
    find_items(a) { return Assist.find(asstCtx(), asstDraft(), a); },
    get_item(a) { return Assist.get(asstCtx(), asstDraft(), a); },
    change_items(a, who, entry) {
      const work = () => { const d = asstDraft(a.changes); return { d, plan: Assist.plan(asstCtx(), d, a.changes) }; };
      const { plan } = work();
      if (!plan.real) return { done: true, note: 'Everything was like that already; nothing had to change.', changes: plan.results };
      if (readOnly) throw new Error('Helium is only reading its data now (it is from a newer version), so nothing can be changed.');
      const n = plan.real, only = plan.keys.every((k) => ASST_NO_UNDO.has(k));
      entry.detail = n === 1 ? plan.lines[0].split('\n')[0] : `${n} changes`;
      const list = plan.lines.map((l, i) => (n > 1 ? `${i + 1}. ${l}` : l)).join('\n');
      const undoLine = plan.keys.some((k) => ASST_NO_UNDO.has(k)) ? '\n\nSettings and music links are not covered by Undo.' : '';
      const yes = plan.deletes === n ? (n === 1 ? 'Delete' : `Delete ${n}`) : plan.deletes ? `Allow, and delete ${plan.deletes}` : 'Allow';
      return asstAsk(who, `make ${n === 1 ? 'this change' : `these ${n} changes`}:\n\n${list}${undoLine}`, yes, () => {
        // worked out again now: something may have changed while the question waited
        const now = work();
        if (now.plan.lines.join('\n') !== plan.lines.join('\n')) throw new Error('Something changed in Helium while the question was open, so nothing was kept. Read it again and ask again.');
        asstKeep(now.plan.keys, now.d);
        const msg = `Claude made ${n === 1 ? 'a change' : `${n} changes`}: ${plan.lines[0].split('\n')[0].slice(0, 80)}${n > 1 ? ' and more' : ''}`;
        if (only) toast(msg, null, { safe: false }); else undoable(msg);
        return { done: true, changes: now.plan.results };
      }, { deletes: plan.deletes > 0, wide: true });
    },
  });
