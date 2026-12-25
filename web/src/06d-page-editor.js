  // ---------- Projects › Documentation: writing a page ----------
  // The same rich text as the Library's documents (05-rich-text.js), on a page with a banner, a
  // description, its place, the cards it is about and an outline. Two differences: a picture is a
  // file in doc-media/ (docmedia.rs) and the text holds only its name; and pasted text keeps its
  // headings, lists, tables and bold, cleaned by sanitize().
  const PAGE_PIC_MAX = 2400; // pixels on the longer side; bigger pictures are made smaller first
  const PAGE_PASTE_MAX = 2 * 1024 * 1024; // characters of pasted HTML looked at
  const PAGE_OUT_MS = 350; // the outline and word count follow the typing after this long
  const pgHtml = (body) => sanitize(body.innerHTML, { pages: true });

  // stops what the open editor started (one timer); its elements go with the redraw
  function pgLeave() {
    clearTimeout(pgUI.outT);
    pgUI.outT = 0;
    pgUI.img = null;
  }
  // gives every picture its address on screen; the stored text has only the name
  function pgHydrate(body) {
    for (const im of body.querySelectorAll('img[data-file]')) {
      if (im.getAttribute('src')) continue;
      im.draggable = false;
      im.onerror = () => { im.onerror = null; im.classList.add('gone'); im.alt = im.alt || 'This picture’s file is missing'; };
      im.src = api ? api.docMediaUrl(im.dataset.file) : '';
    }
  }
  async function pgShrink(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return file; // a GIF would lose its movement
    const bmp = await createImageBitmap(file);
    try {
      const k = Math.min(1, PAGE_PIC_MAX / Math.max(bmp.width, bmp.height));
      if (k === 1) return file;
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k);
      cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png'; // PNG keeps see-through parts
      const out = await new Promise((r) => cv.toBlob(r, type, 0.9));
      cv.width = cv.height = 0; // gives the pixels back at once
      return out || file;
    } finally { bmp.close(); }
  }
  // saves pictures and returns their file names; says plainly what was not taken
  async function pgKeepPictures(files) {
    if (!api || !api.docMediaSave) { toast('Pictures need the desktop app.'); return []; }
    const out = [];
    let why = '';
    for (const file of files) {
      try { out.push(await api.docMediaSave(await pgShrink(file))); } catch (e) { why = String(e && e.message || e); }
    }
    if (why) toast(`${out.length < files.length - 1 ? `${files.length - out.length} pictures were not added. ` : ''}${/^(That|This|Could|No)/.test(why) ? why : 'That picture could not be read.'}`);
    return out;
  }
  function pgPick(onFiles, many) {
    const i = el('input');
    i.type = 'file';
    i.accept = 'image/png,image/jpeg,image/gif,image/webp';
    i.multiple = !!many;
    i.onchange = () => { if (i.files.length) onFiles([...i.files]); };
    i.click();
  }

  // Pasted HTML before the cleaner sees it: Google Docs and Word say bold and italic in styles,
  // and Google Docs wraps everything in one <b> that is not bold.
  function pgPasteHtml(html) {
    const t = document.createElement('template'); // inert: nothing in it runs or loads
    t.innerHTML = String(html).slice(0, PAGE_PASTE_MAX);
    for (const b of t.content.querySelectorAll('b')) if (/font-weight:\s*(normal|400)/i.test(b.getAttribute('style') || '')) b.replaceWith(...b.childNodes);
    for (const s of t.content.querySelectorAll('span[style]')) {
      const st = s.getAttribute('style');
      const wrap = (tag) => { const n = document.createElement(tag); n.append(...s.childNodes); s.append(n); };
      if (/font-weight:\s*(bold|[6-9]00)/i.test(st)) wrap('b');
      if (/font-style:\s*italic/i.test(st)) wrap('i');
    }
    return sanitize(t.innerHTML, { pages: true });
  }

  function pgEditor(w, p) {
    const now = () => pageById(p.id) || p; // undo puts new objects in place of the old
    const touch = () => { now().updated = new Date().toISOString(); save(); };
    const root = el('div', 'pg-edit paper-root');
    paperWear();
    root.dataset.page = p.id;

    // ---- where it is
    const top = el('div', 'pr-tools pg-crumbs');
    const back = el('button', 'btn ghost', '← Pages');
    back.title = 'Back to the page cards (Esc)';
    back.onclick = () => prSection('docs');
    top.append(back);
    for (const up of PG.pathOf(state.pages, p.id)) {
      const b = el('button', 'link', pgTitle(up));
      b.onclick = () => pgOpen(up.id);
      top.append(b, el('span', 'set-hint', '›'));
    }
    const col = el('select', 'rt-select pg-colpick');
    col.setAttribute('aria-label', 'Column');
    for (const c of prColumns(w)) col.append(new Option(c.name, c.id));
    col.value = p.column;
    col.onchange = () => pgSet(PG.toColumn(state.pages, p.id, col.value, null));
    const more = el('button', 'btn ghost', '⋯');
    more.title = 'More: duplicate, move, export, template, delete';
    more.setAttribute('aria-label', more.title);
    more.onclick = () => { const r = more.getBoundingClientRect(); pgMenu(now(), r.left, r.bottom + 4); };
    let marks = null; // the ribbons, once the page is on the screen
    const send = el('button', 'btn ghost', 'Share…');
    send.title = 'Send this page to someone, or save it as a file';
    send.onclick = () => pgShare(now());
    top.append(el('div', 'spacer'), el('span', 'set-hint paper-left'), el('span', 'set-hint pg-count'), col, ...paperTools(() => marks && marks.put()), send, more);

    // ---- the page itself
    const paper = el('div', 'pg-paper');
    const setBanner = async (files) => { const [name] = await pgKeepPictures(files.slice(0, 1)); if (!name) return; const before = snapshot(); now().banner = name; touch(); render(); undoable('Changed the cover', before); };
    const { banner, icon } = paperTop({ doc: p, picture: p.banner && api ? api.docMediaUrl(p.banner) : '', onPicture: setBanner, set: (change, words) => { const before = snapshot(); Object.assign(now(), change); touch(); render(); undoable(words, before); } });

    const grow = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; };
    const line = (cls, value, max, label, set) => {
      const t = el('textarea', cls);
      t.rows = 1;
      t.maxLength = max;
      t.value = value;
      t.placeholder = label;
      t.setAttribute('aria-label', label);
      t.oninput = () => { const v = t.value.replace(/\n/g, ' '); if (v !== t.value) t.value = v; grow(t); set(v); touch(); };
      return t;
    };
    const title = line('pg-title', p.title, PG.TITLE_MAX, 'Page title', (v) => { now().title = v; const row = $(`.pg-row[data-page="${p.id}"] .name`); if (row) row.textContent = v || 'Untitled page'; });
    const sum = line('pg-summary', p.summary, PG.SUMMARY_MAX, 'Description: shown on the card', (v) => { now().summary = v; });
    const body = el('div', 'lib-page doc-body pg-body');
    title.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); sum.focus(); } };
    sum.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); body.focus(); } };

    const side = el('div', 'pg-side');
    pgBody(body, p, now, touch);
    const tools = pgTools(body, now);
    const facts = el('div', 'paper-facts');
    const kids = PG.withChildren(state.pages, p.id).size - 1, col0 = prColumns(w).find((c) => c.id === p.column);
    facts.append(paperFact(col0 ? col0.name : '', 'Column', 'pill'), paperFact('', 'About how long it takes to read', 'pg-mins'), paperFact(`Changed ${ago(p.updated)}`, p.updated ? new Date(p.updated).toLocaleString() : ''), ...(p.cards.length ? [paperFact(plural(p.cards.length, 'card'), 'Cards linked to this page')] : []), ...(kids ? [paperFact(`${plural(kids, 'page')} inside`, 'Pages inside this one')] : []));
    paper.append(banner, icon, title, sum, facts, body);
    const pane = el('div', 'pg-pane');
    pane.append(paper);
    pgSide(side, w, p, now, touch, body);
    const mid = el('div', 'pg-mid');
    mid.append(pane, side);
    root.append(top, tools, mid);
    paperSlash(body, [['Picture', 'image photo', '▧', () => pgPick((files) => body.pgPut(files), true)], ['Link to a page', 'internal', '↗', () => { const c = document.getSelection(), at = c.rangeCount ? c.getRangeAt(0).getBoundingClientRect() : body.getBoundingClientRect(); pgLinkPage(body, now(), at.left, at.bottom + 6); }]]);
    queueMicrotask(() => { // it is on the page now
      if (!root.isConnected) return;
      paperFollow(pane, body, () => PG.countWords(body.innerText));
      marks = paperMarks(pane, body, { get: () => now().marks, set: (m) => { now().marks = m; save(); } });
    });
    // Esc while writing only steps out of the text; pressed again it goes back to the cards
    root.onkeydown = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { if (e.target !== back && e.target.closest('.pg-paper')) { e.preventDefault(); e.stopPropagation(); return back.focus(); } e.preventDefault(); e.stopPropagation(); prSection('docs'); const c = $(`.pg-card[data-page="${p.id}"]`); if (c) c.focus(); } };
    return root;
  }
  // things that need the editor on screen: heights and the outline
  function pgAfterDraw() {
    for (const t of document.querySelectorAll('.pg-title, .pg-summary')) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; }
    const body = $('.pg-body');
    if (body) pgOutline(body);
  }

  // ---- the text: typing, pasting, dropping, links, checklists, pictures
  function pgBody(body, p, now, touch) {
    body.contentEditable = 'true';
    body.setAttribute('role', 'textbox');
    body.setAttribute('aria-multiline', 'true');
    body.setAttribute('aria-label', 'Page text');
    body.dataset.placeholder = 'Start writing, press / for blocks, or paste from Google Docs, Word or Markdown…';
    body.innerHTML = sanitize(p.html, { pages: true });
    pgHydrate(body);
    codeUpgrade(body);
    let warned = false;
    body.addEventListener('input', () => {
      // Enter on a ticked line starts an unticked one
      for (const li of body.querySelectorAll('li[data-check="1"]')) if (!li.textContent.trim()) li.dataset.check = '0';
      const html = pgHtml(body);
      now().html = html;
      if (html.length > PG.HTML_MAX && !warned) { warned = true; toast('This page is very long and typing may slow down. Consider splitting it into pages inside this one.'); }
      touch();
      clearTimeout(pgUI.outT);
      pgUI.outT = setTimeout(() => { if (body.isConnected) pgOutline(body); }, PAGE_OUT_MS);
    });
    const put = async (files) => { // the caret may move while a picture is saved: rtApply puts it back
      const names = await pgKeepPictures(files);
      if (!names.length || !body.isConnected) return;
      rtApply(body, 'insertHTML', names.map((n) => `<img data-file="${n}">`).join('') + '<p><br></p>');
      pgHydrate(body);
    };
    body.pgPut = put;
    body.addEventListener('paste', (e) => {
      e.preventDefault();
      const c = e.clipboardData, html = c.getData('text/html'), text = c.getData('text/plain');
      const files = [...c.files].filter((x) => x.type.startsWith('image/'));
      if (files.length && !text.trim()) return put(files);
      const clean = html ? pgPasteHtml(html) : '';
      if (clean) { document.execCommand('insertHTML', false, clean); pgHydrate(body); } else document.execCommand('insertText', false, text);
    });
    // moving text about inside the page is the browser's own; what comes from outside is cleaned as a paste is
    let mine = false;
    body.addEventListener('dragstart', () => { mine = true; });
    body.addEventListener('dragend', () => { mine = false; });
    body.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
    body.addEventListener('drop', (e) => {
      if (mine) { mine = false; return; }
      e.preventDefault(); e.stopPropagation();
      const at = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
      if (at && body.contains(at.startContainer)) { rtBody = body; rtRange = at; }
      if (hasFiles(e)) return put([...e.dataTransfer.files]);
      const html = e.dataTransfer.getData('text/html'), clean = html ? pgPasteHtml(html) : '';
      const text = e.dataTransfer.getData('text/plain');
      if (clean) { rtApply(body, 'insertHTML', clean); pgHydrate(body); } else if (text) rtApply(body, 'insertText', text);
    });
    body.addEventListener('click', (e) => {
      const t = e.target;
      for (const x of body.querySelectorAll('img.sel')) x.classList.remove('sel');
      pgUI.img = null;
      if (t.tagName === 'IMG') { t.classList.add('sel'); pgUI.img = t; return; }
      const li = t.closest && t.closest('li[data-check]');
      if (li && e.clientX < li.getBoundingClientRect().left + 24 && t === li) return pgTick(li, body);
      const a = t.closest && t.closest('a[href]');
      if (!a) return;
      e.preventDefault();
      const page = PG.linkId(a.getAttribute('href'));
      if (page) { if (!pgOpen(page)) toast('That page has been deleted.'); return; }
      if (followItemLink(a)) return;
      if (!(e.ctrlKey || e.metaKey)) return toast('Ctrl + click opens the link.');
      const url = safeLink(a.getAttribute('href'));
      if (url && api) api.openExternal(url).catch(() => toast('Could not open the link.'));
    });
    body.addEventListener('keydown', (e) => {
      const li = pgAt(body, 'li[data-check]');
      if (li && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); return pgTick(li, body); } // Ctrl + Enter ticks the line
    });
    body.addEventListener('contextmenu', (e) => {
      const t = e.target;
      if (t.tagName === 'IMG') { e.preventDefault(); pgUI.img = t; return showMenu(e.clientX, e.clientY, pgPicRows(body, now)); }
    });
  }
  // the element around the caret that matches, inside this text
  function pgAt(body, sel) {
    const s = document.getSelection();
    const r = s && s.rangeCount && body.contains(s.anchorNode) ? s.getRangeAt(0) : rtBody === body ? rtRange : null;
    const n = r && (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement);
    const hit = n && n.closest(sel);
    return hit && body.contains(hit) ? hit : null;
  }
  const pgChanged = (body) => body.dispatchEvent(new Event('input'));
  function pgTick(li, body) { li.dataset.check = li.dataset.check === '1' ? '0' : '1'; pgChanged(body); }

  // ---- the toolbar
  function pgTools(body, now) {
    const bar = el('div', 'rt-bar doc-tools pg-tools');
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Text formatting');
    bar.append(...rtControls(() => body), dictateButton(() => body));
    const tool = (label, tip, fn) => {
      const b = el('button', 'rt-btn', label);
      b.type = 'button';
      b.title = tip;
      b.setAttribute('aria-label', tip);
      b.onmousedown = (e) => e.preventDefault(); // keep the text selection
      b.onclick = () => { const r = b.getBoundingClientRect(); fn(r.left, r.bottom + 4); };
      bar.append(b);
    };
    tool('☑ Checklist', 'Checklist (Ctrl + Enter ticks a line)', () => pgChecklist(body));
    tool('Picture ▾', 'Add a picture, or change the one that is selected', (x, y) => showMenu(x, y, pgPicRows(body, now)));
    tool('Callout ▾', 'A box for a tip, a note or a warning; or change the one you are in', (x, y) => showMenu(x, y, paperCalloutRows(body)));
    tool('Link', 'Turn the selected text into a web link', () => askName({ heading: 'Add a link', stay: true, name: '', maxLength: 500, placeholder: 'https://…', onSave: (text) => {
      const url = safeLink(text);
      if (!url) return toast('That doesn’t look like a web address.');
      if (rtBody === body && rtRange && !rtRange.collapsed) rtApply(body, 'createLink', url); else rtApply(body, 'insertHTML', `<a href="${escH(url)}">${escH(url)}</a>&nbsp;`);
    } }));
    tool('Link a page', 'Link to another page of this project', (x, y) => pgLinkPage(body, now(), x, y));
    tool('Unlink', 'Remove the link from the selected text', () => rtApply(body, 'unlink', null));
    tool('—', 'Dividing line', () => rtApply(body, 'insertHorizontalRule', null));
    tool('Clear', 'Take the formatting off the selected text', () => rtApply(body, 'removeFormat', null));
    return bar;
  }
  function pgChecklist(body) {
    const li = pgAt(body, 'li');
    if (li) { // a list already: its lines gain boxes, or lose them
      const on = li.hasAttribute('data-check');
      for (const x of li.parentElement.children) if (x.tagName === 'LI') { if (on) x.removeAttribute('data-check'); else x.dataset.check = '0'; }
      return pgChanged(body);
    }
    rtApply(body, 'insertUnorderedList', null);
    const made = pgAt(body, 'li');
    if (made) { for (const x of made.parentElement.children) if (x.tagName === 'LI') x.dataset.check = '0'; pgChanged(body); }
  }
  function pgPicRows(body, now) {
    const img = pgUI.img && body.contains(pgUI.img) ? pgUI.img : null;
    const size = (v) => { if (v) img.dataset.size = v; else delete img.dataset.size; pgChanged(body); };
    const is = (v) => ((img.dataset.size || '') === v ? '✓ ' : '   ');
    return [{ label: 'Add pictures…', fn: () => pgPick((files) => body.pgPut(files), true) }, ...(img ? [null,
      { label: `${is('s')}Small`, fn: () => size('s') }, { label: `${is('m')}Medium`, fn: () => size('m') }, { label: `${is('')}Full width`, fn: () => size('') },
      { label: 'Describe it (for screen readers)…', fn: () => askName({ heading: 'What does the picture show?', stay: true, name: img.alt || '', maxLength: 300, allowEmpty: true, placeholder: 'A short description', onSave: (t) => { img.alt = t.trim(); pgChanged(body); } }) },
      { label: 'Use as the banner', fn: () => { const before = snapshot(); now().banner = img.dataset.file; save(); render(); undoable('Changed the banner', before); } },
      { label: 'Remove the picture', danger: true, fn: () => { img.remove(); pgUI.img = null; pgChanged(body); } }] : [{ label: 'Click a picture to change its size', disabled: true, fn() {} }])];
  }
  function pgLinkPage(body, p, x, y) {
    askName({ heading: 'Link to a page', stay: true, name: '', maxLength: 80, placeholder: 'Part of its title', onSave: (text) => {
      const q = text.trim().toLowerCase();
      const found = vPages().filter((o) => o.ws === p.ws && o.id !== p.id && !pvItemHidden(o) && (o.title || 'Untitled page').toLowerCase().includes(q)).slice(0, LINK_CHOICES);
      if (!found.length) return toast('No page here has that in its title.');
      const put = (o) => rtApply(body, 'insertHTML', `<a href="${PG.linkHref(o.id)}">${escH(o.title || 'Untitled page')}</a>&nbsp;`);
      if (found.length === 1) return put(found[0]);
      showMenu(x, y, found.map((o) => ({ label: (o.title || 'Untitled page').slice(0, 60), fn: () => put(o) })));
    } });
  }

  // ---- beside the page: outline, cards, pages inside, linked from
  function pgOutline(body) {
    const box = $('.pg-outline'), count = $('.pg-count');
    const words = PG.countWords(body.innerText), mins = $('.pg-mins');
    if (count) count.textContent = plural(words, 'word');
    if (mins) mins.textContent = paperTime(words);
    if (!box) return;
    const heads = paperHeads(body);
    box.replaceChildren(...heads.map((h) => {
      const b = el('button', `pg-out ${h.tagName.toLowerCase()}`, h.textContent.trim().slice(0, 80));
      b.onclick = () => h.scrollIntoView({ block: 'start', behavior: document.body.classList.contains('calm') ? 'auto' : 'smooth' });
      return b;
    }));
    if (!heads.length) box.append(el('div', 'set-hint', 'Headings in the text are listed here.'));
  }
  function pgSide(side, w, p, now, touch, body) {
    const part = (name, ...kids) => { const s = el('section', 'pg-part'); s.append(el('h3', null, name), ...kids); side.append(s); };
    part('On this page', el('div', 'pg-outline'));
    part('Bookmarks', el('div', 'pg-marks'));
    side.lastElementChild.hidden = true;
    const cards = el('div', 'pg-cards');
    for (const id of p.cards) {
      const ev = byId(id);
      if (!ev || pvGoneEv(ev)) continue;
      const row = el('div', 'pg-link');
      const o = ev.start ? occOf(ev) : bare(ev);
      const t = tick(o);
      t.style.color = colorOf(ev);
      const b = el('button', 'name' + (isDoneEv(ev, '') ? ' done' : ''), evT(ev));
      b.onclick = () => openEditor(o);
      const x = el('button', 'icon-btn', '✕');
      x.title = 'Unlink (the card stays on its board)';
      x.setAttribute('aria-label', x.title);
      x.onclick = () => { const before = snapshot(); now().cards = now().cards.filter((c) => c !== id); touch(); render(); undoable('Unlinked the card', before); };
      row.append(t, b, x);
      cards.append(row);
    }
    const link = el('button', 'pr-more', '+ Link a card');
    link.onclick = () => {
      const r = link.getBoundingClientRect();
      askName({ heading: 'Link a card', name: '', maxLength: 80, placeholder: 'Part of its title', onSave: (text) => {
        const q = text.trim().toLowerCase();
        const found = prRows(w).filter((c) => !now().cards.includes(c.id) && c.title.toLowerCase().includes(q)).slice(0, LINK_CHOICES);
        if (!found.length) return toast('No other card in this project has that in its title.');
        if (now().cards.length >= PG.CARDS_MAX) return toast(`A page links ${PG.CARDS_MAX} cards at most.`);
        const put = (c) => { now().cards = [...now().cards, c.id]; touch(); render(); };
        if (found.length === 1) return put(found[0]);
        showMenu(r.left, r.bottom, found.map((c) => ({ label: c.title.slice(0, 60), key: c.list, fn: () => put(c) })));
      } });
    };
    const make = el('button', 'pr-more', '+ New card from this page');
    make.title = 'Uses the selected text as its title, puts it in the first list and links it here';
    make.onmousedown = (e) => e.preventDefault(); // keep the text selection
    make.onclick = () => {
      const s = document.getSelection(), text = s && body.contains(s.anchorNode) ? String(s).replace(/\s+/g, ' ').trim().slice(0, 200) : '';
      const b = w.boards.find((x) => x.id === state.boardId) || w.boards[0];
      if (!b || !b.lists.length) return toast('This project needs a board with a list first.');
      askName({ heading: `New card on ${b.name}`, name: text, maxLength: 200, placeholder: 'What needs doing', onSave: (name) => { now().cards = [...now().cards, prAddCard(b, b.lists[0], name).id]; touch(); } });
    };
    part('Cards', cards, link, make);
    const list = (pages) => pages.slice(0, PR_CHUNK).map((o) => { const b = el('button', 'pg-out', pgTitle(o)); b.onclick = () => pgOpen(o.id); return b; });
    const inside = el('button', 'pr-more', '+ New page inside');
    inside.onclick = () => pgNew({ parent: p.id, column: p.column });
    part('Pages inside', ...list(PG.treeOf(vPages(), w.id).get(p.id) || []), inside);
    const from = PG.backlinks(vPages(), p.id);
    if (from.length) part('Linked from', ...list(from));
  }

  // ----- export: Markdown, or one web page with its pictures in it -----
  const pgFileName = (t) => (String(t || '').trim() || 'Untitled page').replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80);
  function pgMd(p, level = 1) {
    const h = '#'.repeat(Math.min(level, 6));
    return [`${h} ${mdLine(p.title) || 'Untitled page'}`, p.banner ? `![banner](doc-media/${p.banner})` : '', mdLine(p.summary) ? `> ${mdLine(p.summary)}` : '', htmlToMd(p.html, { pages: true, level })].filter(Boolean).join('\n\n') + '\n';
  }
  const pgExportMd = (p) => exportText(`${pgFileName(p.title)}.md`, () => pgMd(p));
  // every page of a project in tree order, deeper pages under smaller headings
  function pgProjectMd(w, level = 1) {
    const tree = PG.treeOf(vPages().filter((p) => !pvItemHidden(p) && !pvItemHidden(p, 'body')), w.id), out = [], seen = new Set();
    const walk = (k, d) => { for (const p of tree.get(k) || []) { seen.add(p.id); out.push(pgMd(p, d)); walk(p.id, d + 1); } };
    walk('', level);
    for (const list of tree.values()) for (const p of list) if (!seen.has(p.id)) out.push(pgMd(p, level)); // the page above it is hidden now
    return out.join('\n');
  }
  const pgExportAll = (w) => exportText(`${pgFileName(w.name)} documentation.md`, () => pgProjectMd(w));
  async function pgExportHtml(p) {
    const t = document.createElement('template');
    t.innerHTML = sanitize(p.html, { pages: true });
    const data = async (file) => {
      const r = await fetch(api.docMediaUrl(file));
      if (!r.ok) throw new Error('missing');
      const blob = await r.blob();
      return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
    };
    let lost = 0, cover = '';
    if (api) {
      for (const im of t.content.querySelectorAll('img[data-file]')) { try { im.src = await data(im.dataset.file); } catch { lost++; im.remove(); } }
      if (p.banner) { try { cover = `<img alt="" src="${await data(p.banner)}">`; } catch { lost++; } }
    }
    await exportText(`${pgFileName(p.title)}.html`, () => paperFile({ title: p.title || 'Untitled page', line: p.summary, icon: Paper.cleanIcon(p.icon), cover: cover || paperCoverFile(p), html: t.innerHTML }));
    if (lost) toast(`${plural(lost, 'picture')} could not be found and ${lost === 1 ? 'is' : 'are'} not in the file.`);
  }
