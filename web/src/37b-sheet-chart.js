  // ---------- Library → Sheets: the graphs ----------
  // What a graph is drawn from and how is in plot.js (pure). Here: its place on the page, the options
  // beside it, the values under the pointer, and pictures of it. On the page it has the theme's
  // colours; as a picture (copied, saved, on a note or a card) it is always dark on white. A graph
  // without chosen cells shows the sheet's first block of numbers and grows with it.
  const CHART_CARD_MENU_MAX = 25; // cards offered by "Put on a card…"
  const CHART_H = [260, 0.46, 620], CHART_MIN_W = 380, CHART_MAX_W = 1400; // on the page: as wide as there is room; at least, share of the window's height, at most
  const CHART_PRINT = 3; // a picture has this many dots for each: 2,700 across, 300 to the inch at 9 inches
  const CHART_PAGE = { back: 'none', text: 'var(--text)', soft: 'var(--muted)', grid: 'color-mix(in srgb, var(--text) 13%, transparent)', axis: 'color-mix(in srgb, var(--text) 55%, transparent)' };
  const chartUI = { drawn: null, open: new Set(['Values', 'Look']) }; // the graph on the page, for the hover: replaced by each drawing; and which options are unfolded

  // ---- the options: [title, [[field, label, choices or kind, for which graphs]]] ----
  const CH_LINE = ['line', 'growth', 'area', 'dose', 'scatter'], CH_GROUP = ['means', 'dots', 'box', 'violin', 'paired'], CH_BAR = ['bar', 'stack', 'share', 'hbar'], CH_ROUND = ['pie', 'donut', 'radar', 'heat', 'corr'];
  const CHART_OPTS = [
    ['Values', [
      ['x', 'Bottom axis', [['', 'Automatic'], ['first', 'First column'], ['count', 'Count the rows']], (t) => !['corr', 'pca', 'survival', 'volcano', 'bland'].includes(t), 'sh-cx'],
      ['by', 'Series', [['', 'Each column'], ['rows', 'Each row']], () => true, 'sh-cby'],
      ['rep', 'Replicates (WT 1, WT 2…)', [['', 'Automatic'], ['avg', 'Average them'], ['sep', 'Keep apart']], (t) => !['pie', 'donut', 'heat', 'corr', 'pca', 'survival', 'volcano', 'bland', 'paired', 'bubble'].includes(t)],
      ['err', 'Margin of error', [['', '± SD'], ['sem', '± SEM'], ['ci95', '95% confidence interval'], ['range', 'Lowest to highest'], ['none', 'None']], (t) => [...CH_LINE, 'bar', 'hbar', 'means', 'dots'].includes(t)],
      ['errAs', 'Shown as', [['', 'Automatic'], ['bar', 'Error bars'], ['band', 'Shaded']], (t) => CH_LINE.includes(t)],
      ['pts', 'Single values', [['', 'Automatic'], ['dots', 'Dots'], ['lines', 'Thin lines'], ['off', 'Hide']], (t) => [...CH_LINE, 'bar', 'means', 'box', 'violin'].includes(t)],
      ['bins', 'Bars in the histogram', 'number', (t) => t === 'hist'],
    ]],
    ['Significance', [
      ['sig', 'Compare the groups', [['', 'No'], ...Object.entries(Stats.POST)], (t) => CH_GROUP.includes(t)],
      ['ctl', 'Only against', 'group', (t, ch) => CH_GROUP.includes(t) && !!ch.sig],
      ['sigAs', 'Write', [['', 'Stars'], ['p', 'p values']], (t, ch) => CH_GROUP.includes(t) && !!ch.sig],
      ['sigAll', 'Also the ones that do not differ', 'flag', (t, ch) => CH_GROUP.includes(t) && !!ch.sig],
      ['over', 'ANOVA above the graph', 'flag', (t) => CH_GROUP.includes(t)],
    ]],
    ['Line through the points', [
      ['fit', 'Fit', [['', 'None'], ['linear', 'Straight line'], ['poly2', 'Curve (x²)'], ['poly3', 'Curve (x³)'], ['loess', 'Smooth, no formula'], ...Object.entries(Stats.MODELS).map(([id, m]) => [id, m.name])], (t) => CH_LINE.includes(t)],
      ['band', '95% band around it', 'flag', (t, ch) => (CH_LINE.includes(t) && (!!ch.fit || t === 'dose')) || t === 'survival'],
      ['eq', 'Formula and R² on the graph', 'flag', (t, ch) => CH_LINE.includes(t) && (!!ch.fit || t === 'dose')],
    ]],
    ['Look', [
      ['panels', 'A panel for each group', 'flag', (t) => [...CH_LINE, 'bar', 'hist', 'density', 'ecdf', 'qq'].includes(t)],
      ['pal', 'Colours', Object.entries(Plot.PALETTES).map(([id, [n]]) => [id === 'helium' ? '' : id, n]), (t) => !['heat', 'corr'].includes(t)],
      ['scale', 'Colours', [['', 'Automatic'], ...Object.entries(Plot.SCALES).map(([id, [n]]) => [id, n])], (t) => ['heat', 'corr'].includes(t)],
      ['leg', 'Names', [['', 'Automatic'], ['top', 'Above'], ['right', 'Beside'], ['off', 'Hide']], (t) => !['heat', 'corr'].includes(t)],
      ['grid', 'Grid', [['', 'Across'], ['both', 'Both ways'], ['off', 'None']], (t) => !CH_ROUND.includes(t)],
      ['nums', 'Write the numbers', 'flag', (t) => [...CH_BAR, 'means', 'pie', 'donut', 'heat'].includes(t)],
      ['italic', 'Names in italics', 'flag', (t) => !['heat', 'corr', 'volcano'].includes(t)],
      ['tell', 'Say what is drawn, under the title', 'tell', (t) => [...CH_LINE, 'bar', 'hbar', ...CH_GROUP].includes(t)],
    ]],
    ['Axes and words', [
      ['yName', 'Side axis name', 'text', (t) => !CH_ROUND.includes(t), 'sh-cy'], ['xName', 'Bottom axis name', 'text', (t) => !CH_ROUND.includes(t)], ['sub', 'Line under the title', 'text', () => true],
      ['logY', 'Side axis: log scale', 'flag', (t) => ['line', 'area', 'scatter', 'dose', 'bar', 'bubble', ...CH_GROUP].includes(t)], ['logX', 'Bottom axis: log scale', 'flag', (t) => ['line', 'area', 'scatter', 'growth', 'bubble'].includes(t)],
      ['y0', 'Side axis from', 'number', (t) => !['pie', 'donut', 'corr', 'hist', 'density', 'ecdf', 'pca', 'volcano', 'bland', 'survival', 'qq'].includes(t)], ['y1', 'to', 'number', (t) => !['pie', 'donut', 'corr', 'hist', 'density', 'ecdf', 'pca', 'volcano', 'bland', 'survival', 'qq'].includes(t)],
      ['x0', 'Bottom axis from', 'number', (t) => ['line', 'growth', 'area', 'scatter', 'dose', 'bubble'].includes(t)], ['x1', 'to', 'number', (t) => ['line', 'growth', 'area', 'scatter', 'dose', 'bubble', 'survival'].includes(t)],
      ['ref', 'Line at', 'number', (t) => !CH_ROUND.includes(t) && !['hist', 'density', 'ecdf', 'pca', 'survival', 'bland', 'hbar'].includes(t)],
    ]],
  ];

  // ---- on the page ----
  function chartPaint(wrap, s, table) {
    if (!state.settings.sheetChart || sheetUI.panel === 'stats') { chartUI.drawn = null; return; }
    const box = wrap.querySelector('.sh-chart');
    if (!box) return;
    const drawn = Plot.draw(s.chart, sheetUI.values, { W: Math.round(Math.max(CHART_MIN_W, Math.min(CHART_MAX_W, box.clientWidth || Plot.PIC[0]))), H: Math.round(Math.max(CHART_H[0], Math.min(CHART_H[2], window.innerHeight * CHART_H[1]))), C: CHART_PAGE });
    chartUI.drawn = drawn;
    box.querySelector('.sh-svg').innerHTML = drawn.svg; // made in plot.js from numbers, fixed shapes and escaped text
    box.querySelector('.sh-tip').hidden = true;
    const ch = s.chart, cells = Plot.cellsOf(ch, sheetUI.values), range = cells ? `${cells[0]}:${cells[1]}` : '', d = drawn.data;
    const field = wrap.querySelector('.sh-crange');
    if (document.activeElement !== field) field.value = ch.from && ch.to ? range : '';
    field.placeholder = range ? `All the numbers (${range})` : 'Cells, such as A1:C9';
    const axis = !d || ['pie', 'donut', 'radar', 'heat'].includes(ch.type) ? '' : d.first ? `${ch.by === 'rows' ? `Row ${d.axis + 1}` : `Column ${Sheet.colName(d.axis)}`} is the bottom axis.` : `The ${ch.by === 'rows' ? 'columns' : 'rows'} are counted along the bottom.`;
    wrap.querySelector('.sh-cnote').textContent = [drawn.box && `Drawn from ${drawn.box.join(':')}.`, axis, ...drawn.notes].filter(Boolean).join(' ');
    if (drawn.box) chartShowCells(table, ch, drawn);
  }
  // in the sheet: a frame around the charted cells, and each series' colour on its letter or number
  function chartShowCells(table, ch, d) {
    const p = Sheet.parseRef(d.box[0]), q = Sheet.parseRef(d.box[1]);
    const c0 = Math.min(p.c, q.c), c1 = Math.max(p.c, q.c), r0 = Math.min(p.r, q.r), r1 = Math.max(p.r, q.r);
    const cell = (c, r) => { const tr = table.rows[r + 1]; return tr && tr.cells[c + 1]; };
    for (let c = c0; c <= c1; c++) { const a = cell(c, r0), b = cell(c, r1); if (a) a.classList.add('ch-t'); if (b) b.classList.add('ch-b'); }
    for (let r = r0; r <= r1; r++) { const a = cell(c0, r), b = cell(c1, r); if (a) a.classList.add('ch-l'); if (b) b.classList.add('ch-r'); }
    for (const [at, colour] of d.colours) { const th = ch.by === 'rows' ? table.rows[at + 1] && table.rows[at + 1].cells[0] : table.rows[0].cells[at + 1]; if (th) { th.classList.add('ch-s'); th.style.setProperty('--ch', colour); } }
  }
  // the values under the pointer. The listeners go with the element
  function chartHover(box) {
    const svg = el('div', 'sh-svg'), line = el('div', 'sh-guide'), tip = el('div', 'sh-tip');
    line.hidden = tip.hidden = true;
    box.append(svg, line, tip);
    const hide = () => { line.hidden = tip.hidden = true; };
    box.addEventListener('pointerleave', hide);
    box.addEventListener('pointermove', (e) => {
      const d = chartUI.drawn, r = svg.getBoundingClientRect();
      if (!d || !d.hits.length || !r.width) return hide();
      const k = r.width / d.W, at = (e.clientX - r.left) / k, up = (e.clientY - r.top) / k;
      const far = (h) => (h.near ? Math.hypot(h.x - at, h.y - up) : Math.abs(h.x - at));
      let near = null;
      for (const h of d.hits) if (h.items.length && at >= h.l && at <= h.r && up >= h.t && up <= h.b && (!near || far(h) < far(near))) near = h;
      if (!near) return hide();
      const rows = near.items.slice(0, 12).map((i) => { const p = el('div', 'sh-tiprow'), dot = el('i'); dot.style.background = i.colour; p.append(dot, el('span', null, i.name), el('b', null, i.text || Plot.show(i.value))); return p; });
      tip.replaceChildren(el('div', 'sh-tiphead', near.label), ...rows);
      tip.hidden = false; line.hidden = !near.guide;
      if (near.guide) { line.style.left = `${near.x * k}px`; line.style.top = `${near.guide[0] * k}px`; line.style.height = `${(near.guide[1] - near.guide[0]) * k}px`; }
      const right = near.x * k + 14 + tip.offsetWidth > r.width, top = near.guide ? near.guide[0] + 4 : near.y === undefined ? near.t + 8 : near.y - 10;
      tip.style.left = `${right ? Math.max(0, near.x * k - 14 - tip.offsetWidth) : near.x * k + 14}px`; tip.style.top = `${Math.max(2, Math.min(r.height - tip.offsetHeight - 2, top * k))}px`;
      return undefined;
    });
    return box;
  }
  // "A1:D9", or empty for all the numbers; null when it is neither
  function readRange(text) {
    const t = String(text).trim().toUpperCase();
    if (!t) return ['', ''];
    const m = /^(\$?[A-Z]+\$?\d+)\s*[:\-–]\s*(\$?[A-Z]+\$?\d+)$/.exec(t), a = m && Sheet.parseRef(m[1]), b = m && Sheet.parseRef(m[2]);
    return a && b ? [Sheet.refName(Math.min(a.c, b.c), Math.min(a.r, b.r)), Sheet.refName(Math.max(a.c, b.c), Math.max(a.r, b.r))] : null;
  }
  // a list to choose from; `list` is [[value, name]] or [[group, [[value, name, …]]]]
  function shPick(cls, label, list, now, fn) {
    const n = el('select', cls); n.setAttribute('aria-label', label);
    for (const [v, l] of list) { if (Array.isArray(l)) { const g = document.createElement('optgroup'); g.label = v; for (const [id, name] of l) g.append(new Option(name, id)); n.append(g); } else n.append(new Option(l, v)); }
    n.value = now; n.onchange = () => fn(n.value); return n;
  }
  // the cells to read, chosen from the selection or written: for the graph and for the statistics
  function shCells(s, get, set, word) {
    const range = el('input', 'plain-input sh-crange');
    range.setAttribute('aria-label', 'Cells'); range.maxLength = 20;
    range.title = 'The cells it is made from, such as A1:D9. Leave it empty for all the numbers; it then grows as you add rows';
    const put = () => {
      const r = readRange(range.value), now = get();
      if (!r) { range.value = now.from ? `${now.from}:${now.to}` : ''; return toast('Write the cells as A1:D9, or leave it empty for all the numbers.'); }
      if (r[0] !== (now.from || '') || r[1] !== (now.to || '')) set({ from: r[0], to: r[1] });
      return undefined;
    };
    range.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); put(); } };
    range.onblur = put;
    const use = el('button', 'btn', word);
    use.title = 'Use the selected cells. With one cell selected: the whole block around it';
    use.onclick = () => {
      const { c0, c1, r0, r1 } = selRange(), v = sheetUI.values;
      const one = c0 === c1 && r0 === r1, cells = one ? Sheet.blockAround(v, c0, r0) : [Sheet.refName(c0, r0), Sheet.refName(c1, r1)];
      const t = cells && Sheet.columns(v, cells[0], cells[1]);
      if (!t || !t.cols.some((c) => c.numbers)) return toast(cells ? `There are no numbers in ${cells[0]}:${cells[1]}. Select the cells with your numbers first.` : 'This cell is empty. Select the cells with your numbers first.');
      // the block a new graph shows by itself: leave it open, so that it grows with the rows
      const open = one && String(Sheet.chartRange(v)) === String(cells);
      return set(open ? { from: '', to: '' } : { from: cells[0], to: cells[1] });
    };
    return [range, use];
  }
  // a change to the graph: empty and unticked fields are not kept
  function chartChange(wrap, s, what) {
    Object.assign(s.chart, what);
    for (const k of Object.keys(Plot.FIELDS)) if (s.chart[k] === '' || s.chart[k] === false || s.chart[k] === undefined || s.chart[k] === null) delete s.chart[k];
    sheetTouch(s); sheetPaint(wrap, s);
  }
  function chartControls(wrap, s) {
    const main = el('div', 'lib-bar sh-cbar');
    const type = shPick('lib-sort', 'Kind of graph', Plot.TYPES, s.chart.type, (v) => { chartChange(wrap, s, { type: v }); chartOptsPaint(wrap, s); });
    const title = el('input', 'plain-input sh-ctitle'); title.placeholder = 'Title'; title.setAttribute('aria-label', 'Title'); title.value = s.chart.title; title.maxLength = 120; title.oninput = () => chartChange(wrap, s, { title: title.value });
    const pic = el('button', 'btn ghost', 'Picture ▾');
    pic.id = 'sh-pic'; pic.title = 'The graph as a picture, dark on white'; pic.setAttribute('aria-haspopup', 'menu');
    pic.onclick = () => {
      const r = pic.getBoundingClientRect(), row = (label, how) => ({ label, fn: () => chartAction(s, how) });
      showMenu(r.left, r.bottom + 4, [row('Copy picture', 'copy'), row('Save as PNG…', 'save'), row('Save as SVG (sharp at any size)…', 'svg'), row('Put on notes', 'notes'), { label: 'Put on a card…', fn: () => chartCardMenu(s, r.left, r.bottom + 4) },
        ...(s.charts.length > 1 ? [null, { label: `One figure of all ${s.charts.length} graphs…`, fn: () => chartFigure(s) }] : [null, { label: 'One figure of several graphs: add a graph first', disabled: true, fn() {} }])]);
    };
    main.append(type, title, ...shCells(s, () => s.chart, (r) => chartChange(wrap, s, r), 'Chart this'), pic);
    return main;
  }
  // the options beside the graph: only the ones that do something for this kind
  function chartOpts(wrap, s) { const side = el('div', 'sh-opts'); side.setAttribute('aria-label', 'Graph options'); queueMicrotask(() => chartOptsPaint(wrap, s)); return side; }
  function chartOptsPaint(wrap, s) {
    const side = wrap.querySelector('.sh-opts');
    if (!side) return;
    const ch = s.chart, change = (what) => { chartChange(wrap, s, what); if (Object.keys(what).some((k) => ['sig', 'fit'].includes(k))) chartOptsPaint(wrap, s); };
    const top = side.scrollTop;
    side.replaceChildren();
    for (const [name, rows] of CHART_OPTS) {
      const shown = rows.filter(([, , , when]) => when(ch.type, ch));
      if (!shown.length) continue;
      const box = el('details', 'sh-osec'), head = el('summary', null, name);
      box.open = chartUI.open.has(name); box.ontoggle = () => { if (box.open) chartUI.open.add(name); else chartUI.open.delete(name); };
      box.append(head);
      for (const [key, label, kind, , cls = ''] of shown) {
        const row = el('label', 'sh-orow'); row.dataset.opt = key;
        if (kind === 'flag' || kind === 'tell') { const c = el('input'); c.type = 'checkbox'; c.checked = kind === 'tell' ? ch.tell !== 'off' : !!ch[key]; c.onchange = () => change({ [key]: kind === 'tell' ? (c.checked ? '' : 'off') : c.checked }); row.classList.add('flag'); row.append(c, el('span', null, label)); } else if (kind === 'text' || kind === 'number') {
          const n = el('input', `plain-input ${cls}`); n.value = ch[key] === undefined ? '' : String(ch[key]); n.maxLength = kind === 'text' ? Plot.FIELDS[key].text : 20; if (kind === 'number') { n.inputMode = 'decimal'; n.placeholder = 'automatic'; }
          n.oninput = () => { if (kind === 'text') return change({ [key]: n.value }); const t = n.value.trim().replace(',', '.'), v = Number(t), ok = t === '' || Number.isFinite(v); n.classList.toggle('bad', !ok); if (ok) change({ [key]: t === '' ? '' : v }); return undefined; };
          n.onkeydown = (e) => e.stopPropagation(); row.append(el('span', null, label), n);
        } else {
          const names = kind === 'group' && chartUI.drawn && chartUI.drawn.groups ? chartUI.drawn.groups.panels[0].groups.map((g) => g.name) : [], list = kind === 'group' ? [['', ch.sig === 'dunnett' ? `The first (${names[0] || '–'})` : 'Every pair'], ...names.map((n) => [n, n])] : kind;
          row.append(el('span', null, label), shPick(`lib-sort ${cls}`, label, list, ch[key] || '', (v) => change({ [key]: v })));
        }
        box.append(row);
      }
      side.append(box);
    }
    side.scrollTop = top;
  }

  // ---- as a picture ----
  // `size` = [width, height] of the drawing; the picture is CHART_PRINT times as fine
  async function chartPng(svgText, [w, h] = Plot.PIC) {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = url; });
      const c = el('canvas');
      const k = Math.min(CHART_PRINT, 8000 / Math.max(w, h)); // a canvas has a largest size
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      const g = c.getContext('2d');
      g.scale(k, k);
      g.drawImage(img, 0, 0);
      return await new Promise((r) => c.toBlob(r, 'image/png'));
    } finally { URL.revokeObjectURL(url); }
  }
  const chartFile = (t, ext) => `${String(t).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'Graph'} chart.${ext}`;
  // pic: { svg, size, title }, the shown graph when not given (a figure of several gives its own)
  async function chartAction(s, how, pic = { svg: Plot.draw(s.chart, sheetUI.values).svg, size: Plot.PIC, title: s.chart.title || s.name }) {
    if (how === 'svg') { await exportText(chartFile(pic.title, 'svg'), () => pic.svg); return; }
    const blob = await chartPng(pic.svg, pic.size).catch(() => null);
    if (!blob) return toast('Could not draw the chart as a picture.');
    const name = chartFile(pic.title, 'png');
    if (how === 'copy') {
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Chart copied. Paste it anywhere.'); }
      catch { toast('Copying pictures isn’t allowed here. Use Save PNG instead.'); }
    } else if (how === 'save') {
      const dataUrl = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      try { if (await api.saveFile({ name, dataUrl })) toast('Saved.'); } catch (e) { toast('Could not save: ' + (e && e.message || e)); }
    } else if (how && typeof how === 'object' && how.card) {
      // on a board card, as a picture attached to it
      const card = state.events.find((e) => e.id === how.card);
      if (!card) return toast('That card has gone.');
      if ((card.attach || []).length >= ATTACH_MAX) return toast(`That card already has ${ATTACH_MAX} attachments.`);
      try {
        const saved = await api.mediaSave(new File([blob], name, { type: 'image/png' }));
        if (!saved) return;
        card.attach = [...(card.attach || []), { file: saved.file, kind: 'image', name }];
        save();
        toast(`The chart is on the card “${card.title}”.`);
      } catch (e) { toast('Could not add it: ' + (e && e.message || e)); }
    } else {
      try { const saved = await api.mediaSave(new File([blob], name, { type: 'image/png' })); if (saved) { addMedia([{ kind: 'image', file: saved.file, name }]); toast('The chart is on your notes space.'); } }
      catch (e) { toast('Could not add it: ' + (e && e.message || e)); }
    }
  }
  // the board cards a chart can go on: the shown board first, then the rest, newest last
  function chartCardMenu(s, x, y) {
    const cards = state.events.filter((e) => e.board && e.list);
    if (!cards.length) return toast('There are no board cards yet. Make one in Boards first.');
    const here = cards.filter((e) => e.board === state.boardId);
    const pick = [...here, ...cards.filter((e) => e.board !== state.boardId)].slice(-CHART_CARD_MENU_MAX).reverse();
    showMenu(x, y, pick.map((c) => ({ label: String(c.title || 'Untitled card').slice(0, 60), fn: () => chartAction(s, { card: c.id }) })));
  }

  // ---- one figure of several graphs, lettered ----
  function chartFigure(s) {
    const n = s.charts.length, on = s.charts.map(() => true), opt = { cols: n > 4 ? 3 : 2, letters: true, title: '' };
    const { box, close } = shWindow('One figure of several graphs', 'sh-fig');
    const list = el('div', 'sh-figlist'), view = el('div', 'sh-figview');
    const make = () => Plot.figure(s.charts.filter((_, i) => on[i]).map((c) => Plot.draw(c, sheetUI.values).svg), opt);
    const paint = () => { view.innerHTML = on.some(Boolean) ? make().svg : ''; }; // from plot.js: escaped text and fixed shapes
    s.charts.forEach((c, i) => { const l = el('label', 'sh-orow flag'), t = el('input'); t.type = 'checkbox'; t.checked = true; t.onchange = () => { on[i] = t.checked; paint(); }; l.append(t, el('span', null, c.title || `Chart ${i + 1}`)); list.append(l); });
    const row = el('div', 'lib-bar'), title = el('input', 'plain-input'); title.placeholder = 'Title of the figure'; title.setAttribute('aria-label', 'Title of the figure'); title.maxLength = 120; title.oninput = () => { opt.title = title.value; paint(); };
    const letters = el('label', 'sh-orow flag'), lt = el('input'); lt.type = 'checkbox'; lt.checked = true; lt.onchange = () => { opt.letters = lt.checked; paint(); }; letters.append(lt, el('span', null, 'Letters A, B, C…'));
    row.append(title, shPick('lib-sort', 'Graphs beside each other', [['1', '1 beside another'], ['2', '2 beside each other'], ['3', '3 beside each other']].map(([v, l]) => [v, v === '1' ? 'One under another' : l]), String(opt.cols), (v) => { opt.cols = Number(v); paint(); }), letters);
    const foot = el('div', 'modal-foot');
    for (const [label, how, cls] of [['Copy picture', 'copy', 'btn ghost'], ['Put on notes', 'notes', 'btn ghost'], ['Save as SVG…', 'svg', 'btn ghost'], ['Save as PNG…', 'save', 'btn primary']]) { const b = el('button', cls, label); b.type = 'button'; b.onclick = () => { if (!on.some(Boolean)) return toast('Tick at least one graph.'); const f = make(); chartAction(s, how, { svg: f.svg, size: [f.W, f.H], title: opt.title || s.name }); if (how !== 'copy') close(); return undefined; }; foot.append(b); }
    box.append(row, list, view, foot); paint();
  }
