  // ---------- Library → Sheets: the charts ----------
  // What to draw comes from sheet.js (chartData); here it becomes an SVG string made of fixed shapes,
  // numbers and escaped text. On the page it has the theme's colours, as a picture (copied, saved,
  // on a note or a card) it is always dark on white. A chart without chosen cells shows the sheet's
  // first block of numbers and grows with it.
  const CHART_CARD_MENU_MAX = 25; // cards offered by "Put on a card…"
  const CHART_NAME_MAX = 60;
  const CHART_PIC = [900, 480]; // a picture's size, before it is doubled
  const CHART_H = [220, 0.36, 380], CHART_MIN_W = 420, CHART_MAX_W = 1400; // on the page: as wide as there is room; at least, share of the window's height, at most
  const CHART_DOTS_MAX = 120; // a line with more points than this has no marks on it
  const CHART_NAMES_MAX = 24; // names in the legend, then "+ 5 more"
  const CHART_TYPES = [['bar', 'Bar'], ['line', 'Line'], ['scatter', 'Scatter'], ['growth', 'Growth curve (log scale)']];
  const CHART_X = [['', 'Bottom axis: automatic'], ['first', 'Bottom axis: first column'], ['count', 'Bottom axis: count the rows']];
  const CHART_COLOURS = ['#5b7cfa', '#e5484d', '#4cc38a', '#f2994a', '#bb6bd9', '#2f9fb8', '#c9a24a', '#8a90a0'];
  const CHART_PAPER = { back: '#ffffff', text: '#1b1d22', soft: '#5f6573', grid: '#e4e6eb', axis: '#9aa0ad' };
  const CHART_PAGE = { back: 'none', text: 'var(--text)', soft: 'var(--muted)', grid: 'color-mix(in srgb, var(--text) 13%, transparent)', axis: 'color-mix(in srgb, var(--text) 42%, transparent)' };
  const chartUI = { drawn: null }; // the chart on the page, for the hover: replaced by each drawing
  const chartColour = (i) => CHART_COLOURS[i % CHART_COLOURS.length];
  const textW = (t, size = 11) => String(t).length * size * 0.56; // near enough for margins, without asking the page

  // the cells a chart reads: the chosen ones, or what there is
  const chartCells = (ch, values) => (ch.from && ch.to ? [ch.from, ch.to] : Sheet.chartRange(values));
  function chartNumbers(ch, values) {
    const cells = chartCells(ch, values);
    return cells && Sheet.chartData(values, cells[0], cells[1], { x: ch.x || '', by: ch.by === 'rows' ? 'rows' : 'cols', sort: ch.type === 'scatter' ? 'scatter' : ch.type !== 'bar' });
  }
  // a mark for each series, so that they differ by more than colour
  function chartMark(i, x, y, r) {
    const f = (n) => n.toFixed(1), fill = `fill="${chartColour(i)}"`;
    const way = i % 4;
    if (way === 1) return `<rect x="${f(x - r)}" y="${f(y - r)}" width="${f(r * 2)}" height="${f(r * 2)}" ${fill}/>`;
    if (way === 2) return `<path d="M${f(x)} ${f(y - r * 1.25)}L${f(x + r * 1.2)} ${f(y + r)}L${f(x - r * 1.2)} ${f(y + r)}Z" ${fill}/>`;
    if (way === 3) return `<path d="M${f(x)} ${f(y - r * 1.4)}L${f(x + r * 1.4)} ${f(y)}L${f(x)} ${f(y + r * 1.4)}L${f(x - r * 1.4)} ${f(y)}Z" ${fill}/>`;
    return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" ${fill}/>`;
  }
  // { svg, points, notes }: the drawing, where its points are (for the hover) and what to say about it
  function chartDraw(s, values, W = CHART_PIC[0], H = CHART_PIC[1], C = CHART_PAPER) {
    const ch = s.chart, d = chartNumbers(ch, values), log = ch.type === 'growth', bars = ch.type === 'bar';
    const f = (n) => n.toFixed(1);
    const text = (x, y, t, more = '') => `<text x="${f(x)}" y="${f(y)}" fill="${C.soft}" ${more}>${escH(t)}</text>`;
    const out = (inner, about, rest = {}) => ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escH(about)}" font-family="system-ui, sans-serif" font-size="11"><rect width="${W}" height="${H}" fill="${C.back}"/>${ch.title ? `<text x="${f(W / 2)}" y="24" text-anchor="middle" font-size="14" font-weight="600" fill="${C.text}">${escH(ch.title)}</text>` : ''}${inner}</svg>`, points: [], notes: [], ...rest });
    const say = (t) => out(text(W / 2, H / 2, t, 'text-anchor="middle" font-size="13"'), t);
    if (!d) return say('Type some numbers and they are charted here');
    if (!d.series.length) return say('There are no numbers in the chosen cells');
    const good = (v) => v !== null && (!log || v > 0);
    const all = d.series.flatMap((r) => r.values).filter(good);
    if (!all.length) return say('A log scale needs numbers above zero');
    const notes = [];
    if (d.left.length) notes.push(`${d.left.slice(0, 4).join(', ')}${d.left.length > 4 ? '…' : ''}: no numbers, so not drawn.`);
    const under = d.series.reduce((k, r) => k + r.values.filter((v) => v !== null && !good(v)).length, 0);
    if (under) notes.push(`${plural(under, 'value')} of zero or less left out: a log scale cannot show them.`);

    // the side axis. It starts at 0 unless the numbers are close together and far from it
    let lo = all.reduce((a, b) => Math.min(a, b)), hi = all.reduce((a, b) => Math.max(a, b)), yt;
    if (log) yt = Sheet.logTicks(lo, hi);
    else {
      if (bars || (lo > 0 && lo < hi * 0.8)) lo = Math.min(0, lo);
      if (bars || (hi < 0 && hi > lo * 0.8)) hi = Math.max(0, hi);
      if (lo === hi) { const by = Math.abs(lo) * 0.1 || 1; lo -= by; hi += by; }
      yt = Sheet.ticks(lo, hi, 5);
      if (yt[yt.length - 1] < hi) yt.push(Number((yt[yt.length - 1] + (yt[1] - yt[0])).toPrecision(12)));
    }
    const tf = (v) => (log ? Math.log10(v) : v), ylo = tf(yt[0]), yhi = tf(yt[yt.length - 1]);

    // the names, in rows above the plot
    const named = d.series.length > 1 || d.header, yName = ch.yName || (!named || d.series.length > 1 ? '' : d.series[0].name);
    const L = 16 + Math.max(...yt.map((t) => textW(Sheet.show(t)))) + (yName || log ? 20 : 4), R = W - 20;
    let g = '', lx = L, ly = ch.title ? 48 : 20;
    if (named) {
      const names = d.series.slice(0, CHART_NAMES_MAX).map((r) => (r.name.length > 24 ? `${r.name.slice(0, 23)}…` : r.name));
      if (d.series.length > CHART_NAMES_MAX) names.push(`+ ${d.series.length - CHART_NAMES_MAX} more`);
      names.forEach((n, i) => {
        const w = 18 + textW(n, 12) + 14;
        if (lx + w > R && lx > L) { lx = L; ly += 18; }
        if (i < CHART_NAMES_MAX) g += bars ? `<rect x="${f(lx)}" y="${ly - 9}" width="10" height="10" rx="2" fill="${chartColour(i)}"/>` : chartMark(i, lx + 5, ly - 4, 4);
        g += `<text x="${f(lx + 16)}" y="${ly}" font-size="12" fill="${C.text}">${escH(n)}</text>`;
        lx += w;
      });
      ly += 16;
    } else ly = ch.title ? 40 : 16;
    const T = ly, xName = d.xName && !/^(Column [A-Z]+|Row \d+)$/.test(d.xName) ? d.xName : '', B = H - (xName ? 44 : 28);
    const y = (v) => T + (B - T) * (1 - (tf(v) - ylo) / (yhi - ylo || 1));

    // the bottom axis: numbers where they belong, or one place for each row
    const n = d.labels.length, real = !bars && !!d.xs;
    let xlo = real ? Math.min(...d.xs) : 0, xhi = real ? Math.max(...d.xs) : n - 1;
    if (xlo === xhi) { xlo -= 1; xhi += 1; }
    const slot = (R - L) / n, inset = bars ? 0 : 10;
    const x = (i) => (bars ? L + slot * (i + 0.5) : L + inset + (R - L - inset * 2) * ((real ? d.xs[i] : i) - xlo) / (xhi - xlo));
    for (const t of yt) g += `<line x1="${f(L)}" x2="${f(R)}" y1="${f(y(t))}" y2="${f(y(t))}" stroke="${C.grid}"/>${text(L - 8, y(t) + 4, Sheet.show(t), 'text-anchor="end"')}`;
    if (real) {
      for (const t of Sheet.ticks(xlo, xhi, Math.max(2, Math.min(10, Math.floor((R - L) / 70))))) {
        if (t < xlo - 1e-9 || t > xhi + 1e-9) continue;
        const at = L + inset + (R - L - inset * 2) * (t - xlo) / (xhi - xlo);
        g += `<line x1="${f(at)}" x2="${f(at)}" y1="${f(B)}" y2="${f(B + 4)}" stroke="${C.axis}"/>${text(at, B + 17, Sheet.show(t), 'text-anchor="middle"')}`;
      }
    } else {
      const short = d.labels.map((t) => (t.length > 16 ? `${t.slice(0, 15)}…` : t)), room = n > 1 ? x(1) - x(0) : R - L;
      const every = Math.max(1, Math.ceil((short.reduce((w, t) => Math.max(w, textW(t)), 0) + 10) / room));
      short.forEach((t, i) => { if (i % every === 0) g += text(x(i), B + 17, t, 'text-anchor="middle"'); });
    }
    g += `<line x1="${f(L)}" x2="${f(R)}" y1="${f(B)}" y2="${f(B)}" stroke="${C.axis}"/><line x1="${f(L)}" x2="${f(L)}" y1="${T}" y2="${f(B)}" stroke="${C.axis}"/>`;
    if (xName) g += text((L + R) / 2, H - 8, xName.slice(0, CHART_NAME_MAX), 'text-anchor="middle" font-size="12"');
    if (yName || log) { const m = f((T + B) / 2); g += `<text x="14" y="${m}" transform="rotate(-90 14 ${m})" text-anchor="middle" font-size="12" fill="${C.soft}">${escH(yName ? `${yName}${log ? ' (log)' : ''}` : 'log scale')}</text>`; }

    const zero = log ? B : y(Math.min(Math.max(0, yt[0]), yt[yt.length - 1])), bw = slot * 0.8 / d.series.length;
    d.series.forEach((sr, si) => {
      const col = chartColour(si);
      if (bars) return sr.values.forEach((v, i) => { if (v !== null) g += `<rect x="${f(x(i) - slot * 0.4 + bw * si)}" y="${f(Math.min(y(v), zero))}" width="${f(Math.max(0.6, bw - (bw > 4 ? 1.5 : 0)))}" height="${f(Math.max(0.5, Math.abs(zero - y(v))))}" rx="${bw > 8 ? 2 : 0}" fill="${col}"/>`; });
      const pts = sr.values.map((v, i) => (good(v) ? [x(i), y(v)] : null));
      if (ch.type !== 'scatter') {
        let path = '', pen = false;
        for (const p of pts) { if (p) path += `${pen ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`; pen = !!p; }
        g += `<path d="${path}" fill="none" stroke="${col}" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"/>`;
      }
      // a single point between two gaps has no line, so it always gets its mark
      pts.forEach((p, i) => { if (p && (ch.type === 'scatter' || n <= CHART_DOTS_MAX || (!pts[i - 1] && !pts[i + 1]))) g += chartMark(si, p[0], p[1], ch.type === 'scatter' ? 4 : 3.2); });
      return undefined;
    });
    const points = d.labels.map((label, i) => ({ x: x(i), label: d.first ? `${xName} ${label}`.trim() : `${ch.by === 'rows' ? 'Column' : 'Row'} ${label}`, items: d.series.map((sr, si) => ({ name: sr.name, colour: chartColour(si), value: sr.values[i], y: good(sr.values[i]) ? y(sr.values[i]) : null })).filter((k) => k.value !== null) }));
    const kind = CHART_TYPES.find(([t]) => t === ch.type)[1];
    return out(g, `${ch.title || 'Chart'}. ${kind}: ${d.series.map((r) => r.name).slice(0, 8).join(', ')}; ${plural(n, 'point')}`, { points, notes, data: d, top: T, bottom: B, W });
  }

  // ---- on the page ----
  function chartPaint(wrap, s, table) {
    if (!state.settings.sheetChart) { chartUI.drawn = null; return; }
    const box = wrap.querySelector('.sh-chart');
    const drawn = chartDraw(s, sheetUI.values, Math.round(Math.max(CHART_MIN_W, Math.min(CHART_MAX_W, box.clientWidth || CHART_PIC[0]))), Math.round(Math.max(CHART_H[0], Math.min(CHART_H[2], window.innerHeight * CHART_H[1]))), CHART_PAGE);
    chartUI.drawn = drawn;
    box.querySelector('.sh-svg').innerHTML = drawn.svg; // made above from numbers, fixed shapes and escaped text
    box.querySelector('.sh-tip').hidden = true;
    const ch = s.chart, cells = chartCells(ch, sheetUI.values), range = cells ? `${cells[0]}:${cells[1]}` : '', d = drawn.data;
    const field = wrap.querySelector('.sh-crange');
    if (document.activeElement !== field) field.value = ch.from && ch.to ? range : '';
    field.placeholder = range ? `All the numbers (${range})` : 'Cells, such as A1:C9';
    const axis = !d ? '' : d.first ? `${ch.by === 'rows' ? `Row ${d.axis + 1}` : `Column ${Sheet.colName(d.axis)}`} is the bottom axis.` : `The ${ch.by === 'rows' ? 'columns' : 'rows'} are counted along the bottom.`;
    wrap.querySelector('.sh-cnote').textContent = [d && `Drawn from ${d.box.join(':')}.`, axis, ...drawn.notes].filter(Boolean).join(' ');
    if (cells && d) chartShowCells(table, ch, d);
  }
  // in the sheet: a frame around the charted cells, and each series' colour on its letter or number
  function chartShowCells(table, ch, d) {
    const p = Sheet.parseRef(d.box[0]), q = Sheet.parseRef(d.box[1]);
    const c0 = Math.min(p.c, q.c), c1 = Math.max(p.c, q.c), r0 = Math.min(p.r, q.r), r1 = Math.max(p.r, q.r);
    const cell = (c, r) => { const tr = table.rows[r + 1]; return tr && tr.cells[c + 1]; };
    for (let c = c0; c <= c1; c++) { const a = cell(c, r0), b = cell(c, r1); if (a) a.classList.add('ch-t'); if (b) b.classList.add('ch-b'); }
    for (let r = r0; r <= r1; r++) { const a = cell(c0, r), b = cell(c1, r); if (a) a.classList.add('ch-l'); if (b) b.classList.add('ch-r'); }
    d.series.forEach((sr, i) => { const th = ch.by === 'rows' ? table.rows[sr.at + 1] && table.rows[sr.at + 1].cells[0] : table.rows[0].cells[sr.at + 1]; if (th) { th.classList.add('ch-s'); th.style.setProperty('--ch', chartColour(i)); } });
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
      if (!d || !d.points.length || !r.width) return hide();
      const k = r.width / d.W, at = (e.clientX - r.left) / k, up = (e.clientY - r.top) / k;
      if (up < d.top - 6 || up > d.bottom + 20) return hide();
      const near = d.points.reduce((a, b) => (Math.abs(b.x - at) < Math.abs(a.x - at) ? b : a));
      if (!near.items.length) return hide();
      const rows = near.items.slice(0, 12).map((i) => { const p = el('div', 'sh-tiprow'), dot = el('i'); dot.style.background = i.colour; p.append(dot, el('span', null, i.name), el('b', null, Sheet.show(i.value))); return p; });
      tip.replaceChildren(el('div', 'sh-tiphead', near.label), ...rows);
      line.hidden = tip.hidden = false;
      line.style.left = `${near.x * k}px`; line.style.top = `${d.top * k}px`; line.style.height = `${(d.bottom - d.top) * k}px`;
      const right = near.x * k + 14 + tip.offsetWidth > r.width;
      tip.style.left = `${right ? Math.max(0, near.x * k - 14 - tip.offsetWidth) : near.x * k + 14}px`; tip.style.top = `${(d.top + 4) * k}px`;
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
  function chartControls(wrap, s) {
    const change = (what) => { Object.assign(s.chart, what); for (const k of ['x', 'by', 'yName']) if (!s.chart[k]) delete s.chart[k]; sheetTouch(s); sheetPaint(wrap, s); };
    const pick = (cls, label, list, now, fn) => { const n = el('select', cls); n.setAttribute('aria-label', label); for (const [v, l] of list) n.append(new Option(l, v)); n.value = now; n.onchange = () => fn(n.value); return n; };
    const write = (cls, label, now, max, fn) => { const n = el('input', `plain-input ${cls}`); n.placeholder = label; n.setAttribute('aria-label', label); n.value = now; n.maxLength = max; if (fn) n.oninput = () => fn(n.value); return n; };
    const type = pick('lib-sort', 'Kind of chart', CHART_TYPES, s.chart.type, (v) => change({ type: v }));
    const title = write('sh-ctitle', 'Chart title', s.chart.title, 120, (v) => change({ title: v }));
    const range = write('sh-crange', 'Cells', '', 20);
    range.title = 'The cells the chart is drawn from, such as A1:D9. Leave it empty for all the numbers; the chart then grows as you add rows';
    const put = () => {
      const r = readRange(range.value);
      if (!r) { range.value = s.chart.from ? `${s.chart.from}:${s.chart.to}` : ''; return toast('Write the cells as A1:D9, or leave it empty for all the numbers.'); }
      if (r[0] !== s.chart.from || r[1] !== s.chart.to) change({ from: r[0], to: r[1] });
      return undefined;
    };
    range.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); put(); } };
    range.onblur = put;
    const use = el('button', 'btn', 'Chart this');
    use.title = 'Chart the selected cells. With one cell selected: the whole block around it';
    use.onclick = () => {
      const { c0, c1, r0, r1 } = selRange(), v = sheetUI.values;
      const one = c0 === c1 && r0 === r1, cells = one ? Sheet.blockAround(v, c0, r0) : [Sheet.refName(c0, r0), Sheet.refName(c1, r1)];
      const d = cells && Sheet.chartData(v, cells[0], cells[1], { by: s.chart.by });
      if (!d || !d.series.length) return toast(cells ? `There are no numbers in ${cells[0]}:${cells[1]}. Select the cells with your numbers first.` : 'This cell is empty. Select the cells with your numbers first.');
      // the block a new chart shows by itself: leave it open, so that it grows with the rows
      const open = one && String(Sheet.chartRange(v)) === String(cells);
      return change(open ? { from: '', to: '' } : { from: cells[0], to: cells[1] });
    };
    const main = el('div', 'lib-bar sh-cbar');
    main.append(type, title, range, use);
    const more = el('div', 'lib-bar sh-copts');
    const axis = pick('lib-sort sh-cx', 'Bottom axis', CHART_X, s.chart.x || '', (v) => change({ x: v }));
    const by = pick('lib-sort sh-cby', 'What each line or colour is', [['', 'Each column is a series'], ['rows', 'Each row is a series']], s.chart.by || '', (v) => change({ by: v }));
    const side = write('sh-cy', 'Side axis name', s.chart.yName || '', CHART_NAME_MAX, (v) => change({ yName: v }));
    more.append(axis, by, side);
    const pic = el('button', 'btn ghost', 'Picture ▾');
    pic.id = 'sh-pic';
    pic.title = 'The chart as a picture, dark on white';
    pic.setAttribute('aria-haspopup', 'menu');
    pic.onclick = () => {
      const r = pic.getBoundingClientRect();
      showMenu(r.left, r.bottom + 4, [['Copy picture', 'copy'], ['Save as PNG…', 'save'], ['Put on notes', 'notes']].map(([label, how]) => ({ label, fn: () => chartAction(s, how) })).concat({ label: 'Put on a card…', fn: () => chartCardMenu(s, r.left, r.bottom + 4) }));
    };
    more.append(pic);
    return [main, more];
  }

  // ---- as a picture ----
  async function chartPng(svgText) {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = url; });
      const c = el('canvas');
      c.width = CHART_PIC[0] * 2; c.height = CHART_PIC[1] * 2;
      const g = c.getContext('2d');
      g.scale(2, 2);
      g.drawImage(img, 0, 0);
      return await new Promise((r) => c.toBlob(r, 'image/png'));
    } finally { URL.revokeObjectURL(url); }
  }
  async function chartAction(s, how) {
    const blob = await chartPng(chartDraw(s, sheetUI.values).svg).catch(() => null);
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
