  // ---------- Library → Sheets: tables with formulas, and charts from them ----------
  // The formula engine, CSV and FASTA reading and the chart numbers are in sheet.js. Sheets are
  // kept in the data file (state.sheets). The graphs are in 37b-sheet-chart.js, the
  // statistics in 37c-sheet-stats.js.
  const SHEETS_MAX = 100, SHEET_CELLS_MAX = 20000, SHEET_TEXT_MAX = 2000;
  const SHEET_CHARTS_MAX = 12; // charts per sheet
  const SHEET_COL_W = 78, SHEET_HEAD_W = 52; // px (styles.css, .sh-grid td), and what the row numbers and a scroll bar take
  const SHEET_MIN_ROWS = 30, SHEET_MIN_COLS = 8, SHEET_PAGE_ROWS = 50;
  const sheetUI = { id: null, sel: { c: 0, r: 0 }, anchor: null, extraRows: 0, values: {}, panel: 'graph' }; // panel: 'graph' or 'stats' under the sheet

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
      out.push({ id: s.id, name: String(s.name || 'Sheet').slice(0, 80), cells, updated: String(s.updated || ''), charts: list, chartAt: at, chart: list[at], ...(s.stat ? { stat: Analyse.clean(s.stat) } : {}) }); // `stat`: the test chosen under it (3.5.0)
    }
    return out;
  }
  const cleanChart = Plot.clean; // which fields a graph may have, and with what values: plot.js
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

  // ---- the grid ----
  function sheetPaint(wrap, s) {
    sheetUI.values = Sheet.evaluate(s.cells);
    const used = Sheet.used(s.cells);
    const holder = wrap.querySelector('.sh-scroll');
    const fit = Math.floor((holder.clientWidth - SHEET_HEAD_W) / SHEET_COL_W); // as many as fill the width
    const cols = Math.min(Sheet.MAX_COLS, Math.max(SHEET_MIN_COLS, fit, used.cols + 2, sheetUI.sel.c + 2));
    const rows = Math.min(Sheet.MAX_ROWS, Math.max(SHEET_MIN_ROWS, used.rows + 5, sheetUI.sel.r + 3) + sheetUI.extraRows);
    const { c0, c1, r0, r1 } = selRange();
    const table = el('table', 'sh-grid');
    const head = el('tr');
    head.append(el('th', 'sh-corner'));
    for (let c = 0; c < cols; c++) { const th = el('th', null, Sheet.colName(c)); th.dataset.col = String(c); th.title = 'Select this column'; head.append(th); }
    table.append(head);
    for (let r = 0; r < rows; r++) {
      const tr = el('tr');
      const th = el('th', null, String(r + 1)); th.dataset.row = String(r);
      tr.append(th);
      for (let c = 0; c < cols; c++) {
        const ref = Sheet.refName(c, r), v = sheetUI.values[ref];
        const td = el('td', (typeof v === 'number' ? 'num' : '') + (typeof v === 'string' && v.startsWith('#') ? ' err' : '') + (c >= c0 && c <= c1 && r >= r0 && r <= r1 ? ' in' : '') + (c === sheetUI.sel.c && r === sheetUI.sel.r ? ' cur' : ''), Sheet.show(v));
        td.dataset.c = String(c); td.dataset.r = String(r);
        tr.append(td);
      }
      table.append(tr);
    }
    const top = holder.scrollTop, left = holder.scrollLeft;
    holder.replaceChildren(table);
    holder.scrollTop = top; holder.scrollLeft = left;
    const ref = Sheet.refName(sheetUI.sel.c, sheetUI.sel.r);
    wrap.querySelector('.sh-ref').textContent = c0 !== c1 || r0 !== r1 ? `${Sheet.refName(c0, r0)}:${Sheet.refName(c1, r1)}` : ref;
    const fx = wrap.querySelector('.sh-fx');
    if (document.activeElement !== fx) fx.value = s.cells[ref] || '';
    const cur = table.querySelector('td.cur');
    if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    chartPaint(wrap, s, table);
    if (state.settings.sheetChart && sheetUI.panel === 'stats') statPaint(wrap, s);
  }
  function sheetMove(wrap, s, dc, dr, extend) {
    if (extend && !sheetUI.anchor) sheetUI.anchor = { ...sheetUI.sel };
    if (!extend) sheetUI.anchor = null;
    sheetUI.sel = { c: Math.max(0, Math.min(Sheet.MAX_COLS - 1, sheetUI.sel.c + dc)), r: Math.max(0, Math.min(Sheet.MAX_ROWS - 1, sheetUI.sel.r + dr)) };
    sheetPaint(wrap, s);
  }
  // A press on a letter picks that column, on a number that row, on the corner everything; drag or
  // Shift for more. The cursor stays at the near end, so that nothing scrolls away
  function sheetPick(wrap, s, c0, r0, c1, r1) { sheetUI.anchor = { c: c1, r: r1 }; sheetUI.sel = { c: c0, r: r0 }; sheetPaint(wrap, s); }
  const sheetEnd = (s) => { const u = Sheet.used(s.cells); return { c: Math.max(0, u.cols - 1), r: Math.max(0, u.rows - 1) }; };
  function sheetPickAll(wrap, s) { const e = sheetEnd(s); sheetPick(wrap, s, 0, 0, e.c, e.r); }
  function sheetPickHead(wrap, s, scroll, e) {
    const th = e.target.closest('th');
    if (!th || e.button !== 0) return;
    e.preventDefault();
    scroll.focus();
    const key = th.dataset.col ? 'col' : th.dataset.row ? 'row' : '';
    if (!key) return sheetPickAll(wrap, s);
    const end = sheetEnd(s), was = selRange(), at = Number(th.dataset[key]);
    const from = e.shiftKey ? (key === 'col' ? was.c0 : was.r0) : at;
    const pick = (to) => (key === 'col' ? sheetPick(wrap, s, Math.min(from, to), 0, Math.max(from, to), end.r) : sheetPick(wrap, s, 0, Math.min(from, to), end.c, Math.max(from, to)));
    pick(at);
    let last = at;
    const drag = (ev) => { const t = ev.target.closest && ev.target.closest('th'); if (!t || !t.dataset[key] || Number(t.dataset[key]) === last) return; last = Number(t.dataset[key]); pick(last); };
    const up = () => { scroll.removeEventListener('mouseover', drag); window.removeEventListener('mouseup', up); };
    scroll.addEventListener('mouseover', drag);
    window.addEventListener('mouseup', up);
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
    btn('Plate reader…', 'A new sheet from a plate reader’s file: mark the wells, take off the blank', openPlate);
    btn('From FASTA', 'A new sheet with each sequence’s name, length and GC content', () => faIn.click());
    btn('Export CSV', 'Save this sheet as CSV (what each cell shows)', () => exportText(`${s.name.replace(/[\\/:*?"<>|]+/g, ' ')}.csv`, () => Exporter.BOM + Exporter.csv(Sheet.toRows(s.cells, Sheet.evaluate(s.cells)))));
    btn('Excel file', 'Make an .xlsx file of this sheet, formulas too, and open it in Office', () => ofFromSheet(s));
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
    const swap = el('div', 'fg-tabs sh-swap'); swap.setAttribute('role', 'tablist'); swap.setAttribute('aria-label', 'Under the sheet');
    for (const [id, label] of [['graph', 'Graphs'], ['stats', 'Statistics']]) { const b = el('button', 'fg-tab' + (sheetUI.panel === id ? ' on' : ''), label); b.type = 'button'; b.dataset.panel = id; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', sheetUI.panel === id ? 'true' : 'false'); b.onclick = () => { sheetUI.panel = id; renderLibrary(); }; swap.append(b); }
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
      del.onclick = () => { const before = snapshot(); s.charts.splice(s.chartAt, 1); s.chartAt = Math.max(0, s.chartAt - 1); s.chart = s.charts[s.chartAt]; sheetTouch(s); renderLibrary(); undoable('Removed a chart', before); };
      tabs.append(del);
    }
    // the sheet can have the whole height
    const fold = el('button', 'link sh-fold', state.settings.sheetChart ? 'Hide this' : 'Graphs and statistics');
    fold.type = 'button';
    fold.setAttribute('aria-expanded', state.settings.sheetChart ? 'true' : 'false');
    fold.onclick = () => { state.settings.sheetChart = !state.settings.sheetChart; save(); renderLibrary(); };
    const strip = el('div', 'sh-strip');
    const stats = sheetUI.panel === 'stats', open = state.settings.sheetChart;
    strip.append(...(open ? [swap, ...(stats ? [] : [tabs])] : []), more, fold);
    chart.append(strip);
    chart.classList.toggle('folded', !state.settings.sheetChart);
    if (open && stats) { const box = el('div', 'sh-statbox'); chart.append(box); queueMicrotask(() => { if (box.isConnected) { box.append(...statControls(wrap, s)); statPaint(wrap, s); } }); } else if (open) {
      const row = el('div', 'sh-crow'), left = el('div', 'sh-cleft');
      left.append(chartHover(el('div', 'sh-chart')), el('p', 'set-hint sh-cnote')); row.append(left, chartOpts(wrap, s));
      chart.append(chartControls(wrap, s), row);
    }
    wrap.append(bar, fxRow, scroll, chart);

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
      if (!td) return sheetPickHead(wrap, s, scroll, e);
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
      if (mod && (k === 'a' || k === 'A')) { e.preventDefault(); e.stopPropagation(); return sheetPickAll(wrap, s); }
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
      empty.append(el('h2', null, 'Sheets'), el('p', null, 'Tables with formulas (=SUM(B2:B9), =AVERAGE, =STDEV, =LOG…), graphs of every kind with margins of error, and statistics: t tests, ANOVA, Fisher and more. Import a CSV or a plate reader file, or make one from a FASTA file.'), b);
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
      b.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [pvHideRow(s.id, renderLibrary, 'this sheet'), boxRow(s.id)]); };
      side.append(b);
    }
    const add = el('button', 'btn ghost lib-side-add', '+ New sheet');
    add.onclick = () => { newSheet(); renderLibrary(); };
    side.append(add);
  }
  window.heliumDiagnostics.sheet = () => { const s = curSheet(); return s ? { id: s.id, name: s.name, cells: { ...s.cells }, values: { ...sheetUI.values }, chart: { ...s.chart }, sel: { ...sheetUI.sel } } : null; };
