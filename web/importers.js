// Importers (2.8c item 16): a Trello board export and Markdown (Obsidian) notes, turned into plain
// records the page then adds. Pure and unit-tested (test/importers.test.js). Nothing here touches
// the data: the page shows a preview of what these return before anything is added.
(function (root) {
  'use strict';

  const MAX_TEXT = 20000; // characters kept of one card description
  const MAX_TITLE = 300;
  const MAX_CHECK = 200; // checklist lines per card

  // eslint-disable-next-line no-control-regex -- dropping control characters is the point
  const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, max) : '');

  /**
   * A Trello board's JSON export → { name, lists: [{ key, name }], cards: [{ list, title, notes,
   * due: Date | null, done, checklist: [{ text, done }], labels: [names] }], skipped: { lists, cards } },
   * or throws with a plain message when it is not a Trello export.
   */
  function trello(json) {
    const b = json && typeof json === 'object' ? json : null;
    if (!b || !Array.isArray(b.lists) || !Array.isArray(b.cards) || typeof b.name !== 'string') {
      throw new Error('That is not a Trello board export (Board menu › Print, export and share › Export as JSON).');
    }
    const skipped = { lists: 0, cards: 0 };
    const lists = b.lists.filter((l) => l && typeof l.id === 'string')
      .filter((l) => { if (l.closed) { skipped.lists++; return false; } return true; })
      .sort((x, y) => (Number(x.pos) || 0) - (Number(y.pos) || 0))
      .map((l) => ({ key: l.id, name: str(l.name, MAX_TITLE).trim() || 'List' }));
    const open = new Set(lists.map((l) => l.key));
    const listAt = new Map(lists.map((l, i) => [l.key, i]));
    const checklists = new Map();
    for (const c of Array.isArray(b.checklists) ? b.checklists : []) {
      if (!c || typeof c.idCard !== 'string') continue;
      const items = (Array.isArray(c.checkItems) ? c.checkItems : [])
        .slice().sort((x, y) => (Number(x.pos) || 0) - (Number(y.pos) || 0))
        .map((i) => ({ text: str(i && i.name, MAX_TITLE).trim(), done: !!i && i.state === 'complete' }))
        .filter((i) => i.text);
      checklists.set(c.idCard, [...(checklists.get(c.idCard) || []), ...items]);
    }
    const cards = b.cards.filter((c) => c && typeof c.idList === 'string')
      .filter((c) => { if (c.closed || !open.has(c.idList)) { skipped.cards++; return false; } return true; })
      .sort((x, y) => listAt.get(x.idList) - listAt.get(y.idList) || (Number(x.pos) || 0) - (Number(y.pos) || 0))
      .map((c) => {
        const due = typeof c.due === 'string' && !Number.isNaN(Date.parse(c.due)) ? new Date(c.due) : null;
        const labels = (Array.isArray(c.labels) ? c.labels : []).map((l) => str(l && l.name, 60).trim()).filter(Boolean);
        return {
          list: c.idList,
          title: str(c.name, MAX_TITLE).trim() || '(No title)',
          notes: str(c.desc, MAX_TEXT).trim(),
          due,
          done: !!c.dueComplete,
          checklist: (checklists.get(c.id) || []).slice(0, MAX_CHECK),
          labels,
        };
      });
    return { name: str(b.name, MAX_TITLE).trim() || 'Trello board', lists, cards, skipped };
  }

  // ----------------------------------------------------------------- Markdown

  const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /** The front matter's title, if any, and the text without front matter. */
  function frontMatter(text) {
    const t = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const m = /^---\n([\s\S]*?)\n(?:---|\.\.\.)\n?/.exec(t);
    if (!m) return { title: '', body: t };
    const tl = /^title:\s*["']?(.+?)["']?\s*$/m.exec(m[1]);
    return { title: tl ? tl[1].slice(0, MAX_TITLE) : '', body: t.slice(m[0].length) };
  }

  /** Every [[wiki link]] target named in a note (for resolving links between imported notes). */
  function wikiTargets(text) {
    const out = new Set();
    for (const m of String(text || '').matchAll(/\[\[([^\]|#\n]+)(?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\]/g)) out.add(m[1].trim());
    return [...out];
  }

  /**
   * Markdown → the rich-text HTML the Library keeps (the page still runs its own cleaner on it).
   * `link(name)` returns an item id for a [[wiki link]], or '' to leave it as text.
   * Returns { html, pictures } where pictures counts images that were not copied.
   */
  function markdown(text, link = () => '') {
    let pictures = 0;
    const inline = (raw) => {
      // code spans first, so nothing inside them is read as markup
      const codes = [];
      let s = raw.replace(/`([^`\n]+)`/g, (_, c) => { codes.push(c); return `\uE000${codes.length - 1}\uE000`; });
      s = escHtml(s);
      s = s.replace(/!\[([^\]\n]*)\]\([^)\n]*\)|!\[\[([^\]\n]+)\]\]/g, (_, alt, wiki) => { pictures++; return `[picture not copied: ${alt || wiki || 'picture'}]`; });
      s = s.replace(/\[\[([^\]|#\n]+)(#[^\]|\n]*)?(?:\|([^\]\n]*))?\]\]/g, (_, name, _h, shown) => {
        const id = link(name.trim().replace(/&amp;/g, '&').replace(/&quot;/g, '"'));
        const label = (shown || name).trim();
        return id && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? `<a href="#lib:${id}">${label}</a>` : label;
      });
      s = s.replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)/g, (_, t, u) => `<a href="${u}">${t}</a>`);
      s = s.replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g, (_, a, b) => `<b>${a || b}</b>`);
      s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)|(^|[^_\w])_([^_\n]+)_(?![_\w])/g, (_, p1, a, p2, b) => `${p1 || p2 || ''}<i>${a || b}</i>`);
      s = s.replace(/~~([^~\n]+)~~/g, '<s>$1</s>');
      s = s.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');
      return s.replace(/\uE000(\d+)\uE000/g, (_, i) => `<code>${escHtml(codes[Number(i)])}</code>`);
    };
    const lines = frontMatter(text).body.split('\n');
    const out = [];
    let i = 0;
    const para = [];
    const flush = () => { if (para.length) { out.push(`<p>${para.map(inline).join('<br>')}</p>`); para.length = 0; } };
    while (i < lines.length) {
      const line = lines[i];
      let m;
      if (/^\s*```/.test(line)) {
        flush();
        const code = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
        i++;
        out.push(`<pre><code>${escHtml(code.join('\n'))}</code></pre>`);
        continue;
      }
      if ((m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line))) {
        flush();
        const level = Math.min(3, m[1].length); // the Library has Title, Heading and Subheading
        out.push(`<h${level}>${inline(m[2])}</h${level}>`);
        i++; continue;
      }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); out.push('<hr>'); i++; continue; }
      if (/^\s*>/.test(line)) {
        flush();
        const q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
        out.push(`<blockquote>${q.map(inline).join('<br>')}</blockquote>`);
        continue;
      }
      if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
        flush();
        const ordered = /^\s*\d/.test(line);
        const items = [];
        while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
          let t = lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, '');
          const task = /^\[( |x|X)\]\s+/.exec(t);
          if (task) t = `${task[1] === ' ' ? '☐' : '☑'} ${t.slice(task[0].length)}`;
          items.push(`<li>${inline(t)}</li>`);
          i++;
        }
        out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`);
        continue;
      }
      if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && lines[i + 1].includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1])) {
        flush();
        const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
        const head = cells(line);
        i += 2;
        const rows = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
        out.push(`<table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
        continue;
      }
      if (!line.trim()) { flush(); i++; continue; }
      para.push(line.trim());
      i++;
    }
    flush();
    return { html: out.join('\n'), pictures };
  }

  /** A note's title: its front matter title, else its first heading, else the file name. */
  function noteTitle(fileName, text) {
    const fm = frontMatter(text);
    if (fm.title) return fm.title.trim();
    const h = /^#\s+(.+?)\s*#*\s*$/m.exec(fm.body);
    if (h) return h[1].slice(0, MAX_TITLE).trim();
    return String(fileName || 'Note').replace(/\.(md|markdown)$/i, '').slice(0, MAX_TITLE);
  }

  const api = { trello, markdown, wikiTargets, noteTitle, frontMatter };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Importers = api;
})(typeof window !== 'undefined' ? window : globalThis);
