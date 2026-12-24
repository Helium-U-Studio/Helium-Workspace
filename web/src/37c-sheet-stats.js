  // ---------- Library → Sheets: the statistics ----------
  // What a test finds is worked out in analyse.js (pure), again after every change of a cell, so what
  // is shown is never from old numbers. The choice of test is kept with the sheet (s.stat).
  const STAT_PLACES_MAX = 25; // cards offered by "Put on a card…"
  const STAT_WAIT_MS = 150; // after a key in one of its fields: a test of many groups takes a moment
  let statTimer = 0;

  // a small window over everything; closes with ✕, Escape or a press beside it
  function shWindow(title, cls) {
    const over = el('div', 'overlay'), box = el('div', `modal ${cls}`), head = el('div', 'modal-head'), h = el('h2', null, title), x = el('button', 'icon-btn', '✕');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    x.type = 'button'; x.setAttribute('aria-label', 'Close');
    const close = () => over.remove();
    x.onclick = close;
    over.addEventListener('mousedown', (e) => { if (e.target === over) close(); });
    over.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } });
    head.append(h, x); box.append(head); over.append(box); document.body.append(over);
    queueMicrotask(() => { const f = box.querySelector('input, select, .btn') || x; f.focus(); });
    return { box, close };
  }

  function statControls(wrap, s) {
    s.stat = Analyse.clean(s.stat);
    const change = (what, now = true) => {
      Object.assign(s.stat, what); s.stat = Analyse.clean(s.stat); sheetTouch(s);
      clearTimeout(statTimer);
      if (now) statPaint(wrap, s); else statTimer = setTimeout(() => { if (wrap.isConnected) statPaint(wrap, s); }, STAT_WAIT_MS);
    };
    const main = el('div', 'lib-bar sh-cbar'), more = el('div', 'lib-bar sh-copts');
    main.append(shPick('lib-sort sh-test', 'Test', Analyse.TESTS, s.stat.test, (v) => { change({ test: v }, false); statRepaint(wrap, s); }), ...shCells(s, () => s.stat, (r) => { delete s.stat.from; delete s.stat.to; change(r.from ? r : {}); }, 'Test this'));
    const needs = Analyse.TEST.get(s.stat.test).needs, names = statGroups(s), pick = (key, label, list) => more.append(statField(label, shPick('lib-sort', label, list, s.stat[key] || '', (v) => change({ [key]: v }))));
    const number = (key, label, start) => { const n = el('input', 'plain-input sh-num'); n.inputMode = 'decimal'; n.value = s.stat[key] === undefined ? String(start) : String(s.stat[key]); n.setAttribute('aria-label', label); n.onkeydown = (e) => e.stopPropagation(); n.oninput = () => { const v = Number(n.value.trim().replace(',', '.')); const ok = n.value.trim() !== '' && Number.isFinite(v); n.classList.toggle('bad', !ok); if (ok) change({ [key]: key === 'share' || key === 'target' ? (v > 1 ? v / 100 : v) : v }, false); }; more.append(statField(label, n)); };
    const all = names.map((n) => [n, n]);
    if (needs.includes('ab')) { pick('a', 'First', [['', names[0] || '–'], ...all.slice(1)]); pick('b', 'Second', [['', names[1] || '–'], ...all.filter((n) => n[0] !== names[1])]); }
    if (needs.includes('a')) pick('a', 'Group', [['', 'Every group'], ...all]);
    if (needs.includes('mu')) number('mu', 'Against', 0);
    if (needs.includes('share')) number('share', 'Against a share of', 0.5);
    if (needs.includes('post')) pick('post', 'Then compare with', [['', Stats.POST.tukey], ...Analyse.POST_ANOVA.slice(1).map((k) => [k, Stats.POST[k]])]);
    if (needs.includes('ctl')) pick('ctl', 'Only against', [['', 'Every pair'], ...all]);
    if (needs.includes('y')) { const t = statColumns(s).filter((c) => c.numbers > c.words).map((c) => c.name); pick('y', 'What is explained', [['', t[t.length - 1] || '–'], ...t.slice(0, -1).map((n) => [n, n])]); }
    if (needs.includes('model')) pick('model', 'Curve', [['', Stats.MODELS.growth.name], ...Object.entries(Stats.MODELS).filter(([k]) => k !== 'growth').map(([k, m]) => [k, m.name])]);
    if (needs.includes('win')) number('win', 'Readings in the steepest stretch', 5);
    if (needs.includes('d')) number('d', 'Difference, in SDs', 0.8);
    if (needs.includes('target')) number('target', 'Chance of finding it (%)', 80);
    if (needs.includes('kind')) pick('kind', 'Design', [['', 'Two groups'], ['paired', 'Pairs']]);
    const out = el('div', 'sh-stat'); out.setAttribute('aria-live', 'polite');
    return more.childElementCount ? [main, more, out] : [main, out];
  }
  function statField(label, node) { const l = el('label', 'sh-field'); l.append(el('span', null, label), node); return l; }
  const statCells = (s) => Plot.cellsOf({ from: s.stat.from || '', to: s.stat.to || '' }, sheetUI.values);
  function statColumns(s) { const c = statCells(s), t = c && Sheet.columns(sheetUI.values, c[0], c[1]); return t ? t.cols : []; }
  function statGroups(s) { const c = statCells(s), g = c && Plot.readGroups({ type: 'means', from: c[0], to: c[1] }, sheetUI.values); return g && g.panels.length ? g.panels[0].groups.map((r) => r.name) : []; }
  // the controls again, after another test was chosen
  function statRepaint(wrap, s) { const old = wrap.querySelector('.sh-statbox'); if (!old) return; const box = el('div', 'sh-statbox'); box.append(...statControls(wrap, s)); old.replaceWith(box); statPaint(wrap, s); const t = box.querySelector('.sh-test'); if (t) t.focus(); }

  function statTable(t, onPick) {
    const box = el('div', 'sh-stabox'), table = el('table', 'sh-stable'), head = el('tr');
    if (t.name) box.append(el('h4', null, t.name));
    for (const h of t.head) { const c = el('th', null, h); c.scope = 'col'; head.append(c); }
    table.append(head);
    t.rows.forEach((r, i) => {
      const tr = el('tr');
      r.forEach((c, j) => { const td = el('td', /^[<−-]?\s?[\d.,]+(e[+-]?\d+)?%?$/.test(c) ? 'num' : ''); if (onPick && j === 0) { const b = el('button', 'link', c); b.type = 'button'; b.onclick = () => onPick(t.picks[i]); td.append(b); } else td.textContent = c; tr.append(td); });
      table.append(tr);
    });
    const scroll = el('div', 'sh-stscroll'); scroll.append(table); box.append(scroll);
    return box;
  }
  function statPaint(wrap, s) {
    const out = wrap.querySelector('.sh-stat');
    if (!out) return;
    const c = s.stat.test === 'power' ? null : statCells(s), field = wrap.querySelector('.sh-crange');
    if (field && document.activeElement !== field) { field.value = s.stat.from ? `${s.stat.from}:${s.stat.to}` : ''; field.placeholder = c ? `All the numbers (${c[0]}:${c[1]})` : 'Cells, such as A1:C9'; }
    let r;
    try { r = Analyse.run(s.stat, sheetUI.values); } catch (e) {
      const known = e instanceof Stats.StatsError; // anything else is a fault of Helium's: said plainly, with the detail in the console
      if (!known) console.error('statistics', e);
      out.replaceChildren(el('p', 'sh-lead dim', known ? e.message : 'This could not be worked out. Nothing on the sheet was changed.'));
      return;
    }
    const go = (test) => { s.stat = Analyse.clean({ ...s.stat, test }); sheetTouch(s); statRepaint(wrap, s); };
    const bar = el('div', 'lib-bar sh-sbar'), act = (label, tip, fn, cls = 'btn ghost') => { const b = el('button', cls, label); b.type = 'button'; b.title = tip; b.onclick = fn; bar.append(b); return b; };
    if (r.test !== 'auto') {
      if (r.sheet) act('Compare these numbers', 'A new sheet with one row for each well, a graph and the tests for it', () => statSheet(s, r.sheet), 'btn primary');
      if (r.graph) act('Show on the graph', 'A graph that shows this', () => statGraph(s, r.graph), r.sheet ? 'btn ghost' : 'btn primary');
      act('Copy', 'The result as text and tables, for Word, Excel or a report', () => statCopy(r));
      const put = act('Put it in ▾', 'The result with its tables, in a note, a document or a card', () => { const b = put.getBoundingClientRect(); showMenu(b.left, b.bottom + 4, [{ label: 'A new note', fn: () => statPut(r, 'note') }, { label: 'A new document', fn: () => statPut(r, 'doc', s) }, { label: 'A new sheet', fn: () => statSheet(s, { name: r.title, rows: r.tables.flatMap((t) => [...(t.name ? [[t.name]] : []), t.head, ...t.rows, []]) }) }, { label: 'A card…', fn: () => statCard(r, b.left, b.bottom + 4) }]); });
      put.setAttribute('aria-haspopup', 'menu');
    }
    out.replaceChildren(el('p', 'sh-lead', r.lead), ...(bar.childElementCount ? [bar] : []), ...r.tables.map((t) => statTable(t, t.picks && go)), ...(r.notes.length ? [(() => { const u = el('ul', 'sh-snotes'); for (const n of [...new Set(r.notes)]) u.append(el('li', null, n)); return u; })()] : []));
  }

  // ---- what can be done with a result ----
  async function statCopy(r) {
    const text = Analyse.toText(r);
    try {
      if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([Analyse.toHtml(r)], { type: 'text/html' }) })]); else await navigator.clipboard.writeText(text);
      toast('Copied, with its tables.');
    } catch { try { await navigator.clipboard.writeText(text); toast('Copied as text.'); } catch { toast('Could not copy.'); } }
  }
  function statGraph(s, graph) {
    const c = { ...Plot.clean({ ...graph, from: s.stat.from, to: s.stat.to }) }, before = snapshot(), at = s.charts.length < SHEET_CHARTS_MAX ? s.charts.length : s.chartAt;
    // an untouched first graph is used, not left behind
    const blank = s.charts.length === 1 && !s.chart.title && !s.chart.from && Object.keys(s.chart).length <= 4, i = blank ? 0 : at;
    s.charts[i] = c; s.chartAt = i; s.chart = c; sheetUI.panel = 'graph'; sheetTouch(s); renderLibrary(); undoable('Made a graph', before);
  }
  function statSheet(s, sheet) {
    const t = newSheet(`${s.name}: ${sheet.name}`.slice(0, 80), Sheet.fromRows(sheet.rows));
    if (!t) return;
    if (sheet.chart) { t.chart = t.charts[0] = Plot.clean(sheet.chart); sheetUI.panel = 'graph'; }
    save(); renderLibrary(); toast('Made a new sheet. Yours is unchanged.');
  }
  function statPut(r, where, s) {
    const html = sanitize(Analyse.toHtml(r));
    if (where === 'doc') return newDocument({ title: `${s.name}: ${r.title}`, html });
    const n = newNote(null, { w: 520, h: 360 });
    n.html = html; n.updated = new Date().toISOString(); save(); renderNotes();
    return undefined;
  }
  function statCard(r, x, y) {
    const cards = state.events.filter((e) => e.board && e.list);
    if (!cards.length) return toast('There are no board cards yet. Make one in Projects first.');
    const here = cards.filter((e) => e.board === state.boardId), list = [...here, ...cards.filter((e) => e.board !== state.boardId)].slice(0, STAT_PLACES_MAX);
    return showMenu(x, y, list.map((c) => ({ label: String(c.title || 'Untitled card').slice(0, 60), fn: () => { const before = snapshot(); c.desc = sanitize(`${c.desc || ''}${Analyse.toHtml(r)}`); save(); undoable(`Added to “${c.title || 'Untitled card'}”`, before); } })));
  }
