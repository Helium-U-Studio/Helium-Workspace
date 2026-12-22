// Rules and computer player for Chess (3.0.1 test 3).
// Pure: no page, no timers; randomness and the clock are passed in, so Node can test it all.
// The same file runs as a Web Worker for the computer's moves (see the end), so thinking never
// holds up the page.
//
// A position: board is an Int8Array(64), square 0 = a8, 7 = h8, 56 = a1, 63 = h1 (FEN order).
// Pieces are 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; white positive, black negative.
// side: 1 white to move, -1 black. castle: bits 1 white O-O, 2 white O-O-O, 4 black O-O, 8 black
// O-O-O. ep: the square a pawn may capture onto en passant, or -1. half: moves since a capture
// or pawn move (the fifty-move rule). full: the move number.
// A move: { f, t, p, c, pr, fl } from, to, piece moved, piece captured (0 none), promotion piece
// (0 none), flag ('' | 'd' double pawn step | 'e' en passant | 'k' O-O | 'q' O-O-O).
(function (root) {
  'use strict';
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const LETTERS = ' pnbrqk';
  const FILES = 'abcdefgh';
  const sqName = (s) => FILES[s & 7] + (8 - (s >> 3));
  const sqOf = (name) => {
    if (!/^[a-h][1-8]$/.test(String(name))) return -1;
    return (8 - Number(name[1])) * 8 + FILES.indexOf(name[0]);
  };

  // the 10x12 mailbox: moving off the board lands on a -1
  const M120 = new Int8Array(120).fill(-1);
  const TO120 = new Int8Array(64);
  for (let s = 0; s < 64; s++) { const m = ((s >> 3) + 2) * 10 + (s & 7) + 1; M120[m] = s; TO120[s] = m; }
  const N_OFF = [-21, -19, -12, -8, 8, 12, 19, 21];
  const B_OFF = [-11, -9, 9, 11];
  const R_OFF = [-10, -1, 1, 10];
  const K_OFF = [-11, -10, -9, -1, 1, 9, 10, 11];

  // ---------- FEN ----------
  function fromFen(text) {
    const parts = String(text || '').trim().split(/\s+/);
    if (parts.length < 4) return null;
    const board = new Int8Array(64);
    const rows = parts[0].split('/');
    if (rows.length !== 8) return null;
    for (let r = 0; r < 8; r++) {
      let c = 0;
      for (const ch of rows[r]) {
        if (/[1-8]/.test(ch)) { c += Number(ch); continue; }
        const k = LETTERS.indexOf(ch.toLowerCase());
        if (k < 1 || c > 7) return null;
        board[r * 8 + c] = ch === ch.toUpperCase() ? k : -k;
        c++;
      }
      if (c !== 8) return null;
    }
    if (board.filter((p) => p === 6).length !== 1 || board.filter((p) => p === -6).length !== 1) return null;
    if (parts[1] !== 'w' && parts[1] !== 'b') return null;
    let castle = 0;
    if (parts[2] !== '-') for (const ch of parts[2]) { const bit = 'KQkq'.indexOf(ch); if (bit < 0) return null; castle |= 1 << bit; }
    const ep = parts[3] === '-' ? -1 : sqOf(parts[3]);
    if (parts[3] !== '-' && ep < 0) return null;
    const half = Math.max(0, parseInt(parts[4], 10) || 0), full = Math.max(1, parseInt(parts[5], 10) || 1);
    return { board, side: parts[1] === 'w' ? 1 : -1, castle, ep, half, full };
  }
  function fen(pos) {
    let out = '';
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      for (let c = 0; c < 8; c++) {
        const p = pos.board[r * 8 + c];
        if (!p) { empty++; continue; }
        if (empty) { out += empty; empty = 0; }
        out += p > 0 ? LETTERS[p].toUpperCase() : LETTERS[-p];
      }
      if (empty) out += empty;
      if (r < 7) out += '/';
    }
    const cs = [...'KQkq'].filter((_, i) => pos.castle & (1 << i)).join('') || '-';
    return `${out} ${pos.side > 0 ? 'w' : 'b'} ${cs} ${pos.ep >= 0 ? sqName(pos.ep) : '-'} ${pos.half} ${pos.full}`;
  }

  // ---------- attacks and moves ----------
  // is square s attacked by the side `by` (1 white, -1 black)?
  function attacked(board, s, by) {
    const m = TO120[s];
    // pawns: a white pawn attacks up the board (towards rank 8, lower squares)
    const pd = by > 0 ? 10 : -10;
    for (const d of [pd - 1, pd + 1]) { const q = M120[m + d]; if (q >= 0 && board[q] === by) return true; }
    for (const d of N_OFF) { const q = M120[m + d]; if (q >= 0 && board[q] === 2 * by) return true; }
    for (const d of K_OFF) { const q = M120[m + d]; if (q >= 0 && board[q] === 6 * by) return true; }
    for (const d of B_OFF) {
      for (let n = m + d; M120[n] >= 0; n += d) { const p = board[M120[n]]; if (!p) continue; if (p === 3 * by || p === 5 * by) return true; break; }
    }
    for (const d of R_OFF) {
      for (let n = m + d; M120[n] >= 0; n += d) { const p = board[M120[n]]; if (!p) continue; if (p === 4 * by || p === 5 * by) return true; break; }
    }
    return false;
  }
  const kingSq = (board, side) => board.indexOf(6 * side);
  const inCheck = (pos, side = pos.side) => attacked(pos.board, kingSq(pos.board, side), -side);

  function pseudo(pos, capturesOnly) {
    const { board, side } = pos;
    const out = [];
    const add = (f, t, p, c, fl = '') => {
      // a pawn reaching the last rank becomes one of four pieces
      if (p === 1 && (t < 8 || t > 55)) { for (const pr of [5, 4, 3, 2]) out.push({ f, t, p, c, pr, fl }); } else out.push({ f, t, p, c, pr: 0, fl });
    };
    for (let f = 0; f < 64; f++) {
      const v = board[f];
      if (!v || Math.sign(v) !== side) continue;
      const p = Math.abs(v), m = TO120[f];
      if (p === 1) {
        const up = side > 0 ? -10 : 10;
        const one = M120[m + up];
        if (one >= 0 && !board[one]) {
          if (!capturesOnly || one < 8 || one > 55) add(f, one, 1, 0);
          const home = side > 0 ? (f >> 3) === 6 : (f >> 3) === 1;
          const two = M120[m + 2 * up];
          if (!capturesOnly && home && !board[two]) add(f, two, 1, 0, 'd');
        }
        for (const d of [up - 1, up + 1]) {
          const t = M120[m + d];
          if (t < 0) continue;
          if (board[t] && Math.sign(board[t]) === -side) add(f, t, 1, -board[t] * side);
          else if (t === pos.ep) add(f, t, 1, 1, 'e');
        }
        continue;
      }
      const offs = p === 2 ? N_OFF : p === 3 ? B_OFF : p === 4 ? R_OFF : K_OFF;
      const slide = p === 3 || p === 4 || p === 5;
      for (const d of offs) {
        for (let n = m + d; M120[n] >= 0; n += d) {
          const t = M120[n], q = board[t];
          if (q && Math.sign(q) === side) break;
          if (q || !capturesOnly) add(f, t, p, q ? Math.abs(q) : 0);
          if (q || !slide) break;
        }
      }
      if (p === 6 && !capturesOnly) {
        // castling: rights kept, the squares between empty, and the king not in, through or into check
        const [ks, qs, e, rank] = side > 0 ? [1, 2, 60, 56] : [4, 8, 4, 0];
        if (f === e && !attacked(board, e, -side)) {
          if ((pos.castle & ks) && !board[rank + 5] && !board[rank + 6] && board[rank + 7] === 4 * side && !attacked(board, rank + 5, -side)) add(e, rank + 6, 6, 0, 'k');
          if ((pos.castle & qs) && !board[rank + 3] && !board[rank + 2] && !board[rank + 1] && board[rank] === 4 * side && !attacked(board, rank + 3, -side)) add(e, rank + 2, 6, 0, 'q');
        }
      }
    }
    return out;
  }

  const CORNER_RIGHT = { 63: 1, 56: 2, 7: 4, 0: 8 };
  function make(pos, mv) {
    const board = pos.board.slice();
    const side = pos.side;
    board[mv.t] = mv.pr ? mv.pr * side : board[mv.f];
    board[mv.f] = 0;
    if (mv.fl === 'e') board[mv.t + (side > 0 ? 8 : -8)] = 0;
    if (mv.fl === 'k') { board[mv.t - 1] = board[mv.t + 1]; board[mv.t + 1] = 0; }
    if (mv.fl === 'q') { board[mv.t + 1] = board[mv.t - 2]; board[mv.t - 2] = 0; }
    let castle = pos.castle;
    if (mv.p === 6) castle &= side > 0 ? ~3 : ~12;
    castle &= ~(CORNER_RIGHT[mv.f] || 0) & ~(CORNER_RIGHT[mv.t] || 0);
    return {
      board, side: -side, castle,
      ep: mv.fl === 'd' ? (mv.f + mv.t) >> 1 : -1,
      half: mv.p === 1 || mv.c ? 0 : pos.half + 1,
      full: pos.full + (side < 0 ? 1 : 0),
    };
  }
  // the moves that do not leave the mover's own king in check
  function moves(pos, capturesOnly = false) {
    return pseudo(pos, capturesOnly).filter((mv) => !inCheck(make(pos, mv), pos.side));
  }
  const uci = (mv) => sqName(mv.f) + sqName(mv.t) + (mv.pr ? LETTERS[mv.pr] : '');
  function parseUci(pos, text) {
    const s = String(text || '').trim().toLowerCase();
    return moves(pos).find((mv) => uci(mv) === s) || null;
  }

  // ---------- notation ----------
  function san(pos, mv) {
    let out;
    if (mv.fl === 'k') out = 'O-O';
    else if (mv.fl === 'q') out = 'O-O-O';
    else if (mv.p === 1) {
      out = (mv.c ? FILES[mv.f & 7] + 'x' : '') + sqName(mv.t) + (mv.pr ? '=' + LETTERS[mv.pr].toUpperCase() : '');
    } else {
      const twins = moves(pos).filter((o) => o.p === mv.p && o.t === mv.t && o.f !== mv.f);
      let dis = '';
      if (twins.length) {
        const sameFile = twins.some((o) => (o.f & 7) === (mv.f & 7)), sameRank = twins.some((o) => (o.f >> 3) === (mv.f >> 3));
        dis = !sameFile ? FILES[mv.f & 7] : !sameRank ? sqName(mv.f)[1] : sqName(mv.f);
      }
      out = LETTERS[mv.p].toUpperCase() + dis + (mv.c ? 'x' : '') + sqName(mv.t);
    }
    const next = make(pos, mv);
    if (inCheck(next)) out += moves(next).length ? '+' : '#';
    return out;
  }

  // ---------- the end of a game ----------
  // a position's identity for repetition: the board, who is to move, castling rights, and an en
  // passant square only when a capture there is really possible
  function key(pos) {
    const epReal = pos.ep >= 0 && moves(pos).some((mv) => mv.fl === 'e');
    return fen({ ...pos, ep: epReal ? pos.ep : -1, half: 0, full: 1 }).split(' ').slice(0, 4).join(' ');
  }
  function insufficient(board) {
    const rest = [];
    for (let s = 0; s < 64; s++) { const p = Math.abs(board[s]); if (p && p !== 6) rest.push([p, s]); }
    if (!rest.length) return true;
    if (rest.length === 1) return rest[0][0] === 2 || rest[0][0] === 3;
    // only bishops, all on squares of one colour
    if (rest.every(([p]) => p === 3)) { const col = (s) => ((s >> 3) + (s & 7)) & 1; return rest.every(([, s]) => col(s) === col(rest[0][1])); }
    return false;
  }
  // 'play' | 'checkmate' | 'stalemate' | 'fifty' | 'repetition' | 'material'
  function status(game) {
    const pos = game.pos;
    if (!moves(pos).length) return inCheck(pos) ? 'checkmate' : 'stalemate';
    if (pos.half >= 100) return 'fifty';
    const k = game.keys[game.keys.length - 1];
    if (game.keys.filter((x) => x === k).length >= 3) return 'repetition';
    if (insufficient(pos.board)) return 'material';
    return 'play';
  }

  // ---------- a game: where it started and the moves since ----------
  function newGame(startFen = START) {
    const pos = fromFen(startFen);
    if (!pos) return null;
    return { start: fen(pos), moves: [], sans: [], pos, keys: [key(pos)] };
  }
  function play(game, text) {
    const mv = parseUci(game.pos, text);
    if (!mv || status(game) !== 'play') return null;
    const pos = make(game.pos, mv);
    return { start: game.start, moves: [...game.moves, uci(mv)], sans: [...game.sans, san(game.pos, mv)], pos, keys: [...game.keys, key(pos)], last: mv };
  }
  // a saved game, replayed move by move; it stops at the first move that is not legal
  function replay(startFen, list) {
    let g = newGame(startFen) || newGame();
    for (const m of Array.isArray(list) ? list : []) { const n = play(g, m); if (!n) break; g = n; }
    return g;
  }
  function undo(game, count = 1) {
    return replay(game.start, game.moves.slice(0, Math.max(0, game.moves.length - count)));
  }
  const RESULT_WORDS = { checkmate: 'Checkmate', stalemate: 'Stalemate', fifty: 'Draw by the fifty-move rule', repetition: 'Draw by threefold repetition', material: 'Draw: neither side can mate' };
  function result(game) {
    const st = status(game);
    if (st === 'play') return '*';
    if (st === 'checkmate') return game.pos.side > 0 ? '0-1' : '1-0';
    return '1/2-1/2';
  }
  // PGN, for copying a game out
  function pgn(game, tags = {}) {
    const res = result(game);
    const head = { Event: 'Casual game', Site: 'Helium Workspace', ...tags, Result: res };
    if (game.start !== START) { head.SetUp = '1'; head.FEN = game.start; }
    const lines = Object.entries(head).map(([k, v]) => `[${k} "${String(v).replace(/["\\]/g, '')}"]`);
    const start = fromFen(game.start);
    let n = start.full, white = start.side > 0, body = white ? '' : `${n}... `;
    game.sans.forEach((s, i) => {
      if (white) body += `${n}. `;
      body += s + ' ';
      if (!white) n++;
      white = !white;
      if (i === game.sans.length - 1) body = body.trimEnd();
    });
    return `${lines.join('\n')}\n\n${(body + ' ' + res).trim()}\n`;
  }

  // ---------- counting (perft): checks the move rules against known totals ----------
  function perft(pos, depth) {
    if (!depth) return 1;
    let n = 0;
    for (const mv of moves(pos)) n += depth === 1 ? 1 : perft(make(pos, mv), depth - 1);
    return n;
  }

  // ---------- the computer player ----------
  // Piece values and square tables from the "simplified evaluation function" (Tomasz
  // Michniewski), written from white's side with a8 first. Black reads them mirrored.
  const VALUE = [0, 100, 320, 330, 500, 900, 0];
  const PST = [null,
    [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  ];
  const KING_END = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
  // the score for the side to move, in centipawns
  function evaluate(pos) {
    const b = pos.board;
    let heavy = 0;
    for (let s = 0; s < 64; s++) { const p = Math.abs(b[s]); if (p >= 2 && p <= 5) heavy += VALUE[p]; }
    const endgame = heavy <= 1300; // no queens, or little else left: the king comes out
    let score = 0;
    for (let s = 0; s < 64; s++) {
      const v = b[s];
      if (!v) continue;
      const p = Math.abs(v), at = v > 0 ? s : s ^ 56;
      score += Math.sign(v) * (VALUE[p] + (p === 6 && endgame ? KING_END[at] : PST[p][at]));
    }
    return score * pos.side;
  }
  const MATE = 100000;
  const LEVELS = {
    easy: { depth: 1, noise: 150, blunder: 0.2 },
    medium: { depth: 2, noise: 25, blunder: 0 },
    hard: { depth: 5, noise: 0, blunder: 0, timeMs: 1500 },
  };
  const QUIET_DEPTH = 6;
  const order = (list, first) => list
    .map((mv) => ({ mv, s: (first && uci(mv) === first ? 1e6 : 0) + (mv.c ? 10 * VALUE[mv.c] - VALUE[mv.p] + 1e4 : 0) + (mv.pr ? VALUE[mv.pr] : 0) }))
    .sort((a, b) => b.s - a.s).map((x) => x.mv);

  function search(pos, opts) {
    const now = opts.now || (() => Date.now());
    const stopAt = opts.timeMs ? now() + opts.timeMs : Infinity;
    const seen = new Set(opts.history || []); // earlier positions of the game: going back to one is a draw
    let nodes = 0;
    const abort = {};
    // every node counts towards the clock, quiet ones included, so the time limit holds
    const tick = () => { if ((++nodes & 1023) === 0 && now() > stopAt) throw abort; };
    function quiet(p, alpha, beta, qd) {
      tick();
      const stand = evaluate(p);
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      if (qd <= 0) return alpha;
      for (const mv of order(moves(p, true))) {
        const sc = -quiet(make(p, mv), -beta, -alpha, qd - 1);
        if (sc >= beta) return sc;
        if (sc > alpha) alpha = sc;
      }
      return alpha;
    }
    function nega(p, depth, alpha, beta, ply, path) {
      tick();
      const k = key(p);
      if (ply && (p.half >= 100 || path.has(k))) return 0;
      const list = moves(p);
      if (!list.length) return inCheck(p) ? -MATE + ply : 0;
      if (depth <= 0) return quiet(p, alpha, beta, QUIET_DEPTH);
      path.add(k);
      let best = -Infinity;
      for (const mv of order(list)) {
        const sc = -nega(make(p, mv), depth - 1, -beta, -alpha, ply + 1, path);
        if (sc > best) best = sc;
        if (sc > alpha) alpha = sc;
        if (alpha >= beta) break;
      }
      path.delete(k);
      return best;
    }
    // every root move scored at a depth (with a full window, so the scores can be compared)
    function scoreAll(depth, first) {
      const out = [];
      for (const mv of order(moves(pos), first)) out.push({ mv, sc: -nega(make(pos, mv), depth - 1, -MATE - 1, MATE + 1, 1, new Set(seen)) });
      return out.sort((a, b) => b.sc - a.sc);
    }
    const list = moves(pos);
    if (!list.length) return null;
    if (list.length === 1) return { move: uci(list[0]), score: 0, depth: 0, nodes };
    let scored = scoreAll(1, null), depth = 1;
    for (let d = 2; d <= opts.depth; d++) {
      try { scored = scoreAll(d, uci(scored[0].mv)); depth = d; } catch (e) { if (e !== abort) throw e; break; }
      if (Math.abs(scored[0].sc) > MATE - 1000) break; // a mate is found: deeper changes nothing
    }
    const rnd = opts.rnd || Math.random;
    // the best move, or (on the easier levels) any move nearly as good, or now and then a weaker one
    let pickFrom;
    if (opts.blunder && rnd() < opts.blunder) pickFrom = scored.slice(0, Math.max(1, Math.ceil(scored.length / 2)));
    else pickFrom = scored.filter((x) => x.sc >= scored[0].sc - (opts.noise || 0) && x.sc > -MATE + 1000);
    if (!pickFrom.length) pickFrom = scored;
    const choice = pickFrom[Math.min(pickFrom.length - 1, Math.floor(rnd() * pickFrom.length))];
    return { move: uci(choice.mv), score: choice.sc, depth, nodes };
  }
  // the computer's move for a game at a level; history is the game's earlier position keys
  // (more: a few settings to change, such as a shorter timeMs when it must run on the page)
  function think(game, level, rnd, now, more = {}) {
    const lv = LEVELS[level] || LEVELS.medium;
    return search(game.pos, { ...lv, ...more, rnd, now, history: game.keys.slice(0, -1) });
  }
  // a seeded random source, so a worker's choices can be repeated in a test
  function seeded(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  const api = { START, LEVELS, RESULT_WORDS, fromFen, fen, moves, make, uci, parseUci, san, inCheck, key, status, result, newGame, play, replay, undo, pgn, perft, evaluate, think, seeded, sqName, sqOf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Chess = api;

  // as a Web Worker: { id, start, moves, level, seed } in, { id, move } out (move null if none)
  if (typeof module !== 'object' && typeof importScripts === 'function' && typeof root.postMessage === 'function') {
    root.onmessage = (e) => {
      const d = e.data || {};
      let move;
      try { const g = replay(d.start, d.moves); const r = think(g, d.level, seeded(d.seed || 1)); move = r && r.move; } catch { move = null; }
      root.postMessage({ id: d.id, move });
    };
  }
})(typeof self !== 'undefined' ? self : this);
