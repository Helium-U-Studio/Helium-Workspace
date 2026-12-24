// Spreadsheets: cell names, formulas, CSV and FASTA reading, and the numbers behind charts.
// Pure: nothing here touches the page, the disk or the clock, so it is unit-tested in Node.
(function (root) {
  'use strict';

  const MAX_COLS = 52; // A..AZ
  const MAX_ROWS = 2000;
  const MAX_DEPTH = 200; // formulas that refer through more cells than this are cut off

  // ---------- cell names ----------
  const colName = (c) => (c < 26 ? String.fromCharCode(65 + c) : String.fromCharCode(64 + Math.floor(c / 26)) + String.fromCharCode(65 + (c % 26)));
  function colIndex(letters) {
    const s = String(letters).toUpperCase();
    if (!/^[A-Z]{1,2}$/.test(s)) return -1;
    const n = s.length === 1 ? s.charCodeAt(0) - 65 : (s.charCodeAt(0) - 64) * 26 + s.charCodeAt(1) - 65;
    return n < MAX_COLS ? n : -1;
  }
  const refName = (c, r) => `${colName(c)}${r + 1}`;
  function parseRef(ref) {
    const m = /^\$?([A-Za-z]{1,2})\$?([0-9]{1,4})$/.exec(String(ref).trim());
    if (!m) return null;
    const c = colIndex(m[1]), r = Number(m[2]) - 1;
    return c < 0 || r < 0 || r >= MAX_ROWS ? null : { c, r };
  }
  function rangeCells(a, b) {
    const p = parseRef(a), q = parseRef(b);
    if (!p || !q) return null;
    const out = [];
    for (let r = Math.min(p.r, q.r); r <= Math.max(p.r, q.r); r++) for (let c = Math.min(p.c, q.c); c <= Math.max(p.c, q.c); c++) out.push(refName(c, r));
    return out;
  }

  // ---------- formulas ----------
  class SheetError extends Error {}
  const nums = (vals) => vals.filter((v) => typeof v === 'number' && Number.isFinite(v));
  const FN = {
    SUM: (v) => nums(v).reduce((a, b) => a + b, 0),
    AVERAGE: (v) => { const n = nums(v); if (!n.length) throw new SheetError('#DIV/0'); return FN.SUM(n) / n.length; },
    MEAN: (v) => FN.AVERAGE(v),
    MIN: (v) => (nums(v).length ? Math.min(...nums(v)) : 0),
    MAX: (v) => (nums(v).length ? Math.max(...nums(v)) : 0),
    COUNT: (v) => nums(v).length,
    MEDIAN: (v) => { const n = nums(v).sort((a, b) => a - b); if (!n.length) throw new SheetError('#DIV/0'); const m = n.length >> 1; return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2; },
    STDEV: (v) => { const n = nums(v); if (n.length < 2) throw new SheetError('#DIV/0'); const mu = FN.SUM(n) / n.length; return Math.sqrt(n.reduce((a, x) => a + (x - mu) ** 2, 0) / (n.length - 1)); },
    ROUND: (v) => { const [x, d = 0] = nums(v); const k = 10 ** Math.max(0, Math.min(10, Math.trunc(d))); return Math.round(x * k) / k; },
    ABS: (v) => Math.abs(one(v)), SQRT: (v) => { const x = one(v); if (x < 0) throw new SheetError('#NUM'); return Math.sqrt(x); },
    LN: (v) => { const x = one(v); if (x <= 0) throw new SheetError('#NUM'); return Math.log(x); },
    LOG: (v) => { const x = one(v); if (x <= 0) throw new SheetError('#NUM'); return Math.log10(x); },
    EXP: (v) => Math.exp(one(v)),
  };
  function one(v) { const n = nums(v); if (!n.length) throw new SheetError('#VALUE'); return n[0]; }

  function tokenize(src) {
    const out = [];
    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
      if (num) { out.push({ t: 'num', v: Number(num[0]) }); i += num[0].length; continue; }
      const word = /^\$?[A-Za-z]{1,8}\$?\d{0,4}/.exec(src.slice(i));
      if (word) { out.push({ t: 'word', v: word[0].replace(/\$/g, '').toUpperCase() }); i += word[0].length; continue; }
      if ('+-*/^(),:'.includes(ch)) { out.push({ t: ch }); i++; continue; }
      throw new SheetError('#ERR');
    }
    return out;
  }

  // Evaluates every cell. `cells` maps "A1" to what was typed; the answer maps "A1" to a
  // number, a string, or an error string starting with "#".
  function evaluate(cells) {
    const done = new Map(), busy = new Set();
    const value = (ref, depth) => {
      if (done.has(ref)) return done.get(ref);
      if (busy.has(ref) || depth > MAX_DEPTH) throw new SheetError('#CYCLE');
      const raw = cells[ref];
      let v;
      if (raw === undefined || raw === null || raw === '') v = null;
      else if (typeof raw === 'string' && raw.trim().startsWith('=')) {
        busy.add(ref);
        try { v = formula(raw.trim().slice(1), depth + 1); } finally { busy.delete(ref); }
      } else {
        const t = String(raw).trim();
        v = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t) ? Number(t) : String(raw);
      }
      done.set(ref, v);
      return v;
    };
    const formula = (src, depth) => {
      const tk = tokenize(src);
      let p = 0;
      const peek = () => tk[p], take = (t) => { if (tk[p] && tk[p].t === t) return tk[p++]; throw new SheetError('#ERR'); };
      const asNum = (v) => { if (v === null) return 0; if (typeof v === 'number') return v; if (typeof v === 'string' && v.startsWith('#')) throw new SheetError(v); throw new SheetError('#VALUE'); };
      const args = () => {
        const out = [];
        if (peek() && peek().t === ')') return out;
        for (;;) {
          const a = peek(), b = tk[p + 1], c = tk[p + 2];
          if (a && a.t === 'word' && b && b.t === ':' && c && c.t === 'word') {
            p += 3;
            const list = rangeCells(a.v, c.v);
            if (!list) throw new SheetError('#REF');
            for (const r of list) { const v = value(r, depth); if (typeof v === 'string' && v.startsWith('#')) throw new SheetError(v); out.push(v); }
          } else out.push(expr());
          if (peek() && peek().t === ',') { p++; continue; }
          return out;
        }
      };
      const atom = () => {
        const t = peek();
        if (!t) throw new SheetError('#ERR');
        if (t.t === 'num') { p++; return t.v; }
        if (t.t === '(') { p++; const v = expr(); take(')'); return v; }
        if (t.t === '-') { p++; return -asNum(power()); }
        if (t.t === '+') { p++; return asNum(power()); }
        if (t.t === 'word') {
          p++;
          if (peek() && peek().t === '(') {
            const f = FN[t.v];
            if (!f) throw new SheetError('#NAME');
            p++;
            const a = args();
            take(')');
            return f(a);
          }
          if (t.v === 'PI') return Math.PI;
          const ref = parseRef(t.v);
          if (!ref) throw new SheetError('#NAME');
          return asNum(value(refName(ref.c, ref.r), depth));
        }
        throw new SheetError('#ERR');
      };
      const power = () => { const b = asNum(atom()); if (peek() && peek().t === '^') { p++; return b ** asNum(power()); } return b; };
      const term = () => {
        let v = power();
        while (peek() && (peek().t === '*' || peek().t === '/')) {
          const op = tk[p++].t, r = power();
          if (op === '/' && r === 0) throw new SheetError('#DIV/0');
          v = op === '*' ? v * r : v / r;
        }
        return v;
      };
      const expr = () => {
        let v = term();
        while (peek() && (peek().t === '+' || peek().t === '-')) { const op = tk[p++].t, r = term(); v = op === '+' ? v + r : v - r; }
        return v;
      };
      const v = expr();
      if (p !== tk.length) throw new SheetError('#ERR');
      if (!Number.isFinite(v)) throw new SheetError('#NUM');
      return v;
    };
    const out = {};
    for (const ref of Object.keys(cells)) {
      try { out[ref] = value(ref, 0); } catch (e) { const msg = e instanceof SheetError ? e.message : '#ERR'; done.set(ref, msg); out[ref] = msg; }
    }
    return out;
  }
  // what a cell shows: numbers rounded to a sensible length, text as typed
  function show(v) {
    if (v === null || v === undefined) return '';
    if (typeof v !== 'number') return String(v);
    if (Number.isInteger(v)) return String(v);
    const a = Math.abs(v);
    return a !== 0 && (a < 1e-4 || a >= 1e12) ? v.toExponential(4) : String(Number(v.toPrecision(10)));
  }

  // ---------- CSV ----------
  function parseCsv(text) {
    const rows = [];
    let row = [], cell = '', quoted = false;
    const s = String(text).replace(/^\uFEFF/, '');
    const sep = (s.split('\n')[0].match(/;/g) || []).length > (s.split('\n')[0].match(/,/g) || []).length ? ';' : s.split('\n')[0].includes('\t') && !s.split('\n')[0].includes(',') ? '\t' : ',';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (quoted) {
        if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
      } else if (ch === '"' && cell === '') quoted = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
      if (rows.length >= MAX_ROWS) break;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.map((r) => r.slice(0, MAX_COLS));
  }
  function fromRows(rows) {
    const cells = {};
    rows.forEach((r, ri) => r.forEach((v, ci) => { if (v !== '' && ri < MAX_ROWS && ci < MAX_COLS) cells[refName(ci, ri)] = v; }));
    return cells;
  }
  // the filled area as rows of what each cell shows (`values` from evaluate)
  function toRows(cells, values) {
    const { cols, rows } = used(cells);
    return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => show(values ? values[refName(c, r)] : cells[refName(c, r)])));
  }
  function used(cells) {
    let cols = 0, rows = 0;
    for (const k of Object.keys(cells)) { if (cells[k] === '' || cells[k] == null) continue; const p = parseRef(k); if (p) { cols = Math.max(cols, p.c + 1); rows = Math.max(rows, p.r + 1); } }
    return { cols, rows };
  }

  // ---------- FASTA: one row per sequence (name, length, GC %) ----------
  function fasta(text) {
    const out = [];
    let cur = null;
    for (const raw of String(text).split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith(';')) continue;
      if (line.startsWith('>')) { if (out.length >= MAX_ROWS - 1) break; cur = { name: line.slice(1).trim().split(/\s+/)[0].slice(0, 80) || `seq${out.length + 1}`, len: 0, gc: 0, at: 0 }; out.push(cur); continue; }
      if (!cur) continue;
      for (const ch of line.toUpperCase()) {
        if (ch === 'G' || ch === 'C' || ch === 'S') { cur.gc++; cur.len++; } else if (ch === 'A' || ch === 'T' || ch === 'U' || ch === 'W') { cur.at++; cur.len++; } else if (/[A-Z*-]/.test(ch)) cur.len++;
      }
    }
    return out.map((s) => ({ name: s.name, length: s.len, gc: s.gc + s.at ? Math.round((1000 * s.gc) / (s.gc + s.at)) / 10 : 0 }));
  }

  // ---------- charts: the numbers in a range, as labels and series ----------
  // The first column holds the labels (or x values); each further column is one series, named
  // by its first row when that row is text.
  const blank = (v) => v === null || v === undefined || v === '';
  const isText = (v) => typeof v === 'string' && v !== '' && !/^#(DIV\/0|CYCLE|NAME|REF|VALUE|NUM|ERR)$/.test(v);
  /* What a chart draws from the cells a:b.
     opt.by   'cols' (each column is a series, the usual) or 'rows'
     opt.x    'first' (the first column is the bottom axis), 'count' (rows are counted, so the
              first column is a series too), anything else: worked out
     opt.sort in order of the bottom axis when that is numbers (for lines)
     Empty rows and columns are left out wherever they are: a selection is usually larger than the
     data. `series[].at` is the column (or row) it came from, `axis` that of the bottom axis, `box` the cells
     without the empty ones around them; `left` names what has no numbers. */
  function chartData(values, a, b, opt = {}) {
    const none = { labels: [], series: [], xs: null, xName: '', header: false, first: false, axis: null, box: null, left: [] };
    const t = readBlock(values, a, b, opt.by === 'rows');
    if (!t) return null;
    if (!t.us.length) return none;
    const { us, get, nameOf, header, top, box } = t, one = us.length === 1, rest = us.slice(1);
    let vs = t.vs;
    const firsts = vs.map((v) => get(us[0], v)), known = firsts.filter((v) => typeof v === 'number');
    // without a heading, numbers that go up and down are data, not a bottom axis
    const inOrder = known.every((v, i) => !i || v >= known[i - 1]) || known.every((v, i) => !i || v <= known[i - 1]);
    const first = !one && opt.x !== 'count' && (opt.x === 'first' || header || opt.sort === 'scatter' || firsts.some(isText) || inOrder);
    const hasNumber = (u) => vs.some((v) => typeof get(u, v) === 'number');
    const cand = first ? rest : us, used = cand.filter(hasNumber);
    if (!used.length) return { ...none, left: cand.map(nameOf) };
    const filled = vs.map((v) => used.some((u) => typeof get(u, v) === 'number'));
    vs = vs.slice(filled.indexOf(true), filled.lastIndexOf(true) + 1);
    let pts = vs.map((v, i) => ({ v, x: first ? get(us[0], v) : null, label: first ? show(get(us[0], v)) : String(i + 1) }));
    const numeric = first && pts.every((p) => typeof p.x === 'number');
    if (numeric && opt.sort) pts = pts.map((p, i) => [p, i]).sort((m, n) => m[0].x - n[0].x || m[1] - n[1]).map((m) => m[0]);
    const num = (v) => (typeof v === 'number' ? v : null);
    return {
      labels: pts.map((p) => p.label),
      series: used.map((u) => ({ name: header && !blank(get(u, top)) ? show(get(u, top)) : nameOf(u), at: u, values: pts.map((p) => num(get(u, p.v))) })),
      xs: numeric ? pts.map((p) => p.x) : null,
      xName: first ? (header && !blank(get(us[0], top)) ? show(get(us[0], top)) : nameOf(us[0])) : '',
      header, first, box, axis: first ? us[0] : null, left: cand.filter((u) => !used.includes(u)).map(nameOf),
    };
  }
  // The filled part of the cells a:b and its heading row, for charts and for the statistics
  function readBlock(values, a, b, rows = false) {
    const p = parseRef(a), q = parseRef(b);
    if (!p || !q) return null;
    const span = (m, n) => Array.from({ length: Math.abs(m - n) + 1 }, (_, i) => Math.min(m, n) + i);
    const get = rows ? (u, v) => values[refName(v, u)] : (u, v) => values[refName(u, v)];
    const nameOf = (u) => (rows ? `Row ${u + 1}` : `Column ${colName(u)}`);
    const cs = span(p.c, q.c), rs = span(p.r, q.r);
    let us = rows ? rs : cs, vs = rows ? cs : rs;
    vs = vs.filter((v) => us.some((u) => !blank(get(u, v))));
    us = us.filter((u) => vs.some((v) => !blank(get(u, v))));
    if (!us.length) return { us: [], vs: [], get, nameOf, header: false, top: null, box: null };
    const one = us.length === 1, rest = us.slice(1);
    // a title above the table
    while (!one && vs.length > 1 && isText(get(us[0], vs[0])) && rest.every((u) => blank(get(u, vs[0])))) vs = vs.slice(1);
    const top = vs[0], cell = rows ? (u, v) => refName(v, u) : refName, box = [cell(us[0], top), cell(us[us.length - 1], vs[vs.length - 1])];
    // words in the first row are headings, unless everything below them is words as well
    const words = (one ? us : rest).some((u) => isText(get(u, top)));
    const header = vs.length > 1 && (words || (!one && blank(get(us[0], top)) && rest.every((u) => !blank(get(u, top)))));
    return { us, vs: header ? vs.slice(1) : vs, get, nameOf, header, top, box };
  }
  /* Whole columns, words too: [{ name, at, raw, numbers, words }]. For groups, counts and tests */
  function columns(values, a, b, { by = 'cols' } = {}) {
    const t = readBlock(values, a, b, by === 'rows');
    if (!t) return null;
    return { header: t.header, box: t.box, cols: t.us.map((u) => {
      const raw = t.vs.map((v) => { const x = t.get(u, v); return blank(x) || (typeof x === 'string' && !isText(x)) ? null : x; });
      return { name: t.header && !blank(t.get(u, t.top)) ? show(t.get(u, t.top)) : t.nameOf(u), at: u, raw, numbers: raw.filter((x) => typeof x === 'number').length, words: raw.filter(isText).length };
    }) };
  }
  // the filled block around one cell, up to the empty rows and columns that surround it
  function blockAround(values, c, r) {
    let c0 = c, c1 = c, r0 = r, r1 = r;
    const any = (ca, cb, ra, rb) => { for (let y = Math.max(0, ra); y <= rb; y++) for (let x = Math.max(0, ca); x <= cb; x++) if (!blank(values[refName(x, y)])) return true; return false; };
    // down and up first: a table is mostly tall, and a row is quick to look at
    for (let grew = true; grew;) {
      grew = false;
      while (r1 < MAX_ROWS - 1 && any(c0 - 1, c1 + 1, r1 + 1, r1 + 1)) r1++;
      while (r0 > 0 && any(c0 - 1, c1 + 1, r0 - 1, r0 - 1)) r0--;
      if (c0 > 0 && any(c0 - 1, c0 - 1, r0 - 1, r1 + 1)) { c0--; grew = true; }
      if (c1 < MAX_COLS - 1 && any(c1 + 1, c1 + 1, r0 - 1, r1 + 1)) { c1++; grew = true; }
    }
    return any(c0, c1, r0, r1) ? [refName(c0, r0), refName(c1, r1)] : null;
  }
  // what a new chart shows: the block with the first number of the sheet; null without numbers
  function chartRange(values) {
    let at = null;
    for (const [k, v] of Object.entries(values)) if (typeof v === 'number') { const p = parseRef(k); if (!at || p.r < at.r || (p.r === at.r && p.c < at.c)) at = p; }
    return at && blockAround(values, at.c, at.r);
  }
  // steps of a log axis that hold lo and hi: 1, 2, 5, 10… while there is room, else powers of ten
  function logTicks(lo, hi) {
    const a = Math.floor(Math.log10(lo) + 1e-9), b = Math.ceil(Math.log10(hi) - 1e-9), out = [];
    const wide = b - a > 3, step = Math.max(1, Math.ceil((b - a) / 8));
    for (let k = a; k <= b + (wide ? step - 1 : 0); k += wide ? step : 1) for (const m of wide ? [1] : [1, 2, 5]) out.push(Number((m * 10 ** k).toPrecision(3)));
    let i = 0, j = out.length - 1;
    while (i < j - 1 && out[i + 1] <= lo * (1 + 1e-9)) i++;
    while (j > i + 1 && out[j - 1] >= hi * (1 - 1e-9)) j--;
    return out.slice(i, j + 1);
  }
  // "nice" axis steps: 1, 2 or 5 times a power of ten, about `count` of them
  function ticks(lo, hi, count = 5) {
    if (!(hi > lo)) { hi = lo + 1; }
    const raw = (hi - lo) / count, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
    const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
    const out = [];
    for (let v = Math.floor(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
    return out;
  }

  const api = { colName, colIndex, refName, parseRef, rangeCells, evaluate, show, parseCsv, fromRows, toRows, used, fasta, chartData, columns, chartRange, blockAround, ticks, logTicks, MAX_COLS, MAX_ROWS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Sheet = api;
})(typeof self !== 'undefined' ? self : this);
