// Markdown to HTML for what Helium shows (3.7.0): Library files, Quick Look and R reports. Pure, so
// it is tested in Node. Everything is escaped here, and the page cleans the result again with
// sanitize(), which has the last word on tags, links and pictures.
//
// Read as people write it: a line that is broken in the middle of a sentence goes on (a list
// line too), lists can be inside lists, and `> [!TIP]` is a callout. Not read: HTML and footnotes.
(function (root) {
  'use strict';
  const DEPTH_MAX = 8; // lists and quotes inside each other; deeper ones are laid flat
  const LINES_MAX = 60000;
  const WORDS_MAX = 40000; // characters of one paragraph in which bold, links and so on are looked for
  const KINDS = { note: 'note', info: 'note', important: 'idea', idea: 'idea', tip: 'tip', success: 'tip', warning: 'warn', caution: 'danger', warn: 'warn', danger: 'danger', error: 'danger', bug: 'danger' };

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // the words of one paragraph, heading, line or cell. Code comes out first, so that nothing in it is read.
  function inline(text) {
    if (text.length > WORDS_MAX) return esc(text);
    const kept = [];
    const keep = (html) => { kept.push(html); return `\uE100${kept.length - 1}\uE100`; };
    let s = String(text).replace(/\uE100/g, '');
    s = s.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (m, t, code) => keep(`<code>${esc(code.replace(/^ (.*) $/, '$1'))}</code>`));
    s = s.replace(/\\([\\`*_{}[\]()#+\-.!|~=>])/g, (m, c) => keep(esc(c)));
    s = esc(s);
    s = s.replace(/!\[([^\]\n]*)\]\([^)\n]*\)/g, (m, alt) => (alt.trim() ? `<i>[${alt.trim()}]</i>` : '')); // no picture is fetched: its words stand for it
    s = s.replace(/\[([^\]\n]+)\]\(\s*(?:&lt;)?([^\s)&]+(?:&amp;[^\s)&]*)*)(?:&gt;)?(?:\s+&quot;[^\n]*?&quot;)?\s*\)/g, (m, words, href) => `${keep(`<a href="${href}">`)}${words}${keep('</a>')}`);
    s = s.replace(/&lt;(https?:\/\/[^\s&]+(?:&amp;[^\s&]+)*)&gt;/g, (m, href) => keep(`<a href="${href}">${href}</a>`));
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<\uE100]*[^\s<\uE100.,;:!?)'"])/g, (m, a, href) => a + keep(`<a href="${href}">${href}</a>`));
    s = s.replace(/\*\*\*(?=\S)([^\n]*?\S)\*\*\*/g, '<b><i>$1</i></b>');
    s = s.replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g, '<b>$1</b>').replace(/(^|[^\p{L}\p{N}_])__(?=\S)([^\n]*?\S)__(?![\p{L}\p{N}_])/gu, '$1<b>$2</b>');
    s = s.replace(/(^|[^*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g, '$1<i>$2</i>').replace(/(^|[^\p{L}\p{N}_])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\p{L}\p{N}_])/gu, '$1<i>$2</i>');
    s = s.replace(/~~(?=\S)([^\n]*?\S)~~/g, '<s>$1</s>').replace(/==(?=\S)([^\n]*?\S)==/g, '<mark>$1</mark>');
    s = s.replace(/(?: {2,}|\uE101)\n/g, '<br>').replace(/\n/g, ' ');
    // what was kept can hold something kept (a link round a piece of code): twice is as deep as it goes
    for (let i = 0; i < 2; i++) s = s.replace(/\uE100(\d+)\uE100/g, (m, n) => (kept[n] === undefined ? '' : kept[n]));
    return s;
  }

  const FENCE = /^( {0,3})(`{3,}|~{3,})\s*([^\s`{]*)[^`]*$/;
  const HEAD = /^ {0,3}(#{1,6})(?:\s+(.*?))?\s*#*\s*$/;
  const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
  const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(?:\s+(.*))?$/;
  const QUOTE = /^ {0,3}>\s?(.*)$/;
  const width = (ws) => { let n = 0; for (const c of ws) n += c === '\t' ? 4 - (n % 4) : 1; return n; };
  // the cells of a table's line; a bar inside code or after \ is a letter
  function cells(line) {
    const out = [];
    let cell = '', code = false;
    const s = line.trim().replace(/^\|/, '').replace(/\|\s*$/, '');
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '\\' && s[i + 1] === '|') { cell += '|'; i++; } else if (s[i] === '`') { code = !code; cell += '`'; } else if (s[i] === '|' && !code) { out.push(cell.trim()); cell = ''; } else cell += s[i];
    }
    out.push(cell.trim());
    return out;
  }
  const isBars = (line) => /\|/.test(line) && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(line);

  function blocks(lines, depth) {
    const out = [];
    let para = [];
    const flush = () => { if (para.length) { out.push(`<p>${inline(para.join('\n').replace(/\\\n/g, '\uE101\n'))}</p>`); para = []; } };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let m;
      if (!line.trim()) { flush(); continue; }
      if ((m = FENCE.exec(line))) {
        flush();
        const end = new RegExp(`^ {0,3}${m[2][0] === '`' ? '`' : '~'}{${m[2].length},}\\s*$`), body = [], cut = new RegExp(`^ {0,${m[1].length}}`);
        while (++i < lines.length && !end.test(lines[i])) body.push(lines[i].replace(cut, ''));
        const lang = m[3].toLowerCase().replace(/[^a-z0-9+#-]/g, '').slice(0, 20);
        out.push(`<pre${lang ? ` data-lang="${esc(langOf(lang))}"` : ''}>${esc(body.join('\n'))}</pre>`);
        continue;
      }
      if ((m = HEAD.exec(line))) { flush(); const n = Math.min(4, m[1].length); out.push(`<h${n}>${inline(m[2] || '')}</h${n}>`); continue; }
      // a line under words makes them a heading; on its own it divides
      if (para.length && /^ {0,3}(=+|-+)\s*$/.test(line) && !(para.length > 1 && /-/.test(line) && line.trim().length < 3)) { const n = /=/.test(line) ? 1 : 2; const words = para.join('\n'); para = []; out.push(`<h${n}>${inline(words)}</h${n}>`); continue; }
      if (RULE.test(line)) { flush(); out.push('<hr>'); continue; }
      if (QUOTE.test(line)) {
        flush();
        const body = [];
        while (i < lines.length && lines[i].trim() && (QUOTE.test(lines[i]) || (body.length && body[body.length - 1].trim() && !ITEM.test(lines[i]) && !HEAD.test(lines[i]) && !FENCE.test(lines[i])))) { const q = QUOTE.exec(lines[i]); body.push(q ? q[1] : lines[i]); i++; }
        i--;
        const say = /^\s*\[!([a-z]+)\]\s*(.*)$/i.exec(body[0] || ''), kind = say && KINDS[say[1].toLowerCase()];
        if (kind) body.splice(0, 1, ...(say[2] ? [`**${say[2].trim()}**`, ''] : []));
        out.push(`<blockquote${kind ? ` data-kind="${kind}"` : ''}>${depth < DEPTH_MAX ? blocks(body, depth + 1) : inline(body.join(' '))}</blockquote>`);
        continue;
      }
      if ((m = ITEM.exec(line)) && !(para.length && (m[3] === undefined || (/^\d/.test(m[2]) && !/^1[.)]/.test(m[2]))))) {
        flush();
        i = list(lines, i, depth, out) - 1;
        continue;
      }
      if (/\|/.test(line) && i + 1 < lines.length && isBars(lines[i + 1]) && cells(line).length === cells(lines[i + 1]).length) {
        flush();
        const head = cells(line), rows = [];
        i++;
        while (i + 1 < lines.length && lines[i + 1].trim() && /\|/.test(lines[i + 1])) rows.push(cells(lines[++i]));
        out.push(`<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${head.map((_, k) => `<td>${inline(r[k] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
        continue;
      }
      para.push(line.replace(/^\s+/, ''));
    }
    flush();
    return out.join('');
  }
  // one list, from the line `i`; returns the first line after it. What is under an item, or goes on
  // with its sentence, belongs to it.
  function list(lines, i, depth, out) {
    const first = ITEM.exec(lines[i]), at = width(first[1]), kind = /\d/.test(first[2]) ? 'ol' : 'ul';
    const items = [];
    while (i < lines.length) {
      const m = ITEM.exec(lines[i]);
      if (!m || RULE.test(lines[i]) || width(m[1]) < at || width(m[1]) > at + 1 || (/\d/.test(m[2]) ? 'ol' : 'ul') !== kind) break;
      const inner = at + m[2].length + 1, body = [m[3] || ''];
      i++;
      while (i < lines.length) {
        const l = lines[i], ws = width(/^\s*/.exec(l)[0]), it = ITEM.exec(l);
        if (!l.trim()) {
          let k = i + 1;
          while (k < lines.length && !lines[k].trim()) k++;
          if (k >= lines.length || width(/^\s*/.exec(lines[k])[0]) < at + 2) break;
          body.push(''); i++; continue;
        }
        if (it ? ws <= at + 1 : ws < at + 2 && (!body[body.length - 1].trim() || HEAD.test(l) || QUOTE.test(l) || FENCE.test(l) || RULE.test(l))) break; // the next item, or something else begins
        let cut = 0, k = 0;
        while (k < l.length && cut < inner && /\s/.test(l[k])) { cut += l[k] === '\t' ? 4 - (cut % 4) : 1; k++; }
        body.push(l.slice(k)); i++;
      }
      items.push(body);
      let k = i;
      while (k < lines.length && !lines[k].trim()) k++;
      const next = k < lines.length && ITEM.exec(lines[k]);
      if (k > i && next && width(next[1]) >= at && width(next[1]) <= at + 1 && !RULE.test(lines[k])) i = k; // a blank line between two items
    }
    const html = items.map((body) => {
      const box = /^\[([ xX])\](?:\s+|$)(.*)$/.exec(body[0]);
      if (box) body[0] = box[2];
      let words = depth < DEPTH_MAX ? blocks(body, depth + 1) : inline(body.join(' '));
      words = words.replace(/^<p>([\s\S]*?)<\/p>/, '$1'); // an item begins with its words, not with a paragraph
      return `<li${box ? ` data-check="${box[1] === ' ' ? 0 : 1}"` : ''}>${words}</li>`;
    });
    out.push(`<${kind}>${html.join('')}</${kind}>`);
    return i;
  }

  // what people call a language, by the name Helium has for it (the ids of 51-code.js)
  const LANG = { js: 'javascript', jsx: 'javascript', mjs: 'javascript', ts: 'typescript', tsx: 'typescript', py: 'python', rs: 'rust', roblox: 'luau', sh: 'shell', bash: 'shell', zsh: 'shell', ps1: 'powershell', 'c++': 'cpp', cc: 'cpp', h: 'cpp', 'c#': 'csharp', cs: 'csharp', yml: 'yaml', md: 'markdown', htm: 'html', kt: 'kotlin', rb: 'ruby', golang: 'go' };
  const langOf = (name) => LANG[name] || name;

  /** The Markdown as HTML that still has to pass sanitize(). */
  function toHtml(src) {
    let lines = String(src == null ? '' : src).replace(/^\uFEFF/, '').split(/\r\n?|\n/).slice(0, LINES_MAX);
    // the block of settings some programs put at the top (--- … ---)
    if (/^---\s*$/.test(lines[0])) { const end = lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l)); if (end > 0 && end < 60 && lines.slice(1, end).every((l) => !l.trim() || /^(\s|-|#|[\w .-]+:)/.test(l))) lines = lines.slice(end + 1); }
    return blocks(lines, 0);
  }

  const api = { toHtml, inline, lang: langOf, KINDS };
  root.Markdown = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
