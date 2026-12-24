  // ---------- Stage mode (2.8): a cinema view for a local video or the YouTube player ----------
  // T, the Stage button or a double-click on the video goes in; Esc (or T) comes out. The app's
  // own chrome is hidden and the video fills the window on black; alerts and reminders still
  // show, as their usual small cards in the corner, on top. F11 is separate: either can be on
  // without the other. Works offline for your own files. Watch tabs have their own Stage
  // (60-watch.js), because a web page there is drawn by the system, not by this page.
  // Kept for local files: the volume (one setting for all of them, 2.8) and where you were (each
  // Library item's own position, as before).
  // ----- the window's own full screen (3.0.1 test 5) -----
  // On Windows and Linux the window is built with decorations(false) and the page draws its own
  // title bar, so there is no OS chrome for full screen to hide. Before this, F11 did reach Rust
  // and the window did go full screen, but all the user got back was the strip of screen the
  // taskbar had been on, with Helium's own title bar still there — which looks exactly like F11
  // doing nothing. So the page now follows the window's state.
  //
  // Since 3.4 the bar stays (dropping it took the look of the whole page with it and left an empty
  // strip), with a button in it to leave. Settings › App › Bar in full screen can hide it: then the
  // page gets the whole screen and the bar slides down when the pointer touches the top edge.
  // Either way there is always a button to leave: `fsUI.pill`. Nothing may hide it.
  const FS_PEEK_PX = 3, FS_AWAY_PX = 90; // from the top: closer brings the hidden bar, further lets it go
  const fsUI = { on: false, pill: null };
  const fsHidesBar = () => state.settings.fsBar === 'hide';
  const appIsFullscreen = () => fsUI.on;

  /**
   * Puts the window into or out of full screen and makes the page match.
   * `quiet` leaves out the toast and the complaint, for calls the user did not make themselves
   * (Stage mode turning it on, and reading the state at startup).
   * Returns the state the window is really in afterwards, which a window manager may refuse to
   * change; the page never pretends to be full screen when the window is not.
   */
  async function appFullscreen(on, quiet = false) {
    if (PANE) return paneAsk('appFullscreen', on, quiet);
    if (!api || !api.setFullscreen) {
      if (!quiet) toast('Full screen is not available here.');
      return fsUI.on;
    }
    let now;
    try {
      now = !!(await api.setFullscreen(!!on));
    } catch {
      if (!quiet) toast('Full screen is not available here.');
      return fsUI.on;
    }
    appFullscreenPaint(now);
    if (!quiet && now) toast('Full screen. F11 to leave.');
    return now;
  }

  /** The page's side of it: the class, the pill, and the Watch tab re-laid out to the new size. */
  function appFullscreenPaint(on) {
    fsUI.on = !!on;
    document.body.classList.toggle('fullscreen', fsUI.on);
    document.body.classList.toggle('fs-hide', fsUI.on && fsHidesBar());
    document.body.classList.remove('fs-peek');
    if (typeof wallLater === 'function') wallLater(true); // the window has another size
    // If anything has taken the pill out of the page while full screen is still on, the variable
    // would hold a node that is no longer in the document and there would be no way back on
    // screen. Treat a disconnected pill as no pill.
    if (fsUI.pill && !fsUI.pill.isConnected) fsUI.pill = null;
    if (fsUI.on && !fsUI.pill) {
      const pill = el('button', 'fs-pill', 'Leave full screen (F11)');
      pill.type = 'button';
      pill.title = 'Leave full screen';
      pill.onclick = () => appFullscreen(false);
      fsUI.pill = pill;
    }
    // in the bar where there is one, else in the corner
    if (fsUI.on) { const bar = $('.titlebar'), at = $('#win-controls'); if (!fsHidesBar() && bar && at) bar.insertBefore(fsUI.pill, at); else document.body.append(fsUI.pill); }
    if (!fsUI.on && fsUI.pill) {
      fsUI.pill.remove();
      fsUI.pill = null;
    }
    // a Watch, Lab or Library tab is a child webview placed in the window's own pixels, so it has
    // to be told where its box is now that the window is a different size
    if (typeof watchSync === 'function') requestAnimationFrame(() => watchSync());
  }

  /** Read once at startup: the window can already be full screen before the page draws. */
  async function appFullscreenInit() {
    if (!api || !api.isFullscreen) return;
    try { appFullscreenPaint(!!(await api.isFullscreen())); } catch { /* not available: leave it */ }
  }

  function wireFsBar() {
    document.addEventListener('pointermove', (e) => {
      if (!fsUI.on || !fsHidesBar() || document.body.classList.contains('stage')) return;
      const c = document.body.classList;
      if (e.clientY <= FS_PEEK_PX) c.add('fs-peek');
      else if (e.clientY > FS_AWAY_PX && !document.querySelector('.titlebar :focus-visible')) c.remove('fs-peek');
    }, { passive: true });
  }

  const STAGE_SEEK_S = 5; // ← and → in Stage mode
  const STAGE_VOL_STEP = 0.1; // ↑ and ↓
  const stageUI = { kind: '', el: null, before: null, fsBefore: null };

  const stageOn = () => !!stageUI.kind;
  // the volume your own videos and sounds start at
  function mediaVolume() {
    const v = Number(state.settings.stageVolume);
    return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 1;
  }
  let volTimer = 0;
  function keepVolume(v) {
    if (!Number.isFinite(v) || v < 0 || v > 1) return;
    state.settings.stageVolume = Math.round(v * 100) / 100;
    clearTimeout(volTimer);
    volTimer = setTimeout(save, 500); // dragging the slider saves once, not fifty times
  }
  // every Library video and sound: starts at the kept volume, and keeps any change
  function mediaRemember(m) {
    m.volume = mediaVolume();
    m.addEventListener('volumechange', () => keepVolume(m.volume));
  }

  // kind: 'video' (a <video> of yours) or 'youtube' (the player in this window)
  function stageEnter(kind, target) {
    if (!target || stageOn()) return;
    stageUI.kind = kind;
    stageUI.el = target;
    stageUI.before = document.activeElement;
    target.classList.add('stage-target');
    document.body.classList.add('stage', 'stage-' + kind);
    wallRun(); // nobody sees the wallpaper under Stage
    if (kind === 'video') { target.focus({ preventScroll: true }); }
    // 3.0.1 test 5: Stage fills the screen, not only the window, and remembers what to go back to
    stageUI.fsBefore = appIsFullscreen();
    appFullscreen(true, true);
    stageAnnounce('Stage mode. Esc to leave.');
  }
  function stageLeave() {
    if (!stageOn()) return;
    const { kind, el: target, before, fsBefore } = stageUI;
    if (target) target.classList.remove('stage-target');
    document.body.classList.remove('stage', 'stage-' + kind);
    wallRun();
    stageUI.kind = ''; stageUI.el = null; stageUI.before = null; stageUI.fsBefore = null;
    if (fsBefore === false) appFullscreen(false, true); // they were not full screen before Stage
    if (before && before.isConnected && typeof before.focus === 'function') before.focus({ preventScroll: true });
    stageAnnounce('Left Stage mode.');
  }
  function stageToggle(kind, target) { if (stageOn()) stageLeave(); else stageEnter(kind, target); }
  function stageAnnounce(text) {
    let live = $('#stage-live');
    if (!live) { live = el('div', 'sr-only'); live.id = 'stage-live'; live.setAttribute('aria-live', 'polite'); document.body.append(live); }
    live.textContent = text;
  }
  // a section change, a closed player or a removed video ends Stage mode
  function stageCheck() { if (stageOn() && (!stageUI.el || !stageUI.el.isConnected || (stageUI.kind === 'video' && state.mode !== 'library') || (stageUI.kind === 'youtube' && $('#online-dock').hidden))) stageLeave(); }

  // the Stage button for a Library video
  function stageButtonFor(video) {
    const b = el('button', 'btn ghost', 'Stage (T)');
    b.type = 'button';
    b.title = 'A cinema view: the app hides and the video fills the window (T; Esc to leave)';
    b.onclick = () => stageToggle('video', video);
    video.addEventListener('dblclick', (e) => { e.preventDefault(); stageToggle('video', video); });
    return b;
  }
  // the Stage button for the YouTube player in this window
  function stageYoutube() {
    const dock = $('#online-dock');
    if (!dock || dock.hidden) return toast('Open a YouTube video or playlist first.');
    stageToggle('youtube', dock);
  }

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || state.mode === 'watch') return; // Watch handles its own keys
    const t = e.target;
    const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (stageOn()) {
      // Esc leaves Stage only: the viewer under it stays open
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stageLeave(); return; }
      if ((e.key === 't' || e.key === 'T') && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopImmediatePropagation(); stageLeave(); return; }
      const v = stageUI.kind === 'video' ? stageUI.el : null;
      if (!v || typing) return;
      // a native control inside the video has these too; doing them here makes them work wherever focus is
      if (e.key === ' ') { e.preventDefault(); if (v.paused) v.play().catch(() => {}); else v.pause(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); v.currentTime = Math.max(0, v.currentTime - STAGE_SEEK_S); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); v.currentTime = Math.min(v.duration || Infinity, v.currentTime + STAGE_SEEK_S); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); v.volume = Math.min(1, v.volume + STAGE_VOL_STEP); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); v.volume = Math.max(0, v.volume - STAGE_VOL_STEP); }
      return;
    }
    if ((e.key === 't' || e.key === 'T') && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const v = document.querySelector('#view video.lib-video');
      if (v && state.mode === 'library') { e.preventDefault(); stageEnter('video', v); }
    }
  }, true);

  // the in-app test gives a video the same wiring the Library's viewer does (mediaRemember and
  // the Stage button): on Linux the test machine's web view cannot play Library files themselves
  window.heliumDiagnostics.stageWire = (v) => { mediaRemember(v); return stageButtonFor(v); };
  window.heliumDiagnostics.stage = () => ({ kind: stageUI.kind, target: stageUI.el ? (stageUI.el.id || stageUI.el.className) : '', volume: mediaVolume() });
