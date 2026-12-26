  // ---------- the look of a document (3.7.0) ----------
  // One sheet for all that is read or written at length: project pages (06d), documents of the Library
  // (26) and books and text files (18). It has a cover, an icon, a title, a line of facts, its contents
  // beside it, and the way you like to read (web/paper.js, settings.docLook).
  //
  // Ownership: a sheet lives inside `.paper-root`, which its section draws and throws away. What floats
  // over it (paperPop) is inside that root as well, so it goes with it. One popover at a time.
  const DOC_ICON = '📄';
  const PAPER_LEFT_LEAST = 2; // minutes: a shorter text has no "min left"
  const coverArt = new Map(); // cover and document -> its picture; the newest COVER_KEPT
  const COVER_KEPT = 160;
  function coverCss(doc, small) {
    const cover = Paper.coverOf(doc);
    if (!cover) return '';
    if (Painted.IDS.has(cover)) return artCss(cover, doc.id, small);
    const key = `${cover}|${doc.id}`;
    let v = coverArt.get(key);
    if (!v) { v = Paper.coverUrl(cover, doc.id); coverArt.set(key, v); if (coverArt.size > COVER_KEPT) coverArt.delete(coverArt.keys().next().value); }
    return v;
  }
  const docLook = () => Paper.cleanLook(state.settings.docLook);
  // puts the reading settings on the page; every sheet calls it as it is drawn
  function paperWear() {
    const k = docLook(), b = document.body;
    b.dataset.docFont = k.font; b.dataset.docWidth = k.width; b.dataset.docPaper = k.paper; b.dataset.docSpace = k.space;
    b.style.setProperty('--doc-size', `${k.size}px`);
    b.classList.toggle('doc-noside', !k.side);
  }
  function setDocLook(more) { state.settings.docLook = Paper.cleanLook({ ...docLook(), ...more }); save({ quiet: true }); paperWear(); }

  // ----- a small window beside the button that opened it -----
  let paperPopNow = null;
  function paperPopClose(focus) {
    const p = paperPopNow;
    if (!p) return;
    paperPopNow = null;
    document.removeEventListener('pointerdown', p.out, true);
    document.removeEventListener('keydown', p.key, true);
    p.box.remove();
    if (p.anchor.isConnected) { p.anchor.setAttribute('aria-expanded', 'false'); if (focus) p.anchor.focus(); }
  }
  function paperPop(anchor, name, fill) {
    const again = paperPopNow && paperPopNow.anchor === anchor;
    paperPopClose();
    const root = anchor.closest('.paper-root, .bw-root');
    if (again || !root) return null;
    const box = el('div', 'paper-pop');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', name);
    fill(box);
    root.append(box);
    const a = anchor.getBoundingClientRect(), r = root.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = `${Math.max(8, Math.min(a.left - r.left, r.width - w - 12))}px`;
    box.style.top = `${Math.max(8, a.bottom - r.top + 8 + h > r.height ? Math.max(8, Math.min(a.top - r.top - h - 8, r.height - h - 8)) : a.bottom - r.top + 8)}px`;
    anchor.setAttribute('aria-expanded', 'true');
    const p = { box, anchor, out: (e) => { if (!box.isConnected || !(box.contains(e.target) || anchor.contains(e.target))) paperPopClose(); }, key: (e) => { if (!box.isConnected) return paperPopClose(); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); paperPopClose(true); } } };
    document.addEventListener('pointerdown', p.out, true);
    document.addEventListener('keydown', p.key, true);
    paperPopNow = p;
    return box;
  }
  const paperBtn = (cls, face, tip, fn) => { const b = el('button', cls, face); b.type = 'button'; b.title = tip; b.setAttribute('aria-label', tip); b.onclick = () => fn(b); return b; };

  // ----- Aa: letters, size, width, paper -----
  const DOC_FACES = { sans: 'Plain', serif: 'Book', round: 'Soft', mono: 'Code' };
  const DOC_WIDTHS = { narrow: 'Narrow', normal: 'Normal', wide: 'Wide' };
  const DOC_SPACES = { tight: 'Close', normal: 'Normal', airy: 'Airy' };
  const DOC_PAPERS = { auto: 'As Helium', white: 'White', cream: 'Cream', grey: 'Grey', black: 'Black' };
  function paperLookPop(anchor) {
    paperPop(anchor, 'How documents look', (box) => {
      box.classList.add('paper-aa');
      const paint = () => {
        const k = docLook();
        const row = (name, ...kids) => { const s = el('div', 'aa-row'); s.append(el('span', 'aa-name', name), ...kids); return s; };
        const pick = (key, all, cls) => { const g = el('div', `aa-set ${cls || ''}`); g.setAttribute('role', 'radiogroup'); for (const [v, label] of Object.entries(all)) { const b = el('button', 'aa-one' + (k[key] === v ? ' on' : ''), cls === 'aa-faces' ? 'Ag' : cls === 'aa-papers' ? '' : label); b.type = 'button'; b.dataset.v = v; b.dataset.aa = `${key}-${v}`; b.title = label; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k[key] === v)); b.setAttribute('aria-label', label); if (cls === 'aa-faces') b.append(el('small', null, label)); b.onclick = () => { setDocLook({ [key]: v }); paint(); const n = box.querySelector(`[data-aa="${key}-${v}"]`); if (n) n.focus(); }; g.append(b); } return g; };
        const size = el('div', 'aa-set aa-size');
        const by = (d, face, tip) => { const b = paperBtn('aa-one', face, tip, () => { setDocLook({ size: docLook().size + d }); paint(); const n = box.querySelector(`[data-aa="size${d}"]`); if (n) n.focus(); }); b.dataset.aa = `size${d}`; b.disabled = k.size + d < Paper.SIZE[0] || k.size + d > Paper.SIZE[1]; return b; };
        size.append(by(-1, 'A−', 'Smaller letters'), el('span', 'aa-now', String(k.size)), by(1, 'A+', 'Larger letters'));
        const back = el('button', 'link', 'As it was at first'); back.type = 'button'; back.onclick = () => { const side = docLook().side; state.settings.docLook = undefined; setDocLook({ side }); paint(); };
        box.replaceChildren(pick('font', DOC_FACES, 'aa-faces'), row('Size', size), row('Width', pick('width', DOC_WIDTHS)), row('Lines', pick('space', DOC_SPACES)), row('Paper', pick('paper', DOC_PAPERS, 'aa-papers')), back);
      };
      paint();
    });
  }

  // ----- the top of a sheet -----
  // o: { doc, picture (address or ''), glyph, set(change, words) or null when it cannot be changed,
  //      onPicture(files), pictureOff() }
  function paperTop(o) {
    const { doc } = o, art = o.picture ? '' : coverCss(doc);
    const banner = el('div', 'pg-banner' + (o.picture ? '' : art ? ' art' : ' none'));
    if (o.picture) {
      const im = el('img');
      im.src = o.picture; im.alt = ''; im.draggable = false;
      im.onerror = () => { im.remove(); banner.classList.add('gone'); };
      banner.append(im);
    } else if (art) banner.style.backgroundImage = art;
    if (o.set) banner.append(paperBtn('btn ghost', o.picture || art ? 'Change cover' : '+ Add a cover', 'A cover of Helium’s, a picture of yours, or none', (b) => paperCoverPop(b, o)));
    if (o.set && o.onPicture) {
      banner.ondragover = (e) => { if (hasFiles(e)) { e.preventDefault(); banner.classList.add('drop'); } };
      banner.ondragleave = () => banner.classList.remove('drop');
      banner.ondrop = (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); banner.classList.remove('drop'); o.onPicture([...e.dataTransfer.files]); };
    }
    const face = Paper.cleanIcon(doc.icon) || o.glyph || DOC_ICON;
    const icon = o.set ? paperBtn('pg-icon', face, 'Change the icon', (b) => paperIconPop(b, o)) : el('div', 'pg-icon', face);
    return { banner, icon };
  }
  function paperCoverPop(anchor, o) {
    paperPop(anchor, 'Cover', (box) => {
      box.classList.add('paper-covers');
      const now = o.picture ? '' : o.doc.cover, grid = el('div', 'cv-grid');
      const use = (v, words) => { paperPopClose(); o.set({ cover: v, ...(o.picture ? { banner: null } : {}) }, words); };
      for (const [id, name] of [...Painted.SCENES, ...Paper.COVERS]) {
        const b = paperBtn('cv-one' + (now === id ? ' on' : ''), '', name, () => use(id, 'Changed the cover'));
        b.dataset.cover = id;
        b.style.backgroundImage = artCss(id, o.doc.id, true);
        grid.append(b);
      }
      const more = el('div', 'cv-more');
      if (o.onPicture) more.append(paperBtn('btn ghost', 'A picture…', 'A picture of yours, from a file', () => { paperPopClose(); pgPick(o.onPicture); }));
      more.append(paperBtn('btn ghost', 'By itself', 'Helium chooses one', () => use(undefined, 'Changed the cover')), paperBtn('btn ghost', 'None', 'No cover', () => use(Paper.NONE, 'Removed the cover')));
      box.append(grid, more);
    });
  }
  function paperIconPop(anchor, o) {
    paperPop(anchor, 'Icon', (box) => {
      box.classList.add('paper-icons');
      const use = (v) => { paperPopClose(); o.set({ icon: Paper.cleanIcon(v) || undefined }, 'Changed the icon'); };
      const own = el('input', 'plain-input');
      own.placeholder = /Mac/.test(navigator.platform) ? 'Any emoji (Ctrl + Cmd + Space), or two letters' : 'Any emoji (Windows key + .), or two letters';
      own.setAttribute('aria-label', 'An emoji or two letters'); own.maxLength = 40; own.value = Paper.cleanIcon(o.doc.icon);
      own.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); use(own.value); } };
      const grid = el('div', 'ic-grid');
      for (const x of Paper.ICONS) grid.append(paperBtn('ic-one', x, x, () => use(x)));
      const off = el('button', 'btn ghost', 'The usual one'); off.type = 'button'; off.onclick = () => use('');
      box.append(own, grid, off);
    });
  }

  // ----- beside and around it -----
  // The buttons every sheet has at its top right: how it looks, the contents, and nothing else on screen.
  // `ribbon`: puts a bookmark where you are reading
  function paperTools(ribbon) {
    const aa = paperBtn('btn ghost paper-aab', 'Aa', 'How documents look: letters, size, width and paper', paperLookPop);
    aa.setAttribute('aria-haspopup', 'dialog');
    const side = paperBtn('btn ghost paper-sideb', '☰', 'Show or hide what is beside the page', () => { setDocLook({ side: !docLook().side }); mark(); });
    const mark = () => side.setAttribute('aria-pressed', String(docLook().side));
    const focus = paperBtn('btn ghost paper-focusb', '', 'Only the page', () => paperFocus()); arrowsFor(focus, document.body.classList.contains('doc-focus'));
    focus.setAttribute('aria-pressed', String(document.body.classList.contains('doc-focus')));
    mark();
    return [...(ribbon ? [paperBtn('btn ghost paper-markb', '🔖', 'Put a bookmark where you are reading', ribbon)] : []), aa, side, focus];
  }
  // styles.css hides the rest only while there is a sheet (:has), so nothing can stay hidden without one
  // the button's arrows point outwards while it makes the page larger, inwards while it brings the rest back
  const arrowsFor = (b, on) => sizeArrows(b, on, on ? 'Show everything again (Esc)' : 'Only the page');
  function paperFocus(on = !document.body.classList.contains('doc-focus')) {
    document.body.classList.toggle('doc-focus', on);
    const b = $('.paper-focusb'); if (b) { b.setAttribute('aria-pressed', String(on)); arrowsFor(b, on); }
    if (wall.gl) wallLater();
  }
  // Follows the reading: the line at the top, the heading you are under, and how long is left. One frame at
  // a time; the listener is the pane's own and goes with it.
  function paperFollow(pane, body, words) {
    const root = pane.closest('.paper-root'), line = el('div', 'paper-read'), mins = Paper.minutes(words());
    line.setAttribute('aria-hidden', 'true');
    pane.parentElement.before(line);
    let frame = 0;
    const step = () => {
      frame = 0;
      if (!pane.isConnected) return;
      const max = pane.scrollHeight - pane.clientHeight, at = max > 4 ? Math.min(1, pane.scrollTop / max) : 0;
      line.style.transform = `scaleX(${at.toFixed(4)})`;
      const outs = [...root.querySelectorAll('.pg-outline .pg-out')], heads = paperHeads(body);
      if (outs.length === heads.length) { const top = pane.getBoundingClientRect().top, k = Paper.current(heads.map((h) => h.getBoundingClientRect().top - top), 90); outs.forEach((b, i) => b.classList.toggle('on', i === k)); }
      const left = root.querySelector('.paper-left');
      if (left) { const m = Math.ceil(mins * (1 - at)); left.textContent = mins >= PAPER_LEFT_LEAST && at > 0.02 ? (at > 0.985 ? 'Read to the end' : `${m} min left`) : ''; }
    };
    pane.addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(step); }, { passive: true });
    frame = requestAnimationFrame(step);
  }
  const paperHeads = (body) => [...body.querySelectorAll('h1, h2, h3')].filter((h) => h.textContent.trim()).slice(0, 200);
  const paperFact = (text, tip, cls = '') => { const s = el('span', `paper-fact ${cls}`.trim(), text); if (tip) s.title = tip; return s; };
  const paperTime = (words) => { const m = Paper.minutes(words); return m ? `${m} min read` : 'Empty'; };

  // ----- ribbons: bookmarks at a place in the text -----
  // One is put at the paragraph you are reading (the button, or, where nothing is written, a right-click on a paragraph) and shows as a ribbon
  // at the edge of the sheet, in the art of the covers, and in the list beside it. `o`: { get() the marks,
  // set(marks), ch() the chapter open now, go(ch) opens another }
  const RIBBON_W = 42;
  const paperBlocksOf = (body) => [...body.children].flatMap((n) => (/^(UL|OL)$/.test(n.tagName) ? [...n.children] : [n])).filter((n) => n.nodeType === 1);
  // how a block begins; a table by the names of its columns
  const paperWords = (n) => (n.tagName === 'TABLE' && n.rows[0] ? [...n.rows[0].cells].map((c) => c.textContent.trim()).join(' · ') : n.textContent);
  function paperMarks(pane, body, o) {
    const root = pane.closest('.paper-root'), sheet = body.closest('.pg-paper'), layer = el('div', 'rb-layer'), list = root.querySelector('.pg-marks');
    sheet.append(layer);
    const ch = () => (o.ch ? o.ch() : 0), here = () => Paper.cleanMarks(o.get()), of = (m) => (m.ch || 0) === ch();
    const place = (m, blocks = paperBlocksOf(body)) => blocks[Paper.findMark(blocks.map(paperWords), m)] || null;
    const jump = (m) => {
      const go = () => { const n = place(m); if (n) { pane.scrollTo({ top: pane.scrollTop + n.getBoundingClientRect().top - pane.getBoundingClientRect().top - 70, behavior: calmMotion() ? 'auto' : 'smooth' }); n.classList.add('rb-here'); setTimeout(() => { n.classList.remove('rb-here'); if (!n.className) n.removeAttribute('class'); }, 1400); } };
      if (!of(m) && o.go) { o.go(m.ch || 0); requestAnimationFrame(go); } else go();
    };
    const change = (marks) => { o.set(marks); paint(); };
    const edit = (m, anchor) => paperPop(anchor, 'Bookmark', (box) => {
      box.classList.add('paper-covers');
      const grid = el('div', 'cv-grid');
      for (const [id, name] of [...Painted.SCENES, ...Paper.COVERS]) { const b = paperBtn('cv-one tall' + (m.cover === id ? ' on' : ''), '', name, () => { paperPopClose(); change(here().map((x) => (x.id === m.id ? { ...x, cover: id } : x))); }); b.style.backgroundImage = markCss(id, m.id); grid.append(b); }
      const more = el('div', 'cv-more');
      more.append(paperBtn('btn ghost', 'Move it here', 'To the part you are reading now', () => { paperPopClose(); put(null, m); }), paperBtn('btn ghost danger-text', 'Remove', 'Take the bookmark out', () => { paperPopClose(); change(here().filter((x) => x.id !== m.id)); }));
      box.append(grid, more);
    });
    // the block at the top of what is seen, or the one given
    const put = (node, moved) => {
      const blocks = paperBlocksOf(body), top = pane.getBoundingClientRect().top + 60;
      const n = node ? blocks.findIndex((x) => x === node || x.contains(node)) : blocks.findIndex((x) => x.getBoundingClientRect().bottom > top), marks = here();
      if (n < 0) return toast('There is no text to put a bookmark in yet.');
      if (!moved && marks.length >= Paper.MARKS_MAX) return toast(`A document holds ${Paper.MARKS_MAX} bookmarks. Remove one first.`);
      const at = { n, words: Paper.flat(paperWords(blocks[n])), at: new Date().toISOString(), ...(ch() ? { ch: ch() } : {}) };
      if (!moved && marks.some((m) => of(m) && place(m, blocks) === blocks[n])) return toast('There is a bookmark here already.');
      change(moved ? marks.map((m) => (m.id === moved.id ? { id: m.id, cover: m.cover, ...at } : m)) : [...marks, { id: uid(), cover: Paper.nextCover(marks), ...at }]);
      if (!moved) toast('Bookmark put here. Press the ribbon to change or remove it.', null, { safe: true });
    };
    const paint = () => {
      if (!sheet.isConnected) return;
      const marks = here(), blocks = paperBlocksOf(body), y0 = sheet.getBoundingClientRect().top;
      const drawn = marks.filter(of).map((m) => [m, place(m, blocks)]).filter(([, n]) => n);
      const used = [];
      layer.replaceChildren(...drawn.map(([m, n]) => {
        const b = paperBtn('rb-ribbon', '', `Bookmark: ${m.words || 'here'}`, (x) => edit(m, x));
        b.dataset.mark = m.id;
        const y = Math.round(n.getBoundingClientRect().top - y0), side = used.filter((u) => Math.abs(u - y) < 70).length;
        used.push(y);
        b.style.cssText = `top:${y}px;right:${22 + side * (RIBBON_W + 6)}px;`;
        const art = el('span', 'rb-art'); art.style.backgroundImage = markCss(m.cover, m.id); b.append(art);
        return b;
      }));
      if (list) {
        const order = [...marks].sort((a, b) => (a.ch || 0) - (b.ch || 0) || a.n - b.n);
        list.replaceChildren(...order.map((m) => { const b = el('button', 'pg-out rb-row'); b.type = 'button'; b.title = m.words; const art = el('span', 'rb-dot'); art.style.backgroundImage = markCss(m.cover, m.id); b.append(art, el('span', 'name', m.words || 'Here')); b.onclick = () => jump(m); return b; }));
        list.closest('.pg-part').hidden = !order.length;
      }
    };
    const watch = new ResizeObserver(() => { if (!layer.isConnected) return watch.disconnect(); paint(); }); // the text gets longer, a picture arrives, the letters change
    watch.observe(body);
    requestAnimationFrame(paint);
    body.addEventListener('contextmenu', (e) => {
      if (body.isContentEditable || e.defaultPrevented || e.target.closest('td, th, pre, a') || !e.target.closest('.lib-page > *')) return;
      const n = paperBlocksOf(body).find((x) => x.contains(e.target));
      if (!n || String(document.getSelection())) return; // with words selected the usual menu is wanted
      e.preventDefault(); e.stopPropagation();
      showMenu(e.clientX, e.clientY, [{ label: 'Put a bookmark here', fn: () => put(n) }]);
    });
    return { put, paint, jump };
  }

  // ----- callouts, and "/" -----
  const CALLOUTS = [['tip', 'Tip', '✅'], ['note', 'Note', 'ℹ️'], ['idea', 'Important', '💡'], ['warn', 'Careful', '⚠️'], ['danger', 'Danger', '⛔']];
  function paperCallout(body, kind) {
    const old = new Set(body.querySelectorAll('blockquote'));
    const inside = pgAt(body, 'blockquote');
    if (inside) { if (kind) inside.dataset.kind = kind; else delete inside.dataset.kind; return pgChanged(body); } // the one you are in changes
    rtApply(body, 'insertHTML', `<blockquote${kind ? ` data-kind="${kind}"` : ''}><p><br></p></blockquote><p><br></p>`);
    const made = [...body.querySelectorAll('blockquote')].find((b) => !old.has(b));
    if (made) { rtInto(made.querySelector('p') || made); pgChanged(body); }
  }
  const paperCalloutRows = (body) => [...CALLOUTS.map(([id, name, face]) => ({ label: `${face}  ${name}`, fn: () => paperCallout(body, id) })), null, { label: '❝  Plain quote', fn: () => paperCallout(body, '') }];
  // What "/" offers. `more`: rows only this editor has, as [name, words to find it by, face, what it does].
  function paperBlocks(body, more = []) {
    const style = (tag) => () => rtApply(body, 'formatBlock', tag);
    return [['Heading', 'h2 title', 'H', style('H2')], ['Subheading', 'h3 small', 'h', style('H3')], ['Large title', 'h1 heading', 'T', style('H1')], ['Bullet list', 'points unordered', '•', () => rtApply(body, 'insertUnorderedList', null)], ['Numbered list', 'ordered steps 1', '1.', () => rtApply(body, 'insertOrderedList', null)], ['Checklist', 'todo task tick box', '☑', () => pgChecklist(body)],
      ['Table', 'grid rows columns', '▦', () => rtTable(body, 'new', [3, 3])], ['Code', 'program luau python', '{ }', () => codeInsert(body)], ...CALLOUTS.map(([id, name, face]) => [name, `callout box ${id}`, face, () => paperCallout(body, id)]), ['Quote', 'citation', '❝', () => paperCallout(body, '')], ['Dividing line', 'rule hr separator', '—', () => rtApply(body, 'insertHorizontalRule', null)],
      ['Today’s date', 'day now', '◷', () => rtApply(body, 'insertText', new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }))], ...more];
  }
  // "/" at the start of an empty line opens the list; what you type after it narrows it. The list is part of
  // the sheet, and goes when the line is something else.
  function paperSlash(body, more) {
    let box = null, on = 0, rows = [];
    const lineOf = () => { const s = document.getSelection(); if (!s || !s.isCollapsed || !s.anchorNode || !body.contains(s.anchorNode)) return null; let n = s.anchorNode; while (n.parentNode !== body && !/^(P|DIV|H[1-4]|LI|TD|TH|BLOCKQUOTE)$/.test(n.nodeName) && n !== body) n = n.parentNode; return n; };
    const close = () => { if (box) box.remove(); box = null; };
    const take = (row) => {
      const n = lineOf();
      close();
      if (!n) return;
      const r = document.createRange(); r.selectNodeContents(n === body ? document.getSelection().anchorNode : n);
      const s = document.getSelection(); s.removeAllRanges(); s.addRange(r);
      document.execCommand('delete');
      rtBody = body; rtRange = document.getSelection().rangeCount ? document.getSelection().getRangeAt(0).cloneRange() : null;
      row[3]();
    };
    const paint = (q) => {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      rows = paperBlocks(body, more).filter((r) => words.every((w) => `${r[0]} ${r[1]}`.toLowerCase().includes(w)));
      if (!rows.length) return close();
      on = Math.min(on, rows.length - 1);
      if (!box) { box = el('div', 'paper-pop paper-slash'); box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', 'Add to the page'); body.closest('.paper-root').append(box); }
      box.replaceChildren(...rows.map((r, i) => { const b = el('button', 'sl-row' + (i === on ? ' on' : '')); b.type = 'button'; b.tabIndex = -1; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(i === on)); b.append(el('span', 'sl-face', r[2]), el('span', null, r[0])); b.onmousedown = (e) => { e.preventDefault(); take(r); }; return b; }));
      const n = box.children[on]; if (n) n.scrollIntoView({ block: 'nearest' });
    };
    const place = () => {
      const s = document.getSelection(), root = body.closest('.paper-root').getBoundingClientRect(), n = lineOf();
      const c = (s.rangeCount && s.getRangeAt(0).getClientRects()[0]) || (n && n.nodeType === 1 ? n.getBoundingClientRect() : null);
      if (!c || !box) return;
      const h = box.offsetHeight, below = c.bottom - root.top + 6;
      box.style.left = `${Math.max(8, Math.min(c.left - root.left, root.width - box.offsetWidth - 12))}px`;
      box.style.top = `${below + h > root.height ? Math.max(8, c.top - root.top - h - 6) : below}px`;
    };
    body.addEventListener('input', (e) => {
      const n = lineOf(), t = n ? (n === body ? document.getSelection().anchorNode.textContent : n.textContent).replace(/[\u200b\u00a0]/g, ' ').trimEnd() : '';
      if (!/^\/[^/\n]{0,24}$/.test(t) || (!box && e.data !== '/')) return close();
      if (!box) on = 0;
      paint(t.slice(1)); place();
    });
    body.addEventListener('keydown', (e) => {
      if (!box) {
        // Enter on the empty last line of a callout or a quote leaves it
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          const q = pgAt(body, 'blockquote'), p = q && pgAt(body, 'blockquote > p, blockquote > div');
          if (p && !p.textContent.trim() && !p.querySelector('img') && p === q.lastElementChild && q.children.length > 1) { e.preventDefault(); p.remove(); const next = document.createElement('p'); next.append(document.createElement('br')); q.after(next); rtInto(next); pgChanged(body); }
        }
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); on = (on + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length; [...box.children].forEach((b, i) => { b.classList.toggle('on', i === on); b.setAttribute('aria-selected', String(i === on)); }); box.children[on].scrollIntoView({ block: 'nearest' }); } else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); take(rows[on]); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    }, true);
    body.addEventListener('blur', close);
  }

  // ----- the same look in a file of its own -----
  // o: { title, line, html (clean), cover (svg, picture tag or ''), icon, facts [words] }. No script, nothing from outside.
  const PAPER_CSS = ':root{color-scheme:light dark;--t:#1d2130;--m:#626a80;--l:#e3e6ee;--p:#fff;--b:#eef0f6;--a:#5b6ee8}@media(prefers-color-scheme:dark){:root{--t:#e8eaf2;--m:#9aa3b8;--l:#2f3546;--p:#1a1e2a;--b:#10131c;--a:#9aa8ff}}*{box-sizing:border-box}body{margin:0;background:var(--b);color:var(--t);font:17px/1.7 system-ui,"Segoe UI",sans-serif;padding:32px 16px}main{max-width:820px;margin:auto;background:var(--p);border-radius:22px;overflow:hidden;box-shadow:0 20px 60px -30px #0008}.cover{height:200px;overflow:hidden}.cover>*{width:100%;height:100%;object-fit:cover;display:block}.in{padding:0 56px 64px}.icon{font-size:54px;line-height:1;margin:-30px 0 6px;position:relative}.none .icon{margin-top:44px}h1,h2,h3,h4{line-height:1.25;margin:1.6em 0 .5em;letter-spacing:-.01em}h1.top{font-size:2.3em;margin:.2em 0}.line{color:var(--m);font-size:1.1em;margin:0}.facts{color:var(--m);font-size:.82em;margin:1em 0 2em;padding-bottom:1.2em;border-bottom:1px solid var(--l)}a{color:var(--a)}img{max-width:100%;border-radius:12px}img[data-size=s]{width:35%}img[data-size=m]{width:65%}table{border-collapse:separate;border-spacing:0;width:100%;border:1px solid var(--l);border-radius:12px;overflow:hidden;margin:1.2em 0}td,th{padding:9px 14px;text-align:left;vertical-align:top;border-top:1px solid var(--l)}tr:first-child>*{border-top:0}th{background:color-mix(in srgb,var(--a) 9%,transparent)}pre,code{font-family:ui-monospace,Consolas,monospace;font-size:.88em}code{background:color-mix(in srgb,var(--t) 8%,transparent);padding:.15em .4em;border-radius:6px}pre{background:#171a24;color:#dfe3ee;padding:18px 20px;border-radius:14px;overflow:auto}blockquote{margin:1.2em 0;padding:.4em 20px;border-radius:14px;border-left:4px solid var(--a);background:color-mix(in srgb,var(--a) 8%,transparent)}blockquote[data-kind=tip]{--a:#2fa36b}blockquote[data-kind=warn]{--a:#d9902a}blockquote[data-kind=danger]{--a:#d9534f}blockquote[data-kind=idea]{--a:#9a6bdf}li[data-check]{list-style:"☐  "}li[data-check="1"]{list-style:"☑  ";color:var(--m)}hr{border:0;border-top:1px solid var(--l);margin:2.4em 0}@media(max-width:640px){.in{padding:0 24px 40px}}@media print{body{padding:0;background:none}main{box-shadow:none;max-width:none}}';
  function paperFile(o) {
    const title = escH(o.title || 'Untitled');
    return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>\n<style>${PAPER_CSS}</style></head>\n<body><main${o.cover ? '' : ' class="none"'}>${o.cover ? `<div class="cover">${o.cover}</div>` : ''}<div class="in">${o.icon ? `<div class="icon">${escH(o.icon)}</div>` : ''}\n<h1 class="top">${title}</h1>\n${o.line ? `<p class="line">${escH(o.line)}</p>\n` : ''}${o.facts && o.facts.length ? `<p class="facts">${o.facts.map(escH).join(' · ')}</p>\n` : ''}${o.html}\n</div></main></body></html>\n`;
  }
  const paperCoverFile = (doc) => { const c = Paper.coverOf(doc); return !c ? '' : Painted.IDS.has(c) ? `<img alt="" src="${paintUrl(c, doc.id, ...COVER_PX)}">` : Paper.coverSvg(c, doc.id); };

  // ----- a sheet for what is only read: a text file or a book of the Library -----
  // Fills `pane` (it scrolls) and `mid` (what holds it), and returns { body, facts, outline(), side }. `it` keeps its
  // icon, cover and bookmarks. o: { title, glyph, facts [[words, tip]], ch(), go(ch), tools(node...) }
  function paperReader(it, mid, pane, o) {
    const root = mid.closest('.lib-reader') || mid.parentElement;
    root.classList.add('paper-root');
    paperWear();
    const redo = () => { const top = pane.scrollTop, fresh = paperTop(spec); banner.replaceWith(fresh.banner); icon.replaceWith(fresh.icon); banner = fresh.banner; icon = fresh.icon; pane.scrollTop = top; };
    const spec = { doc: it, glyph: o.glyph, set: (change) => { Object.assign(it, change); save(); redo(); } };
    let { banner, icon } = paperTop(spec), marks = null;
    const sheet = el('article', 'pg-paper'), title = el('h1', 'pg-title', o.title), facts = el('div', 'paper-facts'), body = el('div', 'lib-page pg-body');
    facts.append(...o.facts.filter(Boolean).map(([t, tip, cls]) => paperFact(t, tip, cls)), paperFact('', 'About how long it takes to read', 'pg-mins'));
    sheet.append(banner, icon, title, facts, body);
    const side = el('div', 'pg-side'), part = (name, cls) => { const s = el('section', 'pg-part'), box = el('div', cls); s.append(el('h3', null, name), box); side.append(s); return box; };
    if (o.chapters) part('Chapters', 'pg-chapters');
    part('On this page', 'pg-outline'); part('Bookmarks', 'pg-marks').parentElement.hidden = true;
    pane.classList.add('pg-pane');
    pane.append(sheet);
    mid.append(side);
    o.tools(el('span', 'set-hint paper-left'), ...paperTools(() => marks && marks.put()));
    let follows = false;
    const outline = () => { // after its text was put in, and for every chapter
      codePaint(body);
      queueMicrotask(() => {
        if (!sheet.isConnected) return;
        pgOutline(body);
        if (!follows) { follows = true; paperFollow(pane, body, () => PG.countWords(body.innerText)); marks = paperMarks(pane, body, { get: () => it.marks, set: (m) => { it.marks = m; save(); }, ch: o.ch, go: o.go }); } else marks.paint();
      });
    };
    // links: another item, or the browser
    body.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (!a) return; e.preventDefault(); if (followItemLink(a)) return; const url = safeLink(a.getAttribute('href')); if (url && api) api.openExternal(url).catch(() => toast('Could not open the link.')); });
    return { body, facts, side, banner: () => banner, title, icon: () => icon, outline };
  }

  window.heliumDiagnostics.paper = () => ({ look: docLook(), pop: !!paperPopNow, focus: document.body.classList.contains('doc-focus'), art: coverArt.size, roots: document.querySelectorAll('.paper-root').length });
