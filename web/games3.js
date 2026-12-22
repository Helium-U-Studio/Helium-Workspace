// Rules for the third set of games (2.7): X and O, Dice (Pig), Solitaire (Klondike), Snap, Hearts.
// Pure: no page, no timers, randomness passed in (rnd() gives 0..1), so Node can test it all.
// A card is a number 0..51: suit = floor(c / 13) (0 clubs, 1 diamonds, 2 spades, 3 hearts),
// rank = c % 13 (0 ace, 1 two … 9 ten, 10 jack, 11 queen, 12 king).
(function (root) {
  'use strict';
  function shuffled(list, rnd) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const pick = (list, rnd) => list[Math.min(list.length - 1, Math.floor(Math.max(0, rnd()) * list.length))];

  // ---------- cards ----------
  const SUITS = ['♣', '♦', '♠', '♥'];
  const SUIT_NAMES = ['clubs', 'diamonds', 'spades', 'hearts'];
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const RANK_NAMES = ['ace', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king'];
  const cards = {
    suit: (c) => Math.floor(c / 13),
    rank: (c) => c % 13,
    red: (c) => Math.floor(c / 13) % 2 === 1, // diamonds and hearts
    label: (c) => RANKS[c % 13] + SUITS[Math.floor(c / 13)],
    name: (c) => `${RANK_NAMES[c % 13]} of ${SUIT_NAMES[Math.floor(c / 13)]}`,
    deck: (rnd) => shuffled([...Array(52).keys()], rnd),
    SUITS,
  };

  // ---------- X and O ----------
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const xo = {
    start: (first = 1) => ({ b: Array(9).fill(0), turn: first, win: null }),
    // { who: 1 | 2, line } for three in a row, { who: 0 } for a full board, else null
    winner(b) {
      for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[1]] === b[l[2]]) return { who: b[l[0]], line: l };
      return b.every(Boolean) ? { who: 0, line: [] } : null;
    },
    play(s, i) {
      if (s.win || s.b[i] || i < 0 || i > 8) return s;
      const b = [...s.b];
      b[i] = s.turn;
      return { b, turn: s.turn === 1 ? 2 : 1, win: xo.winner(b) };
    },
    // perfect play by minimax (the board is small enough to search fully)
    score(b, me, toMove) {
      const w = xo.winner(b);
      if (w) return w.who === 0 ? 0 : w.who === me ? 10 : -10;
      let best = toMove === me ? -Infinity : Infinity;
      for (let i = 0; i < 9; i++) {
        if (b[i]) continue;
        b[i] = toMove;
        const v = xo.score(b, me, toMove === 1 ? 2 : 1) * 0.9;
        b[i] = 0;
        best = toMove === me ? Math.max(best, v) : Math.min(best, v);
      }
      return best;
    },
    // the computer's move. 'hard' never loses; 'easy' takes a win or blocks one, otherwise plays at random
    best(s, level, rnd) {
      const me = s.turn, them = me === 1 ? 2 : 1, open = s.b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
      if (!open.length) return -1;
      const wins = (who) => open.find((i) => { const b = [...s.b]; b[i] = who; const w = xo.winner(b); return w && w.who === who; });
      if (level === 'easy') {
        const w = wins(me); if (w != null) return w;
        const blk = wins(them); if (blk != null && rnd() < 0.7) return blk;
        return pick(open, rnd);
      }
      let top = -Infinity, choices = [];
      for (const i of open) {
        const b = [...s.b]; b[i] = me;
        const v = xo.score(b, me, them);
        if (v > top + 1e-9) { top = v; choices = [i]; } else if (Math.abs(v - top) < 1e-9) choices.push(i);
      }
      return pick(choices, rnd);
    },
  };

  // ---------- Dice: Pig against the computer ----------
  // Roll as often as you like; a 1 loses what you rolled this turn. Hold to bank it. First to 100.
  const PIG_GOAL = 100;
  const pig = {
    GOAL: PIG_GOAL,
    start: (first = 1) => ({ score: [0, 0, 0], turn: first, pot: 0, last: 0, win: 0 }),
    // `value` is the die (1..6), rolled by the caller
    roll(s, value) {
      if (s.win || !(value >= 1 && value <= 6)) return s;
      if (value === 1) return { ...s, pot: 0, last: 1, turn: s.turn === 1 ? 2 : 1 };
      const pot = s.pot + value;
      // reaching the goal wins at once
      if (s.score[s.turn] + pot >= PIG_GOAL) { const score = [...s.score]; score[s.turn] += pot; return { ...s, score, pot: 0, last: value, win: s.turn }; }
      return { ...s, pot, last: value };
    },
    hold(s) {
      if (s.win) return s;
      const score = [...s.score];
      score[s.turn] += s.pot;
      return { ...s, score, pot: 0, last: 0, turn: s.turn === 1 ? 2 : 1, win: score[s.turn] >= PIG_GOAL ? s.turn : 0 };
    },
    // the computer keeps rolling until it has 20 this turn, more when behind and near the end
    aiRolls(s) {
      const me = s.turn, them = me === 1 ? 2 : 1;
      if (s.score[me] + s.pot >= PIG_GOAL) return false;
      if (s.score[them] >= 80) return true; // the other side is about to win: keep going
      const aim = s.score[them] - s.score[me] > 30 ? 25 : 20;
      return s.pot < aim;
    },
  };
  // a roll of n dice of `sides` sides
  const dice = {
    SIDES: [4, 6, 8, 10, 12, 20],
    roll(n, sides, rnd) {
      const k = Math.min(10, Math.max(1, Math.floor(n) || 1)), d = dice.SIDES.includes(sides) ? sides : 6;
      const values = Array.from({ length: k }, () => 1 + Math.min(d - 1, Math.floor(rnd() * d)));
      return { values, total: values.reduce((a, b) => a + b, 0), sides: d };
    },
  };

  // ---------- Solitaire (Klondike, draw one) ----------
  // tab: seven piles of { c, up }; stock (face down, last is the top); waste (last is the top);
  // found: four piles, one per suit, built ace to king.
  const klondike = {
    deal(rnd) {
      const d = cards.deck(rnd), tab = [];
      let k = 0;
      for (let i = 0; i < 7; i++) { const pile = []; for (let j = 0; j <= i; j++) pile.push({ c: d[k++], up: j === i }); tab.push(pile); }
      return { tab, stock: d.slice(k), waste: [], found: [[], [], [], []], moves: 0, passes: 0 };
    },
    // whether card c can go on the foundation pile f (its own suit, the next rank)
    canFound(s, c, f) { const p = s.found[f]; return cards.suit(c) === f && cards.rank(c) === p.length; },
    // whether card c can go on tableau pile t (a king on an empty pile, else one lower in the other colour)
    canStack(s, c, t) {
      const p = s.tab[t];
      if (!p.length) return cards.rank(c) === 12;
      const top = p[p.length - 1];
      return top.up && cards.red(top.c) !== cards.red(c) && cards.rank(top.c) === cards.rank(c) + 1;
    },
    // turn the stock's top card onto the waste; an empty stock takes the waste back
    draw(s) {
      if (s.stock.length) return { ...s, stock: s.stock.slice(0, -1), waste: [...s.waste, s.stock[s.stock.length - 1]], moves: s.moves + 1 };
      if (!s.waste.length) return s;
      return { ...s, stock: [...s.waste].reverse(), waste: [], moves: s.moves + 1, passes: s.passes + 1 };
    },
    // the cards a move would carry: from { kind: 'waste' } | { kind: 'found', i } | { kind: 'tab', i, at }
    carried(s, from) {
      if (from.kind === 'waste') return s.waste.length ? [s.waste[s.waste.length - 1]] : [];
      if (from.kind === 'found') { const p = s.found[from.i]; return p.length ? [p[p.length - 1]] : []; }
      const p = s.tab[from.i] || [];
      if (!(from.at >= 0 && from.at < p.length) || !p[from.at].up) return [];
      return p.slice(from.at).map((x) => x.c);
    },
    // move to { kind: 'found', i } or { kind: 'tab', i }; returns the new state, or null if not allowed
    move(s, from, to) {
      const run = klondike.carried(s, from);
      if (!run.length) return null;
      if (to.kind === 'found') { if (run.length !== 1 || !klondike.canFound(s, run[0], to.i)) return null; }
      else if (to.kind === 'tab') { if ((from.kind === 'tab' && from.i === to.i) || !klondike.canStack(s, run[0], to.i)) return null; }
      else return null;
      const n = { ...s, tab: s.tab.map((p) => p.map((x) => ({ ...x }))), waste: [...s.waste], found: s.found.map((p) => [...p]), moves: s.moves + 1 };
      if (from.kind === 'waste') n.waste.pop();
      else if (from.kind === 'found') n.found[from.i].pop();
      else { n.tab[from.i].splice(from.at); const p = n.tab[from.i]; if (p.length) p[p.length - 1].up = true; }
      if (to.kind === 'found') n.found[to.i].push(run[0]);
      else for (const c of run) n.tab[to.i].push({ c, up: true });
      return n;
    },
    // a single card sent home if it can go: the foundation for its suit
    home(s, from) {
      const run = klondike.carried(s, from);
      if (run.length !== 1) return null;
      return klondike.move(s, from, { kind: 'found', i: cards.suit(run[0]) });
    },
    won: (s) => s.found.every((p) => p.length === 13),
    // everything is face up and the stock and waste are empty: the rest can be played out
    solvable: (s) => !s.stock.length && !s.waste.length && s.tab.every((p) => p.every((x) => x.up)),
    // plays one card home if any can go (for Finish); null when none can
    autoStep(s) {
      for (let i = 0; i < 7; i++) { const p = s.tab[i]; if (p.length) { const n = klondike.home(s, { kind: 'tab', i, at: p.length - 1 }); if (n) return n; } }
      return s.waste.length ? klondike.home(s, { kind: 'waste' }) : null;
    },
  };

  // ---------- Snap ----------
  // You (1) and the computer (2) each hold half the deck face down and turn cards onto one pile in
  // turn. When the top two cards match in rank, the first to call Snap takes the pile. A wrong call
  // gives your top card to the other side. Whoever runs out of cards loses.
  const snap = {
    deal(rnd) { const d = cards.deck(rnd); return { hands: [null, d.filter((_, i) => i % 2 === 0), d.filter((_, i) => i % 2 === 1)], pile: [], turn: 1, win: 0, last: null }; },
    isSnap: (s) => s.pile.length >= 2 && cards.rank(s.pile[s.pile.length - 1]) === cards.rank(s.pile[s.pile.length - 2]),
    flip(s) {
      if (s.win) return s;
      const who = s.turn, other = who === 1 ? 2 : 1;
      if (!s.hands[who].length) return { ...s, win: other };
      const hands = [null, [...s.hands[1]], [...s.hands[2]]];
      const c = hands[who].shift();
      // a side whose turn comes with no cards left has lost (it can still snap before then)
      return { ...s, hands, pile: [...s.pile, c], turn: other, last: null };
    },
    // `who` calls Snap
    call(s, who) {
      if (s.win) return s;
      const other = who === 1 ? 2 : 1, hands = [null, [...s.hands[1]], [...s.hands[2]]];
      if (snap.isSnap(s)) {
        hands[who].push(...s.pile);
        return { ...s, hands, pile: [], turn: who, last: { who, ok: true }, win: hands[other].length ? 0 : who };
      }
      if (hands[who].length) hands[other].push(hands[who].shift());
      return { ...s, hands, last: { who, ok: false }, win: hands[who].length ? 0 : other };
    },
    // how long the computer takes to call a snap, by level
    reactMs: (level, rnd) => ({ easy: 1100, medium: 750, hard: 480 }[level] || 750) + Math.floor(rnd() * 350),
  };

  // ---------- Hearts ----------
  // Four players, you are 0 and play goes 0, 1, 2, 3 (to your left). Each heart is a point and the
  // queen of spades thirteen. Low score wins when anyone reaches 100.
  const QS = 2 * 13 + 11; // the queen of spades
  const TWO_CLUBS = 1;
  const hv = (c) => (cards.rank(c) === 0 ? 13 : cards.rank(c)); // aces high in Hearts
  const points = (c) => (c === QS ? 13 : cards.suit(c) === 3 ? 1 : 0);
  const bySuitRank = (a, b) => cards.suit(a) - cards.suit(b) || hv(a) - hv(b);
  const PASS_DIRS = ['left', 'right', 'across', 'none'];
  const hearts = {
    QS, TWO_CLUBS, points, value: hv, END: 100,
    // a new round: `round` counts from 0 and sets the passing direction
    deal(rnd, scores = [0, 0, 0, 0], round = 0) {
      const d = cards.deck(rnd);
      const hands = [0, 1, 2, 3].map((p) => d.filter((_, i) => i % 4 === p).sort(bySuitRank));
      const pass = PASS_DIRS[round % 4];
      const s = { hands, round, pass, passing: pass !== 'none', trick: [], leader: 0, turn: 0, taken: [[], [], [], []], broken: false, tricks: 0, scores: [...scores], last: null, over: false };
      return pass === 'none' ? hearts.lead2c(s) : s;
    },
    lead2c(s) { const p = s.hands.findIndex((h) => h.includes(TWO_CLUBS)); return { ...s, passing: false, leader: p, turn: p }; },
    passTo(p, dir) { return dir === 'left' ? (p + 1) % 4 : dir === 'right' ? (p + 3) % 4 : (p + 2) % 4; },
    // the three cards a computer player passes: the dangerous spades, then high hearts, then high cards
    aiPass(hand) {
      const rank = (c) => (c === QS ? 100 : cards.suit(c) === 2 && hv(c) > 11 ? 90 + hv(c) : cards.suit(c) === 3 ? 40 + hv(c) : hv(c));
      return [...hand].sort((a, b) => rank(b) - rank(a)).slice(0, 3);
    },
    // everyone passes three: picks[p] is the three cards player p gives
    pass(s, picks) {
      const hands = s.hands.map((h, p) => h.filter((c) => !picks[p].includes(c)));
      for (let p = 0; p < 4; p++) hands[hearts.passTo(p, s.pass)].push(...picks[p]);
      return hearts.lead2c({ ...s, hands: hands.map((h) => h.sort(bySuitRank)) });
    },
    // the cards player p may play now
    legal(s, p) {
      const h = s.hands[p];
      if (s.passing || s.over || s.turn !== p || !h.length) return [];
      const first = s.tricks === 0;
      if (!s.trick.length) {
        if (first) return h.includes(TWO_CLUBS) ? [TWO_CLUBS] : [];
        const ok = h.filter((c) => s.broken || cards.suit(c) !== 3);
        return ok.length ? ok : h; // only hearts left: they may lead one
      }
      const led = cards.suit(s.trick[0].c), follow = h.filter((c) => cards.suit(c) === led);
      if (follow.length) return follow;
      if (first) { const clean = h.filter((c) => !points(c)); if (clean.length) return clean; } // no points on the first trick unless that is all you have
      return h;
    },
    // who takes the trick: the highest card of the suit led
    winner(trick) {
      const led = cards.suit(trick[0].c);
      return trick.reduce((w, t) => (cards.suit(t.c) === led && hv(t.c) > hv(w.c) ? t : w), trick[0]).p;
    },
    play(s, p, c) {
      if (!hearts.legal(s, p).includes(c)) return null;
      const n = { ...s, hands: s.hands.map((h, i) => (i === p ? h.filter((x) => x !== c) : h)), trick: [...s.trick, { p, c }], broken: s.broken || cards.suit(c) === 3, last: null };
      if (n.trick.length < 4) return { ...n, turn: (p + 1) % 4 };
      const w = hearts.winner(n.trick), taken = n.taken.map((t, i) => (i === w ? [...t, ...n.trick.map((x) => x.c)] : t));
      const done = { ...n, taken, trick: [], leader: w, turn: w, tricks: n.tricks + 1, last: { trick: n.trick, winner: w } };
      return done.tricks === 13 ? hearts.endRound(done) : done;
    },
    // round points; whoever took all 26 "shoots the moon" and everyone else gets 26
    roundPoints(taken) {
      const pts = taken.map((t) => t.reduce((a, c) => a + points(c), 0));
      const moon = pts.indexOf(26);
      return moon >= 0 ? pts.map((_, i) => (i === moon ? 0 : 26)) : pts;
    },
    endRound(s) {
      const add = hearts.roundPoints(s.taken), scores = s.scores.map((v, i) => v + add[i]);
      return { ...s, scores, roundAdd: add, over: Math.max(...scores) >= hearts.END };
    },
    // the winners when the game is over: lowest score (ties share it)
    leaders: (scores) => { const lo = Math.min(...scores); return scores.map((v, i) => (v === lo ? i : -1)).filter((i) => i >= 0); },
    // a computer player's card: duck under the trick when it can, dump the queen and hearts when void
    aiPlay(s, p) {
      const ok = hearts.legal(s, p);
      if (!ok.length) return -1;
      if (ok.length === 1) return ok[0];
      const low = (list) => list.reduce((a, b) => (hv(b) < hv(a) ? b : a));
      const high = (list) => list.reduce((a, b) => (hv(b) > hv(a) ? b : a));
      if (!s.trick.length) {
        const safe = ok.filter((c) => !(cards.suit(c) === 2 && hv(c) >= 12) && cards.suit(c) !== 3);
        return low(safe.length ? safe : ok);
      }
      const led = cards.suit(s.trick[0].c);
      const following = cards.suit(ok[0]) === led;
      if (following) {
        const top = Math.max(...s.trick.filter((t) => cards.suit(t.c) === led).map((t) => hv(t.c)));
        const under = ok.filter((c) => hv(c) < top);
        if (under.length) return high(under); // the highest card that still loses the trick
        const pts = s.trick.reduce((a, t) => a + points(t.c), 0);
        if (s.trick.length === 3 && !pts) { const notQ = ok.filter((c) => c !== QS); return high(notQ.length ? notQ : ok); } // last and nothing in it: win cheaply with a high card
        const notQ = ok.filter((c) => c !== QS);
        return low(notQ.length ? notQ : ok);
      }
      if (ok.includes(QS)) return QS;
      const hs = ok.filter((c) => cards.suit(c) === 3);
      return high(hs.length ? hs : ok);
    },
  };

  // ---------- Flashcard quiz ----------
  // Multiple choice from flashcards: each question shows a card's front, its back and three other
  // backs. Cards with the same back as another are kept out of each other's choices.
  const quiz = {
    MIN: 4,
    make(cardsIn, n, rnd) {
      const pool = cardsIn.filter((c) => c && String(c.front || '').trim() && String(c.back || '').trim());
      const backs = [...new Set(pool.map((c) => c.back.trim()))];
      if (backs.length < quiz.MIN) return null;
      return shuffled(pool, rnd).slice(0, Math.max(1, n)).map((c) => {
        const right = c.back.trim();
        const wrong = shuffled(backs.filter((b) => b !== right), rnd).slice(0, quiz.MIN - 1);
        const options = shuffled([right, ...wrong], rnd);
        return { id: c.id, front: c.front, options, correct: options.indexOf(right) };
      });
    },
    start: (questions) => ({ qs: questions, at: 0, score: 0, streak: 0, bestStreak: 0, picked: null, missed: [] }),
    answer(s, i) {
      if (s.picked != null || s.at >= s.qs.length) return s;
      const ok = i === s.qs[s.at].correct, streak = ok ? s.streak + 1 : 0;
      return { ...s, picked: i, score: s.score + (ok ? 1 : 0), streak, bestStreak: Math.max(s.bestStreak, streak), missed: ok ? s.missed : [...s.missed, s.qs[s.at].id] };
    },
    next: (s) => (s.picked == null ? s : { ...s, at: s.at + 1, picked: null }),
    done: (s) => s.at >= s.qs.length,
  };

  const api = { cards, xo, pig, dice, klondike, snap, hearts, quiz };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Games3 = api;
})(typeof self !== 'undefined' ? self : this);
