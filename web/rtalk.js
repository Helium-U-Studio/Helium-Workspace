// How Helium's page speaks with R (3.6.0). No page, no state: quoting, reading what R sends back,
// finding the statement under the caret, sheets named in code, and R Markdown reports.
(function (root) {
  'use strict';
  /** `text` as a string in R code, on one line and in plain ASCII, whatever R's own encoding is */
  function quote(text) {
    let out = '"';
    for (const ch of String(text).replace(/\r\n?/g, '\n')) {
      const c = ch.codePointAt(0);
      if (ch === '\\' || ch === '"') out += '\\' + ch;
      else if (ch === '\n') out += '\\n';
      else if (ch === '\t') out += '\\t';
      else if (c === 0 || (c >= 0xd800 && c <= 0xdfff)) continue; // R has no such letters
      else if (c < 32 || c === 127) out += '\\u' + c.toString(16).padStart(4, '0');
      else if (c < 127) out += ch;
      else out += c > 0xffff ? '\\U' + c.toString(16).padStart(8, '0') : '\\u' + c.toString(16).padStart(4, '0');
    }
    return out + '"';
  }

  /**
   * Reads R's output as it comes, in pieces of any size: text to show, and messages of the helper
   * (`\u0001{json}\u0002` and a new line). feed(piece) → [{ text }, { msg }, …] in order.
   */
  class Reader {
    constructor() { this.held = ''; this.skip = false; }
    feed(piece) {
      const out = [];
      let s = this.held + piece;
      this.held = '';
      const text = (t) => { if (t) out.push({ text: t }); };
      while (s) {
        if (this.skip) { this.skip = false; if (s[0] === '\r') s = s.slice(1); if (s[0] === '\n') { s = s.slice(1); continue; } if (!s) { this.skip = true; break; } }
        const a = s.indexOf('\u0001');
        if (a < 0) { text(s); break; }
        text(s.slice(0, a));
        const b = s.indexOf('\u0002', a);
        if (b < 0) { this.held = s.slice(a); break; }
        try { out.push({ msg: JSON.parse(s.slice(a + 1, b)) }); } catch { text(s.slice(a + 1, b)); } // not ours: shown as it is
        s = s.slice(b + 1); this.skip = true;
      }
      return out;
    }
  }

  /** The bytes behind a string of hex digits */
  function bytes(hex) { const n = hex.length >> 1, out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16); return out; }

  // ----- R code -----
  const BODY = new Set(['if', 'while', 'for', 'function']); // (…) after these is followed by a body
  const OPEN_WORD = new Set(['else', 'repeat', 'in']);
  /**
   * The statements of a script: [{ from, to, open }], lines from 1. A statement goes on while a
   * bracket or a string is open or its last word asks for more. `open`: the text ends inside it.
   */
  function statements(code) {
    const s = String(code).replace(/\r\n?/g, '\n'), out = [], stack = [];
    let line = 1, i = 0, from = 0, last = 0, more = false, word = '', ends = 0;
    const close = () => { if (from) out.push({ from, to: last, open: false }); from = 0; more = false; word = ''; };
    const begin = () => { if (!from) from = line; last = line; };
    while (i < s.length) {
      const ch = s[i];
      if (ch === '\n') { if (from && !stack.length && !more) close(); line++; i++; continue; }
      if (ch === ' ' || ch === '\t' || ch === '\f' || ch === '\u00a0') { i++; continue; }
      if (ch === '#') { while (i < s.length && s[i] !== '\n') i++; continue; }
      const raw = /^[rR](["'])(-*)([([{])/.exec(s.slice(i, i + 40));
      if (raw && !/[\w.]/.test(s[i - 1] || '')) {
        begin();
        const end = { '(': ')', '[': ']', '{': '}' }[raw[3]] + raw[2] + raw[1], at = s.indexOf(end, i + raw[0].length), to = at < 0 ? s.length : at + end.length;
        for (; i < to; i++) if (s[i] === '\n') line++;
        last = line; more = at < 0; word = ''; if (at < 0) break;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        begin(); i++;
        while (i < s.length && s[i] !== ch) { if (s[i] === '\\') i++; if (s[i] === '\n') line++; i++; }
        last = line; more = i >= s.length; word = ''; i++;
        if (more) break;
        continue;
      }
      begin();
      const name = /^[A-Za-z.\u00c0-\uffff][\w.\u00c0-\uffff]*/.exec(s.slice(i, i + 200));
      if (name) { word = name[0]; i += word.length; more = OPEN_WORD.has(word) || BODY.has(word); continue; }
      if ('([{'.includes(ch)) { stack.push({ ch, body: ch === '(' && BODY.has(word) }); word = ''; more = false; i++; continue; }
      if (')]}'.includes(ch)) {
        const o = stack.pop(); i++; word = ''; more = !!(o && o.body); // if (x) … its body may be on the next line
        ends = line; continue;
      }
      if (ch === ';') { i++; word = ''; more = false; continue; }
      if (ch === '%') { const e = /^%[^%\n]*%/.exec(s.slice(i, i + 80)); if (e) { i += e[0].length; more = true; word = ''; continue; } }
      if ('+-*/^<>=!&|~?:,$@\\'.includes(ch)) { more = !(ch === ',' && !stack.length); if (ch === '\\') word = 'function'; else word = ''; i++; continue; }
      more = false; word = ''; i++;
    }
    if (from) out.push({ from, to: Math.max(last, ends), open: stack.length > 0 || more });
    return out;
  }
  /** What Ctrl+Enter runs with the caret on `line`: { from, to, next }, or null when nothing follows */
  function statementAt(code, line) {
    const all = statements(code), at = all.findIndex((s) => s.to >= line);
    if (at < 0) return null;
    const s = all[at], after = all[at + 1];
    return { from: s.from, to: s.to, next: after ? after.from : s.to + 1 };
  }
  /** Is this whole, or is R still waiting for more (an open bracket, a line that ends in +)? */
  const whole = (code) => { const all = statements(code); return !all.length || !all[all.length - 1].open; };
  const wordAt = (text, col) => { const a = /[\w.:]*$/.exec(text.slice(0, col))[0], b = /^[\w.:]*/.exec(text.slice(col))[0]; return (a + b).replace(/^:+|:+$/g, ''); };

  // ----- sheets -----
  /** The file a sheet's name stands for (`sheet_file` in helium.R does the same sum) */
  function sheetFile(name) { const c = [...String(name)].map((x) => x.codePointAt(0)); let h = 7; for (const k of c) h = (h * 31 + k) % 2147483647; return `s${h}-${c.length}.csv`; }
  /** The sheets that code reads: every read_sheet("…") outside comments, once each */
  function sheetsIn(code) {
    const out = new Set(), re = /#[^\n]*|read_sheet\s*\(\s*(?:name\s*=\s*)?("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g;
    for (const m of String(code).matchAll(re)) if (m[1]) out.add(m[1].slice(1, -1).replace(/\\(.)/g, (_, c) => ({ n: '\n', t: '\t' })[c] || c));
    return [...out];
  }
  /** Rows of values as CSV: a cell with a comma, a quote or a line break in quotes */
  function csv(rows) { return rows.map((r) => r.map((v) => { const t = v == null ? '' : String(v); return /[",\n\r]/.test(t) || /^\s|\s$/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\n') + '\n'; }
  /** A name for a sheet as R would have it: "Growth curve 1" → growth_curve_1 */
  function varName(name) { const t = String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40); return !t ? 'data1' : /^[0-9]/.test(t) || ['if', 'else', 'for', 'in', 'while', 'repeat', 'function', 'next', 'break', 'true', 'false', 'null', 'na', 'inf', 'nan'].includes(t) ? `x${t}` : t; }

  // ----- reports: R Markdown -----
  const OPTS = { echo: true, eval: true, include: true, message: true, warning: true, results: 'markup', error: false, 'fig.cap': '', 'fig.width': 7, 'fig.height': 5 };
  function option(text) { const t = text.trim(); if (/^(TRUE|T)$/.test(t)) return true; if (/^(FALSE|F)$/.test(t)) return false; if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t); const m = /^(["'])(.*)\1$/s.exec(t); return m ? m[2] : t; }
  /** echo=FALSE, fig.cap="A, B" → { echo: false, 'fig.cap': 'A, B' } */
  function options(text) {
    const out = {};
    for (const m of String(text).matchAll(/([\w.]+)\s*=\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^,]*)/g)) if (Object.hasOwn(OPTS, m[1])) { const v = option(m[2]); if (typeof v === typeof OPTS[m[1]] || m[1] === 'results') out[m[1]] = v; }
    return out;
  }
  /**
   * An R Markdown file in parts: { title, author, date, parts: [{ md } | { code, line, label, opts }] }.
   * `line`: where the code starts in the file. A chunk of another language stays text.
   */
  function report(text) {
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n'), out = { title: '', author: '', date: '', parts: [] };
    let i = 0, md = [], base = { ...OPTS };
    if (lines[0] === '---') {
      const end = lines.indexOf('---', 1);
      if (end > 0) { for (const l of lines.slice(1, end)) { const m = /^(title|author|date)\s*:\s*(.*)$/.exec(l); if (m) out[m[1]] = String(option(m[2])); } i = end + 1; }
    }
    const flush = () => { if (md.join('').trim()) out.parts.push({ md: md.join('\n') }); md = []; };
    for (; i < lines.length; i++) {
      const m = /^\s*(`{3,}|~{3,})\s*\{\s*r\b[ ,]*(.*?)\}\s*$/i.exec(lines[i]);
      if (!m) {
        const other = /^\s*(`{3,}|~{3,})/.exec(lines[i]);
        md.push(lines[i]);
        if (other) { while (++i < lines.length) { md.push(lines[i]); if (lines[i].trim().startsWith(other[1])) break; } } // code to show, not to run
        continue;
      }
      flush();
      const code = [], line = i + 2;
      while (++i < lines.length && !lines[i].trim().startsWith(m[1])) code.push(lines[i]);
      const label = /^([\w. -]+?)\s*(?:,|$)/.exec(m[2]), opts = { ...base, ...options(m[2]) };
      // #| echo: false, as newer files write it
      while (code.length && /^#\|/.test(code[0])) { const o = /^#\|\s*([\w.-]+)\s*:\s*(.*)$/.exec(code[0]); if (o) Object.assign(opts, options(`${o[1].replace('fig-', 'fig.')}=${/^(true|false)$/.test(o[2].trim()) ? o[2].trim().toUpperCase() : /^[\d.]+$/.test(o[2].trim()) ? o[2] : JSON.stringify(String(option(o[2])))}`)); code[0] = ''; if (code.every((c) => c === '' || /^#\|/.test(c)) || !/^#\|/.test(code[1] || '')) break; code.shift(); }
      const text_ = code.join('\n');
      const set = /opts_chunk\$set\(([\s\S]*?)\)/.exec(text_);
      if (set) { base = { ...base, ...options(set[1]) }; } // the usual first chunk: what holds for all that follow
      out.parts.push({ code: set ? text_.replace(/^.*opts_chunk\$set\([\s\S]*?\)\s*$/m, '') : text_, line, label: label && !label[1].includes('=') ? label[1].trim() : '', opts });
    }
    flush();
    return out;
  }
  /** Text with `r …` in it: { text with \u0002n\u0002 in their place, codes: [ … ] } */
  function inline(md) { const codes = []; return { text: String(md).replace(/`r\s+([^`]+)`/g, (_, c) => { codes.push(c.trim()); return `\u0002${codes.length - 1}\u0002`; }), codes }; }

  const RTalk = { quote, Reader, bytes, statements, statementAt, whole, wordAt, sheetFile, sheetsIn, csv, varName, report, inline, OPTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = RTalk; else root.RTalk = RTalk;
})(typeof window !== 'undefined' ? window : globalThis);
