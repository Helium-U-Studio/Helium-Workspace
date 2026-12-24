  // ---------- widgets panel (the button on the right of the title bar) ----------
  // Small extras that sit beside your work: weather, world clock, alarms and stopwatch, today's
  // events, and music. Only the weather card uses the internet, and only once it's turned on.
  const WX = () => state.weather;
  const WX_TEXT = { 0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers',
    85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, hail' };
  const wxKind = (code, day = true) => code === 0 || code === 1 ? (day ? 'sun' : 'moon') : code === 2 ? (day ? 'partly' : 'partly-night') : code === 3 ? 'cloud' : code === 45 || code === 48 ? 'fog'
    : code >= 51 && code <= 57 ? 'drizzle' : (code >= 61 && code <= 67) || (code >= 80 && code <= 82) ? 'rain' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : code >= 95 ? 'storm' : 'cloud';
  // little drawn weather icons (no image files, no internet)
  function wxIcon(code, day = true, size = 28) {
    const k = wxKind(code, day);
    const sun = '<circle cx="12" cy="12" r="4.2" fill="#ffc94a"/><g stroke="#ffc94a" stroke-width="1.8" stroke-linecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g>';
    const moon = '<path d="M15.5 3.5a8 8 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5z" fill="#d9dcff"/>';
    const cloud = (x = 0, y = 0, c = '#cfd6e4') => `<path transform="translate(${x} ${y})" d="M7.5 19h9.3a4.2 4.2 0 0 0 .6-8.4 5.6 5.6 0 0 0-10.6 1.6A3.4 3.4 0 0 0 7.5 19z" fill="${c}"/>`;
    const drops = (n, c = '#6fb1ff') => [...Array(n)].map((_, i) => `<path d="M${8 + i * 4} 20.5l-1 2.3" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>`).join('');
    const body = {
      sun, moon,
      partly: `<g transform="translate(-3 -3) scale(.8)">${sun}</g>${cloud(1, 2)}`,
      'partly-night': `<g transform="translate(-2 -3) scale(.75)">${moon}</g>${cloud(1, 2)}`,
      cloud: cloud(0, 0),
      fog: `${cloud(0, -2, '#b9c0cc')}<path d="M4 20h16M6 22.5h12" stroke="#b9c0cc" stroke-width="1.6" stroke-linecap="round"/>`,
      drizzle: `${cloud(0, -3)}${drops(2)}`,
      rain: `${cloud(0, -3, '#aab4c6')}${drops(3)}`,
      snow: `${cloud(0, -3)}<g fill="#fff">${[8, 12, 16].map((x) => `<circle cx="${x}" cy="21.3" r="1.2"/>`).join('')}</g>`,
      storm: `${cloud(0, -3, '#8e97aa')}<path d="M12.5 16l-2.6 4h2.4l-1.4 3.5 4-5h-2.5l1.6-2.5z" fill="#ffd24a"/>`,
    }[k];
    const span = el('span', 'wx-icon');
    span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
    span.title = WX_TEXT[code] || '';
    return span;
  }
  const temp = (c) => state.settings.weatherUnits === 'f' ? `${Math.round(c * 9 / 5 + 32)}°` : `${Math.round(c)}°`;
  const wind = (kmh) => state.settings.weatherUnits === 'f' ? `${Math.round(kmh / 1.609)} mph` : `${Math.round(kmh)} km/h`;
  const wxPlace = () => WX().places.find((p) => p.id === WX().current) || WX().places[0] || null;
  let wxBusy = false, wxError = '';

  async function refreshWeather(force) {
    const p = wxPlace();
    if (!api || !state.settings.weatherOn || !p || wxBusy) return;
    const c = WX().cache[p.id];
    if (!force && c && Date.now() - c.at < 30 * MIN) return;
    wxBusy = true;
    paintWidgets();
    try {
      const data = await api.weatherForecast(p.lat, p.lon);
      WX().cache[p.id] = { at: Date.now(), data };
      wxError = '';
      save({ quiet: true });
    } catch (e) {
      wxError = String(e && e.message || e) === 'offline' ? 'offline' : String(e && e.message || e);
    }
    wxBusy = false;
    paintWidgets();
    paintWeatherChip();
  }
  function paintWeatherChip() {
    const b = $('#btn-widgets');
    if (!b) return;
    const p = wxPlace(), c = p && WX().cache[p.id];
    const cur = c && c.data && c.data.current;
    b.replaceChildren();
    if (state.settings.weatherOn && cur) {
      b.append(wxIcon(cur.weather_code, !!cur.is_day, 18), el('span', 'wb-temp', temp(cur.temperature_2m)));
      b.title = `${pvAttr(p.name)}: ${WX_TEXT[cur.weather_code] || ''}, ${temp(cur.temperature_2m)} · widgets (W)`;
    } else {
      const g = el('span', 'wb-grid');
      g.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><g fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></g></svg>';
      b.append(g);
      b.title = 'Widgets: weather, world clock, alarms, today (W)';
    }
  }

  function untilAgo(t) {
    const m = Math.round((Date.now() - t) / MIN);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
  }

  function worldCardSmall() {
    const card = el('section', 'wg');
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'World clock'));
    const more = el('button', 'btn ghost wg-mini', 'Edit');
    more.onclick = () => { closeWidgets(); openAlarms(true, 'world'); };
    head.append(more);
    card.append(head);
    for (const [name, , tz] of savedCities().slice(0, 6)) {
      const r = el('div', 'wg-row');
      r.append(el('span', null, name), el('span', 'set-hint', `${cityDayWord(tz) === 'Today' ? '' : cityDayWord(tz) + ' · '}${diffText(tz).replace(' as here', '')}`), el('b', 'wg-time', cityTime(tz)));
      card.append(r);
    }
    if (!savedCities().length) card.append(el('p', 'set-hint', 'No cities yet.'));
    return card;
  }
  // the web search card: the same box as on the Desktop
  function webSearchCard() {
    const card = el('section', 'wg');
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Web search'), el('span', 'wg-sub', 'Ctrl + Shift + K'));
    card.append(head, webSearchBox());
    return card;
  }
  // quick tools: things that used to live only in Settings or behind a shortcut
  function toolsCard() {
    const card = el('section', 'wg');
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Tools'));
    card.append(head);
    const mac = api && api.platform === 'darwin';
    const row = (label, side, fn, id) => {
      const r = el('button', 'wg-row wg-link');
      if (id) r.id = id;
      r.append(el('span', null, label), el('b', 'wg-time', side));
      r.onclick = fn;
      card.append(r);
    };
    row(taskManagerName(), api && api.platform === 'win32' ? 'Ctrl+Shift+Esc' : '›', openTaskManager, 'wg-taskmgr');
    row('Quick capture', 'Ctrl+Alt+H', () => { closeWidgets(); openQuick(''); }, 'wg-quick');
    row(mac ? 'Open Terminal' : 'Open PowerShell', '›', () => openTerminal(false), 'wg-shell');
    if (!mac) row('PowerShell as administrator', '›', () => openTerminal(true), 'wg-shell-admin');
    const snip = (video) => { if (!api || !api.openSnippingTool) return toast('This needs the desktop app.'); api.openSnippingTool(video).catch((e) => toast(String(e && e.message || e))); };
    row('Screenshot into the Library', '▣', () => { closeWidgets(); captureShot(); }, 'wg-shot');
    row('Record the screen into the Library', '●', () => { closeWidgets(); captureRecord(); }, 'wg-rec');
    row(mac ? 'Screenshot tool' : 'Snip the screen (Snipping Tool)', '›', () => snip(false), 'wg-snip');
    if (!mac) row('Record the screen (Snipping Tool)', '›', () => snip(true), 'wg-snip-video');
    if (onlineNow) row(dockTucked() ? 'Show the online player' : 'Hide the online player', '♫', () => { tuckDock(!dockTucked()); paintWidgets(); }, 'wg-dock');
    return card;
  }

  function clockToolsCard() {
    const card = el('section', 'wg');
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Alarms & stopwatch'));

    card.append(head);
    const next = soonestAlarm();
    const r1 = el('button', 'wg-row wg-link');
    r1.append(el('span', null, next ? `${next.a.label || 'Alarm'}` : 'No alarms set'), el('b', 'wg-time', next ? R.fmtTime(next.at) : '+'));
    r1.onclick = () => { closeWidgets(); openAlarms(true, 'alarms'); };
    const r2 = el('button', 'wg-row wg-link');
    r2.append(el('span', null, SW().running ? 'Stopwatch running' : swElapsed() ? 'Stopwatch paused' : 'Stopwatch'), el('b', 'wg-time sw-mini', fmtSw(swElapsed(), false)));
    r2.onclick = () => { closeWidgets(); openAlarms(true, 'stopwatch'); };
    const fl = FOCUS();
    const r3 = el('button', 'wg-row wg-link');
    r3.append(el('span', null, fl.phase === 'work' ? (fl.running ? 'Focusing' : 'Focus paused') : fl.phase === 'break' ? 'On a break' : 'Focus timer'), el('b', 'wg-time', fl.phase === 'idle' ? `${state.settings.focusWork} min` : fmtSw(focusLeft(), false)));
    r3.onclick = () => { closeWidgets(); openAlarms(true, 'focus'); };
    card.append(r1, r2, r3);
    return card;
  }
  function todayCard() {
    const card = el('section', 'wg');
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Today & tomorrow'));
    card.append(head);
    const from = new Date(), to = R.addDays(R.startOfDay(from), 2);
    const occ = R.allOccurrences(vEvents().filter((e) => e.start && !e.board), R.startOfDay(from), to)
      .filter((o) => !isDone(o) && (o.ev.allDay || isTask(o.ev) || o.end > from))
      .sort((a, b) => a.start - b.start).slice(0, 7);
    if (!occ.length) card.append(el('p', 'set-hint', 'Nothing planned. Enjoy the space.'));
    for (const o of occ) {
      const r = el('button', 'wg-row wg-link');
      const dot = el('span', 'wg-dot');
      dot.style.background = colorOf(o.ev);
      r.append(dot, el('span', 'wg-ev', evT(o.ev)), el('span', 'set-hint', whenText(o)));
      r.onclick = () => { closeWidgets(); openEditor(o); };
      card.append(r);
    }
    return card;
  }
  function musicCard() {
    const card = el('section', 'wg');
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Music'));
    card.append(head);
    const st = Music.state();
    const r = el('div', 'wg-row');
    const play = el('button', 'mp-play' + (st.playing ? ' on' : ''));
    play.append(icon(st.playing ? 'pause' : 'play', 16));
    play.onclick = () => { musicToggle(); setTimeout(paintWidgets, 300); };
    const open = el('button', 'btn ghost wg-mini', 'Player');
    open.onclick = () => { closeWidgets(); openMusic(true); };
    r.append(play, el('span', 'wg-ev', onlineNow ? onlineNow.name : st.playing ? st.name : 'Nothing playing'), open);
    card.append(r);
    return card;
  }

  function paintWidgets() {
    if (PANE) return undefined; // Widgets are the host's
    return slow('draw widgets', () => keepPlace(() => paintWidgetsNow(), $('#widgets-body')));
  }
  function paintWidgetsNow() {
    const panel = $('#widgets');
    if (!panel || panel.hidden) return;
    const body = $('#widgets-body');
    const keep = document.activeElement && body.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && !['range', 'checkbox'].includes(document.activeElement.type) ? document.activeElement.value : null;
    if (keep !== null) return; // don't redraw under someone typing a place name
    if (sys.held) return; // nor while a slider is being moved
    if (fidget.held) return; // nor under a hand that is holding the spinner or the ball
    if (glide.held || wgEd.held !== null) return; // nor while a row, a widget or the panel's side is being dragged
    const at = body.scrollTop;
    body.replaceChildren(...(widgetEdit ? widgetEditor() : widgetList())); // which and in what order: 83-widget-faces.js
    widgetsLayout(); wgWatch(); // where and how large: 83b-widget-edit.js
    body.scrollTop = at;
  }
  function openWidgets() {
    if (PANE) return paneAsk('openWidgets');
    $('#widgets').hidden = false;
    widgetsWidth();
    requestAnimationFrame(() => $('#widgets').classList.add('open'));
    paintWidgets();
    refreshWeather();
  }
  function closeWidgets() {
    if (PANE) return paneAsk('closeWidgets');
    const p = $('#widgets');
    if (p.contains(document.activeElement)) document.activeElement.blur(); // a box still in focus would keep the panel from being drawn again
    p.classList.remove('open');
    if (widgetEdit) $('#widgets-edit').click(); // shut while editing: done
    chessEndWorker(); // the computer stops thinking with the panel shut; it picks up when the Games card is shown again
    setTimeout(() => { if (!p.classList.contains('open')) p.hidden = true; }, 220);
  }
  function wireWidgets() {
    $('#btn-widgets').onclick = (e) => { e.stopPropagation(); if ($('#widgets').classList.contains('open')) closeWidgets(); else openWidgets(); };
    $('#widgets-close').onclick = closeWidgets;
    document.addEventListener('mousedown', (e) => {
      if ($('#widgets').classList.contains('open') && !e.target.closest('#widgets, #btn-widgets, .overlay, #alarm-pop, #music-pop, .voice-pill, #cap-pill, #toast, #ctx-menu, .pet')) closeWidgets(); // the recording bar, a message, a menu or the character are not "outside"
    });
    paintWeatherChip();
    refreshWeather();
    setInterval(() => refreshWeather(), 10 * MIN); // only fetches when the forecast is 30 min old
    setInterval(() => { paintWidgets(); }, 30 * 1000); // clocks and "updated … ago" stay fresh
  }

