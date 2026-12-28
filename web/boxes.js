// Locks for one thing at a time (3.8, decision 077): what belongs to a locked category, project, board, page,
// Library item, sheet, note, Life Note, deck, portfolio or notebook entry, how it is taken out of the data and put
// back. Pure, so that it can be tested in Node: nothing here touches the page, the disk, a key or the clock.
//
// `doc` is the data document (docs/DATA.md) or the page's own state, which holds the same lists under the same names.
// Nothing is changed in place: `take` and `put` give a new document that shares what did not change.
(function (root) {
  'use strict';

  // Most particular first: a page with a lock of its own stays with that lock when its project gets one too.
  const KINDS = ['page', 'item', 'sheet', 'note', 'post', 'deck', 'folio', 'entry', 'board', 'category', 'project'];
  const NAMES = { page: 'page', item: 'Library item', sheet: 'sheet', note: 'sticky note', post: 'Life Note', deck: 'deck', folio: 'portfolio', entry: 'notebook entry', board: 'board', category: 'category', project: 'project' };
  const DAY = 86400000;
  const RINGS_DAYS = 14, RINGS_MAX = 300;

  const get = (doc, path) => { let v = doc; for (const k of path.split('.')) v = v == null ? undefined : v[k]; return Array.isArray(v) ? v : []; };
  const set = (doc, path, list) => { const [a, b] = path.split('.'); return b ? { ...doc, [a]: { ...doc[a], [b]: list } } : { ...doc, [a]: list }; };
  const boardsOf = (doc) => get(doc, 'workspaces').flatMap((w) => (Array.isArray(w.boards) ? w.boards.map((b) => ({ w, b })) : []));

  // The page and everything below it in the tree. A loop in damaged data ends.
  function branch(doc, id) {
    const ids = new Set([id]); let grew = true;
    while (grew) { grew = false; for (const p of get(doc, 'pages')) if (p && !ids.has(p.id) && ids.has(p.parent)) { ids.add(p.id); grew = true; } }
    return ids;
  }
  // The thing itself: { it, name, parent } or null. `parent` is the project of a board or a page.
  function find(doc, ref) {
    const one = (path) => get(doc, path).find((x) => x && x.id === ref.id);
    const at = { page: 'pages', item: 'library.items', sheet: 'sheets', note: 'notes', post: 'life.posts', deck: 'flash.decks', folio: 'folios', entry: 'lab.notebook', category: 'categories', project: 'workspaces' }[ref.kind];
    if (ref.kind === 'board') { const x = boardsOf(doc).find((y) => y.b.id === ref.id); return x ? { it: x.b, name: x.b.name || 'Board', parent: x.w.id } : null; }
    const it = at && one(at);
    return it ? { it, name: String(it.name || it.title || 'Untitled').slice(0, 200), ...(ref.kind === 'page' ? { parent: it.ws } : {}) } : null;
  }
  // The kind of the thing with this id, or null
  function kindOf(doc, id) { return KINDS.find((kind) => find(doc, { kind, id })) || null; }

  // path -> which of its entries go with `ref`
  function parts(doc, ref) {
    const { kind, id } = ref, is = (x) => x.id === id;
    if (kind === 'category') return { categories: is, events: (e) => e.category === id };
    if (kind === 'board') return { events: (e) => e.board === id };
    if (kind === 'project') { const mine = new Set(boardsOf(doc).filter((x) => x.w.id === id).map((x) => x.b.id)); return { workspaces: is, events: (e) => mine.has(e.board) || e.roadmap === id, pages: (p) => p.ws === id }; }
    if (kind === 'page') { const ids = branch(doc, id); return { pages: (p) => ids.has(p.id) }; }
    if (kind === 'item') { const it = get(doc, 'library.items').find((x) => x && x.id === id), file = it && it.file; return { 'library.items': is, downloads: (d) => d.item === id, 'desktop.items': (d) => !!file && d.libFile === file }; }
    if (kind === 'sheet') return { sheets: is };
    if (kind === 'note') return { notes: is, links: (l) => l.from === id || l.to === id };
    if (kind === 'post') return { 'life.posts': is };
    if (kind === 'deck') return { 'flash.decks': is, 'flash.cards': (c) => c.deck === id };
    if (kind === 'folio') return { folios: is };
    if (kind === 'entry') return { 'lab.notebook': is };
    return {};
  }
  // The downloads are kept under the settings in the document, and at the top in the page's state.
  const real = (doc, path) => (path === 'downloads' && !Array.isArray(doc.downloads) && doc.settings ? 'settings.downloads' : path);

  // Takes `ref` and all that belongs to it out: { doc, data }. `data` is null when it is not there.
  function take(doc, ref) {
    if (!find(doc, ref)) return { doc, data: null };
    const data = { v: 1, kind: ref.kind, id: ref.id, lists: {} };
    let out = doc;
    for (const [path, mine] of Object.entries(parts(doc, ref))) {
      const p = real(doc, path), all = get(doc, p), gone = all.filter((x) => x && mine(x));
      if (!gone.length) continue;
      data.lists[path] = gone;
      if (path === 'categories' || path === 'workspaces') data.at = all.findIndex((x) => x && mine(x));
      out = set(out, p, all.filter((x) => !x || !mine(x)));
    }
    if (ref.kind === 'board') {
      const { w, b } = boardsOf(doc).find((x) => x.b.id === ref.id);
      data.board = b; data.ws = w.id; data.at = w.boards.indexOf(b);
      out = set(out, 'workspaces', get(doc, 'workspaces').map((x) => (x === w ? { ...w, boards: w.boards.filter((y) => y !== b) } : x)));
    }
    return { doc: out, data };
  }
  // What is missing before `data` can go back: the id of the project of a board or a page, or null
  function needs(doc, data) {
    const ws = data.kind === 'board' ? data.ws : data.kind === 'page' ? ((data.lists.pages || [])[0] || {}).ws : null;
    return ws && !get(doc, 'workspaces').some((w) => w.id === ws) ? ws : null;
  }
  // Puts it back. An entry that is there already (it cannot be, unless a backup was mixed in) is taken from `data`.
  function put(doc, data) {
    let out = doc;
    for (const [path, given] of Object.entries(data.lists || {})) {
      if (!Array.isArray(given)) continue;
      const list = [...given];
      const p = real(out, path), ids = new Set(list.map((x) => x && x.id)), rest = get(out, p).filter((x) => !x || x.id === undefined || !ids.has(x.id));
      // a project made as a place for one of its boards or pages while it was locked: they are one again
      if (path === 'workspaces') for (const w of list) { const there = get(out, p).find((x) => x.id === w.id); if (there) list[list.indexOf(w)] = { ...w, boards: [...(w.boards || []), ...(there.boards || []).filter((b) => !(w.boards || []).some((y) => y.id === b.id))] }; }
      const at = (path === 'categories' || path === 'workspaces') && data.at >= 0 ? Math.min(data.at, rest.length) : rest.length;
      out = set(out, p, [...rest.slice(0, at), ...list, ...rest.slice(at)]);
    }
    if (data.kind === 'board' && data.board) {
      out = set(out, 'workspaces', get(out, 'workspaces').map((w) => {
        if (w.id !== data.ws) return w;
        const boards = (w.boards || []).filter((b) => b.id !== data.board.id);
        boards.splice(Math.min(Math.max(0, data.at), boards.length), 0, data.board);
        return { ...w, boards };
      }));
    }
    return out;
  }
  const order = (refs) => [...refs].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  // Takes several out at once, the most particular first: { doc, data: Map(key -> data) }
  function strip(doc, refs) {
    const data = new Map(); let out = doc;
    for (const r of order(refs)) { const t = take(out, r); out = t.doc; data.set(r.key, t.data); }
    return { doc: out, data };
  }

  // Every id in it, for "is this one of the locked things?"
  function idsIn(data) {
    const ids = new Set(data.board ? [data.board.id] : []);
    for (const [path, list] of Object.entries(data.lists)) for (const x of list) { if (x && x.id) ids.add(x.id); if (path === 'workspaces') for (const b of x.boards || []) ids.add(b.id); }
    return ids;
  }
  // The files it uses: [{ folder, file }], each once
  function files(data, filesInPage) {
    const out = new Map(), add = (folder, file) => { if (typeof file === 'string' && file) out.set(`${folder}/${file}`, { folder, file }); }, L = data.lists;
    for (const x of L['library.items'] || []) add('library', x.file);
    for (const x of [...(L.events || []), ...(L['life.posts'] || [])]) for (const a of x.attach || []) if (a) add('media', a.file);
    for (const n of L.notes || []) if (n.kind && n.kind !== 'youtube') add('media', n.src);
    for (const c of L['flash.cards'] || []) { add('media', c.frontImg); add('media', c.backImg); }
    for (const f of L.folios || []) { add('media', f.cover); for (const x of f.items || []) for (const m of x.media || []) if (m) add('media', m.file); }
    for (const p of L.pages || []) for (const f of filesInPage(p)) add('doc-media', f);
    return [...out.values()];
  }
  // The same data as text with files renamed: { folder/file: now }. Names are long numbers with an ending, or with a
  // title behind them, so one is never a part of other words.
  function rename(text, names) {
    for (const [from, to] of names) if (from !== to) text = text.split(JSON.stringify(from).slice(1, -1)).join(JSON.stringify(to).slice(1, -1));
    return text;
  }

  // When something in it is to ring in the coming two weeks (ms), without saying what
  function rings(data, now, R) {
    const evs = (data.lists.events || []).filter((e) => e && e.start && e.reminder != null);
    if (!evs.length) return [];
    const out = new Set();
    for (const o of R.allOccurrences(evs, new Date(now - DAY), new Date(now + (RINGS_DAYS + 8) * DAY))) {
      const day = R.fmtDate(o.start), done = o.ev.type === 'task' && (o.ev.repeat && o.ev.repeat.freq && o.ev.repeat.freq !== 'none' ? (o.ev.done || []).includes(day) : (o.ev.done || []).length > 0);
      const base = o.ev.allDay ? new Date(o.start.getFullYear(), o.start.getMonth(), o.start.getDate(), 9) : o.start, at = base.getTime() - o.ev.reminder * 60000;
      if (!done && at > now && at <= now + RINGS_DAYS * DAY) out.add(at);
    }
    return [...out].sort((a, b) => a - b).slice(0, RINGS_MAX);
  }

  // The locks as they were stored. A damaged one is kept as it is, so that nothing sealed is ever dropped by reading.
  const ID = /^[0-9a-f]{16}$/;
  function clean(raw) {
    const seen = new Set();
    return (Array.isArray(raw) ? raw : []).filter((b) => b && typeof b === 'object' && ID.test(b.id) && !seen.has(b.id) && seen.add(b.id));
  }
  const usable = (b) => !!(b.head && b.enc && typeof b.enc === 'object');
  // What may be known of a locked thing: with its name shown, its name, kind and place; hidden, nothing at all
  function face(show, ref, found) {
    return show === 'name' ? { show: 'name', kind: ref.kind, name: found.name, ...(found.parent ? { parent: found.parent } : {}), ...(ref.kind === 'category' && found.it.color ? { color: found.it.color } : {}) } : { show: 'hidden' };
  }

  const api = { KINDS, NAMES, find, kindOf, take, put, needs, strip, idsIn, files, rename, rings, clean, usable, face };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Boxes = api;
})(typeof window !== 'undefined' ? window : globalThis);
