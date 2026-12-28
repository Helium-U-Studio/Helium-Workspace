  // ---------- a part of a split view: this page, inside a frame (3.3.1) ----------
  // PANE is this part's id, or null in the ordinary window. A part shows one section. It never
  // loads or saves the data file, rings, polls or updates: the host (74-split.js) does, and what a
  // part needs done for the whole window it asks for with paneAsk().
  const paneUI = { dirty: false, timer: 0, dragging: false };
  const paneAsk = (name, ...args) => HOST.run(name, args);

  function paneLoad() {
    const c = HOST.config(PANE);
    Object.assign(state, HOST.share());
    for (const [k, v] of Object.entries(c.state)) state[k] = v;
    const p = c.place || { mode: 'desktop' };
    state.mode = p.mode;
    if (p.tab && p.mode === 'library') { libUI.tab = p.tab; if (p.open) { if (p.tab === 'life') lifeUI.post = p.open; else libUI.open = p.open; } }
    if (p.tab && p.mode === 'lab') labUI.tab = p.tab;
    readOnly = HOST.readOnly();
    lockUI.st = HOST.lock();
    watchTakeOver(c.tabs);
    // an item dragged from one part can be dropped on another
    Object.defineProperty(state, 'dragId', { configurable: true, get: () => HOST.dragId(), set: (v) => { HOST.dragId(v === undefined ? null : v); } });
  }
  function paneSave(opts) {
    dataVersion++;
    memo.clear();
    const refs = {}, place = {};
    for (const k of SPLIT_SHARED) refs[k] = state[k];
    for (const k of SPLIT_PLACE[state.mode] || []) place[k] = state[k];
    HOST.saved(PANE, refs, place, opts);
  }
  // Another page changed the data. Typing, a dialog, a drag or a running player is not disturbed:
  // the redraw waits until it is over.
  const paneBusy = () => paneUI.dragging || (document.hasFocus() && isTyping(document.activeElement)) || !!document.querySelector('.overlay:not([hidden]), .ctx-menu:not([hidden]), .dragging')
    || state.mode === 'watch' || (state.mode === 'library' && ['code', 'browser', 'online'].includes(libUI.tab)) || (state.mode === 'lab' && labUI.tab === 'online') || !!pdfNow;
  function paneRedraw() {
    clearTimeout(paneUI.timer);
    paneUI.timer = setTimeout(() => {
      paneUI.timer = 0;
      if (paneBusy()) { paneUI.dirty = true; return; }
      paneUI.dirty = false;
      render();
    }, 160);
  }
  function panePlace() {
    const tab = splitTab(splitTabOf(state.mode));
    const open = state.mode === 'library' ? (libUI.tab === 'life' ? lifeUI.post : libUI.open) : null;
    return { mode: state.mode, ...(tab ? { tab } : {}), ...(open ? { open } : {}) };
  }
  function paneReady() {
    document.body.classList.add('pane');
    document.addEventListener('focusout', () => { if (paneUI.dirty) paneRedraw(); });
    // being used here counts as using Helium (the workspace lock's timer), and closes the host's menus
    for (const ev of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, () => paneAsk('seen', ev), { capture: true, passive: true });
    document.addEventListener('pointerdown', () => paneAsk('outside'), true);
    HOST.ready(PANE, {
      adopt: (refs) => { Object.assign(state, refs); dataVersion++; memo.clear(); paneRedraw(); },
      settings: () => applySettings(),
      privacy: async (pv) => { pvApply(pv); await pvRedraw(); },
      go: (m) => setMode(m),
      place: panePlace,
      side: () => document.body.classList.toggle('side-open'),
      dragging: (on) => { if (watchIsShown()) { watchUI.last = ''; watchSync(); } void on; },
      lost: (label) => { const id = watchIdFor(label); if (!id) return; delete watchUI.label[id]; watchUI.open = watchUI.open.filter((x) => x !== id); watchUI.sleep[id] = tabUrl(id); if (watchUI.sel === id) { watchUI.rested = id; watchUI.last = ''; } renderWatchIfShown(); },
      stop: paneStop,
    });
  }
  // everything this page holds outside itself is let go before its frame is removed
  function paneStop() {
    clearTimeout(paneUI.timer);
    try { if (state.mode === 'library') codeLeave(); if (state.mode === 'boards') pgLeave(); } catch (e) { console.error(e); }
    raStop();
    watchLeave();
    HOST.keepTabs(watchHandOver());
    pdfClose();
    vaultClear();
    releaseMedia();
    if (api && api.letGo) api.letGo();
  }
  // The open web tabs change hands with the page that shows them: their labels, addresses, and
  // which are asleep. The one giving forgets them.
  function watchHandOver() {
    const t = { label: watchUI.label, open: watchUI.open, sleep: watchUI.sleep, temps: tabUI.temps, at: tabUI.at, sel: watchUI.sel, group: watchUI.group };
    const out = JSON.parse(JSON.stringify(t));
    if (!PANE && !splitOn()) return out;
    Object.assign(watchUI, { label: {}, open: [], sleep: {}, hiddenSince: {}, audio: {} });
    watchUI.suspended.clear();
    tabUI.temps = []; tabUI.at = {};
    watchIdleTimer();
    return out;
  }
  function watchTakeOver(got) {
    if (!got || !got.label) return;
    const t = JSON.parse(JSON.stringify(got)); // this page's own objects
    Object.assign(watchUI.label, t.label);
    Object.assign(watchUI.sleep, t.sleep);
    for (const id of t.open) if (!watchUI.open.includes(id)) { watchUI.open.push(id); watchUI.hiddenSince[id] = Date.now(); }
    for (const x of t.temps) if (!tabUI.temps.some((y) => y.id === x.id)) tabUI.temps.push(x);
    Object.assign(tabUI.at, t.at);
    if (!watchUI.sel) { watchUI.sel = t.sel; watchUI.group = t.group; }
    watchIdleTimer();
  }
