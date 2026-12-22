  // ---------- graph view (2.8c item 13): Library › Graph ----------
  // Dots for Library items that link to each other (the #lib: links in documents), lines for the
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
    const shelf = el('select', 'lib-sort'); shelf.setAttribute('aria-label', 'Shelf');
    shelf.append(new Option('All shelves', ''));
    for (const s of allShelves()) if (!pvGoneShelf(s)) shelf.append(new Option(s, s));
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

  async function grDraw(stage, note) {
    const run = ++grUI.run;
    const g = Graph.build(vLibItems(), { shelf: grUI.shelf, q: grUI.q });
    const key = g.nodes.map((n) => n.id).join(',') + '|' + g.edges.map((e) => e.join('-')).join(',');
    stage.replaceChildren();
    if (!g.nodes.length) {
      note.textContent = '';
      stage.append(el('p', 'gr-empty', grUI.q || grUI.shelf ? 'No linked items match.' : 'No links yet. In a document, select some text and use Link to an item; linked items appear here.'));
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
    note.textContent = `${plural(g.nodes.length, 'linked item')}, ${plural(g.edges.length, 'link')}${g.alone ? ` · ${g.alone} with no links not shown` : ''}${g.capped ? ` · the ${Graph.MAX_NODES} most linked are shown` : ''}`;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${GR_W} ${GR_H}`);
    svg.setAttribute('class', 'gr-svg');
    svg.setAttribute('role', 'group');
    svg.setAttribute('aria-label', `Graph of ${g.nodes.length} linked Library items`);
    const lines = document.createElementNS(NS, 'g');
    lines.setAttribute('class', 'gr-lines');
    lines.setAttribute('aria-hidden', 'true');
    for (const [a, b] of g.edges) {
      const l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', pos[a].x); l.setAttribute('y1', pos[a].y); l.setAttribute('x2', pos[b].x); l.setAttribute('y2', pos[b].y);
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
      const r = 5 + 9 * Math.sqrt(n.degree / maxDeg);
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', pos[i].x); c.setAttribute('cy', pos[i].y); c.setAttribute('r', r.toFixed(1));
      const tip = document.createElementNS(NS, 'title'); tip.textContent = n.title;
      const label = document.createElementNS(NS, 'text');
      label.setAttribute('x', pos[i].x); label.setAttribute('y', (pos[i].y + r + 13).toFixed(1));
      label.textContent = n.title.length > 28 ? n.title.slice(0, 27) + '…' : n.title;
      a.append(c, tip, label);
      const open = () => { libUI.tab = 'shelves'; libUI.open = n.id; renderLibrary(); };
      a.addEventListener('click', open);
      a.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      svg.append(a);
    }
    stage.append(svg);
  }
  window.heliumDiagnostics.graph = () => ({ nodes: document.querySelectorAll('.gr-node').length, lines: document.querySelectorAll('.gr-lines line').length, note: (document.querySelector('.gr-note') || {}).textContent || '' });
