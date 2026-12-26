  // ---------- Desktop customisation (2.7 test 2) ----------
  // state.desktop.look: how the dashboard looks (card order and sizes, card style, density, the
  // clock, the greeting, which parts of the top show). state.desktop.pins: the side panel's
  // shortcuts to the things the user picks (a board, a deck, a Life Note, a Library item), which
  // replace the "Go to" list (it repeated the bar at the top). Both are cleaned on load
  // (cleanDeskLook, cleanDeskPins) and saved in the data file with the rest of the Desktop.
  const DESK_SIZES = [['auto', 'Automatic'], ['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['full', 'Full width']];
  const DESK_STYLES = [['frost', 'Frosted'], ['solid', 'Solid'], ['glass', 'Glass (see the background through it)'], ['outline', 'Outline']];
  const DESK_CLOCKS = [['big', 'Big'], ['small', 'Small'], ['off', 'Hidden']];
  const DESK_PIN_MAX = 12;
  const DESK_PIN_KINDS = ['page', 'board', 'deck', 'life', 'lib'];
  const DESK_NAME_MAX = 40;
  const DOCK_SECTIONS = ['calendar', 'boards', 'notes', 'library', 'office', 'lab', 'portfolio', 'watch', 'settings'];
  const DESK_LOOK_VERSION = 2; // 2: the frosted look and the Dock (3.3.1)
  const pick = (v, list, d) => (list.some(([k]) => k === v) ? v : d);
  function deskLookDefault() {
    return { order: HD_CARDS.map(([id]) => id), size: {}, style: 'frost', density: 'cozy', clock: 'big', greet: true, name: '', quote: true, acts: true, web: true, dock: true, dockSections: true, dockGrow: true, dockSet: false, dockAll: true, dockHide: false, dockBadges: true, dockSecs: [...DOCK_SECTIONS], dockOrder: [], free: false, place: {}, v: DESK_LOOK_VERSION };
  }
  function cleanDeskLook(l) {
    const o = l && typeof l === 'object' ? l : {};
    const d = deskLookDefault();
    const known = new Set(d.order);
    // the saved order first (known cards only, once each), then any card added since
    const order = [...new Set((Array.isArray(o.order) ? o.order : []).filter((x) => known.has(x)))];
    for (const id of d.order) if (!order.includes(id)) order.push(id);
    const size = {};
    if (o.size && typeof o.size === 'object') for (const id of d.order) { const v = pick(o.size[id], DESK_SIZES, 'auto'); if (v !== 'auto') size[id] = v; }
    // a look saved before 3.3.1 with the plain default gets the new one, once; Glass and Outline were
    // choices and stay
    const style = (o.v || 0) < DESK_LOOK_VERSION && o.style === 'solid' ? 'frost' : pick(o.style, DESK_STYLES, 'frost');
    return { order, size, style, density: o.density === 'compact' ? 'compact' : 'cozy', clock: pick(o.clock, DESK_CLOCKS, 'big'),
      greet: o.greet !== false, quote: o.quote !== false, name: typeof o.name === 'string' ? [...o.name].filter((c) => c >= ' ').join('').trim().slice(0, DESK_NAME_MAX) : '', acts: o.acts !== false, web: o.web !== false,
      dock: o.dock !== false, dockSections: o.dockSections !== false, dockGrow: o.dockGrow !== false, dockSet: o.dockSet === true,
      // 3.3.2: the Dock in every section, hiding, badges, its order; and cards placed by hand (78-free-cards.js)
      dockAll: o.dockAll !== false, dockHide: o.dockHide === true, dockBadges: o.dockBadges !== false,
      dockSecs: dockSecsOf(o), dockHas: [...DOCK_SECTIONS],
      dockOrder: [...new Set((Array.isArray(o.dockOrder) ? o.dockOrder : []).filter((x) => typeof x === 'string' && x.length <= 64))].slice(0, 60),
      free: o.free === true, place: CardGrid.clean(o.place, [...known]), v: DESK_LOOK_VERSION };
  }
  // The sections in the Dock. One that did not exist when the look was saved (dockHas; Portfolio before
  // 3.7.0) is added once, before Settings; what was taken off on purpose stays off.
  function dockSecsOf(o) {
    if (!Array.isArray(o.dockSecs)) return [...DOCK_SECTIONS];
    const has = Array.isArray(o.dockHas) ? o.dockHas : DOCK_SECTIONS.filter((x) => x !== 'portfolio' && x !== 'office');
    const secs = [...new Set(o.dockSecs.filter((x) => DOCK_SECTIONS.includes(x)))];
    const add = DOCK_SECTIONS.filter((x) => !has.includes(x) && !secs.includes(x)), at = secs.indexOf('settings');
    if (secs.length) secs.splice(at < 0 ? secs.length : at, 0, ...add);
    return secs;
  }
  function cleanDeskPins(p) {
    const out = [], seen = new Set();
    for (const x of Array.isArray(p) ? p : []) {
      if (out.length >= DESK_PIN_MAX) break;
      if (!x || !DESK_PIN_KINDS.includes(x.kind) || typeof x.ref !== 'string' || !x.ref || x.ref.length > 64) continue;
      const k = `${x.kind}:${x.ref}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ kind: x.kind, ref: x.ref });
    }
    return out;
  }
  const deskLook = () => (state.desktop.look = cleanDeskLook(state.desktop.look));
  function setDeskLook(patch) {
    state.desktop.look = cleanDeskLook({ ...deskLook(), ...patch });
    save();
    if (state.mode === 'desktop') renderDesktop();
  }

  // what can be pinned, with how to open it; a pin whose thing has gone is not shown
  function deskPinTargets() {
    const out = [];
    for (const w of state.workspaces || []) for (const b of w.boards || []) if (!pvGoneBoard(b, w)) out.push({ kind: 'board', ref: b.id, label: boardName(b) || 'Board', icon: '▤', hint: 'Board', open: () => prOpenBoard(b.id) });
    for (const p of vPages()) out.push({ kind: 'page', ref: p.id, label: pvItem(p, p.title || 'Untitled page'), icon: '▤', hint: 'Project page', open: () => pgOpen(p.id) });
    for (const d of vDecks()) out.push({ kind: 'deck', ref: d.id, label: d.name || 'Deck', icon: '❏', hint: 'Flashcards', open: () => goLibrary('cards', () => { flashUI.deck = d.id; flashUI.study = null; flashUI.editing = null; renderLibrary(); }) });
    for (const p of vPosts()) out.push({ kind: 'life', ref: p.id, label: p.title || 'Untitled note', icon: '❦', hint: 'Life Note', open: () => goLibrary('life', () => { lifeUI.topic = 'all'; lifeUI.post = p.id; renderLibrary(); }) });
    for (const it of vLibItems()) out.push({ kind: 'lib', ref: it.id, label: it.title || 'Library item', icon: '❒', hint: 'Library', open: () => goLibrary('shelves', () => openLibrary(it.id)) });
    return out;
  }
  function deskPinned() {
    const all = new Map(deskPinTargets().map((t) => [`${t.kind}:${t.ref}`, t]));
    return cleanDeskPins(state.desktop.pins).map((p) => all.get(`${p.kind}:${p.ref}`)).filter(Boolean);
  }
  function deskPin(kind, ref, on) {
    const pins = cleanDeskPins(state.desktop.pins).filter((p) => !(p.kind === kind && p.ref === ref));
    if (on) {
      if (pins.length >= DESK_PIN_MAX) { toast(`That is ${DESK_PIN_MAX} pins. Unpin one first.`); return; }
      pins.push({ kind, ref });
    }
    state.desktop.pins = pins;
    save();
    if (state.mode === 'desktop') renderDeskSide();
  }
  // a searchable list of everything that can be pinned
  function openDeskPinPicker() {
    const over = el('div', 'overlay dpin-overlay');
    const box = el('div', 'modal dpin');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Pin to the Desktop');
    const head = el('div', 'modal-head');
    const x = el('button', 'icon-btn', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Close');
    head.append(el('h2', null, 'Pin to the Desktop'), x);
    const find = el('input', 'dpin-find');
    find.type = 'search'; find.placeholder = 'Find a board, deck, Life Note or Library item'; find.setAttribute('aria-label', 'Find');
    const list = el('div', 'dpin-list');
    list.setAttribute('role', 'list');
    const close = () => { over.remove(); if (state.mode === 'desktop') renderDeskSide(); };
    x.onclick = close;
    over.addEventListener('mousedown', (e) => { if (e.target === over) close(); });
    over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
    const paint = () => {
      const q = find.value.trim().toLowerCase();
      const pinned = new Set(cleanDeskPins(state.desktop.pins).map((p) => `${p.kind}:${p.ref}`));
      const rows = deskPinTargets().filter((t) => !q || t.label.toLowerCase().includes(q) || t.hint.toLowerCase().includes(q)).slice(0, 200);
      list.replaceChildren(...rows.map((t) => {
        const on = pinned.has(`${t.kind}:${t.ref}`);
        const r = el('button', 'dpin-row' + (on ? ' on' : ''));
        r.type = 'button';
        r.setAttribute('aria-pressed', String(on));
        r.append(el('span', 'ds-ic', t.icon), el('span', 'ds-label', t.label), el('span', 'set-hint', on ? 'Pinned ✓' : t.hint));
        r.onclick = () => { deskPin(t.kind, t.ref, !on); paint(); };
        return r;
      }));
      if (!rows.length) list.append(el('p', 'set-hint', q ? 'Nothing matches.' : 'Nothing to pin yet: make a board, a deck, a Life Note or add to the Library first.'));
    };
    find.oninput = paint;
    box.append(head, find, list);
    over.append(box);
    document.body.append(over);
    paint();
    find.focus();
  }

  // the side panel's top sections: pinned things, and what is coming up next
  function deskSidePinned(sec, row) {
    const list = el('div', 'ds-list ds-pins');
    for (const t of deskPinned()) {
      const r = row(t.icon, t.label, t.open);
      r.title = `${t.hint} · right-click to unpin`;
      r.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [{ label: 'Unpin', fn: () => deskPin(t.kind, t.ref, false) }]); };
      list.append(r);
    }
    const add = row('+', list.children.length ? 'Pin something…' : 'Pin a board, deck or note…', openDeskPinPicker);
    add.classList.add('ds-add');
    list.append(add);
    return sec('Pinned', list);
  }
  function deskSideNext(sec, row) {
    const now = new Date(), to = R.addDays(R.startOfDay(now), 2);
    const occ = R.allOccurrences(vEvents().filter((e) => e.start && !e.board && !isTask(e)), now, to)
      .filter((o) => !o.ev.allDay && o.end > now).sort((a, b) => a.start - b.start).slice(0, 4);
    const list = el('div', 'ds-list');
    for (const o of occ) {
      const today = R.startOfDay(o.start).getTime() === R.startOfDay(now).getTime();
      const r = row('◷', evT(o.ev, '(untitled)'), () => openEditor(o.ev), `${today ? '' : 'Tmrw '}${tm(o.start)}`);
      r.classList.add('ds-next');
      list.append(r);
    }
    if (!occ.length) list.append(el('p', 'set-hint ds-none', 'Nothing in the next two days.'));
    return sec('Coming up', list);
  }

  // the Customise panel
  let deskCustomBox = null;
  const DESK_PRESETS = {
    everything: { label: 'Everything', look: { order: HD_CARDS.map(([id]) => id), size: {}, clock: 'big', acts: true, web: true, density: 'cozy' }, hidden: [] },
    focused: { label: 'Focused', look: { order: ['today', 'tasks', 'focus', 'habits'], size: { today: 'l', tasks: 'l', focus: 'm', habits: 'm' }, clock: 'big', acts: true, web: false, density: 'cozy' }, hidden: ['boards', 'reading', 'flash', 'notes', 'life', 'status'] },
    study: { label: 'Study', look: { order: ['flash', 'reading', 'focus', 'today', 'life', 'habits'], size: { flash: 'l', reading: 'l' }, clock: 'small', acts: true, web: true, density: 'cozy' }, hidden: ['boards', 'notes', 'tasks', 'status'] },
    minimal: { label: 'Minimal', look: { order: ['today', 'tasks'], size: { today: 'l', tasks: 'l' }, clock: 'small', acts: false, web: false, density: 'compact' }, hidden: HD_CARDS.map(([id]) => id).filter((id) => !['today', 'tasks'].includes(id)) },
  };
  function deskApplyPreset(id) {
    const p = DESK_PRESETS[id];
    if (!p) return;
    state.desktop.cards = { ...(state.desktop.cards || {}), hidden: [...new Set([...p.hidden, ...HD_LATER])] };
    setDeskLook({ ...p.look, free: false, place: {} }); // a preset is a layout of its own
  }
  // "Surprise me": a random style, density, clock and gradient (the user's own picture is kept)
  function deskSurprise(rand = Math.random) {
    const one = (list) => list[Math.floor(rand() * list.length) % list.length];
    const bg = cleanDeskBg(state.settings.deskBg);
    if (bg.kind !== 'image') {
      const [, a, b, angle] = one(DESK_BG_PRESETS);
      setDeskBg({ kind: 'gradient', a, b, angle, dim: 20 + Math.floor(rand() * 30) });
    }
    const order = [...deskLook().order];
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    setDeskLook({ style: one(['glass', 'glass', 'solid', 'outline']), density: one(['cozy', 'compact']), clock: one(['big', 'big', 'small']), order, free: false, place: {} });
  }
  function openDeskCustomise() {
    if (deskCustomBox) { deskCustomBox.querySelector('button').focus(); return; }
    const over = el('div', 'overlay dcu-overlay');
    const box = el('div', 'modal dcu');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'dcu-title');
    const head = el('div', 'modal-head');
    const h = el('h2', null, 'Customise the Desktop'); h.id = 'dcu-title';
    const x = el('button', 'icon-btn', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Close');
    head.append(h, x);
    const body = el('div', 'dcu-body');
    const close = () => { over.remove(); deskCustomBox = null; };
    x.onclick = close;
    over.addEventListener('mousedown', (e) => { if (e.target === over) close(); });
    over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
    const select = (label, list, value, fn) => {
      const s = el('select');
      s.setAttribute('aria-label', label);
      for (const [v, l] of list) s.append(new Option(l, v));
      s.value = value;
      s.onchange = () => fn(s.value);
      return s;
    };
    const line = (label, ctl, hint) => { const r = el('div', 'dcu-line'); const l = el('div', 'dcu-label'); l.append(el('span', null, label)); if (hint) l.append(el('span', 'set-hint', hint)); r.append(l, ctl); return r; };
    const paint = () => {
      const look = deskLook(), hidden = hdHidden();
      const focusKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.dcu : '';
      body.replaceChildren();
      // presets
      const pre = el('div', 'dcu-presets');
      for (const [id, p] of Object.entries(DESK_PRESETS)) { const b = el('button', 'btn ghost', p.label); b.type = 'button'; b.dataset.dcu = `preset-${id}`; b.onclick = () => { deskApplyPreset(id); paint(); }; pre.append(b); }
      const sur = el('button', 'btn primary', '✦ Surprise me'); sur.type = 'button'; sur.dataset.dcu = 'surprise'; sur.title = 'A random look: card style, layout and a background gradient';
      sur.onclick = () => { deskSurprise(); paint(); };
      pre.append(sur);
      body.append(el('h3', 'dcu-h', 'Start from'), pre);
      // cards
      body.append(el('h3', 'dcu-h', 'Cards'), el('p', 'set-hint', look.free ? 'The cards lie where you put them. Order and size here are for laying them out by themselves.' : 'On the Desktop, drag a card by its top line to put it anywhere, or pull its corner to resize it.'));
      if (look.free) { const auto = el('button', 'btn ghost dcu-auto', 'Lay the cards out by themselves'); auto.type = 'button'; auto.dataset.dcu = 'auto'; auto.onclick = () => { freeOff(); paint(); }; body.append(auto); }
      const cards = el('div', 'dcu-cards');
      look.order.forEach((id, i) => {
        const label = (HD_CARDS.find((c) => c[0] === id) || [id, id])[1];
        const r = el('div', 'dcu-card' + (hidden.has(id) ? ' off' : ''));
        r.dataset.card = id;
        const show = el('input'); show.type = 'checkbox'; show.checked = !hidden.has(id); show.setAttribute('aria-label', `Show ${label}`); show.dataset.dcu = `show-${id}`;
        show.onchange = () => { hdToggle(id); paint(); };
        const name = el('span', 'dcu-name', label);
        const size = select(`${label} size`, DESK_SIZES, look.size[id] || 'auto', (v) => { setDeskLook({ size: { ...deskLook().size, [id]: v } }); paint(); });
        size.dataset.dcu = `size-${id}`;
        const up = el('button', 'icon-btn', '↑'); up.type = 'button'; up.disabled = i === 0; up.setAttribute('aria-label', `Move ${label} up`); up.dataset.dcu = `up-${id}`;
        const dn = el('button', 'icon-btn', '↓'); dn.type = 'button'; dn.disabled = i === look.order.length - 1; dn.setAttribute('aria-label', `Move ${label} down`); dn.dataset.dcu = `down-${id}`;
        const move = (d) => { const o = [...deskLook().order]; const j = i + d; [o[i], o[j]] = [o[j], o[i]]; setDeskLook({ order: o }); paint(); };
        up.onclick = () => move(-1); dn.onclick = () => move(1);
        r.append(show, name, size, up, dn);
        cards.append(r);
      });
      body.append(cards);
      // the look
      body.append(el('h3', 'dcu-h', 'Look'));
      body.append(
        lookNow() === 'current' ? line('Card style', select('Card style', DESK_STYLES, look.style, (v) => { setDeskLook({ style: v }); paint(); }), 'Glass suits a background picture')
          : line('Card style', el('span', 'set-hint', lookNow() === 'water' ? 'Water' : 'Glass'), 'Settings › Appearance › Look decides this'),
        line('Spacing', select('Spacing', [['cozy', 'Comfortable'], ['compact', 'Compact']], look.density, (v) => { setDeskLook({ density: v }); paint(); })),
        line('Clock', select('Clock', DESK_CLOCKS, look.clock, (v) => { setDeskLook({ clock: v }); paint(); })),
      );
      const greet = switchCtl(look.greet, (v) => setDeskLook({ greet: v }));
      const name = el('input', 'dcu-nameinput'); name.maxLength = DESK_NAME_MAX; name.placeholder = 'Your name (optional)'; name.value = look.name; name.setAttribute('aria-label', 'Name in the greeting');
      name.onchange = () => setDeskLook({ name: name.value });
      const g = el('div', 'dcu-greet'); g.append(greet, ...(PV.on ? [] : [name])); // your name is not in the page while Private is on
      body.append(line('Greeting', g, 'Good morning, and your name if you like. Kept on this computer only'),
        line('Quote', switchCtl(look.quote, (v) => setDeskLook({ quote: v })), 'A line from history under the greeting. Click it for another'),
        line('Quick actions', switchCtl(look.acts, (v) => setDeskLook({ acts: v })), '+ Event, + Task and the rest'),
        line('Web search box', switchCtl(look.web, (v) => setDeskLook({ web: v })), 'Needs internet when you use it'));
      body.append(el('h3', 'dcu-h', 'Dock'),
        line('Show the Dock', switchCtl(look.dock, (v) => { setDeskLook({ dock: v }); paint(); }), 'The bar of icons at the bottom. Right-click an icon to keep it there, or drag it in'),
        ...(look.dock ? [line('Sections in the Dock', switchCtl(look.dockSections, (v) => setDeskLook({ dockSections: v })), 'Calendar, Projects, Notes and the rest'),
          ...(look.dockSections && look.dockSecs.length < DOCK_SECTIONS.length ? [(() => { const all = el('button', 'btn ghost', 'Put them all back'); all.type = 'button'; all.dataset.dcu = 'dock-all'; all.onclick = () => { setDeskLook({ dockSecs: [...DOCK_SECTIONS] }); paint(); }; return line('Sections you took off', all); })()] : []),
          line('In every section', switchCtl(look.dockAll, (v) => setDeskLook({ dockAll: v })), 'Rest the pointer at the bottom edge of the window. Not over a web page, or side by side'),
          line('Hide it on the Desktop too', switchCtl(look.dockHide, (v) => setDeskLook({ dockHide: v })), 'It comes up from the bottom edge'),
          line('Number badges', switchCtl(look.dockBadges, (v) => setDeskLook({ dockBadges: v })), 'Tasks due today or late, and flashcards to study'),
          line('Icons grow under the pointer', switchCtl(look.dockGrow, (v) => setDeskLook({ dockGrow: v })), 'Never while Settings asks for less motion')] : []));
      const foot = el('div', 'dcu-foot');
      const bg = el('button', 'btn', 'Background…'); bg.type = 'button'; bg.onclick = () => { close(); openDeskBg(); };
      const reset = el('button', 'btn ghost', 'Reset to the usual look'); reset.type = 'button'; reset.dataset.dcu = 'reset';
      reset.onclick = () => { state.desktop.cards = { ...(state.desktop.cards || {}), hidden: [...HD_LATER] }; state.desktop.look = deskLookDefault(); save(); renderDesktop(); paint(); };
      foot.append(bg, reset);
      body.append(foot);
      const back = focusKey && body.querySelector(`[data-dcu="${focusKey}"]`);
      if (back) back.focus();
    };
    box.append(head, body);
    over.append(box);
    document.body.append(over);
    deskCustomBox = over;
    paint();
    x.focus();
  }
  window.heliumDiagnostics.deskLook = () => ({ look: deskLook(), pins: cleanDeskPins(state.desktop.pins), pinned: deskPinned().map((t) => t.label), side: [...document.querySelectorAll('#side-desk .ds-h')].map((x) => x.textContent) });
  window.heliumDiagnostics.deskSurprise = (seed) => { let s = seed >>> 0; deskSurprise(() => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)); };
