// The rules of split view (3.3.1): which layouts there are, where each part lies, what a drag means.
// Pure: no page, no state. Loaded by the page and by test/splits.test.js.
//
// A layout is a small grid: how the columns and rows share the space, and which grid cells each
// part covers. Shares are fractions that add up to 1, so a layout fits any window.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Splits = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  const MAX = 4; // parts at once
  const MIN_SHARE = 0.18; // no part gets thinner than this share of the window
  const SAVED_MAX = 12;
  const NAME_MAX = 40;
  // [column, row, columns wide, rows tall]
  const LAYOUTS = [
    { id: 'halves', name: 'Two halves', cols: [0.5, 0.5], rows: [1], cells: [[0, 0, 1, 1], [1, 0, 1, 1]] },
    { id: 'wide-left', name: 'Wide left', cols: [0.66, 0.34], rows: [1], cells: [[0, 0, 1, 1], [1, 0, 1, 1]] },
    { id: 'wide-right', name: 'Wide right', cols: [0.34, 0.66], rows: [1], cells: [[0, 0, 1, 1], [1, 0, 1, 1]] },
    { id: 'stack', name: 'Top and bottom', cols: [1], rows: [0.5, 0.5], cells: [[0, 0, 1, 1], [0, 1, 1, 1]] },
    { id: 'thirds', name: 'Three columns', cols: [1 / 3, 1 / 3, 1 / 3], rows: [1], cells: [[0, 0, 1, 1], [1, 0, 1, 1], [2, 0, 1, 1]] },
    { id: 'left-two', name: 'One left, two right', cols: [0.5, 0.5], rows: [0.5, 0.5], cells: [[0, 0, 1, 2], [1, 0, 1, 1], [1, 1, 1, 1]] },
    { id: 'two-left', name: 'Two left, one right', cols: [0.5, 0.5], rows: [0.5, 0.5], cells: [[0, 0, 1, 1], [1, 0, 1, 2], [0, 1, 1, 1]] },
    { id: 'quarters', name: 'Four quarters', cols: [0.5, 0.5], rows: [0.5, 0.5], cells: [[0, 0, 1, 1], [1, 0, 1, 1], [0, 1, 1, 1], [1, 1, 1, 1]] },
  ];
  const layout = (id) => LAYOUTS.find((l) => l.id === id) || null;
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  /** Shares from a file or a drag, made safe: right number, none too thin, adding up to 1. */
  function shares(list, like) {
    const ok = Array.isArray(list) && list.length === like.length && list.every((v) => Number.isFinite(v) && v > 0);
    const raw = ok ? list.map((v) => v / sum(list)) : [...like];
    if (raw.some((v) => v < MIN_SHARE - 1e-6)) return [...like];
    return raw;
  }
  /** Where each part lies: { x, y, w, h } as fractions of the whole. */
  function rects(id, cols, rows) {
    const l = layout(id);
    if (!l) return [];
    const c = shares(cols, l.cols), r = shares(rows, l.rows);
    const at = (list, i) => sum(list.slice(0, i));
    return l.cells.map(([x, y, w, h]) => ({ x: at(c, x), y: at(r, y), w: sum(c.slice(x, x + w)), h: sum(r.slice(y, y + h)) }));
  }
  /** The lines that can be dragged: between column (or row) i and i + 1, and the stretch each spans. */
  function lines(id, cols, rows) {
    const l = layout(id);
    if (!l) return [];
    const c = shares(cols, l.cols), r = shares(rows, l.rows), out = [];
    const cut = (cells, axis, i) => cells.filter((k) => k[axis] <= i && k[axis] + k[axis + 2] > i + 1).map((k) => [k[1 - axis], k[1 - axis] + k[3 - axis]]);
    for (const [axis, mine, other] of [[0, c, r], [1, r, c]]) {
      for (let i = 0; i < mine.length - 1; i++) {
        const blocked = cut(l.cells, axis, i); // a part that lies across the line keeps it out
        const free = other.map((_, k) => k).filter((k) => !blocked.some(([a, b]) => k >= a && k < b));
        if (!free.length) continue;
        out.push({ axis: axis === 0 ? 'x' : 'y', i, at: sum(mine.slice(0, i + 1)), from: sum(other.slice(0, free[0])), to: sum(other.slice(0, free[free.length - 1] + 1)) });
      }
    }
    return out;
  }
  /** Moves line i to `at` (0 to 1): the two shares beside it change, the others stay. */
  function moveLine(list, i, at) {
    const before = sum(list.slice(0, i)), two = list[i] + list[i + 1];
    if (two < MIN_SHARE * 2) return [...list];
    const first = Math.min(two - MIN_SHARE, Math.max(MIN_SHARE, at - before));
    const out = [...list];
    out[i] = first;
    out[i + 1] = two - first;
    return out;
  }
  /**
   * What dropping at (x, y) means, both 0 to 1 over the content: { layout, cell } at an edge or a
   * corner, or null in the middle. As on Windows: a side is a half, a corner is a quarter.
   */
  function edge(x, y) {
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
    const side = 0.13, corner = 0.24;
    const left = x < side, right = x > 1 - side;
    if (left || right) {
      if (y < corner) return { layout: 'quarters', cell: left ? 0 : 1 };
      if (y > 1 - corner) return { layout: 'quarters', cell: left ? 2 : 3 };
      return { layout: 'halves', cell: left ? 0 : 1 };
    }
    if (y > 1 - side) return { layout: 'stack', cell: 1 };
    return null;
  }
  /** A saved layout from the data file, or null when it makes no sense. `modes`: sections that exist. */
  function clean(s, modes) {
    if (!s || typeof s !== 'object') return null;
    const l = layout(s.layout);
    if (!l || !Array.isArray(s.panes)) return null;
    let net = false; // Internet can be open in one part only
    const panes = l.cells.map((_, i) => {
      const p = s.panes[i];
      if (!p || !modes.includes(p.mode)) return null;
      if (p.mode === 'watch') { if (net) return null; net = true; }
      const tab = typeof p.tab === 'string' && /^[a-z0-9-]{1,20}$/.test(p.tab) ? p.tab : '';
      const open = typeof p.open === 'string' && p.open.length <= 64 ? p.open : '';
      return { mode: p.mode, ...(tab ? { tab } : {}), ...(open ? { open } : {}) };
    });
    const out = { layout: l.id, cols: shares(s.cols, l.cols), rows: shares(s.rows, l.rows), panes };
    if (typeof s.id === 'string' && s.id.length <= 64) out.id = s.id;
    if (typeof s.name === 'string') out.name = s.name.trim().slice(0, NAME_MAX);
    return out;
  }
  const cleanSaved = (list, modes) => (Array.isArray(list) ? list : []).map((s) => clean(s, modes)).filter((s) => s && s.id && s.name).slice(0, SAVED_MAX);
  return { MAX, MIN_SHARE, SAVED_MAX, NAME_MAX, LAYOUTS, layout, shares, rects, lines, moveLine, edge, clean, cleanSaved };
});
