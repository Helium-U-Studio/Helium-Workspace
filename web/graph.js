// Graph view (2.8c item 13): the links between Library items, laid out once. Pure and
// unit-tested (test/graph.test.js): the same items always give the same picture (a fixed start
// from the item ids, a fixed number of steps), so nothing moves while you look at it.
(function (root) {
  'use strict';

  const Refs = root.Refs || (typeof require === 'function' ? require('./refs.js') : null);
  const MAX_NODES = 500;
  const STEPS = 300;

  // a small hash of the id: where an item starts, so the layout is the same every time
  function seed(id) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  /**
   * items: Library items ({ id, title, html, shelf }). Returns { nodes: [{ id, title, shelf, degree }],
   * edges: [[a, b]] (indexes into nodes, each pair once), alone (linked to nothing), capped }.
   * Only items that link or are linked are drawn; the most linked are kept when over the cap.
   */
  function build(items, { shelf = '', q = '' } = {}) {
    const byId = new Map(items.filter((i) => i && i.id).map((i) => [i.id, i]));
    const pairs = new Set();
    for (const it of byId.values()) {
      if (!it.html) continue;
      for (const to of Refs.linksIn(it.html)) {
        if (to === it.id || !byId.has(to)) continue;
        const [a, b] = it.id < to ? [it.id, to] : [to, it.id];
        pairs.add(`${a}\u0001${b}`);
      }
    }
    const want = (it) => (!shelf || it.shelf === shelf) && (!q || (it.title || '').toLowerCase().includes(q.toLowerCase()));
    const degree = new Map();
    const kept = [];
    for (const p of pairs) {
      const [a, b] = p.split('\u0001');
      if (!want(byId.get(a)) || !want(byId.get(b))) continue;
      kept.push([a, b]);
      degree.set(a, (degree.get(a) || 0) + 1);
      degree.set(b, (degree.get(b) || 0) + 1);
    }
    let ids = [...degree.keys()].sort((x, y) => degree.get(y) - degree.get(x) || (byId.get(x).title || '').localeCompare(byId.get(y).title || '') || x.localeCompare(y));
    const capped = ids.length > MAX_NODES;
    ids = ids.slice(0, MAX_NODES);
    const at = new Map(ids.map((id, i) => [id, i]));
    const nodes = ids.map((id) => ({ id, title: byId.get(id).title || '(untitled)', shelf: byId.get(id).shelf || '', degree: degree.get(id) }));
    const edges = kept.filter(([a, b]) => at.has(a) && at.has(b)).map(([a, b]) => [at.get(a), at.get(b)]);
    const alone = [...byId.values()].filter((it) => want(it) && !degree.has(it.id)).length;
    return { nodes, edges, alone, capped };
  }

  /**
   * A spring layout in a w × h box, in steps so a page can run it in slices without freezing:
   * start() → run(state, steps) until state.done → positions(state). layout() does it all at once.
   */
  function start(g, w = 800, h = 600) {
    const n = g.nodes.length;
    const pos = g.nodes.map((nd) => { const s = seed(nd.id); return { x: (s % 1000) / 1000 * w, y: (Math.floor(s / 1000) % 1000) / 1000 * h }; });
    if (n === 1) { pos[0].x = w / 2; pos[0].y = h / 2; }
    return { g, w, h, pos, step: n < 2 ? STEPS : 0, t: Math.min(w, h) / 8, k: Math.sqrt((w * h) / Math.max(1, n)) * 0.8, get done() { return this.step >= STEPS; } };
  }
  function run(st, steps = STEPS) {
    const { g, w, h, pos, k } = st;
    const n = pos.length;
    for (let s = 0; s < steps && st.step < STEPS; s++, st.step++) {
      const d = pos.map(() => ({ x: 0, y: 0 }));
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          let dx = pos[i].x - pos[j].x, dy = pos[i].y - pos[j].y;
          let dist = Math.hypot(dx, dy);
          if (dist < 0.01) { dx = 0.01 * ((i % 3) - 1 || 1); dy = 0.01; dist = 0.015; }
          const f = (k * k) / dist;
          d[i].x += (dx / dist) * f; d[i].y += (dy / dist) * f;
          d[j].x -= (dx / dist) * f; d[j].y -= (dy / dist) * f;
        }
      }
      for (const [a, b] of g.edges) {
        const dx = pos[a].x - pos[b].x, dy = pos[a].y - pos[b].y;
        const dist = Math.max(0.01, Math.hypot(dx, dy));
        const f = (dist * dist) / k;
        d[a].x -= (dx / dist) * f; d[a].y -= (dy / dist) * f;
        d[b].x += (dx / dist) * f; d[b].y += (dy / dist) * f;
      }
      for (let i = 0; i < n; i++) {
        // a gentle pull to the middle keeps separate groups on the page
        d[i].x += (w / 2 - pos[i].x) * 0.002 * k; d[i].y += (h / 2 - pos[i].y) * 0.002 * k;
        const len = Math.max(0.01, Math.hypot(d[i].x, d[i].y));
        pos[i].x = Math.min(w - 10, Math.max(10, pos[i].x + (d[i].x / len) * Math.min(len, st.t)));
        pos[i].y = Math.min(h - 10, Math.max(10, pos[i].y + (d[i].y / len) * Math.min(len, st.t)));
      }
      st.t *= 0.985;
    }
    return st;
  }
  const positions = (st) => st.pos.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
  function layout(g, w = 800, h = 600) {
    return positions(run(start(g, w, h)));
  }

  const api = { build, layout, start, run, positions, MAX_NODES, STEPS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Graph = api;
})(typeof window !== 'undefined' ? window : globalThis);
