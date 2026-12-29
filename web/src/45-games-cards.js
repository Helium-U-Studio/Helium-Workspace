  // ---------- the third set of games (2.7): X and O, Dice, Solitaire, Snap, Hearts ----------
  // Rules are in games3.js. Each is a pane of the Games card, built once with it. Results are kept
  // in settings.games (xo, pig, sol, snap, hearts). The computer's moves and Snap's turning wait on
  // one timeout per game; every one is cleared when its tab is left (cardsTabShown), and Snap's
  // turning also stops whenever the Games card cannot be seen.
  const gz = { quiz: null, xo: null, xoTimer: 0, pig: null, pigTimer: 0, roll: null, sol: null, solSel: null, solUndo: [], solAt: 0, solEnd: 0, solTimer: 0, snap: null, snapTimer: 0, snapReact: 0, snapRun: false, hearts: null, hTimer: 0, hPick: [], hShow: false };
  const SOL_UNDO_MAX = 200;
  const XO_THINK_MS = 350;
  const PIG_STEP_MS = 650;
  const SNAP_PACE_MS = { easy: 1300, medium: 1000, hard: 800 };
  const HEARTS_STEP_MS = 420;
  const HEARTS_SHOW_MS = 900; // a finished trick stays on the table this long
  const SEATS = ['You', 'Left', 'Across', 'Right'];
  const czPane = (id) => { const p = el('div', 'g-pane'); p.dataset.game = id; return p; };
  const czFresh = (fn, label = 'New game') => { const b = el('button', 'btn ghost wg-mini', label); b.type = 'button'; b.onclick = fn; return b; };
  const czSeen = (tab) => gameSeen(tab);
  const czRec = (key, init) => { const g = gBest(); g[key] = g[key] && typeof g[key] === 'object' ? g[key] : init; return g[key]; };
  // one playing card as a button: rank and suit, red or black, or its back
  function pcard(c, opts = {}) {
    const b = el('button', 'pc' + (opts.back ? ' back' : Games3.cards.red(c) ? ' red' : '') + (opts.sel ? ' sel' : ''));
    b.type = 'button'; if (!opts.back) b.dataset.c = String(c);
    if (opts.back) { b.setAttribute('aria-label', opts.label || 'face-down card'); b.tabIndex = opts.focus ? 0 : -1; }
    else {
      const lab = Games3.cards.label(c);
      b.append(el('b', null, lab.slice(0, -1)), el('i', null, lab.slice(-1)));
      b.setAttribute('aria-label', Games3.cards.name(c));
    }
    if (opts.disabled) b.disabled = true;
    return b;
  }
  const slot = (label) => { const s = el('button', 'pc slot'); s.type = 'button'; s.setAttribute('aria-label', label); return s; };

  // ---- Tic-tac-toe (called X and O until 3.7.0) ----
  // Against the computer, or two people taking turns at one board (xoLevel: 'two')
  const xoTwo = () => gBest().xoLevel === 'two';
  function xoPaint(p) {
    const s = gz.xo, two = xoTwo(), line = new Set(s.win ? s.win.line : []), rec = czRec(two ? 'xo2' : 'xo', { w: 0, l: 0, d: 0 });
    p.dataset.turn = s.win ? '' : String(s.turn);
    p.querySelectorAll('.xo-cell').forEach((b, i) => {
      const mark = s.b[i] === 1 ? '✕' : s.b[i] === 2 ? '○' : ''; if (mark && !b.textContent) glideIn(b, 'scale(.72)', 200); b.textContent = mark;
      b.className = 'xo-cell' + (s.b[i] ? ` p${s.b[i]}` : '') + (line.has(i) ? ' win' : '');
      b.disabled = !!s.b[i] || !!s.win || (s.turn !== 1 && !two);
      b.setAttribute('aria-label', `Square ${i + 1}: ${s.b[i] ? (two ? (s.b[i] === 1 ? 'cross' : 'nought') : s.b[i] === 1 ? 'yours' : 'the computer’s') : 'empty'}`);
    });
    p.querySelector('.xo-note').textContent = two ? (s.win ? (s.win.who ? `${s.win.who === 1 ? '✕' : '○'} wins!` : 'A draw.') : `${s.turn === 1 ? '✕' : '○'} to play`) : s.win ? (s.win.who === 1 ? 'You win!' : s.win.who === 2 ? 'The computer wins.' : 'A draw.') : s.turn === 1 ? 'Your turn (you are ✕): click a square or press 1–9' : 'Thinking…';
    p.querySelector('.xo-best').textContent = two ? `✕ ${rec.w} · ○ ${rec.l} · Draws ${rec.d}` : `You ${rec.w} · Computer ${rec.l} · Draws ${rec.d}`;
  }
  function xoAfter(p) {
    const s = gz.xo, two = xoTwo();
    if (s.win) {
      const rec = czRec(two ? 'xo2' : 'xo', { w: 0, l: 0, d: 0 });
      if (two) { if (s.win.who === 1) rec.w++; else if (s.win.who === 2) rec.l++; else rec.d++; sfx('win'); } else if (s.win.who === 1) { rec.w++; sfx('win'); nar('win'); petReact('Three in a row!'); } else if (s.win.who === 2) { rec.l++; sfx('lose'); nar('lose'); } else rec.d++;
      gSave();
    }
    xoPaint(p);
    if (!s.win && s.turn === 2 && !two) {
      clearTimeout(gz.xoTimer);
      gz.xoTimer = setTimeout(() => {
        gz.xoTimer = 0;
        if (!gz.xo || gz.xo.win || gz.xo.turn !== 2) return;
        gz.xo = Games3.xo.play(gz.xo, Games3.xo.best(gz.xo, gBest().xoLevel === 'easy' ? 'easy' : 'hard', Math.random));
        sfx('click');
        xoAfter(p);
      }, XO_THINK_MS);
    }
  }
  function xoNew(p) {
    clearTimeout(gz.xoTimer); gz.xoTimer = 0;
    const g = gBest();
    g.xoFirst = g.xoFirst === 2 ? 1 : 2; // who starts takes turns
    gz.xo = Games3.xo.start(g.xoFirst);
    gSave();
    xoAfter(p);
  }
  function xoPane() {
    const p = czPane('xo');
    const grid = el('div', 'xo-grid');
    const play = (i) => { if ((gz.xo.turn !== 1 && !xoTwo()) || gz.xo.win || gz.xo.b[i]) return; gz.xo = Games3.xo.play(gz.xo, i); sfx('click'); xoAfter(p); };
    for (let i = 0; i < 9; i++) { const b = el('button', 'xo-cell'); b.type = 'button'; b.onclick = () => play(i); grid.append(b); }
    p.addEventListener('keydown', (e) => { if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); play(Number(e.key) - 1); } });
    const level = el('select', 'input wg-mini g-level');
    level.setAttribute('aria-label', 'Who plays');
    for (const [v, t] of [['hard', 'Computer: never loses'], ['easy', 'Computer: easy'], ['two', 'Two players']]) { const o = el('option', null, t); o.value = v; level.append(o); }
    level.value = ['easy', 'two'].includes(gBest().xoLevel) ? gBest().xoLevel : 'hard';
    level.onchange = () => { gBest().xoLevel = level.value; gSave(); xoNew(p); };
    const top = el('div', 'g-top');
    top.append(el('span', 'set-hint xo-note'), level);
    const foot = el('div', 'fg-foot');
    foot.append(el('span', 'set-hint xo-best'), czFresh(() => xoNew(p)));
    p.append(top, grid, foot);
    gz.xo = Games3.xo.start(1);
    xoPaint(p);
    return p;
  }

  // ---- Dice: a roller, and Pig against the computer ----
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function die(v, sides) {
    const d = el('span', 'die' + (sides === 6 ? ' d6' : ''));
    d.setAttribute('role', 'img');
    d.setAttribute('aria-label', `${v}`);
    if (sides === 6) for (let i = 0; i < 9; i++) d.append(el('span', PIPS[v].includes(i) ? 'pip on' : 'pip'));
    else { d.textContent = String(v); d.title = `d${sides}`; }
    return d;
  }
  function pigPaint(p) {
    const s = gz.pig, rec = czRec('pig', { w: 0, l: 0 });
    p.querySelector('.pig-you').style.width = `${Math.min(100, s.score[1])}%`;
    p.querySelector('.pig-cpu').style.width = `${Math.min(100, s.score[2])}%`;
    p.querySelector('.pig-you-n').textContent = `You ${s.score[1]}${s.turn === 1 && s.pot ? ` (+${s.pot})` : ''}`;
    p.querySelector('.pig-cpu-n').textContent = `Computer ${s.score[2]}${s.turn === 2 && s.pot ? ` (+${s.pot})` : ''}`;
    const face = p.querySelector('.pig-die');
    face.replaceChildren(...(s.last ? [die(s.last, 6)] : []));
    const mine = s.turn === 1 && !s.win;
    p.querySelector('.pig-roll').disabled = !mine;
    p.querySelector('.pig-hold').disabled = !mine || !s.pot;
    p.querySelector('.pig-note').textContent = s.win ? (s.win === 1 ? 'You reach 100. You win!' : 'The computer reaches 100.') : s.last === 1 ? (s.turn === 1 ? 'The computer rolled a 1. Your turn.' : 'A 1: you lose this turn’s points.') : mine ? 'Roll, or Hold to bank what you rolled. A 1 loses the turn.' : 'The computer is rolling…';
    p.querySelector('.pig-best').textContent = `You ${rec.w} · Computer ${rec.l}`;
  }
  function pigEnd() {
    const rec = czRec('pig', { w: 0, l: 0 });
    if (gz.pig.win === 1) { rec.w++; sfx('win'); nar('win'); petReact('Pig champion!'); } else { rec.l++; sfx('lose'); nar('lose'); }
    gSave();
  }
  function pigAi(p) {
    clearTimeout(gz.pigTimer);
    gz.pigTimer = setTimeout(() => {
      gz.pigTimer = 0;
      const s = gz.pig;
      if (!s || s.win || s.turn !== 2) return;
      if (Games3.pig.aiRolls(s)) { gz.pig = Games3.pig.roll(s, 1 + Math.floor(Math.random() * 6)); sfx('dice'); } else { gz.pig = Games3.pig.hold(s); sfx('click'); }
      if (gz.pig.win) pigEnd();
      if (p.isConnected) pigPaint(p);
      if (!gz.pig.win && gz.pig.turn === 2) pigAi(p);
    }, PIG_STEP_MS);
  }
  function dicePane() {
    const p = czPane('dice');
    // the roller
    const roller = el('div', 'dice-roller');
    const count = el('select', 'input wg-mini'); count.setAttribute('aria-label', 'How many dice');
    for (let n = 1; n <= 6; n++) { const o = el('option', null, `${n} ${n === 1 ? 'die' : 'dice'}`); o.value = String(n); count.append(o); }
    const sides = el('select', 'input wg-mini'); sides.setAttribute('aria-label', 'Sides');
    for (const d of Games3.dice.SIDES) { const o = el('option', null, `d${d}`); o.value = String(d); sides.append(o); }
    count.value = '2'; sides.value = '6';
    const roll = el('button', 'btn primary wg-mini', 'Roll'); roll.type = 'button';
    const out = el('div', 'dice-out'); out.setAttribute('aria-live', 'polite');
    roll.onclick = () => {
      gz.roll = Games3.dice.roll(Number(count.value), Number(sides.value), Math.random);
      sfx('dice');
      out.replaceChildren(...gz.roll.values.map((v) => die(v, gz.roll.sides)), el('b', 'dice-total', gz.roll.values.length > 1 ? `= ${gz.roll.total}` : ''));
    };
    roller.append(count, sides, roll, out);
    // Pig
    const pig = el('div', 'pig');
    pig.append(el('h4', 'g-sub', 'Pig: first to 100'));
    const bars = el('div', 'pig-bars');
    for (const who of ['you', 'cpu']) { const row = el('div', 'pig-row'); const bar = el('div', 'pig-bar'); bar.append(el('div', `pig-fill pig-${who}`)); row.append(el('span', `set-hint pig-${who}-n`), bar); bars.append(row); }
    const acts = el('div', 'pig-acts');
    const r = el('button', 'btn wg-mini pig-roll', 'Roll'); r.type = 'button';
    const h = el('button', 'btn wg-mini pig-hold', 'Hold'); h.type = 'button';
    r.onclick = () => { if (gz.pig.turn !== 1 || gz.pig.win) return; gz.pig = Games3.pig.roll(gz.pig, 1 + Math.floor(Math.random() * 6)); sfx('dice'); if (gz.pig.win) pigEnd(); pigPaint(p); if (gz.pig.turn === 2 && !gz.pig.win) pigAi(p); };
    h.onclick = () => { if (gz.pig.turn !== 1 || !gz.pig.pot) return; gz.pig = Games3.pig.hold(gz.pig); sfx('click'); if (gz.pig.win) pigEnd(); pigPaint(p); if (gz.pig.turn === 2 && !gz.pig.win) pigAi(p); };
    acts.append(el('span', 'pig-die'), r, h);
    pig.append(bars, acts);
    const foot = el('div', 'fg-foot');
    foot.append(el('span', 'set-hint pig-note'), el('span', 'set-hint pig-best'), czFresh(() => { clearTimeout(gz.pigTimer); gz.pigTimer = 0; gz.pig = Games3.pig.start(1); pigPaint(p); }));
    p.append(roller, pig, foot);
    gz.pig = Games3.pig.start(1);
    pigPaint(p);
    return p;
  }

  // ---- Solitaire (Klondike, draw one) ----
  // Click a card, then where it goes; double-click (or Enter twice) sends a card home.
  const solSecs = () => (gz.solAt ? Math.floor(((gz.solEnd || Date.now()) - gz.solAt) / 1000) : 0);
  function solDo(p, next) {
    if (!next) { sfx('click', 0.3); gz.solSel = null; return solPaint(p); }
    gz.solUndo.push(gz.sol);
    if (gz.solUndo.length > SOL_UNDO_MAX) gz.solUndo.shift();
    gz.sol = next;
    gz.solSel = null;
    if (!gz.solAt) { gz.solAt = Date.now(); solClock(p); }
    sfx('card');
    if (Games3.klondike.won(gz.sol) && !gz.solEnd) {
      gz.solEnd = Date.now();
      const rec = czRec('sol', { played: 0, won: 0, best: 0 });
      rec.won++;
      if (!rec.best || solSecs() < rec.best) rec.best = solSecs();
      gSave();
      sfx('win');
      petReact('Solitaire solved!');
    }
    solPaint(p);
  }
  function solClock(p) {
    clearTimeout(gz.solTimer);
    gz.solTimer = setTimeout(() => { gz.solTimer = 0; if (!p.isConnected || gz.solEnd || !gz.solAt) return; if (czSeen('sol')) p.querySelector('.sol-note').textContent = solStatus(); solClock(p); }, 1000);
  }
  const solStatus = () => (gz.solEnd ? `Solved in ${gz.sol.moves} moves, ${solSecs()} s!` : `${gz.sol.moves} moves · ${solSecs()} s`);
  function solPick(p, from) {
    const s = gz.sol, sel = gz.solSel;
    if (sel) {
      // a second click: the place to put it
      if (from.kind === 'tab' || from.kind === 'found') {
        const same = sel.kind === from.kind && sel.i === from.i && (sel.at === from.at || from.kind === 'found');
        if (same) return solDo(p, Games3.klondike.home(s, sel)); // the same card twice: home
        const to = from.kind === 'found' ? { kind: 'found', i: from.i } : { kind: 'tab', i: from.i };
        const n = Games3.klondike.move(s, sel, to);
        if (n) return solDo(p, n);
      }
      gz.solSel = null;
    }
    if (Games3.klondike.carried(s, from).length) gz.solSel = from;
    solPaint(p);
  }
  /** Cards that were elsewhere before `paint` glide to where they are after it (3.8). */
  function cardsGlide(p, paint) {
    if (calmMotion() || !czSeen(p.dataset.game)) { paint(); return; }
    const from = new Map(); for (const b of p.querySelectorAll('.pc[data-c]')) from.set(b.dataset.c, b.getBoundingClientRect());
    const zoom = parseFloat(p.style.zoom) || 1; paint(); let late = 0;
    for (const b of p.querySelectorAll('.pc[data-c]')) { const a = from.get(b.dataset.c); if (!a) { if (from.size) glideIn(b, 'scaleX(.2)', 170); continue; } const r = b.getBoundingClientRect(), x = (a.left - r.left) / zoom, y = (a.top - r.top) / zoom; if (Math.abs(x) + Math.abs(y) < 2) continue; b.style.zIndex = String(50 + late++); glideIn(b, `translate(${x}px, ${y}px)`, 210); setTimeout(() => { b.style.zIndex = ''; }, 215); }
  }
  const solPaint = (p) => cardsGlide(p, () => solDraw(p));
  function solDraw(p) {
    const s = gz.sol, sel = gz.solSel;
    const isSel = (f) => sel && sel.kind === f.kind && sel.i === f.i && (f.kind !== 'tab' || f.at >= sel.at);
    const top = p.querySelector('.sol-top'), tab = p.querySelector('.sol-tab');
    top.replaceChildren();
    const stock = s.stock.length ? pcard(0, { back: true, focus: true, label: `Stock, ${s.stock.length} cards: turn one over` }) : slot(s.waste.length ? 'Turn the waste back over' : 'Stock is empty');
    stock.classList.add('sol-stock');
    stock.onclick = () => solDo(p, Games3.klondike.draw(s).moves !== s.moves ? Games3.klondike.draw(s) : null);
    const wf = { kind: 'waste' };
    const waste = s.waste.length ? pcard(s.waste[s.waste.length - 1], { sel: isSel(wf) }) : slot('Waste is empty');
    if (s.waste.length) { waste.onclick = () => solPick(p, wf); waste.ondblclick = () => solDo(p, Games3.klondike.home(s, wf)); }
    top.append(stock, waste, el('span', 'sol-gap'));
    for (let i = 0; i < 4; i++) {
      const f = s.found[i], ff = { kind: 'found', i };
      const b = f.length ? pcard(f[f.length - 1], { sel: isSel(ff) }) : slot(`Foundation for ${['clubs', 'diamonds', 'spades', 'hearts'][i]}`);
      if (!f.length) b.textContent = Games3.cards.SUITS[i];
      b.classList.add('sol-found');
      b.onclick = () => solPick(p, ff);
      top.append(b);
    }
    tab.replaceChildren();
    s.tab.forEach((pile, i) => {
      const col = el('div', 'sol-col');
      col.style.setProperty('--n', String(pile.length));
      if (!pile.length) { const e = slot(`Empty pile ${i + 1}: a king can go here`); e.onclick = () => solPick(p, { kind: 'tab', i, at: 0 }); col.append(e); }
      let y = 0;
      pile.forEach((x, at) => {
        const f = { kind: 'tab', i, at };
        const b = x.up ? pcard(x.c, { sel: isSel(f) }) : pcard(0, { back: true });
        b.style.top = `calc(${y} * var(--fan))`;
        y += x.up ? 1 : 0.35;
        if (x.up) { b.onclick = () => solPick(p, f); b.ondblclick = () => solDo(p, Games3.klondike.home(gz.sol, { kind: 'tab', i, at: gz.sol.tab[i].length - 1 })); }
        else b.onclick = () => solPick(p, { kind: 'tab', i, at: pile.length - 1 });
        col.append(b);
      });
      col.style.setProperty('--h', String(y));
      tab.append(col);
    });
    p.querySelector('.sol-note').textContent = solStatus();
    const rec = czRec('sol', { played: 0, won: 0, best: 0 });
    p.querySelector('.sol-best').textContent = `Won ${rec.won} of ${rec.played}${rec.best ? ` · best ${rec.best} s` : ''}`;
    p.querySelector('.sol-finish').hidden = !Games3.klondike.solvable(s) || Games3.klondike.won(s);
    p.querySelector('.sol-undo').disabled = !gz.solUndo.length || !!gz.solEnd;
  }
  function solNew(p) {
    clearTimeout(gz.solTimer); gz.solTimer = 0;
    gz.sol = Games3.klondike.deal(Math.random);
    gz.solSel = null; gz.solUndo = []; gz.solAt = 0; gz.solEnd = 0;
    czRec('sol', { played: 0, won: 0, best: 0 }).played++;
    gSave();
    sfx('deal');
    solPaint(p);
  }
  function solPane() {
    const p = czPane('sol');
    p.addEventListener('keydown', (e) => { if (e.key === 'Escape' && gz.solSel) { e.preventDefault(); e.stopPropagation(); gz.solSel = null; solPaint(p); } });
    const undo = el('button', 'btn ghost wg-mini sol-undo', 'Undo'); undo.type = 'button';
    undo.onclick = () => { if (gz.solUndo.length) { gz.sol = gz.solUndo.pop(); gz.solSel = null; sfx('card'); solPaint(p); } };
    const finish = el('button', 'btn wg-mini sol-finish', 'Finish'); finish.type = 'button';
    finish.onclick = () => { let s = gz.sol; for (let n; (n = Games3.klondike.autoStep(s));) s = n; solDo(p, s); };
    const foot = el('div', 'fg-foot');
    const right = el('span', 'g-tools');
    right.append(finish, undo, czFresh(() => solNew(p)));
    foot.append(el('span', 'set-hint sol-note'), el('span', 'set-hint sol-best'), right);
    p.append(el('div', 'sol-top'), el('div', 'sol-tab'), foot);
    return p; // dealt when its tab is first opened (cardsTabShown)
  }

  // ---- Snap ----
  function snapPaint(p) {
    const s = gz.snap, rec = czRec('snap', { w: 0, l: 0 });
    const pile = p.querySelector('.snap-pile');
    pile.replaceChildren(...s.pile.slice(-2).map((c, k, a) => { const b = pcard(c); b.tabIndex = -1; if (k === a.length - 1) b.classList.add('top'); return b; }));
    if (!s.pile.length) pile.append(slot('The pile is empty'));
    p.querySelector('.snap-you').textContent = `You: ${s.hands[1].length} cards`;
    p.querySelector('.snap-cpu').textContent = `Computer: ${s.hands[2].length} cards`;
    const call = p.querySelector('.snap-call');
    call.disabled = !!s.win || !gz.snapRun;
    p.querySelector('.snap-go').textContent = s.win ? 'Deal again' : gz.snapRun ? 'Pause' : s.pile.length ? 'Carry on' : 'Start';
    const l = s.last;
    p.querySelector('.snap-note').textContent = s.win ? (s.win === 1 ? 'The computer is out of cards. You win!' : 'You are out of cards. The computer wins.') : l ? (l.ok ? (l.who === 1 ? 'Snap! The pile is yours.' : 'The computer called Snap first.') : l.who === 1 ? 'No match: one of your cards goes to the computer.' : '') : gz.snapRun ? 'Press Snap (or Space) when the top two cards match in rank.' : 'Start, then press Snap (or Space) when the top two match.';
    p.querySelector('.snap-best').textContent = `You ${rec.w} · Computer ${rec.l}`;
  }
  function snapEnd() {
    gz.snapRun = false;
    clearTimeout(gz.snapTimer); gz.snapTimer = 0;
    clearTimeout(gz.snapReact); gz.snapReact = 0;
    const rec = czRec('snap', { w: 0, l: 0 });
    if (gz.snap.win === 1) { rec.w++; sfx('win'); nar('win'); petReact('Snap!'); } else { rec.l++; sfx('lose'); nar('lose'); }
    gSave();
  }
  function snapStop() { gz.snapRun = false; clearTimeout(gz.snapTimer); gz.snapTimer = 0; clearTimeout(gz.snapReact); gz.snapReact = 0; }
  function snapStep(p) {
    clearTimeout(gz.snapTimer);
    const level = gBest().snapLevel || 'medium';
    gz.snapTimer = setTimeout(() => {
      gz.snapTimer = 0;
      if (!gz.snapRun || !p.isConnected) return;
      if (!czSeen('snap')) { snapStop(); snapPaint(p); return; } // out of sight: pause
      gz.snap = Games3.snap.flip(gz.snap);
      sfx('card');
      if (gz.snap.win) { snapEnd(); snapPaint(p); return; }
      // a match: the computer calls after a moment, unless you are quicker
      if (Games3.snap.isSnap(gz.snap)) {
        const at = gz.snap.pile.length;
        clearTimeout(gz.snapReact);
        gz.snapReact = setTimeout(() => {
          gz.snapReact = 0;
          if (!gz.snapRun || gz.snap.pile.length !== at || !Games3.snap.isSnap(gz.snap)) return;
          gz.snap = Games3.snap.call(gz.snap, 2);
          sfx('snap');
          if (gz.snap.win) snapEnd();
          if (p.isConnected) snapPaint(p);
          if (gz.snapRun) snapStep(p);
        }, Games3.snap.reactMs(level, Math.random));
        snapPaint(p);
        return; // turning waits for the call
      }
      snapPaint(p);
      snapStep(p);
    }, SNAP_PACE_MS[level] || SNAP_PACE_MS.medium);
  }
  function snapCall(p) {
    if (!gz.snapRun || gz.snap.win) return;
    const was = Games3.snap.isSnap(gz.snap);
    clearTimeout(gz.snapReact); gz.snapReact = 0;
    gz.snap = Games3.snap.call(gz.snap, 1);
    sfx(was ? 'snap' : 'lose');
    if (gz.snap.win) snapEnd();
    snapPaint(p);
    if (gz.snapRun) snapStep(p);
  }
  function snapPane() {
    const p = czPane('snap');
    p.tabIndex = -1;
    p.addEventListener('keydown', (e) => { if (e.key === ' ' && !e.target.closest('select')) { e.preventDefault(); e.stopPropagation(); snapCall(p); } });
    const level = el('select', 'input wg-mini g-level'); level.setAttribute('aria-label', 'How quick the computer is');
    for (const [v, t] of [['easy', 'Slow computer'], ['medium', 'Quick computer'], ['hard', 'Very quick computer']]) { const o = el('option', null, t); o.value = v; level.append(o); }
    level.value = ['easy', 'medium', 'hard'].includes(gBest().snapLevel) ? gBest().snapLevel : 'medium';
    level.onchange = () => { gBest().snapLevel = level.value; gSave(); };
    const top = el('div', 'g-top');
    top.append(el('span', 'set-hint snap-cpu'), level);
    const table = el('div', 'snap-table');
    table.append(el('div', 'snap-pile'));
    const call = el('button', 'btn primary snap-call', 'Snap!'); call.type = 'button';
    call.onclick = () => snapCall(p);
    const go = el('button', 'btn wg-mini snap-go'); go.type = 'button';
    go.onclick = () => {
      if (gz.snap.win) { gz.snap = Games3.snap.deal(Math.random); sfx('deal'); }
      if (gz.snapRun) snapStop(); else { gz.snapRun = true; snapStep(p); }
      snapPaint(p);
      p.focus();
    };
    const acts = el('div', 'snap-acts');
    acts.append(el('span', 'set-hint snap-you'), go, call);
    const foot = el('div', 'fg-foot');
    foot.append(el('span', 'set-hint snap-note'), el('span', 'set-hint snap-best'));
    p.append(top, table, acts, foot);
    gz.snap = Games3.snap.deal(Math.random);
    snapPaint(p);
    return p;
  }

  // ---- Hearts ----
  function heartsPaint(p) {
    const s = gz.hearts, H = Games3.hearts, rec = czRec('hearts', { played: 0, won: 0 });
    // the three computer seats
    for (const seat of [1, 2, 3]) {
      const box = p.querySelector(`.h-seat[data-seat="${seat}"]`);
      box.querySelector('.h-name').textContent = `${SEATS[seat]} · ${s.scores[seat]}`;
      box.querySelector('.h-left').textContent = `${s.hands[seat].length} cards`;
      box.classList.toggle('turn', !s.passing && s.turn === seat && !s.over && s.tricks < 13);
    }
    // the trick on the table (or the one just taken, for a moment)
    const showing = s.trick.length ? s.trick : gz.hShow && s.last ? s.last.trick : [];
    for (let seat = 0; seat < 4; seat++) {
      const spot = p.querySelector(`.h-play[data-seat="${seat}"]`), t = showing.find((x) => x.p === seat);
      spot.replaceChildren(...(t ? [pcard(t.c)] : []));
      if (t) spot.firstChild.tabIndex = -1;
      spot.classList.toggle('won', !s.trick.length && gz.hShow && s.last && s.last.winner === seat);
    }
    // your hand
    const legal = new Set(H.legal(s, 0));
    const hand = p.querySelector('.h-hand');
    hand.replaceChildren(...s.hands[0].map((c) => {
      const b = pcard(c, { sel: gz.hPick.includes(c) });
      const can = s.passing ? true : legal.has(c) && !gz.hShow;
      b.disabled = !can;
      b.onclick = () => heartsPick(p, c);
      return b;
    }));
    hand.style.setProperty('--n', String(Math.max(1, s.hands[0].length)));
    const btn = p.querySelector('.h-go');
    const roundDone = s.tricks === 13 && !s.trick.length && !gz.hShow;
    btn.hidden = !(s.passing || roundDone);
    btn.disabled = s.passing && gz.hPick.length !== 3;
    btn.textContent = s.passing ? `Pass ${s.pass}` : s.over ? 'New game' : 'Next round';
    const me = s.scores[0];
    p.querySelector('.h-note').textContent = s.over ? (H.leaders(s.scores).includes(0) ? `Game over. You win with ${me}!` : `Game over. ${SEATS[H.leaders(s.scores)[0]]} wins; you have ${me}.`)
      : roundDone ? `Round over: ${s.roundAdd.map((v, i) => `${SEATS[i]} +${v}`).join(', ')}.`
        : s.passing ? `Pick three cards to pass ${s.pass}.` : s.turn === 0 && !gz.hShow ? (s.tricks === 0 && !s.trick.length ? 'You have the 2♣: lead it.' : 'Your turn.') : 'Playing…';
    p.querySelector('.h-me').textContent = `You · ${me}`;
    p.querySelector('.h-best').textContent = `Won ${rec.won} of ${rec.played}`;
  }
  function heartsPick(p, c) {
    const s = gz.hearts;
    if (s.passing) {
      gz.hPick = gz.hPick.includes(c) ? gz.hPick.filter((x) => x !== c) : gz.hPick.length < 3 ? [...gz.hPick, c] : gz.hPick;
      sfx('click', 0.3);
      return heartsPaint(p);
    }
    const n = Games3.hearts.play(s, 0, c);
    if (!n) return;
    heartsAfter(p, n);
  }
  function heartsAfter(p, n) {
    gz.hearts = n;
    sfx('card');
    if (n.last && !n.trick.length) {
      // a trick has been taken: leave it on the table a moment
      gz.hShow = true;
      heartsPaint(p);
      clearTimeout(gz.hTimer);
      gz.hTimer = setTimeout(() => { gz.hTimer = 0; gz.hShow = false; if (gz.hearts.tricks === 13) heartsRoundEnd(); if (p.isConnected) heartsPaint(p); heartsAi(p); }, HEARTS_SHOW_MS);
      return;
    }
    heartsPaint(p);
    heartsAi(p);
  }
  function heartsRoundEnd() {
    const s = gz.hearts;
    if (s.roundAdd && s.roundAdd[0] === 0 && s.roundAdd[1] === 26) petReact('You shot the moon!');
    if (!s.over) return;
    const rec = czRec('hearts', { played: 0, won: 0 });
    rec.played++;
    if (Games3.hearts.leaders(s.scores).includes(0)) { rec.won++; sfx('win'); petReact('Hearts won!'); } else sfx('lose');
    gSave();
  }
  function heartsAi(p) {
    const s = gz.hearts;
    if (s.passing || s.over || s.turn === 0 || gz.hShow || s.tricks === 13) return;
    clearTimeout(gz.hTimer);
    gz.hTimer = setTimeout(() => {
      gz.hTimer = 0;
      const t = gz.hearts;
      if (t.passing || t.turn === 0 || gz.hShow) return;
      heartsAfter(p, Games3.hearts.play(t, t.turn, Games3.hearts.aiPlay(t, t.turn)));
    }, HEARTS_STEP_MS);
  }
  function heartsGo(p) {
    const s = gz.hearts;
    if (s.passing) {
      if (gz.hPick.length !== 3) return;
      const picks = s.hands.map((h, i) => (i === 0 ? gz.hPick : Games3.hearts.aiPass(h)));
      gz.hPick = [];
      gz.hearts = Games3.hearts.pass(s, picks);
      sfx('deal');
      heartsPaint(p);
      return heartsAi(p);
    }
    if (s.over) return heartsNew(p);
    gz.hearts = Games3.hearts.deal(Math.random, s.scores, s.round + 1);
    sfx('deal');
    heartsPaint(p);
    heartsAi(p);
  }
  function heartsNew(p) {
    clearTimeout(gz.hTimer); gz.hTimer = 0;
    gz.hShow = false; gz.hPick = [];
    gz.hearts = Games3.hearts.deal(Math.random);
    sfx('deal');
    heartsPaint(p);
    heartsAi(p);
  }
  function heartsPane() {
    const p = czPane('hearts');
    const table = el('div', 'h-table');
    for (const seat of [1, 2, 3]) {
      const box = el('div', 'h-seat'); box.dataset.seat = String(seat);
      box.append(el('span', 'h-name'), el('span', 'set-hint h-left'));
      table.append(box);
    }
    const trick = el('div', 'h-trick');
    for (let seat = 0; seat < 4; seat++) { const spot = el('div', 'h-play'); spot.dataset.seat = String(seat); trick.append(spot); }
    table.append(trick);
    const go = el('button', 'btn primary wg-mini h-go'); go.type = 'button';
    go.onclick = () => heartsGo(p);
    const hand = el('div', 'h-hand');
    hand.setAttribute('aria-label', 'Your cards');
    const row = el('div', 'g-top');
    row.append(el('b', 'h-me'), el('span', 'set-hint h-note'), go);
    const foot = el('div', 'fg-foot');
    const rules = el('span', 'set-hint h-rules', 'Rules');
    rules.tabIndex = 0;
    rules.title = 'Follow suit if you can. Each heart you take is 1 point and the Q♠ is 13; take all 26 and everyone else gets them. Hearts cannot be led until one has been played. Lowest score when anyone reaches 100 wins.';
    foot.append(el('span', 'set-hint h-best'), rules, czFresh(() => heartsNew(p)));
    p.append(table, row, hand, foot);
    gz.hearts = Games3.hearts.deal(Math.random);
    heartsPaint(p);
    return p;
  }

  // ---- Flashcard quiz ----
  const QUIZ_LEN = 10;
  function quizPaint(p) {
    const s = gz.quiz, box = p.querySelector('.qz-box');
    box.replaceChildren();
    const rec = czRec('quiz', { played: 0, best: 0 });
    if (!s) {
      const deck = p.querySelector('.qz-deck');
      const cards = FLASH().cards.filter((c) => deck.value === 'all' || c.deck === deck.value);
      const ok = new Set(cards.map((c) => String(c.back || '').trim()).filter(Boolean)).size >= Games3.quiz.MIN;
      const go = el('button', 'btn primary', 'Start the quiz'); go.type = 'button'; go.disabled = !ok;
      go.onclick = () => { const qs = Games3.quiz.make(cards, QUIZ_LEN, Math.random); if (qs) { gz.quiz = Games3.quiz.start(qs); sfx('deal'); quizPaint(p); } };
      box.append(el('p', 'set-hint', ok ? `${QUIZ_LEN} questions from your flashcards: pick the right back for each front. Keys 1 to 4 answer.` : 'This needs at least four flashcards with different backs (Library › Flashcards).'), go);
    } else if (Games3.quiz.done(s)) {
      box.append(el('div', 'qz-big', `${s.score} / ${s.qs.length}`), el('p', 'set-hint', `Best streak ${s.bestStreak}.${s.missed.length ? ' The ones you missed are due for review today.' : ' All right!'}`));
      const again = el('button', 'btn primary', 'Another quiz'); again.type = 'button'; again.onclick = () => { gz.quiz = null; quizPaint(p); };
      box.append(again);
    } else {
      const q = s.qs[s.at];
      box.append(el('div', 'set-hint', `Question ${s.at + 1} of ${s.qs.length} · score ${s.score}${s.streak > 1 ? ` · 🔥 ${s.streak}` : ''}`), el('div', 'qz-front', q.front));
      const opts = el('div', 'qz-opts');
      q.options.forEach((o, i) => {
        const b = el('button', 'qz-opt' + (s.picked != null ? (i === q.correct ? ' right' : i === s.picked ? ' wrong' : '') : ''), `${i + 1}. ${o}`);
        b.type = 'button'; b.disabled = s.picked != null;
        b.onclick = () => quizPick(p, i);
        opts.append(b);
      });
      box.append(opts);
      if (s.picked != null) { const nx = el('button', 'btn wg-mini', s.at + 1 < s.qs.length ? 'Next ›' : 'See the score'); nx.type = 'button'; nx.onclick = () => quizNext(p); box.append(nx); }
    }
    p.querySelector('.qz-best').textContent = `Quizzes ${rec.played} · best ${rec.best}/${QUIZ_LEN}`;
  }
  function quizPick(p, i) {
    if (!gz.quiz || gz.quiz.picked != null) return;
    gz.quiz = Games3.quiz.answer(gz.quiz, i);
    sfx(gz.quiz.picked === gz.quiz.qs[gz.quiz.at].correct ? 'click' : 'lose', 0.4);
    quizPaint(p);
  }
  function quizNext(p) {
    gz.quiz = Games3.quiz.next(gz.quiz);
    if (Games3.quiz.done(gz.quiz)) {
      const rec = czRec('quiz', { played: 0, best: 0 });
      rec.played++; rec.best = Math.max(rec.best, gz.quiz.score);
      // missed cards come back for review today
      const day = today(); // the flashcards' own day (local)
      for (const id of gz.quiz.missed) { const c = FLASH().cards.find((x) => x.id === id); if (c && c.due > day) c.due = day; }
      gSave();
      sfx(gz.quiz.score === gz.quiz.qs.length ? 'win' : 'card');
      if (gz.quiz.score === gz.quiz.qs.length) petReact('Full marks!');
    }
    quizPaint(p);
  }
  function quizPane() {
    const p = czPane('quiz');
    const deck = el('select', 'input wg-mini qz-deck'); deck.setAttribute('aria-label', 'Which deck');
    deck.append(new Option('All decks', 'all'), ...vDecks().map((d) => new Option(d.name, d.id)));
    deck.onfocus = () => { const v = deck.value; deck.replaceChildren(new Option('All decks', 'all'), ...vDecks().map((d) => new Option(d.name, d.id))); deck.value = [...deck.options].some((o) => o.value === v) ? v : 'all'; };
    deck.onchange = () => { gz.quiz = null; quizPaint(p); };
    p.addEventListener('keydown', (e) => {
      if (!gz.quiz || Games3.quiz.done(gz.quiz) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[1-4]$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); quizPick(p, Number(e.key) - 1); }
      else if (e.key === 'Enter' && gz.quiz.picked != null) { e.preventDefault(); e.stopPropagation(); quizNext(p); }
    });
    const top = el('div', 'g-top'); top.append(el('span', 'set-hint', 'Flashcard quiz'), deck);
    const foot = el('div', 'fg-foot'); foot.append(el('span', 'set-hint qz-best'));
    p.append(top, el('div', 'qz-box'), foot);
    p.tabIndex = -1;
    quizPaint(p);
    return p;
  }

  // all six, for the Games card
  function cardPanes() { return [xoPane(), dicePane(), solPane(), snapPane(), heartsPane(), quizPane()]; }
  // called when the Games card changes tab: everything waiting in another game stops
  function cardsTabShown(card, tab) {
    if (tab !== 'snap' && gz.snapRun) { snapStop(); const p = card.querySelector('.g-pane[data-game="snap"]'); if (p) snapPaint(p); }
    if (tab !== 'xo') { clearTimeout(gz.xoTimer); gz.xoTimer = 0; }
    if (tab !== 'dice') { clearTimeout(gz.pigTimer); gz.pigTimer = 0; }
    if (tab !== 'hearts' && gz.hTimer) { clearTimeout(gz.hTimer); gz.hTimer = 0; gz.hShow = false; if (gz.hearts.tricks === 13) heartsRoundEnd(); }
    if (tab !== 'sol') { clearTimeout(gz.solTimer); gz.solTimer = 0; }
    // coming back: pick up where the computer left off
    const p = card.querySelector(`.g-pane[data-game="${tab}"]`);
    if (!p) return;
    if (tab === 'sol') { if (!gz.sol) solNew(p); else { solPaint(p); if (gz.solAt && !gz.solEnd) solClock(p); } }
    if (tab === 'xo' && gz.xo && !gz.xo.win && gz.xo.turn === 2 && !xoTwo()) xoAfter(p);
    if (tab === 'dice' && gz.pig && !gz.pig.win && gz.pig.turn === 2) pigAi(p);
    if (tab === 'hearts') { heartsPaint(p); heartsAi(p); }
    if (tab === 'quiz') quizPaint(p);
  }
  window.heliumDiagnostics.games3 = () => ({
    xo: gz.xo && { b: [...gz.xo.b], turn: gz.xo.turn, win: gz.xo.win && gz.xo.win.who },
    pig: gz.pig && { ...gz.pig, score: [...gz.pig.score] },
    sol: gz.sol && { moves: gz.sol.moves, stock: gz.sol.stock.length, waste: gz.sol.waste.length, found: gz.sol.found.map((f) => f.length), sel: gz.solSel, undo: gz.solUndo.length, won: Games3.klondike.won(gz.sol) },
    snap: gz.snap && { you: gz.snap.hands[1].length, cpu: gz.snap.hands[2].length, pile: gz.snap.pile.length, run: gz.snapRun, timer: !!gz.snapTimer, win: gz.snap.win, last: gz.snap.last },
    hearts: gz.hearts && { passing: gz.hearts.passing, turn: gz.hearts.turn, tricks: gz.hearts.tricks, trick: gz.hearts.trick.length, hand: [...gz.hearts.hands[0]], legal: Games3.hearts.legal(gz.hearts, 0), scores: [...gz.hearts.scores], over: gz.hearts.over, show: gz.hShow },
    quiz: gz.quiz && { at: gz.quiz.at, score: gz.quiz.score, picked: gz.quiz.picked, correct: gz.quiz.qs[gz.quiz.at] ? gz.quiz.qs[gz.quiz.at].correct : null, n: gz.quiz.qs.length },
    timers: { xo: !!gz.xoTimer, pig: !!gz.pigTimer, sol: !!gz.solTimer, snap: !!gz.snapTimer || !!gz.snapReact, hearts: !!gz.hTimer },
  });
  // for the tests: set up a position
  window.heliumDiagnostics.games3Test = (patch) => {
    if (patch.sol) gz.sol = patch.sol;
    if (patch.snap) gz.snap = { ...gz.snap, ...patch.snap };
    if (patch.heartsFast) gz.hearts = patch.heartsFast;
  };
