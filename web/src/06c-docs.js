  // ---------- Projects › Documentation: page cards in columns, and the page tree ----------
  // Pages are arranged twice: as cards in columns you name (like Trello), and as a tree in the
  // side bar (what is inside what). Moving one does not disturb the other.
  // pgUI is memory only: which page is open, the filter, and which branches are unfolded.
  const pgUI = { open: null, filter: '', openNodes: new Set(), drag: null, dragCol: null, outT: 0, img: null };
  const pageById = (id) => state.pages.find((p) => p.id === id) || null;
  const pgTitle = (p) => pvItem(p, p.title || 'Untitled page');
  // the pages that link a card. Kept until the next change to the data.
  const pgOfCard = (id) => cached(`pgcards:${PV.on}`, () => {
    const m = new Map();
    for (const p of vPages()) for (const c of p.cards) { if (m.has(c)) m.get(c).push(p); else m.set(c, [p]); }
    return m;
  }).get(id) || [];

  function pgOpen(id) {
    const p = pageById(id);
    if (!p) return false;
    if (pvItemHidden(p) || pvItemHidden(p, 'body') || pvGonePage(p)) { toast('That is hidden while Private is on.', undefined, { safe: true }); return true; }
    pgLeave();
    state.projectId = p.ws;
    state.projTab = 'docs';
    pgUI.open = id;
    for (const up of PG.pathOf(state.pages, id)) pgUI.openNodes.add(up.id);
    if (state.mode !== 'boards') setMode('boards');
    else { save({ quiet: true }); render({ resetScroll: true }); }
    return true;
  }
  // opts: { column, parent, tpl { title, html }, cards }. Opens the new page with its title ready to type.
  function pgNew(opts = {}) {
    const w = prNow();
    if (!w) return newWorkspace();
    const now = new Date().toISOString(), cols = prColumns(w);
    const tpl = opts.tpl || null;
    const parent = opts.parent && pageById(opts.parent) ? opts.parent : null;
    const column = cols.some((c) => c.id === opts.column) ? opts.column : cols[0].id;
    const last = (list, k) => list.reduce((m, p) => Math.max(m, p[k] + 1), 0);
    const p = { id: uid(), ws: w.id, parent, pos: last(state.pages.filter((x) => x.ws === w.id && x.parent === parent), 'pos'), column, order: last(PG.inColumn(state.pages, w.id, column), 'order'),
      title: tpl ? tpl.title || '' : '', summary: '', banner: null, html: tpl ? sanitize(tpl.html, { pages: true }) : '', cards: opts.cards || [], created: now, updated: now };
    state.pages.push(p);
    save();
    pgOpen(p.id);
    const t = $('.pg-title');
    if (t) t.focus();
    return p;
  }
  const PAGE_TEMPLATES = [
    { name: 'Game design document', title: 'Game design document', html: '<h2>The game in one sentence</h2><p><br></p><h2>Pillars</h2><ul><li><br></li><li><br></li><li><br></li></ul><h2>Core loop</h2><p><br></p><h2>Systems</h2><table><tbody><tr><th>System</th><th>What the player feels</th><th>State</th></tr><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table><h2>What it is not</h2><ul><li><br></li></ul>' },
    { name: 'Feature or system spec', title: 'Spec: ', html: '<h2>Why</h2><p><br></p><h2>What it does</h2><p><br></p><h2>Done when</h2><ul><li data-check="0"><br></li><li data-check="0"><br></li></ul><h2>States and edge cases</h2><ul><li><br></li></ul><h2>Numbers to tune</h2><table><tbody><tr><th>Value</th><th>Start at</th><th>Why</th></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table><h2>Open questions</h2><ul><li><br></li></ul>' },
    { name: 'Devlog entry', title: 'Devlog', html: '<h2>What changed</h2><ul><li><br></li></ul><h2>What broke, and why</h2><p><br></p><h2>Next</h2><ul><li data-check="0"><br></li></ul>' },
    { name: 'Decision record', title: 'Decision: ', html: '<h2>Context</h2><p><br></p><h2>Decision</h2><p><br></p><h2>Alternatives considered</h2><ul><li><br></li></ul><h2>Consequences</h2><p><br></p>' },
    { name: 'Bug report', title: 'Bug: ', html: '<h2>What happens</h2><p><br></p><h2>What should happen</h2><p><br></p><h2>Steps</h2><ol><li><br></li></ol><h2>Where and how often</h2><p><br></p><h2>Cause and fix</h2><p><br></p>' },
  ];
  function pgTemplateMenu(x, y, opts = {}) {
    const mine = libTemplates();
    const use = (t) => pgNew({ ...opts, tpl: { title: t.title === undefined ? t.name : t.title, html: t.html } });
    showMenu(x, y, [{ label: 'Blank page', fn: () => pgNew(opts) }, null, ...PAGE_TEMPLATES.map((t) => ({ label: t.name, fn: () => use(t) })),
      { label: 'Meeting notes', fn: () => use(BUILT_IN_TEMPLATES[0]) }, mine.length ? null : false, ...mine.map((t) => ({ label: t.name, key: 'yours', fn: () => use(t) }))]);
  }

  // ----- changes, all undoable -----
  function pgSet(pages, msg) {
    const before = snapshot();
    state.pages = pages;
    save();
    render();
    if (msg) undoable(msg, before);
  }
  const pgLabel = (p) => `“${pvItemHidden(p) ? 'a page' : p.title || 'Untitled page'}”`;
  function pgDelete(p, branch) {
    const n = PG.withChildren(state.pages, p.id).size - 1;
    const next = branch ? PG.removeTree(state.pages, p.id) : PG.removePage(state.pages, p.id);
    if (!next.some((x) => x.id === pgUI.open)) { pgLeave(); pgUI.open = null; }
    pgSet(next, `Deleted ${pgLabel(p)}${branch && n ? ` and ${plural(n, 'page')} inside it` : n ? '; the pages inside it moved up' : ''}`);
  }
  function pgCopy(p) {
    const now = new Date().toISOString();
    const copy = { ...JSON.parse(JSON.stringify(p)), id: uid(), title: `${p.title || 'Untitled page'} (copy)`.slice(0, PG.TITLE_MAX), created: now, updated: now };
    let pages = [...state.pages, copy];
    const after = (list) => { const i = list.findIndex((x) => x.id === p.id); return list[i + 1] ? list[i + 1].id : null; };
    pages = PG.toColumn(pages, copy.id, p.column, after(PG.inColumn(state.pages, p.ws, p.column)));
    pages = PG.nest(pages, copy.id, p.parent, after(PG.treeOf(state.pages, p.ws).get(p.parent || '') || [])) || pages;
    pgSet(pages, `Copied ${pgLabel(p)}`);
  }
  // one step up or down in its column, or into the next column (the keyboard's way to drag)
  function pgStep(p, dx, dy) {
    const w = state.workspaces.find((x) => x.id === p.ws);
    const cols = prColumns(w), ci = cols.findIndex((c) => c.id === p.column);
    if (dx) {
      const to = cols[ci + dx];
      if (!to) return;
      pgSet(PG.toColumn(state.pages, p.id, to.id, null));
    } else {
      const list = PG.inColumn(state.pages, p.ws, p.column), i = list.findIndex((x) => x.id === p.id), j = i + dy;
      if (j < 0 || j >= list.length) return;
      const next = dy < 0 ? list[j].id : list[j + 1] ? list[j + 1].id : null;
      pgSet(PG.toColumn(state.pages, p.id, p.column, next));
    }
    const n = $(`.pg-card[data-page="${p.id}"]`);
    if (n) { n.focus(); n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  function pgStepTree(p, d) {
    const list = PG.treeOf(state.pages, p.ws).get(p.parent || '') || [], i = list.findIndex((x) => x.id === p.id), j = i + d;
    if (j < 0 || j >= list.length) return;
    const pages = PG.nest(state.pages, p.id, p.parent, d < 0 ? list[j].id : list[j + 1] ? list[j + 1].id : null);
    if (pages) pgSet(pages);
  }
  function pgMoveUnder(p, x, y) {
    askName({ heading: 'Move under which page?', name: '', maxLength: 80, placeholder: 'Part of its title, or leave empty for the top', allowEmpty: true, onSave: (text) => {
      const q = text.trim().toLowerCase();
      if (!q) return pgNestTo(p, null);
      const inside = PG.withChildren(state.pages, p.id);
      const found = vPages().filter((o) => o.ws === p.ws && !inside.has(o.id) && !pvItemHidden(o) && (o.title || 'Untitled page').toLowerCase().includes(q)).slice(0, LINK_CHOICES);
      if (!found.length) return toast('No page here has that in its title.');
      if (found.length === 1) return pgNestTo(p, found[0].id);
      showMenu(x, y, found.map((o) => ({ label: (o.title || 'Untitled page').slice(0, 60), fn: () => pgNestTo(p, o.id) })));
    } });
  }
  function pgNestTo(p, parent, before) {
    const pages = PG.nest(state.pages, p.id, parent, before || null);
    if (!pages) return toast('A page cannot go inside itself.');
    if (parent) pgUI.openNodes.add(parent);
    pgSet(pages, `Moved ${pgLabel(p)}`);
  }
  function pgMenu(p, x, y) {
    const w = state.workspaces.find((o) => o.id === p.ws);
    const hidden = pvItemHidden(p), kids = PG.withChildren(state.pages, p.id).size - 1;
    showMenu(x, y, [
      { label: 'Open', key: 'Enter', fn: () => pgOpen(p.id) },
      { label: 'New page inside this one', fn: () => pgNew({ parent: p.id, column: p.column }) },
      { label: 'Duplicate', fn: () => pgCopy(p) }, null,
      ...prColumns(w).filter((c) => c.id !== p.column).slice(0, 8).map((c) => ({ label: `Move to ${c.name}`, fn: () => pgSet(PG.toColumn(state.pages, p.id, c.id, null)) })), null,
      { label: 'Move under another page…', fn: () => pgMoveUnder(p, x, y) },
      { label: 'Move up in the tree', fn: () => pgStepTree(p, -1) }, { label: 'Move down in the tree', fn: () => pgStepTree(p, 1) }, null,
      !hidden && { label: 'Share…', fn: () => pgShare(p) },
      !hidden && { label: 'Export as Markdown (.md)', fn: () => pgExportMd(p) },
      !hidden && { label: 'Make a Word document of it', fn: () => ofFromHtml(pgTitle(p), p.html, { pages: true }) },
      !hidden && { label: 'Export as a web page (.html)', fn: () => pgExportHtml(p) },
      !hidden && { label: 'Save as a template…', fn: () => saveAsTemplate(p) },
      pvSensitiveRow([p], render), pvHideRow(p.id, render, 'this page'), boxRow(p.id), null,
      { label: kids ? 'Delete (pages inside it move up)' : 'Delete', key: 'Del', danger: true, fn: () => pgDelete(p, false) },
      kids > 0 && { label: `Delete with the ${plural(kids, 'page')} inside it`, danger: true, fn: () => pgDelete(p, true) }]);
  }

  // ----- the columns -----
  function pgSection(w) {
    const open = pgUI.open && pageById(pgUI.open);
    if (open && open.ws === w.id && !pvItemHidden(open) && !pvItemHidden(open, 'body') && !pvGonePage(open)) return pgEditor(w, open);
    pgUI.open = null;
    const root = el('div', 'pg-main');
    const bar = el('div', 'pr-tools');
    const add = el('button', 'btn primary', '+ Page');
    add.title = 'New page (N)';
    add.onclick = () => pgNew();
    const from = el('button', 'btn', 'From a template ▾');
    from.setAttribute('aria-haspopup', 'menu');
    from.onclick = () => { const r = from.getBoundingClientRect(); pgTemplateMenu(r.left, r.bottom + 4); };
    const find = el('input', 'plain-input pr-find');
    find.id = 'pg-filter';
    find.type = 'search';
    find.placeholder = 'Filter pages…';
    find.setAttribute('aria-label', 'Filter pages by their title, description or text');
    find.value = pgUI.filter;
    find.oninput = () => { pgUI.filter = find.value; renderBoards(); };
    const all = vPages().filter((p) => p.ws === w.id);
    const words = pgUI.filter.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = words.length ? all.filter((p) => { const t = pvItemHidden(p) ? '' : `${p.title} ${p.summary} ${pvItemHidden(p, 'body') ? '' : pvPlain(p)}`.toLowerCase(); return words.every((x) => t.includes(x)); }) : all;
    const exp = el('button', 'btn ghost', 'Export all (.md)');
    exp.title = 'Every page of this project in one Markdown file, in tree order';
    exp.disabled = !all.length;
    exp.onclick = () => pgExportAll(w);
    bar.append(add, from, find, el('span', 'set-hint', words.length ? `${shown.length} of ${plural(all.length, 'page')}` : plural(all.length, 'page')), el('div', 'spacer'), exp);
    // columns, or all pages as large cards, the one changed last first
    const views = el('div', 'views pg-views');
    for (const [v, label] of [['columns', 'Columns'], ['gallery', 'Gallery']]) { const b = el('button', state.settings.docsView === v || (v === 'columns' && state.settings.docsView !== 'gallery') ? 'active' : '', label); b.type = 'button'; b.dataset.v = v; b.onclick = () => { state.settings.docsView = v === 'gallery' ? v : undefined; save({ quiet: true }); render(); }; views.append(b); }
    exp.before(views);
    if (state.settings.docsView === 'gallery' && all.length) { root.append(bar, pgGallery(w, shown, all)); return root; }
    const board = el('div', 'board pg-board');
    const by = new Map(prColumns(w).map((c) => [c.id, []]));
    for (const p of shown) if (by.has(p.column)) by.get(p.column).push(p);
    const kids = new Map();
    for (const p of all) if (p.parent) kids.set(p.parent, (kids.get(p.parent) || 0) + 1);
    for (const c of prColumns(w)) board.append(pgColumn(w, c, by.get(c.id).sort((a, b) => a.order - b.order), kids));
    if (prColumns(w).length < PG.COLUMNS_MAX) {
      const more = el('button', 'bl-new', '+ Add column');
      more.onclick = () => askName({ heading: 'New column', name: '', placeholder: 'e.g. Needs art', onSave: (n) => prColumns(w).push({ id: uid(), name: n }) });
      board.append(more);
    }
    root.append(bar);
    if (!all.length) {
      const e = el('div', 'pg-empty');
      e.append(el('b', null, `Write ${w.name} down.`), el('span', null, 'A page has a banner, a description, text, pictures, tables and checklists, and can link to the cards on your boards. Start blank or from a template.'));
      root.append(e);
    }
    root.append(board);
    return root;
  }
  function pgGallery(w, shown, all) {
    const kids = new Map(), name = new Map(prColumns(w).map((c) => [c.id, c.name])), box = el('div', 'pg-gallery'), key = `gallery:${w.id}`;
    for (const p of all) if (p.parent) kids.set(p.parent, (kids.get(p.parent) || 0) + 1);
    const list = [...shown].sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
    list.slice(0, prLimit(key)).forEach((p, i) => {
      const card = pgCard(p, kids.get(p.id)), noBody = pvItemHidden(p) || pvItemHidden(p, 'body'), meta = card.querySelector('.meta') || card.appendChild(el('div', 'meta'));
      card.classList.add('large');
      if (!i && !pgUI.filter && list.length > 2) { card.classList.add('first'); if (!noBody && !p.summary) { const t = pvPlain(p).replace(/\s+/g, ' ').trim().slice(0, 220); if (t) meta.before(el('div', 'pg-sum', t)); } }
      meta.prepend(el('span', 'pill', name.get(p.column) || ''));
      if (!noBody) meta.append(el('span', null, paperTime(PG.countWords(pvPlain(p)))));
      box.append(card);
    });
    const more = prMore(key, list.length);
    if (more) box.append(more);
    if (!list.length) box.append(el('p', 'set-hint', 'No page matches.'));
    return box;
  }
  function pgColumn(w, c, pages, kids) {
    const col = el('div', 'bl pg-col');
    col.dataset.column = c.id;
    const head = el('div', 'bl-head');
    const edit = () => askName({ heading: 'Edit column', name: c.name, onSave: (n) => { c.name = n; }, onDelete: prColumns(w).length > 1 ? () => {
      const before = snapshot(), r = PG.removeColumn(state.pages, prColumns(w), w.id, c.id);
      state.pages = r.pages;
      w.docColumns = r.columns;
      return { msg: `Deleted the column “${c.name}”${r.moved ? `; ${plural(r.moved, 'page')} moved to ${r.columns[0].name}` : ''}`, before };
    } : undefined });
    const name = el('button', 'name', c.name);
    name.title = 'Rename or delete';
    name.onclick = edit;
    head.append(name, el('span', 'count', String(pages.length)));
    head.draggable = true;
    head.ondragstart = (e) => { pgUI.dragCol = c.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'column'); col.classList.add('dragging'); };
    head.ondragend = () => { pgUI.dragCol = null; col.classList.remove('dragging'); pgClearDrop(); };
    head.oncontextmenu = (e) => {
      e.preventDefault();
      const cols = prColumns(w), i = cols.indexOf(c);
      const shift = (d) => { const before = snapshot(); w.docColumns = PG.moveColumn(cols, c.id, cols[i + d].id, d > 0); save(); render(); undoable('Moved the column', before); };
      showMenu(e.clientX, e.clientY, [{ label: 'New page here', fn: () => pgNew({ column: c.id }) }, { label: 'Rename or delete…', fn: edit }, null, { label: 'Move left', disabled: !i, fn: () => shift(-1) }, { label: 'Move right', disabled: i === cols.length - 1, fn: () => shift(1) }]);
    };
    const body = el('div', 'bl-cards');
    const key = `col:${c.id}`;
    for (const p of pages.slice(0, prLimit(key))) body.append(pgCard(p, kids.get(p.id) || 0));
    const more = prMore(key, pages.length);
    if (more) body.append(more);
    col.ondragover = (e) => { if (!pgUI.drag && (!pgUI.dragCol || pgUI.dragCol === c.id)) return; e.preventDefault(); col.classList.add('drop'); };
    col.ondragleave = (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('drop'); };
    col.ondrop = (e) => {
      if (!pgUI.drag && !pgUI.dragCol) return;
      e.preventDefault();
      if (pgUI.dragCol) {
        const from = pgUI.dragCol, r = col.getBoundingClientRect(), before = snapshot();
        pgUI.dragCol = null;
        w.docColumns = PG.moveColumn(prColumns(w), from, c.id, e.clientX > r.left + r.width / 2);
        save(); render();
        return undoable('Moved the column', before);
      }
      const id = pgUI.drag;
      pgUI.drag = null;
      const next = [...body.querySelectorAll('.pg-card:not(.dragging)')].find((n) => { const r = n.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      // dropped after the last card drawn of a long column: before the first one not drawn
      const cut = !next && pages[prLimit(key)] ? pages[prLimit(key)].id : null;
      pgSet(PG.toColumn(state.pages, id, c.id, next ? next.dataset.page : cut));
    };
    const add = el('button', 'pg-add', '+ Add a page');
    add.onclick = () => pgNew({ column: c.id });
    col.append(head, body, add);
    return col;
  }
  const pgClearDrop = () => document.querySelectorAll('.drop, .drop-in').forEach((n) => n.classList.remove('drop', 'drop-in'));
  function pgDraggable(node, id) {
    node.draggable = true;
    node.addEventListener('dragstart', (e) => { e.stopPropagation(); pgUI.drag = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'page'); node.classList.add('dragging'); });
    node.addEventListener('dragend', () => { pgUI.drag = null; node.classList.remove('dragging'); pgClearDrop(); });
  }
  function pgCard(p, kids) {
    const hidden = pvItemHidden(p), noBody = hidden || pvItemHidden(p, 'body');
    const card = el('div', 'card pg-card');
    card.dataset.page = p.id;
    card.dataset.key = `page-${p.id}`;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', pvAttr(p.title || 'Untitled page', hidden ? 'sensitive' : 'title'));
    if (p.banner && !noBody && api) { const im = el('img', 'cover'); im.src = api.docMediaUrl(p.banner); im.alt = ''; im.draggable = false; im.loading = 'lazy'; im.onerror = () => im.remove(); card.append(im); } else if (!noBody && Paper.coverOf(p)) { const art = el('div', 'cover art'); art.style.backgroundImage = coverCss(p); card.append(art); }
    const name = el('div', 'n pg-n', pgTitle(p));
    if (!hidden && Paper.cleanIcon(p.icon)) name.prepend(el('span', 'pg-face', Paper.cleanIcon(p.icon)));
    card.append(name);
    if (p.summary && !noBody) card.append(el('div', 'pg-sum', p.summary));
    const meta = el('div', 'meta');
    const say = (text, tip) => { const s = el('span', null, text); s.title = tip; meta.append(s); };
    if (kids) say(`▸ ${kids}`, `${plural(kids, 'page')} inside it`);
    const pics = noBody ? 0 : PG.filesIn({ html: p.html }).length;
    if (pics) say(`▧ ${pics}`, plural(pics, 'picture'));
    const cards = noBody ? [] : p.cards.map(byId).filter((e) => e && !pvGoneEv(e));
    if (cards.length) say(`☑ ${cards.filter((e) => isDoneEv(e, '')).length}/${cards.length}`, 'Linked cards done');
    if (p.updated) say(ago(p.updated), `Last changed ${new Date(p.updated).toLocaleString()}`);
    if (meta.children.length) card.append(meta);
    card.onclick = () => pgOpen(p.id);
    card.oncontextmenu = (e) => { e.preventDefault(); const r = card.getBoundingClientRect(); pgMenu(p, e.clientX || r.left + 20, e.clientY || r.top + 20); };
    card.onkeydown = (e) => {
      const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pgOpen(p.id); }
      else if (e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); pgDelete(p, false); }
      else if (go && e.altKey) { e.preventDefault(); e.stopPropagation(); pgStep(p, ...go); }
    };
    pgDraggable(card, p.id);
    return card;
  }
  function ago(iso) {
    const n = PG.offset(R.fmtDate(new Date(iso)), prToday());
    return Number.isFinite(n) ? (n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 30 ? `${n} days ago` : prDay(R.fmtDate(new Date(iso)))) : '';
  }

  // ----- the side bar: a row per project, and its tree while Documentation is open -----
  function pgSideRow(w) {
    const n = vPages().filter((p) => p.ws === w.id).length;
    const on = prNow() === w && state.projTab === 'docs';
    const row = el('button', 'ws-board ws-docs' + (on && !pgUI.open ? ' active' : ''));
    row.append(el('span', 'name', 'Documentation'), el('span', 'count', n || ''));
    row.onclick = () => { pgLeave(); pgUI.open = null; state.projectId = w.id; if (!w.boards.some((b) => b.id === state.boardId) && w.boards.length) state.boardId = w.boards[0].id; prSection('docs'); };
    return row;
  }
  function pgTree(w) {
    const box = el('div', 'pg-tree');
    box.setAttribute('role', 'tree');
    box.setAttribute('aria-label', `Pages of ${w.name}`);
    const tree = PG.treeOf(vPages(), w.id);
    const draw = (parent, depth) => {
      const list = tree.get(parent) || [], key = `tree:${w.id}:${parent}`;
      for (const p of list.slice(0, prLimit(key))) {
        const kids = tree.has(p.id), open = kids && pgUI.openNodes.has(p.id);
        const row = el('div', 'pg-row' + (pgUI.open === p.id ? ' active' : ''));
        row.dataset.page = p.id;
        row.dataset.key = `tree-${p.id}`;
        row.style.paddingLeft = `${8 + Math.min(depth, 8) * 14}px`;
        row.setAttribute('role', 'treeitem');
        row.setAttribute('aria-level', String(depth + 1));
        row.setAttribute('aria-selected', String(pgUI.open === p.id));
        if (kids) row.setAttribute('aria-expanded', String(open));
        row.tabIndex = 0;
        const fold = el('span', 'pg-fold', kids ? (open ? '▾' : '▸') : '');
        const flip = () => { if (open) pgUI.openNodes.delete(p.id); else pgUI.openNodes.add(p.id); renderWorkspaces(null); const again = $(`.pg-row[data-page="${p.id}"]`); if (again) again.focus(); };
        fold.onclick = (e) => { if (!kids) return; e.stopPropagation(); flip(); };
        if (!pvItemHidden(p) && Paper.cleanIcon(p.icon)) row.append(fold, el('span', 'pg-face', Paper.cleanIcon(p.icon)), el('span', 'name', pgTitle(p))); else row.append(fold, el('span', 'name', pgTitle(p)));
        row.onclick = () => pgOpen(p.id);
        row.oncontextmenu = (e) => { e.preventDefault(); const r = row.getBoundingClientRect(); pgMenu(p, e.clientX || r.left + 20, e.clientY || r.bottom); };
        row.onkeydown = (e) => {
          const rows = [...box.querySelectorAll('.pg-row')], i = rows.indexOf(row);
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pgOpen(p.id); }
          else if (e.key === 'ArrowDown' && rows[i + 1]) { e.preventDefault(); rows[i + 1].focus(); }
          else if (e.key === 'ArrowUp' && rows[i - 1]) { e.preventDefault(); rows[i - 1].focus(); }
          else if ((e.key === 'ArrowRight' && kids && !open) || (e.key === 'ArrowLeft' && open)) { e.preventDefault(); flip(); }
          else if (e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); pgDelete(p, false); }
          else return;
          e.stopPropagation();
        };
        pgDraggable(row, p.id);
        // the top quarter of a row means "before it", the rest "inside it"
        const before = (e) => { const r = row.getBoundingClientRect(); return e.clientY < r.top + r.height / 4; };
        row.ondragover = (e) => { if (!pgUI.drag || pgUI.drag === p.id) return; e.preventDefault(); row.classList.toggle('drop', before(e)); row.classList.toggle('drop-in', !before(e)); };
        row.ondragleave = () => row.classList.remove('drop', 'drop-in');
        row.ondrop = (e) => {
          const moving = pgUI.drag && pageById(pgUI.drag);
          if (!moving || moving.id === p.id) return;
          e.preventDefault(); e.stopPropagation();
          pgUI.drag = null;
          if (before(e)) pgNestTo(moving, p.parent, p.id); else pgNestTo(moving, p.id);
        };
        box.append(row);
        if (open) draw(p.id, depth + 1);
      }
      const more = prMore(key, list.length);
      if (more) box.append(more);
    };
    draw('', 0);
    return box;
  }
