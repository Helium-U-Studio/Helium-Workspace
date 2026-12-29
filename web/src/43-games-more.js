  // ---------- the second set of games: Sudoku, Blocks, Four in a row, Words, Spot it ----------
  // Rules are in games2.js. Each is a pane of the Games card, built once with it. Results are kept
  // in settings.games (sudokuBest, blocksBest, four, words, spotBest). Four in a row's reply waits on one timeout.
  const gy = { su: null, suPick: -1, suNotes: false, suAt: 0, suEnd: 0, suTimer: 0, bl: null, blTimer: false, blRun: false, blAt: 0, fo: null, foTimer: 0, wo: null, woTyped: '', sp: null, spLives: 0 };
  const FOUR_THINK_MS = 250;
  const SPOT_LIVES = 3;
  const WORD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const pane = (id) => { const p = el('div', 'g-pane'); p.dataset.game = id; return p; };
  /** Lets something come to its place from `from` (a transform). */
  const glideIn = (n, from, ms, easing = 'cubic-bezier(.2,.8,.2,1)') => { if (n && !calmMotion() && n.animate) n.animate([{ transform: from }, { transform: 'none' }], { duration: ms, easing }); };
  const fresh = (fn) => { const b = el('button', 'btn ghost wg-mini', 'New game'); b.onclick = fn; return b; };

  // ---- Sudoku ----
  const SU_UNDO = 200; // steps kept for Undo
  const SU_SAYS = { easy: 'Plenty of numbers to start from', medium: 'Fewer numbers, one step at a time', hard: 'Few numbers, still one step at a time', expert: 'Needs pairs and triples: use the notes', master: 'Needs patterns over several rows, such as an X-wing', extreme: 'Needs long chains of thought. Take your time' };
  const suName = (l) => l[0].toUpperCase() + l.slice(1);
  function suNew(p, level) {
    clearInterval(gy.suTimer);
    gy.su = { ...Games2.sudoku.make(level, Math.random), board: null, notes: Array(81).fill(0), undo: [] };
    gy.su.board = [...gy.su.puzzle];
    gy.suPick = gy.su.puzzle.findIndex((v) => !v);
    gy.suAt = Date.now(); gy.suEnd = 0; if (level === 'extreme') nar('extreme');
    gy.suTimer = setInterval(() => { if (!p.isConnected || gy.suEnd) { clearInterval(gy.suTimer); return; } suClock(p); }, 1000);
    suPaint(p);
  }
  function suClock(p) {
    const s = gy.su, secs = Math.floor(((gy.suEnd || Date.now()) - gy.suAt) / 1000);
    p.querySelector('.su-note').textContent = gy.suEnd ? `Solved in ${fmtSw(secs * 1000, false)}!` : `${fmtSw(secs * 1000, false)}${Games2.sudoku.clashes(s.board).size ? ' · clashes in red' : ''}`;
  }
  function suPaint(p) {
    const s = gy.su, clash = Games2.sudoku.clashes(s.board);
    const pickedV = gy.suPick >= 0 ? s.board[gy.suPick] : 0;
    p.querySelectorAll('.su-cell').forEach((b, i) => {
      const given = !!s.puzzle[i];
      const notes = s.board[i] ? 0 : s.notes[i];
      if (notes) { const n = el('span', 'su-notes'); for (let v = 1; v <= 9; v++) n.append(el('i', pickedV === v ? 'same' : '', notes & (1 << (v - 1)) ? String(v) : '')); b.replaceChildren(n); } else b.textContent = s.board[i] ? String(s.board[i]) : '';
      b.className = 'su-cell' + (given ? ' given' : '') + (i === gy.suPick ? ' pick' : '') + (clash.has(i) ? ' clash' : '') + (pickedV && s.board[i] === pickedV ? ' same' : '');
      b.setAttribute('aria-label', `row ${Math.floor(i / 9) + 1}, column ${(i % 9) + 1}: ${s.board[i] || (notes ? `notes ${[1, 2, 3, 4, 5, 6, 7, 8, 9].filter((v) => notes & (1 << (v - 1))).join(' ')}` : 'empty')}${given ? ', given' : ''}`);
      b.tabIndex = i === gy.suPick ? 0 : -1;
    });
    const best = (gBest().sudokuBest || {})[s.level];
    p.querySelector('.su-best').textContent = best ? `Best ${fmtSw(best * 1000, false)}` : '';
    p.querySelector('.su-says').textContent = SU_SAYS[s.level];
    p.querySelector('.su-pen').setAttribute('aria-pressed', String(gy.suNotes)); p.querySelector('.su-back').disabled = !s.undo.length || !!gy.suEnd;
    suClock(p);
  }
  const suKeep = (s) => { s.undo.push([[...s.board], [...s.notes]]); if (s.undo.length > SU_UNDO) s.undo.shift(); };
  function suUndo(p) { const s = gy.su, was = !gy.suEnd && s.undo.pop(); if (was) { [s.board, s.notes] = was; suPaint(p); } }
  function suPen(p) { gy.suNotes = !gy.suNotes; suPaint(p); }
  // every number that still fits, in every empty cell
  function suAllNotes(p) {
    const s = gy.su; if (gy.suEnd) return;
    suKeep(s); s.notes = s.board.map((x, i) => (x ? 0 : [1, 2, 3, 4, 5, 6, 7, 8, 9].reduce((m, v) => m | (Games2.sudoku.fits(s.board, i, v) ? 1 << (v - 1) : 0), 0))); suPaint(p);
  }
  function suPut(p, v) {
    const s = gy.su, i = gy.suPick;
    if (i < 0 || s.puzzle[i] || gy.suEnd) return;
    if (gy.suNotes && v) { if (s.board[i]) return; suKeep(s); s.notes[i] ^= 1 << (v - 1); return suPaint(p); }
    if (!v && !s.board[i] && !s.notes[i]) return;
    suKeep(s);
    if (!v && !s.board[i]) s.notes[i] = 0;
    s.board[i] = v;
    if (v) for (const j of Games2.sudoku.seen(i)) s.notes[j] &= ~(1 << (v - 1)); // it cannot stand in what this cell sees
    if (Games2.sudoku.solved(s.board)) {
      gy.suEnd = Date.now();
      clearInterval(gy.suTimer);
      const secs = Math.max(1, Math.round((gy.suEnd - gy.suAt) / 1000)), g = gBest();
      g.sudokuBest = g.sudokuBest && typeof g.sudokuBest === 'object' ? g.sudokuBest : {};
      if (!g.sudokuBest[s.level] || secs < g.sudokuBest[s.level]) { g.sudokuBest[s.level] = secs; gSave(); }
      petReact('Solved!'); nar('solved');
    }
    suPaint(p);
  }
  function sudokuPane() {
    const p = pane('sudoku');
    const top = el('div', 'g-top');
    const lvl = el('select', 'lib-sort su-level');
    lvl.setAttribute('aria-label', 'Level');
    for (const l of Games2.sudoku.LEVELS) { const o = new Option(suName(l), l); o.title = SU_SAYS[l]; lvl.append(o); }
    lvl.value = Games2.sudoku.LEVELS.includes(gBest().sudokuLevel) ? gBest().sudokuLevel : 'easy';
    lvl.onchange = () => { gBest().sudokuLevel = lvl.value; gSave(); suNew(p, lvl.value); };
    top.append(el('span', 'set-hint su-says'), lvl);
    const grid = el('div', 'su-grid');
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-label', 'Sudoku');
    for (let i = 0; i < 81; i++) {
      const b = el('button', 'su-cell');
      b.type = 'button';
      b.onclick = () => { gy.suPick = i; suPaint(p); b.focus(); };
      grid.append(b);
    }
    grid.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[e.key];
      if (mv) { e.preventDefault(); e.stopPropagation(); const n = gy.suPick + mv; if (n >= 0 && n < 81 && !(Math.abs(mv) === 1 && Math.floor(n / 9) !== Math.floor(gy.suPick / 9))) gy.suPick = n; suPaint(p); grid.children[gy.suPick].focus(); return; }
      if (/^[1-9]$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); return suPut(p, Number(e.key)); }
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { e.preventDefault(); e.stopPropagation(); return suPut(p, 0); }
      if (e.key.toLowerCase() === 'n') { e.preventDefault(); e.stopPropagation(); return suPen(p); }
      if (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'u') { e.preventDefault(); e.stopPropagation(); return suUndo(p); }
    });
    const pad = el('div', 'su-pad');
    for (let v = 1; v <= 10; v++) {
      const b = el('button', 'btn ghost wg-mini', v === 10 ? '✕' : String(v));
      b.setAttribute('aria-label', v === 10 ? 'Clear the cell' : `Put ${v}`);
      b.onclick = () => suPut(p, v === 10 ? 0 : v);
      pad.append(b);
    }
    const tools = el('div', 'su-pad su-tools'), tool = (label, cls, tip, fn) => { const b = el('button', `btn ghost wg-mini ${cls}`, label); b.type = 'button'; b.title = tip; b.onclick = fn; tools.append(b); return b; };
    tool('✎ Notes', 'su-pen', 'Write small numbers that could stand in a cell (N)', () => suPen(p)); tool('Fill notes', 'su-all', 'Every number that still fits, in every empty cell', () => suAllNotes(p)); tool('↶ Undo', 'su-back', 'Take back the last step (Z)', () => suUndo(p));
    const foot = el('div', 'fg-foot');
    foot.append(el('span', 'set-hint su-note'), el('span', 'set-hint su-best'), fresh(() => suNew(p, lvl.value)));
    p.append(top, grid, pad, tools, foot);
    return p;
  }

  // Blocks is in 43b-arcade.js since 3.8

  // ---- Four in a row ----
  // Against the computer (easy or good), or two people taking turns at one board (3.7.0)
  const foTwo = () => gBest().fourLevel === 'two';
  function foScore() { const g = gBest(), k = foTwo() ? 'four2' : 'four'; g[k] = g[k] && typeof g[k] === 'object' ? g[k] : { w: 0, l: 0, d: 0 }; return g[k]; }
  function foPaint(p) {
    const s = gy.fo, two = foTwo(), wins = new Set(s.win ? s.win.cells : []);
    p.dataset.turn = s.win ? '' : String(s.turn);
    p.querySelectorAll('.fo-cell').forEach((c, i) => { c.className = 'fo-cell' + (s.b[i] ? ` p${s.b[i]}` : '') + (wins.has(i) ? ' win' : '') + (i === s.last ? ' last' : ''); });
    if (s.last >= 0 && gy.foShown !== s.last && s.b[s.last]) glideIn(p.querySelectorAll('.fo-cell')[s.last], `translateY(${-(Math.floor(s.last / 7) + 1) * 112}%)`, 150 + Math.floor(s.last / 7) * 55, 'cubic-bezier(.5,0,.9,.6)'); // it falls (3.8)
    gy.foShown = s.last;
    p.querySelectorAll('.fo-col').forEach((b, c) => { b.disabled = !Games2.four.open(s, c) || (s.turn !== 1 && !two); });
    const sc = foScore();
    p.querySelector('.fo-note').textContent = two ? (s.win ? (s.win.who ? `${s.win.who === 1 ? 'Yellow' : 'Red'} wins!` : 'A draw.') : `${s.turn === 1 ? 'Yellow' : 'Red'} to play`) : s.win ? (s.win.who === 1 ? 'You win!' : s.win.who === 2 ? 'The computer wins.' : 'A draw.') : s.turn === 1 ? 'Your turn (you are yellow): click a column or press 1–7' : 'Thinking…';
    p.querySelector('.fo-best').textContent = two ? `Yellow ${sc.w} · Red ${sc.l} · Draws ${sc.d}` : `You ${sc.w} · Computer ${sc.l} · Draws ${sc.d}`;
  }
  function foEnd(p) {
    const s = gy.fo;
    if (!s.win) return;
    const sc = foScore();
    if (s.win.who === 1) { sc.w++; if (!foTwo()) petReact('Four in a row!'); } else if (s.win.who === 2) sc.l++; else sc.d++;
    gSave();
  }
  function foPlay(p, c) {
    const s = gy.fo;
    if ((s.turn !== 1 && !foTwo()) || !Games2.four.open(s, c)) return;
    gy.fo = Games2.four.play(s, c);
    foEnd(p);
    foPaint(p);
    if (!gy.fo.win && !foTwo()) foReply(p);
  }
  function foReply(p) {
    clearTimeout(gy.foTimer);
    gy.foTimer = setTimeout(() => {
      gy.foTimer = 0;
      if (!gy.fo || gy.fo.win || gy.fo.turn !== 2 || foTwo()) return;
      gy.fo = Games2.four.play(gy.fo, Games2.four.best(gy.fo, gBest().fourLevel === 'easy' ? 2 : 5, Math.random));
      foEnd(p);
      if (p.isConnected) foPaint(p);
    }, FOUR_THINK_MS);
  }
  function foNew(p) {
    clearTimeout(gy.foTimer); gy.foTimer = 0;
    const g = gBest();
    g.fourFirst = g.fourFirst === 2 ? 1 : 2; // who starts takes turns
    gy.fo = Games2.four.start(g.fourFirst);
    gSave();
    foPaint(p);
    if (gy.fo.turn === 2 && !foTwo()) foReply(p);
  }
  function fourPane() {
    const p = pane('four'), top = el('div', 'g-top'), level = el('select', 'input wg-mini g-level');
    level.setAttribute('aria-label', 'Who plays');
    for (const [v, t] of [['good', 'Computer: good'], ['easy', 'Computer: easy'], ['two', 'Two players']]) { const o = el('option', null, t); o.value = v; level.append(o); }
    level.value = ['easy', 'two'].includes(gBest().fourLevel) ? gBest().fourLevel : 'good';
    level.onchange = () => { gBest().fourLevel = level.value; gSave(); foNew(p); };
    top.append(el('span', 'set-hint fo-note'), level);
    const cols = el('div', 'fo-cols');
    for (let c = 0; c < 7; c++) {
      const b = el('button', 'fo-col', '▼');
      b.type = 'button';
      b.setAttribute('aria-label', `Drop in column ${c + 1}`);
      b.onclick = () => foPlay(p, c);
      cols.append(b);
    }
    const grid = el('div', 'fo-grid');
    grid.tabIndex = 0;
    grid.setAttribute('aria-label', 'Four in a row. Press 1 to 7 to drop in a column');
    for (let i = 0; i < 42; i++) { const c = el('div', 'fo-cell'); c.onclick = () => foPlay(p, i % 7); grid.append(c); }
    p.addEventListener('keydown', (e) => { if (/^[1-7]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); foPlay(p, Number(e.key) - 1); } });
    const foot = el('div', 'fg-foot');
    foot.append(el('span', 'set-hint fo-best'), fresh(() => foNew(p)));
    p.append(top, cols, grid, foot);
    gy.fo = Games2.four.start(1);
    foPaint(p);
    return p;
  }

  // ---- Words ----
  function woStats() { const g = gBest(); g.words = g.words && typeof g.words === 'object' ? g.words : { played: 0, won: 0, streak: 0, best: 0 }; return g.words; }
  function woPaint(p) {
    const s = gy.wo, keys = Games2.words.keys(s);
    p.querySelectorAll('.wo-row').forEach((row, r) => {
      const word = r < s.guesses.length ? s.guesses[r] : r === s.guesses.length && !s.done ? gy.woTyped : '';
      [...row.children].forEach((c, i) => {
        c.textContent = (word[i] || '').toUpperCase();
        c.className = 'wo-tile' + (r < s.guesses.length ? ` ${s.marks[r][i]}` : word[i] ? ' typed' : '');
      });
      row.setAttribute('aria-label', r < s.guesses.length ? `${s.guesses[r]}: ${s.marks[r].join(', ')}` : '');
    });
    p.querySelectorAll('.wo-key').forEach((k) => { const m = keys[k.dataset.k]; k.className = 'wo-key' + (m ? ` ${m}` : '') + (k.dataset.k.length > 1 ? ' wide' : ''); });
    const st = woStats();
    p.querySelector('.wo-note').textContent = s.won ? `Got it in ${s.guesses.length}!` : s.done ? `It was ${s.answer.toUpperCase()}.` : 'Type a five-letter word and press Enter';
    p.querySelector('.wo-best').textContent = `Won ${st.won} of ${st.played} · streak ${st.streak} (best ${st.best})`;
  }
  function woKey(p, k) {
    const s = gy.wo;
    if (s.done) return;
    if (k === 'enter') {
      if (gy.woTyped.length < 5) return toast('Five letters, please.');
      gy.wo = Games2.words.guess(s, gy.woTyped);
      gy.woTyped = '';
      if (gy.wo.done) {
        const st = woStats();
        st.played++;
        if (gy.wo.won) { st.won++; st.streak++; st.best = Math.max(st.best, st.streak); petReact('Wordsmith!'); } else st.streak = 0;
        gSave();
      }
    } else if (k === 'back') gy.woTyped = gy.woTyped.slice(0, -1);
    else if (/^[a-z]$/.test(k) && gy.woTyped.length < 5) gy.woTyped += k;
    woPaint(p);
  }
  function wordsPane() {
    const p = pane('words');
    p.tabIndex = 0;
    p.setAttribute('aria-label', 'Words. Type letters, Enter to guess, Backspace to delete');
    const grid = el('div', 'wo-grid');
    for (let r = 0; r < Games2.words.TRIES; r++) { const row = el('div', 'wo-row'); for (let i = 0; i < 5; i++) row.append(el('div', 'wo-tile')); grid.append(row); }
    const kb = el('div', 'wo-kb');
    WORD_ROWS.forEach((letters, n) => {
      const row = el('div', 'wo-kbrow');
      if (n === 2) { const b = el('button', 'wo-key wide', 'Enter'); b.dataset.k = 'enter'; row.append(b); }
      for (const ch of letters) { const b = el('button', 'wo-key', ch.toUpperCase()); b.dataset.k = ch; row.append(b); }
      if (n === 2) { const b = el('button', 'wo-key wide', '⌫'); b.dataset.k = 'back'; b.setAttribute('aria-label', 'Delete a letter'); row.append(b); }
      kb.append(row);
    });
    kb.onclick = (e) => { const b = e.target.closest('.wo-key'); if (b) { b.type = 'button'; woKey(p, b.dataset.k); } };
    p.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key === 'Enter' ? 'enter' : e.key === 'Backspace' ? 'back' : /^[a-zA-Z]$/.test(e.key) ? e.key.toLowerCase() : '';
      if (!k) return;
      e.preventDefault(); e.stopPropagation();
      woKey(p, k);
    });
    const foot = el('div', 'fg-foot');
    foot.append(el('span', 'set-hint wo-note'), el('span', 'set-hint wo-best'), fresh(() => { gy.wo = Games2.words.start(Math.random); gy.woTyped = ''; woPaint(p); p.focus(); }));
    p.append(grid, kb, foot);
    gy.wo = Games2.words.start(Math.random);
    woPaint(p);
    return p;
  }

  // ---- Spot it ----
  function spNew(p, level = 0) {
    if (level === 0) gy.spLives = SPOT_LIVES;
    gy.sp = Games2.spot.round(level, Math.random);
    spPaint(p);
  }
  function spPaint(p) {
    const r = gy.sp, col = Games2.spot.colours(r), grid = p.querySelector('.sp-grid');
    grid.style.gridTemplateColumns = `repeat(${r.n}, 1fr)`;
    const tiles = [];
    for (let i = 0; i < r.n * r.n; i++) {
      const b = el('button', 'sp-tile');
      b.type = 'button';
      b.style.background = i === r.odd ? col.odd : col.base;
      b.setAttribute('aria-label', `tile ${i + 1}`);
      b.onclick = () => spPick(p, i);
      tiles.push(b);
    }
    grid.replaceChildren(...tiles);
    const best = gBest().spotBest || 0;
    p.querySelector('.sp-note').textContent = gy.spLives ? `Level ${r.level + 1} · ${'♥'.repeat(gy.spLives)}` : `Game over at level ${r.level + 1}. Press New game.`;
    p.querySelector('.sp-best').textContent = best ? `Best level ${best}` : 'Find the tile that is a little different';
  }
  function spPick(p, i) {
    if (!gy.spLives) return;
    const r = gy.sp;
    if (i === r.odd) {
      const g = gBest();
      if (r.level + 1 > (g.spotBest || 0)) { g.spotBest = r.level + 1; gSave(); }
      return spNew(p, r.level + 1);
    }
    gy.spLives--;
    spPaint(p);
    if (!gy.spLives) {
      // show where it was
      const odd = p.querySelectorAll('.sp-tile')[r.odd];
      if (odd) odd.classList.add('was');
      petReact('So close!');
    }
  }
  function spotPane() {
    const p = pane('spot');
    const grid = el('div', 'sp-grid');
    grid.setAttribute('aria-label', 'Spot it: one tile is slightly lighter or darker than the rest');
    const foot = el('div', 'fg-foot');
    foot.append(el('span', 'set-hint sp-note'), el('span', 'set-hint sp-best'), fresh(() => spNew(p, 0)));
    p.append(grid, foot);
    spNew(p, 0);
    return p;
  }

  // all five, for the Games card; the Sudoku puzzle is made when its tab is first opened
  function morePanes() {
    const su = sudokuPane();
    return [su, blocksPane(), fourPane(), wordsPane(), spotPane()];
  }
  // called when the Games card changes tab
  function moreTabShown(card, tab) {
    if (tab === 'sudoku' && !gy.su) { const p = card.querySelector('.g-pane[data-game="sudoku"]'); if (p) suNew(p, gBest().sudokuLevel || 'easy'); }
  }
  window.heliumDiagnostics.games2 = () => ({ su: gy.su && { level: gy.su.level, empty: gy.su.board.filter((v) => !v).length, pick: gy.suPick, solved: !!gy.suEnd }, bl: gy.bl && { score: gy.bl.score, lines: gy.bl.lines, over: gy.bl.over, run: gy.blRun, timer: !!gy.blTimer }, fo: gy.fo && { moves: gy.fo.moves, turn: gy.fo.turn, win: gy.fo.win && gy.fo.win.who }, wo: gy.wo && { guesses: gy.wo.guesses.length, done: gy.wo.done, won: gy.wo.won }, sp: gy.sp && { level: gy.sp.level, lives: gy.spLives } });
  window.heliumDiagnostics.games2Test = (patch) => { if (patch.suFill && gy.su) { gy.su.board = gy.su.solution.map((v, i) => (i === gy.suPick && !gy.su.puzzle[i] ? 0 : v)); return gy.su.solution[gy.suPick]; } if (patch.wordAnswer && gy.wo) gy.wo = { ...gy.wo, answer: patch.wordAnswer }; if (patch.spotOdd != null && gy.sp) return gy.sp.odd; return null; };
