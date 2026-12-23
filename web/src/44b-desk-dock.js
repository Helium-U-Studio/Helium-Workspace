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
  // What is in it: what you put there, or until you choose, the first few of your programs
  function deskDockItems() {
    const all = vDeskItems();
    return (deskLook().dockSet ? all.filter((x) => x.dock) : all.filter((x) => x.kind !== 'folder').slice(0, DOCK_FIRST)).slice(0, DOCK_MAX);
  }
  function deskDockKeep(it, on) {
    const now = new Set(deskDockItems().map((x) => x.id));
    if (on && now.size >= DOCK_MAX) return toast(`The Dock holds ${DOCK_MAX} of your own things. Take one off first.`);
    if (on) now.add(it.id); else now.delete(it.id);
    // the first choice settles what was only a suggestion until then
    for (const x of deskItems()) { if (now.has(x.id)) x.dock = true; else delete x.dock; }
    setDeskLook({ dockSet: true });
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
      b.onclick = () => { if (!calmMotion()) { b.classList.add('hop'); setTimeout(() => b.classList.remove('hop'), 600); } fn(); };
      if (more) more(b);
      bar.append(b);
    };
    if (look.dockSections) {
      for (const m of ['calendar', 'boards', 'notes', 'library', 'lab', 'watch', 'settings']) {
        put(appIcon(m), APP_ICONS[m][0], () => setMode(m), (b) => { b.dataset.goto = m; splitDragSource(b, m); });
      }
    }
    const mine = deskDockItems();
    if (mine.length && look.dockSections) bar.append(el('span', 'dock-line'));
    for (const it of mine) {
      put(deskFace(it), it.name, () => deskOpen(it), (b) => {
        b.dataset.dock = it.id;
        b.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); deskMenu(it, e.clientX, e.clientY); };
      });
    }
    if (!bar.childElementCount) return null;
    dock.append(bar);
    // an icon of the Desktop dropped here is kept here
    dock.ondragover = (e) => { if (deskUI.drag) { e.preventDefault(); dock.classList.add('over'); } };
    dock.ondragleave = (e) => { if (!dock.contains(e.relatedTarget)) dock.classList.remove('over'); };
    dock.ondrop = (e) => { const id = deskUI.drag; if (!id) return; e.preventDefault(); e.stopPropagation(); deskUI.drag = null; dock.classList.remove('over'); const it = deskItems().find((x) => x.id === id); if (it) deskDockKeep(it, true); };
    // arrow keys walk along it
    dock.onkeydown = (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const list = [...bar.querySelectorAll('.dock-it')], i = list.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length].focus();
    };
    if (look.dockGrow && !calmMotion()) dockGrow(bar);
    return dock;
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
    bar.onpointerenter = () => { rest = [...bar.querySelectorAll('.dock-it')].map((n) => { const r = n.getBoundingClientRect(); return { n, mid: r.left + r.width / 2 }; }); bar.classList.add('live'); };
    bar.onpointermove = (e) => { if (e.pointerType === 'touch') return; x = e.clientX; if (!frame) frame = requestAnimationFrame(apply); };
    bar.onpointerleave = () => { if (frame) cancelAnimationFrame(frame); frame = 0; rest = null; bar.classList.remove('live'); bar.querySelectorAll('.dock-it').forEach((n) => n.style.removeProperty('--grow')); };
  }
  window.heliumDiagnostics.dock = () => ({ mine: deskDockItems().map((x) => x.name), shown: document.querySelectorAll('.dock .dock-it').length });
