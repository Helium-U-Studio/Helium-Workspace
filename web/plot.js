// Graphs: from a sheet's cells and a graph's settings to an SVG string.
// Pure: no page, disk or clock, so every kind is unit-tested in Node. The SVG is made only of fixed
// shapes, numbers and escaped text. The numbers come from sheet.js, everything worked out from them
// (error bars, fits, p values) from stats.js, each time it is drawn, so nothing on it can be stale.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Sheet = node ? require('./sheet.js') : root.Sheet, Stats = node ? require('./stats.js') : root.Stats;

  // ---------- kinds ----------
  // reads: 'xy' a bottom axis and series; 'groups' each column a group of values; 'table' something else
  const TYPES = [
    ['Over time or dose', [['line', 'Line', 'xy'], ['growth', 'Growth curve (log scale)', 'xy'], ['scatter', 'Scatter', 'xy'], ['dose', 'Dose–response', 'xy'], ['area', 'Area', 'xy'], ['areas', 'Stacked area', 'xy'], ['bubble', 'Bubble', 'xy']]],
    ['Compare groups', [['means', 'Bars of means ± error', 'groups'], ['dots', 'Dots (every value)', 'groups'], ['box', 'Box plot', 'groups'], ['violin', 'Violin', 'groups'], ['paired', 'Before and after', 'groups']]],
    ['Bars', [['bar', 'Bar', 'xy'], ['stack', 'Stacked bar', 'xy'], ['share', 'Stacked to 100%', 'xy'], ['hbar', 'Sideways bar', 'xy']]],
    ['Parts of a whole', [['pie', 'Pie', 'xy'], ['donut', 'Donut', 'xy'], ['radar', 'Radar', 'xy']]],
    ['How values are spread', [['hist', 'Histogram', 'groups'], ['density', 'Density', 'groups'], ['ecdf', 'Cumulative', 'groups'], ['qq', 'Q–Q (is it normal?)', 'groups']]],
    ['Tables and models', [['heat', 'Heatmap', 'xy'], ['corr', 'Correlation table', 'groups'], ['pca', 'Principal components', 'groups'], ['survival', 'Survival (Kaplan–Meier)', 'groups'], ['volcano', 'Volcano', 'groups'], ['bland', 'Bland–Altman (two methods)', 'groups']]],
  ];
  const KIND = new Map(TYPES.flatMap(([, l]) => l.map(([id, name, reads]) => [id, { id, name, reads }])));
  const LINES = new Set(['line', 'growth', 'area', 'areas', 'dose']), POINTS = new Set(['scatter', 'dose', 'bubble']);

  // ---------- settings: every field a graph may have, all optional ----------
  const MAXN = 60;
  const PALETTES = {
    helium: ['Helium', ['#5b7cfa', '#e5484d', '#4cc38a', '#f2994a', '#bb6bd9', '#2f9fb8', '#c9a24a', '#8a90a0']],
    science: ['Paper', ['#e05a47', '#5a9bd5', '#3b7d44', '#a259a5', '#e0a030', '#3aa6a0', '#8c6d46', '#7a7f8a']],
    safe: ['Colour-blind safe', ['#0072b2', '#e69f00', '#009e73', '#d55e00', '#cc79a7', '#56b4e9', '#b8a800', '#7f7f7f']],
    deep: ['Deep', ['#3b4cc0', '#b40426', '#1b7837', '#762a83', '#bf812d', '#01665e', '#8c510a', '#4d4d4d']],
    soft: ['Soft', ['#8da0cb', '#fc8d62', '#66c2a5', '#e78ac3', '#a6d854', '#ffd92f', '#e5c494', '#b3b3b3']],
    grey: ['Greys', ['#2b2d33', '#8b909c', '#5a5f6b', '#b4b8c2', '#43464f', '#a0a4af', '#70757f', '#c8ccd4']],
  };
  const SCALES = { viridis: ['Viridis', ['#440154', '#414487', '#2a788e', '#22a884', '#7ad151', '#fde725']], heat: ['Heat', ['#fff5eb', '#fdbe85', '#fd8d3c', '#d94701', '#7f2704']], blue: ['Blue', ['#f7fbff', '#9ecae1', '#4292c6', '#08519c', '#08306b']], diverging: ['Blue to red', ['#2166ac', '#92c5de', '#f7f7f7', '#f4a582', '#b2182b']] };
  const pick = (list) => ({ list }), flag = { flag: true }, num = { num: true }, text = (n) => ({ text: n });
  const FITS = ['linear', 'poly2', 'poly3', 'loess', ...Object.keys(Stats.MODELS)];
  const FIELDS = {
    x: pick(['first', 'count']), by: pick(['rows']), sub: text(160), xName: text(MAXN), yName: text(MAXN),
    rep: pick(['avg', 'sep']), err: pick(['none', 'sd', 'sem', 'ci95', 'range']), errAs: pick(['bar', 'band']), pts: pick(['off', 'dots', 'lines']),
    logX: flag, logY: flag, y0: num, y1: num, x0: num, x1: num, pal: pick(Object.keys(PALETTES)), scale: pick(Object.keys(SCALES)), leg: pick(['top', 'right', 'off']), panels: flag, grid: pick(['off', 'both']),
    fit: pick(FITS), band: flag, eq: flag, sig: pick(Object.keys(Stats.POST)), ctl: text(MAXN), sigAs: pick(['p']), sigAll: flag, over: flag, bins: num, nums: flag, tell: pick(['off']), ref: num, italic: flag,
  };
  /* Any object to a graph's settings: unknown fields and values go, so a broken or hand-edited file
     cannot break the drawing */
  function clean(c) {
    const ch = c && typeof c === 'object' ? c : {}, out = { type: KIND.has(ch.type) ? ch.type : 'line', from: Sheet.parseRef(ch.from || '') ? ch.from : '', to: Sheet.parseRef(ch.to || '') ? ch.to : '', title: String(ch.title || '').slice(0, 120) };
    if (typeof ch.id === 'string' && /^[\w-]{1,64}$/.test(ch.id)) out.id = ch.id; // given when a document shows this graph (56b-office-tools.js)
    for (const [k, f] of Object.entries(FIELDS)) {
      const v = ch[k];
      if (f.list ? f.list.includes(v) : f.flag ? v === true : f.num ? Stats.isNum(v) : typeof v === 'string' && v !== '') out[k] = f.text ? v.slice(0, f.text) : v;
    }
    return out;
  }

  // ---------- drawing helpers ----------
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = (n) => (Math.round(n * 10) / 10).toString();
  const textW = (t, size = 11) => String(t).length * size * 0.56; // near enough for margins, without asking a page
  const cut = (t, n) => (String(t).length > n ? `${String(t).slice(0, n - 1)}…` : String(t));
  const show = (v) => (v !== 0 && Math.abs(v) < 1e-4 ? Number(v).toExponential(1) : Math.abs(v) >= 1e6 ? Number(v).toExponential(2).replace(/\.?0+e/, 'e') : Sheet.show(Number(Number(v).toPrecision(6))));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const minOf = (v) => v.reduce((a, b) => (b < a ? b : a), Infinity), maxOf = (v) => v.reduce((a, b) => (b > a ? b : a), -Infinity);
  const line = (x1, y1, x2, y2, col, more = '') => `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${col}" ${more}/>`;
  const label = (x, y, t, col, more = '') => `<text x="${f1(x)}" y="${f1(y)}" fill="${col}" ${more}>${esc(t)}</text>`;
  const box = (x, y, w, h, fill, more = '') => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(0, w))}" height="${f1(Math.max(0, h))}" fill="${fill}" ${more}/>`;
  function route(pts) { let d = '', pen = false; for (const p of pts) { if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) { d += `${pen ? 'L' : 'M'}${f1(p[0])} ${f1(p[1])}`; pen = true; } else pen = false; } return d; }
  const stroke = (pts, col, w = 2.25, more = '') => { const d = route(pts); return d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${more}/>` : ''; };
  const shape = (pts, col, op) => (pts.length > 2 ? `<path d="${route(pts)}Z" fill="${col}" fill-opacity="${op}"/>` : '');
  // a mark for each series, so that they differ by more than colour
  function mark(i, x, y, r, col, more = '') {
    const w = i % 4, a = `fill="${col}" ${more}`;
    if (w === 1) return `<rect x="${f1(x - r)}" y="${f1(y - r)}" width="${f1(r * 2)}" height="${f1(r * 2)}" ${a}/>`;
    if (w === 2) return `<path d="M${f1(x)} ${f1(y - r * 1.25)}L${f1(x + r * 1.2)} ${f1(y + r)}L${f1(x - r * 1.2)} ${f1(y + r)}Z" ${a}/>`;
    if (w === 3) return `<path d="M${f1(x)} ${f1(y - r * 1.4)}L${f1(x + r * 1.4)} ${f1(y)}L${f1(x)} ${f1(y + r * 1.4)}L${f1(x - r * 1.4)} ${f1(y)}Z" ${a}/>`;
    return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" ${a}/>`;
  }
  const whisker = (x, a, b, cap, col, w = 1.4) => line(x, a, x, b, col, `stroke-width="${w}"`) + line(x - cap, a, x + cap, a, col, `stroke-width="${w}"`) + line(x - cap, b, x + cap, b, col, `stroke-width="${w}"`);
  function blend(stops, t) {
    const p = Math.max(0, Math.min(1, t)) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(p)), k = p - i, h = (s, o) => parseInt(s.slice(o, o + 2), 16);
    return `#${[1, 3, 5].map((o) => Math.round(h(stops[i], o) * (1 - k) + h(stops[i + 1], o) * k).toString(16).padStart(2, '0')).join('')}`;
  }
  const inkOn = (hex) => { const v = [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16)); return v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11 > 140 ? '#1b1d22' : '#ffffff'; };
  // places beside each other for values that would lie on top of one another; the same each time
  function swarm(ys, r, room) {
    const put = [], out = new Array(ys.length).fill(0);
    ys.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0]).forEach(([y, i]) => {
      const near = put.filter((p) => Math.abs(p[1] - y) < r * 2); let x = 0;
      for (let k = 0; k < 60; k++) { const s = Math.ceil(k / 2) * r * (k % 2 ? 1 : -1) * 0.9; if (Math.abs(s) > room) { x = ((k * 37) % 100 / 50 - 1) * room; break; } if (near.every((p) => (p[0] - s) ** 2 + (p[1] - y) ** 2 >= (r * 1.85) ** 2)) { x = s; break; } }
      put.push([x, y]); out[i] = x;
    });
    return out;
  }

  // ---------- what the cells say ----------
  /* "KO 1", "KO 2" and "KO 3" are one group measured three times. By itself this needs at least two
     different names left (Gene 1, Gene 2, Gene 3 alone are three things), or the word replicate. */
  const REP = /^(.*?\S)[\s_.\-#(]*?(rep(?:licate)?|r|n|#)?[\s_.\-#]*(\d+)\)?$/i;
  function families(names, how) {
    const base = names.map((n) => { const m = REP.exec(n); return m && m[1].length > 1 ? [m[1].replace(/[\s_.\-#(]+$/, ''), /^rep/i.test(m[2] || '')] : [n, false]; });
    const by = new Map(); base.forEach(([b], i) => by.set(b, [...(by.get(b) || []), i]));
    const several = [...by.values()].some((l) => l.length > 1), sure = new Set(names).size < names.length || base.some((b) => b[1]);
    const merge = how === 'sep' ? false : how === 'avg' ? several : several && (by.size > 1 || sure);
    return merge ? [...by].map(([name, cols]) => ({ name: cols.length > 1 ? name : names[cols[0]], cols })) : names.map((name, i) => ({ name, cols: [i] }));
  }
  const cellsOf = (ch, values) => (ch.from && ch.to ? [ch.from, ch.to] : Sheet.chartRange(values));
  // for 'xy' kinds: { xs or labels, groups: [{ name, at, reps: [[…]], mean, lo, hi, n }] }
  function readXY(ch, values) {
    const c = cellsOf(ch, values); if (!c) return null;
    const log = POINTS.has(ch.type) ? 'scatter' : LINES.has(ch.type), d = Sheet.chartData(values, c[0], c[1], { x: ch.x || '', by: ch.by === 'rows' ? 'rows' : 'cols', sort: log });
    if (!d) return null;
    const whole = ['pie', 'donut', 'heat', 'bubble'].includes(ch.type);
    let xs = d.xs, labels = d.labels, series = d.series;
    // the same time written three times: three readings at that time
    if (xs && !whole && LINES.has(ch.type) && ch.rep !== 'sep' && new Set(xs).size < xs.length) {
      const at = [...new Set(xs)], where = at.map((x) => xs.map((v, i) => (v === x ? i : -1)).filter((i) => i >= 0)), most = Math.max(...where.map((w) => w.length));
      series = d.series.flatMap((s) => Array.from({ length: most }, (_, k) => ({ name: s.name, at: s.at, values: where.map((w) => (w[k] === undefined ? null : s.values[w[k]])) })));
      xs = at; labels = at.map((v) => Sheet.show(v));
    }
    const fam = whole ? series.map((s, i) => ({ name: s.name, cols: [i] })) : families(series.map((s) => s.name), ch.rep);
    const err = ch.err || 'sd';
    const groups = fam.map((g, i) => {
      const reps = g.cols.map((k) => series[k].values), mean = labels.map((_, r) => { const v = reps.map((q) => q[r]).filter(Stats.isNum); return v.length ? Stats.mean(v) : null; });
      const sp = labels.map((_, r) => Stats.spread(reps.map((q) => q[r]), err === 'none' ? '' : err));
      return { name: g.name, i, at: [...new Set(g.cols.map((k) => series[k].at))], reps, mean, spread: sp, n: reps.length };
    });
    return { ...d, xs, labels, groups, err };
  }
  // for 'groups' kinds: panels of groups of single values
  function readGroups(ch, values) {
    const c = cellsOf(ch, values); if (!c) return null;
    const t = Sheet.columns(values, c[0], c[1], { by: ch.by === 'rows' ? 'rows' : 'cols' }); if (!t || !t.cols.length) return { cols: [], panels: [], left: [], box: t && t.box };
    const words = t.cols.filter((k) => k.words > k.numbers), nums = t.cols.filter((k) => k.numbers > 0 && k.numbers >= k.words), out = { cols: t.cols, nums, words, box: t.box, header: t.header, left: [], long: false };
    // one row for each measurement, with a column that names its group: a panel for each column of numbers
    if (words.length && nums.length) {
      const w = words[0], names = [...new Set(w.raw.filter((v) => v !== null).map(String))];
      out.long = true; out.by = w;
      out.panels = nums.map((k) => ({ name: k.name, at: k.at, groups: names.map((name, i) => ({ name, i, at: [], raw: k.raw.filter((_, r) => w.raw[r] !== null && String(w.raw[r]) === name) })) }));
      out.left = words.slice(1).map((k) => k.name);
      return out;
    }
    let use = nums;
    const lead = nums[0];
    if (nums.length > 1 && (ch.x === 'first' || (ch.x !== 'count' && t.header && /^(time|hours?|hrs?|days?|min(ute)?s?|t|x|dose|conc(entration)?|sample|row|id|no\.?|#)\b/i.test(lead.name)))) { use = nums.slice(1); out.skipped = lead.name; }
    const fam = ['corr', 'pca', 'survival', 'volcano', 'bland', 'paired'].includes(ch.type) ? use.map((k, i) => ({ name: k.name, cols: [i] })) : families(use.map((k) => k.name), ch.rep);
    out.left.push(...t.cols.filter((k) => !nums.includes(k)).map((k) => k.name));
    out.panels = [{ name: '', groups: fam.map((g, i) => ({ name: g.name, i, at: g.cols.map((k) => use[k].at), raw: g.cols.flatMap((k) => use[k].raw), cols: g.cols.map((k) => use[k]) })) }];
    return out;
  }

  // ---------- axes ----------
  function niceTicks(lo, hi, count, log) {
    if (log) return Sheet.logTicks(lo, hi);
    const t = Sheet.ticks(lo, hi, count), step = t.length > 1 ? t[1] - t[0] : 1;
    while (t[t.length - 1] < hi - step * 1e-9) t.push(Number((t[t.length - 1] + step).toPrecision(12)));
    while (t[0] > lo + step * 1e-9) t.unshift(Number((t[0] - step).toPrecision(12)));
    return t;
  }
  // { lo, hi, ticks, at(v) → 0..1 }. Set ends (min, max) are kept to the letter; the rest is rounded out
  function axis(vals, { log = false, zero = false, min, max, count = 5, tight = false } = {}) {
    const v = vals.filter((x) => Stats.isNum(x) && (!log || x > 0));
    if (!v.length) return null;
    let lo = minOf(v), hi = maxOf(v);
    if (!log && !tight) { if (zero || (lo > 0 && lo < hi * 0.4)) lo = Math.min(0, lo); if (zero || (hi < 0 && hi > lo * 0.4)) hi = Math.max(0, hi); }
    if (Stats.isNum(min) && (!log || min > 0)) lo = min;
    if (Stats.isNum(max) && (!log || max > 0)) hi = max;
    if (!(hi > lo)) { const by = log ? 0 : Math.abs(lo) * 0.1 || 1; if (log) { lo /= 2; hi = lo * 4; } else { hi = lo + by; if (!Stats.isNum(min) && !zero) lo -= by; } }
    let t = niceTicks(lo, hi, count, log);
    if (!tight) { if (!Stats.isNum(min)) lo = t[0]; if (!Stats.isNum(max)) hi = t[t.length - 1]; }
    const eps = (hi - lo) * 1e-9; t = t.filter((x) => x >= lo - eps && x <= hi + eps);
    const g = log ? Math.log10 : (x) => x, a = g(lo), b = g(hi);
    return { lo, hi, log, ticks: t, at: (x) => (log && !(x > 0) ? NaN : (g(x) - a) / (b - a)) };
  }

  // ---------- the drawing ----------
  const PAPER = { back: '#ffffff', text: '#111318', soft: '#5f6573', grid: '#e8eaee', axis: '#111318' };
  const PIC = [900, 540];
  const LANE = 19; // px between two brackets
  const DOTS_MAX = 120, NAMES_MAX = 24, SIG_MAX = 12, HIST_MAX = 60;

  /* { svg, hits, notes, colours, box, ok }. hits: what is under the pointer, [{ l, r, t, b, x, guide, label, items }].
     colours: [[column, colour]] for the letters above the sheet. */
  function draw(chart, values, { W = PIC[0], H = PIC[1], C = PAPER } = {}) {
    const ch = clean(chart), kind = KIND.get(ch.type), notes = [], hits = [], pal = PALETTES[ch.pal || 'helium'][1], colour = (i) => pal[i % pal.length];
    let caption = '';
    const finish = (inner, about, rest = {}) => {
      const sub = ch.sub || (ch.tell === 'off' ? '' : caption);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(about)}" font-family="Inter, system-ui, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="11"><rect width="${W}" height="${H}" fill="${C.back}"/>${ch.title ? label(16, 24, cut(ch.title, Math.floor(W / 8.5)), C.text, 'font-size="15" font-weight="700"') : ''}${sub ? label(16, ch.title ? 41 : 20, cut(sub, Math.floor((W - 24) / 5.9)), C.soft, 'font-size="11"') : ''}${inner}</svg>`;
      return { svg, hits, notes, colours: [], W, H, ok: true, ...rest };
    };
    const say = (t) => { caption = ''; return finish(label(W / 2, H / 2, t, C.soft, 'text-anchor="middle" font-size="13"'), t, { ok: false }); };
    const headH = () => (ch.title ? 30 : 6) + (ch.sub || (ch.tell !== 'off' && caption) ? 18 : 0);

    // names of the series, above the plot or beside it; gives the room that is left
    const legend = (names, { right = false, marks = 'mark' } = {}) => {
      const top = headH(), list = names.slice(0, NAMES_MAX).map((n) => ({ ...n, t: cut(n.name, 26) }));
      if (names.length > NAMES_MAX) list.push({ t: `+ ${names.length - NAMES_MAX} more` });
      let g = '';
      const sample = (n, x, y) => (n.colour === undefined ? '' : marks === 'box' ? box(x, y - 9, 11, 11, n.colour, 'rx="2"') : (marks === 'line' ? line(x - 2, y - 4, x + 14, y - 4, n.colour, 'stroke-width="2.5"') : '') + mark(n.i, x + 6, y - 4, 4, n.colour));
      if (!list.length || ch.leg === 'off') return { g, T: top + 12, R: W - 18 };
      if (ch.leg === 'right' || (right && !ch.leg)) {
        const w = Math.min(W * 0.3, maxOf(list.map((n) => textW(n.t, 12))) + 34), x = W - w; let y = top + 26;
        for (const n of list) { if (y > H - 10) break; g += sample(n, x, y) + label(x + 20, y, n.t, C.text, `font-size="12" ${ch.italic ? 'font-style="italic"' : ''}`); y += 19; }
        return { g, T: top + 12, R: x - 14 };
      }
      let x = 18, y = top + 14;
      for (const n of list) { const w = 20 + textW(n.t, 12.5) + 20; if (x + w > W - 12 && x > 18) { x = 18; y += 18; } g += sample(n, x, y) + label(x + 19, y, n.t, C.text, `font-size="12" ${ch.italic ? 'font-style="italic"' : ''}`); x += w; }
      return { g, T: y + 14, R: W - 18 };
    };
    // panels in rows, with their axes. Each: { name, xa (axis or null), cats, ya, own (its own side axis) }
    const lay = (panels, room, { xName = '', yName = '', inset = 0 } = {}) => {
      const n = panels.length, wide = room.R - 40, cols = n === 1 ? 1 : Math.max(1, Math.min(n, Math.round(Math.sqrt(n * wide / Math.max(80, H - room.T) / 1.35)) || 1)), rows = Math.ceil(n / cols);
      const own = panels.some((p) => p.own), tickW = Math.max(...panels.map((p) => maxOf(p.ya.ticks.map((t) => textW(p.ya.text ? p.ya.text(t) : show(t))))), 8);
      const left = (yName ? 26 : 8) + tickW + 12, gapX = own ? tickW + 26 : 16, titleH = n > 1 || panels[0].name ? 22 : 0;
      const plotW = (room.R - left - gapX * (cols - 1)) / cols, lab = panels[0].cats ? panels[0].cats.map((t) => cut(t, 18)) : [], slot = panels[0].cats ? plotW / Math.max(1, panels[0].cats.length) : 0;
      const need = maxOf([0, ...lab.map((t) => textW(t))]) + 8, few = lab.length <= 30, tilt = panels[0].cats && need > slot && few && !panels[0].thin, down = (tilt ? Math.min(86, need * 0.55 + 18) : 20) + (xName ? 20 : 4);
      const gapY = own || panels[0].cats ? down - (xName ? 20 : 4) + 4 : 8, plotH = (H - room.T - down - rows * titleH - gapY * (rows - 1)) / rows;
      let g = '';
      panels.forEach((p, k) => {
        const c = k % cols, r = Math.floor(k / cols), L = left + c * (plotW + gapX), T = room.T + r * (plotH + gapY) + (r + 1) * titleH, B = T + plotH, R = L + plotW, low = own || panels[0].cats || k + cols >= n;
        Object.assign(p, { L, R, T, B, y: (v) => B - p.ya.at(v) * plotH, x: p.cats ? (i) => L + (plotW * (i + 0.5)) / p.cats.length : (v) => L + inset + p.xa.at(v) * (plotW - inset * 2), slot: p.cats ? plotW / p.cats.length : 0 });
        if (p.name) g += label((L + R) / 2, T - 8, cut(p.name, Math.floor(plotW / 7)), C.text, `text-anchor="middle" font-size="12.5" font-weight="650" ${ch.italic ? 'font-style="italic"' : ''}`);
        for (const t of p.ya.ticks) { const y = p.y(t); if (ch.grid !== 'off') g += line(L, y, R, y, C.grid); if (c === 0 || own) g += line(L - 4, y, L, y, C.axis) + label(L - 8, y + 4, p.ya.text ? p.ya.text(t) : show(t), C.soft, 'text-anchor="end"'); }
        if (p.xa) {
          const each = Math.max(1, Math.ceil(p.xa.ticks.reduce((w, t) => Math.max(w, textW(show(t)) + 10), 0) * p.xa.ticks.length / plotW));
          p.xa.ticks.forEach((t, i) => { const x = p.x(t); if (ch.grid === 'both') g += line(x, T, x, B, C.grid); if (low && i % each === 0) g += line(x, B, x, B + 4, C.axis) + label(x, B + 17, show(t), C.soft, 'text-anchor="middle"'); });
        } else if (low) {
          const each = tilt ? 1 : Math.max(1, Math.ceil(need / Math.max(1, slot)));
          p.cats.forEach((t, i) => { if (i % each) return; const x = p.x(i), s = cut(t, 18), it = p.italic && ch.italic ? ' font-style="italic"' : ''; g += line(x, B, x, B + 4, C.axis) + (tilt ? label(x + 3, B + 15, s, C.soft, `text-anchor="end" transform="rotate(-28 ${f1(x + 3)} ${f1(B + 15)})"${it}`) : label(x, B + 17, s, C.soft, `text-anchor="middle"${it}`)); });
        }
        g += line(L, B, R, B, C.axis, 'stroke-width="1.2"') + (c === 0 || own ? line(L, T, L, B, C.axis, 'stroke-width="1.2"') : '');
        if (Stats.isNum(ch.ref) && ch.ref >= p.ya.lo && ch.ref <= p.ya.hi) g += line(L, p.y(ch.ref), R, p.y(ch.ref), C.soft, 'stroke-dasharray="5 4"');
      });
      if (xName) g += label((left + room.R) / 2, H - 9, cut(xName, 90), C.text, 'text-anchor="middle" font-size="12.5"');
      if (yName) { const m = f1((room.T + H - down) / 2); g += `<text x="16" y="${m}" transform="rotate(-90 16 ${m})" text-anchor="middle" font-size="12.5" fill="${C.text}">${esc(cut(yName, 60))}</text>`; }
      return g;
    };
    // nothing drawn may leave its panel (set ends of an axis, wide fit bands)
    const inside = (p, k, g) => `<clipPath id="pl${k}"><rect x="${f1(p.L - 1)}" y="${f1(p.T - 6)}" width="${f1(p.R - p.L + 2)}" height="${f1(p.B - p.T + 7)}"/></clipPath><g clip-path="url(#pl${k})">${g}</g>`;
    const attempt = (fn) => { try { return fn(); } catch (e) { if (e instanceof Stats.StatsError) { if (!notes.includes(e.message)) notes.push(e.message); return null; } throw e; } };

    // ===== a bottom axis and series =====
    if (kind.reads === 'xy') {
      const d = readXY(ch, values);
      if (!d) return say('Type some numbers and they are charted here');
      if (!d.series.length) return say('There are no numbers in the chosen cells');
      if (d.left.length) notes.push(`${d.left.slice(0, 4).join(', ')}${d.left.length > 4 ? '…' : ''}: no numbers, so not drawn.`);
      const G = d.groups, n = d.labels.length, done = (g, more) => finish(g, `${ch.title || 'Chart'}. ${kind.name}: ${G.map((r) => r.name).slice(0, 8).join(', ')}; ${plural(n, 'point')}`, { box: d.box, data: d, colours: G.flatMap((r) => r.at.map((a) => [a, colour(r.i)])), ...more });
      const plainName = (t) => (/^(Column [A-Z]+|Row \d+)$/.test(t || '') ? '' : t || ''), xName = ch.xName || (d.first ? plainName(d.xName) : ''), axisY = ch.yName || (G.length === 1 && d.header ? G[0].name : '');
      const merged = G.filter((r) => r.n > 1), most = merged.length ? Math.max(...merged.map((r) => r.n)) : 1;
      if (merged.length) notes.push(`${merged.slice(0, 3).map((r) => r.name).join(', ')}${merged.length > 3 ? '…' : ''}: ${merged.every((r) => r.n === most) ? most : `up to ${most}`} replicates, drawn as their mean.`);
      const named = G.length > 1 || (d.header && !axisY), names = G.map((r) => ({ name: r.name, i: r.i, colour: colour(r.i) }));

      if (ch.type === 'pie' || ch.type === 'donut') {
        const parts = d.labels.map((t, i) => ({ t, v: G[0].reps[0][i] })).filter((p) => p.v !== null && p.v > 0), sum = Stats.sum(parts.map((p) => p.v)), bad = G[0].reps[0].filter((v) => v !== null && v <= 0).length;
        if (!parts.length) return say('A pie needs numbers above zero');
        if (bad) notes.push(`${plural(bad, 'value')} of zero or less left out: a slice cannot be negative.`);
        if (G.length > 1) notes.push(`Only ${G[0].name} is drawn: a pie shows one column.`);
        if (parts.length > 8) notes.push('Over eight slices are hard to compare. Bars show the differences better.');
        const room = legend(parts.map((p, i) => ({ name: `${p.t}  ${(100 * p.v / sum).toFixed(1)}%`, i, colour: colour(i) })), { right: true, marks: 'box' }), cx = (16 + room.R) / 2, cy = (room.T + H - 12) / 2, R = Math.max(20, Math.min(room.R - 16, H - 12 - room.T) / 2 - 8), r0 = ch.type === 'donut' ? R * 0.58 : 0;
        let a = -Math.PI / 2, g = '';
        parts.forEach((p, i) => {
          const w = 2 * Math.PI * p.v / sum, b = a + w, big = w > Math.PI ? 1 : 0, at = (q, r) => `${f1(cx + r * Math.cos(q))} ${f1(cy + r * Math.sin(q))}`, m = a + w / 2, rr = r0 ? (R + r0) / 2 : R * 0.66;
          g += parts.length === 1 ? `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r0 ? rr : R)}" fill="${r0 ? 'none' : colour(i)}"${r0 ? ` stroke="${colour(i)}" stroke-width="${f1(R - r0)}"` : ''}/>` : `<path d="M${r0 ? at(a, r0) : `${f1(cx)} ${f1(cy)}`}L${at(a, R)}A${f1(R)} ${f1(R)} 0 ${big} 1 ${at(b, R)}${r0 ? `L${at(b, r0)}A${f1(r0)} ${f1(r0)} 0 ${big} 0 ${at(a, r0)}` : ''}Z" fill="${colour(i)}" stroke="${C.back === 'none' ? 'var(--panel)' : C.back}" stroke-width="1.5"/>`;
          if (w > 0.28) g += label(cx + rr * Math.cos(m), cy + rr * Math.sin(m) + 4, ch.nums ? show(p.v) : `${Math.round(100 * p.v / sum)}%`, inkOn(colour(i)), 'text-anchor="middle" font-size="12" font-weight="600"');
          hits.push({ l: cx + rr * Math.cos(m) - R * 0.3, r: cx + rr * Math.cos(m) + R * 0.3, t: cy + rr * Math.sin(m) - R * 0.3, b: cy + rr * Math.sin(m) + R * 0.3, x: cx + rr * Math.cos(m), y: cy + rr * Math.sin(m), near: true, label: p.t, items: [{ name: G[0].name, colour: colour(i), value: p.v }, { name: 'Share', colour: colour(i), text: `${(100 * p.v / sum).toFixed(1)}%` }] });
          a = b;
        });
        return done(room.g + g, { colours: [[G[0].at[0], colour(0)]] });
      }
      if (ch.type === 'radar') {
        if (n < 3) return say('A radar needs at least three rows');
        const ax = axis(G.flatMap((r) => r.mean).filter(Stats.isNum), { zero: true, min: ch.y0, max: ch.y1, count: 4 }), room = legend(named ? names : [], { right: true }), cx = (16 + room.R) / 2, cy = (room.T + H - 8) / 2 + 4, R = Math.max(30, Math.min((room.R - 16) / 2 - 60, (H - room.T) / 2 - 26)), at = (i, v) => { const q = -Math.PI / 2 + 2 * Math.PI * i / n, r = R * ax.at(v); return [cx + r * Math.cos(q), cy + r * Math.sin(q)]; };
        let g = '';
        for (const t of ax.ticks) g += `<path d="${route([...Array(n).keys()].map((i) => at(i, t)))}Z" fill="none" stroke="${C.grid}"/>` + (t === ax.hi ? '' : label(cx + 4, at(0, t)[1] + 3, show(t), C.soft, 'font-size="10"'));
        d.labels.forEach((t, i) => { const [x, y] = at(i, ax.hi), q = Math.cos(-Math.PI / 2 + 2 * Math.PI * i / n); g += line(cx, cy, x, y, C.grid) + label(x + q * 10, y + (y > cy ? 14 : -5), cut(t, 18), C.text, `text-anchor="${q > 0.2 ? 'start' : q < -0.2 ? 'end' : 'middle'}"`); });
        for (const r of G) { const p = r.mean.map((v, i) => at(i, v === null ? ax.lo : v)); g += shape(p, colour(r.i), 0.14) + `<path d="${route(p)}Z" fill="none" stroke="${colour(r.i)}" stroke-width="2.25" stroke-linejoin="round"/>` + p.map((q) => mark(r.i, q[0], q[1], 3, colour(r.i))).join(''); }
        d.labels.forEach((t, i) => { const [x, y] = at(i, ax.hi); hits.push({ l: x - 60, r: x + 60, t: y - 60, b: y + 60, x, y, near: true, label: t, items: G.filter((r) => r.mean[i] !== null).map((r) => ({ name: r.name, colour: colour(r.i), value: r.mean[i] })) }); });
        return done(room.g + g);
      }
      if (ch.type === 'heat') return heat(d.labels, G.map((r) => r.name), d.labels.map((_, i) => G.map((r) => r.reps[0][i])), { d, G });

      const barry = ['bar', 'stack', 'share', 'hbar'].includes(ch.type), logY = ch.type === 'growth' || (!!ch.logY && !['stack', 'share', 'areas', 'hbar'].includes(ch.type)), logX = (ch.type === 'dose' || !!ch.logX) && !!d.xs && !barry;
      const good = (v) => v !== null && (!logY || v > 0), under = Stats.sum(d.series.map((r) => r.values.filter((v) => v !== null && !good(v)).length));
      if (!d.series.some((r) => r.values.some(good))) return say('A log scale needs numbers above zero');
      if (under) notes.push(`${plural(under, 'value')} of zero or less left out: a log scale cannot show them.`);
      if (logX && d.xs.some((x) => !(x > 0))) notes.push('A dose of zero has no place on a log axis, so it is left out.');
      const stacked = ['stack', 'share', 'areas'].includes(ch.type), errs = ch.err !== 'none' && merged.length > 0 && !stacked, real = !!d.xs && !barry, count = real ? d.xs.filter((x) => !logX || x > 0).length : n;
      const asBand = errs && !barry && (ch.errAs ? ch.errAs === 'band' : count > 10), split = !!ch.panels && G.length > 1 && !stacked && ch.type !== 'hbar' && ch.type !== 'bubble', pts = ch.pts || (merged.length ? (split && !POINTS.has(ch.type) ? 'lines' : 'dots') : 'off'), singles = merged.length > 0 && pts !== 'off' && !stacked && ch.type !== 'hbar';
      if (merged.length) { const e = { sd: '± SD', sem: '± SEM', ci95: '95% CI of the mean', range: 'lowest to highest' }[d.err]; caption = [singles ? `${pts === 'lines' && !barry ? 'Thin lines' : 'Points'} = replicates (n = ${most})` : `n = ${most}`, POINTS.has(ch.type) ? 'large marks = mean' : `${barry ? 'bars' : 'line'} = mean`, errs ? `${asBand ? 'shaded' : 'error bars'} = ${e}` : ''].filter(Boolean).join('  |  '); }

      if (ch.type === 'bubble') {
        if (!d.xs || G.length < 2) return say('A bubble chart needs three columns of numbers: across, up and size');
        const p0 = d.xs.map((x, i) => [x, G[0].reps[0][i], G[1].reps[0][i], i]).filter((q) => q.slice(0, 3).every(Stats.isNum) && (!logX || q[0] > 0) && (!logY || q[1] > 0)), top = maxOf(p0.map((q) => Math.abs(q[2])));
        if (!p0.length) return say(logX || logY ? 'A log scale needs numbers above zero' : 'There are no complete rows');
        notes.push(`The size shows ${G[1].name}.`);
        const pan = [{ name: '', xa: axis(p0.map((q) => q[0]), { log: logX, min: ch.x0, max: ch.x1, count: 6 }), ya: axis(p0.map((q) => q[1]), { log: logY, min: ch.y0, max: ch.y1 }) }];
        if (!pan[0].xa || !pan[0].ya) return say('A log scale needs numbers above zero');
        const g = lay(pan, { T: headH() + 14, R: W - 18 }, { xName, yName: ch.yName || G[0].name, inset: 26 });
        return done(g + inside(pan[0], 0, p0.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])).map((q) => { const x = pan[0].x(q[0]), y = pan[0].y(q[1]), r = 4 + 22 * Math.sqrt(Math.abs(q[2]) / (top || 1)); hits.push({ l: x - r, r: x + r, t: y - r, b: y + r, x, y, near: true, label: `${xName || 'x'} ${show(q[0])}`, items: [{ name: G[0].name, colour: colour(0), value: q[1] }, { name: G[1].name, colour: colour(0), value: q[2] }] }); return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${colour(0)}" fill-opacity=".5" stroke="${colour(0)}"/>`; }).join('')));
      }

      // the numbers the side axis has to hold
      const ends = (r) => [...r.mean, ...(errs ? r.mean.flatMap((m, i) => (m === null || !r.spread[i] ? [] : [m - r.spread[i][0], m + r.spread[i][1]])) : []), ...(singles ? r.reps.flat() : [])].filter((v) => v !== null && good(v));
      let ext;
      if (stacked) ext = d.labels.flatMap((_, i) => { const v = G.map((r) => r.mean[i] || 0), up = Stats.sum(v.filter((q) => q > 0)), dn = Stats.sum(v.filter((q) => q < 0)); return ch.type === 'share' ? [0, 100] : [up, dn]; }); else ext = G.flatMap(ends);
      if (stacked && G.some((r) => r.mean.some((v) => v < 0))) notes.push('Some values are below zero; they are stacked downwards.');
      const ya = axis(ext, { log: logY, zero: barry || ch.type === 'area' || ch.type === 'areas', min: ch.y0, max: ch.y1, count: ch.panels ? 4 : 5 }), xa = real ? axis(d.xs, { log: logX, tight: !logX, min: ch.x0, max: ch.x1, count: Math.max(2, Math.min(12, Math.floor(W / (split ? 190 : 80)))) }) : null;
      if (!ya || (real && !xa)) return say('A log scale needs numbers above zero');
      if (ch.type === 'share') ya.text = (t) => `${t}%`;

      if (ch.type === 'hbar') {
        const room = legend(named ? names : [], { marks: 'box' }), cw = Math.min(W * 0.35, maxOf(d.labels.map((t) => textW(cut(t, 30)))) + 20), L = 14 + cw + (xName ? 16 : 0), R = room.R - 14, B = H - (axisY || ch.yName ? 40 : 24), T = room.T, x = (v) => L + ya.at(v) * (R - L), slot = (B - T) / n, bw = slot * 0.78 / G.length; let g = '';
        for (const t of ya.ticks) g += line(x(t), T, x(t), B, C.grid) + label(x(t), B + 16, show(t), C.soft, 'text-anchor="middle"');
        const each = Math.max(1, Math.ceil(13 / slot));
        d.labels.forEach((t, i) => {
          const top = T + slot * i + slot * 0.11; if (i % each === 0) g += label(L - 8, T + slot * (i + 0.5) + 4, cut(t, 30), C.text, 'text-anchor="end"');
          G.forEach((r, k) => { const v = r.mean[i]; if (v === null) return; const a = Math.min(x(v), x(0)), y = top + bw * k; g += box(a, y, Math.max(0.6, Math.abs(x(v) - x(0))), bw - (bw > 4 ? 1.5 : 0), colour(r.i), 'rx="2"'); if (errs && r.spread[i]) { const q = r.spread[i], m = y + bw / 2 - 0.7; g += line(x(v - q[0]), m, x(v + q[1]), m, C.text, 'stroke-width="1.4"'); } if (ch.nums) g += label(x(v) + (v < 0 ? -5 : 5), y + bw / 2 + 4, show(v), C.text, v < 0 ? 'text-anchor="end"' : ''); });
          hits.push({ l: 0, r: W, t: T + slot * i, b: T + slot * (i + 1), x: W / 2, y: T + slot * (i + 0.5), label: t, items: G.filter((r) => r.mean[i] !== null).map((r) => ({ name: r.name, colour: colour(r.i), value: r.mean[i] })) });
        });
        g += line(x(Math.max(ya.lo, Math.min(ya.hi, 0))), T, x(Math.max(ya.lo, Math.min(ya.hi, 0))), B, C.axis);
        if (axisY) g += label((L + R) / 2, H - 8, axisY, C.text, 'text-anchor="middle" font-size="12.5"');
        if (xName) { const m = f1((T + B) / 2); g += `<text x="16" y="${m}" transform="rotate(-90 16 ${m})" text-anchor="middle" font-size="12.5" fill="${C.text}">${esc(cut(xName, 50))}</text>`; }
        return done(room.g + g);
      }

      const room = legend(named && !split ? names : [], { right: !barry && W > 640 && G.length > 2, marks: barry || stacked ? 'box' : POINTS.has(ch.type) ? 'mark' : 'line' });
      const panels = (split ? G.map((r) => ({ name: r.name, groups: [r] })) : [{ name: '', groups: G }]).map((p) => ({ ...p, ya, xa, cats: real ? null : d.labels, thin: !barry }));
      let g = room.g + lay(panels, room, { xName, yName: ch.yName || (logY ? `${axisY || 'Value'} (log scale)` : axisY), inset: real ? 10 : 0 });
      panels.forEach((p, pk) => {
        let b = ''; const X = real ? (i) => p.x(d.xs[i]) : (i) => p.x(i), base = p.y(logY ? ya.lo : Math.min(ya.hi, Math.max(ya.lo, 0)));
        if (stacked) {
          const up = d.labels.map(() => 0), dn = d.labels.map(() => 0);
          for (const r of p.groups) {
            const tops = [], bots = [];
            d.labels.forEach((_, i) => {
              const tot = Stats.sum(G.map((q) => Math.abs(q.mean[i] || 0))) || 1, v = (r.mean[i] || 0) * (ch.type === 'share' ? 100 / tot : 1), from = v < 0 ? dn[i] : up[i], to = from + v; if (v < 0) dn[i] = to; else up[i] = to;
              if (ch.type === 'areas') { tops.push([X(i), p.y(to)]); bots.push([X(i), p.y(from)]); } else if (v) { const w = Math.min(90, p.slot * 0.72); b += box(X(i) - w / 2, Math.min(p.y(from), p.y(to)), w, Math.max(0.5, Math.abs(p.y(to) - p.y(from))), colour(r.i), `stroke="${C.back === 'none' ? 'var(--panel)' : C.back}" stroke-width=".8"`); if (ch.nums && Math.abs(p.y(to) - p.y(from)) > 14) b += label(X(i), (p.y(from) + p.y(to)) / 2 + 4, ch.type === 'share' ? `${Math.round(v)}%` : show(v), inkOn(colour(r.i)), 'text-anchor="middle"'); }
            });
            if (ch.type === 'areas') b += shape([...tops, ...bots.reverse()], colour(r.i), 0.72) + stroke(tops, colour(r.i), 1.4);
          }
        } else if (barry) {
          const w = Math.min(90 * p.groups.length, p.slot * 0.8), bw = w / p.groups.length;
          p.groups.forEach((r, k) => d.labels.forEach((_, i) => {
            const v = r.mean[i]; if (v === null || !good(v)) return; const x = X(i) - w / 2 + bw * k, mid = x + bw / 2 - (bw > 4 ? 0.75 : 0);
            b += box(x, Math.min(p.y(v), base), Math.max(0.6, bw - (bw > 4 ? 1.5 : 0)), Math.max(0.5, Math.abs(base - p.y(v))), colour(r.i), `rx="${bw > 8 ? 2 : 0}"`);
            if (errs && r.spread[i]) b += whisker(mid, p.y(Math.max(logY ? ya.lo : -Infinity, v - r.spread[i][0])), p.y(v + r.spread[i][1]), Math.min(7, bw * 0.25), C.text);
            if (singles && r.n > 1) { const ys = r.reps.map((q) => q[i]).filter((q) => q !== null && good(q)), sx = swarm(ys.map((q) => p.y(q)), 3, bw * 0.38); ys.forEach((q, j) => { b += `<circle cx="${f1(mid + sx[j])}" cy="${f1(p.y(q))}" r="3" fill="${colour(r.i)}" stroke="${C.text}" stroke-width="1"/>`; }); }
            if (ch.nums) b += label(mid, p.y(v + (errs && r.spread[i] ? r.spread[i][1] : 0)) - 6, show(v), C.text, 'text-anchor="middle"');
          }));
        } else {
          for (const r of p.groups) { // shaded areas first, so that no line lies under another's shade
            const m = r.mean.map((v, i) => (good(v) && v !== null ? [X(i), p.y(v)] : null)), col = colour(r.i);
            if (ch.type === 'area') { let run = []; const flush = () => { if (run.length > 1) b += shape([...run, [run[run.length - 1][0], base], [run[0][0], base]], col, 0.22); run = []; }; m.forEach((q) => { if (q) run.push(q); else flush(); }); flush(); }
            if (asBand) { let up = [], dn = []; const flush = () => { if (up.length > 1) b += shape([...up, ...dn.reverse()], col, 0.2); up = []; dn = []; }; r.mean.forEach((v, i) => { const s = r.spread[i]; if (v === null || !s || !m[i]) return flush(); up.push([X(i), p.y(v + s[1])]); dn.push([X(i), p.y(logY ? Math.max(ya.lo, v - s[0]) : v - s[0])]); return undefined; }); flush(); }
          }
          for (const r of p.groups) {
            const col = colour(r.i), pt = (v, i) => (v !== null && good(v) && Number.isFinite(X(i)) ? [X(i), p.y(v)] : null), mean = r.mean.map(pt), only = POINTS.has(ch.type);
            if (singles && r.n > 1) for (const q of r.reps) { const l = q.map(pt); b += pts === 'lines' && !only ? stroke(l, col, 1.1, 'stroke-opacity=".55"') : l.map((s) => (s ? `<circle cx="${f1(s[0])}" cy="${f1(s[1])}" r="${n > 60 ? 1.8 : 2.6}" fill="${col}" fill-opacity=".42"/>` : '')).join(''); }
            if (!only) b += stroke(mean, col, merged.length ? 2.8 : 2.25);
            if (errs && !asBand) r.mean.forEach((v, i) => { const s = r.spread[i]; if (mean[i] && s) b += whisker(mean[i][0], p.y(logY ? Math.max(ya.lo, v - s[0]) : v - s[0]), p.y(v + s[1]), 4, col); });
            // a single point between two gaps has no line, so it always gets its mark
            mean.forEach((q, i) => { if (q && (only || (n <= DOTS_MAX && !(singles && n > 25) && !asBand) || (!mean[i - 1] && !mean[i + 1]))) b += mark(r.i, q[0], q[1], only ? 4 : 3.2, col); });
          }
          const fit = ch.fit || (ch.type === 'dose' ? 'dose' : ''); let line1 = 0;
          if (fit) for (const r of p.groups) {
            const xx = [], yy = []; r.reps.forEach((q) => q.forEach((v, i) => { const x = real ? d.xs[i] : i + 1; if (v !== null && (!logX || x > 0)) { xx.push(x); yy.push(v); } })); if (!xx.length) continue;
            const a = minOf(xx), z = maxOf(xx), grid = Array.from({ length: 121 }, (_, i) => (logX ? 10 ** (Math.log10(a) + (Math.log10(z) - Math.log10(a)) * i / 120) : a + (z - a) * i / 120)), px = (x) => (real ? p.x(x) : p.x(x - 1));
            const m = attempt(() => (fit === 'linear' ? Stats.regression([xx], yy) : fit === 'poly2' ? Stats.regression([xx], yy, { degree: 2 }) : fit === 'poly3' ? Stats.regression([xx], yy, { degree: 3 }) : fit === 'loess' ? { smooth: Stats.loess(xx, yy, grid) } : Stats.curve(fit, xx, yy)));
            if (!m) continue;
            const ys = m.smooth ? m.smooth.map((y) => ({ y })) : grid.map((x) => m.at(x));
            if (ch.band && !m.smooth) b += shape([...grid.map((x, i) => [px(x), p.y(ys[i].hi)]), ...grid.map((x, i) => [px(x), p.y(ys[i].lo)]).reverse()].filter((q) => Number.isFinite(q[1])), colour(r.i), 0.16);
            b += stroke(grid.map((x, i) => [px(x), p.y(ys[i].y)]), POINTS.has(ch.type) ? colour(r.i) : C.text, 2, POINTS.has(ch.type) ? '' : 'stroke-dasharray="6 4"');
            if (!m.smooth) {
              const c = m.coef, R2 = `R² = ${m.r2.toFixed(3)}`, eq = m.model ? c.map((q) => `${q.name} ${show(Number(q.value.toPrecision(3)))}`).join(', ') : c.map((q, i) => { const v = show(Number(Math.abs(q.value).toPrecision(3))), s = q.value < 0 ? '−' : i ? '+' : ''; return `${i ? ` ${s} ` : s}${v}${i ? `x${i > 1 ? (i === 2 ? '²' : '³') : ''}` : ''}`; }).join('');
              notes.push(`${G.length > 1 ? `${r.name}: ` : ''}${m.model ? `${m.name}: ${eq}` : `y = ${eq}`}, ${R2}.`);
              if (ch.eq) { b += label(p.L + 10, p.T + 14 + 15 * line1, `${split || G.length < 2 ? '' : `${cut(r.name, 14)}: `}${m.model ? eq : `y = ${eq}`}   ${R2}`, p.groups.length > 1 ? colour(r.i) : C.text, 'font-size="11.5"'); line1++; }
            }
          }
        }
        g += inside(p, pk, b);
        const step = n > 1 ? Math.abs(X(n - 1) - X(0)) / (n - 1) : p.R - p.L;
        d.labels.forEach((t, i) => { const x = X(i); if (!Number.isFinite(x)) return; hits.push({ l: Math.max(p.L, x - Math.max(step, 14)), r: Math.min(p.R, x + Math.max(step, 14)), t: p.T - 6, b: p.B + 20, x, guide: [p.T, p.B], label: d.first ? `${xName} ${t}`.trim() : `${ch.by === 'rows' ? 'Column' : 'Row'} ${t}`, items: p.groups.filter((r) => r.mean[i] !== null).map((r) => ({ name: r.name, colour: colour(r.i), value: r.mean[i], text: r.n > 1 && r.spread[i] && d.err !== 'none' ? `${show(Number(r.mean[i].toPrecision(4)))} ± ${show(Number(r.spread[i][1].toPrecision(3)))}` : undefined })) }); });
      });
      return done(g);
    }

    // ===== groups of single values =====
    const q = readGroups(ch, values);
    if (!q) return say('Type some numbers and they are charted here');
    const finish2 = (g, about, more = {}) => finish(g, `${ch.title || 'Chart'}. ${kind.name}: ${about}`, { box: q.box, groups: q, colours: q.long ? [] : (q.panels[0] ? q.panels[0].groups.flatMap((r) => r.at.map((a) => [a, colour(r.i)])) : []), ...more });
    if (!q.nums || !q.nums.length) return say('There are no numbers in the chosen cells');
    if (q.left.length) notes.push(`${q.left.slice(0, 4).join(', ')}: not drawn.`);
    if (q.skipped) notes.push(`${q.skipped} is not a group, so it is left out (Bottom axis: count the rows puts it back).`);
    for (const p of q.panels) for (const r of p.groups) r.v = Stats.clean(r.raw);
    const P0 = q.panels[0], filled = P0.groups.filter((r) => r.v.length);

    if (ch.type === 'corr') {
      const c = q.nums; if (c.length < 2) return say('A correlation table needs at least two columns of numbers');
      notes.push('Pearson’s r. A star marks p < 0.05, two p < 0.01, three p < 0.001, not adjusted for the number of pairs.');
      const cell = c.map((a) => c.map((b) => (a === b ? { r: 1 } : attempt(() => Stats.pearson(a.raw, b.raw)))));
      return heat(c.map((k) => k.name), c.map((k) => k.name), cell.map((r) => r.map((k) => (k ? k.r : null))), { fixed: [-1, 1], scale: ch.scale || 'diverging', words: cell.map((r, i) => r.map((k, j) => (!k ? '' : i === j ? '1' : k.r.toFixed(2) + (k.p < 0.05 ? Stats.stars(k.p).replace('****', '***') : '')))), always: true });
    }
    if (ch.type === 'pca') {
      const m = attempt(() => Stats.pca(q.nums.map((k) => k.raw))); if (!m) return say(notes[notes.length - 1]);
      const who = q.words && q.words[0], names = who ? [...new Set(m.rows.map((r) => String(who.raw[r] ?? '')))] : [''], room = legend(names.length > 1 ? names.map((name, i) => ({ name, i, colour: colour(i) })) : [], { right: true });
      const xs = m.scores.map((r) => r[0]), ys = m.scores.map((r) => r[1]), span = 1.12 * maxOf([...xs, ...ys].map(Math.abs)), p = [{ name: '', xa: axis([-span, span], {}), ya: axis([-span, span], {}) }];
      let g = room.g + lay(p, room, { xName: ch.xName || `PC1 (${(100 * m.share[0]).toFixed(1)}%)`, yName: ch.yName || `PC2 (${(100 * m.share[1]).toFixed(1)}%)` }), b = line(p[0].x(0), p[0].T, p[0].x(0), p[0].B, C.grid);
      const len = span * 0.8 / Math.max(...m.loadings[0].map((v, j) => Math.hypot(v, m.loadings[1][j])));
      q.nums.forEach((k, j) => { const x = p[0].x(m.loadings[0][j] * len), y = p[0].y(m.loadings[1][j] * len); b += line(p[0].x(0), p[0].y(0), x, y, C.soft, 'stroke-width="1.2" stroke-opacity=".7"') + label(x, y + (y < p[0].y(0) ? -5 : 13), cut(k.name, 16), C.soft, 'text-anchor="middle"'); });
      m.scores.forEach((r, i) => { const name = who ? String(who.raw[m.rows[i]] ?? '') : '', c = names.indexOf(name), x = p[0].x(r[0]), y = p[0].y(r[1]); b += mark(c, x, y, 4.5, colour(c), 'fill-opacity=".85"'); hits.push({ l: x - 14, r: x + 14, t: y - 14, b: y + 14, x, y, near: true, label: name || `Row ${m.rows[i] + 1}`, items: [{ name: 'PC1', colour: colour(c), value: Number(r[0].toPrecision(3)) }, { name: 'PC2', colour: colour(c), value: Number(r[1].toPrecision(3)) }] }); });
      notes.push('Every column was scaled to the same spread first. Lines show which way each column pulls.');
      g += inside(p[0], 0, b); return finish2(g, `${plural(m.n, 'row')}, ${plural(q.nums.length, 'column')}`, { colours: [] });
    }
    if (ch.type === 'survival') {
      if (q.nums.length < 2) return say('Survival needs a column of times and a column of 1 (it happened) or 0 (it had not)');
      const [t, e] = q.nums, who = q.words && q.words[0]; if (e.raw.some((v) => v !== null && v !== 0 && v !== 1)) return say(`${e.name} should hold 1 (it happened) or 0 (it had not)`);
      const names = who ? [...new Set(who.raw.filter((v) => v !== null).map(String))] : [t.name], sets = names.map((name) => { const at = t.raw.map((_, i) => i).filter((i) => !who || String(who.raw[i]) === name); return { name, time: at.map((i) => t.raw[i]), event: at.map((i) => e.raw[i]) }; }), km = sets.map((s) => attempt(() => Stats.survival(s.time, s.event)));
      const room = legend(names.length > 1 ? names.map((name, i) => ({ name, i, colour: colour(i) })) : [], { marks: 'line' }), p = [{ name: '', xa: axis([0, ...km.filter(Boolean).flatMap((k) => k.steps.map((s) => s.t))], { tight: true, max: ch.x1, count: 8 }), ya: axis([0, 1], { zero: true }) }]; p[0].ya.text = (v) => `${Math.round(v * 100)}%`;
      let g = room.g + lay(p, room, { xName: ch.xName || t.name, yName: ch.yName || 'Surviving', inset: 6 }), b = '';
      km.forEach((k, i) => { if (!k) return; const s = k.steps, st = (key) => s.flatMap((c, j) => (j ? [[p[0].x(c.t), p[0].y(s[j - 1][key])], [p[0].x(c.t), p[0].y(c[key])]] : [[p[0].x(c.t), p[0].y(c[key])]])); if (ch.band) b += shape([...st('hi'), ...st('lo').reverse()], colour(i), 0.15); b += stroke(st('s'), colour(i), 2.4); s.forEach((c) => { if (c.c) { const x = p[0].x(c.t), y = p[0].y(c.s); b += line(x, y - 5, x, y + 5, colour(i), 'stroke-width="1.6"'); } }); notes.push(`${names.length > 1 ? `${names[i]}: ` : ''}${k.events} of ${k.n}, median ${Number.isNaN(k.median) ? 'not reached' : show(k.median)}.`); });
      if (names.length > 1) { const r = attempt(() => Stats.logRank(sets)); if (r) { notes.push(`Log-rank test: ${Stats.showP(r.p)}.`); g += label(p[0].L + 10, p[0].B - 10, `Log-rank ${Stats.showP(r.p)}`, C.text, 'font-size="12"'); } }
      notes.push('Small upright marks: left before it happened.'); caption = '';
      return finish2(g + inside(p[0], 0, b), names.join(', '), { colours: [] });
    }
    if (ch.type === 'volcano') {
      if (q.nums.length < 2) return say('A volcano needs two columns: log2 fold change, and p');
      const [fc, pv] = q.nums, who = q.words && q.words[0], pts = fc.raw.map((x, i) => [x, pv.raw[i], who ? who.raw[i] : null]).filter((r) => Stats.isNum(r[0]) && Stats.isNum(r[1]) && r[1] > 0 && r[1] <= 1);
      if (!pts.length) return say('The second column should hold p values, above 0 and up to 1');
      const cutX = Stats.isNum(ch.ref) ? Math.abs(ch.ref) : 1, span = maxOf(pts.map((r) => Math.abs(r[0]))) * 1.05, p = [{ name: '', xa: axis([-span, span], { count: 7 }), ya: axis([0, ...pts.map((r) => -Math.log10(r[1]))], { zero: true }) }], cls = pts.map((r) => (r[1] < 0.05 && Math.abs(r[0]) >= cutX ? (r[0] > 0 ? 1 : 0) : 7)), save = ch.ref; delete ch.ref;
      const room = legend([['Down', 0], ['Up', 1], ['Not significant', 7]].map(([name, i]) => ({ name: `${name} (${cls.filter((k) => k === i).length})`, i: 0, colour: i === 7 ? C.soft : colour(i) }))); let g = room.g + lay(p, room, { xName: ch.xName || fc.name, yName: ch.yName || '−log10(p)' }); ch.ref = save;
      let b = line(p[0].L, p[0].y(-Math.log10(0.05)), p[0].R, p[0].y(-Math.log10(0.05)), C.soft, 'stroke-dasharray="4 4"') + [-cutX, cutX].map((v) => line(p[0].x(v), p[0].T, p[0].x(v), p[0].B, C.soft, 'stroke-dasharray="4 4"')).join('');
      const best = pts.map((r, i) => i).filter((i) => cls[i] !== 7).sort((i, j) => pts[i][1] - pts[j][1]).slice(0, 10);
      pts.forEach((r, i) => { const x = p[0].x(r[0]), y = p[0].y(-Math.log10(r[1])), c = cls[i] === 7 ? C.soft : colour(cls[i]); b += `<circle cx="${f1(x)}" cy="${f1(y)}" r="3" fill="${c}" fill-opacity="${cls[i] === 7 ? 0.4 : 0.8}"/>`; if (r[2] !== null && best.includes(i)) b += label(x + 5, y - 5, cut(r[2], 14), C.text, 'font-size="10.5"'); if (pts.length < 3000) hits.push({ l: x - 8, r: x + 8, t: y - 8, b: y + 8, x, y, near: true, label: r[2] === null ? `Row ${i + 1}` : String(r[2]), items: [{ name: fc.name, colour: c, value: r[0] }, { name: 'p', colour: c, value: r[1] }] }); });
      return finish2(g + inside(p[0], 0, b), plural(pts.length, 'point'), { colours: [] });
    }
    if (ch.type === 'bland') {
      if (q.nums.length < 2) return say('This compares two columns: the same things measured in two ways');
      const [a, z] = q.nums, pr = a.raw.map((v, i) => [v, z.raw[i]]).filter((r) => r.every(Stats.isNum)); if (pr.length < 3) return say('This needs at least three complete rows');
      const av = pr.map((r) => (r[0] + r[1]) / 2), df = pr.map((r) => r[0] - r[1]), m = Stats.mean(df), s = 1.96 * Stats.sd(df), p = [{ name: '', xa: axis(av, { tight: true, count: 8 }), ya: axis([...df, m - s * 1.15, m + s * 1.15, 0], {}) }];
      let g = lay(p, { T: headH() + 12, R: W - 90 }, { xName: ch.xName || `Mean of ${a.name} and ${z.name}`, yName: ch.yName || `${a.name} − ${z.name}`, inset: 12 }), b = '';
      for (const [v, t, dash] of [[m, 'Mean', ''], [m + s, '+1.96 SD', '6 4'], [m - s, '−1.96 SD', '6 4']]) { b += line(p[0].L, p[0].y(v), p[0].R, p[0].y(v), v === m ? colour(0) : C.soft, `stroke-width="1.5" stroke-dasharray="${dash}"`); g += label(p[0].R + 6, p[0].y(v) + 4, `${t} ${show(Number(v.toPrecision(3)))}`, C.soft); }
      pr.forEach((r, i) => { const x = p[0].x(av[i]), y = p[0].y(df[i]); b += `<circle cx="${f1(x)}" cy="${f1(y)}" r="4" fill="${colour(0)}" fill-opacity=".7"/>`; hits.push({ l: x - 12, r: x + 12, t: y - 12, b: y + 12, x, y, near: true, label: 'Difference', items: [{ name: a.name, colour: colour(0), value: r[0] }, { name: z.name, colour: colour(0), value: r[1] }] }); });
      notes.push(`${a.name} is on average ${show(Number(Math.abs(m).toPrecision(3)))} ${m >= 0 ? 'above' : 'below'} ${z.name}; 95% of differences lie between ${show(Number((m - s).toPrecision(3)))} and ${show(Number((m + s).toPrecision(3)))}.`);
      return finish2(g + inside(p[0], 0, b), `${a.name}, ${z.name}`);
    }

    if (['hist', 'density', 'ecdf', 'qq'].includes(ch.type)) {
      const list = (q.long ? P0.groups : filled).filter((r) => r.v.length > (ch.type === 'density' || ch.type === 'qq' ? 2 : 0)); if (!list.length) return say('This needs at least three numbers in a column');
      if (q.panels.length > 1) notes.push(`Only ${P0.name} is drawn.`);
      const split = !!ch.panels && list.length > 1, room = legend(list.length > 1 && !split ? list.map((r) => ({ name: r.name, i: ch.type === 'qq' ? r.i : 0, colour: colour(r.i) })) : [], { marks: ch.type === 'hist' ? 'box' : 'line' }), every = list.flatMap((r) => r.v), sets = split ? list.map((r) => [r]) : [list];
      let xa, ya, data;
      const unit = ch.xName || P0.name || (list.length === 1 ? list[0].name : 'Value');
      if (ch.type === 'hist') {
        const lo = minOf(every), hi = maxOf(every), iqr = Stats.quantile(every, 0.75) - Stats.quantile(every, 0.25), auto = iqr > 0 ? Math.ceil((hi - lo) / (2 * iqr / Math.cbrt(every.length / list.length))) : Math.ceil(Math.log2(every.length) + 1), k = Math.max(1, Math.min(HIST_MAX, Math.round(ch.bins || Math.max(4, Math.min(40, auto))))), t = hi > lo ? null : 1, edge = t ? [] : Sheet.ticks(lo, hi, k), w = t ? 1 : ch.bins ? (hi - lo) / k : edge.length > 1 ? edge[1] - edge[0] : (hi - lo) / k, from = t ? lo - 0.5 : ch.bins ? lo : Math.floor(lo / w + 1e-9) * w, m = t ? 1 : Math.max(1, ch.bins ? k : Math.ceil((hi - from) / w + 1e-9));
        data = list.map((r) => { const c = new Array(m).fill(0); for (const v of r.v) c[Math.min(m - 1, Math.floor((v - from) / w + 1e-9))]++; return c; }); xa = axis([from, from + w * m], { tight: true, count: 9 }); ya = axis([0, ...data.flat()], { zero: true });
        const pan = sets.map((s) => ({ name: split ? s[0].name : '', groups: s, xa, ya })); let g = room.g + lay(pan, room, { xName: unit, yName: ch.yName || 'How many', inset: 4 });
        pan.forEach((p, pk) => { let b = ''; for (const r of p.groups) data[list.indexOf(r)].forEach((c, i) => { if (c) b += box(p.x(from + w * i), p.y(c), p.x(from + w * (i + 1)) - p.x(from + w * i), p.B - p.y(c), colour(r.i), `fill-opacity="${p.groups.length > 1 ? 0.5 : 0.85}" stroke="${C.back === 'none' ? 'var(--panel)' : C.back}" stroke-width=".8"`); }); for (let i = 0; i < m; i++) hits.push({ l: p.x(from + w * i), r: p.x(from + w * (i + 1)), t: p.T, b: p.B + 18, x: p.x(from + w * (i + 0.5)), label: `${show(Number((from + w * i).toPrecision(4)))} to ${show(Number((from + w * (i + 1)).toPrecision(4)))}`, items: p.groups.map((r) => ({ name: r.name, colour: colour(r.i), value: data[list.indexOf(r)][i] })) }); g += inside(p, pk, b); });
        notes.push(`${plural(m, 'bar')}, each ${show(Number(w.toPrecision(3)))} wide.`); return finish2(g, list.map((r) => r.name).join(', '));
      }
      if (ch.type === 'density') { const bw = list.map((r) => kernel(r.v)), lo = minOf(list.map((r, i) => minOf(r.v) - 2.5 * bw[i])), hi = maxOf(list.map((r, i) => maxOf(r.v) + 2.5 * bw[i])), grid = Array.from({ length: 161 }, (_, i) => lo + (hi - lo) * i / 160); data = list.map((r, i) => dens(r.v, bw[i], grid).map((y, k) => [grid[k], y])); xa = axis([lo, hi], { tight: true, count: 9 }); ya = axis([0, ...data.flat().map((p) => p[1])], { zero: true }); } else if (ch.type === 'ecdf') { data = list.map((r) => { const s = [...r.v].sort((a, b) => a - b), out = [[s[0], 0]]; s.forEach((v, i) => { out.push([v, i / s.length], [v, (i + 1) / s.length]); }); return out; }); xa = axis(every, { tight: true, count: 9 }); ya = axis([0, 1], { zero: true }); } else {
        data = list.map((r) => { const s = [...r.v].sort((a, b) => a - b), m = s.length, a = m <= 10 ? 3 / 8 : 1 / 2; return s.map((v, i) => [Stats.qnorm((i + 1 - a) / (m + 1 - 2 * a)), v]); }); xa = axis(data.flat().map((p) => p[0]), { tight: true, count: 7 }); ya = axis(every, {});
      }
      const pan = sets.map((s) => ({ name: split ? s[0].name : '', groups: s, xa, ya })); let g = room.g + lay(pan, room, { xName: ch.type === 'qq' ? ch.xName || 'Where a normal curve would put it' : unit, yName: ch.yName || { density: 'Density', ecdf: 'Share at or below', qq: P0.name || 'Value' }[ch.type], inset: 8 });
      pan.forEach((p, pk) => { let b = ''; for (const r of p.groups) { const l = data[list.indexOf(r)].map((c) => [p.x(c[0]), p.y(c[1])]), col = colour(r.i); if (ch.type === 'density') b += shape([[l[0][0], p.B], ...l, [l[l.length - 1][0], p.B]], col, 0.2); if (ch.type === 'qq') { const k = (Stats.quantile(r.v, 0.75) - Stats.quantile(r.v, 0.25)) / (2 * Stats.qnorm(0.75)), c0 = (Stats.quantile(r.v, 0.75) + Stats.quantile(r.v, 0.25)) / 2; b += line(p.x(xa.lo), p.y(c0 + k * xa.lo), p.x(xa.hi), p.y(c0 + k * xa.hi), col, 'stroke-dasharray="5 4"') + l.map((s) => mark(r.i, s[0], s[1], 3.4, col, 'fill-opacity=".85"')).join(''); const w = attempt(() => Stats.shapiro(r.v)); if (w) notes.push(`${r.name}: Shapiro–Wilk ${Stats.showP(w.p)}${w.p < 0.05 ? ', not like a normal curve' : ''}.`); } else b += stroke(l, col, 2.3); } g += inside(p, pk, b); });
      if (ch.type === 'qq') notes.push('Points along the line: close to a normal curve.');
      return finish2(g, list.map((r) => r.name).join(', '));
    }

    // means, dots, box, violin, paired
    const panels = q.panels.filter((p) => p.groups.some((r) => r.v.length)), err = ch.err || 'sd', post = ch.sig || '';
    if (!filled.length) return say('There are no numbers in the chosen cells');
    const many = panels.length > 1, showPts = ch.pts ? ch.pts !== 'off' : ch.type !== 'violin' && maxOf(panels.flatMap((p) => p.groups.map((r) => r.v.length))) <= 60, sizes = [...new Set(panels.flatMap((p) => p.groups.filter((r) => r.v.length).map((r) => r.v.length)))].sort((a, b) => a - b), nText = sizes.length === 1 ? `n = ${sizes[0]}` : `n = ${sizes[0]} to ${sizes[sizes.length - 1]}`;
    const eText = { sd: '± SD', sem: '± SEM', ci95: '95% CI', range: 'lowest to highest', none: '' }[err], single = sizes.length === 1 && sizes[0] === 1;
    if (!single) caption = { means: [`Bars = mean${eText ? ` ${eText}` : ''}`, showPts ? 'dots = single values' : '', nText], dots: ['Dots = single values', `line = mean${eText ? ` ${eText}` : ''}`, nText], box: ['Box = middle half', 'line = median', 'whiskers = up to 1.5 × the box', nText], violin: ['Width = how many values', 'white dot = median', 'bar = middle half', nText], paired: ['Each line = one row', 'thick = mean', nText] }[ch.type].filter(Boolean).join('  |  ');
    const gone = Stats.sum(panels.flatMap((p) => p.groups.map((r) => r.raw.filter((v) => typeof v === 'string').length))); if (gone) notes.push(`${plural(gone, 'cell')} with words left out.`);
    const alone = panels.every((p) => p.groups.filter((r) => r.v.length).length < 2);
    const room = legend(many && !alone ? P0.groups.map((r) => ({ name: r.name, i: r.i, colour: colour(r.i) })) : [], { right: true, marks: 'box' });
    const logY = !!ch.logY && panels.every((p) => p.groups.every((r) => r.v.every((v) => v > 0))); if (ch.logY && !logY) notes.push('Some values are zero or less, so the side axis is not a log scale.');
    const pan = panels.map((p) => {
      const list = p.groups.filter((r) => r.v.length), stat = list.map((r) => { const s = Stats.spread(r.v, err === 'none' ? '' : err); return { ...r, m: Stats.mean(r.v), s, k: ch.type === 'violin' && r.v.length > 2 && new Set(r.v).size > 1 ? kernel(r.v) : 0 }; });
      const vals = stat.flatMap((r) => [...r.v, r.m, ...(['means', 'dots'].includes(ch.type) && r.s ? [r.m - r.s[0], r.m + r.s[1]] : []), ...(r.k ? [minOf(r.v) - 2 * r.k, maxOf(r.v) + 2 * r.k] : [])].filter((v) => !logY || v > 0));
      // which of them differ, from the numbers as they are now
      let sig = [], over = null;
      if (list.length > 1 && (post || ch.over)) {
        over = attempt(() => (['dunn', 'mw'].includes(post) ? Stats.kruskal(list.map((r) => r.v)) : post === 'paired' ? Stats.repeated(list.map((r) => r.raw)) : ['games', 'welch'].includes(post) ? Stats.welchAnova(list.map((r) => r.v)) : Stats.anova(list.map((r) => r.v))));
        if (post) { const at = ch.ctl ? list.findIndex((r) => r.name === ch.ctl) : -1, all = attempt(() => Stats.posthoc(list.map((r) => (post === 'paired' ? r.raw : r.v)), post, { control: at >= 0 ? at : null })) || []; sig = all.filter((r) => ch.sigAll || r.p < 0.05).sort((a, b) => Math.abs(a.a - a.b) - Math.abs(b.a - b.b) || a.a - b.a); if (sig.length > SIG_MAX) { notes.push(`${sig.length} differences: the ${SIG_MAX} surest are drawn.`); sig = [...sig].sort((a, b) => a.p - b.p).slice(0, SIG_MAX).sort((a, b) => Math.abs(a.a - a.b) - Math.abs(b.a - b.b)); } if (all.length && !sig.length) notes.push(`${p.name ? `${p.name}: ` : ''}no two groups differ (${Stats.POST[post]}, p < 0.05).`); }
      }
      // brackets climb where they would cross
      const lanes = []; sig.forEach((r) => { const a = Math.min(r.a, r.b), b = Math.max(r.a, r.b); let k = 0; while ((lanes[k] || []).some((l) => a < l[1] + 0.01 && b > l[0] - 0.01)) k++; (lanes[k] = lanes[k] || []).push([a, b]); r.lane = k; });
      return { ...p, stat, sig, over, lanes: lanes.length, own: many, cats: stat.map((r) => r.name), italic: true, vals, ya: null };
    });
    const extra = Math.max(...pan.map((p) => p.lanes * LANE + (p.over && ch.over ? 18 : 0))), cols = Math.max(1, Math.min(pan.length, Math.ceil(Math.sqrt(pan.length)))), tall = Math.max(60, (H - room.T - 40) / Math.ceil(pan.length / cols) - 40);
    for (const p of pan) { p.ya = axis(p.vals, { log: logY, zero: ch.type === 'means' && !logY, min: ch.y0, max: ch.y1, count: many ? 4 : 5 }); if (!p.ya) return say('A log scale needs numbers above zero');
      if (extra && !Stats.isNum(ch.y1)) { // room above for the brackets
        const share = Math.min(0.6, extra / tall), top = logY ? 10 ** (Math.log10(p.ya.lo) + Math.log10(maxOf(p.vals) / p.ya.lo) / (1 - share)) : p.ya.lo + (maxOf(p.vals) - p.ya.lo) / (1 - share); if (top > p.ya.hi) { const t = p.ya.ticks, step = t.length > 1 ? t[1] - t[0] : 1, hi = logY ? top : Math.ceil(top / step - 1e-9) * step, was = p.ya; p.ya = axis([was.lo, hi], { log: logY, zero: ch.type === 'means' && !logY, min: was.lo, max: hi, count: many ? 4 : 5 }); } } }
    let g = room.g + lay(pan, room, { xName: ch.xName || '', yName: ch.yName || (many ? '' : P0.name) });
    pan.forEach((p, pk) => {
      let b = ''; const zero = p.y(logY ? p.ya.lo : Math.min(p.ya.hi, Math.max(p.ya.lo, 0))), w = Math.min(84, p.slot * 0.66), rim = `stroke="${C.text}" stroke-width="1"`;
      const dots = (r, x, more = 0.38) => { const ys = r.v.filter((v) => !logY || v > 0), rr = ys.length > 40 ? 2.2 : 3.6, sx = swarm(ys.map((v) => p.y(v)), rr, w * more); return ys.map((v, i) => `<circle cx="${f1(x + sx[i])}" cy="${f1(p.y(v))}" r="${rr}" fill="${colour(r.i)}" ${rim}/>`).join(''); };
      if (ch.type === 'paired') { const rows = maxOf(p.stat.map((r) => r.raw.length)); for (let i = 0; i < rows; i++) { const l = p.stat.map((r, k) => (Stats.isNum(r.raw[i]) ? [p.x(k), p.y(r.raw[i])] : null)); b += stroke(l, C.soft, 1.2, 'stroke-opacity=".6"') + l.map((s, k) => (s ? `<circle cx="${f1(s[0])}" cy="${f1(s[1])}" r="3.6" fill="${colour(p.stat[k].i)}" ${rim}/>` : '')).join(''); } b += stroke(p.stat.map((r, k) => [p.x(k), p.y(r.m)]), C.text, 3); }
      p.stat.forEach((r, k) => {
        const x = p.x(k), col = colour(r.i);
        if (ch.type === 'means') { b += box(x - w / 2, Math.min(p.y(r.m), zero), w, Math.max(0.5, Math.abs(zero - p.y(r.m))), col, `fill-opacity=".85" ${rim}`); if (r.s) b += whisker(x, p.y(logY ? Math.max(p.ya.lo, r.m - r.s[0]) : r.m - r.s[0]), p.y(r.m + r.s[1]), Math.min(9, w * 0.16), C.text); if (showPts && r.v.length > 1) b += dots(r, x); if (ch.nums) b += label(x, p.y(r.m + (r.s ? r.s[1] : 0)) - 7, show(Number(r.m.toPrecision(3))), C.text, 'text-anchor="middle"'); }
        if (ch.type === 'dots') { b += dots(r, x, 0.45); b += line(x - w * 0.36, p.y(r.m), x + w * 0.36, p.y(r.m), C.text, 'stroke-width="2.2"'); if (r.s) b += whisker(x, p.y(logY ? Math.max(p.ya.lo, r.m - r.s[0]) : r.m - r.s[0]), p.y(r.m + r.s[1]), w * 0.16, C.text); }
        if (ch.type === 'box') { const [a, z] = Stats.tukeyFence(r.v), q1 = Stats.quantile(r.v, 0.25), q3 = Stats.quantile(r.v, 0.75), inn = r.v.filter((v) => v >= a && v <= z), lo = minOf(inn), hi = maxOf(inn); b += whisker(x, p.y(lo), p.y(q1), 0, C.text) + whisker(x, p.y(q3), p.y(hi), 0, C.text) + line(x - w * 0.18, p.y(lo), x + w * 0.18, p.y(lo), C.text) + line(x - w * 0.18, p.y(hi), x + w * 0.18, p.y(hi), C.text) + box(x - w / 2, p.y(q3), w, Math.max(1, p.y(q1) - p.y(q3)), col, `fill-opacity=".6" ${rim}`) + line(x - w / 2, p.y(Stats.median(r.v)), x + w / 2, p.y(Stats.median(r.v)), C.text, 'stroke-width="2.4"'); if (showPts) b += dots(r, x, 0.3); else b += r.v.filter((v) => v < a || v > z).map((v) => `<circle cx="${f1(x)}" cy="${f1(p.y(v))}" r="3" fill="${col}" ${rim}/>`).join(''); }
        if (ch.type === 'violin') { if (r.k) { const lo = minOf(r.v) - 2 * r.k, hi = maxOf(r.v) + 2 * r.k, gr = Array.from({ length: 61 }, (_, i) => lo + (hi - lo) * i / 60).filter((v) => !logY || v > 0), dd = dens(r.v, r.k, gr), top = maxOf(dd), hw = w * 0.56; b += `<path d="${route([...gr.map((v, i) => [x + hw * dd[i] / top, p.y(v)]), ...gr.map((v, i) => [x - hw * dd[i] / top, p.y(v)]).reverse()])}Z" fill="${col}" fill-opacity=".6" ${rim}/>`; const q1 = Stats.quantile(r.v, 0.25), q3 = Stats.quantile(r.v, 0.75); b += box(x - 3, p.y(q3), 6, p.y(q1) - p.y(q3), C.text) + `<circle cx="${f1(x)}" cy="${f1(p.y(Stats.median(r.v)))}" r="3.2" fill="#ffffff" ${rim}/>`; } if (showPts || !r.k) b += dots(r, x, 0.3); }
        const s = r.v.length > 1 ? Stats.spread(r.v, 'sd') : null;
        hits.push({ l: x - p.slot / 2, r: x + p.slot / 2, t: p.T - 4, b: p.B + 24, x, label: many ? `${p.name}: ${r.name}` : r.name, items: [{ name: 'Mean', colour: col, value: Number(r.m.toPrecision(5)) }, ...(s ? [{ name: 'SD', colour: col, value: Number(s[0].toPrecision(3)) }] : []), { name: 'Median', colour: col, value: Number(Stats.median(r.v).toPrecision(5)) }, { name: 'n', colour: col, value: r.v.length }] });
      });
      g += inside(p, pk, b);
      let y0 = p.y(maxOf(p.vals)) - (ch.nums ? 20 : 12);
      p.sig.forEach((r) => { const a = p.x(Math.min(r.a, r.b)) + 3, z = p.x(Math.max(r.a, r.b)) - 3, y = y0 - r.lane * LANE; g += stroke([[a, y + 4], [a, y], [z, y], [z, y + 4]], C.text, 1.2) + label((a + z) / 2, y - (ch.sigAs === 'p' ? 4 : 1), ch.sigAs === 'p' ? Stats.showP(r.p) : Stats.stars(r.p), C.text, `text-anchor="middle" font-size="${ch.sigAs === 'p' ? 10.5 : 13}"`); });
      if (p.over && ch.over) g += label((p.L + p.R) / 2, p.T + 10, `${['dunn', 'mw'].includes(post) ? 'Kruskal–Wallis' : post === 'paired' ? 'Repeated ANOVA' : ['games', 'welch'].includes(post) ? 'Welch ANOVA' : p.stat.length === 2 ? 'ANOVA' : 'One-way ANOVA'} ${Stats.showP(p.over.p)}`, C.soft, 'text-anchor="middle" font-size="11"');
    });
    if (post) notes.push(`${Stats.POST[post]}: * p < 0.05, ** p < 0.01, *** p < 0.001, **** p < 0.0001.`);
    return finish2(g, pan[0].stat.map((r) => r.name).join(', '));

    // a coloured table
    function heat(rowNames, colNames, cells, { d = null, G = null, fixed = null, scale = ch.scale || 'viridis', words = null, always = false } = {}) {
      const v = cells.flat().filter((c) => c !== null && Stats.isNum(c)); if (!v.length) return say('There are no numbers in the chosen cells');
      const lo = fixed ? fixed[0] : Stats.isNum(ch.y0) ? ch.y0 : minOf(v), hi = fixed ? fixed[1] : Stats.isNum(ch.y1) ? ch.y1 : maxOf(v), stops = SCALES[scale][1], col = (c) => blend(stops, hi > lo ? (c - lo) / (hi - lo) : 0.5);
      const nr = rowNames.length, nc = colNames.length, L = 18 + Math.min(W * 0.28, maxOf(rowNames.map((t) => textW(cut(t, 26))))), R = W - 78, cw = (R - L) / nc, turn = maxOf(colNames.map((t) => textW(cut(t, 18)))) + 6 > cw, T = headH() + (turn ? Math.min(76, maxOf(colNames.map((t) => textW(cut(t, 18)))) * 0.62 + 18) : 24), B = H - 14, rh = (B - T) / nr; let g = '';
      const er = Math.max(1, Math.ceil(12 / rh)), ec = Math.max(1, Math.ceil((turn ? 12 : 0) / cw));
      rowNames.forEach((t, i) => { if (i % er === 0) g += label(L - 7, T + rh * (i + 0.5) + 4, cut(t, 26), C.text, 'text-anchor="end"'); });
      colNames.forEach((t, j) => { if (j % ec) return; const x = L + cw * (j + 0.5); g += turn ? label(x + 2, T - 7, cut(t, 18), C.text, `transform="rotate(-38 ${f1(x + 2)} ${f1(T - 7)})"`) : label(x, T - 7, cut(t, 18), C.text, 'text-anchor="middle"'); });
      cells.forEach((r, i) => r.forEach((c, j) => { const ok = c !== null && Stats.isNum(c), k = ok ? col(c) : 'none'; g += box(L + cw * j, T + rh * i, cw + 0.4, rh + 0.4, k, nr * nc < 900 ? `stroke="${C.back === 'none' ? 'var(--panel)' : C.back}" stroke-width=".8"` : ''); if (ok && (always || ch.nums) && cw > 26 && rh > 12) g += label(L + cw * (j + 0.5), T + rh * (i + 0.5) + 4, words ? words[i][j] : show(Number(c.toPrecision(3))), inkOn(k), 'text-anchor="middle"'); if (ok && nr * nc < 4000) hits.push({ l: L + cw * j, r: L + cw * (j + 1), t: T + rh * i, b: T + rh * (i + 1), x: L + cw * (j + 0.5), y: T + rh * (i + 0.5), label: `${rowNames[i]}, ${colNames[j]}`, items: [{ name: words ? 'r' : 'Value', colour: k, value: Number(c.toPrecision(4)) }] }); }));
      const bars = 40, bh = Math.min(180, B - T); for (let i = 0; i < bars; i++) g += box(W - 58, T + bh * (1 - (i + 1) / bars), 14, bh / bars + 0.5, blend(stops, i / (bars - 1))); for (const t of [lo, (lo + hi) / 2, hi]) g += label(W - 40, T + bh * (1 - (hi > lo ? (t - lo) / (hi - lo) : 0)) + (t === hi ? 9 : t === lo ? 0 : 4), show(Number(t.toPrecision(2))), C.soft);
      return d ? finish(g, `${ch.title || 'Chart'}. Heatmap: ${nr} by ${nc}`, { box: d.box, data: d, colours: [] }) : finish2(g, `${nr} by ${nc}`, { colours: [] });
    }
  }
  // Silverman's rule, and the smooth curve it makes
  const kernel = (v) => { const s = Stats.sd(v), i = (Stats.quantile(v, 0.75) - Stats.quantile(v, 0.25)) / 1.34; return 0.9 * (i > 0 ? Math.min(s, i) : s || Math.abs(v[0]) * 0.1 || 1) * v.length ** -0.2 || 1; };
  const dens = (v, h, grid) => grid.map((x) => v.reduce((a, q) => a + Math.exp(-(((x - q) / h) ** 2) / 2), 0) / (v.length * h * Math.sqrt(2 * Math.PI)));

  /* Several drawings as one picture, lettered A, B, C…: list = the svg strings, all W by H */
  function figure(list, { cols = 2, W = PIC[0], H = PIC[1], letters = true, title = '', back = '#ffffff' } = {}) {
    const n = list.length, c = Math.max(1, Math.min(cols, n)), rows = Math.ceil(n / c), top = title ? 44 : 6, gap = 18, FW = c * W + (c - 1) * gap, FH = top + rows * H + (rows - 1) * gap;
    const own = (s, k) => s.replace(/(id="|url\(#)pl/g, `$1f${k}pl`); // each keeps its own clip shapes
    return { W: FW, H: FH, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" width="${FW}" height="${FH}" font-family="Inter, system-ui, 'Segoe UI', Helvetica, Arial, sans-serif"><rect width="${FW}" height="${FH}" fill="${back}"/>${title ? label(16, 29, title, '#111318', 'font-size="20" font-weight="700"') : ''}${list.map((s, k) => { const x = (k % c) * (W + gap), y = top + Math.floor(k / c) * (H + gap); return own(s, k).replace('<svg ', `<svg x="${x}" y="${y}" `) + (letters ? label(x + W - 30, y + 26, String.fromCharCode(65 + k), '#111318', 'font-size="22" font-weight="700"') : ''); }).join('')}</svg>` };
  }

  const api = { TYPES, KIND, FIELDS, FITS, PALETTES, SCALES, PIC, PAPER, clean, families, readXY, readGroups, cellsOf, draw, figure, show, esc };
  if (node) module.exports = api; else root.Plot = api;
})(typeof window !== 'undefined' ? window : globalThis);
