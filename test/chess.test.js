// Chess rules and the computer player (web/chess.js, 3.0.1 test 3).
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/chess.js');

const pos = (fen) => { const p = C.fromFen(fen); assert.ok(p, `bad FEN ${fen}`); return p; };
const sanOf = (fen, u) => { const p = pos(fen); return C.san(p, C.parseUci(p, u)); };
const playAll = (list, start) => { let g = C.newGame(start); for (const m of list) { const n = C.play(g, m); assert.ok(n, `illegal ${m}`); g = n; } return g; };

test('move counts match the published perft totals', () => {
  // https://www.chessprogramming.org/Perft_Results
  assert.deepEqual([1, 2, 3, 4].map((d) => C.perft(pos(C.START), d)), [20, 400, 8902, 197281]);
  assert.deepEqual([1, 2, 3].map((d) => C.perft(pos('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), d)), [48, 2039, 97862]);
  assert.deepEqual([1, 2, 3, 4].map((d) => C.perft(pos('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), d)), [14, 191, 2812, 43238]);
  assert.deepEqual([1, 2, 3].map((d) => C.perft(pos('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), d)), [6, 264, 9467]);
  assert.deepEqual([1, 2, 3].map((d) => C.perft(pos('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'), d)), [44, 1486, 62379]);
});

test('FEN goes in and comes out the same; bad FEN is refused', () => {
  for (const f of [C.START, 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', '8/8/8/3pP3/8/8/8/k6K w - d6 0 3']) assert.equal(C.fen(pos(f)), f);
  for (const bad of ['', 'nonsense', '8/8/8/8/8/8/8/8 w - - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq - 0 1', 'rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQxq - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq z9 0 1']) assert.equal(C.fromFen(bad), null, bad);
});

test('notation: pieces, captures, castling, promotion, check and mate, telling twins apart', () => {
  assert.equal(sanOf(C.START, 'g1f3'), 'Nf3');
  assert.equal(sanOf(C.START, 'e2e4'), 'e4');
  assert.equal(sanOf('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1'), 'O-O');
  assert.equal(sanOf('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1c1'), 'O-O-O');
  assert.equal(sanOf('7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7a8q'), 'a8=Q+');
  assert.equal(sanOf('7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7a8n'), 'a8=N');
  assert.equal(sanOf('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1a8'), 'Ra8#');
  assert.equal(sanOf('k7/8/8/8/8/8/8/R4RK1 w - - 0 1', 'a1d1'), 'Rad1'); // two rooks reach d1: the file says which
  assert.equal(sanOf('7k/8/8/8/R7/8/8/R3K3 w - - 0 1', 'a1a2'), 'R1a2'); // same file: the rank says which
  assert.equal(sanOf('k7/8/8/3pP3/8/8/8/K7 w - d6 0 1', 'e5d6'), 'exd6');
  // queens on b2, b6 and d2 all reach d4: b2 shares a file with b6 and a rank with d2, so it takes the full square
  assert.equal(sanOf('k7/8/1Q6/8/8/8/1Q1Q4/K7 w - - 0 1', 'b2d4'), 'Qb2d4');
});

test('en passant: only straight after the double step, and the taken pawn goes', () => {
  let g = playAll(['e2e4', 'a7a6', 'e4e5', 'd7d5']);
  assert.ok(C.parseUci(g.pos, 'e5d6'), 'en passant is offered');
  g = C.play(g, 'e5d6');
  assert.equal(g.pos.board[C.sqOf('d5')], 0, 'the d5 pawn is taken');
  g = playAll(['e2e4', 'a7a6', 'e4e5', 'd7d5', 'h2h3', 'h7h6']);
  assert.equal(C.parseUci(g.pos, 'e5d6'), null, 'a move later it is gone');
});

test('castling: not out of, through or into check, and lost when the king or rook moves', () => {
  const both = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  assert.ok(C.parseUci(pos(both), 'e1g1') && C.parseUci(pos(both), 'e1c1'));
  assert.equal(C.parseUci(pos('r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1'), 'e1g1'), null, 'through f1 (attacked) is not allowed');
  assert.equal(C.parseUci(pos('r3k2r/8/8/8/4r3/8/8/R3K2R w KQkq - 0 1'), 'e1g1'), null, 'out of check is not allowed');
  assert.ok(C.parseUci(pos('1r2k2r/8/8/8/8/8/8/R3K2R w KQk - 0 1'), 'e1c1'), 'b1 attacked does not stop O-O-O (the king never crosses it)');
  assert.equal(C.parseUci(pos('2r1k2r/8/8/8/8/8/8/R3K2R w KQk - 0 1'), 'e1c1'), null, 'c1 attacked does');
  let g = playAll(['h1h2', 'a8a7', 'h2h1', 'a7a8'], both);
  assert.equal(C.parseUci(g.pos, 'e1g1'), null, 'the rook moved: no O-O');
  assert.ok(C.parseUci(g.pos, 'e1c1'), 'O-O-O still there');
  g = playAll(['a1a8'], both);
  assert.equal(C.fen(g.pos).split(' ')[2], 'Kk', 'a rook taken in its corner takes the right with it');
  g = C.play(C.newGame(both), 'e1g1');
  assert.equal(C.fen(g.pos).split(' ')[0], 'r3k2r/8/8/8/8/8/8/R4RK1');
});

test('the end of a game: mate, stalemate, fifty moves, repetition, not enough to mate', () => {
  const fool = playAll(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
  assert.equal(C.status(fool), 'checkmate');
  assert.equal(C.result(fool), '0-1');
  assert.equal(C.play(fool, 'e1f2'), null, 'no moves after the end');
  assert.equal(C.status(C.newGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), 'stalemate');
  assert.equal(C.status(C.newGame('7k/8/8/8/8/8/8/K6R w - - 100 80')), 'fifty');
  assert.equal(C.status(C.newGame('7k/8/8/8/8/8/8/K5B1 w - - 0 1')), 'material');
  assert.equal(C.status(C.newGame('7k/8/8/8/8/8/8/K5N1 w - - 0 1')), 'material');
  assert.equal(C.status(C.newGame('6bk/8/8/8/8/8/8/K5B1 w - - 0 1')), 'play', 'bishops on different colours can still mate');
  assert.equal(C.status(C.newGame('7k/6b1/8/8/8/8/8/K5B1 w - - 0 1')), 'material', 'bishops on one colour cannot');
  const rep = playAll(['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
  assert.equal(C.status(rep), 'repetition');
  assert.equal(C.result(rep), '1/2-1/2');
});

test('a saved game replays up to its first bad move; undo takes moves back', () => {
  const g = C.replay(C.START, ['e2e4', 'e7e5', 'e1e3', 'g1f3']);
  assert.deepEqual(g.moves, ['e2e4', 'e7e5']);
  assert.deepEqual(C.undo(g, 1).moves, ['e2e4']);
  assert.deepEqual(C.undo(g, 5).moves, []);
  assert.equal(C.replay('garbage', ['e2e4']).moves[0], 'e2e4', 'a bad start falls back to the usual one');
});

test('PGN: tags, numbered moves, the result, and a start position other than the usual', () => {
  const g = playAll(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
  const text = C.pgn(g, { White: 'You', Black: 'Hel"ium' });
  assert.match(text, /\[White "You"\]/);
  assert.match(text, /\[Black "Helium"\]/, 'quotes cannot break a tag');
  assert.match(text, /1\. f3 e5 2\. g4 Qh4# 0-1\n$/);
  const fromBlack = playAll(['e7e5'], 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
  assert.match(C.pgn(fromBlack), /\[FEN "/);
  assert.match(C.pgn(fromBlack), /1\.\.\. e5 \*\n$/);
});

test('the computer: always a legal move, mates in one when it can, takes a free queen', () => {
  const rnd = C.seeded(7);
  const mate = C.newGame('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
  for (const level of ['medium', 'hard']) assert.equal(C.think(mate, level, rnd).move, 'a1a8', level);
  const free = C.newGame('k7/8/8/3q4/8/8/8/K2R4 w - - 0 1');
  assert.equal(C.think(free, 'hard', rnd).move, 'd1d5');
  for (let seed = 1; seed <= 20; seed++) {
    const g = C.newGame();
    const r = C.think(g, 'easy', C.seeded(seed));
    assert.ok(C.parseUci(g.pos, r.move), `seed ${seed}: ${r.move}`);
  }
  assert.equal(C.think(C.newGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'hard', rnd), null, 'no move when there is none');
});

test('the computer stops when its time is up, and goes deeper on Hard than on Easy', () => {
  let t = 0;
  const clock = () => (t += 5); // every look at the clock costs 5 ms of pretend time
  const r = C.think(C.newGame(), 'hard', C.seeded(1), clock);
  assert.ok(r && C.parseUci(C.newGame().pos, r.move));
  assert.ok(r.depth < 5, `stopped early at depth ${r.depth}`);
  const easy = C.think(C.newGame(), 'easy', C.seeded(1));
  const hard = C.think(C.newGame(), 'hard', C.seeded(1));
  assert.equal(easy.depth, 1);
  assert.ok(hard.depth >= 3, `hard reached depth ${hard.depth}`);
});

test('the computer avoids repeating a position when it is ahead', () => {
  // white is a queen up; going back to an earlier position would be scored as a draw
  const g = playAll(['a1b1', 'h8g8', 'b1a1', 'g8h8'], '7k/8/8/8/8/8/5Q2/K7 w - - 0 1');
  const r = C.think(g, 'hard', C.seeded(2));
  assert.notEqual(r.move, 'a1b1');
});
