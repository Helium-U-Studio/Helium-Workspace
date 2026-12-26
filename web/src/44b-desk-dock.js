  // ---------- the Dock, the section icons, and icons you choose (3.3.1) ----------
  // The Dock is a frosted bar at the bottom of the Desktop: the sections of Helium, then the
  // programs, web apps, files and folders you keep there. Icons grow under the pointer. Everything
  // it opens can also be opened elsewhere (the bar at the top, "Your programs"), so hiding it in
  // Customise loses nothing.
  // Ownership: one element, rebuilt with the page; one animation frame at most, dropped with it.
  const DOCK_MAX = 14; // your own things in the Dock
  const DOCK_FIRST = 7; // how many of your programs it starts with
  const DOCK_REACH = 130; // pixels each side of the pointer that grow
  const DOCK_GROW = 0.55; // how much the icon under the pointer grows
  // name, colours, and the drawing (24 × 24, one stroke), for every section and Desktop card
  const APP_ICONS = {
    desktop: ['Desktop', '#6f8cff', '#4059d8', 'M4 5h16v11H4zM9 20h6M12 16v4'],
    calendar: ['Calendar', '#ff7a70', '#e0403a', 'M5 6h14v14H5zM5 10h14M9 4v4M15 4v4M9 14h2M13 14h2'],
    boards: ['Projects', '#5aa9ff', '#2468d6', 'M4 5h5v14H4zM10.5 5h5v9h-5zM17 5h3v12h-3z'],
    notes: ['Notes', '#ffd75e', '#eda81f', 'M5 4h14v11l-5 5H5zM14 20v-5h5M8.5 9h7M8.5 12.5h4'],
    library: ['Library', '#c99563', '#8d5a31', 'M5 4h4v16H5zM10.5 4h4v16h-4zM16 5l3.6-.8 2 14.8-3.6.8z'],
    lab: ['Lab', '#4fd0a5', '#17896a', 'M10 4h4M11 4v6l-5.5 8.5A1.3 1.3 0 0 0 6.6 20h10.8a1.3 1.3 0 0 0 1.1-1.5L13 10V4M8.5 15h7'],
    office: ['Office', '#ff9f6b', '#d9512c', 'M5 3.500h9l5 5V20.500H5zM14 3.500v5h5M8 12.500h8M8 16h5'],
    portfolio: ['Portfolio', '#b48cff', '#6b3fd4', 'M4 8h16v11H4zM9 8V5.5h6V8M4 13h16M11 13v2h2v-2'],
    watch: ['Internet', '#58c7f3', '#1f7fd1', 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM4 12h16M12 4c2.6 2.4 3.6 5 3.6 8s-1 5.6-3.6 8c-2.6-2.4-3.6-5-3.6-8s1-5.6 3.6-8z'],
    settings: ['Settings', '#a6adba', '#626b7c', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 4v2.5M12 17.5V20M4 12h2.5M17.5 12H20M6.4 6.4l1.7 1.7M15.9 15.9l1.7 1.7M17.6 6.4l-1.7 1.7M8.1 15.9l-1.7 1.7'],
    today: ['Today', '#ff7a70', '#e0403a', 'M12 5v7l4.5 2.5M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z'],
    tasks: ['Tasks', '#ffab5c', '#ea7317', 'M5 7l1.7 1.7L9.5 6M5 15l1.7 1.7L9.5 14M13 7.5h6.5M13 15.5h6.5'],
    focus: ['Focus', '#8f86ff', '#5546d6', 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z'],
    reading: ['Continue reading', '#c99563', '#8d5a31', 'M12 7c-2-1.6-4.6-2-8-2v13c3.4 0 6 .4 8 2 2-1.6 4.6-2 8-2V5c-3.4 0-6 .4-8 2zM12 7v13'],
    flash: ['Flashcards', '#c58bff', '#8644d9', 'M7 8h12v11H7zM5 16V5h11'],
    life: ['Life Notes', '#6fd58a', '#2b9a55', 'M12 20c0-6 1-10 7.5-14.5C20 12 17.5 16.5 12 17M12 17C8 17 5.5 14.5 5 10c4 0 6.300 2.500 7 7z'],
    habits: ['Habits', '#4ccfc6', '#168f92', 'M19 8a8 8 0 1 0 1 4M20 4v4.500h-4.500M8.500 12l2.500 2.500 4.500-5'],
    news: ['News', '#ff8f9f', '#d83a5b', 'M5 5h11v14H6.500A1.500 1.500 0 0 1 5 17.500zM16 9h3v8.500a1.500 1.500 0 0 1-3 0M8 9h5M8 12.500h5M8 16h3'],
    status: ['At a glance', '#8aa0c4', '#4d6187', 'M5 16a7 7 0 1 1 14 0M12 16l3.500-4.500M8 19h8'],
    clock: ['Clock', '#8f9bff', '#4a55c8', 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 7.500V12l3 2'],
    controls: ['Controls', '#a6adba', '#626b7c', 'M4 8h9M17 8h3M4 16h3M11 16h9M15 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
    mixer: ['Sound mixer', '#58c7f3', '#1f7fd1', 'M4 10v4h3.500L12 18V6L7.500 10zM15.500 9.500a3.500 3.500 0 0 1 0 5M17.800 7a7 7 0 0 1 0 10'],
  };
  function appIcon(id, cls = '') {
    const [, a, b, d] = APP_ICONS[id] || APP_ICONS.desktop;
    const box = el('span', `app-ic ${cls}`.trim());
    box.style.setProperty('--ia', a);
    box.style.setProperty('--ib', b);
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    s.append(p);
    box.append(s);
    return box;
  }

  // ----- the picture of one Desktop icon: yours if you chose one, else its own -----
  const DESK_GLYPH_MAX = 3; // letters or one emoji
  function cleanDeskFace(f) {
    if (!f || typeof f !== 'object') return null;
    const out = {};
    if (validIcon(f.icon)) out.icon = f.icon;
    if (typeof f.colour === 'string' && /^#[0-9a-f]{6}$/i.test(f.colour)) out.colour = f.colour.toLowerCase();
    if (typeof f.glyph === 'string') { const g = [...f.glyph.trim()].filter((c) => c > ' ').slice(0, DESK_GLYPH_MAX).join(''); if (g) out.glyph = g; }
    return Object.keys(out).length ? out : null;
  }
  const deskColour = (it) => { let h = 0; for (const ch of it.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return DESKTOP_TILE_COLOURS[h % DESKTOP_TILE_COLOURS.length]; };
  function deskFace(it) {
    const face = it.face || {};
    const pic = el('span', 'dt-icon');
    const image = (src) => { const img = el('img'); img.src = src; img.alt = ''; img.draggable = false; pic.append(img); };
    if (face.icon) { pic.classList.add('dt-own'); image(face.icon); return pic; }
    if (it.kind === 'folder') {
      pic.classList.add('dt-folder');
      if (face.colour) pic.style.setProperty('--folder', face.colour);
      if (face.glyph) { pic.classList.add('dt-folder-glyph'); pic.append(el('b', null, face.glyph)); return pic; }
      for (const x of deskIn(it.id).slice(0, 4)) {
        const m = el('span', 'dt-mini');
        const src = (x.face && x.face.icon) || x.icon;
        if (src) { const img = el('img'); img.src = src; img.alt = ''; m.append(img); } else m.textContent = (x.face && x.face.glyph) || x.name[0] || '?';
        pic.append(m);
      }
      return pic;
    }
    if (!face.colour && !face.glyph && it.icon) { image(it.icon); return pic; }
    if (!face.colour && !face.glyph && it.kind === 'file') { pic.classList.add('dt-file'); pic.textContent = (it.ext || 'file').slice(0, 5).toUpperCase(); return pic; }
    pic.classList.add('dt-letter');
    pic.style.background = face.colour || deskColour(it);
    // a colour behind the program's own picture, or a letter or emoji of yours
    if (!face.glyph && it.icon) { pic.classList.add('dt-tint'); image(it.icon); } else pic.textContent = face.glyph || (it.name.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase();
    return pic;
  }
  // any picture as a small PNG, the only kind a Desktop icon may be
  const DESK_FACE_PX = 128;
  async function deskPicture(file) {
    if (!/^image\/(png|jpeg|webp|gif|bmp|x-icon|vnd\.microsoft\.icon)$/.test(file.type) || file.size > 20 * 1024 * 1024) throw new Error('That is not a picture Helium can use.');
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      for (let px = DESK_FACE_PX; px >= 48; px -= 16) {
        const c = document.createElement('canvas');
        c.width = c.height = px;
        const k = Math.max(px / img.naturalWidth, px / img.naturalHeight); // fills the square, cut evenly
        c.getContext('2d').drawImage(img, (px - img.naturalWidth * k) / 2, (px - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
        const out = c.toDataURL('image/png');
        if (validIcon(out)) return out;
      }
      throw new Error('That picture is too detailed for an icon.');
    } finally { URL.revokeObjectURL(url); }
  }
  // Right-click › Change icon…
  function deskFaceForm(it) {
    let face = { ...(it.face || {}) };
    const over = el('div', 'overlay');
    const form = el('form', 'modal small dfc');
    form.setAttribute('role', 'dialog'); form.setAttribute('aria-modal', 'true'); form.setAttribute('aria-labelledby', 'dfc-title');
    const h = el('h2', null, `Icon for “${it.name}”`); h.id = 'dfc-title';
    const show = el('div', 'dfc-show');
    const file = el('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
    const err = el('p', 'set-hint dwa-err'); err.setAttribute('aria-live', 'polite');
    const paint = () => { show.replaceChildren(deskFace({ ...it, face: cleanDeskFace(face) })); for (const b of sw.children) b.classList.toggle('on', b.dataset.colour === face.colour); };
    file.onchange = async () => { const f = file.files[0]; file.value = ''; if (!f) return; try { face = { icon: await deskPicture(f) }; glyph.value = ''; err.textContent = ''; paint(); } catch (e) { err.textContent = String(e && e.message || e); } };
    const pickBtn = el('button', 'btn', 'Choose a picture…'); pickBtn.type = 'button'; pickBtn.onclick = () => file.click();
    const own = el('button', 'btn ghost', it.kind === 'folder' ? 'Usual folder' : 'Its own icon'); own.type = 'button'; own.onclick = () => { face = {}; glyph.value = ''; paint(); };
    const row = el('div', 'dfc-row'); row.append(pickBtn, own, file);
    const sw = el('div', 'dfc-colours'); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Colour');
    for (const c of [...COLORS.slice(0, 12), '#2b2f3a', '#e9ecf3']) { const b = el('button', 'swatch'); b.type = 'button'; b.style.background = c; b.dataset.colour = String(c).toLowerCase(); b.setAttribute('aria-label', `Colour ${c}`); b.onclick = () => { delete face.icon; face.colour = String(c).toLowerCase(); paint(); }; sw.append(b); }
    const any = el('input'); any.type = 'color'; any.value = face.colour || '#5b7cfa'; any.setAttribute('aria-label', 'Any colour'); any.oninput = () => { delete face.icon; face.colour = any.value; paint(); };
    const glyph = el('input', 'plain-input'); glyph.maxLength = 8; glyph.placeholder = 'Letters or an emoji (optional)'; glyph.value = face.glyph || ''; glyph.setAttribute('aria-label', 'Letters or an emoji');
    glyph.oninput = () => { delete face.icon; if (glyph.value.trim()) face.glyph = glyph.value; else delete face.glyph; paint(); };
    const foot = el('div', 'modal-foot');
    const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button';
    const ok = el('button', 'btn primary', 'Save'); ok.type = 'submit';
    foot.append(el('div', 'spacer'), cancel, ok);
    const cols = el('div', 'dfc-row'); cols.append(sw, any);
    form.append(h, show, row, cols, glyph, err, foot);
    over.append(form);
    const close = () => over.remove();
    cancel.onclick = close;
    over.addEventListener('mousedown', (e) => { if (e.target === over) close(); });
    over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
    form.onsubmit = (e) => {
      e.preventDefault();
      const live = deskItems().find((x) => x.id === it.id);
      const f = cleanDeskFace(face);
      if (live) { if (f) live.face = f; else delete live.face; }
      save(); close(); renderDesktop();
    };
    document.body.append(over);
    paint();
    pickBtn.focus();
  }

  // ----- the Dock -----
  // What is in it: what you put there, or until you choose, the first few of your programs; in the
  // order you dragged them into (look.dockOrder), new ones last
  function deskDockItems() {
    const all = vDeskItems(), look = deskLook();
    const at = new Map(look.dockOrder.map((id, i) => [id, i]));
    return (look.dockSet ? all.filter((x) => x.dock) : all.filter((x) => x.kind !== 'folder' && !x.parent).slice(0, DOCK_FIRST))
      .map((x, i) => [x, at.has(x.id) ? at.get(x.id) : 1000 + i]).sort((x, y) => x[1] - y[1]).map((x) => x[0]).slice(0, DOCK_MAX);
  }
  function deskDockKeep(it, on) {
    const now = new Set(deskDockItems().map((x) => x.id));
    if (on && now.size >= DOCK_MAX) return toast(`The Dock holds ${DOCK_MAX} of your own things. Take one off first.`);
    if (on) now.add(it.id); else now.delete(it.id);
    // the first choice settles what was only a suggestion until then
    for (const x of deskItems()) { if (now.has(x.id)) x.dock = true; else delete x.dock; }
    setDeskLook({ dockSet: true });
  }
  // the number on a section: tasks due today or late (Calendar), the same for cards (Projects),
  // and flashcards to study (Library). Nothing hidden from a stream is counted.
  function dockBadge(m) {
    if (!deskLook().dockBadges) return 0;
    if (m === 'library') return dueCards('all').length;
    if (m !== 'calendar' && m !== 'boards') return 0;
    const end = R.addDays(R.startOfDay(new Date()), 1);
    return vEvents().filter((e) => isTask(e) && !!e.board === (m === 'boards') && e.start && !isRepeating(e) && !(e.done || []).length && R.parse(e.start) < end).length;
  }
  // a dot: the section on show, and one that is keeping something open for you
  const dockOpen = (m) => state.mode === m || (m === 'watch' && watchUI.open.length > 0) || (m === 'library' && !!libUI.open);
  // right-click on a section: what you had in it lately
  function dockRecent(m) {
    const cut = (t) => { const s = String(t || ''); return s.length > 44 ? `${s.slice(0, 43)}…` : s; };
    const by = (f) => (a, b) => String(f(b) || '').localeCompare(String(f(a) || ''));
    if (m === 'calendar') {
      const now = new Date();
      return [{ label: '+ New event', fn: () => openEditor(null, { type: 'event' }) }, { label: '+ New task', fn: () => openEditor(null, { type: 'task' }) },
        ...R.allOccurrences(vEvents().filter((e) => e.start && !e.board), now, R.addDays(now, 7)).filter((o) => !isDone(o)).sort((a, b) => a.start - b.start).slice(0, 5).map((o) => ({ label: cut(evT(o.ev, '(untitled)')), key: whenText(o).split(' – ')[0], fn: () => openEditor(o) }))];
    }
    if (m === 'boards') return state.workspaces.flatMap((w) => w.boards.filter((b) => !pvGoneBoard(b, w))).slice(0, 7).map((b) => ({ label: cut(boardName(b)), fn: () => prOpenBoard(b.id) }));
    if (m === 'notes') return [{ label: '+ New note', fn: () => newNote() }, ...vNotes().filter((n) => !n.kind && (n.title || textOf(n.html))).sort(by((n) => n.updated)).slice(0, 5).map((n) => ({ label: cut(pvItem(n, n.title || textOf(n.html))), fn: () => { setMode('notes'); noteSel.clear(); noteSel.add(n.id); paintSel(); const at = document.querySelector(`.note[data-id="${n.id}"]`); if (at) at.scrollIntoView({ block: 'center', inline: 'center' }); } }))];
    if (m === 'library') return [...vLibItems()].sort((a, b) => ((b.pos && b.pos.at) || 0) - ((a.pos && a.pos.at) || 0)).slice(0, 6).map((x) => ({ label: cut(pvItem(x, x.title)), fn: () => goLibrary('shelves', () => openLibrary(x.id)) }));
    if (m === 'office') return ofItems().sort((a, b) => String(b.opened || b.added || '').localeCompare(String(a.opened || a.added || ''))).slice(0, 8).map((it) => ({ label: cut(pvItem(it, it.title)), fn: () => ofOpen(it.id) }));
    if (m === 'portfolio') return vFolios().slice(0, 8).map((p) => ({ label: cut(p.name), fn: () => { pfUI.id = p.id; if (state.mode !== 'portfolio') setMode('portfolio'); else render(); } }));
    if (m === 'lab') return LAB_SECTIONS.map(([id, name]) => ({ label: name, fn: () => { if (state.mode !== 'lab') setMode('lab'); goLabSection(id); } }));
    if (m === 'watch') return watchUI.open.map((id) => watchSite(id)).filter((x) => x && !watchGoneSite(x)).slice(0, 7).map((x) => ({ label: cut(watchName(x)), fn: () => { setMode('watch'); watchPick(x.id); } }));
    if (m === 'settings') return LOOKS.map(([id, label]) => ({ label: `${lookSet() === id ? '✓' : '  '} Look: ${label}`, fn: () => setPref('look', id) }));
    return [];
  }
  function dockSectionMenu(m, x, y) {
    const recent = dockRecent(m);
    showMenu(x, y, [{ label: `Open ${APP_ICONS[m][0]}`, fn: () => setMode(m) }, recent.length ? null : false, ...recent, null,
      !PANE && state.mode !== m && { label: 'Open beside this section', fn: () => splitPut(1, m, 'halves') },
      { label: 'Take off the Dock', fn: () => { setDeskLook({ dockSecs: deskLook().dockSecs.filter((k) => k !== m) }); dockEdgeHide(); toast(`${APP_ICONS[m][0]} is off the Dock. Customise puts it back.`, null, { safe: true }); } },
      { label: 'Dock settings…', fn: () => openDeskCustomise() }]);
  }
  function deskDock() {
    const look = deskLook();
    if (!look.dock) return null;
    const dock = el('nav', 'dock');
    dock.setAttribute('aria-label', 'Dock');
    const bar = el('div', 'dock-bar');
    const put = (face, label, fn, more) => {
      const b = el('button', 'dock-it');
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.append(face, el('span', 'dock-tip', label));
      b.onclick = () => { if (!calmMotion()) { b.classList.add('hop'); setTimeout(() => b.classList.remove('hop'), 600); } fn(b); };
      if (more) more(b);
      bar.append(b);
    };
    if (look.dockSections) {
      for (const m of look.dockSecs) {
        put(appIcon(m), APP_ICONS[m][0], () => { dockEdgeHide(); setMode(m); }, (b) => {
          b.dataset.goto = m;
          const n = dockBadge(m);
          if (n) { b.append(el('span', 'dock-badge', n > 99 ? '99+' : String(n))); b.setAttribute('aria-label', `${APP_ICONS[m][0]}, ${n} ${m === 'library' ? 'to study' : 'due'}`); }
          b.classList.toggle('open', dockOpen(m));
          b.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); dockSectionMenu(m, e.clientX, e.clientY); };
          dockDrag(b, bar, m, null);
        });
      }
    }
    const mine = deskDockItems();
    if (mine.length && look.dockSections && look.dockSecs.length) bar.append(el('span', 'dock-line'));
    for (const it of mine) {
      put(deskFace(it), it.name, (b) => { if (it.kind === 'folder') return dockFan(it, b); dockEdgeHide(); return deskOpen(it); }, (b) => {
        b.dataset.dock = it.id;
        if (it.kind === 'folder') b.setAttribute('aria-haspopup', 'menu');
        b.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); deskMenu(it, e.clientX, e.clientY); };
        dockDrag(b, bar, null, it);
      });
    }
    if (!bar.childElementCount) return null;
    dock.append(bar);
    // an icon of the Desktop dropped here is kept here
    dock.ondragover = (e) => { if (deskUI.drag) { e.preventDefault(); dock.classList.add('over'); } };
    dock.ondragleave = (e) => { if (!dock.contains(e.relatedTarget)) dock.classList.remove('over'); };
    dock.ondrop = (e) => { const id = deskUI.drag; if (!id) return; e.preventDefault(); e.stopPropagation(); deskUI.drag = null; dock.classList.remove('over'); const it = deskItems().find((x) => x.id === id); if (it) deskDockKeep(it, true); };
    // arrow keys walk along it; with Shift they move the icon itself
    dock.onkeydown = (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const list = [...bar.querySelectorAll('.dock-it')], i = list.indexOf(document.activeElement), d = e.key === 'ArrowRight' ? 1 : -1;
      if (i < 0) return;
      e.preventDefault();
      if (!e.shiftKey) return list[(i + d + list.length) % list.length].focus();
      const a = list[i], b = list[i + d];
      if (!b || !!a.dataset.goto !== !!b.dataset.goto) return undefined;
      if (d > 0) b.after(a); else b.before(a);
      a.focus();
      return dockKeepOrder(bar);
    };
    if (look.dockGrow && !calmMotion()) dockGrow(bar);
    return dock;
  }
  // the order in the bar is the order kept
  function dockKeepOrder(bar) {
    const secs = [...bar.querySelectorAll('[data-goto]')].map((b) => b.dataset.goto), mine = [...bar.querySelectorAll('[data-dock]')].map((b) => b.dataset.dock);
    state.desktop.look = cleanDeskLook({ ...deskLook(), dockOrder: mine, ...(secs.length ? { dockSecs: secs } : {}) });
    save();
  }
  // Dragging an icon: along the bar it changes places; pulled out of the bar, a section goes beside
  // the one on show (split view) and one of your own things comes off the Dock.
  function dockDrag(b, bar, mode, it) {
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || PANE) return;
      const from = { x: e.clientX, y: e.clientY };
      let kind = '', left = 0;
      const swallow = (c) => { c.preventDefault(); c.stopImmediatePropagation(); };
      const away = (ev) => { const r = bar.getBoundingClientRect(); return ev.clientY < r.top - 34; };
      const place = (ev) => {
        b.style.transform = '';
        b.style.transform = `translate(${ev.clientX - left - b.getBoundingClientRect().left}px, ${Math.min(0, ev.clientY - from.y)}px)`;
      };
      const move = (ev) => {
        if (!kind) {
          if (Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < SPLIT_DRAG_PX) return;
          kind = 'order';
          closeMenu(); fanClose();
          b.addEventListener('click', swallow, true);
          left = from.x - b.getBoundingClientRect().left;
          bar.classList.add('sorting'); b.classList.add('held');
        }
        if (kind === 'split') return void splitDragMove(ev.clientX, ev.clientY);
        if (away(ev) && mode) { // out of the bar: this is a section on its way to a side of the window
          kind = 'split';
          b.style.transform = ''; b.classList.remove('held'); bar.classList.remove('sorting');
          splitDragStart(mode, null);
          return void splitDragMove(ev.clientX, ev.clientY);
        }
        b.classList.toggle('leaving', away(ev) && !!it);
        for (const n of bar.querySelectorAll(mode ? '[data-goto]' : '[data-dock]')) {
          if (n === b) continue;
          const r = n.getBoundingClientRect(), mid = r.left + r.width / 2, after = !!(b.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING);
          if (after && ev.clientX > mid) n.after(b); else if (!after && ev.clientX < mid) n.before(b); else continue;
          if (!calmMotion()) { const q = n.getBoundingClientRect(); n.animate([{ transform: `translateX(${r.left - q.left}px)` }, { transform: 'none' }], { duration: 170, easing: 'ease-out' }); }
        }
        place(ev);
      };
      const done = (ev) => {
        for (const [n, f] of [['pointermove', move], ['pointerup', done], ['pointercancel', done]]) document.removeEventListener(n, f, true);
        document.removeEventListener('keydown', esc, true);
        dragSwallowEnd(b, swallow, ev.type === 'cancel');
        if (!kind) return;
        if (kind === 'split') { if (splitUI.drag) splitDragEnd(ev.type === 'pointerup'); return; }
        const off = ev.type === 'pointerup' && it && away(ev);
        b.style.transform = ''; b.classList.remove('held', 'leaving'); bar.classList.remove('sorting');
        if (off) { deskDockKeep(it, false); toast(`“${it.name}” is off the Dock. It is still on the Desktop.`); dockEdgeHide(); } else if (ev.type === 'pointerup') dockKeepOrder(bar); else if (state.mode === 'desktop') renderDesktop(); else dockEdgeHide();
      };
      const esc = (ev) => { if (ev.key === 'Escape' && kind) { ev.preventDefault(); ev.stopImmediatePropagation(); if (splitUI.drag) splitUI.drag.drop = null; done({ type: 'cancel' }); } };
      document.addEventListener('pointermove', move, true);
      document.addEventListener('pointerup', done, true);
      document.addEventListener('pointercancel', done, true);
      document.addEventListener('keydown', esc, true);
    });
  }

  // ----- a folder in the Dock opens as a fan, or as a grid when there is more in it -----
  const FAN_MAX = 8;
  let fanBox = null;
  function fanClose(back) {
    if (!fanBox) return;
    const f = fanBox;
    fanBox = null;
    document.removeEventListener('pointerdown', f.out, true);
    document.removeEventListener('keydown', f.key, true);
    window.removeEventListener('blur', f.gone);
    f.btn.classList.remove('fanned'); f.btn.removeAttribute('aria-expanded');
    f.el.remove();
    if (back && f.btn.isConnected) f.btn.focus();
  }
  function dockFan(it, btn) {
    if (fanBox && fanBox.id === it.id) return fanClose(true);
    fanClose();
    const items = deskIn(it.id), kind = it.fan === 'grid' || items.length > FAN_MAX ? 'grid' : 'fan';
    const r = btn.getBoundingClientRect(), box = el('div', `fan fan-${kind}`);
    box.setAttribute('role', 'menu'); box.setAttribute('aria-label', it.name);
    const tile = (face, label, fn) => { const b = el('button', 'fan-it'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.append(face, el('span', 'fan-name', label)); b.onclick = () => { fanClose(); fn(); }; return b; };
    const go = el('span', 'dt-icon fan-go', '↗');
    const open = tile(go, items.length ? 'Open the folder' : 'Empty. Open the folder', () => { dockEdgeHide(); deskUI.folder = it.id; deskUI.sel = null; if (state.mode === 'desktop') renderDesktop(); else setMode('desktop'); });
    const list = [...items.map((x) => { const t = tile(deskFace(x), x.name, () => { dockEdgeHide(); deskOpen(x); }); t.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); fanClose(); deskMenu(x, e.clientX, e.clientY); }; return t; }), open];
    const lean = r.left > window.innerWidth * 0.62 ? -1 : 1; // towards the middle of the window
    const calm = calmMotion();
    if (kind === 'fan') {
      box.style.left = `${r.left + r.width / 2}px`; box.style.bottom = `${window.innerHeight - r.top + 8}px`;
      box.classList.toggle('to-left', lean < 0);
      list.forEach((t, i) => {
        const x = lean * (i ** 1.65) * 2.1, y = -i * 58, turn = lean * i * 1.5;
        t.style.transform = `translate(${x}px, ${y}px) rotate(${turn}deg)`;
        if (!calm) t.animate([{ transform: 'translate(0, 46px) scale(.3)', opacity: 0 }, { transform: t.style.transform, opacity: 1 }], { duration: 260, delay: i * 18, easing: 'cubic-bezier(.2, .9, .3, 1.18)', fill: 'backwards' });
      });
      box.append(...list);
    } else {
      const grid = el('div', 'fan-grid'); grid.append(...list);
      box.append(el('div', 'fan-h', it.name), grid);
      box.style.bottom = `${window.innerHeight - r.top + 14}px`;
      if (!calm) box.animate([{ transform: 'translateY(40px) scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2, .9, .3, 1.1)' });
    }
    document.body.append(box);
    if (kind === 'grid') { const w = box.offsetWidth; box.style.left = `${Math.max(10, Math.min(window.innerWidth - w - 10, r.left + r.width / 2 - w / 2))}px`; }
    btn.classList.add('fanned'); btn.setAttribute('aria-expanded', 'true');
    const out = (e) => { if (!box.contains(e.target) && !btn.contains(e.target)) fanClose(); };
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return fanClose(true); }
      const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      if (!d) return undefined;
      e.preventDefault(); e.stopImmediatePropagation();
      const i = list.indexOf(document.activeElement), step = kind === 'fan' ? d : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
      return list[(i + step + list.length) % list.length].focus();
    };
    const gone = () => fanClose();
    fanBox = { id: it.id, el: box, btn, out, key, gone };
    document.addEventListener('pointerdown', out, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener('blur', gone);
    list[0].focus({ preventScroll: true });
    return undefined;
  }

  // ----- the Dock in the other sections: it comes up when the pointer rests at the bottom edge -----
  // Made when it is wanted and removed when it goes, so nothing has to keep it up to date.
  const DOCK_EDGE_PX = 3, DOCK_WAIT_MS = 170, DOCK_LEAVE_MS = 380;
  const dockEdge = { el: null, timer: 0, leave: 0 };
  const dockEdgeAllowed = () => { const l = deskLook(); return l.dock && (state.mode === 'desktop' ? l.dockHide : l.dockAll) && state.mode !== 'split' && !watchIsShown() && !stageOn() && !document.querySelector('.overlay:not([hidden]), .agenda-full, .lock-screen, .split-dragging, .hd-dragging'); };
  function dockEdgeShow() {
    if (dockEdge.el || !dockEdgeAllowed()) return;
    const d = deskDock();
    if (!d) return;
    d.classList.add('edge');
    dockEdge.el = d;
    document.body.append(d);
  }
  function dockEdgeHide() {
    clearTimeout(dockEdge.timer); clearTimeout(dockEdge.leave);
    dockEdge.timer = 0; dockEdge.leave = 0;
    fanClose();
    const d = dockEdge.el;
    if (!d) return;
    dockEdge.el = null;
    if (calmMotion()) return d.remove();
    d.classList.add('going');
    setTimeout(() => d.remove(), 200);
    return undefined;
  }
  function wireDockEdge() {
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (!dockEdge.el) {
        const at = e.clientY >= window.innerHeight - DOCK_EDGE_PX && Math.abs(e.clientX - window.innerWidth / 2) < window.innerWidth * 0.36 && !e.buttons;
        if (!at) { clearTimeout(dockEdge.timer); dockEdge.timer = 0; } else if (!dockEdge.timer) dockEdge.timer = setTimeout(() => { dockEdge.timer = 0; dockEdgeShow(); }, DOCK_WAIT_MS);
        return;
      }
      const r = dockEdge.el.firstChild.getBoundingClientRect();
      const inside = e.clientY > r.top - 40 && e.clientX > r.left - 60 && e.clientX < r.right + 60;
      if (inside || e.buttons || fanBox || !$('#ctx-menu').hidden) { clearTimeout(dockEdge.leave); dockEdge.leave = 0; } else if (!dockEdge.leave) dockEdge.leave = setTimeout(dockEdgeHide, DOCK_LEAVE_MS);
    }, { passive: true });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dockEdge.el && !fanBox) dockEdgeHide(); });
    window.addEventListener('blur', () => { if (dockEdge.el) dockEdgeHide(); });
  }

  // ----- the programs' own icons, read again once (3.3.2) -----
  // Until 3.3.2 Helium kept the 32-pixel picture with Windows' shortcut arrow drawn on it.
  const DESK_ICONS_VERSION = 2;
  async function deskIconsFresh() {
    if ((state.desktop.iconsV || 0) >= DESK_ICONS_VERSION || !api || !api.launcherIcons || readOnly) return;
    const apps = deskItems().filter((x) => x.kind === 'app');
    try {
      const got = apps.length ? await api.launcherIcons(apps.map((x) => x.path)) : {};
      for (const x of deskItems()) if (x.kind === 'app' && validIcon(got[x.path])) x.icon = got[x.path];
      state.desktop.iconsV = DESK_ICONS_VERSION;
      save({ quiet: true });
      if (state.mode === 'desktop') renderDesktop();
    } catch (e) { console.warn('desktop icons', e); } // tried again at the next start
  }
  // The icons near the pointer grow, most under it. Widths are worked out from where the icons rest,
  // so the bar does not chase itself as it widens.
  function dockGrow(bar) {
    let frame = 0, x = 0, rest = null;
    const apply = () => {
      frame = 0;
      if (!bar.isConnected || !rest) return;
      rest.forEach(({ n, mid }) => { const d = Math.abs(x - mid); n.style.setProperty('--grow', d < DOCK_REACH ? (1 + DOCK_GROW * Math.cos((d / DOCK_REACH) * (Math.PI / 2)) ** 2).toFixed(3) : '1'); });
    };
    bar.onpointerenter = () => { if (bar.classList.contains('sorting')) return; rest = [...bar.querySelectorAll('.dock-it')].map((n) => { const r = n.getBoundingClientRect(); return { n, mid: r.left + r.width / 2 }; }); bar.classList.add('live'); };
    bar.onpointermove = (e) => { if (e.pointerType === 'touch' || !rest) return; if (bar.classList.contains('sorting')) return void bar.onpointerleave(); x = e.clientX; if (!frame) frame = requestAnimationFrame(apply); };
    bar.onpointerleave = () => { if (frame) cancelAnimationFrame(frame); frame = 0; rest = null; bar.classList.remove('live'); bar.querySelectorAll('.dock-it').forEach((n) => n.style.removeProperty('--grow')); };
  }
  window.heliumDiagnostics.dock = () => ({ secs: deskLook().dockSecs, edge: !!dockEdge.el, fan: fanBox ? fanBox.el.querySelectorAll('.fan-it').length : 0, mine: deskDockItems().map((x) => x.name), shown: document.querySelectorAll('.dock .dock-it').length });
