// What an assistant reads and writes as text (3.3, decision 048): Markdown in, Helium's own rich
// text out, and single-line and many-line text made safe to keep. Pure, so Node can test it. The
// page still cleans every result (sanitize), so nothing here is the last line of defence.
(function (root) {
  'use strict';

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const unesc = (t) => String(t).replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
  // keeps tabs and line breaks, drops other control characters, and the marks that turn the
  // reading direction round (they can make a question to the person read as something else)
  const plain = (v) => [...String(v)].filter((ch) => { const c = ch.codePointAt(0); return (c >= 32 || c === 9 || c === 10 || c === 13) && c !== 0x7f && !(c >= 0x202a && c <= 0x202e) && !(c >= 0x2066 && c <= 0x2069); }).join('');
  const line = (v, max) => [...plain(v).replace(/\s+/g, ' ').trim()].slice(0, max).join('');
  const block = (v, max) => plain(v).replace(/\r\n?/g, '\n').slice(0, max);
  // the words of rich text, for showing and for the plain copy an event keeps
  const words = (html) => unesc(String(html || '').replace(/<(br|\/p|\/div|\/li|\/h[1-4]|\/tr|\/pre|\/blockquote)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, '')).replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  // ----- Markdown -> rich text -----
  const PIC = /^picture:(\d{1,4})$/;
  const LINK_OK = /^(https?:\/\/[^\s"<>]+|#page:[A-Za-z0-9-]{1,64}|#lib:[A-Za-z0-9-]{1,64})$/;
  // `pics`: the pictures the text already had, as their own tags; ![…](picture:2) puts the second one back
  function inline(src, pics, used) {
    const kept = [];
    const keep = (html) => `\uE000${kept.push(html) - 1}\uE001`;
    let s = String(src).replace(/[\uE000\uE001]/g, '');
    s = s.replace(/(`+)([^`]|[^`].*?[^`])\1(?!`)/g, (_, _t, code) => keep(`<code>${esc(code)}</code>`));
    s = s.replace(/!\[([^\]\n]*)\]\(([^)\s]+)\)/g, (_, alt, to) => {
      const m = PIC.exec(to), pic = m && pics[Number(m[1]) - 1];
      if (!pic) return esc(alt); // only pictures that were already there: an address is never loaded
      used.add(Number(m[1]));
      return keep(pic);
    });
    s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_, text, to) => (LINK_OK.test(to) ? keep(`<a href="${esc(to)}">`) + text + keep('</a>') : text));
    s = esc(s);
    s = s.replace(/\*\*(?=\S)(.+?\S|\S)\*\*/g, '<b>$1</b>').replace(/~~(?=\S)(.+?\S|\S)~~/g, '<s>$1</s>').replace(/==(?=[^\s=])([^=]*?[^\s=])==/g, '<mark>$1</mark>')
      .replace(/(^|[^*\w])\*(?=[^\s*])([^*]*?[^\s*])\*(?![*\w])/g, '$1<i>$2</i>').replace(/(^|[^_\w])_(?=[^\s_])([^_]*?[^\s_])_(?![_\w])/g, '$1<i>$2</i>');
    return s.replace(/\uE000(\d+)\uE001/g, (_, i) => kept[Number(i)]);
  }
  const FENCE = /^\s{0,3}```\s*([A-Za-z0-9+#-]{0,20})\s*$/;
  const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
  const TICK = /^\[([ xX])\]\s+(.*)$/;
  const ROW = /^\s*\|.*\|\s*$/;
  const RULE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
  const SPLIT = /^\s*\|(\s*:?-+:?\s*\|)+\s*$/;
  const cellsOf = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));

  // Returns { html, used: how many of the old pictures the new text keeps }.
  function toHtml(markdown, pics = []) {
    const used = new Set();
    const put = (t) => inline(t, pics, used);
    const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let para = [];
    const flush = () => { if (para.length) { out.push(`<p>${para.map(put).join('<br>')}</p>`); para = []; } };
    let i = 0;
    // one list, and the lists inside it by their indent
    const list = (indent) => {
      const first = ITEM.exec(lines[i]);
      const tag = /\d/.test(first[2]) ? 'ol' : 'ul';
      let html = `<${tag}>`, open = false;
      while (i < lines.length) {
        const m = ITEM.exec(lines[i]);
        if (!m) break;
        const at = m[1].replace(/\t/g, '    ').length;
        if (at < indent) break;
        if (at >= indent + 2 && open) { html += list(at); continue; }
        if ((/\d/.test(m[2]) ? 'ol' : 'ul') !== tag) break;
        if (open) html += '</li>';
        const t = TICK.exec(m[3]);
        html += t ? `<li data-check="${t[1] === ' ' ? '0' : '1'}">${put(t[2])}` : `<li>${put(m[3])}`;
        open = true;
        i++;
      }
      return `${html}${open ? '</li>' : ''}</${tag}>`;
    };
    while (i < lines.length) {
      const l = lines[i];
      const f = FENCE.exec(l);
      if (f) {
        flush();
        const code = [];
        i++;
        while (i < lines.length && !/^\s{0,3}```\s*$/.test(lines[i])) code.push(lines[i++]);
        i++;
        out.push(`<pre data-lang="${esc(f[1] || 'plaintext')}">${esc(code.join('\n'))}</pre>`);
        continue;
      }
      const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l);
      if (h) { flush(); const n = Math.min(4, h[1].length); out.push(`<h${n}>${put(h[2])}</h${n}>`); i++; continue; }
      if (RULE.test(l)) { flush(); out.push('<hr>'); i++; continue; }
      if (ROW.test(l) && i + 1 < lines.length && SPLIT.test(lines[i + 1])) {
        flush();
        const head = cellsOf(l);
        const rows = [`<tr>${head.map((c) => `<th>${put(c)}</th>`).join('')}</tr>`];
        i += 2;
        while (i < lines.length && ROW.test(lines[i])) { const c = cellsOf(lines[i++]); rows.push(`<tr>${head.map((_, k) => `<td>${put(c[k] || '')}</td>`).join('')}</tr>`); }
        out.push(`<table><tbody>${rows.join('')}</tbody></table>`);
        continue;
      }
      if (/^\s*>/.test(l)) {
        flush();
        const q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
        out.push(`<blockquote>${q.map(put).join('<br>')}</blockquote>`);
        continue;
      }
      const it = ITEM.exec(l);
      if (it) { flush(); out.push(list(it[1].replace(/\t/g, '    ').length)); continue; }
      if (!l.trim()) flush(); else para.push(l.trim());
      i++;
    }
    flush();
    return { html: out.join(''), used: used.size };
  }

  const api = { esc, line, block, words, toHtml };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AssistText = api;
})(typeof window !== 'undefined' ? window : globalThis);
