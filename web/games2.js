// Rules for the second set of games: Sudoku, Blocks, Four in a row, Words, Spot it.
// Pure: no page, no timers, randomness passed in (rnd() gives 0..1), so Node can test it all.
(function (root) {
  'use strict';
  const pick = (list, rnd) => list[Math.min(list.length - 1, Math.floor(Math.max(0, rnd()) * list.length))];
  function shuffled(list, rnd) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ---------- Sudoku ----------
  // A board is 81 numbers, 0 for empty. A puzzle always has exactly one solution.
  const PEERS = (() => {
    const out = [];
    for (let i = 0; i < 81; i++) {
      const r = Math.floor(i / 9), c = i % 9, br = r - (r % 3), bc = c - (c % 3), s = new Set();
      for (let k = 0; k < 9; k++) { s.add(r * 9 + k); s.add(k * 9 + c); s.add((br + Math.floor(k / 3)) * 9 + bc + (k % 3)); }
      s.delete(i);
      out.push([...s]);
    }
    return out;
  })();
  const GIVENS = { easy: 40, medium: 32, hard: 26 };
  // How few numbers are given says little about how hard a puzzle is, so each level also has the thinking it needs
  // (see grade). Up to 3.7.4 "medium" and "hard" were told apart by the count alone, and some could not be solved
  // without long chains.
  const NEEDS = { easy: 1, medium: 1, hard: 1, expert: 2, master: 3, extreme: 4 };
  const TRIES = 400;
  const BY_NEED_GIVENS = 24; // taking away stops here at the latest, or when nothing more can go
  const UNITS = (() => {
    const out = [];
    for (let k = 0; k < 9; k++) {
      out.push([...Array(9).keys()].map((n) => k * 9 + n), [...Array(9).keys()].map((n) => n * 9 + k));
      out.push([...Array(9).keys()].map((n) => (Math.floor(k / 3) * 3 + Math.floor(n / 3)) * 9 + (k % 3) * 3 + (n % 3)));
    }
    return out;
  })();
  const BITS = Array.from({ length: 512 }, (_, m) => m.toString(2).replace(/0/g, '').length);
  // every way to take `k` things from a list
  function choose(list, k, from = 0, got = [], out = []) {
    if (got.length === k) { out.push([...got]); return out; }
    for (let i = from; i <= list.length - (k - got.length); i++) { got.push(list[i]); choose(list, k, i + 1, got, out); got.pop(); }
    return out;
  }
  // The number of solutions up to `limit`, with a set of bits for each row, column and box: this is what makes
  // the hard levels quick enough to be made while you wait.
  function solutions(b, limit) {
    const row = Array(9).fill(0), col = Array(9).fill(0), box = Array(9).fill(0), free = [];
    for (let i = 0; i < 81; i++) {
      const r = Math.floor(i / 9), c = i % 9, x = Math.floor(r / 3) * 3 + Math.floor(c / 3);
      if (!b[i]) { free.push([r, c, x]); continue; }
      const bit = 1 << (b[i] - 1);
      if ((row[r] | col[c] | box[x]) & bit) return 0;
      row[r] |= bit; col[c] |= bit; box[x] |= bit;
    }
    let n = 0;
    const go = (left) => {
      if (!left) { n++; return; }
      let at = -1, most = 0, few = 10;
      for (let i = 0; i < left; i++) {
        const [r, c, x] = free[i], m = 511 & ~(row[r] | col[c] | box[x]), k = BITS[m];
        if (k < few) { at = i; most = m; few = k; if (k < 2) break; }
      }
      if (!few) return;
      const cell = free[at], [r, c, x] = cell;
      free[at] = free[left - 1]; free[left - 1] = cell;
      for (let m = most; m && n < limit; m &= m - 1) { const bit = m & -m; row[r] |= bit; col[c] |= bit; box[x] |= bit; go(left - 1); row[r] ^= bit; col[c] ^= bit; box[x] ^= bit; }
      free[left - 1] = free[at]; free[at] = cell;
    };
    go(free.length);
    return n;
  }
  /**
   * How hard a puzzle is to think through, by the hardest step it needs:
   * 1 one number fits a cell, or one cell a number; 2 pairs, triples, and numbers confined to a line of a box;
   * 3 patterns over several rows and columns (X-wing, swordfish, XY-wing); 4 none of these is enough.
   */
  function grade(puzzle) {
    const cand = Array(81).fill(511); let left = 81, worst = 1;
    const put = (i, bit) => { cand[i] = 0; left--; for (const j of PEERS[i]) cand[j] &= ~bit; };
    for (let i = 0; i < 81; i++) if (puzzle[i]) put(i, 1 << (puzzle[i] - 1));
    const drop = (cells, bits, but) => { let any = false; for (const i of cells) if (!but.includes(i) && cand[i] & bits) { cand[i] &= ~bits; any = true; } return any; };
    const singles = () => {
      for (let i = 0; i < 81; i++) if (cand[i] && BITS[cand[i]] === 1) { put(i, cand[i]); return true; }
      for (const u of UNITS) for (let bit = 1; bit < 512; bit <<= 1) { const at = u.filter((i) => cand[i] & bit); if (at.length === 1) { put(at[0], bit); return true; } }
      return false;
    };
    const groups = () => {
      // a number that in one unit stands only where another unit crosses it goes from the rest of that one
      for (const u of UNITS) for (let bit = 1; bit < 512; bit <<= 1) {
        const at = u.filter((i) => cand[i] & bit); if (at.length < 2 || at.length > 3) continue;
        for (const v of UNITS) if (v !== u && at.every((i) => v.includes(i)) && drop(v, bit, at)) return true;
      }
      // two or three cells that share two or three numbers between them
      for (const u of UNITS) {
        const open = u.filter((i) => cand[i]);
        for (const k of [2, 3]) if (open.length > k) for (const set of choose(open, k)) { const m = set.reduce((a, i) => a | cand[i], 0); if (BITS[m] === k && drop(open, m, set)) return true; }
        // and the same seen from the numbers: two or three that fit only two or three cells
        const nums = [...Array(9).keys()].map((d) => 1 << d).filter((bit) => open.some((i) => cand[i] & bit));
        for (const k of [2, 3]) if (nums.length > k) for (const set of choose(nums, k)) { const m = set.reduce((a, x) => a | x, 0), at = open.filter((i) => cand[i] & m); if (at.length === k && drop(at, 511 & ~m, [])) return true; }
      }
      return false;
    };
    const patterns = () => {
      for (let bit = 1; bit < 512; bit <<= 1) for (const turned of [false, true]) {
        const cell = (a, b) => (turned ? b * 9 + a : a * 9 + b), lines = [];
        for (let a = 0; a < 9; a++) { const m = [...Array(9).keys()].reduce((x, b) => x | (cand[cell(a, b)] & bit ? 1 << b : 0), 0); if (BITS[m] === 2 || BITS[m] === 3) lines.push([a, m]); }
        for (const k of [2, 3]) for (const set of choose(lines, k)) {
          const m = set.reduce((x, l) => x | l[1], 0); if (BITS[m] !== k) continue;
          let any = false;
          for (let a = 0; a < 9; a++) if (!set.some((l) => l[0] === a)) for (let b = 0; b < 9; b++) if (m & (1 << b) && cand[cell(a, b)] & bit) { cand[cell(a, b)] &= ~bit; any = true; }
          if (any) return true;
        }
      }
      // XY-wing: a cell with two numbers that sees two others, each with one of them and the same third
      for (let i = 0; i < 81; i++) if (BITS[cand[i]] === 2) {
        const near = PEERS[i].filter((j) => BITS[cand[j]] === 2 && BITS[cand[j] & cand[i]] === 1);
        for (const [a, b] of choose(near, 2)) {
          const z = cand[a] & cand[b] & ~cand[i];
          if ((cand[a] & cand[i]) !== (cand[b] & cand[i]) && z && drop(PEERS[a].filter((j) => PEERS[b].includes(j)), z, [i, a, b])) return true;
        }
      }
      return false;
    };
    while (left) {
      if (singles()) continue;
      if (groups()) { worst = Math.max(worst, 2); continue; }
      if (patterns()) { worst = 3; continue; }
      return 4;
    }
    return worst;
  }
  const sudoku = {
    LEVELS: Object.keys(NEEDS),
    grade,
    // the cells in the same row, column and box as i
    seen: (i) => PEERS[i],
    // whether v can go at i given the rest of the board
    fits(b, i, v) { return PEERS[i].every((j) => b[j] !== v); },
    // the number of solutions, counting no further than `limit`
    count: (b, limit = 2) => solutions(b, limit),
    // a full, valid board in a random order
    fill(rnd) {
      const a = Array(81).fill(0);
      const go = (i) => {
        if (i === 81) return true;
        for (const v of shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], rnd)) if (sudoku.fits(a, i, v)) { a[i] = v; if (go(i + 1)) return true; }
        a[i] = 0;
        return false;
      };
      go(0);
      return a;
    },
    // { puzzle, solution, level }: cells are taken away while the solution stays unique
    dig(want, rnd) {
      const solution = sudoku.fill(rnd), puzzle = [...solution];
      let left = 81;
      for (const i of shuffled([...Array(81).keys()], rnd)) {
        if (left <= want) break;
        const keep = puzzle[i];
        puzzle[i] = 0;
        if (solutions(puzzle, 2) !== 1) puzzle[i] = keep; else left--;
      }
      return { puzzle, solution };
    },
    make(level, rnd) {
      if (!NEEDS[level]) level = 'easy';
      // made anew until one needs just this much thinking; the closest one, should none turn up
      let best = null, off = 9;
      for (let i = 0; i < TRIES; i++) {
        const p = sudoku.dig(GIVENS[level] || BY_NEED_GIVENS, rnd), d = Math.abs(grade(p.puzzle) - NEEDS[level]);
        if (d < off) { best = p; off = d; }
        if (!d) break;
      }
      return { ...best, level };
    },
    // cells whose number clashes with another in its row, column or box
    clashes(b) {
      const out = new Set();
      for (let i = 0; i < 81; i++) if (b[i] && PEERS[i].some((j) => b[j] === b[i])) out.add(i);
      return out;
    },
    solved(b) { return b.every((v) => v >= 1 && v <= 9) && sudoku.clashes(b).size === 0; },
  };

  // ---------- Blocks (falling blocks) ----------
  // { w, h, cells: [0 | colour 1..7], piece: { t, r, x, y }, next, score, lines, over }
  // Each shape is its four (x, y) cells in each of four turns.
  const SHAPES = (() => {
    const base = {
      I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[1, 0], [2, 0], [1, 1], [2, 1]], T: [[1, 0], [0, 1], [1, 1], [2, 1]],
      S: [[1, 0], [2, 0], [0, 1], [1, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]],
    };
    const size = { I: 4, O: 4 };
    const out = {};
    for (const [t, cells] of Object.entries(base)) {
      const n = size[t] || 3;
      const turns = [cells];
      for (let k = 1; k < 4; k++) turns.push(turns[k - 1].map(([x, y]) => [n - 1 - y, x]));
      out[t] = t === 'O' ? [cells, cells, cells, cells] : turns;
    }
    return out;
  })();
  const TYPES = Object.keys(SHAPES);
  const LINE_POINTS = [0, 100, 300, 500, 800];
  const blocks = {
    TYPES,
    cellsOf(p) { return SHAPES[p.t][p.r].map(([x, y]) => [p.x + x, p.y + y]); },
    fits(s, p) { return blocks.cellsOf(p).every(([x, y]) => x >= 0 && x < s.w && y < s.h && (y < 0 || !s.cells[y * s.w + x])); },
    spawn(s, t, rnd) {
      const piece = { t, r: 0, x: Math.floor((s.w - 4) / 2) + (t === 'O' ? 0 : 1) - 1, y: -1 };
      const next = pick(TYPES, rnd);
      if (!blocks.fits(s, piece)) return { ...s, piece, next, over: true };
      return { ...s, piece, next };
    },
    start(rnd, w = 10, h = 20) {
      return blocks.spawn({ w, h, cells: Array(w * h).fill(0), piece: null, next: null, score: 0, lines: 0, over: false }, pick(TYPES, rnd), rnd);
    },
    move(s, dx) {
      if (s.over) return s;
      const p = { ...s.piece, x: s.piece.x + dx };
      return blocks.fits(s, p) ? { ...s, piece: p } : s;
    },
    // turns clockwise, nudging left or right (or up for I) when the wall or a block is in the way
    rotate(s) {
      if (s.over) return s;
      const r = (s.piece.r + 1) % 4;
      for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]]) {
        const p = { ...s.piece, r, x: s.piece.x + dx, y: s.piece.y + dy };
        if (blocks.fits(s, p)) return { ...s, piece: p };
      }
      return s;
    },
    // one row down; when it can't, it lands, full rows clear and the next piece comes in
    step(s, rnd) {
      if (s.over) return s;
      const down = { ...s.piece, y: s.piece.y + 1 };
      if (blocks.fits(s, down)) return { ...s, piece: down };
      return blocks.land(s, rnd);
    },
    drop(s, rnd) {
      if (s.over) return s;
      let p = s.piece, fell = 0;
      while (blocks.fits(s, { ...p, y: p.y + 1 })) { p = { ...p, y: p.y + 1 }; fell++; }
      return blocks.land({ ...s, piece: p, score: s.score + fell * 2 }, rnd);
    },
    land(s, rnd) {
      const cells = [...s.cells];
      const colour = TYPES.indexOf(s.piece.t) + 1;
      for (const [x, y] of blocks.cellsOf(s.piece)) {
        if (y < 0) return { ...s, cells, over: true };
        cells[y * s.w + x] = colour;
      }
      const rows = [];
      for (let y = 0; y < s.h; y++) if (cells.slice(y * s.w, (y + 1) * s.w).every(Boolean)) rows.push(y);
      let kept = cells;
      if (rows.length) {
        kept = [];
        for (let y = 0; y < s.h; y++) if (!rows.includes(y)) kept.push(...cells.slice(y * s.w, (y + 1) * s.w));
        kept = [...Array(rows.length * s.w).fill(0), ...kept];
      }
      const lines = s.lines + rows.length;
      const level = Math.floor(s.lines / 10);
      return blocks.spawn({ ...s, cells: kept, lines, score: s.score + LINE_POINTS[rows.length] * (level + 1) }, s.next, rnd);
    },
    // where the piece would land, for the faint preview
    ghost(s) {
      let p = s.piece;
      while (blocks.fits(s, { ...p, y: p.y + 1 })) p = { ...p, y: p.y + 1 };
      return p;
    },
    // milliseconds between steps: faster every 10 lines, down to a floor
    delay(s) { return Math.max(90, 650 - Math.floor(s.lines / 10) * 60); },
  };

  // ---------- Four in a row ----------
  // { cols: 7, rows: 6, b: [0 | 1 | 2] (row 0 at the top), turn, win: null | { who, cells } | { who: 0 } }
  const four = {
    start(first = 1) { return { cols: 7, rows: 6, b: Array(42).fill(0), turn: first, win: null, moves: 0 }; },
    open(s, c) { return c >= 0 && c < s.cols && !s.b[c] && !s.win; },
    play(s, c) {
      if (!four.open(s, c)) return s;
      let r = s.rows - 1;
      while (s.b[r * s.cols + c]) r--;
      const b = [...s.b];
      b[r * s.cols + c] = s.turn;
      const t = { ...s, b, turn: 3 - s.turn, moves: s.moves + 1, last: r * s.cols + c };
      const cells = four.line(t, r, c);
      if (cells) return { ...t, win: { who: s.turn, cells } };
      if (b.every(Boolean)) return { ...t, win: { who: 0, cells: [] } };
      return t;
    },
    // four of the same through (r, c), or null
    line(s, r, c) {
      const who = s.b[r * s.cols + c];
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const cells = [r * s.cols + c];
        for (const k of [1, -1]) {
          let rr = r + dr * k, cc = c + dc * k;
          while (rr >= 0 && rr < s.rows && cc >= 0 && cc < s.cols && s.b[rr * s.cols + cc] === who) { cells.push(rr * s.cols + cc); rr += dr * k; cc += dc * k; }
        }
        if (cells.length >= 4) return cells;
      }
      return null;
    },
    // a score for `me`: windows of four with only one player's pieces count
    judge(s, me) {
      let score = 0;
      const at = (r, c) => s.b[r * s.cols + c];
      for (let r = 0; r < s.rows; r++) if (at(r, 3) === me) score += 3; // the middle column
      for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const er = r + dr * 3, ec = c + dc * 3;
        if (er < 0 || er >= s.rows || ec < 0 || ec >= s.cols) continue;
        let mine = 0, theirs = 0;
        for (let k = 0; k < 4; k++) { const v = at(r + dr * k, c + dc * k); if (v === me) mine++; else if (v) theirs++; }
        if (theirs === 0) score += [0, 1, 5, 50, 0][mine];
        else if (mine === 0) score -= [0, 1, 6, 60, 0][theirs];
      }
      return score;
    },
    // the computer's column: looks `depth` moves ahead (alpha-beta), middle columns first
    best(s, depth = 5, rnd = Math.random) {
      const me = s.turn, ORDER = [3, 2, 4, 1, 5, 0, 6];
      const search = (t, d, a, b) => {
        if (t.win) return t.win.who === me ? 100000 + d : t.win.who ? -100000 - d : 0;
        if (d === 0) return four.judge(t, me);
        const mine = t.turn === me;
        let v = mine ? -Infinity : Infinity;
        for (const c of ORDER) {
          if (!four.open(t, c)) continue;
          const x = search(four.play(t, c), d - 1, a, b);
          if (mine) { v = Math.max(v, x); a = Math.max(a, v); } else { v = Math.min(v, x); b = Math.min(b, v); }
          if (a >= b) break;
        }
        return v;
      };
      let top = -Infinity, choice = [];
      for (const c of ORDER) {
        if (!four.open(s, c)) continue;
        const v = search(four.play(s, c), depth - 1, -Infinity, Infinity);
        if (v > top) { top = v; choice = [c]; } else if (v === top) choice.push(c);
      }
      return choice.length ? pick(choice, rnd) : -1;
    },
  };

  // ---------- Words (guess the five-letter word) ----------
  // Everyday words, chosen for this app. Any five letters are accepted as a guess.
  const WORDS = ('apple brave cabin dance eagle faith giant habit image juice karma lemon magic noble ocean paint quiet river sugar table ultra vivid water youth zebra ' +
    'about above actor adapt after again agree alarm album alert alive allow alone along alter amber angle angry ankle apron arena argue arise armor aroma arrow aside asset audio avoid award aware ' +
    'bacon badge baker basic beach beard beast begin being bench berry birth black blade blame blank blast blend bless blind block bloom board boast bonus boost booth brain brand bread break brick ' +
    'bride brief bring broad brook brown brush build bunch burst cable camel candy canoe cargo carry catch cause chain chair chalk charm chart chase cheap check cheek cheer chess chest chief child ' +
    'chill choir civic claim class clean clear clerk click cliff climb clock close cloth cloud coach coast coral couch count court cover craft crane crash cream crisp crowd crown crust cubic curve ' +
    'daily dairy daisy debut decay delay depth diary dizzy dough draft drama dream dress drift drink drive eager early earth eight elbow elder empty enjoy enter equal error essay event every exact ' +
    'extra fable fancy feast fence ferry fever fiber field fifty final flame flash fleet flock floor flour fluid flute focus force forge forum frame fresh front frost fruit funny gauge ghost given ' +
    'glass globe glory glove grace grain grand grape graph grass great green greet grill group guard guess guest guide habit happy harsh heart heavy hedge hello hinge hobby honey honor horse hotel ' +
    'house human humor ideal igloo index inner input irony ivory jelly jewel joint jolly judge kayak kneel knife knock label lance large laser later laugh layer learn lease leave level light lilac ' +
    'linen liver lodge logic loose lucky lunar lunch lyric maple march marsh match mayor medal melon mercy merit metal meter mimic minor model money month moose moral motor mouse mouth movie music ' +
    'naive nerve never night ninja noise north novel nurse nylon oasis offer often olive onion opera orbit order organ other otter outer owner oxide paddle panel paper party pasta patch peace pearl ' +
    'pedal penny perch phase phone photo piano piece pilot pixel pizza place plain plane plant plate plaza point polar porch pouch power press price pride prime print prize proof proud pulse ' +
    'punch puppy quack queen quest quick quilt quota radar radio raise rally ranch range rapid raven reach ready realm relax relay reply rider ridge right rival roast robot rocky rough round route ' +
    'royal rugby ruler rural salad salon sauce scale scarf scene scent scone scout screw scrub sense serve seven shade shake shape share shark sharp sheep shelf shell shift shine shirt shore short ' +
    'shout sight silky skate skill skirt slate sleep slice slide slope smart smile smoke snack snake solar solid sound south space spare spark speak spell spend spice spine split spoon sport spray ' +
    'squad stack staff stage stair stamp stand start steam steel stick still stone stool storm story stove straw strip study style sunny super surge sweet swift swing sword syrup ' +
    'taste teach thank theme thick thing think thumb tiger toast token topic torch total touch tower track trade trail train treat trend trial tribe trick truck trunk trust truth tulip tutor ' +
    'uncle under union unity upper urban usual valid value valve vapor vault video vigor vinyl viola visit vital vocal voice wagon waste watch wheat wheel whale where while whole width witty woman ' +
    'world worth wrist write yacht yeast yield young zesty').split(' ').filter((w) => /^[a-z]{5}$/.test(w));
  const words = {
    WORDS: [...new Set(WORDS)],
    TRIES: 6,
    start(rnd) { return { answer: pick(words.WORDS, rnd), guesses: [], marks: [], done: false, won: false }; },
    // 'hit' right letter right place, 'near' in the word elsewhere, 'miss' not (or no more of it)
    mark(guess, answer) {
      const g = guess.toLowerCase().split(''), a = answer.split('');
      const out = Array(5).fill('miss'), left = {};
      for (let i = 0; i < 5; i++) if (g[i] === a[i]) out[i] = 'hit'; else left[a[i]] = (left[a[i]] || 0) + 1;
      for (let i = 0; i < 5; i++) if (out[i] !== 'hit' && left[g[i]]) { out[i] = 'near'; left[g[i]]--; }
      return out;
    },
    guess(s, word) {
      const w = String(word || '').toLowerCase();
      if (s.done || !/^[a-z]{5}$/.test(w)) return s;
      const marks = words.mark(w, s.answer);
      const won = marks.every((m) => m === 'hit');
      const guesses = [...s.guesses, w];
      return { ...s, guesses, marks: [...s.marks, marks], won, done: won || guesses.length >= words.TRIES };
    },
    // the best mark each letter has had, for the keyboard
    keys(s) {
      const rank = { miss: 1, near: 2, hit: 3 }, out = {};
      s.guesses.forEach((g, n) => g.split('').forEach((ch, i) => { const m = s.marks[n][i]; if (!out[ch] || rank[m] > rank[out[ch]]) out[ch] = m; }));
      return out;
    },
  };

  // ---------- Spot it (find the tile that is slightly different) ----------
  // A round: { n (tiles a side), hue, light, diff (lightness difference, %), odd (index) }.
  // Each level has more tiles and a smaller difference.
  const spot = {
    round(level, rnd) {
      const n = Math.min(8, 2 + Math.floor((level + 1) / 2));
      const diff = Math.max(3, 24 - level * 1.5);
      const light = 35 + Math.floor(rnd() * 25);
      return { level, n, hue: Math.floor(rnd() * 360), light, diff, odd: Math.floor(rnd() * n * n) };
    },
    // CSS colours for the usual tile and the odd one (lighter, or darker when already light)
    colours(r) {
      const odd = r.light + r.diff <= 90 ? r.light + r.diff : r.light - r.diff;
      return { base: `hsl(${r.hue} 60% ${r.light}%)`, odd: `hsl(${r.hue} 60% ${odd}%)` };
    },
  };

  const api = { sudoku, blocks, four, words, spot };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Games2 = api;
})(typeof self !== 'undefined' ? self : this);
