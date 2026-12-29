  // ---------- Chess (3.0.1 test 3) ----------
  // Rules and the computer player are in chess.js. A pane of the Games card, built once with it.
  // The game in progress (its start, its moves, who plays what) and the results against the
  // computer are kept in settings.games.chess, so a game survives closing the panel or the app.
  // The computer thinks in a Web Worker running chess.js; there is at most one, it is made when
  // the computer first has to move and ended when the Chess tab is left. Should a worker not
  // start, the computer thinks on the page instead, for a shorter time.
  const cz2 = { game: null, sel: -1, focus: 60, thinking: false, worker: null, req: 0, wait: 0, promo: null, inPage: false };
  const CHESS_GLYPH = ['', '♟', '♞', '♝', '♜', '♛', '♚'].map((g) => g && g + '\uFE0E'); // text, never emoji
  const CHESS_NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const CHESS_LEVELS = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];
  const CHESS_MIN_THINK_MS = 350; // the reply is never instant, so your own move can be seen first
  const CHESS_PAGE_TIME_MS = 400; // the most the page itself is held when there is no worker
  const CHESS_MOVES_KEPT = 600; // a saved game longer than this is not a real one
  function chessState() {
    const g = gBest();
    const c = g.chess && typeof g.chess === 'object' ? g.chess : (g.chess = {});
    if (!['computer', 'two'].includes(c.mode)) c.mode = 'computer';
    if (!CHESS_LEVELS.some(([v]) => v === c.level)) c.level = 'medium';
    if (!['w', 'b', 'random'].includes(c.playAs)) c.playAs = 'w';
    if (c.color !== 'w' && c.color !== 'b') c.color = 'w';
    c.flip = c.flip === true;
    if (typeof c.start !== 'string' || !Chess.fromFen(c.start)) c.start = Chess.START;
    c.moves = Array.isArray(c.moves) ? c.moves.filter((m) => typeof m === 'string').slice(0, CHESS_MOVES_KEPT) : [];
    c.stats = c.stats && typeof c.stats === 'object' ? c.stats : {};
    // checked in place: a caller may hold one of these objects while it counts
    for (const [v] of CHESS_LEVELS) {
      const s = c.stats[v] && typeof c.stats[v] === 'object' ? c.stats[v] : (c.stats[v] = {});
      for (const k of ['won', 'lost', 'drawn']) s[k] = Math.max(0, Math.floor(+s[k] || 0));
    }
    return c;
  }
  const chessMine = () => cz2.game.pos.side === (chessState().color === 'w' ? 1 : -1); // the person's turn (vs the computer)
  const chessComputerTurn = () => chessState().mode === 'computer' && Chess.status(cz2.game) === 'play' && !chessMine();
  // white at the bottom unless you play black against the computer; Flip turns it round either way
  const chessBlackBelow = () => (chessState().mode === 'computer' && chessState().color === 'b') !== chessState().flip;
  const chessSqAt = (cell) => (chessBlackBelow() ? 63 - cell : cell);
  function chessSave() {
    const c = chessState();
    c.start = cz2.game.start;
    c.moves = [...cz2.game.moves];
    gSave();
  }
  function chessLoad() {
    const c = chessState();
    cz2.game = Chess.replay(c.start, c.moves);
    if (cz2.game.moves.length !== c.moves.length) chessSave(); // a move that no longer replays is dropped
  }
  function chessNew(p) {
    chessStop();
    const c = chessState();
    c.color = c.playAs === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : c.playAs;
    c.scored = false;
    cz2.game = Chess.newGame();
    cz2.sel = -1; cz2.promo = null;
    cz2.focus = chessBlackBelow() ? 4 : 60;
    chessSave();
    chessPaint(p);
    chessNext(p);
  }
  // the end of a game against the computer counts once, whenever it is first seen
  function chessScore() {
    const c = chessState(), st = Chess.status(cz2.game);
    if (st === 'play' || c.mode !== 'computer' || c.scored) return;
    c.scored = true;
    const s = c.stats[c.level];
    if (st === 'checkmate') { if (chessMine()) { s.lost++; sfx('lose'); nar('lose'); } else { s.won++; sfx('win'); nar('win'); petReact('Checkmate!'); } } else s.drawn++;
    gSave();
  }
  function chessPlay(p, text) {
    const next = Chess.play(cz2.game, text);
    if (!next) return false;
    cz2.game = next;
    cz2.sel = -1; cz2.promo = null;
    sfx(next.last && next.last.c ? 'snap' : 'click');
    chessSave();
    chessScore();
    chessPaint(p);
    chessNext(p);
    return true;
  }
  // ---- the computer's move ----
  function chessStop() {
    cz2.req++; // any reply still on its way is for an older position and is dropped
    cz2.thinking = false;
    clearTimeout(cz2.wait); cz2.wait = 0;
  }
  function chessEndWorker() {
    chessStop();
    if (cz2.worker) { cz2.worker.onmessage = null; cz2.worker.onerror = null; cz2.worker.terminate(); cz2.worker = null; }
  }
  function chessWorker() {
    if (cz2.worker || cz2.inPage) return cz2.worker;
    try {
      cz2.worker = new Worker('chess.js');
    } catch { cz2.inPage = true; return null; }
    cz2.worker.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); cz2.inPage = true; const id = cz2.req, was = cz2.thinking; chessEndWorker(); cz2.req = id; cz2.thinking = was; if (was) chessThinkInPage(id); };
    return cz2.worker;
  }
  function chessReply(id, move, since) {
    if (id !== cz2.req) return;
    const p = game.card && game.card.querySelector('.g-pane[data-game="chess"]');
    const later = Math.max(0, CHESS_MIN_THINK_MS - (Date.now() - since));
    clearTimeout(cz2.wait);
    cz2.wait = setTimeout(() => {
      cz2.wait = 0;
      if (id !== cz2.req) return;
      cz2.thinking = false;
      if (!move || !p || !chessPlay(p, move)) { if (p) chessPaint(p); }
    }, later);
  }
  function chessThinkInPage(id) {
    const since = Date.now(), level = chessState().level;
    cz2.wait = setTimeout(() => {
      if (id !== cz2.req) return;
      let move;
      try { const r = Chess.think(cz2.game, level, Math.random, undefined, { timeMs: CHESS_PAGE_TIME_MS }); move = r && r.move; } catch { move = null; }
      chessReply(id, move, since);
    }, 30);
  }
  function chessNext(p) {
    if (!chessComputerTurn() || cz2.thinking) return;
    const id = ++cz2.req, since = Date.now();
    cz2.thinking = true;
    chessPaint(p);
    const w = chessWorker();
    if (!w) return chessThinkInPage(id);
    w.onmessage = (e) => { const d = e.data || {}; chessReply(d.id, d.move, since); };
    w.postMessage({ id, start: cz2.game.start, moves: cz2.game.moves, level: chessState().level, seed: (Math.random() * 2 ** 31) >>> 0 });
  }
  // ---- picking and moving ----
  function chessCanTouch() {
    const c = chessState();
    if (cz2.thinking || Chess.status(cz2.game) !== 'play') return false;
    return c.mode === 'two' || chessMine();
  }
  function chessTap(p, sq) {
    cz2.focus = sq;
    if (!chessCanTouch()) return chessPaint(p);
    const pos = cz2.game.pos, v = pos.board[sq];
    if (cz2.sel >= 0) {
      const hits = Chess.moves(pos).filter((mv) => mv.f === cz2.sel && mv.t === sq);
      if (hits.length > 1) { cz2.promo = { f: cz2.sel, t: sq }; return chessPaint(p, true); } // a pawn reaching the end: which piece?
      if (hits.length === 1) return chessPlay(p, Chess.uci(hits[0]));
    }
    cz2.sel = v && Math.sign(v) === pos.side && cz2.sel !== sq ? sq : -1;
    cz2.promo = null;
    chessPaint(p);
  }
  function chessUndo(p) {
    const c = chessState();
    if (!cz2.game.moves.length) return;
    const wasThinking = cz2.thinking;
    chessStop();
    // against the computer, your last move and its reply go together
    let n = 1;
    if (c.mode === 'computer' && !wasThinking && cz2.game.moves.length >= 2 && chessMine()) n = 2;
    cz2.game = Chess.undo(cz2.game, n);
    if (c.mode === 'computer' && !chessMine() && cz2.game.moves.length) cz2.game = Chess.undo(cz2.game, 1);
    c.scored = false;
    cz2.sel = -1; cz2.promo = null;
    chessSave();
    chessPaint(p);
    chessNext(p);
  }
  function chessCopy() {
    const c = chessState();
    const tags = { White: c.mode === 'computer' ? (c.color === 'w' ? 'You' : `Helium (${c.level})`) : 'White', Black: c.mode === 'computer' ? (c.color === 'b' ? 'You' : `Helium (${c.level})`) : 'Black', Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.') };
    const text = Chess.pgn(cz2.game, tags);
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject(new Error('no clipboard')))
      .then(() => toast('Game copied (PGN).'), () => toast('Could not copy the game.'));
  }
  // ---- drawing ----
  function chessStatusText() {
    const c = chessState(), g = cz2.game, st = Chess.status(g);
    const who = (side) => (c.mode === 'computer' ? (side === (c.color === 'w' ? 1 : -1) ? 'You' : 'Helium') : side > 0 ? 'White' : 'Black');
    if (st === 'checkmate') return c.mode === 'computer' ? (chessMine() ? 'Checkmate. Helium wins.' : 'Checkmate. You win!') : `Checkmate. ${who(-g.pos.side)} wins.`;
    if (st !== 'play') return `${Chess.RESULT_WORDS[st]}.`;
    if (cz2.thinking) return 'Helium is thinking…';
    const check = Chess.inCheck(g.pos) ? ' Check!' : '';
    if (c.mode === 'computer') return chessMine() ? `Your move.${check}` : `Helium to move.${check}`;
    return `${who(g.pos.side)} to move.${check}`;
  }
  function chessCaptured() {
    // what each side has taken, and who is ahead on material
    const start = [0, 8, 2, 2, 2, 1, 1];
    const have = { 1: [0, 0, 0, 0, 0, 0, 0], '-1': [0, 0, 0, 0, 0, 0, 0] };
    for (const v of cz2.game.pos.board) if (v) have[Math.sign(v)][Math.abs(v)]++;
    const worth = [0, 1, 3, 3, 5, 9, 0];
    const taken = (side) => { let s = '', n = 0; for (let k = 5; k >= 1; k--) { const lost = Math.max(0, start[k] - have[-side][k]); s += CHESS_GLYPH[k].repeat(lost); n += lost * worth[k]; } return { s, n }; };
    return { white: taken(1), black: taken(-1) };
  }
  function chessPaint(p, focusPromo) {
    const g = cz2.game, pos = g.pos, c = chessState();
    const dests = cz2.sel >= 0 ? Chess.moves(pos).filter((mv) => mv.f === cz2.sel) : [];
    const last = g.last || (g.moves.length ? Chess.parseUci(Chess.undo(g, 1).pos, g.moves[g.moves.length - 1]) : null);
    if (!g.last && last) g.last = last;
    const kingInCheck = Chess.inCheck(pos) ? pos.board.indexOf(6 * pos.side) : -1;
    const touch = chessCanTouch();
    const cells = p.querySelectorAll('.ch-sq');
    cells.forEach((b, cell) => {
      const sq = chessSqAt(cell), v = pos.board[sq];
      const dark = (((sq >> 3) + (sq & 7)) & 1) === 1;
      const dest = dests.find((mv) => mv.t === sq);
      b.className = 'ch-sq ' + (dark ? 'dark' : 'light') + (v ? (v > 0 ? ' pw' : ' pb') : '') + (sq === cz2.sel ? ' sel' : '') + (dest ? (dest.c ? ' cap' : ' dest') : '')
        + (last && (sq === last.f || sq === last.t) ? ' last' : '') + (sq === kingInCheck ? ' check' : '');
      if (v) { const n = el('span', 'ch-p', CHESS_GLYPH[Math.abs(v)]); b.replaceChildren(n); if (last && sq === last.t && cz2.glid !== last) { cz2.glid = last; const from = [...cells].findIndex((_, k) => chessSqAt(k) === last.f), w = b.offsetWidth; glideIn(n, `translate(${((from & 7) - (cell & 7)) * w}px, ${((from >> 3) - (cell >> 3)) * w}px)`, 190); } } else b.textContent = '';
      b.dataset.sq = Chess.sqName(sq);
      b.tabIndex = sq === cz2.focus ? 0 : -1;
      b.setAttribute('aria-label', `${Chess.sqName(sq)}${v ? `, ${v > 0 ? 'white' : 'black'} ${CHESS_NAMES[Math.abs(v)]}` : ''}${sq === cz2.sel ? ', picked' : ''}${dest ? (dest.c ? ', can capture here' : ', can move here') : ''}`);
      b.setAttribute('aria-disabled', String(!touch));
    });
    // the file letters and rank numbers follow the board's way round
    const files = p.querySelectorAll('.ch-file'), ranks = p.querySelectorAll('.ch-rank');
    files.forEach((f, i) => { f.textContent = 'abcdefgh'[chessBlackBelow() ? 7 - i : i]; });
    ranks.forEach((r, i) => { r.textContent = String(chessBlackBelow() ? i + 1 : 8 - i); });
    const promo = p.querySelector('.ch-promo');
    promo.hidden = !cz2.promo;
    if (cz2.promo) {
      promo.querySelectorAll('button[data-pr]').forEach((b) => { b.textContent = CHESS_GLYPH['  nbrq'.indexOf(b.dataset.pr)]; b.className = `ch-pr ${pos.side > 0 ? 'pw' : 'pb'}`; });
      if (focusPromo) promo.querySelector('button[data-pr]').focus();
    }
    p.querySelector('.ch-note').textContent = chessStatusText();
    p.querySelector('.ch-note').classList.toggle('ch-thinking', cz2.thinking);
    const cap = chessCaptured();
    const lead = cap.white.n - cap.black.n;
    p.querySelector('.ch-taken-w').textContent = cap.white.s + (lead > 0 ? ` +${lead}` : '');
    p.querySelector('.ch-taken-b').textContent = cap.black.s + (lead < 0 ? ` +${-lead}` : '');
    // the move list, numbered in pairs
    const list = p.querySelector('.ch-moves');
    const start = Chess.fromFen(g.start);
    let n = start.full, white = start.side > 0, out = white ? '' : `${n}… `;
    g.sans.forEach((s) => { if (white) out += `${n}. `; out += s + ' '; if (!white) n++; white = !white; });
    list.textContent = out.trim() || 'No moves yet.';
    list.scrollTop = list.scrollHeight;
    const s = c.stats[c.level];
    p.querySelector('.ch-best').textContent = c.mode === 'computer' ? `${CHESS_LEVELS.find(([v]) => v === c.level)[1]}: won ${s.won} · lost ${s.lost} · drawn ${s.drawn}` : 'Two players on one computer';
    p.querySelector('.ch-undo').disabled = !g.moves.length;
    p.querySelector('.ch-mode').value = c.mode === 'two' ? 'two' : c.level;
    p.querySelector('.ch-as').value = c.playAs;
    p.querySelector('.ch-as').disabled = c.mode === 'two';
    p.querySelector('.ch-board').setAttribute('aria-label', `Chess board, ${chessBlackBelow() ? 'black' : 'white'} at the bottom. ${chessStatusText()} Arrow keys move, Enter or Space picks and moves, Escape lets go.`);
  }
  function chessPane() {
    const p = czPane('chess');
    const c = chessState();
    const top = el('div', 'g-top');
    const mode = el('select', 'input wg-mini ch-mode');
    mode.setAttribute('aria-label', 'Opponent');
    for (const [v, t] of CHESS_LEVELS) { const o = el('option', null, `Computer · ${t}`); o.value = v; mode.append(o); }
    const two = el('option', null, 'Two players'); two.value = 'two'; mode.append(two);
    mode.onchange = () => {
      const cs = chessState();
      if (mode.value === 'two') cs.mode = 'two'; else { cs.mode = 'computer'; cs.level = mode.value; }
      gSave();
      // a new opponent starts a new game, unless nothing has been played yet
      if (cz2.game.moves.length) chessNew(p); else { chessStop(); chessPaint(p); chessNext(p); }
    };
    const as = el('select', 'input wg-mini ch-as');
    as.setAttribute('aria-label', 'Play as (from the next new game)');
    for (const [v, t] of [['w', 'Play white'], ['b', 'Play black'], ['random', 'Either']]) { const o = el('option', null, t); o.value = v; as.append(o); }
    as.title = 'Which side you play against the computer, from the next new game';
    as.onchange = () => { chessState().playAs = as.value; gSave(); if (!cz2.game.moves.length) chessNew(p); };
    top.append(mode, as);
    const wrap = el('div', 'ch-wrap');
    const board = el('div', 'ch-board');
    board.setAttribute('role', 'grid');
    for (let i = 0; i < 64; i++) {
      const b = el('button', 'ch-sq');
      b.type = 'button';
      b.onclick = () => chessTap(p, chessSqAt(i));
      board.append(b);
    }
    const ranks = el('div', 'ch-ranks'), files = el('div', 'ch-files');
    for (let i = 0; i < 8; i++) { ranks.append(el('span', 'ch-rank')); files.append(el('span', 'ch-file')); }
    ranks.setAttribute('aria-hidden', 'true'); files.setAttribute('aria-hidden', 'true');
    const promo = el('div', 'ch-promo');
    promo.setAttribute('role', 'dialog');
    promo.setAttribute('aria-label', 'Promote the pawn to');
    for (const [k, name] of [['q', 'queen'], ['r', 'rook'], ['b', 'bishop'], ['n', 'knight']]) {
      const b = el('button', 'ch-pr');
      b.type = 'button'; b.dataset.pr = k; b.title = `Promote to a ${name}`; b.setAttribute('aria-label', name);
      b.onclick = () => { const pr = cz2.promo; if (pr) chessPlay(p, Chess.sqName(pr.f) + Chess.sqName(pr.t) + k); board.querySelector('.ch-sq[tabindex="0"]').focus(); };
      promo.append(b);
    }
    promo.hidden = true;
    wrap.append(ranks, board, files, promo);
    board.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const step = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (step) {
        e.preventDefault(); e.stopPropagation();
        // arrows go the way they look, whichever side is at the bottom
        const cell = chessBlackBelow() ? 63 - cz2.focus : cz2.focus;
        const r = cell >> 3, f = cell & 7;
        const nr = Math.min(7, Math.max(0, r + (step === -8 ? -1 : step === 8 ? 1 : 0))), nf = Math.min(7, Math.max(0, f + (step === -1 ? -1 : step === 1 ? 1 : 0)));
        cz2.focus = chessSqAt(nr * 8 + nf);
        chessPaint(p);
        board.querySelector('.ch-sq[tabindex="0"]').focus();
      } else if (e.key === 'Escape' && (cz2.sel >= 0 || cz2.promo)) { e.preventDefault(); e.stopPropagation(); cz2.sel = -1; cz2.promo = null; chessPaint(p); }
    });
    promo.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cz2.promo = null; cz2.sel = -1; chessPaint(p); board.querySelector('.ch-sq[tabindex="0"]').focus(); } });
    const info = el('div', 'ch-info');
    const note = el('div', 'set-hint ch-note');
    note.setAttribute('role', 'status');
    const taken = el('div', 'ch-taken');
    taken.append(el('span', 'ch-taken-w'), el('span', 'ch-taken-b'));
    taken.title = 'Pieces each side has taken, and who is ahead';
    const moves = el('div', 'ch-moves');
    moves.setAttribute('aria-label', 'Moves so far');
    info.append(note, taken, moves);
    const foot = el('div', 'fg-foot');
    const undo = czFresh(() => chessUndo(p), 'Undo'); undo.classList.add('ch-undo'); undo.title = 'Take back a move (against the computer: your move and its reply)';
    const flip = czFresh(() => { chessState().flip = !chessState().flip; gSave(); chessPaint(p); }, 'Flip'); flip.title = 'Turn the board round';
    const copy = czFresh(chessCopy, 'Copy'); copy.title = 'Copy the game as PGN, for any chess program or site';
    const tools = el('div', 'g-tools');
    tools.append(undo, flip, copy, czFresh(() => chessNew(p)));
    foot.append(el('span', 'set-hint ch-best'), tools);
    p.append(top, wrap, info, foot);
    if (!c.moves.length && !c.scored) c.color = c.playAs === 'random' ? 'w' : c.playAs;
    chessLoad();
    cz2.focus = chessBlackBelow() ? 4 : 60;
    chessPaint(p);
    return p;
  }
  // called when the Games card changes tab: the worker goes with the tab, and comes back with it
  function chessTabShown(card, tab) {
    if (tab !== 'chess') { chessEndWorker(); return; }
    const p = card.querySelector('.g-pane[data-game="chess"]');
    if (!p) return;
    chessScore();
    chessPaint(p);
    chessNext(p);
  }
  window.heliumDiagnostics.chess = () => (cz2.game ? { fen: Chess.fen(cz2.game.pos), moves: [...cz2.game.moves], status: Chess.status(cz2.game), thinking: cz2.thinking, worker: !!cz2.worker, inPage: cz2.inPage, sel: cz2.sel >= 0 ? Chess.sqName(cz2.sel) : null, promo: !!cz2.promo, ...(({ mode, level, color, flip, stats }) => ({ mode, level, color, flip, stats }))(chessState()) } : null);
  // tests start from a position of their choosing
  window.heliumDiagnostics.chessTest = (patch) => {
    const p = game.card && game.card.querySelector('.g-pane[data-game="chess"]');
    if (!p) return false;
    chessStop();
    const c = chessState();
    if (patch.mode) c.mode = patch.mode;
    if (patch.level) c.level = patch.level;
    if (patch.color) c.color = patch.color;
    if (patch.fen) { const g = Chess.newGame(patch.fen); if (!g) return false; cz2.game = g; c.scored = false; }
    cz2.sel = -1; cz2.promo = null;
    cz2.focus = chessBlackBelow() ? 4 : 60;
    chessSave(); chessPaint(p); chessNext(p);
    return true;
  };
