// Plate reader files: wells (A1 to H12, or up to P24) and times, out of what the machine exported.
// Pure: text in, numbers out. Understands four layouts, by what the cells look like and not by the
// maker's name: a row for each time with a column for each well; a row for each well with a column for
// each time; grids of the plate, one or one for each time; and a list of well and value.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Sheet = node ? require('./sheet.js') : root.Sheet;
  const WELLS_MAX = 384, TIMES_MAX = 1999; // one sheet holds 2,000 rows, one is the heading

  // "A01", "a1", "A1 " → "A1"; '' when it is not a well
  function well(t) { const m = /^\s*([A-Pa-p])\s*0?([1-9]|1\d|2[0-4])\s*$/.exec(String(t ?? '')); return m ? m[1].toUpperCase() + Number(m[2]) : ''; }
  const at = (w) => [w.charCodeAt(0) - 65, Number(w.slice(1)) - 1];
  const order = (a, b) => { const p = at(a), q = at(b); return p[0] - q[0] || p[1] - q[1]; };
  // a reading: "0,512" and "0.512" alike; machines write OVRFLW, "-", "****" for none
  function number(t) { const s = String(t ?? '').trim(); const v = /^[+-]?\d+,\d+(e[+-]?\d+)?$/i.test(s) ? Number(s.replace(',', '.')) : /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : NaN; return Number.isFinite(v) ? v : null; }
  /* A time in hours: "0:10:00", "1.00:30:00", "2 h 10 min", "600 s", or a bare number in `unit` */
  function hours(t, unit = 'h') {
    const s = String(t ?? '').trim().toLowerCase();
    if (!s) return null;
    let m = /^(?:(\d+)[. ])?(\d+):(\d{1,2})(?::(\d{1,2}(?:[.,]\d+)?))?$/.exec(s);
    if (m) return Number(m[1] || 0) * 24 + Number(m[2]) + Number(m[3]) / 60 + Number(String(m[4] || 0).replace(',', '.')) / 3600;
    m = /^(?:([\d.,]+)\s*(?:h|hr|hrs|hours?))?\s*(?:([\d.,]+)\s*(?:min|m|mins|minutes?))?\s*(?:([\d.,]+)\s*(?:s|sec|secs|seconds?))?$/.exec(s);
    if (m && (m[1] || m[2] || m[3])) { const n = [m[1], m[2], m[3]].map((x) => (x ? number(x) : 0)); return n.some((x) => x === null) ? null : n[0] + n[1] / 60 + n[2] / 3600; }
    const v = number(s); return v === null ? null : v / { h: 1, min: 60, s: 3600 }[unit];
  }
  const unitIn = (t) => { const s = String(t ?? '').toLowerCase(); return /\b(s|sec|secs|seconds?)\b/.test(s) ? 's' : /\b(min|mins|minutes?|m)\b/.test(s) ? 'min' : /\b(h|hr|hrs|hours?)\b/.test(s) ? 'h' : ''; };

  // what separates the cells: the one that gives the most cells; machines in many countries use ;
  function rowsOf(text) {
    const t = String(text).replace(/^\uFEFF/, ''), few = t.slice(0, 20000), n = (c) => few.split(c).length;
    if (n('\t') > n(',') / 3 && n('\t') > n(';') / 3 && n('\t') > 3) return t.split(/\r?\n/).map((l) => l.split('\t').map((c) => c.replace(/^"(.*)"$/, '$1').trim()));
    if (n(';') > n('\n') && n(';') > n(',') / 2) return t.split(/\r?\n/).map((l) => l.split(';').map((c) => c.replace(/^"(.*)"$/, '$1').trim()));
    return Sheet.parseCsv(t).map((r) => r.map((c) => String(c).trim()));
  }

  /* { wells: ['A1', …], times: [hours, …] or null, data: { A1: [number or null, …] }, layout, guessed? }
     or { error } with a sentence. */
  function read(text) {
    const rows = rowsOf(text), done = (data, times, layout, more = {}) => {
      const wells = Object.keys(data).filter((w) => data[w].some((v) => v !== null)).sort(order).slice(0, WELLS_MAX);
      if (!wells.length) return null;
      return { wells, times: times && times.length > 1 ? times.slice(0, TIMES_MAX) : null, data: Object.fromEntries(wells.map((w) => [w, data[w].slice(0, TIMES_MAX)])), layout, ...(times && times.length > TIMES_MAX ? { cut: times.length } : {}), ...more };
    };
    const byTime = () => { // a heading row with wells in it, times beneath
      for (let r = 0; r < rows.length; r++) {
        const cols = rows[r].map((c, i) => [well(c), i]).filter(([w]) => w);
        if (cols.length < 3 || new Set(cols.map((c) => c[0])).size < cols.length) continue;
        const tc = rows[r].findIndex((c) => /time|zeit|hour|\bh\b/i.test(c) && !well(c)), body = [];
        for (let q = r + 1; q < rows.length; q++) { const v = cols.map(([, i]) => number(rows[q][i])); if (v.every((x) => x === null)) { if (body.length) break; continue; } body.push([tc >= 0 ? rows[q][tc] : String(body.length), v]); }
        if (!body.length) continue;
        const head = tc >= 0 ? rows[r][tc] : '', unit = unitIn(head), raw = body.map((b) => hours(b[0], unit || 'h')), ok = raw.every((x) => x !== null) && raw.every((x, i) => !i || x >= raw[i - 1]);
        // seconds without saying so: a run of 90 or more hours in steps that only make sense as seconds
        const guess = ok && !unit && tc >= 0 && body.length > 2 && raw[raw.length - 1] > 1000 && body.every((b) => number(b[0]) !== null), times = !ok ? body.map((_, i) => i) : guess ? raw.map((x) => x / 3600) : raw;
        return done(Object.fromEntries(cols.map(([w], k) => [w, body.map((b) => b[1][k])])), times, 'time', guess ? { guessed: 'The times have no unit and are large, so they are read as seconds.' } : !ok || tc < 0 ? { guessed: 'No times were found, so the readings are counted.' } : {});
      }
      return null;
    };
    const byWell = () => { // a row for each well, times across
      const first = rows.findIndex((r) => well(r[0]) || (/^[A-P]$/i.test(r[0] || '') && /^\d{1,2}$/.test(r[1] || '') && r.length > 4 && !/^\d+$/.test(r[2] || '')));
      if (first < 0) return null;
      const split = !well(rows[first][0]), name = (r) => (split ? well(`${r[0]}${r[1]}`) : well(r[0])), from = split ? 2 : 1, data = {}; let start = -1, n = 0;
      const lines = []; for (let q = first; q < rows.length; q++) { if (name(rows[q])) lines.push(rows[q]); else if (rows[q].some(Boolean)) break; }
      for (let c = from; c < rows[first].length; c++) if (lines.filter((l) => number(l[c]) !== null).length >= lines.length * 0.6) { start = c; break; }
      if (start < 0) return null;
      n = Math.max(...lines.map((l) => l.length)) - start; while (n > 1 && lines.every((l) => number(l[start + n - 1]) === null)) n--;
      for (const l of lines) data[name(l)] = Array.from({ length: n }, (_, i) => number(l[start + i]));
      if (n < 2) return done(data, null, 'list');
      for (let h = first - 1; h >= Math.max(0, first - 4); h--) { const unit = unitIn(rows[h].slice(0, start).join(' ')), t = Array.from({ length: n }, (_, i) => hours(rows[h][start + i], unit || 'h')); if (t.every((x) => x !== null) && t.every((x, i) => !i || x >= t[i - 1]) && t[n - 1] > t[0]) return done(data, t, 'well'); }
      return done(data, Array.from({ length: n }, (_, i) => i), 'well', { guessed: 'No times were found, so the readings are counted.' });
    };
    const grids = () => { // the plate as it lies: 1 2 3 … across, A B C … down; one for each reading
      const found = [];
      for (let r = 0; r < rows.length; r++) {
        const from = rows[r].findIndex((c, i) => c === '1' && rows[r][i + 1] === '2' && rows[r][i + 2] === '3'); if (from < 1) continue;
        let w = 0; while (rows[r][from + w] === String(w + 1)) w++;
        const g = {}; let q = r + 1; for (; q < rows.length; q++) { const l = (rows[q][from - 1] || rows[q][0] || '').trim().toUpperCase(); if (!/^[A-P]$/.test(l) || l.charCodeAt(0) - 65 !== q - r - 1) break; for (let c = 0; c < w; c++) g[`${l}${c + 1}`] = number(rows[q][from + c]); }
        if (q - r < 3) continue;
        let time = null; for (let u = r; u >= Math.max(0, r - 3) && time === null; u--) for (const c of u === r ? rows[u].slice(0, from) : rows[u]) { const t = /time|zeit/i.test(c) ? hours(c.replace(/^[^\d]*/, ''), unitIn(c) || 'h') : /\d+\s*(h|min|s)\b|:\d\d/.test(c) ? hours(c) : null; if (t !== null) { time = t; break; } }
        found.push({ g, time }); r = q - 1;
      }
      if (!found.length) return null;
      const wells = [...new Set(found.flatMap((f) => Object.keys(f.g)))], timed = found.every((f, i) => f.time !== null && (!i || f.time >= found[i - 1].time)) && found[found.length - 1].time > found[0].time;
      return done(Object.fromEntries(wells.map((w) => [w, found.map((f) => (f.g[w] === undefined ? null : f.g[w]))])), found.length > 1 ? found.map((f, i) => (timed ? f.time : i)) : null, 'grid', found.length > 1 && !timed ? { guessed: `${found.length} plates one after another, without times: they are counted.` } : {});
    };
    return byTime() || grids() || byWell() || { error: 'No wells were found. The file should have names such as A1 to H12, or a grid with 1 to 12 across and A to H down.' };
  }

  /* The sheet: groups as replicate columns ("KO 1", "KO 2"…). map: { A1: 'KO' }, blank: the name of the
     wells without cells; they are taken off at each time when subtract is on. */
  function toRows(plate, map, { blank = 'Blank', subtract = false } = {}) {
    const names = [], by = new Map(); for (const w of plate.wells) { const g = map[w]; if (!g) continue; if (!by.has(g)) { by.set(g, []); names.push(g); } by.get(g).push(w); }
    const n = plate.data[plate.wells[0]].length, base = by.get(blank) && subtract ? Array.from({ length: n }, (_, i) => { const v = by.get(blank).map((w) => plate.data[w][i]).filter((x) => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; }) : null;
    const use = names.filter((g) => !(base && g === blank)), val = (w, i) => { const v = plate.data[w][i]; return v === null ? '' : String(Number((base ? v - base[i] : v).toFixed(5))); };
    if (!use.length) return [];
    if (!plate.times) { const most = Math.max(...use.map((g) => by.get(g).length)); return [use, ...Array.from({ length: most }, (_, k) => use.map((g) => (by.get(g)[k] ? val(by.get(g)[k], 0) : '')))]; }
    const cols = use.flatMap((g) => by.get(g).map((w, k, all) => [all.length > 1 ? `${g} ${k + 1}` : g, w]));
    return [['Time (h)', ...cols.map((c) => c[0])], ...plate.times.map((t, i) => [String(Number(t.toPrecision(6))), ...cols.map(([, w]) => val(w, i))])];
  }
  const api = { well, hours, number, read, toRows, at, WELLS_MAX };
  if (node) module.exports = api; else root.Plate = api;
})(typeof window !== 'undefined' ? window : globalThis);
