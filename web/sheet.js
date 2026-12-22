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
  function chartData(values, a, b) {
    const p = parseRef(a), q = parseRef(b);
    if (!p || !q) return null;
    const c0 = Math.min(p.c, q.c), c1 = Math.max(p.c, q.c), r0 = Math.min(p.r, q.r), r1 = Math.max(p.r, q.r);
    const at = (c, r) => values[refName(c, r)];
    const header = c1 > c0 && [...Array(c1 - c0).keys()].some((i) => typeof at(c0 + 1 + i, r0) === 'string');
    const start = header ? r0 + 1 : r0;
    const labels = [], series = [];
    const single = c1 === c0;
    for (let c = single ? c0 : c0 + 1; c <= c1; c++) series.push({ name: header ? show(at(c, r0)) : single ? 'Values' : colName(c), values: [] });
    for (let r = start; r <= r1; r++) {
      labels.push(single ? String(r - start + 1) : show(at(c0, r)));
      series.forEach((s, i) => { const v = at(single ? c0 : c0 + 1 + i, r); s.values.push(typeof v === 'number' ? v : null); });
    }
    const xs = single ? null : labels.map((l) => (/^[+-]?\d/.test(l) && Number.isFinite(Number(l)) ? Number(l) : null));
    return { labels, series, xs: xs && xs.every((x) => x !== null) ? xs : null };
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

  const api = { colName, colIndex, refName, parseRef, rangeCells, evaluate, show, parseCsv, fromRows, toRows, used, fasta, chartData, ticks, MAX_COLS, MAX_ROWS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Sheet = api;
})(typeof self !== 'undefined' ? self : this);
