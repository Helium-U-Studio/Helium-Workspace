  // ---------- sticky note connections ----------
  const SVGNS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs = {}) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  // The face of a button that makes something larger and brings it back (3.7.2): arrows outwards while it is
  // small, inwards while it is large, with a name that says what a press does.
  const SIZE_ARROWS = { out: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7', in: 'M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7' };
  function sizeArrows(b, large, name) {
    const svg = svgEl('svg', { viewBox: '0 0 24 24', width: '15', height: '15', 'aria-hidden': 'true' });
    svg.append(svgEl('path', { d: SIZE_ARROWS[large ? 'in' : 'out'], fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    b.replaceChildren(svg); b.title = name; b.setAttribute('aria-label', name); b.dataset.size = large ? 'in' : 'out';
  }
  // A smooth curve from the edge of one note to the edge of another, like a node graph
  function linkPath(a, b, toPoint) {
    const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    const bc = toPoint || { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const bw = toPoint ? 0 : b.w / 2, bh = toPoint ? 0 : b.h / 2;
    const dx = bc.x - ac.x, dy = bc.y - ac.y;
    let p1, p2, c1, c2;
    if (Math.abs(dx) >= Math.abs(dy)) {
      const s = Math.sign(dx) || 1;
      p1 = { x: ac.x + s * (a.w / 2), y: ac.y };
      p2 = { x: bc.x - s * bw, y: bc.y };
      const k = Math.max(30, Math.abs(p2.x - p1.x) / 2);
      c1 = { x: p1.x + s * k, y: p1.y };
      c2 = { x: p2.x - s * k, y: p2.y };
    } else {
      const s = Math.sign(dy) || 1;
      p1 = { x: ac.x, y: ac.y + s * (a.h / 2) };
      p2 = { x: bc.x, y: bc.y - s * bh };
      const k = Math.max(30, Math.abs(p2.y - p1.y) / 2);
      c1 = { x: p1.x, y: p1.y + s * k };
      c2 = { x: p2.x, y: p2.y - s * k };
    }
    return `M${p1.x},${p1.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${p2.x},${p2.y}`;
  }

  function drawLinks() {
    const space = $('#view').querySelector('.notes-space');
    if (!space) return;
    const g = space.querySelector('svg.links .paths');
    if (!g) return;
    const notes = new Map(vNotes().map((n) => [n.id, n])); // a link to a hidden note is not drawn either
    g.replaceChildren();
    for (const l of state.links) {
      const a = notes.get(l.from), b = notes.get(l.to);
      if (!a || !b) continue;
      const d = linkPath(a, b);
      const grp = svgEl('g', { class: 'lk' });
      const hit = svgEl('path', { d, class: 'link-hit' });
      const title = svgEl('title');
      title.textContent = 'Click to remove this connection';
      hit.append(title);
      hit.addEventListener('click', () => {
        const before = snapshot();
        state.links = state.links.filter((x) => x.id !== l.id);
        save();
        drawLinks();
        undoable('Removed connection', before);
      });
      grp.append(svgEl('path', { d, class: 'link', 'marker-end': 'url(#note-arrow)' }), hit);
      g.append(grp);
    }
  }

  // drag from a note's link dot onto another note to connect them
  function startLink(e, n, node) {
    e.preventDefault();
    e.stopPropagation();
    const handle = e.currentTarget;
    try { handle.setPointerCapture(e.pointerId); } catch { /* synthetic events in tests */ }
    const space = node.parentElement;
    const temp = space.querySelector('svg.links .temp');
    let target = null;
    const move = (ev) => {
      temp.setAttribute('d', linkPath(n, null, toSpace(ev.clientX, ev.clientY)));
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      const t = under && under.closest('.note');
      const next = t && t !== node ? t : null;
      if (next !== target) {
        if (target) target.classList.remove('link-target');
        target = next;
        if (target) target.classList.add('link-target');
      }
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      temp.setAttribute('d', '');
      if (!target) return;
      target.classList.remove('link-target');
      const to = target.dataset.id;
      const exists = state.links.some((l) => (l.from === n.id && l.to === to) || (l.from === to && l.to === n.id));
      if (!exists) {
        state.links.push({ id: uid(), from: n.id, to });
        save();
        drawLinks();
      }
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }

  // ---------- sticky notes ----------
  // The notes space is an endless board: drag empty space (or middle-drag anywhere) to move
  // around, Ctrl + wheel or the toolbar to zoom. Notes, pictures, videos and YouTube clips all
  // live on it as items with a position and size, and any of them can be connected.
  const NOTE_COLORS = ['#fde68a', '#fecaca', '#fbcfe8', '#ddd6fe', '#bfdbfe', '#a7f3d0', '#d9f99d', '#fed7aa', '#e5e7eb'];
  const FRAME_COLOR = '#2a2f3a';
  const topZ = () => state.notes.reduce((m, n) => Math.max(m, n.z || 0), 0);
  const touchNote = (n, quiet) => { if (!quiet) n.updated = new Date().toISOString(); save(); };
  // the selected items on the notes space (Ctrl / Shift + click, or hold and drag a box)
  const noteSel = new Set();
  function paintSel() {
    const wall = wallEl();
    if (wall) wall.querySelectorAll('.note').forEach((node) => node.classList.toggle('selected', noteSel.has(node.dataset.id)));
    const c = $('#notes-sel');
    if (c) { c.hidden = noteSel.size < 2; c.textContent = `${noteSel.size} selected · Del deletes · Ctrl+C / D copies`; }
  }
  function deleteNotes(ids) {
    const set = new Set(ids);
    if (!set.size) return;
    const before = snapshot();
    const n = state.notes.filter((x) => set.has(x.id)).length;
    state.notes = state.notes.filter((x) => !set.has(x.id));
    state.links = state.links.filter((l) => !set.has(l.from) && !set.has(l.to));
    ids.forEach((id) => noteSel.delete(id));
    save();
    renderNotes();
    undoable(n === 1 ? 'Deleted 1 item' : `Deleted ${n} items`, before);
  }
  // keeps the size of each item in step when it's resized from its corner
  const noteRO = new ResizeObserver((entries) => {
    for (const en of entries) {
      const node = en.target;
      const n = state.notes.find((x) => x.id === node.dataset.id);
      if (!n || !node.isConnected) continue;
      if (node.offsetWidth !== n.w || node.offsetHeight !== n.h) {
        n.w = node.offsetWidth;
        n.h = node.offsetHeight;
        touchNote(n, true);
        drawLinks();
      }
    }
  });

  // pan and zoom of the space
  const V = () => state.notesView;
  let viewTimer = 0;
  const saveView = () => { clearTimeout(viewTimer); viewTimer = setTimeout(save, 400); };
  const wallEl = () => $('#view').querySelector('.notes-wall');
  function applyView() {
    const wall = wallEl();
    if (!wall) return;
    const v = V();
    wall.querySelector('.notes-space').style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`;
    const g = 24 * v.z; // the dotted grid moves and scales with the space
    wall.style.backgroundSize = `${g}px ${g}px`;
    wall.style.backgroundPosition = `${v.x}px ${v.y}px`;
    const zl = $('#notes-zoom');
    if (zl) zl.textContent = `${Math.round(v.z * 100)}%`;
  }
  function toSpace(cx, cy) {
    const r = wallEl().getBoundingClientRect();
    const v = V();
    return { x: (cx - r.left - v.x) / v.z, y: (cy - r.top - v.y) / v.z };
  }
  function viewCenter() {
    const wall = wallEl();
    if (!wall) return { x: 300, y: 200 };
    const r = wall.getBoundingClientRect();
    return toSpace(r.left + r.width / 2, r.top + r.height / 2);
  }
  function zoomAt(cx, cy, z) {
    const wall = wallEl();
    if (!wall) return;
    const v = V();
    const r = wall.getBoundingClientRect();
    const nz = Math.min(3, Math.max(0.15, z));
    const px0 = cx - r.left, py0 = cy - r.top;
    v.x = px0 - ((px0 - v.x) / v.z) * nz;
    v.y = py0 - ((py0 - v.y) / v.z) * nz;
    v.z = nz;
    applyView();
    saveView();
  }
  function zoomBy(f) {
    const wall = wallEl();
    if (!wall) return;
    const r = wall.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, V().z * f);
  }
  function fitNotes() {
    const wall = wallEl();
    if (!wall) return;
    const v = V();
    if (!state.notes.length) { Object.assign(v, { x: 0, y: 0, z: 1 }); applyView(); saveView(); return; }
    const minX = Math.min(...state.notes.map((n) => n.x)), minY = Math.min(...state.notes.map((n) => n.y));
    const maxX = Math.max(...state.notes.map((n) => n.x + n.w)), maxY = Math.max(...state.notes.map((n) => n.y + n.h));
    const pad = 40, W = Math.max(100, wall.clientWidth - pad * 2), H = Math.max(100, wall.clientHeight - pad * 2);
    const z = Math.min(1.25, Math.max(0.15, Math.min(W / (maxX - minX || 1), H / (maxY - minY || 1))));
    v.z = z;
    v.x = pad + (W - (maxX - minX) * z) / 2 - minX * z;
    v.y = pad + (H - (maxY - minY) * z) / 2 - minY * z;
    applyView();
    saveView();
  }

  function placeItem(item, at) {
    const c = at || viewCenter();
    const k = at ? 0 : state.notes.length % 6;
    item.x = Math.round(c.x - (at ? 30 : item.w / 2) + k * 24);
    item.y = Math.round(c.y - (at ? 14 : item.h / 2) + k * 24);
    return item;
  }
  function newNote(at, style) {
    const now = new Date().toISOString();
    const note = placeItem({
      id: uid(), html: '', color: (style && style.color) || NOTE_COLORS[state.notes.length % NOTE_COLORS.length],
      w: (style && style.w) || 240, h: (style && style.h) || 210, z: topZ() + 1, created: now, updated: now,
    }, at);
    state.notes.push(note);
    save(); nar('note');
    if (state.mode !== 'notes') { state.mode = 'notes'; render(); } else renderNotes();
    noteSel.clear();
    noteSel.add(note.id);
    paintSel();
    const body = $('#view').querySelector(`.note[data-id="${note.id}"] .note-body`);
    if (body) body.focus();
    return note;
  }

  // pictures, videos and YouTube clips
  function addMedia(items, at) {
    if (!items || !items.length) return;
    const now = new Date().toISOString();
    items.forEach((it, i) => {
      const w = it.kind === 'image' ? 300 : it.kind === 'audio' ? 320 : 380, h = it.kind === 'image' ? 260 : it.kind === 'audio' ? 150 : 250;
      const item = placeItem({ id: uid(), kind: it.kind, src: it.file || it.src, title: it.name || '', color: FRAME_COLOR, w, h, z: topZ() + 1, created: now, updated: now }, at);
      if (at) { item.x += i * 30; item.y += i * 30; }
      state.notes.push(item);
    });
    save();
    if (state.mode !== 'notes') { state.mode = 'notes'; render(); } else renderNotes();
  }
  async function pickMedia() {
    if (!api) return toast('Pictures and videos need the desktop app.');
    try {
      const r = await api.mediaAdd();
      addMedia(r.items);
      if (r.skipped) toast(`${r.skipped} file${r.skipped === 1 ? ' was' : 's were'} skipped (not a picture, video or sound file, or over 1 GB).`);
    } catch (e) { toast('Could not add that: ' + (e.message || e)); }
  }
  // dropped from Explorer / Finder, or pasted: File objects
  async function saveMediaFiles(files, at) {
    if (!api) return;
    const out = [];
    let skipped = 0;
    for (const f of files) {
      try {
        const r = await api.mediaSave(f);
        if (r && ['image', 'video', 'audio'].includes(r.kind)) out.push(r); else skipped++; // a .vrm model is a character, not a note
      } catch { skipped++; }
    }
    addMedia(out, at);
    if (skipped) toast(`${skipped} file${skipped === 1 ? ' was' : 's were'} skipped (only pictures, videos and sound, up to 1 GB).`);
  }
  function youTubeId(text) {
    const s = String(text || '').trim();
    const m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]{11}$/.test(s) ? s : null;
  }
  function askYouTube() {
    askName({
      heading: 'Add a YouTube video', name: '', maxLength: 300, placeholder: 'Paste a YouTube link',
      onSave: (text) => {
        const id = youTubeId(text);
        if (!id) return toast('That doesn’t look like a YouTube link.');
        addMedia([{ kind: 'youtube', src: id, name: '' }]);
      },
    });
  }

  // a redraw keeps the page where it was and the control you pressed in focus (00-core.js)
  function renderNotes() {
    return keepPlace(() => renderNotesNow(), $('#view'));
  }
  function renderNotesNow() {
    const view = $('#view');
    releaseMedia();
    for (const id of [...mediaCache.keys()]) if (!state.notes.some((n) => n.id === id)) dropMedia(id);
    noteRO.disconnect();
    const wall = el('div', 'notes-wall');
    const space = el('div', 'notes-space');
    const svg = svgEl('svg', { class: 'links' });
    const defs = svgEl('defs');
    const marker = svgEl('marker', { id: 'note-arrow', viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' });
    marker.append(svgEl('path', { d: 'M0,0 L10,5 L0,10 z', class: 'arrow' }));
    defs.append(marker);
    svg.append(defs, svgEl('g', { class: 'paths' }), svgEl('path', { class: 'temp', d: '' }));
    space.append(svg);
    wall.append(space);
    if (!vNotes().length && !state.strokes.length) {
      const empty = el('div', 'notes-empty');
      const box = el('div');
      box.append(el('p', null, 'No sticky notes yet.'));
      const b = el('button', 'btn primary', '+ New note');
      b.onclick = () => newNote();
      const m = el('button', 'btn', '+ Picture or video');
      m.onclick = pickMedia;
      box.append(b, ' ', m, el('p', 'set-hint', 'Or drop pictures and videos here, or paste a screenshot or YouTube link.'));
      empty.append(box);
      wall.append(empty);
    }
    for (const n of vNotes()) space.append(noteNode(n));
    mountInk(wall, space);
    wall.append(noteFormatBar(wall));
    view.replaceChildren(wall);
    applyView();
    space.querySelectorAll('.note').forEach((node) => noteRO.observe(node));
    drawLinks();
    wireWall(wall, space);
  }

  function wireWall(wall, space) {
    const background = (t) => t === wall || t === space || t.classList.contains('ink-catch') || (t.closest && t.closest('svg.links') && !t.classList.contains('link-hit')) || t.classList.contains('notes-empty');
    // double-click empty space for a new note there
    wall.ondblclick = (e) => {
      if (!background(e.target)) return;
      newNote(toSpace(e.clientX, e.clientY));
    };
    // drag empty space (or middle-drag anywhere) to move around; hold still for a moment first,
    // or hold Shift / Ctrl, to draw a box that selects everything it touches
    wall.addEventListener('pointerdown', (e) => {
      const middle = e.button === 1;
      if (!middle && (e.button !== 0 || !background(e.target))) return;
      e.preventDefault();
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      space.querySelectorAll('.note-colors.open').forEach((d) => d.classList.remove('open'));
      try { wall.setPointerCapture(e.pointerId); } catch { /* synthetic events in tests */ }
      const v = V(), sx = e.clientX, sy = e.clientY, ox = v.x, oy = v.y;
      const additive = e.shiftKey || e.ctrlKey || e.metaKey;
      // dragging empty space moves around, as everywhere else since 3.4 (77b-grab.js); with Shift or
      // Ctrl it draws the selection box. With that setting off it selects, as it did before.
      let mode = middle || spaceDown || (grabOn() && !additive) ? 'pan' : 'box';
      if (mode === 'pan') wall.classList.add('panning');
      let box = null, base = null;
      const updateBox = (cx, cy) => {
        const r = wall.getBoundingClientRect();
        const x1 = Math.min(sx, cx), y1 = Math.min(sy, cy), x2 = Math.max(sx, cx), y2 = Math.max(sy, cy);
        Object.assign(box.style, { left: `${x1 - r.left}px`, top: `${y1 - r.top}px`, width: `${x2 - x1}px`, height: `${y2 - y1}px` });
        const a1 = toSpace(x1, y1), a2 = toSpace(x2, y2);
        noteSel.clear();
        base.forEach((id) => noteSel.add(id));
        for (const n of vNotes()) if (n.x < a2.x && n.x + n.w > a1.x && n.y < a2.y && n.y + n.h > a1.y) noteSel.add(n.id);
        paintSel();
      };
      const startBox = () => {
        mode = 'box';
        base = additive ? new Set(noteSel) : new Set();
        box = el('div', 'marquee');
        wall.append(box);
        wall.classList.add('selecting');
        updateBox(pointer.x >= 0 ? pointer.x : sx, pointer.y >= 0 ? pointer.y : sy);
      };
      let hold = 0;
      if (mode === 'box') startBox();

      const move = (ev) => {
        if (mode === 'wait' && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 4) { clearTimeout(hold); mode = 'pan'; wall.classList.add('panning'); }
        if (mode === 'pan') { v.x = ox + ev.clientX - sx; v.y = oy + ev.clientY - sy; applyView(); }
        else if (mode === 'box') updateBox(ev.clientX, ev.clientY);
      };
      const up = () => {
        clearTimeout(hold);
        wall.removeEventListener('pointermove', move);
        wall.removeEventListener('pointerup', up);
        wall.removeEventListener('pointercancel', up);
        wall.classList.remove('panning', 'selecting');
        if (box) box.remove();
        if ((mode === 'wait' || (mode === 'pan' && !middle)) && v.x === ox && v.y === oy) { noteSel.clear(); paintSel(); } // a plain click on empty space
        if (mode === 'pan') saveView();
      };
      wall.addEventListener('pointermove', move);
      wall.addEventListener('pointerup', up);
      wall.addEventListener('pointercancel', up);
    });
    // wheel moves around; Ctrl + wheel (or a pinch) zooms around the pointer
    wall.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        return zoomAt(e.clientX, e.clientY, V().z * Math.exp(-px(e, e.deltaY) * 0.0015));
      }
      const body = e.target.closest && e.target.closest('.note-body');
      if (body && !e.shiftKey && canScroll(body, e.deltaY)) return; // let a long note scroll
      e.preventDefault();
      const v = V();
      const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
      v.x -= px(e, dx);
      v.y -= px(e, dy);
      applyView();
      saveView();
    }, { passive: false });
    // pictures and videos dropped in from Explorer / Finder
    wall.addEventListener('dragover', (e) => {
      if (state.dragId || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      wall.classList.add('drop-here');
    });
    wall.addEventListener('dragleave', (e) => { if (e.target === wall) wall.classList.remove('drop-here'); });
    wall.addEventListener('drop', (e) => {
      wall.classList.remove('drop-here');
      if (!e.dataTransfer || !e.dataTransfer.files.length) return;
      e.preventDefault();
      saveMediaFiles([...e.dataTransfer.files], toSpace(e.clientX, e.clientY));
    });
  }

  function mediaBody(n, node) {
    const cached = mediaCache.get(n.id);
    if (cached && cached.src === n.src && cached.kind === n.kind) return cached.body;
    const body = el('div', 'note-media');
    if (n.kind === 'audio' || n.kind === 'video') mediaCache.set(n.id, { src: n.src, kind: n.kind, body });
    // pictures and videos keep their own shape the first time they load
    const fitShape = (w, h) => {
      if (n.shaped || !w || !h) return;
      n.shaped = true;
      const head = node.querySelector('.note-head');
      n.h = Math.round(n.w * (h / w) + (head ? head.offsetHeight : 30) + 8);
      node.style.height = n.h + 'px';
      touchNote(n, true);
      drawLinks();
    };
    if (n.kind === 'image') {
      const img = el('img');
      img.alt = n.title || 'Picture';
      img.draggable = false;
      img.src = api ? api.mediaUrl(n.src) : '';
      img.onload = () => fitShape(img.naturalWidth, img.naturalHeight);
      img.onerror = () => body.replaceChildren(el('div', 'media-missing', 'Picture not found'));
      body.append(img);
    } else if (n.kind === 'video') {
      const v = el('video');
      v.controls = true;
      v.preload = 'metadata';
      v.playsInline = true;
      v.src = api ? api.mediaUrl(n.src) : '';
      v.onloadedmetadata = () => fitShape(v.videoWidth, v.videoHeight);
      v.onerror = () => body.replaceChildren(el('div', 'media-missing', 'This video can’t be played here (MP4 or WebM works best)'));
      body.append(v);
    } else if (n.kind === 'audio') {
      const card = el('div', 'audio-card');
      card.append(el('div', 'audio-icon', '♫'));
      const a = el('audio');
      a.controls = true;
      a.preload = 'metadata';
      a.src = api ? api.mediaUrl(n.src) : '';
      a.onplay = () => { if (Music.state().playing) Music.stop(); }; // one thing playing at a time
      a.onerror = () => card.replaceChildren(el('div', 'media-missing', 'This sound file can’t be played here'));
      card.append(a);
      body.append(card);
    } else if (n.kind === 'youtube') {
      // nothing goes online until you press play
      const cover = el('button', 'yt-cover');
      cover.append(el('span', 'yt-play', '▶'), el('span', 'yt-text', 'Play YouTube video'), el('span', 'set-hint', 'Connects to YouTube'));
      cover.onclick = () => {
        const f = el('iframe');
        f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(n.src)}?autoplay=1&rel=0`;
        f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        f.allowFullscreen = true;
        f.referrerPolicy = 'strict-origin-when-cross-origin';
        f.title = n.title || 'YouTube video';
        body.replaceChildren(f);
      };
      body.append(cover);
    }
    return body;
  }

  function noteNode(n) {
    const media = !!n.kind;
    const node = el('div', 'note' + (media ? ' media' : '') + (noteSel.has(n.id) ? ' selected' : ''));
    node.dataset.id = n.id;
    Object.assign(node.style, { left: n.x + 'px', top: n.y + 'px', width: n.w + 'px', height: n.h + 'px', zIndex: n.z || 1, background: n.color });
    if (media) node.style.color = inkFor(n.color);

    const head = el('div', 'note-head');
    const title = el('input', 'note-title');
    // Stream privacy: a Sensitive note (any note at Strict) shows a censor bar and cannot be edited
    const hide = pvItemHidden(n, 'title');
    title.value = hide ? '' : (n.title || '');
    if (hide) { title.readOnly = true; title.setAttribute('aria-label', PV_SPOKEN); }
    title.placeholder = hide ? '' : media ? ({ youtube: 'YouTube video', video: 'Video', audio: 'Sound', image: 'Picture' }[n.kind] || 'Media') : 'Title';
    title.maxLength = 80;
    title.addEventListener('input', () => { n.title = title.value; touchNote(n); });
    const swatch = el('button', 'note-swatch');
    swatch.title = media ? 'Frame colour' : 'Note colour';
    const dots = el('div', 'note-colors');
    swatch.onclick = () => dots.classList.toggle('open');
    for (const c of media ? [FRAME_COLOR, '#0f1115', '#f4f4f5', ...NOTE_COLORS.slice(0, 6)] : NOTE_COLORS) {
      const d = el('button', c === n.color ? 'on' : '');
      d.style.background = c;
      d.title = swatch.title;
      d.onclick = () => {
        n.color = c;
        node.style.background = c;
        if (media) node.style.color = inkFor(c);
        dots.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === d));
        dots.classList.remove('open');
        touchNote(n);
      };
      dots.append(d);
    }
    const linkDot = el('button', 'note-link');
    linkDot.title = 'Drag onto another item to connect them';
    linkDot.addEventListener('pointerdown', (e) => startLink(e, n, node));
    const del = el('button', 'note-del', '✕');
    del.title = media ? 'Remove from the space' : 'Delete note';
    del.onclick = () => {
      const before = snapshot();
      state.notes = state.notes.filter((x) => x.id !== n.id);
      state.links = state.links.filter((l) => l.from !== n.id && l.to !== n.id);
      save();
      renderNotes();
      noteSel.delete(n.id);
      undoable(media ? 'Removed from the space' : 'Deleted note', before);
    };
    head.append(title, swatch, linkDot, del);

    let body;
    if (hide) {
      body = el('div', 'note-body');
      pvHtml(body);
    } else if (media) {
      body = mediaBody(n, node);
    } else {
      body = el('div', 'note-body');
      body.contentEditable = 'true';
      body.dataset.placeholder = 'Write something…';
      body.innerHTML = sanitize(n.html);
      body.addEventListener('input', () => { n.html = sanitize(body.innerHTML); touchNote(n); });
      body.addEventListener('paste', (e) => {
        e.preventDefault(); // plain text only
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
      });
      title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); body.focus(); } });
    }
    node.append(head, dots, body);

    // clicking an item selects it (Ctrl / Shift + click adds or removes it) and brings it to the front
    node.addEventListener('pointerdown', (e) => {
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        if (!e.target.closest('input, [contenteditable], .note-colors, .note-link, .note-del')) {
          if (noteSel.has(n.id)) noteSel.delete(n.id); else noteSel.add(n.id);
          paintSel();
        }
      } else if (!noteSel.has(n.id)) {
        noteSel.clear();
        noteSel.add(n.id);
        paintSel();
      }
      if ((n.z || 0) < topZ()) { n.z = topZ() + 1; node.style.zIndex = n.z; touchNote(n, true); }
    }, true);
    // drag it around by the top strip
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button, input')) return;
      e.preventDefault();
      try { head.setPointerCapture(e.pointerId); } catch { /* synthetic events in tests */ }
      const sx = e.clientX, sy = e.clientY, z = V().z;
      // dragging one of several selected items moves them all
      const group = (noteSel.has(n.id) && noteSel.size > 1 ? state.notes.filter((x) => noteSel.has(x.id)) : [n])
        .map((x) => ({ x, ox: x.x, oy: x.y, node: x === n ? node : node.parentElement.querySelector(`.note[data-id="${x.id}"]`) }));
      const move = (ev) => {
        for (const g of group) {
          g.x.x = Math.round(g.ox + (ev.clientX - sx) / z);
          g.x.y = Math.round(g.oy + (ev.clientY - sy) / z);
          if (g.node) { g.node.style.left = g.x.x + 'px'; g.node.style.top = g.x.y + 'px'; }
        }
        drawLinks();
      };
      const up = () => {
        head.removeEventListener('pointermove', move);
        head.removeEventListener('pointerup', up);
        head.removeEventListener('pointercancel', up);
        document.removeEventListener('keydown', esc, true);
        touchNote(n, true);
      };
      // Esc puts them back where they were
      const esc = (ev) => { if (ev.key !== 'Escape') return; ev.preventDefault(); ev.stopImmediatePropagation(); move({ clientX: sx, clientY: sy }); up(); };
      document.addEventListener('keydown', esc, true);
      head.addEventListener('pointermove', move);
      head.addEventListener('pointerup', up);
      head.addEventListener('pointercancel', up);
    });
    return node;
  }


