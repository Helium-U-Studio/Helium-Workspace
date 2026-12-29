  // ---------- more games for the Games card: Minesweeper, Snake, Pairs ----------
  // Rules are in games.js. Each game is one pane, built once with the card. Best results are
  // kept in settings.games.
  const PAIRS_SYMBOLS = ['🍓', '🐙', '🌙', '🌵', '🎲', '🐝', '🍄', '⭐'];
  const PAIRS_FLIP_MS = 900; // a wrong pair stays face up this long
  const gx = { mines: null, minesAt: 0, minesTimer: 0, snake: null, snakeTimer: false, snakeRun: false, snakeTurns: [], snakeAt: 0, pairs: null, pairsTimer: 0 };
  // Games are no part of undo: a move needs no picture of all your data for it, and the file can wait a moment (3.8.2)
  const gSave = () => save({ place: true });
  const gBest = () => gameState(); // the same settings.games object 2048 uses

  // ---- Minesweeper ----
  function minesPaint(pane) {
    const s = gx.mines;
    pane.querySelectorAll('.m-cell').forEach((b, i) => {
      const open = s.open[i], mine = s.mines[i] && (open || s.over);
      b.className = 'm-cell' + (open ? ' open' : '') + (mine ? ' mine' : '') + (s.flag[i] && !open ? ' flag' : '');
      const n = open && !s.mines[i] ? Games.mines.near(s, i) : 0;
      b.textContent = mine ? '✹' : s.flag[i] && !open ? '⚑' : n ? String(n) : '';
      b.dataset.n = String(n);
      b.setAttribute('aria-label', open ? (s.mines[i] ? 'mine' : n ? `${n} mines near` : 'empty') : s.flag[i] ? 'flagged' : 'hidden');
    });
    const secs = gx.minesAt ? Math.floor(((s.over || s.won ? gx.minesEnd : Date.now()) - gx.minesAt) / 1000) : 0;
    const best = gBest().minesBest;
    pane.querySelector('.m-note').textContent = s.over ? 'Boom. Press New game.' : s.won ? `Cleared in ${secs} s!` : `⚑ ${Games.mines.flagsLeft(s)} · ${secs} s`;
    pane.querySelector('.m-best').textContent = best ? `Best ${best} s` : 'Right-click or F to flag';
  }
  function minesNew(pane) {
    clearInterval(gx.minesTimer);
    gx.mines = Games.mines.start(9, 9, 10);
    gx.minesAt = 0;
    minesPaint(pane);
  }
  function minesPane() {
    const pane = el('div', 'g-pane');
    pane.dataset.game = 'mines';
    const grid = el('div', 'm-grid');
    const act = (i, flag) => {
      const s = gx.mines;
      if (s.over || s.won) return;
      gx.mines = flag ? Games.mines.toggleFlag(s, i) : Games.mines.reveal(s, i, Math.random);
      if (!flag && !gx.minesAt) { gx.minesAt = Date.now(); clearInterval(gx.minesTimer); gx.minesTimer = setInterval(() => { if (!grid.isConnected || gx.mines.over || gx.mines.won) { clearInterval(gx.minesTimer); return; } minesPaint(pane); }, 1000); }
      if (gx.mines.over || gx.mines.won) {
        gx.minesEnd = Date.now();
        clearInterval(gx.minesTimer);
        if (gx.mines.won) { const secs = Math.max(1, Math.round((gx.minesEnd - gx.minesAt) / 1000)), g = gBest(); if (!g.minesBest || secs < g.minesBest) { g.minesBest = secs; gSave(); } petReact('Cleared!'); }
      }
      minesPaint(pane);
    };
    for (let i = 0; i < 81; i++) {
      const b = el('button', 'm-cell');
      b.type = 'button';
      b.onclick = () => act(i, false);
      b.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); act(i, true); };
      b.onkeydown = (e) => { if (e.key === 'f' || e.key === 'F') { e.preventDefault(); act(i, true); } };
      grid.append(b);
    }
    const foot = el('div', 'fg-foot');
    const fresh = el('button', 'btn ghost wg-mini', 'New game');
    fresh.onclick = () => minesNew(pane);
    foot.append(el('span', 'set-hint m-note'), el('span', 'set-hint m-best'), fresh);
    pane.append(grid, foot);
    minesNew(pane);
    return pane;
  }

  // Snake is in 43b-arcade.js since 3.8

  // ---- Pairs (memory) ----
  function pairsPaint(pane) {
    const s = gx.pairs;
    pane.querySelectorAll('.p-card').forEach((b, i) => {
      const face = s.up[i] || s.done[i];
      b.className = 'p-card' + (face ? ' up' : '') + (s.done[i] ? ' done' : '');
      const text = face ? s.cards[i] : ''; if (b.textContent !== text && b.dataset.seen) glideIn(b, 'perspective(300px) rotateY(90deg)', 200); b.dataset.seen = '1'; b.textContent = text;
      b.setAttribute('aria-label', face ? `card ${s.cards[i]}` : 'face down');
    });
    const best = gBest().pairsBest;
    pane.querySelector('.p-note').textContent = Games.memory.won(s) ? `All pairs in ${s.moves} moves!` : `Moves ${s.moves}`;
    pane.querySelector('.p-best').textContent = best ? `Best ${best} moves` : '';
  }
  function pairsNew(pane) {
    clearTimeout(gx.pairsTimer);
    gx.pairs = Games.memory.start(PAIRS_SYMBOLS, Math.random);
    pairsPaint(pane);
  }
  function pairsPane() {
    const pane = el('div', 'g-pane');
    pane.dataset.game = 'pairs';
    const grid = el('div', 'p-grid');
    for (let i = 0; i < PAIRS_SYMBOLS.length * 2; i++) {
      const b = el('button', 'p-card');
      b.type = 'button';
      b.onclick = () => {
        clearTimeout(gx.pairsTimer);
        gx.pairs = Games.memory.pick(gx.pairs, i);
        if (gx.pairs.shown.length === 2) gx.pairsTimer = setTimeout(() => { gx.pairs = Games.memory.hide(gx.pairs); if (pane.isConnected) pairsPaint(pane); }, PAIRS_FLIP_MS);
        if (Games.memory.won(gx.pairs)) { const g = gBest(); if (!g.pairsBest || gx.pairs.moves < g.pairsBest) { g.pairsBest = gx.pairs.moves; gSave(); } petReact('Perfect memory!'); }
        pairsPaint(pane);
      };
      grid.append(b);
    }
    const foot = el('div', 'fg-foot');
    const fresh = el('button', 'btn ghost wg-mini', 'New game');
    fresh.onclick = () => pairsNew(pane);
    foot.append(el('span', 'set-hint p-note'), el('span', 'set-hint p-best'), fresh);
    pane.append(grid, foot);
    pairsNew(pane);
    return pane;
  }

  // ---- the tabs across the Games card ----
  // twenty-three games in four groups (2.7; Chess 3.0.1; seven more in 3.8): a row of groups, then the games of the group shown
  const GAME_TABS = [['2048', '2048', 'puzzles'], ['mines', 'Mines', 'puzzles'], ['sudoku', 'Sudoku', 'puzzles'], ['words', 'Words', 'puzzles'], ['pairs', 'Pairs', 'puzzles'], ['picture', 'Picture logic', 'puzzles'], ['spot', 'Spot it', 'puzzles'], ['quiz', 'Quiz', 'puzzles'],
    ['xo', 'Tic-tac-toe', 'board'], ['four', 'Four in a row', 'board'], ['chess', 'Chess', 'board'], ['draughts', 'Draughts', 'board'], ['reversi', 'Reversi', 'board'], ['dice', 'Dice', 'board'],
    ['sol', 'Solitaire', 'cards'], ['snap', 'Snap', 'cards'], ['hearts', 'Hearts', 'cards'],
    ['snake', 'Snake', 'arcade'], ['blocks', 'Blocks', 'arcade'], ['bricks', 'Bricks', 'arcade'], ['rocks', 'Rocks', 'arcade'], ['rally', 'Rally', 'arcade'], ['climb', 'Climb', 'arcade']];
  const GAME_GROUPS = [['puzzles', 'Puzzles'], ['board', 'Board'], ['cards', 'Cards'], ['arcade', 'Arcade']];
  const gameGroup = (tab) => (GAME_TABS.find(([id]) => id === tab) || GAME_TABS[0])[2];
  function gamesShow(card, tab) {
    const g = gameState();
    g.tab = GAME_TABS.some(([id]) => id === tab) ? tab : '2048';
    const group = gameGroup(g.tab);
    g.lastIn = g.lastIn && typeof g.lastIn === 'object' ? g.lastIn : {};
    g.lastIn[group] = g.tab;
    card.querySelectorAll('.g-group').forEach((b) => { b.classList.toggle('on', b.dataset.group === group); b.setAttribute('aria-pressed', String(b.dataset.group === group)); });
    card.querySelectorAll('.g-tab').forEach((b) => { b.hidden = gameGroup(b.dataset.game) !== group; b.classList.toggle('on', b.dataset.game === g.tab); b.setAttribute('aria-selected', b.dataset.game === g.tab ? 'true' : 'false'); });
    card.querySelectorAll('.g-pane').forEach((p) => { p.hidden = p.dataset.game !== g.tab; });
    arcadeShown(g.tab);
    boardsShown(card, g.tab);
    moreTabShown(card, g.tab);
    cardsTabShown(card, g.tab);
    chessTabShown(card, g.tab);
    gameFit();
  }
  function gamesTabs(card) {
    const wrap = el('div', 'g-nav');
    const groups = el('div', 'g-groups');
    for (const [id, label] of GAME_GROUPS) {
      const b = el('button', 'g-group', label);
      b.type = 'button';
      b.dataset.group = id;
      b.onclick = () => { const g = gameState(); const last = g.lastIn && g.lastIn[id]; gamesShow(card, last && gameGroup(last) === id ? last : GAME_TABS.find((t) => t[2] === id)[0]); gSave(); };
      groups.append(b);
    }
    const tabs = el('div', 'fg-tabs');
    tabs.setAttribute('role', 'tablist');
    wrap.append(groups, tabs);
    for (const [id, label] of GAME_TABS) {
      const b = el('button', 'fg-tab g-tab', label);
      b.type = 'button';
      b.dataset.game = id;
      b.setAttribute('role', 'tab');
      b.onclick = () => { gamesShow(card, id); gSave(); };
      tabs.append(b);
    }
    return wrap;
  }
  window.heliumDiagnostics.games = () => ({ tab: gameState().tab, snake: gx.snake && { ...gx.snake, body: [...gx.snake.body] }, snakeRun: gx.snakeRun, snakeTimer: gx.snakeRun && gx.snakeTimer, mines: gx.mines && { over: gx.mines.over, won: gx.mines.won, open: gx.mines.open.filter(Boolean).length, flags: gx.mines.flag.filter(Boolean).length }, pairs: gx.pairs && { moves: gx.pairs.moves, done: gx.pairs.done.filter(Boolean).length, up: gx.pairs.up.filter(Boolean).length } });
  window.heliumDiagnostics.gamesTest = (patch) => { if (patch.snake) gx.snake = { ...gx.snake, ...patch.snake }; if (patch.pairsCards && gx.pairs) gx.pairs = { ...gx.pairs, cards: patch.pairsCards }; };
