  // ---------- the Library's own PDF reader: pages, highlights, find (pdf.js, bundled) ----------
  // pdf.js (web/vendor/pdfjs, Apache-2.0) is loaded the first time a PDF is opened; nothing comes
  // from the internet. Pages are drawn only while near the screen, and at most PDF_LIVE_MAX at a
  // time, so a 500-page book stays light. Highlights are kept on the Library item
  // (`highlights`); the text is read once and kept beside the file so Ctrl+K finds words inside.
  const PDF_DIR = 'vendor/pdfjs/';
  const PDF_LIVE_MAX = 10; // pages drawn at once
  const PDF_HL_MAX = 2000; // highlights per item
  const PDF_TEXT_PAGES_MAX = 2000; // pages read for search
  const PDF_ZOOMS = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 3];
  const PDF_COLORS = [['#ffe066', 'Yellow'], ['#9be37a', 'Green'], ['#7cc4ff', 'Blue'], ['#ff9ab8', 'Pink']];
  let pdfLib = null; // the pdf.js module, once loaded
  let pdfNow = null; // the open reader: { id, wrap, doc, pages, observer, live, zoom, texts, hits }

  async function pdfLoadLib() {
    if (pdfLib) return pdfLib;
    pdfLib = await import(`./${PDF_DIR}pdf.min.mjs`);
    pdfLib.GlobalWorkerOptions.workerSrc = `${PDF_DIR}pdf.worker.min.mjs`;
    return pdfLib;
  }
  // What pdf.js needs beside the file: letters of other alphabets, the standard fonts and the decoders for
  // scanned pages. Full addresses, because its worker reads a short one from its own folder, where nothing is
  // (3.7.2: every scanned book was blank pages for that reason).
  function pdfParts() {
    const at = (dir) => new URL(`${PDF_DIR}${dir}/`, document.baseURI).href;
    return { cMapUrl: at('cmaps'), cMapPacked: true, standardFontDataUrl: at('standard_fonts'), wasmUrl: at('wasm'), isEvalSupported: false, enableXfa: false };
  }
  // closes the open reader: stops drawing and frees the document and its pages
  let pdfLastTask = null; // the last closed document's task, for the in-app test
  function pdfClose() {
    if (!pdfNow) return;
    const p = pdfNow;
    pdfNow = null;
    if (p.observer) p.observer.disconnect();
    for (const pg of p.pages) pdfUndraw(pg);
    // pdf.js 6: the loading task, not the document, ends the worker and frees the file (also mid-load)
    if (p.task) p.task.destroy().catch(() => {});
    pdfLastTask = p.task;
    document.removeEventListener('selectionchange', p.onSel);
  }
  // a highlight is drawn only if its shape is right: it can come from an imported backup
  const pdfHlOk = (h) => h && typeof h === 'object' && Number.isInteger(h.page) && h.page >= 1 && Array.isArray(h.rects) && h.rects.length > 0 && h.rects.length <= 200
    && h.rects.every((r) => Array.isArray(r) && r.length === 4 && r.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= -0.01 && v <= 1.01));
  const pdfHl = (it) => {
    if (!Array.isArray(it.highlights)) it.highlights = [];
    else if (!it.highlights.every(pdfHlOk)) it.highlights = it.highlights.filter(pdfHlOk).slice(0, PDF_HL_MAX);
    return it.highlights;
  };

  // Shows the PDF `it` in `body`, from `src`: the file's address, or its bytes (a vault PDF, which
  // has `it.vault` and keeps no highlights, place or text). The same item open again reuses the reader.
  function pdfOpen(it, body, src) {
    body.classList.add('flush');
    if (pdfNow && pdfNow.id === it.id && pdfNow.wrap && !pdfNow.failed) { body.append(pdfNow.wrap); return; } // a failed one is tried again
    pdfClose();
    const wrap = el('div', 'pdf-wrap');
    const bar = el('div', 'pdf-bar');
    const pages = el('div', 'pdf-pages');
    pages.tabIndex = 0;
    pages.setAttribute('aria-label', `${it.title}, PDF`);
    const p = { id: it.id, it, wrap, pages: [], live: [], zoom: 1, texts: null, hits: [], hitAt: -1, doc: null, task: null, observer: null, box: pages, onSel: null };
    pdfNow = p;
    const info = el('span', 'set-hint pdf-info', 'Opening…');
    const zoomOut = el('button', 'btn ghost wg-mini', '−'); zoomOut.title = 'Smaller (Ctrl + −)'; zoomOut.setAttribute('aria-label', 'Zoom out');
    const zoomIn = el('button', 'btn ghost wg-mini', '+'); zoomIn.title = 'Larger (Ctrl + =)'; zoomIn.setAttribute('aria-label', 'Zoom in');
    const zoomTxt = el('span', 'set-hint pdf-zoom', '100%');
    const find = el('input', 'plain-input pdf-find');
    find.type = 'search'; find.placeholder = 'Find in this PDF'; find.id = 'pdf-find'; find.setAttribute('aria-label', 'Find in this PDF');
    const findNote = el('span', 'set-hint pdf-findnote');
    const hlBtn = el('button', 'btn wg-mini', 'Highlight'); hlBtn.id = 'pdf-hl'; hlBtn.disabled = true; hlBtn.title = 'Select some text first';
    const color = el('select', 'lib-sort pdf-color'); color.setAttribute('aria-label', 'Highlight colour');
    for (const [c, n] of PDF_COLORS) color.append(new Option(n, c));
    color.value = state.settings.pdfColor || PDF_COLORS[0][0];
    color.onchange = () => { state.settings.pdfColor = color.value; save(); };
    const list = el('button', 'btn ghost wg-mini', 'Highlights'); list.id = 'pdf-list';
    const say = el('button', 'btn ghost wg-mini', 'Read aloud');
    say.title = 'Read the selection aloud, or from this page on';
    say.onmousedown = (e) => e.preventDefault();
    say.onclick = async () => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && pages.contains(sel.anchorNode)) return raStart(sel.toString(), it.title);
      if (!p.doc) return toast('The PDF is still opening.');
      const texts = await pdfTexts(p);
      const from = Math.max(0, pdfPageAt(p) - 1);
      const text = texts.slice(from).join(' ');
      if (!text.trim()) return toast('This PDF has no text to read (it may be scanned pictures).');
      raStart(text, `${it.title}, from page ${from + 1}`);
    };
    bar.append(info, zoomOut, zoomTxt, zoomIn, find, findNote, say, ...(it.vault ? [] : [hlBtn, color, list, ...pdfNoteWire(p, pages)]));
    const side = el('div', 'pdf-side'); side.hidden = true;
    const main = el('div', 'pdf-body');
    main.append(pages, side, ...(p.notes ? [p.notes] : [])); // a vault PDF has no notes beside it: a note is not in the vault
    wrap.append(bar, main);
    body.append(wrap);
    if (p.notes && state.settings.pdfNotes === true) pdfNoteOpen(p, true);
    const setZoom = (z) => { p.zoom = z; zoomTxt.textContent = `${Math.round(z * 100)}%`; pdfLayout(p); };
    zoomIn.onclick = () => setZoom(PDF_ZOOMS.find((z) => z > p.zoom + 0.01) || p.zoom);
    zoomOut.onclick = () => setZoom([...PDF_ZOOMS].reverse().find((z) => z < p.zoom - 0.01) || p.zoom);
    // Ctrl (Cmd on a Mac) with = / + larger, - smaller, 0 back to 100 %, while the reader has focus
    wrap.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.key === '=' || e.key === '+') zoomIn.click();
      else if (e.key === '-' || e.key === '_') zoomOut.click();
      else if (e.key === '0') setZoom(1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    list.onclick = () => { side.hidden = !side.hidden; if (!side.hidden) pdfSide(p, side); };
    // a highlight from the selected text
    p.onSel = () => {
      const s = document.getSelection();
      const ok = s && !s.isCollapsed && s.rangeCount && pages.contains(s.anchorNode) && pages.contains(s.focusNode);
      hlBtn.disabled = !ok;
      if (p.sendBtn) p.sendBtn.disabled = !ok;
      hlBtn.title = ok ? 'Highlight the selected text' : 'Select some text first';
    };
    document.addEventListener('selectionchange', p.onSel);
    hlBtn.onmousedown = (e) => e.preventDefault(); // keep the selection
    hlBtn.onclick = () => pdfHighlight(p, color.value, side);
    // find: Enter goes to the next match
    find.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); pdfFindNext(p, find.value, findNote, e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { find.value = ''; pdfFindClear(p, findNote); } };
    find.oninput = () => { if (!find.value.trim()) pdfFindClear(p, findNote); };
    (async () => {
      try {
        const lib = await pdfLoadLib();
        if (pdfNow !== p) return; // closed while pdf.js was loading: no task to leave behind
        p.task = lib.getDocument({ ...(typeof src === 'string' ? { url: src } : { data: src }), ...pdfParts() });
        // 2.8c: a PDF with a password asks for it (pdf.js says why: 1 needs one, 2 was wrong)
        p.task.onPassword = (give, reason) => pdfAskPassword(it, reason === 2, give, () => { p.noPassword = true; if (p.task) p.task.destroy(); });
        const doc = await p.task.promise;
        if (pdfNow !== p) return; // pdfClose already destroyed the task
        p.doc = doc;
        const first = await doc.getPage(1);
        const vp = first.getViewport({ scale: 1 });
        p.base = { w: vp.width, h: vp.height };
        // fit the page width to the reader, at most 150 %
        const fit = Math.min(1.5, Math.max(0.5, (pages.clientWidth - 40) / vp.width || 1));
        p.zoom = Math.round(fit * 100) / 100;
        zoomTxt.textContent = `${Math.round(p.zoom * 100)}%`;
        info.textContent = `${doc.numPages} page${doc.numPages === 1 ? '' : 's'}`;
        for (let i = 1; i <= doc.numPages; i++) {
          const d = el('div', 'pdf-page');
          d.dataset.page = String(i);
          const pg = { n: i, div: d, size: null, drawn: false, task: null };
          p.pages.push(pg);
          pages.append(d);
        }
        p.observer = new IntersectionObserver((entries) => { for (const en of entries) if (en.isIntersecting) pdfDraw(p, p.pages[Number(en.target.dataset.page) - 1]); }, { root: pages, rootMargin: '600px 0px' });
        pdfLayout(p);
        p.pages.forEach((pg) => p.observer.observe(pg.div));
        // back to the page you were on
        const at = it.pos && Number(it.pos.page);
        if (at > 1 && at <= p.pages.length) requestAnimationFrame(() => { p.pages[at - 1].div.scrollIntoView({ block: 'start' }); });
        let last = 0;
        pages.addEventListener('scroll', () => {
          const n = pdfPageAt(p);
          if (n !== last) { last = n; info.textContent = `Page ${n} of ${doc.numPages}`; if (!it.vault) savePos(it, { page: n, pct: n / doc.numPages }); }
        }, { passive: true });
        pdfIndexText(p);
      } catch (e) {
        if (pdfNow !== p) return;
        p.failed = true;
        info.textContent = '';
        if (p.noPassword) { // closed the password box: say so, and offer it again
          const again = el('button', 'btn', 'Type the password');
          again.onclick = () => { pdfClose(); wrap.remove(); pdfOpen(it, body, src); };
          pages.replaceChildren(el('p', 'set-hint pdf-fail', 'This PDF needs its password to open.'), again);
          return;
        }
        console.error(e);
        pages.replaceChildren(el('p', 'set-hint pdf-fail', 'This PDF could not be shown here (' + (e && e.message || e) + '). Try “Open in its usual program”.'));
      }
    })();
  }
  function pdfPageAt(p) {
    const top = p.box.scrollTop + p.box.clientHeight / 3;
    let n = 1;
    for (const pg of p.pages) { if (pg.div.offsetTop <= top) n = pg.n; else break; }
    return n;
  }
  // every page box gets its size before it is drawn, so scrolling and page jumps stay put
  function pdfLayout(p) {
    if (!p.base) return;
    for (const pg of p.pages) {
      const s = pg.size || p.base;
      pg.div.style.width = `${Math.floor(s.w * p.zoom)}px`;
      pg.div.style.height = `${Math.floor(s.h * p.zoom)}px`;
      if (pg.drawn) { pdfUndraw(pg); pdfDraw(p, pg); }
    }
  }
  function pdfUndraw(pg) {
    if (pg.task) { try { pg.task.cancel(); } catch { /* already done */ } pg.task = null; }
    const c = pg.div.querySelector('canvas');
    if (c) { c.width = 0; c.height = 0; } // hands the pixels back at once
    pg.div.replaceChildren();
    pg.drawn = false;
  }
  async function pdfDraw(p, pg) {
    if (!pg || pg.drawn || !p.doc) return;
    pg.drawn = true;
    p.live = p.live.filter((x) => x !== pg);
    p.live.push(pg);
    // keep only the most recent few pages drawn
    while (p.live.length > PDF_LIVE_MAX) pdfUndraw(p.live.shift());
    try {
      const page = await p.doc.getPage(pg.n);
      if (pdfNow !== p || !pg.drawn) return;
      const vp1 = page.getViewport({ scale: 1 });
      pg.size = { w: vp1.width, h: vp1.height };
      const vp = page.getViewport({ scale: p.zoom });
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const canvas = el('canvas', 'pdf-canvas');
      canvas.width = Math.floor(vp.width * ratio); canvas.height = Math.floor(vp.height * ratio);
      canvas.style.width = `${Math.floor(vp.width)}px`; canvas.style.height = `${Math.floor(vp.height)}px`;
      pg.div.style.width = `${Math.floor(vp.width)}px`; pg.div.style.height = `${Math.floor(vp.height)}px`;
      pg.div.style.setProperty('--scale-factor', String(p.zoom));
      pg.div.style.setProperty('--total-scale-factor', String(p.zoom));
      const text = el('div', 'textLayer');
      const marks = el('div', 'pdf-marks');
      pg.div.replaceChildren(canvas, text, marks);
      pg.task = page.render({ canvas, viewport: vp, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined });
      await pg.task.promise;
      pg.task = null;
      if (!pg.drawn) return;
      const tl = new pdfLib.TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: vp });
      await tl.render();
      pdfMarks(p, pg);
      if (p.findWords) pdfMarkHits(pg, p.findWords);
    } catch (e) {
      if (e && e.name === 'RenderingCancelledException') return;
      console.error(e);
      if (pg.drawn) pg.div.append(el('p', 'set-hint pdf-fail', 'This page could not be drawn here. Try “Open in its usual program”.')); // never a silent blank page
    }
  }
  // the highlights of one page, as boxes over the text
  function pdfMarks(p, pg) {
    const box = pg.div.querySelector('.pdf-marks');
    if (!box) return;
    box.replaceChildren();
    for (const h of pdfHl(p.it).filter((x) => x.page === pg.n)) {
      for (const [x, y, w, hh] of h.rects) {
        const m = el('div', 'pdf-mark');
        Object.assign(m.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${hh * 100}%`, background: h.color });
        m.dataset.hl = h.id;
        m.title = h.note ? `Note: ${h.note}` : 'Click for the note, colour or delete';
        m.onclick = (e) => pdfHlMenu(p, h, e.clientX, e.clientY);
        box.append(m);
      }
    }
  }
  function pdfHighlight(p, colour, side) {
    const s = document.getSelection();
    if (!s || s.isCollapsed || !s.rangeCount) return;
    const range = s.getRangeAt(0);
    const startPage = (range.startContainer.parentElement || range.startContainer).closest('.pdf-page');
    if (!startPage) return;
    const pg = p.pages[Number(startPage.dataset.page) - 1];
    const box = startPage.getBoundingClientRect();
    // rectangles on the start page, as parts of the page, merged per line
    const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1 && r.top >= box.top - 2 && r.bottom <= box.bottom + 2)
      .map((r) => [(r.left - box.left) / box.width, (r.top - box.top) / box.height, r.width / box.width, r.height / box.height]);
    if (!rects.length) return;
    const list = pdfHl(p.it);
    if (list.length >= PDF_HL_MAX) return toast(`That is ${PDF_HL_MAX} highlights in this file.`);
    const h = { id: uid(), page: pg.n, rects: rects.slice(0, 200).map((r) => r.map((v) => Math.round(v * 10000) / 10000)), text: s.toString().replace(/\s+/g, ' ').trim().slice(0, 2000), color: colour, note: '', at: new Date().toISOString() };
    list.push(h);
    s.removeAllRanges();
    save();
    pdfMarks(p, pg);
    if (!side.hidden) pdfSide(p, side);
    toast('Highlighted.', { label: 'Undo', fn: () => { p.it.highlights = pdfHl(p.it).filter((x) => x !== h); save(); pdfMarks(p, pg); if (!side.hidden) pdfSide(p, side); } });
  }
  function pdfHlMenu(p, h, x, y) {
    const pg = p.pages[h.page - 1];
    const side = p.wrap.querySelector('.pdf-side');
    const redraw = () => { save(); pdfMarks(p, pg); if (!side.hidden) pdfSide(p, side); };
    showMenu(x, y, [
      p.notes && { label: 'Add to the note beside', fn: () => pdfNoteSend(p, h.text, h.page, h.note) },
      { label: h.note ? 'Change the note…' : 'Add a note…', fn: () => askName({ heading: 'Note on this highlight', name: h.note || '', maxLength: 1000, placeholder: 'Your note', onSave: (t) => { h.note = t.trim(); redraw(); } }) },
      ...PDF_COLORS.map(([c, n]) => ({ label: `${h.color === c ? '✓' : '  '} ${n}`, fn: () => { h.color = c; redraw(); } })),
      null,
      { label: 'Delete the highlight', danger: true, fn: () => { const keep = h; p.it.highlights = pdfHl(p.it).filter((x2) => x2 !== h); redraw(); toast('Highlight deleted.', { label: 'Undo', fn: () => { pdfHl(p.it).push(keep); redraw(); } }); } },
    ]);
  }
  // the list of highlights beside the pages
  function pdfSide(p, side) {
    side.replaceChildren(el('h3', 'lib-h', 'Highlights'));
    const list = [...pdfHl(p.it)].sort((a, b) => a.page - b.page || a.rects[0][1] - b.rects[0][1]);
    if (!list.length) side.append(el('p', 'set-hint', 'Select text in the PDF and press Highlight.'));
    for (const h of list) {
      const b = el('button', 'pdf-hl-row');
      b.style.borderLeftColor = h.color;
      b.append(el('span', 'set-hint', `Page ${h.page}`), el('span', 'pdf-hl-text', h.text || '(a highlight)'));
      if (h.note) b.append(el('span', 'pdf-hl-note', h.note));
      b.onclick = () => pdfGoTo(p, h.page, h.rects[0][1]);
      side.append(b);
    }
    if (list.length) {
      const exp = el('button', 'btn ghost wg-mini', 'Copy as text');
      exp.onclick = () => { const t = list.map((h) => `p. ${h.page}: “${h.text}”${h.note ? `\n  Note: ${h.note}` : ''}`).join('\n\n'); (api ? api.copyText(t) : navigator.clipboard.writeText(t)).then(() => toast('Copied.')).catch(() => toast('Could not copy.')); };
      side.append(exp);
    }
  }
  function pdfGoTo(p, n, frac = 0) {
    const pg = p.pages[n - 1];
    if (!pg) return;
    p.box.scrollTop = pg.div.offsetTop + frac * pg.div.offsetHeight - 40;
    pdfDraw(p, pg);
  }
  // ---- find in this PDF ----
  // one reading of the text per open PDF, shared by Find and the search index
  function pdfTexts(p) {
    if (!p.textsP) p.textsP = pdfReadTexts(p);
    return p.textsP;
  }
  async function pdfReadTexts(p) {
    if (p.texts) return p.texts;
    const out = [];
    for (let i = 1; i <= Math.min(p.doc.numPages, PDF_TEXT_PAGES_MAX); i++) {
      const page = await p.doc.getPage(i);
      const tc = await page.getTextContent();
      out.push(tc.items.map((x) => x.str || '').join(' ').replace(/\s+/g, ' '));
      if (pdfNow !== p) return [];
    }
    p.texts = out;
    return out;
  }
  async function pdfFindNext(p, q, note, dir) {
    const words = q.trim().toLowerCase();
    if (!words || !p.doc) return;
    if (p.findWords !== words) {
      note.textContent = 'Searching…';
      const texts = await pdfTexts(p);
      p.hits = [];
      texts.forEach((t, i) => { const low = t.toLowerCase(); let at = low.indexOf(words); while (at >= 0 && p.hits.length < 5000) { p.hits.push({ page: i + 1, at }); at = low.indexOf(words, at + words.length); } });
      p.findWords = words;
      p.hitAt = -1;
      for (const pg of p.pages) if (pg.drawn) pdfMarkHits(pg, words);
    }
    if (!p.hits.length) { note.textContent = 'Not found'; return; }
    p.hitAt = (p.hitAt + dir + p.hits.length) % p.hits.length;
    const h = p.hits[p.hitAt];
    note.textContent = `${p.hitAt + 1} of ${p.hits.length} · page ${h.page}`;
    pdfGoTo(p, h.page);
  }
  function pdfFindClear(p, note) {
    p.findWords = ''; p.hits = []; p.hitAt = -1; note.textContent = '';
    for (const pg of p.pages) pg.div.querySelectorAll('.pdf-hit').forEach((s) => s.classList.remove('pdf-hit'));
  }
  // marks the text-layer pieces that hold the words (pieces are lines or parts of lines)
  function pdfMarkHits(pg, words) {
    pg.div.querySelectorAll('.textLayer span').forEach((s) => s.classList.toggle('pdf-hit', !!words && s.textContent.toLowerCase().includes(words)));
  }
  // the text, once, for Ctrl+K: kept beside the file; the item is marked so the index picks it up
  async function pdfIndexText(p) {
    if (!api || !api.librarySetText || p.it.textAt || p.it.vault) return; // a vault PDF's words are never written anywhere
    try {
      const texts = await pdfTexts(p);
      if (pdfNow !== p || !texts.length) return;
      await api.librarySetText(p.it.file, texts.map((t, i) => `[p. ${i + 1}] ${t}`).join('\n'));
      p.it.textAt = Date.now();
      save();
    } catch (e) { console.error(e); }
  }

  // ---------- PDF passwords (2.8c item 26) ----------
  function pdfAskPassword(it, wrong, give, cancel) {
    let answered = false;
    const over = pjForm({
      title: `“${it.title}” has a password`,
      fields: [{ label: 'Password', placeholder: 'Password', type: 'password', secret: 'pdf-password', max: 200 }],
      note: wrong ? 'That password is not right. Try again.' : 'It is only used to open this PDF and is not kept.',
      ok: 'Open',
      onOk: async ([pw]) => { if (!pw) return 'Type the password.'; answered = true; give(pw); return ''; },
    });
    // closed without a password: stop opening
    const watch = new MutationObserver(() => { if (!over.isConnected) { watch.disconnect(); if (!answered) cancel(); } });
    watch.observe(document.body, { childList: true });
  }
  function pdfProtectForm(it) {
    if (!api || !api.libraryPdfProtect) return toast('This needs the desktop app.');
    pjForm({
      title: 'Save a copy with a password',
      fields: [{ label: 'Password', placeholder: 'Password (at least 6 characters)', type: 'password', secret: 'pdf-password', max: 127 }, { label: 'Password again', placeholder: 'The same password again', type: 'password', secret: 'pdf-password', max: 127 }],
      note: `A new PDF beside “${it.title}” that any PDF reader opens with this password (AES-256, the PDF standard). The original stays as it is. Helium does not keep the password: if it is forgotten, the copy cannot be opened.`,
      ok: 'Save the copy',
      onOk: async ([a, b]) => {
        if (a.length < 6) return 'Use at least 6 characters.';
        if (a !== b) return 'The two passwords are not the same.';
        try {
          const f = await api.libraryPdfProtect(it.file, it.title, a);
          addLibraryFiles([f], { shelf: it.shelf });
          toast(`Saved “${f.name}” in the Library.`);
          return '';
        } catch (e) { return String(e && e.message || e); }
      },
    });
  }

