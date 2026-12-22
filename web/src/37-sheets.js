  // ---------- Library → Sheets: tables with formulas, and charts from them ----------
  // The formula engine, CSV and FASTA reading and the chart numbers are in sheet.js. Sheets are
  // kept in the data file (state.sheets). Charts are drawn as SVG here and can be copied as a
  // picture, saved as PNG, or put on the notes space.
  const SHEETS_MAX = 100, SHEET_CELLS_MAX = 20000, SHEET_TEXT_MAX = 2000;
  const SHEET_CHARTS_MAX = 6; // charts per sheet
  const CHART_CARD_MENU_MAX = 25; // cards offered by "Put on a card…"
  const SHEET_MIN_ROWS = 30, SHEET_MIN_COLS = 8, SHEET_PAGE_ROWS = 50;
  const CHART_W = 560, CHART_H = 320;
  const CHART_TYPES = [['bar', 'Bar'], ['line', 'Line'], ['scatter', 'Scatter'], ['growth', 'Growth curve (log scale)']];
  const CHART_COLOURS = ['#5b7cfa', '#e5484d', '#4cc38a', '#f2994a', '#bb6bd9', '#2f9fb8', '#c9a24a', '#8a90a0'];
  const sheetUI = { id: null, sel: { c: 0, r: 0 }, anchor: null, extraRows: 0, values: {} };

  function cleanSheets(list) {
    const out = [];
    for (const s of Array.isArray(list) ? list.slice(0, SHEETS_MAX) : []) {
      if (!s || typeof s.id !== 'string' || !s.cells || typeof s.cells !== 'object') continue;
      const cells = {};
      let n = 0;
      for (const [k, v] of Object.entries(s.cells)) {
        if (n >= SHEET_CELLS_MAX || !Sheet.parseRef(k) || (typeof v !== 'string' && typeof v !== 'number')) continue;
        cells[k.toUpperCase()] = String(v).slice(0, SHEET_TEXT_MAX);
        n++;
      }
      // several charts per sheet: `charts`, with `chart` the one shown (a sheet from before
      // 2.5.0-rc.1 has only `chart`, which becomes the first)
      const list = (Array.isArray(s.charts) && s.charts.length ? s.charts : [s.chart]).slice(0, SHEET_CHARTS_MAX).map(cleanChart);
      const at = Number.isInteger(s.chartAt) && s.chartAt >= 0 && s.chartAt < list.length ? s.chartAt : 0;
      out.push({ id: s.id, name: String(s.name || 'Sheet').slice(0, 80), cells, updated: String(s.updated || ''), charts: list, chartAt: at, chart: list[at] });
    }
    return out;
  }
  function cleanChart(c) {
    const ch = c && typeof c === 'object' ? c : {};
    return { type: CHART_TYPES.some(([t]) => t === ch.type) ? ch.type : 'line', from: Sheet.parseRef(ch.from || '') ? ch.from : '', to: Sheet.parseRef(ch.to || '') ? ch.to : '', title: String(ch.title || '').slice(0, 120) };
  }
  const sheets = () => state.sheets;
  // what is drawn: while Private is on, not a sheet on the streaming hide-list (by id or a word in its name)
  const vSheets = () => (PV.on ? sheets().filter((s) => !pvGone(s.id, s.name)) : sheets());
  const curSheet = () => vSheets().find((s) => s.id === sheetUI.id) || vSheets()[0] || null;
  function newSheet(name, cells = {}) {
    if (sheets().length >= SHEETS_MAX) { toast(`That is ${SHEETS_MAX} sheets. Delete one first.`); return null; }
    const first = { type: 'line', from: '', to: '', title: '' };
    const s = { id: uid(), name: name || `Sheet ${sheets().length + 1}`, cells, updated: new Date().toISOString(), charts: [first], chartAt: 0, chart: first };
    sheets().push(s);
    sheetUI.id = s.id;
    sheetUI.sel = { c: 0, r: 0 }; sheetUI.anchor = null; sheetUI.extraRows = 0;
    save();
    return s;
  }
  const sheetTouch = (s) => { s.updated = new Date().toISOString(); save(); };
  const selRange = () => {
    const a = sheetUI.anchor || sheetUI.sel, b = sheetUI.sel;
    return { c0: Math.min(a.c, b.c), c1: Math.max(a.c, b.c), r0: Math.min(a.r, b.r), r1: Math.max(a.r, b.r) };
  };
  function setCell(s, ref, text) {
    const t = String(text).slice(0, SHEET_TEXT_MAX);
    if (t === '') delete s.cells[ref];
    else if (Object.keys(s.cells).length < SHEET_CELLS_MAX || ref in s.cells) s.cells[ref] = t;
    else return toast(`A sheet holds up to ${SHEET_CELLS_MAX} filled cells.`);
  }

  // ---- the chart, as an SVG string drawn from fixed shapes and escaped text ----
  function chartSvg(s, values) {
    const ch = s.chart, d = ch.from && ch.to ? Sheet.chartData(values, ch.from, ch.to) : null;
    const W = CHART_W, H = CHART_H, L = 52, Rt = 16, T = ch.title ? 34 : 16, B = 40;
    const box = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, sans-serif" font-size="11"><rect width="${W}" height="${H}" fill="#ffffff"/>${ch.title ? `<text x="${W / 2}" y="22" text-anchor="middle" font-size="14" font-weight="600" fill="#1b1d22">${escH(ch.title)}</text>` : ''}${inner}</svg>`;
    if (!d || !d.series.length) return box(`<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="#8a90a0">Select some cells and press “Chart this”</text>`);
    const log = ch.type === 'growth';
    const all = d.series.flatMap((x) => x.values).filter((v) => v !== null && (!log || v > 0));
    if (!all.length) return box(`<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="#8a90a0">${log ? 'A log scale needs numbers above zero' : 'No numbers in the chosen cells'}</text>`);
    const tf = (v) => (log ? Math.log10(v) : v);
    let lo = Math.min(...all.map(tf)), hi = Math.max(...all.map(tf));
    if (!log && ch.type === 'bar') lo = Math.min(0, lo);
    if (lo === hi) { lo -= 1; hi += 1; }
    const yt = log ? Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => Math.ceil(lo) + i) : Sheet.ticks(lo, hi, 5);
    if (log && yt.length < 2) yt.splice(0, yt.length, Math.floor(lo), Math.ceil(hi));
    const ylo = Math.min(lo, yt[0]), yhi = Math.max(hi, yt[yt.length - 1]);
    const y = (v) => T + (H - T - B) * (1 - (tf(v) - ylo) / (yhi - ylo || 1));
    const ty = (t) => T + (H - T - B) * (1 - (t - ylo) / (yhi - ylo || 1));
    const n = d.labels.length, useX = (ch.type === 'scatter' || ch.type === 'line' || log) && d.xs;
    const xlo = useX ? Math.min(...d.xs) : 0, xhi = useX ? Math.max(...d.xs) : Math.max(1, n - 1);
    const x = (i) => (ch.type === 'bar' ? L + ((W - L - Rt) * (i + 0.5)) / n : L + ((W - L - Rt) * ((useX ? d.xs[i] : i) - xlo)) / (xhi - xlo || 1));
    let g = '';
    for (const t of yt) g += `<line x1="${L}" x2="${W - Rt}" y1="${ty(t).toFixed(1)}" y2="${ty(t).toFixed(1)}" stroke="#e4e6eb"/><text x="${L - 6}" y="${(ty(t) + 4).toFixed(1)}" text-anchor="end" fill="#5f6573">${escH(log ? Sheet.show(10 ** t) : Sheet.show(t))}</text>`;
    const every = Math.max(1, Math.ceil(n / 12));
    d.labels.forEach((lab, i) => { if (i % every === 0) g += `<text x="${x(i).toFixed(1)}" y="${H - B + 16}" text-anchor="middle" fill="#5f6573">${escH(lab.slice(0, 12))}</text>`; });
    g += `<line x1="${L}" x2="${W - Rt}" y1="${H - B}" y2="${H - B}" stroke="#9aa0ad"/><line x1="${L}" x2="${L}" y1="${T}" y2="${H - B}" stroke="#9aa0ad"/>`;
    const bw = ((W - L - Rt) / n) * 0.8 / d.series.length;
    d.series.forEach((sr, si) => {
      const col = CHART_COLOURS[si % CHART_COLOURS.length];
      if (ch.type === 'bar') {
        sr.values.forEach((v, i) => { if (v === null) return; const x0 = x(i) - (bw * d.series.length) / 2 + bw * si, y0 = y(Math.max(v, 0)), y1 = y(Math.min(v, 0)); g += `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${Math.max(0.5, y1 - y0).toFixed(1)}" fill="${col}"/>`; });
      } else {
        const pts = sr.values.map((v, i) => (v === null || (log && v <= 0) ? null : [x(i), y(v)]));
        if (ch.type !== 'scatter') {
          let path = '', pen = false;
          for (const p of pts) { if (!p) { pen = false; continue; } path += `${pen ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)} `; pen = true; }
          g += `<path d="${path}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`;
        }
        for (const p of pts) if (p) g += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${ch.type === 'scatter' ? 3.5 : 2.5}" fill="${col}"/>`;
      }
    });
    if (d.series.length > 1 || d.series[0].name !== 'Values') d.series.forEach((sr, si) => { const lx = L + 8 + si * 110; g += `<rect x="${lx}" y="${T - 4 - (ch.title ? 0 : -2)}" width="10" height="10" fill="${CHART_COLOURS[si % CHART_COLOURS.length]}"/><text x="${lx + 14}" y="${T + 5 - (ch.title ? 0 : -2)}" fill="#1b1d22">${escH(sr.name.slice(0, 14))}</text>`; });
    if (log) g += `<text x="12" y="${T + 10}" fill="#8a90a0" font-size="10">log</text>`;
    return box(g);
  }
  async function chartPng(svgText) {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = url; });
      const c = el('canvas');
      c.width = CHART_W * 2; c.height = CHART_H * 2;
      const g = c.getContext('2d');
      g.scale(2, 2);
      g.drawImage(img, 0, 0);
      return await new Promise((r) => c.toBlob(r, 'image/png'));
    } finally { URL.revokeObjectURL(url); }
  }
  async function chartAction(s, how) {
    const blob = await chartPng(chartSvg(s, sheetUI.values)).catch(() => null);
    if (!blob) return toast('Could not draw the chart as a picture.');
    const name = `${(s.chart.title || s.name).replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 60)} chart.png`;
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

  // ---- the grid ----
  function sheetPaint(wrap, s) {
    sheetUI.values = Sheet.evaluate(s.cells);
    const used = Sheet.used(s.cells);
    const cols = Math.min(Sheet.MAX_COLS, Math.max(SHEET_MIN_COLS, used.cols + 2, sheetUI.sel.c + 2));
    const rows = Math.min(Sheet.MAX_ROWS, Math.max(SHEET_MIN_ROWS, used.rows + 5, sheetUI.sel.r + 3) + sheetUI.extraRows);
    const { c0, c1, r0, r1 } = selRange();
    const table = el('table', 'sh-grid');
    const head = el('tr');
    head.append(el('th', 'sh-corner'));
    for (let c = 0; c < cols; c++) head.append(el('th', null, Sheet.colName(c)));
    table.append(head);
    for (let r = 0; r < rows; r++) {
      const tr = el('tr');
      tr.append(el('th', null, String(r + 1)));
      for (let c = 0; c < cols; c++) {
        const ref = Sheet.refName(c, r), v = sheetUI.values[ref];
        const td = el('td', (typeof v === 'number' ? 'num' : '') + (typeof v === 'string' && v.startsWith('#') ? ' err' : '') + (c >= c0 && c <= c1 && r >= r0 && r <= r1 ? ' in' : '') + (c === sheetUI.sel.c && r === sheetUI.sel.r ? ' cur' : ''), Sheet.show(v));
        td.dataset.c = String(c); td.dataset.r = String(r);
        tr.append(td);
      }
      table.append(tr);
    }
    const holder = wrap.querySelector('.sh-scroll');
    const top = holder.scrollTop, left = holder.scrollLeft;
    holder.replaceChildren(table);
    holder.scrollTop = top; holder.scrollLeft = left;
    const ref = Sheet.refName(sheetUI.sel.c, sheetUI.sel.r);
    wrap.querySelector('.sh-ref').textContent = c0 !== c1 || r0 !== r1 ? `${Sheet.refName(c0, r0)}:${Sheet.refName(c1, r1)}` : ref;
    const fx = wrap.querySelector('.sh-fx');
    if (document.activeElement !== fx) fx.value = s.cells[ref] || '';
    const cur = table.querySelector('td.cur');
    if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    wrap.querySelector('.sh-chart').innerHTML = chartSvg(s, sheetUI.values); // built above from escaped text and numbers only
  }
  function sheetMove(wrap, s, dc, dr, extend) {
    if (extend && !sheetUI.anchor) sheetUI.anchor = { ...sheetUI.sel };
    if (!extend) sheetUI.anchor = null;
    sheetUI.sel = { c: Math.max(0, Math.min(Sheet.MAX_COLS - 1, sheetUI.sel.c + dc)), r: Math.max(0, Math.min(Sheet.MAX_ROWS - 1, sheetUI.sel.r + dr)) };
    sheetPaint(wrap, s);
  }
  function sheetPaste(wrap, s, text) {
    const rows = Sheet.parseCsv(text);
    if (!rows.length) return;
    const before = snapshot();
    rows.forEach((row, ri) => row.forEach((v, ci) => { const c = sheetUI.sel.c + ci, r = sheetUI.sel.r + ri; if (c < Sheet.MAX_COLS && r < Sheet.MAX_ROWS) setCell(s, Sheet.refName(c, r), v); }));
    sheetTouch(s);
    sheetPaint(wrap, s);
    undoable(`Pasted ${rows.length} row${rows.length === 1 ? '' : 's'}`, before);
  }
  function renderSheetEditor(s) {
    const wrap = el('div', 'lib-main sh-wrap');
    const bar = el('div', 'lib-bar');
    const name = el('input', 'plain-input sh-name');
    name.value = s.name; name.maxLength = 80; name.setAttribute('aria-label', 'Sheet name');
    name.oninput = () => { s.name = name.value || 'Sheet'; sheetTouch(s); renderLibrarySide(); };
    const btn = (label, tip, fn, cls = 'btn ghost') => { const b = el('button', cls, label); b.type = 'button'; b.title = tip; b.onclick = fn; bar.append(b); return b; };
    const csvIn = el('input'); csvIn.type = 'file'; csvIn.accept = '.csv,.tsv,.txt,text/csv'; csvIn.hidden = true;
    const faIn = el('input'); faIn.type = 'file'; faIn.accept = '.fasta,.fa,.fna,.faa,.ffn,.txt'; faIn.hidden = true;
    const readFile = (input, fn) => { input.onchange = async () => { const f = input.files[0]; input.value = ''; if (!f) return; if (f.size > 20 * 1024 * 1024) return toast('That file is over 20 MB.'); fn(f.name, await f.text()); }; };
    readFile(csvIn, (n, text) => { const t = newSheet(n.replace(/\.[^.]+$/, '').slice(0, 80), Sheet.fromRows(Sheet.parseCsv(text))); if (t) { renderLibrary(); toast('Imported as a new sheet.'); } });
    readFile(faIn, (n, text) => {
      const seqs = Sheet.fasta(text);
      if (!seqs.length) return toast('No sequences found. A FASTA file has lines starting with >.');
      const t = newSheet(`${n.replace(/\.[^.]+$/, '').slice(0, 60)} (FASTA)`, Sheet.fromRows([['Sequence', 'Length', 'GC %'], ...seqs.map((q) => [q.name, String(q.length), String(q.gc)])]));
      if (t) { t.chart = t.charts[t.chartAt] = { type: 'bar', from: 'A1', to: Sheet.refName(1, seqs.length), title: 'Sequence length' }; save(); renderLibrary(); toast(`${seqs.length} sequence${seqs.length === 1 ? '' : 's'} read.`); }
    });
    bar.append(name);
    btn('Import CSV', 'A new sheet from a CSV file', () => csvIn.click());
    btn('From FASTA', 'A new sheet with each sequence’s name, length and GC content', () => faIn.click());
    btn('Export CSV', 'Save this sheet as CSV (what each cell shows)', () => exportText(`${s.name.replace(/[\\/:*?"<>|]+/g, ' ')}.csv`, () => Exporter.BOM + Exporter.csv(Sheet.toRows(s.cells, Sheet.evaluate(s.cells)))));
    btn('Delete sheet', 'Delete this sheet (Undo is offered)', () => { const before = snapshot(); state.sheets = sheets().filter((x) => x !== s); sheetUI.id = null; save(); renderLibrary(); undoable(`Deleted “${s.name}”`, before); });
    bar.append(csvIn, faIn);
    const fxRow = el('div', 'sh-fxrow');
    const refLab = el('span', 'sh-ref');
    const fx = el('input', 'plain-input sh-fx');
    fx.placeholder = 'Type a value, or a formula such as =SUM(B2:B10)';
    fx.setAttribute('aria-label', 'Cell contents');
    fx.maxLength = SHEET_TEXT_MAX;
    fxRow.append(refLab, fx);
    const scroll = el('div', 'sh-scroll');
    scroll.tabIndex = 0;
    scroll.setAttribute('aria-label', 'Sheet. Arrow keys move, Enter edits, Delete clears');
    const more = el('button', 'link sh-more', `+ ${SHEET_PAGE_ROWS} more rows`);
    more.onclick = () => { sheetUI.extraRows += SHEET_PAGE_ROWS; sheetPaint(wrap, s); };
    // chart controls: one tab per chart
    const chart = el('div', 'sh-chartbox');
    const tabs = el('div', 'fg-tabs sh-ctabs');
    tabs.setAttribute('role', 'tablist');
    s.charts.forEach((c, i) => {
      const t = el('button', 'fg-tab' + (i === s.chartAt ? ' on' : ''), c.title ? c.title.slice(0, 24) : `Chart ${i + 1}`);
      t.type = 'button'; t.setAttribute('role', 'tab'); t.setAttribute('aria-selected', i === s.chartAt ? 'true' : 'false');
      t.dataset.chart = String(i);
      t.onclick = () => { s.chartAt = i; s.chart = s.charts[i]; sheetTouch(s); renderLibrary(); };
      tabs.append(t);
    });
    if (s.charts.length < SHEET_CHARTS_MAX) {
      const add = el('button', 'fg-tab sh-cadd', '+ Chart');
      add.type = 'button'; add.title = 'Another chart from this sheet';
      add.onclick = () => { const c = { type: 'line', from: '', to: '', title: '' }; s.charts.push(c); s.chartAt = s.charts.length - 1; s.chart = c; sheetTouch(s); renderLibrary(); };
      tabs.append(add);
    }
    if (s.charts.length > 1) {
      const del = el('button', 'fg-tab sh-cdel', '✕');
      del.type = 'button'; del.title = 'Remove this chart'; del.setAttribute('aria-label', 'Remove this chart');
      del.onclick = () => { s.charts.splice(s.chartAt, 1); s.chartAt = Math.max(0, s.chartAt - 1); s.chart = s.charts[s.chartAt]; sheetTouch(s); renderLibrary(); };
      tabs.append(del);
    }
    chart.append(tabs);
    const type = el('select', 'lib-sort');
    for (const [v, l] of CHART_TYPES) type.append(new Option(l, v));
    type.value = s.chart.type;
    type.onchange = () => { s.chart.type = type.value; sheetTouch(s); sheetPaint(wrap, s); };
    const title = el('input', 'plain-input');
    title.placeholder = 'Chart title'; title.value = s.chart.title; title.maxLength = 120;
    title.oninput = () => { s.chart.title = title.value; sheetTouch(s); sheetPaint(wrap, s); };
    const use = el('button', 'btn', 'Chart this');
    use.title = 'Chart the selected cells: the first column is the labels or x values, each other column a line or set of bars';
    use.onclick = () => { const { c0, c1, r0, r1 } = selRange(); s.chart.from = Sheet.refName(c0, r0); s.chart.to = Sheet.refName(c1, r1); sheetTouch(s); sheetPaint(wrap, s); };
    const cbar = el('div', 'lib-bar sh-cbar');
    cbar.append(type, title, use);
    for (const [label, how] of [['Copy picture', 'copy'], ['Save PNG', 'save'], ['Put on notes', 'notes']]) { const b = el('button', 'btn ghost', label); b.onclick = () => chartAction(s, how); cbar.append(b); }
    const onCard = el('button', 'btn ghost', 'Put on a card…');
    onCard.id = 'sh-oncard';
    onCard.onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); chartCardMenu(s, r.left, r.bottom + 4); };
    cbar.append(onCard);
    chart.append(cbar, el('div', 'sh-chart'));
    wrap.append(bar, fxRow, scroll, more, chart);

    const commit = (dc, dr) => {
      const ref = Sheet.refName(sheetUI.sel.c, sheetUI.sel.r);
      if ((s.cells[ref] || '') !== fx.value) { setCell(s, ref, fx.value); sheetTouch(s); }
      scroll.focus();
      sheetMove(wrap, s, dc, dr, false);
    };
    fx.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); commit(0, 1); }
      else if (e.key === 'Tab') { e.preventDefault(); commit(e.shiftKey ? -1 : 1, 0); }
      else if (e.key === 'Escape') { e.preventDefault(); fx.value = s.cells[Sheet.refName(sheetUI.sel.c, sheetUI.sel.r)] || ''; scroll.focus(); }
      e.stopPropagation();
    });
    fx.addEventListener('blur', () => { const ref = Sheet.refName(sheetUI.sel.c, sheetUI.sel.r); if ((s.cells[ref] || '') !== fx.value) { setCell(s, ref, fx.value); sheetTouch(s); sheetPaint(wrap, s); } });
    scroll.addEventListener('mousedown', (e) => {
      const td = e.target.closest('td');
      if (!td) return;
      e.preventDefault();
      const at = { c: Number(td.dataset.c), r: Number(td.dataset.r) };
      if (e.shiftKey) { if (!sheetUI.anchor) sheetUI.anchor = { ...sheetUI.sel }; } else sheetUI.anchor = null;
      sheetUI.sel = at;
      scroll.focus();
      sheetPaint(wrap, s);
      const drag = (ev) => { const t = ev.target.closest && ev.target.closest('td'); if (!t) return; if (!sheetUI.anchor) sheetUI.anchor = at; const nx = { c: Number(t.dataset.c), r: Number(t.dataset.r) }; if (nx.c !== sheetUI.sel.c || nx.r !== sheetUI.sel.r) { sheetUI.sel = nx; sheetPaint(wrap, s); } };
      const up = () => { scroll.removeEventListener('mouseover', drag); window.removeEventListener('mouseup', up); };
      scroll.addEventListener('mouseover', drag);
      window.addEventListener('mouseup', up);
    });
    scroll.addEventListener('dblclick', (e) => { if (e.target.closest('td')) { fx.focus(); fx.select(); } });
    scroll.addEventListener('keydown', (e) => {
      const k = e.key, mod = e.ctrlKey || e.metaKey;
      const moves = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      if (moves[k]) { e.preventDefault(); e.stopPropagation(); return sheetMove(wrap, s, ...moves[k], e.shiftKey); }
      if (k === 'Tab') { e.preventDefault(); return sheetMove(wrap, s, e.shiftKey ? -1 : 1, 0, false); }
      if (k === 'Enter' || k === 'F2') { e.preventDefault(); fx.focus(); fx.select(); return; }
      if (k === 'Delete' || k === 'Backspace') {
        e.preventDefault(); e.stopPropagation();
        const before = snapshot(), { c0, c1, r0, r1 } = selRange();
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) delete s.cells[Sheet.refName(c, r)];
        sheetTouch(s); sheetPaint(wrap, s);
        return undoable('Cleared', before);
      }
      if (mod && (k === 'c' || k === 'C')) {
        e.preventDefault(); e.stopPropagation();
        const { c0, c1, r0, r1 } = selRange(), v = sheetUI.values;
        const tsv = Array.from({ length: r1 - r0 + 1 }, (_, i) => Array.from({ length: c1 - c0 + 1 }, (_, j) => Sheet.show(v[Sheet.refName(c0 + j, r0 + i)])).join('\t')).join('\n');
        navigator.clipboard.writeText(tsv).then(() => toast('Copied.'), () => toast('Could not copy.'));
        return;
      }
      if (mod) return; // Ctrl+V arrives as a paste event below; other shortcuts are the app's
      if (k.length === 1) { e.preventDefault(); e.stopPropagation(); fx.focus(); fx.value = k; } // typing starts editing the cell
    });
    scroll.addEventListener('paste', (e) => { e.preventDefault(); sheetPaste(wrap, s, e.clipboardData.getData('text/plain')); });
    queueMicrotask(() => { sheetPaint(wrap, s); scroll.focus(); });
    return wrap;
  }
  function renderSheets() {
    const s = curSheet();
    if (!s) {
      const box = el('div', 'lib-main');
      const empty = el('div', 'lib-empty');
      const b = el('button', 'btn primary', '+ New sheet');
      b.onclick = () => { newSheet(); renderLibrary(); };
      empty.append(el('h2', null, 'Sheets'), el('p', null, 'Tables with formulas (=SUM(B2:B9), =AVERAGE, =STDEV, =LOG…), and bar, line, scatter and growth-curve charts from them. Import a CSV, or make one from a FASTA file.'), b);
      box.append(empty);
      return box;
    }
    sheetUI.id = s.id;
    return renderSheetEditor(s);
  }
  function sheetsSide(side) {
    side.append(el('h3', 'lib-h', 'Sheets'));
    for (const s of vSheets()) {
      const b = el('button', 'lib-shelf' + (curSheet() === s ? ' active' : ''));
      b.dataset.sheet = s.id;
      b.append(el('span', 'name', s.name), el('span', 'count', String(Object.keys(s.cells).length || '')));
      b.onclick = () => { sheetUI.id = s.id; sheetUI.sel = { c: 0, r: 0 }; sheetUI.anchor = null; sheetUI.extraRows = 0; renderLibrary(); };
      b.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [pvHideRow(s.id, renderLibrary, 'this sheet')]); };
      side.append(b);
    }
    const add = el('button', 'btn ghost lib-side-add', '+ New sheet');
    add.onclick = () => { newSheet(); renderLibrary(); };
    side.append(add);
  }
  window.heliumDiagnostics.sheet = () => { const s = curSheet(); return s ? { id: s.id, name: s.name, cells: { ...s.cells }, values: { ...sheetUI.values }, chart: { ...s.chart }, sel: { ...sheetUI.sel } } : null; };
