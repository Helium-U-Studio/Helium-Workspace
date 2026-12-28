  // ---------- the Control Centre (3.3.2) ----------
  // One panel under a button at the top right with the switches that are otherwise spread over the
  // top bar, Widgets and Settings. It holds nothing of its own: each tile shows and changes the
  // same setting as its usual place.
  // Ownership: while open, one timer (the focus countdown) and one music listener; both go with it.
  const CC_TICK_MS = 1000;
  const ccUI = { timer: 0, music: null, mixer: false };
  const CC_ICONS = {
    private: 'M3 3l18 18M10.600 5.100A10 10 0 0 1 12 5c5 0 9 4.500 10 7a12 12 0 0 1-3.200 4.300M6.600 6.600C4.400 8 2.900 10.100 2 12c1 2.500 5 7 10 7 1.700 0 3.300-.5 4.600-1.300M9.900 9.900a3 3 0 0 0 4.200 4.200',
    bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', still: 'M8 5v14M16 5v14',
    wall: 'M3.500 16c2.500 0 2.500-2 5-2s2.500 2 5 2 2.500-2 5-2 2 1 2 1M3.500 11c2.500 0 2.500-2 5-2s2.500 2 5 2 2.500-2 5-2 2 1 2 1',
    mission: 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z', split: 'M4 5h16v14H4zM12 5v14', shot: 'M4 8h4l1.500-2h5L16 8h4v11H4zM12 10.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    quick: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3', calc: 'M6 4h12v16H6zM9 7.500h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01', task: 'M4 5h16v14H4zM7 15l3-4 2.500 3L15 9l2 3', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
    phone: 'M8 3h8a1.500 1.500 0 0 1 1.500 1.500v15A1.500 1.500 0 0 1 16 21H8a1.500 1.500 0 0 1-1.500-1.500v-15A1.500 1.500 0 0 1 8 3zM11 5.500h2M10.500 18.500h3',
    voice: 'M4 5h16v11h-8l-4 4v-4H4zM8 9h8M8 12.500h5',
    clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 2',
  };
  function ccIcon(id) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', CC_ICONS[id]);
    s.append(p);
    return s;
  }
  function ccPaint() {
    const pop = $('#cc-pop');
    if (!pop || pop.hidden) return;
    const held = document.activeElement && pop.contains(document.activeElement) ? document.activeElement : null;
    if (sys.held || (held && held.type === 'range')) return; // not under a hand on a slider
    const key = held ? held.dataset.cc : '';
    const s = state.settings;
    const tile = (cls, ...kids) => { const t = el('div', `cc-tile ${cls}`); t.append(...kids); return t; };
    // a round switch with its name and what it is now
    const sw = (id, ic, label, now, on, fn) => {
      const b = el('button', 'cc-sw' + (on ? ' on' : ''));
      b.type = 'button'; b.dataset.cc = id;
      b.setAttribute('aria-pressed', String(on));
      const dot = el('span', 'cc-dot'); dot.append(ccIcon(ic));
      const t = el('span', 'cc-text'); t.append(el('b', null, label), el('span', null, now));
      b.append(dot, t);
      b.onclick = fn;
      return b;
    };
    const live = wallBg().kind === 'live';
    const set = (key2, v) => { setPref(key2, v); ccPaint(); };
    const switches = tile('cc-switches',
      sw('private', 'private', 'Private', PV.on ? 'On' : 'Off', PV.on, () => { ccOpen(false); pvToggle(); }),
      sw('notify', 'bell', 'Notifications', s.notify ? 'On' : 'Silent', !!s.notify, () => set('notify', !s.notify)),
      sw('full', 'full', 'Full screen', appIsFullscreen() ? 'On' : 'Off', appIsFullscreen(), () => { appFullscreen(!appIsFullscreen()); setTimeout(ccPaint, 300); }),
      sw('wall', 'wall', 'Living wallpaper', live ? Wall.nameOf(wallBg().live, wallLight()) : 'Off', live, () => { const bg = wallBg(); if (live) setDeskBg({ kind: s.deskBgWas || 'default' }); else { s.deskBgWas = bg.kind; setDeskBg({ kind: 'live' }); } if (state.mode === 'desktop') renderDesktop(); ccPaint(); }));
    if (api && api.narratorLine) switches.append(sw('narrator', 'voice', 'Narrator', NAR().on ? Narrator.OFTEN[NAR().often].name : 'Off', NAR().on, () => narSwitch()));
    // the focus timer
    const f = FOCUS(), idle = f.phase === 'idle';
    const go = el('button', 'cc-round'); go.type = 'button'; go.dataset.cc = 'focus'; go.append(icon(f.running ? 'pause' : 'play', 18));
    go.setAttribute('aria-label', f.running ? 'Pause the focus timer' : idle ? 'Start the focus timer' : 'Go on with the focus timer');
    go.onclick = () => { focusToggle(); if (state.mode === 'desktop') renderDesktop(); ccPaint(); };
    const stop = el('button', 'btn ghost wg-mini', 'Stop'); stop.type = 'button'; stop.dataset.cc = 'focus-stop'; stop.onclick = () => { focusReset(); if (state.mode === 'desktop') renderDesktop(); ccPaint(); };
    const time = el('div', 'cc-time', idle ? `${s.focusWork}:00` : fmtSw(focusLeft(), false)); time.id = 'cc-focus';
    const fr = el('div', 'cc-row'); fr.append(go, time, ...(idle ? [] : [stop]));
    const focus = tile('cc-focus', el('div', 'cc-h', idle ? 'Focus' : f.phase === 'work' ? (f.running ? 'Focusing' : 'Focus, paused') : 'On a break'), fr);
    // music, and one slider for whatever is playing
    const st = Music.state(), name = onlineNow ? onlineNow.name : st.playing ? st.name : '';
    const play = el('button', 'cc-round'); play.type = 'button'; play.dataset.cc = 'music'; play.append(icon(st.playing ? 'pause' : 'play', 18)); play.setAttribute('aria-label', 'Play or pause music'); play.onclick = () => { musicToggle(); setTimeout(ccPaint, 250); };
    const nm = el('button', 'cc-music'); nm.type = 'button'; nm.dataset.cc = 'music-open'; nm.title = 'Open the player'; nm.append(el('b', null, name || 'Cozy music'), el('span', null, onlineNow ? 'Online' : st.playing ? 'Playing' : 'Press play for ' + ((Music.STATIONS.find((x) => x.id === s.musicLast) || Music.STATIONS[0]).name))); nm.onclick = (e) => { e.stopPropagation(); ccOpen(false); openMusic(true); };
    const mr = el('div', 'cc-row'); mr.append(play, nm);
    if (!onlineNow && st.kind === 'file' && myTracks.length > 1) for (const [id, fn, label] of [['prev', () => Music.prev(), 'Previous'], ['next', () => Music.next(), 'Next']]) { const b = el('button', 'icon-btn'); b.type = 'button'; b.dataset.cc = id; b.append(icon(id)); b.setAttribute('aria-label', label); b.onclick = fn; mr.append(b); }
    const yt = onlineNow && onlineNow.kind === 'youtube';
    const vol = el('label', 'cc-slide'); const range = el('input'); range.type = 'range'; range.min = '0'; range.max = '100'; range.dataset.cc = 'volume'; range.setAttribute('aria-label', yt ? 'YouTube volume' : 'Music volume');
    range.value = String(yt ? ytVolume() : Math.round(s.musicVolume * 100));
    range.oninput = () => (yt ? ytSetVolume(Number(range.value)) : Music.setVolume(range.value / 100));
    range.onchange = () => { if (!yt) { s.musicVolume = range.value / 100; save(); } };
    vol.append(icon('vol', 18), range);
    const music = tile('cc-wide', mr, vol);
    // one of a few: theme and look
    const seg = (id, label, list, now, fn) => {
      const box = el('div', 'cc-seg'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', label);
      for (const [v, l] of list) { const b = el('button', v === now ? 'on' : '', l); b.type = 'button'; b.dataset.cc = `${id}-${v}`; b.setAttribute('aria-pressed', String(v === now)); b.onclick = () => fn(v); box.append(b); }
      const r = el('div', 'cc-segrow'); r.append(el('span', 'cc-h', label), box);
      return r;
    };
    const looks = tile('cc-wide', seg('theme', 'Theme', [['light', 'Light'], ['dark', 'Dark'], ['system', 'Auto']], s.theme, (v) => set('theme', v)), seg('look', 'Look', LOOKS, lookSet(), (v) => set('look', v)));
    // things to open
    const acts = el('div', 'cc-acts');
    const act = (id, ic, label, fn) => { const b = el('button', 'cc-act'); b.type = 'button'; b.dataset.cc = id; const d = el('span', 'cc-dot'); d.append(ccIcon(ic)); b.append(d, el('span', null, label)); b.onclick = (e) => { e.stopPropagation(); ccOpen(false); fn(); }; acts.append(b); };
    act('mission', 'mission', 'All sections', () => openMission());
    act('split', 'split', 'Side by side', () => splitMenu(true));
    act('shot', 'shot', 'Screenshot', () => captureShot());
    act('quick', 'quick', 'Quick note', () => openQuick(''));
    act('calc', 'calc', 'Calculator', () => openCalc(true));
    act('clock', 'clock', 'Alarms', () => openAlarms(true, 'alarms'));
    act('task', 'task', taskManagerName(), () => openTaskManager());
    if (api && api.phoneStatus) act('phone', 'phone', 'iPhone screen', () => phOpen());
    act('lock', 'lock', 'Lock Helium', () => lockNowAction());
    // the sheet behind the tiles (#cc-pop::before) does not scroll: only .cc-scroll does. So the blur stays as it is while
    // the tiles move (3.7.2)
    let box = pop.querySelector('.cc-scroll');
    if (!box) { box = el('div', 'cc-scroll'); pop.replaceChildren(box); }
    box.replaceChildren(...sysTiles(tile), switches, focus, music, looks, acts);
    pop.classList.toggle('tall', box.scrollHeight > window.innerHeight - 74); // then it scrolls
    const back = key && pop.querySelector(`[data-cc="${key}"]`);
    if (back) back.focus();
  }
  function ccOpen(show) {
    if (PANE) return paneAsk('ccOpen', show);
    const pop = $('#cc-pop'), on = show === undefined ? pop.hidden : !!show;
    if (on === !pop.hidden) return undefined;
    clearInterval(ccUI.timer); ccUI.timer = 0;
    if (ccUI.music) { ccUI.music(); ccUI.music = null; }
    pop.hidden = !on;
    $('#btn-cc').setAttribute('aria-expanded', String(on));
    ccUI.mixer = false;
    if (!on) { setTimeout(() => { if (pop.hidden) pop.replaceChildren(); }, 220); return undefined; } // emptied when it has faded
    $('#alarm-pop').hidden = true; $('#music-pop').hidden = true; splitMenu(false);
    const r = $('#btn-cc').getBoundingClientRect();
    pop.style.top = `${r.bottom + 9}px`;
    pop.style.right = `${Math.max(10, window.innerWidth - r.right - 60)}px`;
    ccPaint();
    sysWatch(); // Wi-Fi, sound and the rest, as they are now (82-system.js)
    ccUI.timer = setInterval(() => { const t = $('#cc-focus'); if (t && FOCUS().running) t.textContent = fmtSw(focusLeft(), false); }, CC_TICK_MS);
    ccUI.music = Music.onChange(() => ccPaint());
    pop.querySelector('button').focus({ preventScroll: true });
    return undefined;
  }
  function wireControlCentre() {
    $('#btn-cc').onclick = (e) => { e.stopPropagation(); ccOpen(); };
    document.addEventListener('mousedown', (e) => { if (!$('#cc-pop').hidden && !e.target.closest('#cc-pop, #btn-cc')) ccOpen(false); });
    window.addEventListener('blur', () => { if (document.activeElement && document.activeElement.tagName === 'IFRAME') ccOpen(false); }); // pressed inside a part of a split view
    $('#cc-pop').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ccOpen(false); $('#btn-cc').focus(); } });
  }
  window.heliumDiagnostics.controlCentre = () => ({ open: !$('#cc-pop').hidden, timer: !!ccUI.timer, music: !!ccUI.music });
