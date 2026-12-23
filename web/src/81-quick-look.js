  // ---------- Quick Look (3.3.2): Space shows what something is without opening it ----------
  // Point at a file, a paper, a note or a card (or select it, or move to it with Tab) and press
  // Space. Left and right go to the ones beside it, Space or Esc closes, Enter opens it properly.
  // It only looks: nothing is marked as read, no place is kept, nothing is changed or fetched from
  // the internet. What is hidden from a stream, or locked, stays so.
  // Ownership: one box; the PDF it may have open is let go when it closes or moves on.
  const QL_TEXT_MAX = 60000; // characters of a text file shown
  const QL_ROWS_MAX = 60, QL_COLS_MAX = 12;
  const QL_PDF_W = 1100; // pixels a PDF page is drawn across
  const QL_FROM = { desk: '.dt-tile[data-id]', lib: '.lib-item[data-lib]', life: '.life-row[data-post]', note: '.note[data-id]', event: '.card[data-id], .tg-ev[data-id], .chip[data-id]', lit: '.lit-row[data-lit]' };
  const QL_KEY = { desk: 'id', lib: 'lib', life: 'post', note: 'id', event: 'id', lit: 'lit' };
  const ql = { box: null, at: null, list: [], task: null, turn: 0, before: null };

  // the thing an element stands for: { kind, id }
  function qlOf(n) {
    if (!(n instanceof Element)) return null;
    for (const [kind, sel] of Object.entries(QL_FROM)) { const hit = n.closest(sel); if (hit) return { kind, id: hit.dataset[QL_KEY[kind]] }; }
    return null;
  }
  // what Space means now: what has the focus, else what is selected, else what is under the pointer
  function qlTarget() {
    const a = document.activeElement;
    if (a && a !== document.body && a.matches('button, a, input, select, [role="button"], [role="tab"], [tabindex]')) { const t = qlOf(a); if (t || a.matches('button, a, [role="button"], [role="tab"]')) return t; } // any other control keeps its own Space
    if (state.mode === 'notes' && noteSel.size === 1) return { kind: 'note', id: [...noteSel][0] };
    const sel = document.querySelector('.dt-tile.sel, .lib-item.picked');
    const over = qlOf(underPointer());
    return over || (sel ? qlOf(sel) : null);
  }
  function qlOpen(t) {
    if (document.body.classList.contains('is-locked')) return;
    const sel = QL_FROM[t.kind], key = QL_KEY[t.kind];
    if (!ql.box) {
      const over = el('div', 'overlay ql');
      const box = el('div', 'ql-box');
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'ql-title'); box.tabIndex = -1;
      over.append(box);
      over.onmousedown = (e) => { if (e.target === over) qlClose(); };
      over.onkeydown = qlKey;
      ql.before = document.activeElement;
      ql.list = [...new Set([...document.querySelectorAll(`#view ${sel.split(', ').join(', #view ')}`)].map((n) => n.dataset[key]))];
      document.body.append(over);
      ql.box = over;
    }
    ql.at = t;
    qlPaint();
    ql.box.firstChild.focus({ preventScroll: true });
  }
  function qlClose() {
    const b = ql.box;
    if (!b) return;
    ql.box = null; ql.at = null; ql.list = []; ql.turn++;
    qlFree();
    b.querySelectorAll('video, audio').forEach((m) => { m.pause(); m.removeAttribute('src'); m.load(); });
    b.remove();
    const back = ql.before;
    ql.before = null;
    if (back && back.isConnected && back.focus) back.focus({ preventScroll: true });
    if (watchIsShown()) requestAnimationFrame(watchSync);
  }
  function qlFree() { if (ql.task) { ql.task.destroy().catch(() => {}); ql.task = null; } }
  function qlKey(e) {
    const media = e.target instanceof Element && e.target.closest('video, audio');
    if (e.key === 'Escape' || (e.key === ' ' && !media && !(e.target instanceof Element && e.target.closest('button')))) { e.preventDefault(); e.stopPropagation(); return qlClose(); }
    if (e.key === 'Enter' && !(e.target instanceof Element && e.target.closest('button'))) { e.preventDefault(); e.stopPropagation(); return ql.go && ql.go(); }
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d && !media) { e.preventDefault(); e.stopPropagation(); return qlStep(d); }
    if ((e.key === 'PageDown' || e.key === 'PageUp') && ql.page) { e.preventDefault(); e.stopPropagation(); return ql.page(e.key === 'PageDown' ? 1 : -1); }
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) { const b = ql.box.querySelector('.ql-body'); const by = { ArrowUp: -60, ArrowDown: 60, PageUp: -b.clientHeight * 0.9, PageDown: b.clientHeight * 0.9, Home: -1e9, End: 1e9 }[e.key]; e.preventDefault(); b.scrollTop += by; }
    if (e.key !== 'Tab') e.stopPropagation(); // the page's one-letter shortcuts wait until it is closed
    return undefined;
  }
  function qlStep(d) {
    const i = ql.list.indexOf(ql.at.id);
    if (i < 0 || ql.list.length < 2) return;
    qlOpen({ kind: ql.at.kind, id: ql.list[(i + d + ql.list.length) % ql.list.length] });
  }

  // ----- what is shown -----
  function qlPaint() {
    qlFree();
    const turn = ++ql.turn, box = ql.box.firstChild, { kind, id } = ql.at;
    ql.go = null; ql.page = null;
    const body = el('div', 'ql-body');
    const got = { title: 'Nothing to show', line: '', face: null, open: null, fill: null };
    const lib = (it) => {
      Object.assign(got, { title: pvItem(it, it.title || 'Untitled'), line: `${KIND_LABEL[kindOf(it)]}${it.size ? ` · ${fmtSize(it.size)}` : ''}${it.shelf ? ` · ${it.shelf}` : ''}${it.pos && it.pos.pct ? ` · ${Math.round(it.pos.pct * 100)}% read` : ''}`,
        open: () => goLibrary('shelves', () => openLibrary(it.id)), fill: () => (pvItemHidden(it, 'body') || pvItemHidden(it) ? qlHidden(body) : qlFile(it, body, turn)) });
    };
    const rich = (html) => { const p = el('div', 'lib-page ql-page'); p.innerHTML = sanitize(html || ''); if (!p.textContent.trim() && !p.querySelector('img')) p.append(el('p', 'set-hint', 'Nothing written in it yet.')); body.append(p); };
    if (kind === 'lib') { const it = vLibItems().find((x) => x.id === id); if (it) lib(it); }
    if (kind === 'desk') {
      const d = vDeskItems().find((x) => x.id === id), file = d && d.kind === 'file' && deskLibItem(d);
      if (file) lib(file);
      else if (d) {
        const inside = d.kind === 'folder' ? deskIn(d.id) : [];
        Object.assign(got, { title: d.name, line: d.kind === 'folder' ? `Folder · ${plural(inside.length, 'thing')}` : d.kind === 'web' ? `Web app · ${webHost(d.url)} · needs internet` : d.kind === 'file' ? 'No longer in your Library' : 'Program', open: () => deskOpen(d),
          fill: () => { if (d.kind !== 'folder') { const f = el('div', 'ql-face'); f.append(deskFace(d)); return body.append(f); } const g = el('div', 'fan-grid ql-folder'); for (const x of inside) { const t = el('div', 'fan-it'); t.append(deskFace(x), el('span', 'fan-name', x.name)); g.append(t); } return body.append(inside.length ? g : el('p', 'set-hint', 'This folder is empty.')); } });
      }
    }
    if (kind === 'life') {
      const p = vPosts().find((x) => x.id === id), tp = p && LIFE().topics.find((t) => t.id === p.topic);
      if (p) Object.assign(got, { title: pvItem(p, p.title || 'Untitled note'), line: `Life Note${tp ? ` · ${tp.name}` : ''}${p.updated ? ` · ${relDay(new Date(p.updated))}` : ''}`, open: () => goLibrary('life', () => { lifeUI.topic = 'all'; lifeUI.post = p.id; renderLibrary(); }),
        fill: () => (pvItemHidden(p, 'body') ? qlHidden(body) : p.locked && !lockedOpen(p.id) ? body.append(el('p', 'set-hint', 'This note is locked. Open it and type your password to read it.')) : rich(p.locked ? lockedText(p.id) : p.html)) });
    }
    if (kind === 'note') {
      const n = vNotes().find((x) => x.id === id);
      if (n) Object.assign(got, { title: pvItem(n, n.title || (n.kind ? 'On the notes space' : 'Sticky note')), line: { youtube: 'YouTube video · needs internet', video: 'Video', audio: 'Sound', image: 'Picture' }[n.kind] || 'Sticky note', open: () => { if (state.mode !== 'notes') setMode('notes'); },
        fill: () => (pvItemHidden(n, 'body') || pvItemHidden(n) ? qlHidden(body) : n.locked && !lockedOpen(n.id) ? body.append(el('p', 'set-hint', 'This note is locked.'))
          : n.kind === 'youtube' ? body.append(el('p', 'set-hint', 'Play it on the notes space.')) : n.kind && n.src && api ? qlMedia(n.kind, api.mediaUrl(n.src), body, n.title) : rich(n.locked ? lockedText(n.id) : n.html)) });
    }
    if (kind === 'event') {
      const ev = vEvents().find((x) => x.id === id);
      if (ev) {
        const o = { ev, start: ev.start ? R.parse(ev.start) : null, end: ev.end ? R.parse(ev.end) : null };
        const b = ev.board && state.workspaces.flatMap((w) => w.boards).find((x) => x.id === ev.board), l = b && b.lists.find((x) => x.id === ev.list), cat = state.categories.find((c) => c.id === ev.category);
        Object.assign(got, { title: evT(ev, '(untitled)'), line: [b ? `${boardName(b)}${l ? ` › ${l.name}` : ''}` : isTask(ev) ? 'Task' : 'Event', ev.start ? whenText({ ...o, end: o.end || o.start }) : '', cat ? cat.name : '', isRepeating(ev) ? 'repeats' : ''].filter(Boolean).join(' · '), open: () => openEditor(ev.start && !ev.board ? o : ev),
          fill: () => {
            if (pvEvHidden(ev)) return qlHidden(body);
            const list = Array.isArray(ev.checklist) ? ev.checklist : [];
            rich(ev.desc);
            if (list.length) { const u = el('ul', 'ql-check'); for (const c of list) { const li = el('li', c.done ? 'done' : '', c.text); u.append(li); } body.append(el('h3', 'dcu-h', `Checklist · ${list.filter((c) => c.done).length} of ${list.length}`), u); }
            return undefined;
          } });
      }
    }
    if (kind === 'lit') {
      const it = [...(litUI.results || []), ...Object.values(LIT().topics || {}).flatMap((t) => t.items || [])].find((x) => litKey(x) === id);
      if (it) Object.assign(got, { title: it.title, line: [it.authors, it.year, it.venue, LIT_ACCESS[it.access][0]].filter(Boolean).join(' · '), open: null, fill: () => { const p = el('div', 'lib-page ql-page plain'); p.textContent = it.summary || 'This source gave no summary.'; body.append(p); } });
    }
    const head = el('div', 'ql-head'), names = el('div', 'ql-names'), title = el('h2', null, got.title);
    title.id = 'ql-title';
    names.append(title, el('p', 'set-hint', got.line));
    const btn = (label, text, fn, cls = 'icon-btn') => { const b = el('button', cls, text); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.onclick = fn; return b; };
    const i = ql.list.indexOf(id);
    if (ql.list.length > 1 && i >= 0) head.append(btn('The one before (←)', '‹', () => qlStep(-1)), btn('The next one (→)', '›', () => qlStep(1)));
    head.append(names);
    if (got.open) { ql.go = () => { qlClose(); got.open(); }; head.append(btn('Open it (Enter)', 'Open', ql.go, 'btn primary')); }
    head.append(btn('Close (Space or Esc)', '✕', qlClose));
    box.replaceChildren(head, body);
    if (got.fill) got.fill(); else body.append(el('p', 'set-hint', 'It is no longer there.'));
  }
  const qlHidden = (body) => body.append(el('p', 'set-hint', 'Hidden while Private is on.'));
  function qlMedia(kind, url, body, title) {
    if (kind === 'image') { const img = el('img', 'ql-img'); img.src = url; img.alt = title || ''; img.onerror = () => body.replaceChildren(el('p', 'set-hint', 'This picture can’t be shown here.')); return body.append(img); }
    const m = el(kind === 'video' ? 'video' : 'audio', 'ql-media');
    m.controls = true; m.preload = 'metadata'; m.volume = mediaVolume(); m.src = url;
    m.onerror = () => body.replaceChildren(el('p', 'set-hint', 'This file can’t be played here.'));
    return body.append(m);
  }
  async function qlFile(it, body, turn) {
    const k = kindOf(it), still = () => ql.turn === turn && !!ql.box;
    const say = (t) => body.replaceChildren(el('p', 'set-hint', t));
    if (k === 'written') { const p = el('div', 'lib-page ql-page'); p.innerHTML = sanitize(it.html || ''); return body.append(p.textContent.trim() || p.querySelector('img') ? p : el('p', 'set-hint', 'Nothing written in it yet.')); }
    if (!api) return say('This needs the desktop app.');
    if (k === 'image' || k === 'video' || k === 'audio') return qlMedia(k, api.libraryUrl(it.file), body, pvAttr(it.title, 'none'));
    if (k === 'other') { const f = el('div', 'ql-face'); f.append(el('span', 'dt-icon dt-file', (it.ext || 'file').slice(0, 5).toUpperCase()), el('p', 'set-hint', 'Helium keeps this file safe, but can’t show what is in it.')); return body.append(f); }
    say('Opening…');
    try {
      if (k === 'pdf') return await qlPdf(it, body, still);
      if (k === 'epub') { const chs = await api.libraryEpub(it.file); if (!still()) return undefined; const p = el('div', 'lib-page ql-page'); p.innerHTML = sanitize((chs.find((c) => c.html && c.html.length > 200) || chs[0] || { html: '' }).html.slice(0, QL_TEXT_MAX * 2)); body.replaceChildren(el('p', 'set-hint', plural(chs.length, 'section')), p); return undefined; }
      if (k === 'seq' && ['ab1', 'abi', 'scf', 'dna'].includes(it.ext)) return say('A sequence trace. Open it to read the sequence.');
      const r = await api.libraryText(it.file);
      if (!still()) return undefined;
      const text = r.text.slice(0, QL_TEXT_MAX), cut = r.text.length > text.length || r.truncated;
      if (k === 'table') {
        const rows = parseCsv(text, it.ext === 'tsv' ? '\t' : ',').slice(0, QL_ROWS_MAX), t = el('table', 'lib-table');
        rows.forEach((row, y) => { const tr = el('tr'); for (const c of row.slice(0, QL_COLS_MAX)) tr.append(el(y ? 'td' : 'th', null, c)); t.append(tr); });
        body.replaceChildren(t);
      } else if (k === 'md') { const p = el('div', 'lib-page ql-page'); p.innerHTML = sanitize(mdToHtml(text)); body.replaceChildren(p); } else if (k === 'text') { const p = el('div', 'lib-page ql-page plain'); p.textContent = text; body.replaceChildren(p); } else body.replaceChildren(el('pre', 'lib-code', text));
      if (cut) body.append(el('p', 'set-hint', 'Only the beginning is shown here.'));
    } catch (e) { if (still()) say(`Could not look inside: ${String(e && e.message || e)}`); }
    return undefined;
  }
  async function qlPdf(it, body, still) {
    const pdfjs = await pdfLoadLib();
    if (!still()) return;
    const task = pdfjs.getDocument({ url: api.libraryUrl(it.file), cMapUrl: `${PDF_DIR}cmaps/`, cMapPacked: true, standardFontDataUrl: `${PDF_DIR}standard_fonts/`, wasmUrl: `${PDF_DIR}wasm/`, isEvalSupported: false });
    task.onPassword = () => { task.destroy().catch(() => {}); };
    ql.task = task;
    let doc;
    try { doc = await task.promise; } catch (e) { if (still()) body.replaceChildren(el('p', 'set-hint', /password|destroy/i.test(String(e && (e.name + e.message))) ? 'This PDF needs its password. Open it to type it.' : 'This PDF could not be read.')); return; }
    if (!still()) return;
    const canvas = el('canvas', 'ql-pdf'), note = el('span', 'set-hint');
    const bar = el('div', 'ql-pages'), b = (t, l, d) => { const x = el('button', 'btn ghost wg-mini', t); x.type = 'button'; x.setAttribute('aria-label', l); x.onclick = () => ql.page && ql.page(d); return x; };
    bar.append(b('‹', 'Page before (Page Up)', -1), note, b('›', 'Next page (Page Down)', 1));
    let n = 1, busy = false;
    const draw = async () => {
      busy = true;
      try {
        const page = await doc.getPage(n), v1 = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: QL_PDF_W / v1.width });
        if (!still()) return;
        canvas.width = Math.round(v.width); canvas.height = Math.round(v.height);
        await page.render({ canvasContext: canvas.getContext('2d'), canvas, viewport: v }).promise;
        page.cleanup();
        note.textContent = `Page ${n} of ${doc.numPages}`;
        body.scrollTop = 0;
      } catch (e) { if (still()) note.textContent = 'This page could not be drawn.'; } finally { busy = false; }
    };
    ql.page = (d) => { const to = n + d; if (busy || to < 1 || to > doc.numPages) return; n = to; draw(); };
    body.replaceChildren(canvas, ...(doc.numPages > 1 ? [bar] : []));
    await draw();
  }

  function wireQuickLook() {
    let armed = null;
    const free = () => !document.querySelector('.overlay:not([hidden]), #palette:not([hidden]), .ctx-menu:not([hidden]), .agenda-full, .lock-screen, .fan') && !stageOn() && !watchIsShown();
    document.addEventListener('keydown', (e) => {
      if (e.key !== ' ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || isTyping(e.target) || !free()) return;
      if (e.defaultPrevented && state.mode !== 'notes') return; // a game, a card being studied
      const t = qlTarget();
      if (!t) return;
      e.preventDefault();
      // on the notes space Space is also the hand: a tap looks, holding it and dragging moves around
      if (state.mode === 'notes') { armed = { t, at: performance.now(), x: pointer.x, y: pointer.y }; return; }
      e.stopImmediatePropagation();
      qlOpen(t);
    }, true);
    document.addEventListener('keyup', (e) => {
      if (e.key !== ' ') return;
      // the key that opened it was pressed on a button: its release must not press the button
      if (ql.box && qlOf(e.target)) e.preventDefault();
      const a = armed;
      armed = null;
      if (a && performance.now() - a.at < 300 && Math.hypot(pointer.x - a.x, pointer.y - a.y) < 8 && free()) qlOpen(a.t);
    }, true);
  }
  window.heliumDiagnostics.quickLook = () => ({ open: !!ql.box, at: ql.at, of: ql.list.length, pdf: !!ql.task });
