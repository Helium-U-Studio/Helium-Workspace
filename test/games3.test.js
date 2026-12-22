const test = require('node:test');
const assert = require('node:assert');
const { cards, xo, pig, dice, klondike, snap, hearts, quiz } = require('../web/games3.js');

const seeded = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

test('cards: a deck is all 52 once, names and colours are right', () => {
  const d = cards.deck(seeded(3));
  assert.strictEqual(new Set(d).size, 52);
  assert.ok(d.every((c) => c >= 0 && c < 52));
  assert.strictEqual(cards.label(0), 'A♣');
  assert.strictEqual(cards.name(51), 'king of hearts');
  assert.ok(cards.red(13) && cards.red(39) && !cards.red(0) && !cards.red(26));
});

test('X and O: wins, draws, no move on a taken square, and hard play never loses', () => {
  let s = xo.start(1);
  for (const i of [0, 3, 1, 4, 2]) s = xo.play(s, i);
  assert.deepStrictEqual(s.win, { who: 1, line: [0, 1, 2] });
  assert.strictEqual(xo.play(s, 8), s, 'no moves after a win');
  let t = xo.start(1);
  t = xo.play(t, 4);
  assert.strictEqual(xo.play(t, 4), t, 'a taken square');
  const draw = xo.winner([1, 2, 1, 1, 2, 2, 2, 1, 1]);
  assert.strictEqual(draw.who, 0);
  // the hard computer takes a win and blocks one
  assert.strictEqual(xo.best({ b: [2, 2, 0, 1, 1, 0, 0, 0, 0], turn: 2, win: null }, 'hard', seeded(1)), 2);
  assert.strictEqual(xo.best({ b: [1, 1, 0, 0, 2, 0, 0, 0, 0], turn: 2, win: null }, 'hard', seeded(1)), 2);
  // play every possible game against it: it never loses
  let games = 0;
  const walk = (st) => {
    if (st.win) { games++; assert.notStrictEqual(st.win.who, 1, `lost: ${st.b.join('')}`); return; }
    if (st.turn === 2) return walk(xo.play(st, xo.best(st, 'hard', seeded(games + 1))));
    for (let i = 0; i < 9; i++) if (!st.b[i]) walk(xo.play(st, i));
  };
  walk(xo.start(1));
  walk(xo.start(2));
  assert.ok(games > 100, `${games} games`);
  // easy still always plays a legal square
  for (let k = 0; k < 50; k++) { const st = { b: [1, 0, 2, 0, 1, 0, 0, 0, 0], turn: 2, win: null }; const m = xo.best(st, 'easy', seeded(k + 2)); assert.ok(m >= 0 && !st.b[m]); }
});

test('Dice: Pig banks, a 1 loses the turn, 100 wins at once; rolls stay in range', () => {
  let s = pig.start(1);
  s = pig.roll(s, 6); s = pig.roll(s, 5);
  assert.strictEqual(s.pot, 11);
  s = pig.hold(s);
  assert.deepStrictEqual([s.score[1], s.turn, s.pot], [11, 2, 0]);
  s = pig.roll(s, 4); s = pig.roll(s, 1);
  assert.deepStrictEqual([s.score[2], s.turn, s.pot], [0, 1, 0]);
  assert.strictEqual(pig.roll(s, 7), s, 'not a die value');
  s = { ...s, score: [0, 95, 0] };
  s = pig.roll(s, 6);
  assert.strictEqual(s.win, 1);
  assert.strictEqual(s.score[1], 101);
  assert.strictEqual(pig.roll(s, 3), s, 'nothing after a win');
  assert.ok(pig.aiRolls({ ...pig.start(2), pot: 5 }));
  assert.ok(!pig.aiRolls({ ...pig.start(2), pot: 20 }));
  assert.ok(!pig.aiRolls({ score: [0, 0, 90], turn: 2, pot: 10, win: 0 }), 'banks the win');
  const rnd = seeded(9);
  for (let k = 0; k < 500; k++) {
    const r = dice.roll(3, 20, rnd);
    assert.ok(r.values.length === 3 && r.values.every((v) => v >= 1 && v <= 20) && r.total === r.values.reduce((a, b) => a + b));
  }
  assert.strictEqual(dice.roll(99, 7, rnd).values.length, 10, 'at most 10 dice');
  assert.strictEqual(dice.roll(2, 7, rnd).sides, 6, 'an odd die becomes a d6');
  assert.ok(dice.roll(1, 6, () => 0.9999999).values[0] === 6 && dice.roll(1, 6, () => 0).values[0] === 1);
});

test('Solitaire: the deal, stacking rules, draws and recycling, moves that turn a card, and a won game', () => {
  const s = klondike.deal(seeded(5));
  assert.deepStrictEqual(s.tab.map((p) => p.length), [1, 2, 3, 4, 5, 6, 7]);
  assert.ok(s.tab.every((p) => p.every((x, i) => x.up === (i === p.length - 1))));
  assert.strictEqual(s.stock.length, 24);
  const all = [...s.stock, ...s.tab.flat().map((x) => x.c)];
  assert.strictEqual(new Set(all).size, 52);
  // draw through the stock and recycle
  let d = s;
  for (let i = 0; i < 24; i++) d = klondike.draw(d);
  assert.deepStrictEqual([d.stock.length, d.waste.length], [0, 24]);
  const top = d.waste[23];
  d = klondike.draw(d);
  assert.deepStrictEqual([d.stock.length, d.waste.length, d.passes], [24, 0, 1]);
  assert.strictEqual(d.stock[0], top, 'the waste turns over as one');
  assert.strictEqual(klondike.draw({ ...d, stock: [], waste: [] }).moves, d.moves, 'nothing to draw');
  // stacking: a red 6 on a black 7, nothing on a face-down card, kings to empty piles
  const b = { tab: [[{ c: 6, up: true }], [{ c: 13 + 5, up: true }], [], [{ c: 26 + 6, up: false }], [], [], []], stock: [], waste: [12], found: [[0], [], [], []], moves: 0, passes: 0 };
  assert.ok(klondike.canStack(b, 13 + 5, 0), '6♦ on 7♣');
  assert.ok(!klondike.canStack(b, 5, 0), '6♣ on 7♣');
  assert.ok(!klondike.canStack(b, 13 + 5, 3), 'face down');
  assert.ok(klondike.canStack(b, 12, 2) && !klondike.canStack(b, 11, 2), 'only kings to an empty pile');
  const m = klondike.move(b, { kind: 'tab', i: 1, at: 0 }, { kind: 'tab', i: 0 });
  assert.deepStrictEqual(m.tab[0].map((x) => x.c), [6, 18]);
  assert.strictEqual(m.tab[1].length, 0);
  assert.strictEqual(klondike.move(b, { kind: 'tab', i: 3, at: 0 }, { kind: 'tab', i: 2 }), null, 'face-down cards do not move');
  const k = klondike.move(b, { kind: 'waste' }, { kind: 'tab', i: 2 });
  assert.deepStrictEqual([k.tab[2][0].c, k.waste.length], [12, 0]);
  // a move that uncovers a face-down card turns it up
  const u = { ...b, tab: [[{ c: 40, up: false }, { c: 13 + 1, up: true }], [], [], [], [], [], []], found: [[0, 1], [13], [], []] };
  const h = klondike.home(u, { kind: 'tab', i: 0, at: 1 });
  assert.ok(h && h.found[1].length === 2 && h.tab[0][0].up, 'the 2♦ goes home and the card under turns over');
  assert.strictEqual(klondike.move(u, { kind: 'tab', i: 0, at: 1 }, { kind: 'found', i: 0 }), null, 'the wrong suit');
  // a finished game: play it out with autoStep
  let f = { tab: [[], [], [], [], [], [], []], stock: [], waste: [], found: [0, 1, 2, 3].map((x) => [...Array(12).keys()].map((r) => x * 13 + r)), moves: 0, passes: 0 };
  f.tab[0] = [12, 25, 38, 51].map((c) => ({ c, up: true }));
  assert.ok(klondike.solvable(f) && !klondike.won(f));
  for (let n; (n = klondike.autoStep(f));) f = n;
  assert.ok(klondike.won(f));
  // random games stay consistent: always 52 cards, never a face-down top
  for (let seed = 1; seed < 30; seed++) {
    let g = klondike.deal(seeded(seed));
    const rnd = seeded(seed * 3);
    for (let step = 0; step < 300; step++) {
      const n = klondike.autoStep(g) || (rnd() < 0.5 ? klondike.draw(g) : (() => {
        for (let i = 0; i < 7; i++) for (let at = 0; at < g.tab[i].length; at++) for (let t = 0; t < 7; t++) { const x = klondike.move(g, { kind: 'tab', i, at }, { kind: 'tab', i: t }); if (x && rnd() < 0.3) return x; }
        return klondike.move(g, { kind: 'waste' }, { kind: 'tab', i: Math.floor(rnd() * 7) }) || klondike.draw(g);
      })());
      g = n;
      const count = g.stock.length + g.waste.length + g.found.flat().length + g.tab.flat().length;
      assert.strictEqual(count, 52);
      assert.ok(g.tab.every((p) => !p.length || p[p.length - 1].up), 'tops are face up');
    }
  }
});

test('Snap: turns alternate, a right call takes the pile, a wrong call costs a card, running out loses', () => {
  let s = snap.deal(seeded(4));
  assert.deepStrictEqual([s.hands[1].length, s.hands[2].length], [26, 26]);
  s = snap.flip(s);
  assert.deepStrictEqual([s.turn, s.pile.length, s.hands[1].length], [2, 1, 25]);
  // force a snap: the next card matches the top
  const top = s.pile[0], twin = [top % 13, 13 + (top % 13), 26 + (top % 13), 39 + (top % 13)].find((c) => c !== top);
  s = { ...s, hands: [null, s.hands[1].filter((c) => c !== twin), [twin, ...s.hands[2].filter((c) => c !== twin)]] };
  s = snap.flip(s);
  assert.ok(snap.isSnap(s));
  const won = snap.call(s, 1);
  assert.deepStrictEqual([won.pile.length, won.last.ok, won.turn], [0, true, 1]);
  assert.strictEqual(won.hands[1].length, s.hands[1].length + 2);
  // a wrong call
  let w = snap.flip(won);
  const before = [w.hands[1].length, w.hands[2].length];
  w = snap.call(w, 1);
  assert.deepStrictEqual([w.hands[1].length, w.hands[2].length, w.last.ok], [before[0] - 1, before[1] + 1, false]);
  // out of cards when it is your turn
  const out = snap.flip({ hands: [null, [], [5]], pile: [3], turn: 1, win: 0, last: null });
  assert.strictEqual(out.win, 2);
  // a whole game between two random callers always ends and keeps 52 cards
  for (let seed = 1; seed < 20; seed++) {
    let g = snap.deal(seeded(seed));
    const rnd = seeded(seed + 100);
    let steps = 0;
    while (!g.win && steps < 20000) {
      g = snap.isSnap(g) ? snap.call(g, rnd() < 0.5 ? 1 : 2) : rnd() < 0.02 ? snap.call(g, 1) : snap.flip(g);
      steps++;
      assert.strictEqual(g.hands[1].length + g.hands[2].length + g.pile.length, 52);
    }
    assert.ok(snap.reactMs('hard', rnd) < snap.reactMs('easy', () => 0) + 350);
  }
});

test('Hearts: the deal, passing, the 2 of clubs leads, following suit, hearts broken, scoring and the moon', () => {
  const s = hearts.deal(seeded(8));
  assert.ok(s.hands.every((h) => h.length === 13));
  assert.strictEqual(new Set(s.hands.flat()).size, 52);
  assert.strictEqual(s.pass, 'left');
  assert.deepStrictEqual(hearts.legal(s, 0), [], 'nobody plays while passing');
  const picks = s.hands.map((h) => hearts.aiPass(h));
  assert.ok(picks.every((p) => p.length === 3));
  const p = hearts.pass(s, picks);
  assert.ok(p.hands.every((h) => h.length === 13));
  assert.ok(picks[0].every((c) => p.hands[1].includes(c)), 'passed to the left');
  assert.ok(p.hands[p.turn].includes(hearts.TWO_CLUBS), 'the 2♣ holder leads');
  assert.deepStrictEqual(hearts.legal(p, p.turn), [hearts.TWO_CLUBS]);
  assert.strictEqual(hearts.play(p, p.turn, p.hands[p.turn].find((c) => c !== hearts.TWO_CLUBS)), null, 'anything else is refused');
  // the fourth round has no passing
  assert.strictEqual(hearts.deal(seeded(8), [0, 0, 0, 0], 3).passing, false);
  // the queen of spades the computer passes first
  assert.ok(hearts.aiPass([hearts.QS, 0, 1, 2, 3]).includes(hearts.QS));
  // scoring and shooting the moon
  const allPts = [...Array(13).keys()].map((r) => 39 + r).concat(hearts.QS);
  assert.deepStrictEqual(hearts.roundPoints([allPts, [], [], []]), [0, 26, 26, 26]);
  assert.deepStrictEqual(hearts.roundPoints([[39, 40], [hearts.QS], [], [41]]), [2, 13, 0, 1]);
  assert.deepStrictEqual(hearts.leaders([40, 12, 12, 101]), [1, 2]);
  // whole games of computers: every play legal, 26 points a round (or the moon), ends past 100
  for (let seed = 1; seed <= 12; seed++) {
    const rnd = seeded(seed);
    let g = hearts.deal(rnd), rounds = 0;
    while (!g.over && rounds < 40) {
      if (g.passing) g = hearts.pass(g, g.hands.map((h) => hearts.aiPass(h)));
      const first = g.turn;
      assert.ok(g.hands[first].includes(hearts.TWO_CLUBS));
      while (g.tricks < 13 || g.trick.length) {
        const who = g.turn, c = hearts.aiPlay(g, who);
        assert.ok(hearts.legal(g, who).includes(c), `seed ${seed}: a legal card`);
        const led = g.trick.length ? g.trick[0].c : -1;
        if (led >= 0 && g.hands[who].some((x) => Math.floor(x / 13) === Math.floor(led / 13))) assert.strictEqual(Math.floor(c / 13), Math.floor(led / 13), 'follows suit');
        if (led < 0 && Math.floor(c / 13) === 3 && g.tricks > 0) assert.ok(g.broken || g.hands[who].every((x) => Math.floor(x / 13) === 3), 'hearts led only once broken');
        g = hearts.play(g, who, c);
        if (g.tricks === 13 && !g.trick.length) break;
      }
      const add = g.roundAdd;
      assert.ok(add.reduce((a, b) => a + b) === 26 || add.filter((x) => x === 26).length === 3, `round points ${add}`);
      rounds++;
      if (!g.over) g = hearts.deal(rnd, g.scores, rounds);
    }
    assert.ok(g.over && Math.max(...g.scores) >= 100, `seed ${seed}: ended`);
  }
});

test('Flashcard quiz: four choices with the right one among them, scores, streaks and missed cards', () => {
  const deck = [['ATP', 'energy'], ['DNA', 'genes'], ['RNA', 'messenger'], ['NADH', 'electrons'], ['ADP', 'energy'], ['', 'blank front']].map(([f, b], i) => ({ id: `c${i}`, front: f, back: b }));
  assert.strictEqual(quiz.make(deck.slice(0, 3), 5, seeded(1)), null, 'too few different answers');
  const qs = quiz.make(deck, 10, seeded(2));
  assert.strictEqual(qs.length, 5, 'only cards with both sides; no more questions than cards');
  for (const q of qs) {
    assert.strictEqual(q.options.length, 4);
    assert.strictEqual(new Set(q.options).size, 4, 'no answer twice');
    const card = deck.find((c) => c.id === q.id);
    assert.strictEqual(q.options[q.correct], card.back);
  }
  let s = quiz.start(qs);
  s = quiz.answer(s, s.qs[0].correct);
  assert.deepStrictEqual([s.score, s.streak], [1, 1]);
  assert.strictEqual(quiz.answer(s, 0), s, 'one answer per question');
  s = quiz.next(s);
  s = quiz.answer(s, (s.qs[1].correct + 1) % 4);
  assert.deepStrictEqual([s.score, s.streak, s.bestStreak, s.missed], [1, 0, 1, [s.qs[1].id]]);
  for (let i = 2; i <= 5; i++) { s = quiz.next(s); if (!quiz.done(s)) s = quiz.answer(s, s.qs[s.at].correct); }
  assert.ok(quiz.done(s));
  assert.deepStrictEqual([s.score, s.bestStreak], [4, 3]);
});
