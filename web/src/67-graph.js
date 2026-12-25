  // ---------- graph view (2.8c item 13): Library › Graph ----------
  // Dots for Library items that link to each other (the #lib: links in documents), and since 3.7.0
  // squares for project pages (#page: links, and a dashed line to the page one is inside of), lines for the
  // links. Laid out once by web/graph.js, in slices so the page never freezes, then drawn still.
  // Press a dot (or Tab to it and press Enter) to open the item.
  const GR_W = 1000, GR_H = 700; // the drawing's own units; it scales to the space it has
  const GR_SLICE_MS = 30; // work per slice before the page gets a turn
  const grUI = { q: '', shelf: '', run: 0, cache: new Map() };
  const GR_CACHE_MAX = 8;

  function renderGraph() {
    const wrap = el('div', 'gr-wrap');
    const bar = el('div', 'lib-bar');
    const find = el('input', 'plain-input lib-search');
    find.type = 'search'; find.placeholder = 'Filter by title'; find.value = grUI.q; find.setAttribute('aria-label', 'Filter the graph by title');
    const shelf = el('select', 'lib-sort'); shelf.setAttribute('aria-label', 'What to show: everything, one shelf, or the pages of one project');
    shelf.append(new Option('Everything', ''));
    const shelves = document.createElement('optgroup'), projects = document.createElement('optgroup'); shelves.label = 'Shelves'; projects.label = 'Project pages';
    for (const s of allShelves()) if (!pvGoneShelf(s)) shelves.append(new Option(s, `s:${s}`));
    for (const w of state.workspaces) if (grPages().some((p) => p.ws === w.id)) projects.append(new Option(w.name, `w:${w.id}`));
    shelf.append(...[shelves, projects].filter((n) => n.children.length));
    shelf.value = grUI.shelf;
    const note = el('span', 'set-hint gr-note');
    note.setAttribute('aria-live', 'polite');
    bar.append(find, shelf, note);
    const stage = el('div', 'gr-stage');
    wrap.append(bar, stage);
    let t;
    find.oninput = () => { clearTimeout(t); t = setTimeout(() => { grUI.q = find.value.trim(); grDraw(stage, note); }, 250); };
    shelf.onchange = () => { grUI.shelf = shelf.value; grDraw(stage, note); };
    setTimeout(() => grDraw(stage, note), 0);
    return wrap;
  }

  const grPages = () => vPages().filter((p) => !pvItemHidden(p) && !pvItemHidden(p, 'body') && !pvGonePage(p));
  const grColour = (doc) => { const c = Paper.COVERS.find((x) => x[0] === Paper.coverOf(doc)); return c ? c[3][c[0] === 'sky' ? 0 : 2] : { cat: '#2f5fb0', sunflower: '#efaa28', river: '#e2a08c', meadow: '#7fb84a', harbour: '#274f9c', lavender: '#8a63c4', autumn: '#d8702a', wave: '#2c9ba0' }[doc.cover] || 'var(--accent)'; };
  async function grDraw(stage, note) {
    const run = ++grUI.run;
    const g = Graph.build(vLibItems(), { shelf: grUI.shelf.startsWith('s:') ? grUI.shelf.slice(2) : '', ws: grUI.shelf.startsWith('w:') ? grUI.shelf.slice(2) : '', q: grUI.q, pages: grPages() });
    const key = g.nodes.map((n) => n.id).join(',') + '|' + g.edges.map((e) => e.join('-')).join(',');
    stage.replaceChildren();
    if (!g.nodes.length) {
      note.textContent = '';
      stage.append(el('p', 'gr-empty', grUI.q || grUI.shelf ? 'No linked items match.' : 'No links yet. In a document, select some text and use Link to an item; linked items appear here. Project pages that link to each other, or hold other pages, do too.'));
      return;
    }
    let pos = grUI.cache.get(key);
    if (!pos) {
      const st = Graph.start(g, GR_W, GR_H);
      note.textContent = `Arranging ${g.nodes.length} items…`;
      while (!st.done) {
        const t0 = performance.now();
        while (!st.done && performance.now() - t0 < GR_SLICE_MS) Graph.run(st, 1);
        await new Promise((r) => setTimeout(r, 0));
        if (run !== grUI.run || !stage.isConnected) return; // a newer filter, or the page changed
      }
      pos = Graph.positions(st);
      grUI.cache.set(key, pos);
      if (grUI.cache.size > GR_CACHE_MAX) grUI.cache.delete(grUI.cache.keys().next().value);
    }
    note.textContent = `${plural(g.nodes.length, 'linked item')}, ${plural(g.edges.length, 'link')}${g.nodes.some((n) => n.page) ? ` · squares are pages${g.under.size ? ', dashed: inside another' : ''}` : ''}${g.alone ? ` · ${g.alone} with no links not shown` : ''}${g.capped ? ` · the ${Graph.MAX_NODES} most linked are shown` : ''}`;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `-60 -30 ${GR_W + 120} ${GR_H + 80}`); // room for a square and its name at the very edge
    svg.setAttribute('class', 'gr-svg');
    svg.setAttribute('role', 'group');
    svg.setAttribute('aria-label', `Graph of ${g.nodes.length} linked items and pages`);
    const lines = document.createElementNS(NS, 'g');
    lines.setAttribute('class', 'gr-lines');
    lines.setAttribute('aria-hidden', 'true');
    for (const [k, [a, b]] of g.edges.entries()) {
      const l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', pos[a].x); l.setAttribute('y1', pos[a].y); l.setAttribute('x2', pos[b].x); l.setAttribute('y2', pos[b].y);
      if (g.under.has(k)) l.setAttribute('class', 'under');
      lines.append(l);
    }
    svg.append(lines);
    // dots in title order, so Tab goes through them alphabetically
    const order = g.nodes.map((n, i) => i).sort((x, y) => g.nodes[x].title.localeCompare(g.nodes[y].title));
    const maxDeg = Math.max(...g.nodes.map((n) => n.degree));
    for (const i of order) {
      const n = g.nodes[i];
      const a = document.createElementNS(NS, 'g');
      a.setAttribute('class', 'gr-node');
      a.setAttribute('tabindex', '0');
      a.setAttribute('role', 'link');
      a.setAttribute('aria-label', `${n.title}, ${plural(n.degree, 'link')}`);
      a.dataset.id = n.id;
      const r = 7 + 12 * Math.sqrt(n.degree / maxDeg);
      const doc = n.page ? pageById(n.page) : libItem(n.id), c = document.createElementNS(NS, n.page ? 'rect' : 'circle');
      if (n.page) { for (const [key, v] of [['x', pos[i].x - r], ['y', pos[i].y - r], ['width', r * 2], ['height', r * 2], ['rx', r * 0.42]]) c.setAttribute(key, v.toFixed(1)); a.dataset.page = n.page; } else { c.setAttribute('cx', pos[i].x); c.setAttribute('cy', pos[i].y); c.setAttribute('r', r.toFixed(1)); }
      if (doc) c.style.fill = grColour(doc);
      const tip = document.createElementNS(NS, 'title'); tip.textContent = n.title;
      const label = document.createElementNS(NS, 'text');
      label.setAttribute('x', pos[i].x); label.setAttribute('y', (pos[i].y + r + 13).toFixed(1));
      label.textContent = n.title.length > 28 ? n.title.slice(0, 27) + '…' : n.title;
      a.append(c, tip, label);
      const face = doc && Paper.cleanIcon(doc.icon);
      if (face) { const f = document.createElementNS(NS, 'text'); f.setAttribute('class', 'gr-face'); f.setAttribute('x', pos[i].x); f.setAttribute('y', (pos[i].y + r * 0.42).toFixed(1)); f.style.fontSize = `${(r * 1.2).toFixed(1)}px`; f.textContent = face; c.after(f); }
      const mine = g.edges.flatMap((e, k) => (e.includes(i) ? [k] : []));
      const light = (on) => { svg.classList.toggle('near', on); mine.forEach((k) => lines.children[k].classList.toggle('on', on)); };
      a.addEventListener('pointerenter', () => light(true)); a.addEventListener('pointerleave', () => light(false)); a.addEventListener('focus', () => light(true)); a.addEventListener('blur', () => light(false));
      const open = () => { if (n.page) { pgOpen(n.page); return; } libUI.tab = 'shelves'; libUI.open = n.id; renderLibrary(); };
      a.addEventListener('click', open);
      a.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      svg.append(a);
    }
    stage.append(svg);
  }
  window.heliumDiagnostics.graph = () => ({ nodes: document.querySelectorAll('.gr-node').length, pages: document.querySelectorAll('.gr-node[data-page]').length, under: document.querySelectorAll('.gr-lines .under').length, lines: document.querySelectorAll('.gr-lines line').length, note: (document.querySelector('.gr-note') || {}).textContent || '' });
