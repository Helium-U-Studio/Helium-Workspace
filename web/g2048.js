// The rules of 2048. Pure: a board is 16 numbers (0 = empty), row by row; randomness is
// passed in, so every move can be unit-tested.
(function (root) {
  'use strict';
  const SIZE = 4;
  const WIN = 2048;
  const FOUR_CHANCE = 0.1; // one new tile in ten is a 4

  // one row pushed to the left: [2, 2, 4, 0] -> [4, 4, 0, 0], and the points that scored
  function slide(row) {
    const tiles = row.filter(Boolean), out = [];
    let gained = 0;
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] === tiles[i + 1]) { out.push(tiles[i] * 2); gained += tiles[i] * 2; i++; } else out.push(tiles[i]);
    }
    while (out.length < SIZE) out.push(0);
    return { row: out, gained };
  }
  // where cell (line, i) of a move sits on the board, for each direction
  const INDEX = {
    left: (l, i) => l * SIZE + i,
    right: (l, i) => l * SIZE + (SIZE - 1 - i),
    up: (l, i) => i * SIZE + l,
    down: (l, i) => (SIZE - 1 - i) * SIZE + l,
  };
  function move(board, dir) {
    const at = INDEX[dir];
    if (!at) return { board: [...board], gained: 0, moved: false };
    const next = [...board];
    let gained = 0, moved = false;
    for (let l = 0; l < SIZE; l++) {
      const line = Array.from({ length: SIZE }, (_, i) => board[at(l, i)]);
      const s = slide(line);
      gained += s.gained;
      s.row.forEach((v, i) => { if (next[at(l, i)] !== v) moved = true; next[at(l, i)] = v; });
    }
    return { board: next, gained, moved };
  }
  // where every tile goes in a move: [{ from, to, v, joins }] (`joins`: it goes into the tile that is there already)
  function paths(board, dir) {
    const at = INDEX[dir], out = []; if (!at) return out;
    for (let l = 0; l < SIZE; l++) { let to = 0, held = 0; for (let i = 0; i < SIZE; i++) { const v = board[at(l, i)]; if (!v) continue; if (held === v) { out.push({ from: at(l, i), to: at(l, to - 1), v, joins: true }); held = 0; } else { out.push({ from: at(l, i), to: at(l, to), v, joins: false }); to++; held = v; } } }
    return out;
  }
  // a new tile in an empty cell; `rnd` gives numbers in [0, 1)
  function addTile(board, rnd) {
    const empty = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    if (!empty.length) return [...board];
    const next = [...board];
    next[empty[Math.min(empty.length - 1, Math.floor(rnd() * empty.length))]] = rnd() < FOUR_CHANCE ? 4 : 2;
    return next;
  }
  const start = (rnd) => addTile(addTile(new Array(SIZE * SIZE).fill(0), rnd), rnd);
  const canMove = (board) => ['left', 'right', 'up', 'down'].some((d) => move(board, d).moved);
  const won = (board) => board.some((v) => v >= WIN);
  const valid = (board) => Array.isArray(board) && board.length === SIZE * SIZE && board.every((v) => v === 0 || (Number.isInteger(v) && v >= 2 && v <= 131072 && (v & (v - 1)) === 0));

  const api = { SIZE, move, addTile, start, canMove, won, valid, paths };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.G2048 = api;
})(typeof self !== 'undefined' ? self : this);
