  // ---------- Draughts, Reversi and Picture logic (3.8) ----------
  // Rules and the computer's choices are in games4.js; the computer thinks in a worker (the same file), so nothing on the
  // screen waits for it. Ownership: bz.worker is ended when neither board is shown; an answer to an older question is dropped.
  const BZ_MS = 320, BZ_LEAST_MS = 480; // how long the computer may think, and how long it at least seems to
  const bz = { worker: null, req: 0, wait: 0, rv: null, dr: null, men: [], pick: -1, undo: { rv: [], dr: [] }, pl: null, marks: [], plAt: 0, plEnd: 0, plTimer: 0, cur: 0 };
  const bzLevel = (k) => (['easy', 'two'].includes(gBest()[k]) ? gBest()[k] : 'good');
  const bzRec = (k) => { const g = gBest(); g[k] = g[k] && typeof g[k] === 'object' ? g[k] : { w: 0, l: 0, d: 0 }; return g[k]; };
  function bzStop() { bz.req++; clearTimeout(bz.wait); bz.wait = 0; }
  function bzThink(name, state, level, done) {
    bzStop(); const id = bz.req, since = performance.now();
    const answer = (move) => { if (id === bz.req) bz.wait = setTimeout(() => { bz.wait = 0; if (id === bz.req) done(move); }, Math.max(0, BZ_LEAST_MS - (performance.now() - since))); };
    const here = () => { bz.wait = setTimeout(() => answer(Games4[name].best(state, level, Math.random, () => performance.now(), 40)), 60); };
    try { if (!bz.worker) bz.worker = new Worker('games4.js'); } catch { here(); return; }
    bz.worker.onerror = (e) => { if (e.preventDefault) e.preventDefault(); bz.worker.terminate(); bz.worker = null; if (id === bz.req) here(); };
    bz.worker.onmessage = (e) => { if (e.data && e.data.id === id) answer(e.data.move); };
    bz.worker.postMessage({ id, game: name, state, level, ms: BZ_MS });
  }
  function bzTop(p, key, text, onNew) {
    const top = el('div', 'g-top'), level = el('select', 'input wg-mini g-level'); level.setAttribute('aria-label', 'Who plays');
    for (const [v, t] of [['good', 'Computer: good'], ['easy', 'Computer: easy'], ['two', 'Two players']]) level.append(new Option(t, v)); level.value = bzLevel(key); level.onchange = () => { gBest()[key] = level.value; gSave(); onNew(); };
    top.append(el('span', `set-hint ${text}`), level); p.append(top); return top;
  }
  function bzFoot(cls, back, onNew) { const foot = el('div', 'fg-foot'), right = el('span', 'g-tools'), u = el('button', `btn ghost wg-mini ${cls}-undo`, 'Undo'); u.type = 'button'; u.onclick = back; right.append(u, fresh(onNew)); foot.append(el('span', `set-hint ${cls}-best`), right); return foot; }
  // arrow keys go from square to square
  function bzArrows(grid) { grid.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key], all = [...grid.querySelectorAll('button')], i = all.indexOf(document.activeElement); if (!d || i < 0) return; e.preventDefault(); e.stopPropagation(); const n = i + d; if (n >= 0 && n < 64 && !(Math.abs(d) === 1 && n >> 3 !== i >> 3)) { all[i].tabIndex = -1; all[n].tabIndex = 0; all[n].focus(); } }); }

  // ---- Reversi ----
  function rvPaint(p, far) {
    const s = bz.rv, two = bzLevel('reversiLevel') === 'two', mine = !s.over && (two || s.turn === 1), can = mine ? new Set(Games4.reversi.moves(s.b, s.turn)) : new Set(), r = bzRec('reversi');
    p.querySelectorAll('.rv-sq').forEach((b, i) => {
      const d = b.firstChild, v = s.b[i]; b.classList.toggle('can', can.has(i)); b.classList.toggle('last', i === s.last); b.setAttribute('aria-disabled', String(!can.has(i)));
      d.style.setProperty('--late', far && s.flipped.includes(i) ? `${Math.max(Math.abs((i & 7) - (s.last & 7)), Math.abs((i >> 3) - (s.last >> 3))) * 55}ms` : '0ms'); d.className = `rv-d${v ? ` on p${v}` : ''}`;
      b.setAttribute('aria-label', `${'abcdefgh'[i & 7]}${8 - (i >> 3)}${v ? `, ${v === 1 ? 'black' : 'white'}` : can.has(i) ? ', you can play here' : ', empty'}`);
    });
    p.querySelector('.rv-note').textContent = `● ${s.n[1]}  ○ ${s.n[2]} · ${s.over ? (s.n[1] === s.n[2] ? 'A draw.' : two ? `${s.n[1] > s.n[2] ? 'Black' : 'White'} wins!` : s.n[1] > s.n[2] ? 'You win!' : 'The computer wins.') : `${s.passed ? 'No move there: ' : ''}${two ? (s.turn === 1 ? 'Black to play' : 'White to play') : s.turn === 1 ? 'your turn (black)' : 'thinking…'}`}`;
    p.querySelector('.rv-best').textContent = two ? '' : `Won ${r.w} · lost ${r.l} · drawn ${r.d}`; p.querySelector('.rv-undo').disabled = !bz.undo.rv.length;
  }
  function rvPlay(p, i) {
    const was = bz.rv, s = Games4.reversi.play(was, i), two = bzLevel('reversiLevel') === 'two'; if (s === was) return;
    if (two || was.turn === 1) bz.undo.rv.push(was); bz.rv = s; sfx('click', 0.6);
    if (s.over && !two) { const r = bzRec('reversi'), k = s.n[1] - s.n[2]; if (k > 0) { r.w++; petReact('Well played!'); nar('win'); } else if (k < 0) { r.l++; nar('lose'); } else r.d++; gSave(); } if (s.over) sfx(two || s.n[1] >= s.n[2] ? 'win' : 'lose');
    rvPaint(p, true); rvNext(p);
  }
  function rvNext(p) { const s = bz.rv; if (s.over || s.turn !== 2 || bzLevel('reversiLevel') === 'two') return; bzThink('reversi', s, bzLevel('reversiLevel'), (i) => { if (bz.rv === s && i >= 0) rvPlay(p, i); }); }
  function rvNew(p) { bzStop(); bz.rv = Games4.reversi.start(); bz.undo.rv = []; rvPaint(p); }
  function reversiPane() {
    const p = pane('reversi'), grid = el('div', 'rv-grid'); bzTop(p, 'reversiLevel', 'rv-note', () => rvNew(p));
    for (let i = 0; i < 64; i++) { const b = el('button', 'rv-sq'); b.type = 'button'; b.tabIndex = i === 19 ? 0 : -1; b.append(el('i', 'rv-d')); b.onclick = () => { if (bzLevel('reversiLevel') === 'two' || bz.rv.turn === 1) rvPlay(p, i); }; grid.append(b); }
    bzArrows(grid); p.append(grid, bzFoot('rv', () => { if (!bz.undo.rv.length) return; bzStop(); bz.rv = bz.undo.rv.pop(); rvPaint(p); }, () => rvNew(p))); rvNew(p); return p;
  }

  // ---- Draughts: the men lie over the board and glide from square to square ----
  function drMen(p) { const layer = p.querySelector('.dr-men'); bz.men = []; layer.replaceChildren(); bz.dr.b.forEach((v, i) => { if (v) { const n = el('i', 'dr-man'); layer.append(n); bz.men.push({ n, at: i, v }); } }); for (const m of bz.men) drPut(m); }
  const drSpot = (i) => `translate(${(i & 7) * 100}%, ${(i >> 3) * 100}%)`;
  function drPut(m) { m.n.className = `dr-man ${m.v > 0 ? 'w' : 'b'}${Math.abs(m.v) === 2 ? ' king' : ''}`; m.n.style.transform = drSpot(m.at); }
  function drPaint(p) {
    const s = bz.dr, two = bzLevel('draughtsLevel') === 'two', mine = !s.over && (two || s.turn === 1), all = mine ? Games4.draughts.moves(s.b, s.turn) : [], from = new Set(all.map((m) => m.path[0])), to = new Set(all.filter((m) => m.path[0] === bz.pick).map((m) => m.path[m.path.length - 1])), r = bzRec('draughts');
    p.querySelectorAll('.dr-sq').forEach((b, i) => { const v = s.b[i]; b.className = `dr-sq${Games4.draughts.dark(i) ? ' dark' : ''}${from.has(i) ? ' can' : ''}${i === bz.pick ? ' sel' : ''}${to.has(i) ? ' to' : ''}${s.last && s.last.path.includes(i) ? ' last' : ''}`; b.setAttribute('aria-disabled', String(!from.has(i) && !to.has(i))); b.setAttribute('aria-label', `${'abcdefgh'[i & 7]}${8 - (i >> 3)}${v ? `, ${v > 0 ? 'white' : 'black'} ${Math.abs(v) === 2 ? 'king' : 'man'}` : ''}${to.has(i) ? ', you can go here' : from.has(i) ? ', can move' : ''}`); });
    const must = all.length && all[0].took.length; p.querySelector('.dr-note').textContent = s.over ? (!s.won ? 'A draw.' : two ? `${s.won > 0 ? 'White' : 'Black'} wins!` : s.won > 0 ? 'You win!' : 'The computer wins.') : `${two ? (s.turn > 0 ? 'White to play' : 'Black to play') : s.turn > 0 ? 'Your turn (white)' : 'Thinking…'}${must ? ': you have to take' : ''}`;
    p.querySelector('.dr-best').textContent = two ? '' : `Won ${r.w} · lost ${r.l} · drawn ${r.d}`; p.querySelector('.dr-undo').disabled = !bz.undo.dr.length;
  }
  function drPlay(p, m) {
    const was = bz.dr, two = bzLevel('draughtsLevel') === 'two', s = Games4.draughts.play(was, m), man = bz.men.find((x) => x.at === m.path[0]), to = m.path[m.path.length - 1]; if (!man) return;
    if (two || was.turn === 1) bz.undo.dr.push(was); bz.dr = s; bz.pick = -1; const each = 190, all = each * (m.path.length - 1);
    man.at = to; man.v = s.b[to]; man.n.style.zIndex = '2';
    if (!calmMotion()) { man.n.animate(m.path.map((i) => ({ transform: drSpot(i), easing: 'ease-in-out' })), { duration: all }); }
    m.took.forEach((t, k) => { const x = bz.men.find((y) => y.at === t); if (!x) return; bz.men.splice(bz.men.indexOf(x), 1); const gone = () => x.n.remove(); if (calmMotion()) gone(); else x.n.animate([{ opacity: 1, transform: `${drSpot(t)} scale(1)` }, { opacity: 0, transform: `${drSpot(t)} scale(.4)` }], { duration: 170, delay: each * (k + 0.55), fill: 'forwards' }).finished.then(gone, gone); });
    man.n.style.transform = drSpot(to); setTimeout(() => { if (man.n.isConnected) { drPut(man); man.n.style.zIndex = ''; } }, calmMotion() ? 0 : all); sfx(m.took.length ? 'snap' : 'click', 0.6);
    if (s.over && !two) { const r = bzRec('draughts'); if (s.won > 0) { r.w++; petReact('Well played!'); nar('win'); } else if (s.won < 0) { r.l++; nar('lose'); } else r.d++; gSave(); } if (s.over) sfx(two || s.won >= 0 ? 'win' : 'lose');
    drPaint(p); drNext(p);
  }
  function drNext(p) { const s = bz.dr; if (s.over || s.turn !== -1 || bzLevel('draughtsLevel') === 'two') return; bzThink('draughts', s, bzLevel('draughtsLevel'), (m) => { if (bz.dr === s && m) drPlay(p, m); }); }
  function drNew(p) { bzStop(); bz.dr = Games4.draughts.start(); bz.undo.dr = []; bz.pick = -1; drMen(p); drPaint(p); }
  function drClick(p, i) {
    const s = bz.dr; if (s.over || (s.turn !== 1 && bzLevel('draughtsLevel') !== 'two')) return; const all = Games4.draughts.moves(s.b, s.turn), go = all.filter((m) => m.path[0] === bz.pick && m.path[m.path.length - 1] === i).sort((a, b) => b.took.length - a.took.length)[0];
    if (go) { drPlay(p, go); return; } bz.pick = all.some((m) => m.path[0] === i) && bz.pick !== i ? i : -1; drPaint(p);
  }
  function draughtsPane() {
    const p = pane('draughts'), board = el('div', 'dr-board'), grid = el('div', 'dr-grid'); bzTop(p, 'draughtsLevel', 'dr-note', () => drNew(p));
    for (let i = 0; i < 64; i++) { const b = el('button', 'dr-sq'); b.type = 'button'; b.tabIndex = i === 40 ? 0 : -1; b.onclick = () => drClick(p, i); grid.append(b); }
    bzArrows(grid); board.append(grid, el('div', 'dr-men')); p.append(board, bzFoot('dr', () => { if (!bz.undo.dr.length) return; bzStop(); bz.dr = bz.undo.dr.pop(); bz.pick = -1; drMen(p); drPaint(p); }, () => drNew(p))); drNew(p); return p;
  }

  // ---- Picture logic ----
  const plSize = () => (Games4.picture.SIZES.includes(gBest().pictureSize) ? gBest().pictureSize : 10);
  function plNew(p) {
    clearInterval(bz.plTimer); const n = plSize(); bz.pl = Games4.picture.make(n, Math.random); bz.marks = Array(n * n).fill(0); bz.plAt = 0; bz.plEnd = 0; bz.cur = 0; bz.plUndo = [];
    const grid = p.querySelector('.pl-grid'), most = (a) => Math.max(...a.map((x) => x.length)); grid.replaceChildren(); grid.style.setProperty('--n', n); grid.style.setProperty('--left', most(bz.pl.rows)); grid.style.setProperty('--top', most(bz.pl.cols)); grid.classList.remove('done');
    grid.append(el('span', 'pl-corner')); const clue = (cls, c) => { const x = el('span', cls); x.append(...c.map((v) => el('b', null, String(v)))); return x; };
    for (let x = 0; x < n; x++) grid.append(clue('pl-col', bz.pl.cols[x])); for (let y = 0; y < n; y++) { grid.append(clue('pl-row', bz.pl.rows[y])); for (let x = 0; x < n; x++) { const c = el('i', `pl-c${x % 5 === 4 && x < n - 1 ? ' r' : ''}${y % 5 === 4 && y < n - 1 ? ' b' : ''}`); c.dataset.i = y * n + x; grid.append(c); } }
    plPaint(p);
  }
  function plPaint(p) {
    const { n, rows, cols } = bz.pl, m = bz.marks, line = (a, down) => Array.from({ length: n }, (_, b) => (m[down ? b * n + a : a * n + b] === 1 ? 1 : 0)), ok = (c, a, down) => Games4.picture.runs(line(a, down)).join() === c.join();
    p.querySelectorAll('.pl-c').forEach((c, i) => { c.classList.toggle('on', m[i] === 1); c.classList.toggle('no', m[i] === 2); c.classList.toggle('cur', i === bz.cur && p.querySelector('.pl-grid').classList.contains('keys')); });
    p.querySelectorAll('.pl-row').forEach((c, a) => c.classList.toggle('ok', ok(rows[a], a))); p.querySelectorAll('.pl-col').forEach((c, a) => c.classList.toggle('ok', ok(cols[a], a, true))); plClock(p);
    p.querySelector('.pl-undo').disabled = !bz.plUndo.length || !!bz.plEnd; p.querySelector('.pl-grid').setAttribute('aria-label', `Picture logic, ${n} by ${n}. Row ${Math.floor(bz.cur / n) + 1}: ${rows[Math.floor(bz.cur / n)].join(' ')}. Column ${(bz.cur % n) + 1}: ${cols[bz.cur % n].join(' ')}. ${['empty', 'filled', 'crossed out'][m[bz.cur]]}`);
  }
  function plClock(p) { const best = (gBest().picture || {})[bz.pl.n], secs = bz.plAt ? Math.floor(((bz.plEnd || Date.now()) - bz.plAt) / 1000) : 0; p.querySelector('.pl-note').textContent = bz.plEnd ? `There it is, in ${fmtSw(secs * 1000, false)}!` : bz.plAt ? fmtSw(secs * 1000, false) : 'Click fills, right-click crosses out'; p.querySelector('.pl-best').textContent = best ? `Best ${fmtSw(best * 1000, false)}` : ''; }
  function plSet(p, i, v) {
    if (bz.plEnd || bz.marks[i] === v) return; if (!bz.plAt) { bz.plAt = Date.now(); clearInterval(bz.plTimer); bz.plTimer = setInterval(() => { if (!p.isConnected || bz.plEnd || !gameSeen('picture')) { if (bz.plEnd || !p.isConnected) clearInterval(bz.plTimer); return; } plClock(p); }, 1000); }
    bz.marks[i] = v; if (v === 1) sfx('tick', 0.3);
    if (Games4.picture.done(bz.pl, bz.marks)) { bz.plEnd = Date.now(); clearInterval(bz.plTimer); const g = gBest(), secs = Math.max(1, Math.round((bz.plEnd - bz.plAt) / 1000)); g.picture = g.picture && typeof g.picture === 'object' ? g.picture : {}; if (!g.picture[bz.pl.n] || secs < g.picture[bz.pl.n]) g.picture[bz.pl.n] = secs; gSave(); p.querySelector('.pl-grid').classList.add('done'); petReact('Beautiful!'); sfx('win'); }
    plPaint(p);
  }
  function picturePane() {
    const p = pane('picture'), top = el('div', 'g-top'), size = el('select', 'input wg-mini g-level'), grid = el('div', 'pl-grid'), foot = el('div', 'fg-foot'), right = el('span', 'g-tools'), undo = el('button', 'btn ghost wg-mini pl-undo', 'Undo'); undo.type = 'button';
    size.setAttribute('aria-label', 'Size'); for (const n of Games4.picture.SIZES) size.append(new Option(`${n} × ${n}`, String(n))); size.value = String(plSize()); size.onchange = () => { gBest().pictureSize = Number(size.value); gSave(); plNew(p); gameFit(); };
    top.append(el('span', 'set-hint', 'The numbers are the lengths of the filled runs'), size); grid.tabIndex = 0; grid.setAttribute('role', 'application');
    // press and draw over several cells: all of them become what the first one became
    let draw = null; const at = (e) => { const c = document.elementFromPoint(e.clientX, e.clientY); return c && c.classList.contains('pl-c') && grid.contains(c) ? Number(c.dataset.i) : -1; };
    grid.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); });
    grid.addEventListener('pointerdown', (e) => { const i = at(e); grid.classList.remove('keys'); if (i < 0 || bz.plEnd) return; e.preventDefault(); grid.focus(); grid.setPointerCapture(e.pointerId); const want = e.button === 2 || e.ctrlKey ? 2 : 1; bz.plUndo.push([...bz.marks]); if (bz.plUndo.length > 200) bz.plUndo.shift(); draw = { v: bz.marks[i] === want ? 0 : want, over: bz.marks[i] }; bz.cur = i; plSet(p, i, draw.v); });
    grid.addEventListener('pointermove', (e) => { if (!draw) return; const i = at(e); if (i < 0 || i === bz.cur) return; bz.cur = i; if (draw.v === 0 ? bz.marks[i] === draw.over : bz.marks[i] === 0) plSet(p, i, draw.v); });
    for (const t of ['pointerup', 'pointercancel']) grid.addEventListener(t, () => { draw = null; });
    grid.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; const n = bz.pl.n, d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }[e.key], k = e.key.toLowerCase(); if (!d && ![' ', 'x', 'z'].includes(k)) return; e.preventDefault(); e.stopPropagation(); grid.classList.add('keys');
      if (d) { const to = bz.cur + d; if (to >= 0 && to < n * n && !(Math.abs(d) === 1 && Math.floor(to / n) !== Math.floor(bz.cur / n))) bz.cur = to; plPaint(p); } else if (k === 'z') undo.click(); else { const want = k === 'x' ? 2 : 1; bz.plUndo.push([...bz.marks]); plSet(p, bz.cur, bz.marks[bz.cur] === want ? 0 : want); }
    });
    undo.onclick = () => { const was = bz.plUndo.pop(); if (was && !bz.plEnd) { bz.marks = was; plPaint(p); } }; right.append(undo, fresh(() => plNew(p))); foot.append(el('span', 'set-hint pl-note'), el('span', 'set-hint pl-best'), right); p.append(top, grid, foot);
    return p; // the first picture is made when the tab is first opened
  }

  function boardPanes() { return [draughtsPane(), reversiPane(), picturePane()]; }
  function boardsShown(card, tab) {
    if (tab === 'picture' && !bz.pl) { const p = card.querySelector('.g-pane[data-game="picture"]'); if (p) plNew(p); }
    if (tab !== 'reversi' && tab !== 'draughts') { bzStop(); if (bz.worker) { bz.worker.terminate(); bz.worker = null; } return; }
    const p = card.querySelector(`.g-pane[data-game="${tab}"]`); if (!p) return; bzStop(); if (tab === 'reversi') rvNext(p); else drNext(p); // goes on where the computer left off
  }
  window.heliumDiagnostics.boards = () => ({ rv: bz.rv, dr: bz.dr, men: bz.men.map((m) => [m.at, m.v]), pl: bz.pl, marks: [...bz.marks], worker: !!bz.worker, waits: !!bz.wait });
