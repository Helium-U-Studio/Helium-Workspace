// The rules of the small games: Minesweeper, Snake and a memory (pairs) game. Pure: every
// function takes a state and returns a new one; randomness is passed in as rnd() in [0, 1).
(function (root) {
  'use strict';

  const pickFrom = (list, rnd) => list[Math.min(list.length - 1, Math.floor(Math.max(0, rnd()) * list.length))];
  function shuffle(list, rnd) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.min(i, Math.floor(Math.max(0, rnd()) * (i + 1))); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ---------- Minesweeper ----------
  // { w, h, count, mines: [bool], open: [bool], flag: [bool], laid, over, won }
  const mines = {
    start(w = 9, h = 9, count = 10) {
      const n = w * h;
      return { w, h, count: Math.min(count, n - 9), mines: new Array(n).fill(false), open: new Array(n).fill(false), flag: new Array(n).fill(false), laid: false, over: false, won: false };
    },
    around(s, i) {
      const x = i % s.w, y = Math.floor(i / s.w), out = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < s.w && ny < s.h) out.push(ny * s.w + nx);
      }
      return out;
    },
    near(s, i) { return mines.around(s, i).filter((j) => s.mines[j]).length; },
    // the first cell opened, and those around it, never hold a mine
    lay(s, first, rnd) {
      const keep = new Set([first, ...mines.around(s, first)]);
      const spots = shuffle([...Array(s.w * s.h).keys()].filter((i) => !keep.has(i)), rnd).slice(0, s.count);
      const m = new Array(s.w * s.h).fill(false);
      for (const i of spots) m[i] = true;
      return { ...s, mines: m, laid: true };
    },
    reveal(s, i, rnd) {
      if (s.over || s.won || i < 0 || i >= s.w * s.h || s.open[i] || s.flag[i]) return s;
      let t = s.laid ? s : mines.lay(s, i, rnd);
      const open = [...t.open];
      if (t.mines[i]) { open[i] = true; return { ...t, open, over: true }; }
      const todo = [i];
      while (todo.length) {
        const j = todo.pop();
        if (open[j] || t.flag[j]) continue;
        open[j] = true;
        if (mines.near(t, j) === 0) for (const k of mines.around(t, j)) if (!open[k] && !t.mines[k]) todo.push(k);
      }
      t = { ...t, open };
      const won = t.open.every((o, j) => o || t.mines[j]);
      return { ...t, won };
    },
    toggleFlag(s, i) {
      if (s.over || s.won || s.open[i]) return s;
      const flag = [...s.flag];
      flag[i] = !flag[i];
      return { ...s, flag };
    },
    flagsLeft(s) { return s.count - s.flag.filter(Boolean).length; },
  };

  // ---------- Snake ----------
  // { w, h, body: [cell, ...] head first, dir, next, food, over, score }
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const snake = {
    start(w = 16, h = 12, rnd = Math.random) {
      const y = Math.floor(h / 2), x = Math.floor(w / 2);
      const body = [y * w + x, y * w + x - 1, y * w + x - 2];
      return snake.feed({ w, h, body, dir: 'right', next: 'right', food: -1, over: false, score: 0 }, rnd);
    },
    feed(s, rnd) {
      const taken = new Set(s.body);
      const free = [...Array(s.w * s.h).keys()].filter((i) => !taken.has(i));
      return { ...s, food: free.length ? pickFrom(free, rnd) : -1 };
    },
    // a turn takes effect on the next step; turning straight back is ignored
    turn(s, dir) {
      if (!DIRS[dir] || dir === OPPOSITE[s.dir]) return s;
      return { ...s, next: dir };
    },
    step(s, rnd) {
      if (s.over) return s;
      const dir = s.next, [dx, dy] = DIRS[dir];
      const head = s.body[0], x = head % s.w + dx, y = Math.floor(head / s.w) + dy;
      if (x < 0 || y < 0 || x >= s.w || y >= s.h) return { ...s, dir, over: true };
      const cell = y * s.w + x, eats = cell === s.food;
      const body = [cell, ...(eats ? s.body : s.body.slice(0, -1))];
      if (body.indexOf(cell, 1) !== -1) return { ...s, dir, over: true };
      const t = { ...s, dir, body, score: s.score + (eats ? 1 : 0) };
      if (!eats) return t;
      const fed = snake.feed(t, rnd);
      return fed.food === -1 ? { ...fed, over: true, won: true } : fed;
    },
    /**
     * A turn that came a moment after the step from `before` to `now`: that step as it would have been with it. Null when the
     * step had already turned, ate, or ended the game, when `dir` turns nothing, or when it would run into something.
     */
    late(before, now, dir, rnd) {
      if (!DIRS[dir] || now.over || before.dir !== now.dir || now.score !== before.score || dir === now.dir || dir === OPPOSITE[now.dir]) return null;
      const t = snake.step({ ...before, next: dir }, rnd);
      return t.over && !t.won ? null : t;
    },
    // milliseconds between steps: a little faster for every five eaten, down to a floor
    delay(s) { return Math.max(70, 160 - Math.floor(s.score / 5) * 12); },
  };

  // ---------- memory (find the pairs) ----------
  // { cards: [symbol], up: [bool], done: [bool], shown: [i, j] (a mismatched pair still showing), moves }
  const memory = {
    start(symbols, rnd) {
      const cards = shuffle([...symbols, ...symbols], rnd);
      return { cards, up: cards.map(() => false), done: cards.map(() => false), shown: [], moves: 0 };
    },
    pick(s, i) {
      if (i < 0 || i >= s.cards.length || s.done[i]) return s;
      let t = s;
      if (t.shown.length === 2) t = memory.hide(t); // a mismatched pair goes face down first
      if (t.up[i]) return t;
      const up = [...t.up];
      up[i] = true;
      const open = up.map((u, j) => (u && !t.done[j] ? j : -1)).filter((j) => j >= 0);
      if (open.length < 2) return { ...t, up };
      const [a, b] = open;
      const moves = t.moves + 1;
      if (t.cards[a] === t.cards[b]) {
        const done = [...t.done];
        done[a] = done[b] = true;
        return { ...t, up, done, moves, shown: [] };
      }
      return { ...t, up, moves, shown: [a, b] };
    },
    hide(s) {
      const up = [...s.up];
      for (const j of s.shown) up[j] = false;
      return { ...s, up, shown: [] };
    },
    won(s) { return s.done.every(Boolean); },
  };

  const api = { mines, snake, memory, shuffle };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Games = api;
})(typeof self !== 'undefined' ? self : this);
