// Projects (3.1): the rules for project pages, their columns and tree, the Backlog's order, the
// Overview's figures and the Roadmap's scale. Pure, so it can be unit-tested in Node: nothing
// here touches the page, the disk or the clock (today is always passed in as 'YYYY-MM-DD').
//
// A project is a workspace. A page is
//   { id, ws, parent (page id | null), pos, column (column id), order, title, summary, banner,
//     html, cards [card ids], sensitive?, created, updated }
// `pos` is its place among its siblings in the tree; `order` its place in its column. The two
// are separate because a page sits in both at once.
(function (root) {
  'use strict';

  const TITLE_MAX = 200;
  const SUMMARY_MAX = 500;
  const NAME_MAX = 60;
  const COLUMNS_MAX = 30; // per project
  const CARDS_MAX = 200; // cards linked to one page
  const HTML_MAX = 2 * 1024 * 1024; // characters of one page's text; pictures are files, not text
  const DEFAULT_COLUMNS = ['Draft', 'In review', 'Final'];
  const FILE_OK = /^\d{1,20}\.(png|jpg|gif|webp)$/; // the names docmedia.rs makes, and no others
  const LINK = /^#page:([A-Za-z0-9-]{1,64})$/;

  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const num = (v) => (Number.isFinite(v) ? v : 0);
  const fileOk = (name) => typeof name === 'string' && FILE_OK.test(name);
  const linkId = (href) => { const m = LINK.exec(String(href || '')); return m ? m[1] : ''; };
  const linkHref = (id) => (LINK.test(`#page:${id}`) ? `#page:${id}` : '');

  // ----- reading what was stored -----
  // The columns of one project: valid, no repeated ids, never none.
  function cleanColumns(raw, newId) {
    const seen = new Set(), out = [];
    for (const c of Array.isArray(raw) ? raw : []) {
      if (!c || typeof c.id !== 'string' || !c.id || seen.has(c.id) || out.length >= COLUMNS_MAX) continue;
      seen.add(c.id);
      out.push({ id: c.id, name: str(c.name, NAME_MAX).trim() || 'Untitled' });
    }
    return out.length ? out : DEFAULT_COLUMNS.map((name) => ({ id: newId(), name }));
  }
  // The pages, repaired so that nothing on screen can fail or loop: `columnsOf` is a Map of
  // project id -> its columns. A page of a project that is gone, or in a column that is gone, goes
  // to the first one there is; a parent that is missing, in another project, or part of a loop
  // is let go, so the page rises to the top of the tree. No page is ever dropped for its links.
  function cleanPages(raw, columnsOf) {
    const byId = new Map();
    const first = columnsOf.keys().next().value;
    if (first === undefined) return [];
    for (const p of Array.isArray(raw) ? raw : []) {
      if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id || byId.has(p.id)) continue;
      const ws = columnsOf.has(p.ws) ? p.ws : first;
      const cols = columnsOf.get(ws);
      byId.set(p.id, {
        ...p, // a field this version does not know is kept
        ws,
        parent: typeof p.parent === 'string' && p.parent ? p.parent : null,
        pos: num(p.pos),
        column: cols.some((c) => c.id === p.column) ? p.column : cols[0].id,
        order: num(p.order),
        title: str(p.title, TITLE_MAX),
        summary: str(p.summary, SUMMARY_MAX),
        banner: fileOk(p.banner) ? p.banner : null,
        html: typeof p.html === 'string' ? p.html : '',
        cards: [...new Set((Array.isArray(p.cards) ? p.cards : []).filter((c) => typeof c === 'string' && c))].slice(0, CARDS_MAX),
      });
    }
    // loops: walk up from each page once; `safe` holds the ones known to reach the top
    const safe = new Set();
    for (const p of byId.values()) {
      const path = [];
      const on = new Set();
      let n = p;
      while (n && !safe.has(n.id)) {
        if (on.has(n.id)) { n.parent = null; break; }
        on.add(n.id);
        path.push(n);
        const up = n.parent ? byId.get(n.parent) : null;
        if (n.parent && (!up || up.ws !== n.ws)) { n.parent = null; break; }
        n = up;
      }
      for (const x of path) safe.add(x.id);
    }
    return [...byId.values()];
  }

  // ----- the tree -----
  const byPos = (a, b) => a.pos - b.pos || String(a.created || '').localeCompare(String(b.created || '')) || a.id.localeCompare(b.id);
  const byOrder = (a, b) => a.order - b.order || String(a.created || '').localeCompare(String(b.created || '')) || a.id.localeCompare(b.id);
  // Map of parent id ('' for the top) -> its pages in tree order, for one project
  function treeOf(pages, ws) {
    const out = new Map();
    for (const p of pages) {
      if (p.ws !== ws) continue;
      const k = p.parent || '';
      if (out.has(k)) out.get(k).push(p); else out.set(k, [p]);
    }
    for (const list of out.values()) list.sort(byPos);
    return out;
  }
  // a page and everything under it, as a Set of ids
  function withChildren(pages, id) {
    const kids = new Map();
    for (const p of pages) if (p.parent) { if (kids.has(p.parent)) kids.get(p.parent).push(p.id); else kids.set(p.parent, [p.id]); }
    const out = new Set([id]);
    const todo = [id];
    while (todo.length) for (const k of kids.get(todo.pop()) || []) if (!out.has(k)) { out.add(k); todo.push(k); }
    return out;
  }
  // the pages above one, from the top down
  function pathOf(pages, id) {
    const byId = new Map(pages.map((p) => [p.id, p]));
    const out = [];
    let n = byId.get(id);
    while (n && n.parent && out.length < pages.length) { n = byId.get(n.parent); if (n) out.unshift(n); }
    return out;
  }
  const canNest = (pages, id, parent) => !parent || !withChildren(pages, id).has(parent);
  const setIn = (pages, changes) => pages.map((p) => (changes.has(p.id) ? { ...p, ...changes.get(p.id) } : p));
  // Puts a page under `parent` (null: the top), before the sibling `before` (null: last).
  // Returns new pages, or null when that would put a page inside itself.
  function nest(pages, id, parent, before) {
    const page = pages.find((p) => p.id === id);
    const up = parent ? pages.find((p) => p.id === parent) : null;
    if (!page || (parent && (!up || up.ws !== page.ws)) || !canNest(pages, id, parent)) return null;
    const list = (treeOf(pages, page.ws).get(parent || '') || []).filter((p) => p.id !== id);
    const at = before ? list.findIndex((p) => p.id === before) : -1;
    list.splice(at < 0 ? list.length : at, 0, page);
    const changes = new Map(list.map((p, i) => [p.id, { pos: i }]));
    changes.set(id, { ...changes.get(id), parent: parent || null });
    return setIn(pages, changes);
  }
  // Takes one page out. The ones under it move up to its parent, in its place.
  function removePage(pages, id) {
    const page = pages.find((p) => p.id === id);
    if (!page) return pages;
    const tree = treeOf(pages, page.ws);
    const siblings = (tree.get(page.parent || '') || []).flatMap((p) => (p.id === id ? tree.get(id) || [] : [p]));
    const changes = new Map(siblings.map((p, i) => [p.id, { pos: i, parent: page.parent }]));
    return setIn(pages, changes).filter((p) => p.id !== id);
  }
  const removeTree = (pages, id) => { const gone = withChildren(pages, id); return pages.filter((p) => !gone.has(p.id)); };

  // ----- the columns -----
  const inColumn = (pages, ws, column) => pages.filter((p) => p.ws === ws && p.column === column).sort(byOrder);
  // Puts a page in a column of its own project, before the page `before` (null: last)
  function toColumn(pages, id, column, before) {
    const page = pages.find((p) => p.id === id);
    if (!page) return pages;
    const list = inColumn(pages, page.ws, column).filter((p) => p.id !== id);
    const at = before ? list.findIndex((p) => p.id === before) : -1;
    list.splice(at < 0 ? list.length : at, 0, page);
    return setIn(pages, new Map(list.map((p, i) => [p.id, { order: i, column }])));
  }
  // Deletes a column and moves its pages to the end of the first one left. The last column stays.
  function removeColumn(pages, columns, ws, id) {
    const left = columns.filter((c) => c.id !== id);
    if (!left.length || left.length === columns.length) return { pages, columns, moved: 0 };
    const to = left[0].id;
    const start = inColumn(pages, ws, to).reduce((m, p) => Math.max(m, p.order + 1), 0);
    const moving = inColumn(pages, ws, id);
    return { pages: setIn(pages, new Map(moving.map((p, i) => [p.id, { column: to, order: start + i }]))), columns: left, moved: moving.length };
  }
  function moveColumn(columns, id, target, after) {
    const moving = columns.find((c) => c.id === id);
    if (!moving || id === target) return columns;
    const out = columns.filter((c) => c.id !== id);
    const at = out.findIndex((c) => c.id === target);
    if (at < 0) return columns;
    out.splice(after ? at + 1 : at, 0, moving);
    return out;
  }

  // ----- what a page's text holds -----
  function filesIn(page) {
    const out = new Set(fileOk(page.banner) ? [page.banner] : []);
    for (const m of String(page.html || '').matchAll(/data-file="([^"]*)"/g)) if (fileOk(m[1])) out.add(m[1]);
    return [...out];
  }
  function linksIn(html) {
    const out = new Set();
    for (const m of String(html || '').matchAll(/href="(#page:[^"]*)"/g)) { const id = linkId(m[1]); if (id) out.add(id); }
    return [...out];
  }
  const backlinks = (pages, id) => pages.filter((p) => p.id !== id && linksIn(p.html).includes(id));
  function countWords(text) { return (String(text || '').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length; }

  // ----- sending pages to someone (3.7.0) -----
  // What leaves: the page, and with `inside` those under it, as { id, parent, title, summary, html, banner, icon,
  // cover }. The ids are only for the links between them. What it links outside of what is sent becomes plain
  // words; its cards, column and bookmarks stay here.
  const SHARE_PAGES = 400;
  function toShare(pages, id, inside) {
    const root_ = pages.find((p) => p.id === id);
    if (!root_) return null;
    const tree = treeOf(pages, root_.ws), list = [];
    const walk = (p, parent, n) => { if (list.length >= SHARE_PAGES) return; list.push([p, parent, n]); if (inside) (tree.get(p.id) || []).forEach((k, i) => walk(k, p.id, i)); };
    walk(root_, null, 0);
    const names = new Map(list.map(([p], i) => [p.id, `p${i + 1}`]));
    return list.map(([p, parent]) => ({ id: names.get(p.id), parent: parent ? names.get(parent) : null, title: str(p.title, TITLE_MAX), summary: str(p.summary, SUMMARY_MAX), html: reLink(p.html, (x) => names.get(x) || ''), ...(fileOk(p.banner) ? { banner: p.banner } : {}), ...(p.icon ? { icon: str(p.icon, 40) } : {}), ...(p.cover ? { cover: str(p.cover, 20) } : {}) }));
  }
  // the links of a page's text, each to the id `to` gives; where it gives none the words stay
  function reLink(html, to) {
    return String(html || '').replace(/<a\b[^>]*\bhref="#(page|lib):([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, (m, kind, id, words) => { const n = kind === 'page' ? to(id) : ''; return n && linkHref(n) ? `<a href="${linkHref(n)}">${words}</a>` : words; });
  }
  /** Pages from a share file as pages of this Helium, or null when there are none in it.
   *  o: { id() a new id, html(text) cleans it, file(name) the new name of a picture or '', ws, column, now } */
  function fromShare(v, o) {
    const src = (Array.isArray(v) ? v : []).filter((p) => p && typeof p === 'object' && typeof p.id === 'string' && p.id).slice(0, SHARE_PAGES);
    if (!src.length) return null;
    const ids = new Map();
    for (const p of src) if (!ids.has(p.id)) ids.set(p.id, o.id());
    const seen = new Set(), out = [];
    for (const p of src) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      const banner = o.file(str(p.banner, 60));
      // pictures first (a name of ours, or none), then the links, then what cleans everything
      const html = str(p.html, HTML_MAX).replace(/<img\b[^>]*>/gi, (m) => { const f = /\bdata-file="([^"]*)"/.exec(m), to = f ? o.file(f[1]) : ''; return fileOk(to) ? m.replace(f[0], `data-file="${to}"`) : ''; });
      out.push({ id: ids.get(p.id), ws: o.ws, parent: typeof p.parent === 'string' && p.parent !== p.id && ids.has(p.parent) ? ids.get(p.parent) : null, pos: out.length, column: o.column, order: out.length, title: str(p.title, TITLE_MAX), summary: str(p.summary, SUMMARY_MAX), banner: fileOk(banner) ? banner : null, html: o.html(reLink(html, (x) => ids.get(x) || '')), cards: [], ...(typeof p.icon === 'string' && p.icon ? { icon: p.icon.slice(0, 40) } : {}), ...(typeof p.cover === 'string' && /^[a-z]{1,20}$/.test(p.cover) ? { cover: p.cover } : {}), created: o.now, updated: o.now });
    }
    return cleanPages(out, new Map([[o.ws, [{ id: o.column, name: '' }]]])); // no loops, whatever was in the file
  }

  // ----- figures over cards -----
  // `rows` everywhere below: [{ id, title, board, list, done, due 'YYYY-MM-DD' | '', priority, milestone, updated }]
  const share = (done, total) => (total ? Math.round((done / total) * 100) : 0);
  const addDays = (day, n) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  function summary(rows, milestones, today) {
    const open = rows.filter((r) => !r.done);
    const due = (a, b) => a.due.localeCompare(b.due) || b.priority - a.priority;
    const week = addDays(today, 7);
    return {
      total: rows.length, done: rows.length - open.length, percent: share(rows.length - open.length, rows.length),
      overdue: open.filter((r) => r.due && r.due < today).sort(due),
      soon: open.filter((r) => r.due && r.due >= today && r.due <= week).sort(due),
      next: milestones.filter((m) => !m.done && m.end >= today).sort((a, b) => a.end.localeCompare(b.end))[0] || null,
      late: milestones.filter((m) => !m.done && m.end < today).sort((a, b) => a.end.localeCompare(b.end)),
    };
  }
  const progressOf = (rows, milestone) => { const mine = rows.filter((r) => r.milestone === milestone); const done = mine.filter((r) => r.done).length; return { total: mine.length, done, percent: share(done, mine.length) }; };

  // The Backlog's order. An empty due date or milestone always comes last, whichever way it is sorted.
  const SORTS = ['title', 'board', 'list', 'priority', 'due', 'milestone', 'updated'];
  function sortRows(rows, key, dir) {
    const k = SORTS.includes(key) ? key : 'priority';
    const s = dir === 'asc' ? 1 : -1;
    const text = (a, b) => String(a || '').localeCompare(String(b || ''), undefined, { sensitivity: 'base', numeric: true });
    return rows.map((r, i) => [r, i]).sort(([a, i], [b, j]) => {
      let c;
      if (k === 'priority') c = s * (a.priority - b.priority);
      else {
        const x = k === 'milestone' ? a.milestoneName : a[k], y = k === 'milestone' ? b.milestoneName : b[k];
        if (!x !== !y) return x ? -1 : 1;
        c = s * text(x, y);
      }
      return c || i - j;
    }).map(([r]) => r);
  }
  function filterRows(rows, { text = '', hideDone = false, board = '', milestone = '' } = {}) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((r) => !(hideDone && r.done) && (!board || r.boardId === board) && (!milestone || (milestone === 'none' ? !r.milestone : r.milestone === milestone))
      && words.every((w) => `${r.title} ${r.board} ${r.list} ${r.milestoneName || ''} ${r.text || ''}`.toLowerCase().includes(w)));
  }

  // ----- the Roadmap's scale -----
  const DAY = 86400000;
  const ms = (day) => Date.parse(`${day}T00:00:00Z`); // whole days in UTC, so clock changes never shift a bar
  const DAY_OK = /^\d{4}-\d{2}-\d{2}$/;
  const SPAN_MAX = 366 * 6; // days drawn at most: a date typed as 2206 must not make a page kilometres wide
  // First and last day drawn: whole months around every date and today, at least three months.
  function span(days, today) {
    const ok = days.filter((d) => DAY_OK.test(d) && Number.isFinite(ms(d)));
    const near = ok.filter((d) => Math.abs(ms(d) - ms(today)) <= (SPAN_MAX / 2 - 31) * DAY);
    const all = [...near, today].sort();
    const from = `${all[0].slice(0, 7)}-01`;
    const last = new Date(ms(all[all.length - 1]));
    const min = new Date(ms(from));
    const end = Math.max(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 0), Date.UTC(min.getUTCFullYear(), min.getUTCMonth() + 3, 0));
    return { from, to: new Date(end).toISOString().slice(0, 10), days: Math.round((end - ms(from)) / DAY) + 1, left: ok.length - near.length };
  }
  const offset = (from, day) => Math.round((ms(day) - ms(from)) / DAY);
  // the months between two days: { label 'YYYY-MM', at (days from the start), days }
  function months(from, to) {
    const out = [];
    let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7)) - 1;
    while (Date.UTC(y, m, 1) <= ms(to)) {
      const a = Date.UTC(y, m, 1);
      out.push({ label: new Date(a).toISOString().slice(0, 7), at: Math.round((a - ms(from)) / DAY), days: new Date(Date.UTC(y, m + 1, 0)).getUTCDate() });
      if (++m > 11) { m = 0; y++; }
    }
    return out;
  }

  const api = { TITLE_MAX, SUMMARY_MAX, NAME_MAX, COLUMNS_MAX, CARDS_MAX, HTML_MAX, DEFAULT_COLUMNS, SORTS, fileOk, linkId, linkHref, cleanColumns, cleanPages, treeOf, withChildren, pathOf, canNest, nest, removePage, removeTree, inColumn, toColumn, removeColumn, moveColumn, filesIn, linksIn, backlinks, toShare, fromShare, SHARE_PAGES, countWords, summary, progressOf, sortRows, filterRows, span, offset, months, addDays };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Pages = api;
})(typeof self !== 'undefined' ? self : this);
