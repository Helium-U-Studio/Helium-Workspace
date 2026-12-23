// Where the Desktop's cards lie when you place them yourself (3.3.2). Pure: no page, no state.
// Loaded by the page and by test/cardgrid.test.js.
//
// The Desktop is 12 columns wide and as many rows long as needed. A card is { x, y, w, h } in
// those units. Two cards never overlap: a card put onto another pushes it down, and that one the
// next. Gaps are kept, because "anywhere" includes leaving a hole.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CardGrid = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  const COLS = 12;
  const MIN_W = 2, MIN_H = 2, MAX_H = 16;
  const MAX_Y = 200; // far below anything a person would scroll to; keeps a broken file harmless
  const whole = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);

  /** One place made safe: whole units, inside the columns, not too small or large. */
  function place(p) {
    const o = p && typeof p === 'object' ? p : {};
    const w = whole(o.w, MIN_W, COLS, 4), h = whole(o.h, MIN_H, MAX_H, 4);
    return { x: whole(o.x, 0, COLS - w, 0), y: whole(o.y, 0, MAX_Y, 0), w, h };
  }
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  /** Card ids from the top left on: the order for reading, for Tab, and for a narrow window. */
  const order = (map) => Object.keys(map).sort((a, b) => map[a].y - map[b].y || map[a].x - map[b].x || (a < b ? -1 : 1));

  /** The same places with nothing overlapping. `first` stays where it is; the others give way. */
  function settle(map, first) {
    const ids = order(map).filter((id) => id !== first);
    const out = {};
    const done = [];
    if (first && map[first]) { out[first] = place(map[first]); done.push(out[first]); }
    for (const id of ids) {
      const p = place(map[id]);
      for (let again = true; again;) {
        again = false;
        for (const q of done) if (hit(p, q)) { p.y = q.y + q.h; again = true; }
      }
      out[id] = p;
      done.push(p);
    }
    return out;
  }
  /** Places from a file: known cards only, safe numbers, nothing overlapping. */
  function clean(map, known) {
    const o = {};
    if (map && typeof map === 'object') for (const id of known) if (map[id] && typeof map[id] === 'object') o[id] = place(map[id]);
    return settle(o);
  }
  /** Adds cards that have no place yet, each in the first gap it fits, at its usual size. */
  function fill(map, ids, size) {
    const out = { ...map };
    for (const id of ids) {
      if (out[id]) continue;
      const s = place({ x: 0, y: 0, ...(size ? size(id) : {}) });
      out[id] = gap(out, s.w, s.h);
    }
    return out;
  }
  function gap(map, w, h) {
    const all = Object.values(map);
    for (let y = 0; y <= MAX_Y; y++) for (let x = 0; x + w <= COLS; x++) { const p = { x, y, w, h }; if (!all.some((q) => hit(p, q))) return p; }
    return { x: 0, y: MAX_Y, w, h };
  }
  /** A card dragged to a column and row, or given another size. */
  function move(map, id, x, y) { return map[id] ? settle({ ...map, [id]: place({ ...map[id], x, y }) }, id) : map; }
  function resize(map, id, w, h) {
    const p = map[id];
    if (!p) return map;
    // it grows to the right and down only, so its corner stays where it is
    return settle({ ...map, [id]: { ...p, w: whole(w, MIN_W, COLS - p.x, p.w), h: whole(h, MIN_H, MAX_H, p.h) } }, id);
  }
  /** Closes the gaps: every card as high as it can go, in the order they are read. */
  function tidy(map) {
    const out = {}, done = [];
    for (const id of order(map)) {
      const p = { ...map[id], y: 0 };
      for (let again = true; again;) {
        again = false;
        for (const q of done) if (hit(p, q)) { p.y = q.y + q.h; again = true; }
      }
      out[id] = p;
      done.push(p);
    }
    return out;
  }
  /** Units from what is on the screen, so turning placing on moves nothing: boxes in pixels,
      the width of a column and the height of a row with the gap after them. */
  function fromBoxes(boxes, col, row) {
    const o = {};
    for (const [id, b] of Object.entries(boxes)) o[id] = place({ x: b.x / col, y: b.y / row, w: b.w / col, h: Math.ceil(b.h / row - 0.15) });
    return settle(o);
  }
  return { COLS, MIN_W, MIN_H, MAX_H, place, clean, settle, fill, move, resize, tidy, order, fromBoxes, hit };
});
