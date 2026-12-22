// References for the Library: citation export (RIS and BibTeX) and links between items.
// Pure, so it can be unit-tested in Node. Nothing here touches the page or the disk.
(function (root) {
  'use strict';

  const LINK_PREFIX = '#lib:'; // an in-app link is <a href="#lib:ITEM-ID">
  const LINK_ID = /^[A-Za-z0-9-]{1,64}$/;
  const BOOK_SOURCES = new Set(['gutenberg', 'openlibrary']);

  const oneLine = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  const authorsOf = (text) => oneLine(text).split(/\s*[,;]\s*/).filter(Boolean);
  const yearOf = (text) => (String(text || '').match(/\b(1[5-9]|20)\d\d\b/) || [''])[0];

  // What is known about a Library item, in one shape. Items saved from the Online tab carry
  // `origin`; anything else has only its title.
  function entryOf(item) {
    const o = (item && item.origin) || {};
    return {
      id: String((item && item.id) || ''),
      title: oneLine(item && item.title) || 'Untitled',
      authors: authorsOf(o.authors),
      year: yearOf(o.year),
      venue: oneLine(o.venue),
      doi: oneLine(o.doi),
      url: /^https?:\/\//i.test(o.url || '') ? oneLine(o.url) : '',
      book: BOOK_SOURCES.has(o.source),
      notes: ((item && item.notes) || []).map((n) => oneLine((n.where ? n.where + ': ' : '') + n.text)).filter(Boolean),
    };
  }
  const kindOf = (e) => (e.book ? 'book' : e.venue ? 'article' : 'misc');

  // RIS: the plain-text format Zotero, EndNote and Mendeley all import. One tag per line,
  // "TY" first and "ER" last, CRLF line ends as the format asks.
  function toRis(items) {
    const out = [];
    for (const e of items.map(entryOf)) {
      const tag = (k, v) => { if (v) out.push(`${k}  - ${v}`); };
      out.push(`TY  - ${{ book: 'BOOK', article: 'JOUR', misc: 'GEN' }[kindOf(e)]}`);
      tag('TI', e.title);
      for (const a of e.authors) tag('AU', a);
      tag('PY', e.year);
      tag(e.book ? 'PB' : 'JO', e.venue);
      tag('DO', e.doi);
      tag('UR', e.url);
      for (const n of e.notes) tag('N1', n);
      out.push('ER  - ', '');
    }
    return out.join('\r\n');
  }

  const TEX = { '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '{': '\\{', '}': '\\}' };
  const tex = (t) => String(t).replace(/[\\~^{}]/g, (c) => TEX[c]).replace(/[&%$#_]/g, (c) => '\\' + c);
  const plain = (t) => String(t).normalize('NFKD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();

  // BibTeX, for LaTeX. Keys are surname + year + first title word, made unique with a, b, c…
  function toBibtex(items) {
    const used = new Map();
    return items.map(entryOf).map((e) => {
      const surname = e.authors.length ? plain(e.authors[0].split(' ').pop()) : '';
      const word = plain((e.title.split(' ').find((w) => plain(w).length > 3) || e.title.split(' ')[0] || ''));
      const base = (surname + e.year + word) || 'item';
      const n = used.get(base) || 0;
      used.set(base, n + 1);
      const key = n ? base + String.fromCharCode(96 + Math.min(n, 26)) + (n > 26 ? n : '') : base;
      const fields = [['title', e.title], ['author', e.authors.join(' and ')], ['year', e.year],
        [e.book ? 'publisher' : kindOf(e) === 'article' ? 'journal' : 'howpublished', e.venue], ['doi', e.doi], ['url', e.url], ['note', e.notes.join(' / ')]]
        .filter(([, v]) => v).map(([k, v]) => `  ${k} = {${k === 'url' || k === 'doi' ? v.replace(/[{}\\]/g, '') : tex(v)}}`);
      return `@${kindOf(e)}{${key},\n${fields.join(',\n')}\n}\n`;
    }).join('\n');
  }

  const linkHref = (id) => (LINK_ID.test(String(id)) ? LINK_PREFIX + id : '');
  // The item id an href points at, or '' when it is not an in-app link.
  function linkId(href) {
    const s = String(href || '');
    return s.startsWith(LINK_PREFIX) && LINK_ID.test(s.slice(LINK_PREFIX.length)) ? s.slice(LINK_PREFIX.length) : '';
  }
  // Every item id a piece of (already cleaned) rich text links to, once each, in order.
  function linksIn(html) {
    const ids = [];
    for (const m of String(html || '').matchAll(/<a\s[^>]*href="(#lib:[^"]*)"/gi)) {
      const id = linkId(m[1]);
      if (id && !ids.includes(id)) ids.push(id);
    }
    return ids;
  }
  // The written documents that link to `id` (never the item itself).
  const backlinks = (items, id) => items.filter((it) => it && it.written && it.id !== id && linksIn(it.html).includes(id));

  const api = { entryOf, toRis, toBibtex, linkHref, linkId, linksIn, backlinks, LINK_PREFIX };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Refs = api;
})(typeof self !== 'undefined' ? self : this);
