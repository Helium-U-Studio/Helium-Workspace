  // ---------- Mission Control (3.3.2): every section as a small picture ----------
  // The pictures are how each section looked when you were last in it: its page copied as plain
  // markup into a small frame that can run nothing and is only looked at. A section not opened yet
  // since Helium started, or too large to copy, shows its icon and a line about what is in it.
  // Nothing is written down: the copies are kept in memory, and dropped when Private or the lock
  // changes, so what was drawn before is never shown after.
  const MISSION_NODES_MAX = 6000; // a page with more parts than this is not copied
  const MISSION_CHARS_MAX = 2 * 1024 * 1024;
  const MISSION_FRESH_MS = 10000;
  const mission = { box: null, copies: new Map(), before: null };
  function missionForget() { mission.copies.clear(); if (mission.box) missionClose(); }
  // called just before a section is left, and for the one on show when Mission Control opens
  function missionKeep() { return slow('copy for Mission Control', missionKeepNow); }
  function missionKeepNow() {
    const m = state.mode, view = $('#view'), side = $('.sidebar');
    if (PANE || m === 'split' || m === 'watch' || !APP_ICONS[m] || document.body.classList.contains('is-locked')) return;
    // copied a moment ago and nothing changed since: going back and forth quickly costs nothing
    const had = mission.copies.get(m);
    if (had && had.version === dataVersion && Date.now() - had.at < MISSION_FRESH_MS) return;
    try {
      if (view.getElementsByTagName('*').length > MISSION_NODES_MAX) { mission.copies.delete(m); return; }
      const copy = (n) => {
        const c = n.cloneNode(true), a = [n, ...n.getElementsByTagName('*')], b = [c, ...c.getElementsByTagName('*')];
        a.forEach((x, i) => { if (x.scrollTop) b[i].dataset.st = String(Math.round(x.scrollTop)); if (x.scrollLeft) b[i].dataset.sl = String(Math.round(x.scrollLeft)); });
        c.querySelectorAll('iframe, video, audio, script, object, embed, link').forEach((x) => { const s = document.createElement('div'); s.className = x.className; s.style.cssText = x.style.cssText; x.replaceWith(s); });
        c.querySelectorAll('img[src^="blob:"]').forEach((x) => x.removeAttribute('src'));
        return c.outerHTML;
      };
      const html = `${side.offsetParent === null ? '' : copy(side)}${copy(view)}`;
      if (html.length > MISSION_CHARS_MAX) { mission.copies.delete(m); return; }
      mission.copies.set(m, { html, w: window.innerWidth, h: window.innerHeight, cls: document.body.className.replace(/\b(calm|wall-gl|view-in)\b/g, ''), wall: wall.box ? wall.box.style.background : null, vars: document.documentElement.style.cssText, at: Date.now(), version: dataVersion });
    } catch (e) { console.warn('mission', e); mission.copies.delete(m); }
  }
  function missionLine(m) {
    const n = (k, one) => plural(k, one);
    if (m === 'desktop') return n(vDeskItems().length, 'icon');
    if (m === 'calendar') { const a = R.startOfDay(new Date()); const k = R.allOccurrences(vEvents().filter((e) => e.start && !e.board), a, R.addDays(a, 1)).length; return k ? `${k} today` : 'Nothing today'; }
    if (m === 'boards') return n(state.workspaces.filter((w) => !pvGoneWs(w)).length, 'project');
    if (m === 'notes') return n(vNotes().length, 'note');
    if (m === 'library') return n(vLibItems().length, 'item');
    if (m === 'lab') return (LAB_SECTIONS.find(([id]) => id === labUI.section) || ['', 'Lab'])[1];
    if (m === 'office') return n(ofItems().length, 'file');
    if (m === 'portfolio') return n(vFolios().length, 'portfolio');
    if (m === 'watch') return watchUI.open.length ? `${n(watchUI.open.length, 'tab')} open` : 'needs internet';
    return `Helium ${upd.about ? upd.about.version : ''}`.trim();
  }
  function missionShot(m) {
    const c = mission.copies.get(m), shot = el('span', 'mc-shot');
    if (!c) { shot.classList.add('bare'); shot.append(appIcon(m, 'mc-big')); return shot; }
    const f = el('iframe');
    f.setAttribute('sandbox', 'allow-same-origin'); // no scripts, no forms, no links that go anywhere
    f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.title = '';
    f.style.width = `${c.w}px`; f.style.height = `${c.h - 52}px`;
    const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    f.srcdoc = `<!DOCTYPE html><html style="${attr(c.vars)}"><head><meta charset="utf-8"><link rel="stylesheet" href="styles.css"></head><body class="${attr(c.cls)} mc-copy" data-mode="${m}">${c.wall === null ? '' : `<div id="wall" style="background: ${attr(c.wall)}"></div>`}${c.html}</body></html>`;
    f.onload = () => { const d = f.contentDocument; if (d) d.querySelectorAll('[data-st], [data-sl]').forEach((x) => { x.scrollTop = Number(x.dataset.st) || 0; x.scrollLeft = Number(x.dataset.sl) || 0; }); shot.classList.add('ready'); };
    shot.append(f);
    shot.dataset.w = String(c.w);
    return shot;
  }
  function openMission() {
    if (PANE) return paneAsk('openMission');
    if (mission.box) return missionClose();
    if (document.body.classList.contains('is-locked') || stageOn()) return undefined;
    mission.copies.delete(state.mode); // the one on show is always as it is now
    missionKeep();
    closeMenu(); ccOpen(false); dockEdgeHide();
    const here = state.mode, box = el('div', 'mc overlay');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Mission Control: all sections');
    const grid = el('div', 'mc-grid');
    const tiles = [];
    const tile = (m, label, line, face, go) => {
      const b = el('button', 'mc-tile' + (m === here ? ' here' : ''));
      b.type = 'button'; b.dataset.mission = m;
      if (m === here) b.setAttribute('aria-current', 'true');
      const cap = el('span', 'mc-cap'); cap.append(face.icon, el('b', null, label), el('span', 'mc-line', line));
      if (tiles.length < 9) cap.append(el('kbd', null, String(tiles.length + 1)));
      b.append(face.shot, cap);
      b.onclick = () => missionGo(b, go);
      tiles.push(b); grid.append(b);
    };
    for (const m of SPLIT_MODES) tile(m, APP_ICONS[m][0], missionLine(m), { shot: missionShot(m), icon: appIcon(m) }, () => setMode(m));
    const last = splitOn() ? null : Splits.clean(state.settings.splitLast, SPLIT_MODES);
    if (last) {
      const shot = el('span', 'mc-shot bare mc-split');
      Splits.rects(last.layout, last.cols, last.rows).forEach((r, i) => { const c = el('span', 'mc-cell'); Object.assign(c.style, { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }); const p = last.panes[i]; const inn = el('span'); if (p) inn.append(appIcon(p.mode)); c.append(inn); shot.append(c); });
      tile('split', 'Side by side', last.panes.filter(Boolean).map((p) => APP_ICONS[p.mode][0]).join(', '), { shot, icon: el('span', 'mc-noic') }, () => splitBack());
    }
    const hint = el('p', 'mc-hint', 'Click a section, or press its number. Arrow keys and Enter work too. Esc closes.');
    box.append(grid, hint);
    box.onmousedown = (e) => { if (e.target === box || e.target === grid) missionClose(); };
    box.onkeydown = (e) => {
      const i = tiles.indexOf(document.activeElement);
      if (e.key === 'Escape' || e.key === 'F3') { e.preventDefault(); e.stopPropagation(); return missionClose(); }
      if (/^[1-9]$/.test(e.key) && tiles[e.key - 1]) { e.preventDefault(); e.stopPropagation(); return tiles[e.key - 1].click(); }
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
      if (d) { e.preventDefault(); const to = i + d; if (tiles[to]) tiles[to].focus(); }
      e.stopPropagation(); // the page behind has nothing to do with these keys
      if (e.key === 'Tab') { const next = e.shiftKey ? i - 1 : i + 1; if (!tiles[next]) { e.preventDefault(); tiles[next < 0 ? tiles.length - 1 : 0].focus(); } }
      return undefined;
    };
    mission.before = document.activeElement;
    document.body.append(box);
    mission.box = box;
    missionFit();
    window.addEventListener('resize', missionFit);
    const now = tiles.find((t) => t.dataset.mission === here) || tiles[0];
    now.focus({ preventScroll: true });
    // the section on show shrinks into its place, and the others come up around it
    if (!calmMotion()) {
      const r = now.querySelector('.mc-shot').getBoundingClientRect();
      if (r.width && here !== 'split') now.querySelector('.mc-shot').animate([{ transform: `translate(${window.innerWidth / 2 - r.left - r.width / 2}px, ${window.innerHeight / 2 - r.top - r.height / 2}px) scale(${window.innerWidth / r.width})`, zIndex: 2 }, { transform: 'none', zIndex: 2 }], { duration: 330, easing: 'cubic-bezier(.2, .85, .25, 1)' });
      tiles.forEach((t, i) => { if (t !== now) t.animate([{ opacity: 0, transform: 'scale(.82)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 30 + i * 14, easing: 'cubic-bezier(.2, .85, .25, 1)', fill: 'backwards' }); });
    }
    return undefined;
  }
  // each copy is drawn at its full size and scaled down to its tile
  function missionFit() {
    if (!mission.box) return;
    for (const s of mission.box.querySelectorAll('.mc-shot[data-w]')) s.firstChild.style.transform = `scale(${s.clientWidth / Number(s.dataset.w)})`;
  }
  function missionGo(b, go) {
    const shot = b.querySelector('.mc-shot'), r = shot.getBoundingClientRect();
    if (calmMotion() || !r.width) { missionClose(true); return go(); }
    b.style.zIndex = '3';
    mission.box.classList.add('going');
    const a = shot.animate([{ transform: 'none' }, { transform: `translate(${window.innerWidth / 2 - r.left - r.width / 2}px, ${window.innerHeight / 2 - r.top - r.height / 2}px) scale(${window.innerWidth / r.width})` }], { duration: 240, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
    const box = mission.box;
    const done = () => { if (mission.box !== box) return; missionClose(true); go(); };
    a.onfinish = done;
    setTimeout(done, 400); // a hidden window finishes no animation
    return undefined;
  }
  function missionClose(quiet) {
    const b = mission.box;
    if (!b) return;
    mission.box = null;
    window.removeEventListener('resize', missionFit);
    b.remove();
    const back = mission.before;
    mission.before = null;
    if (!quiet && back && back.isConnected && back.focus) back.focus({ preventScroll: true });
    if (watchIsShown()) requestAnimationFrame(watchSync); // a web page comes back in front
    wallRun();
  }
  function wireMission() {
    $('#btn-mission').onclick = () => openMission();
  }
  window.heliumDiagnostics.missionCost = () => { mission.copies.delete(state.mode); const a = performance.now(); missionKeepNow(); return Math.round((performance.now() - a) * 10) / 10; };
  window.heliumDiagnostics.mission = () => ({ open: !!mission.box, copies: [...mission.copies.keys()], chars: [...mission.copies.values()].reduce((n, c) => n + c.html.length, 0) });
