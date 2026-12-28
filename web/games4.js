// Rules for Reversi, Draughts and Picture logic (3.8). Pure: no page, no timers; randomness is passed in (rnd() gives 0..1).
(function (root) {
  'use strict';

  // ---------- Reversi ----------
  // { b: 64 of 0, 1 (black, begins) or 2, turn, last, flipped, over, n: [_, black, white] }
  const DIRS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const WEIGHT = [120, -20, 20, 5, 5, 20, -20, 120, -20, -40, -5, -5, -5, -5, -40, -20, 20, -5, 15, 3, 3, 15, -5, 20, 5, -5, 3, 3, 3, 3, -5, 5];
  const worth = (i) => WEIGHT[(i >> 3 < 4 ? i >> 3 : 7 - (i >> 3)) * 8 + (i & 7)];
  function turned(b, i, who) {
    if (b[i]) return [];
    const x = i & 7, y = i >> 3, out = [];
    for (const [dx, dy] of DIRS) { const run = []; let a = x + dx, c = y + dy; while (a >= 0 && a < 8 && c >= 0 && c < 8 && b[c * 8 + a] === 3 - who) { run.push(c * 8 + a); a += dx; c += dy; } if (run.length && a >= 0 && a < 8 && c >= 0 && c < 8 && b[c * 8 + a] === who) out.push(...run); }
    return out;
  }
  const reversi = {
    start() { const b = Array(64).fill(0); b[27] = b[36] = 2; b[28] = b[35] = 1; return { b, turn: 1, last: -1, flipped: [], over: false, passed: false, n: [0, 2, 2] }; },
    turned,
    moves: (b, who) => { const out = []; for (let i = 0; i < 64; i++) if (!b[i] && turned(b, i, who).length) out.push(i); return out; },
    play(s, i) {
      if (s.over || s.b[i]) return s;
      const f = turned(s.b, i, s.turn); if (!f.length) return s;
      const b = [...s.b]; b[i] = s.turn; for (const k of f) b[k] = s.turn;
      let turn = 3 - s.turn, passed = false, over = false;
      if (!reversi.moves(b, turn).length) { turn = s.turn; passed = true; over = !reversi.moves(b, turn).length; }
      return { b, turn, last: i, flipped: f, over, passed: passed && !over, n: [0, b.filter((x) => x === 1).length, b.filter((x) => x === 2).length] };
    },
    best(s, level, rnd, now = () => 0, ms = 60) {
      const who = s.turn, all = reversi.moves(s.b, who); if (!all.length) return -1;
      if (level === 'easy') { const r = all.map((i) => [turned(s.b, i, who).length + rnd() * 3, i]).sort((a, b) => b[0] - a[0]); return r[0][1]; }
      const score = (b) => { let v = 0, empty = 0; for (let i = 0; i < 64; i++) if (b[i]) v += (b[i] === who ? 1 : -1) * worth(i); else empty++; if (empty < 8) { v = 0; for (let i = 0; i < 64; i++) if (b[i]) v += (b[i] === who ? 30 : -30); } return v + 6 * (reversi.moves(b, who).length - reversi.moves(b, 3 - who).length); };
      const end = now() + ms; let best = all[0], out = false;
      const look = (t, depth, a, z) => {
        if (t.over) return (t.n[who] - t.n[3 - who]) * 1000; if (!depth) return score(t.b); if (now() > end) { out = true; return score(t.b); }
        const mine = t.turn === who; let v = mine ? -Infinity : Infinity;
        for (const i of reversi.moves(t.b, t.turn).sort((x, y) => worth(y) - worth(x))) { const w = look(reversi.play(t, i), depth - 1, a, z); if (mine) { v = Math.max(v, w); a = Math.max(a, v); } else { v = Math.min(v, w); z = Math.min(z, v); } if (z <= a || out) break; }
        return v;
      };
      const order = all.sort((x, y) => worth(y) - worth(x) + (rnd() - 0.5) * 2);
      for (let depth = 2; depth <= 7 && !out; depth++) { let top = -Infinity, at = order[0]; for (const i of order) { const v = look(reversi.play(s, i), depth, top, Infinity); if (out) break; if (v > top) { top = v; at = i; } } if (!out || depth === 2) best = at; }
      return best;
    },
  };

  // ---------- Draughts (English): men go forward, kings both ways, a capture must be made, and gone on with ----------
  // { b: 64 of 0, 1/-1 (men), 2/-2 (kings); positive is white, at the bottom, and begins; turn: 1 or -1, last, over, quiet }
  const dark = (i) => ((i >> 3) + (i & 7)) % 2 === 1;
  function steps(b, i) { const v = b[i], out = [], y = i >> 3, x = i & 7; for (const dy of Math.abs(v) === 2 ? [-1, 1] : [v > 0 ? -1 : 1]) for (const dx of [-1, 1]) out.push([x + dx, y + dy, x + 2 * dx, y + 2 * dy]); return out; }
  const inside = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8;
  // every way to go on capturing from i: [{ path: [i, …], took: […] }]
  function chains(b, i, path = [i], took = []) {
    const v = b[i], out = [];
    for (const [ax, ay, bx, by] of steps(b, i)) {
      if (!inside(bx, by)) continue; const a = ay * 8 + ax, t = by * 8 + bx; if (!b[a] || Math.sign(b[a]) === Math.sign(v) || b[t]) continue;
      const n = [...b]; n[i] = 0; n[a] = 0; n[t] = v; const king = Math.abs(v) === 1 && by === (v > 0 ? 0 : 7); // a man that becomes a king stops there
      const more = king ? [] : chains(n, t, [...path, t], [...took, a]); if (more.length) out.push(...more); else out.push({ path: [...path, t], took: [...took, a] });
    }
    return out;
  }
  const draughts = {
    dark,
    start() { const b = Array(64).fill(0); for (let i = 0; i < 64; i++) if (dark(i)) { if (i < 24) b[i] = -1; else if (i > 39) b[i] = 1; } return { b, turn: 1, last: null, over: false, won: 0, quiet: 0 }; },
    moves(b, who) {
      const take = [], go = [];
      for (let i = 0; i < 64; i++) if (b[i] && Math.sign(b[i]) === who) { take.push(...chains(b, i)); if (!take.length) for (const [x, y] of steps(b, i)) if (inside(x, y) && !b[y * 8 + x]) go.push({ path: [i, y * 8 + x], took: [] }); }
      return take.length ? take : go;
    },
    play(s, m) {
      if (s.over) return s;
      const b = [...s.b], from = m.path[0], to = m.path[m.path.length - 1], v = b[from]; b[from] = 0; for (const t of m.took) b[t] = 0;
      const crowned = Math.abs(v) === 1 && to >> 3 === (v > 0 ? 0 : 7); b[to] = crowned ? 2 * v : v;
      const turn = -s.turn, quiet = m.took.length || Math.abs(v) === 1 ? 0 : s.quiet + 1, stuck = !draughts.moves(b, turn).length;
      return { b, turn, last: m, crowned, over: stuck || quiet >= 80, won: stuck ? s.turn : 0, quiet }; // forty moves each with kings only: a draw
    },
    best(s, level, rnd, now = () => 0, ms = 60) {
      const who = s.turn, all = draughts.moves(s.b, who); if (all.length < 2) return all[0] || null;
      const score = (b) => { let v = 0; for (let i = 0; i < 64; i++) if (b[i]) { const p = b[i], y = i >> 3, x = i & 7, on = p > 0 ? 7 - y : y; v += Math.sign(p) * who * (Math.abs(p) === 2 ? 175 + (x > 1 && x < 6 && y > 1 && y < 6 ? 8 : 0) : 100 + on * 3 + (on === 0 ? 9 : 0)); } return v; };
      const end = now() + ms; let out = false;
      const look = (t, depth, a, z) => {
        if (t.over) return t.won ? (t.won === who ? 1e5 + depth : -1e5 - depth) : 0; const list = draughts.moves(t.b, t.turn);
        if (depth <= 0 && !list[0].took.length) return score(t.b); if (now() > end) { out = true; return score(t.b); } // never stops in the middle of an exchange
        const mine = t.turn === who; let v = mine ? -Infinity : Infinity;
        for (const m of list) { const w = look(draughts.play(t, m), depth - 1, a, z); if (mine) { v = Math.max(v, w); a = Math.max(a, v); } else { v = Math.min(v, w); z = Math.min(z, v); } if (z <= a || out) break; }
        return v;
      };
      const deepest = level === 'easy' ? 1 : 9; let best = all[0];
      if (level === 'easy' && rnd() < 0.2) return all[Math.floor(rnd() * all.length)];
      all.sort(() => rnd() - 0.5); // equal moves: now this one, now that. Not by adding to their worth: what the search cut short is only a bound
      for (let depth = 1; depth <= deepest && !out; depth++) { let top = -Infinity, at = null; for (const m of all) { const v = look(draughts.play(s, m), depth, top, Infinity); if (out) break; if (v > top) { top = v; at = m; } } if (at && (!out || depth === 1)) { best = at; all.sort((x, y) => (y === at) - (x === at)); } }
      return best;
    },
  };

  // ---------- Picture logic: the numbers say how long the runs of filled cells are ----------
  const runs = (line) => { const out = []; let n = 0; for (const v of line) if (v === 1) n++; else if (n) { out.push(n); n = 0; } if (n) out.push(n); return out.length ? out : [0]; };
  /**
   * What one line must be: cells known to be filled (1) or empty (0); -1 where both can be. null when it cannot be.
   * Goes over every place each run can have, from both ends, so it finds all that a person could.
   */
  function solveLine(line, clue) {
    const n = line.length, c = clue[0] === 0 ? [] : clue, k = c.length;
    // fits[j][i]: the first j runs can stand in the first i cells
    const table = (cells, want) => {
      const f = Array.from({ length: want.length + 1 }, () => Array(n + 1).fill(false)); f[0][0] = true;
      for (let i = 1; i <= n; i++) f[0][i] = f[0][i - 1] && cells[i - 1] !== 1;
      for (let j = 1; j <= want.length; j++) for (let i = 1; i <= n; i++) {
        let ok = cells[i - 1] !== 1 && f[j][i - 1]; const w = want[j - 1];
        if (!ok && i >= w) { let clear = true; for (let q = i - w; q < i; q++) if (cells[q] === 0) { clear = false; break; } if (clear) ok = i === w ? j === 1 : cells[i - w - 1] !== 1 && f[j - 1][i - w - 1]; }
        f[j][i] = ok;
      }
      return f;
    };
    const L = table(line, c), Rr = table([...line].reverse(), [...c].reverse()); if (!L[k][n]) return null;
    const can0 = Array(n).fill(false), can1 = Array(n).fill(false);
    for (let i = 0; i < n; i++) if (line[i] !== 1) for (let j = 0; j <= k && !can0[i]; j++) if (L[j][i] && Rr[k - j][n - i - 1]) can0[i] = true;
    for (let j = 0; j < k; j++) for (let at = 0; at + c[j] <= n; at++) {
      const end = at + c[j]; let ok = true; for (let q = at; q < end; q++) if (line[q] === 0) { ok = false; break; }
      if (!ok || (at > 0 && line[at - 1] === 1) || (end < n && line[end] === 1)) continue;
      const before = at === 0 ? j === 0 : L[j][at - 1], after = end === n ? j === k - 1 : Rr[k - j - 1][n - end - 1]; if (before && after) for (let q = at; q < end; q++) can1[q] = true;
    }
    return line.map((v, i) => (can0[i] && can1[i] ? -1 : can1[i] ? 1 : 0));
  }
  const picture = {
    SIZES: [5, 10, 15], runs, solveLine,
    clues(cells, n) { const rows = [], cols = []; for (let a = 0; a < n; a++) { rows.push(runs(cells.slice(a * n, a * n + n))); cols.push(runs(Array.from({ length: n }, (_, b) => cells[b * n + a]))); } return { rows, cols }; },
    /** Goes from line to line as a person would. Gives the picture, or null when lines alone are not enough. */
    solve({ rows, cols }, n) {
      const g = Array(n * n).fill(-1); let again = true;
      while (again) {
        again = false;
        for (let a = 0; a < n; a++) for (const down of [false, true]) {
          const at = (b) => (down ? b * n + a : a * n + b), line = Array.from({ length: n }, (_, b) => g[at(b)]); if (!line.includes(-1)) continue;
          const got = solveLine(line, (down ? cols : rows)[a]); if (!got) return null;
          for (let b = 0; b < n; b++) if (got[b] !== line[b]) { g[at(b)] = got[b]; again = true; }
        }
      }
      return g.includes(-1) ? null : g;
    },
    // shapes with holes and edges, the same on both sides more often than not
    draw(n, rnd) {
      let g = Array.from({ length: n * n }, () => (rnd() < 0.52 ? 1 : 0)); const mirror = rnd() < 0.65, read = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : g[y * n + x]);
      g = g.map((v, i) => { const x = i % n, y = Math.floor(i / n), s = v * 2 + read(x - 1, y) + read(x + 1, y) + read(x, y - 1) + read(x, y + 1); return s + rnd() * 1.4 > 3.4 ? 1 : 0; });
      return mirror ? g.map((v, i) => { const x = i % n; return x >= n / 2 ? g[i - x + (n - 1 - x)] : v; }) : g;
    },
    /** A puzzle its lines alone can solve; of a few, the one with the most to find out. */
    make(n, rnd) {
      let best = null, most = 0, left = n < 8 ? 3 : 8;
      for (let t = 0; t < 1200 && left; t++) {
        const cells = picture.draw(n, rnd), full = cells.filter(Boolean).length / cells.length; if (full < 0.4 || full > 0.72) continue;
        const clues = picture.clues(cells, n), all = [...clues.rows, ...clues.cols]; if (all.some((c) => c[0] === 0)) continue;
        if (!picture.solve(clues, n)) continue;
        left--; const many = all.reduce((k, c) => k + c.length, 0); if (many > most) { most = many; best = { n, ...clues, cells }; }
      }
      if (best) return best;
      const cells = Array.from({ length: n * n }, (_, i) => (i < n || i >= n * n - n || i % n === 0 || i % n === n - 1 ? 1 : 0)); return { n, ...picture.clues(cells, n), cells }; // a frame: always solvable
    },
    /** Solved by what the numbers say, not by one picture: marks count as empty. */
    done(p, marks) { const c = picture.clues(marks.map((v) => (v === 1 ? 1 : 0)), p.n), same = (a, b) => a.every((x, i) => x.join() === b[i].join()); return same(c.rows, p.rows) && same(c.cols, p.cols); },
  };

  const api = { reversi, draughts, picture };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Games4 = api;

  // as a Web Worker, so that thinking never holds a picture up: { id, game, state, level, ms } in, { id, move } out
  if (typeof module !== 'object' && typeof importScripts === 'function' && typeof root.postMessage === 'function') {
    root.onmessage = (e) => { const d = e.data || {}; let move; try { move = api[d.game].best(d.state, d.level, Math.random, () => performance.now(), d.ms); } catch { move = null; } root.postMessage({ id: d.id, move }); };
  }
})(typeof self !== 'undefined' ? self : this);
