  // ---------- settings ----------
  const darkMQ = window.matchMedia('(prefers-color-scheme: dark)');
  function applySettings() {
    const s = state.settings;
    const light = s.theme === 'light' || (s.theme === 'system' && !darkMQ.matches);
    document.body.classList.toggle('light', light);
    const root = document.documentElement.style;
    root.setProperty('--accent', s.accent);
    root.setProperty('--accent-ink', inkFor(s.accent));
    document.body.classList.toggle('bars-stay', s.scrollBars === 'always'); // 77-feel.js
    document.body.spellcheck = !!s.spellcheck;
    // 2.7: high contrast, and less motion everywhere (or as the computer asks)
    document.body.classList.toggle('hc', s.contrast === 'high');
    document.body.classList.toggle('calm', calmMotion());
    lookApply(); // Glass and Water, and the wall behind them (76-looks.js)
    // notes background: only a plain #rrggbb is ever put into the page's styles
    const bg = /^#[0-9a-f]{6}$/i.test(s.notesBg || '') ? s.notesBg : '';
    if (bg) root.setProperty('--notes-bg', bg); else root.removeProperty('--notes-bg');
    document.body.classList.toggle('notes-bg', !!bg);
    document.body.classList.toggle('notes-bg-light', !!bg && inkFor(bg) !== '#fff' && inkFor(bg) !== '#ffffff');
    if (PANE) return; // the window, the sound and the clock are the host's
    splitTellParts('settings');
    if (api) api.applySettings({ theme: s.theme, zoom: s.zoom, closeToTray: s.closeToTray, spellcheck: s.spellcheck });
    if (api && api.musicOutput) api.musicOutput(typeof s.soundOut === 'string' ? s.soundOut : '').catch(() => {});
    tickClock();
  }
  // less motion: the setting, or the computer's own preference when it is left on "Match my computer"
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  function calmMotion() { const m = state.settings.motion; return m === 'reduce' || (m !== 'full' && reduceMQ.matches); }
  reduceMQ.addEventListener('change', () => applySettings());
  function setPref(key, value) {
    state.settings[key] = value;
    if (key === 'lookClear') delete state.settings.glassBlur; // it brings a blur of its own
    save();
    if (key === 'theme') nar('theme');
    if (key === 'quickCapture') return applyQuickHotkey().then(render);
    if (key === 'ytReroute') return applyReroute().then(render);
    applySettings();
    if (PANE) paneAsk('applySettings');
    render();
  }

  // "YouTube in Discord window shares" (reroute.rs). The note under the setting says what happened.
  let rerouteNote = '';
  async function applyReroute() {
    const want = state.settings.ytReroute || 'off';
    if (!api || !api.rerouteStart || api.platform === 'darwin') return;
    if (want === 'off') { rerouteNote = ''; return api.rerouteStop().catch(() => {}); }
    try {
      await api.rerouteStart(want === 'mute');
      rerouteNote = want === 'mute' ? 'On. YouTube is now played from Helium’s own process (and muted in WebView2, so you hear it once). Pick “Off” if anything sounds wrong' : 'On, without muting. If you hear an echo, pick “On” instead';
      setTimeout(rerouteWatch, REROUTE_WATCH_MS);
    } catch (e) {
      rerouteNote = `Could not start: ${String(e && e.message || e)}`;
      toast(rerouteNote);
    }
  }

  // the capture runs in a helper process (reroute.rs): if it fails, Helium keeps running and says so
  const REROUTE_WATCH_MS = 3000;
  async function rerouteWatch() {
    if (!api || !api.rerouteStatus || (state.settings.ytReroute || 'off') === 'off') return;
    try {
      const s = await api.rerouteStatus();
      if (s.running || !s.error) return;
      rerouteNote = `Stopped: ${s.error} Details are in reroute.log in the data folder.`;
      toast('The YouTube re-route stopped. Helium is fine; see Settings › Music.');
      if (state.mode === 'settings') render();
    } catch { /* nothing to report */ }
  }
  // at launch: never start again by itself if Helium closed while it was running last time
  async function rerouteAutoStart() {
    try {
      const s = api && api.rerouteStatus ? await api.rerouteStatus() : null;
      if (s && s.crashedLast) {
        state.settings.ytReroute = 'off';
        save();
        rerouteNote = 'Switched off: Helium closed while the re-route was running last time. Details are in reroute.log in the data folder. Switch it on again to retry.';
        toast('“YouTube in Discord window shares” was switched off: Helium closed while it was running last time.');
        if (state.mode === 'settings') render();
        return;
      }
    } catch { /* no status: start as usual */ }
    return applyReroute();
  }

  // what the re-route is doing: running, how many seconds of sound it has passed on, any error
  async function checkReroute() {
    if (!api || !api.rerouteStatus) return toast('This needs the desktop app on Windows.');
    try {
      const a = await api.rerouteStatus();
      await new Promise((r) => setTimeout(r, 2000));
      const b = await api.rerouteStatus();
      const secs = Math.round((b.frames || 0) / 48000), flowing = (b.frames || 0) > (a.frames || 0);
      const loud = Number(b.peak) || 0, level = loud > 0 ? `${Math.round(20 * Math.log10(loud))} dB` : 'silent';
      // with this on, YouTube plays in the separate Helium Player, whose sound the re-route never sees
      const apart = state.settings.privatePlayer === true;
      rerouteNote = !b.supported ? 'Re-routing is only possible on Windows.'
        : apart ? '“Keep YouTube out of screen shares” (below) is on: YouTube then plays in the separate Helium Player, which shares never hear and the re-route does not capture. Turn that off.'
          : b.error ? `Not running: ${b.error} Details are in reroute.log in the data folder.`
            : !b.running ? 'Off. Pick “On” above first.'
              : flowing && loud >= 0.001 ? `Working: YouTube’s sound is reaching Helium and is played again from Helium itself (${secs} s so far, loudest ${level}). If Discord still hears nothing, the setting to check is in Discord (see Troubleshooting), and tell me this line.`
                : flowing ? `Running, but what Windows hands over is silent (${secs} s so far, ${level}). Is a YouTube song playing, not paused? If it is, pick “On, without muting WebView2” and check again, and send me this line.`
                  : `Running, but no sound is coming from YouTube right now (${secs} s so far, last step: ${b.stage || 'none'}). Is a YouTube song playing in Helium, not paused?`;
    } catch (e) { rerouteNote = `Could not check: ${String(e && e.message || e)}`; }
    toast(rerouteNote.split('.')[0] + '.');
    render();
  }

  const REMINDER_OPTS = [['', 'None'], [0, 'At the time'], [5, '5 minutes before'], [10, '10 minutes before'], [15, '15 minutes before'],
    [30, '30 minutes before'], [60, '1 hour before'], [120, '2 hours before'], [1440, '1 day before']];
  // whether a NASA ADS token is kept (it never comes back to the page itself)
  let adsHasToken = false;
  function adsRefresh() { if (api && api.adsTokenStatus) api.adsTokenStatus().then((v) => { adsHasToken = !!v; if (state.mode === 'settings') render(); }).catch(() => {}); }
  function settingsSchema() {
    const mac = !!api && api.platform === 'darwin';
    return [
      ['Appearance', [
        { key: 'theme', label: 'Theme', options: [['dark', 'Dark'], ['light', 'Light'], ['system', 'Match my computer']] },
        { key: 'look', label: 'Look', hint: state.settings.contrast === 'high' ? 'High contrast is on, so the Helium look is used' : seeThroughMQ.matches ? 'This computer asks for less transparency, so the Helium look is used' : 'Glass: frosted sheets and controls like a Mac. Water: clear droplets that bend the background, and controls like an iPhone. Both reach every section', type: 'look', options: LOOKS },
        ...(lookSet() !== 'current' ? [{ key: 'lookClear', label: 'How clear', hint: 'Frosted is the easiest to read over a busy picture', options: LOOK_CLEAR }] : []),
        !PV.on && { label: 'Your name', type: 'text', hint: 'For the greeting on the Desktop: “Good evening, …”. Leave it empty and it only greets. Kept on this computer', placeholder: 'Not set', max: DESK_NAME_MAX, get: () => deskLook().name, set: (v) => setDeskLook({ name: v }) },
        { key: 'accent', label: 'Accent colour', type: 'color', hint: 'Buttons, today’s date and highlights' },
        { key: 'notesBg', label: 'Notes background', hint: 'The colour behind your sticky notes and drawing', type: 'anycolor' },
        { key: 'zoom', label: 'Size', hint: 'Text and layout', options: [[0.9, 'Small'], [1, 'Normal'], [1.1, 'Large'], [1.25, 'Extra large']] },
        { key: 'h12', label: 'Time format', options: [[false, '24-hour (14:30)'], [true, '12-hour (2:30 pm)']] },
        { key: 'clockSeconds', label: 'Show seconds on the clock', type: 'toggle' },
        { key: 'contrast', label: 'Contrast', hint: 'High contrast: pure black and white, brighter lines and thicker focus rings', options: [['normal', 'Normal'], ['high', 'High contrast']] },
        { key: 'grabScroll', label: 'Drag the background to scroll', type: 'toggle', hint: 'Hold the left button on an empty part of a page and drag. Where dragging selects things, hold Shift' },
        { key: 'scrollBars', label: 'Scroll bars', hint: 'Fade away: thin bars that show while you scroll, or when the pointer is at the edge', options: [['fade', 'Fade away'], ['always', 'Always show']] },
        ...(['live', 'video'].includes(wallBg().kind) ? [{ key: 'wallPace', label: 'Moving background', hint: 'Smooth: drawn up to 60 times a second, and less by itself when the graphics card has too much to do. Save power: half of that, for a laptop on its battery', options: [['auto', 'Smooth'], ['calm', 'Save power']] }] : []),
        { key: 'motion', label: 'Motion', hint: 'Less motion turns off animations, sliding, bouncing and moving backgrounds everywhere in Helium (characters stand still, toys stop sooner)', options: [['system', 'Match my computer'], ['reduce', 'Less motion'], ['full', 'Full motion']] },
      ]],
      ['Calendar', [
        { key: 'weekStart', label: 'Week starts on', options: [[1, 'Monday'], [0, 'Sunday'], [6, 'Saturday']] },
        { key: 'eventMinutes', label: 'Default event length', options: [[15, '15 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '1 hour'], [90, '1½ hours'], [120, '2 hours']] },
        { key: 'eventReminder', label: 'Default reminder for new events', options: REMINDER_OPTS },
        { key: 'taskReminder', label: 'Default reminder for new tasks', options: REMINDER_OPTS.map(([v, l]) => [v, v === 0 ? 'When due' : l]) },
      ]],
      ['Notifications', [
        { key: 'notify', label: mac ? 'macOS notifications' : 'Windows notifications', type: 'toggle' },
        { key: 'inApp', label: 'Reminder cards inside the app', hint: 'With Done, Snooze and Open buttons', type: 'toggle' },
        { key: 'snooze', label: 'Snooze for', options: [[5, '5 minutes'], [10, '10 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour']] },
        { label: 'Check notifications work', button: 'Send a test', action: testNotification },
      ]],
      ['Online (needs internet)', [
        { key: 'onlineLibrary', label: 'Online library', hint: 'Search and download papers and books (Library › Online). Only your search words are sent', type: 'toggle' },
        { label: 'Email for Unpaywall', hint: state.settings.onlineEmail ? `${pvText(state.settings.onlineEmail)}. Sent only to Unpaywall when you press “Find a free copy”` : 'Not set. Unpaywall asks for one before it will say whether a free copy of a paper exists', button: state.settings.onlineEmail ? 'Remove' : 'Set email',
          action: () => (state.settings.onlineEmail ? setPref('onlineEmail', '') : askName({ heading: 'Email for Unpaywall', name: '', maxLength: 120, placeholder: 'you@example.org', onSave: (t) => { if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t.trim())) state.settings.onlineEmail = t.trim(); else toast('That doesn’t look like an email address.'); } })) },
        { label: 'Web searches in Ctrl + K', hint: 'Which searches are offered: Google, Google Scholar, Roblox docs, DevForum, luau.org, Stack Overflow, PubMed, and sites you add', button: 'Choose', action: (e) => { const r = e.target.getBoundingClientRect(); searchScopesMenu(r.left, r.bottom + 4); } },
        { key: 'onlineSearch', label: 'Show web searches in Ctrl + K', hint: 'Adds “Search Google for …” and the sites you choose to the search box. Start with ? to search only the web. Each one opens your browser', type: 'toggle' },
        { label: 'Gmail alerts', hint: state.settings.gmailOn ? `On for ${pvText(state.settings.gmailEmail)}. Checked every 5 minutes while the app runs` : 'Unread count and new-mail notifications, with an app password kept in Windows Credential Manager. Set up from the Widgets panel', button: 'Open Widgets', action: () => openWidgets() },
        { label: 'NASA ADS API token', hint: adsHasToken ? (mac ? 'Kept for this run of Helium only (on a Mac it is not saved yet). Used only when you search NASA ADS' : 'Kept in Windows Credential Manager, not in Helium’s files. Used only when you search NASA ADS') : 'Not set. Get a free token at ui.adsabs.harvard.edu (Account › Settings › API Token), then search NASA ADS in Library › Online',
          button: adsHasToken ? 'Forget' : 'Add…', action: () => (adsHasToken ? api.adsTokenForget().then(adsRefresh) : askName({ heading: 'NASA ADS API token', name: '', maxLength: 200, placeholder: 'Paste your token', onSave: (t) => { api.adsTokenSet(t).then(() => { toast('Token kept.'); adsRefresh(); }).catch((e) => toast(String(e && e.message || e))); } })) },
        { key: 'newsOn', label: 'News', hint: 'Headlines from the feeds you choose, shown in the Widgets panel', type: 'toggle' },
        { key: 'weatherOn', label: 'Weather', hint: 'Forecasts from open-meteo.com, shown in the Widgets panel', type: 'toggle' },
        { key: 'weatherSky', label: 'Sky behind the weather', hint: 'The card shows the sky as it is there now: stars at night, sun, clouds, rain, snow and storms. It moves only while you look at it', options: [['live', 'Moving'], ['still', 'A still picture'], ['off', 'None']], set: (v) => { setPref('weatherSky', v); paintWidgets(); } },
      ]],
      ['Sound', [
        { label: 'Speakers for music and alarms', hint: state.settings.soundOut ? `${state.settings.soundOut}. YouTube, Spotify and clips use the system's default` : 'The system’s default. YouTube, Spotify and clips always use the system’s default', button: 'Choose', action: (e) => { const r = e.currentTarget.getBoundingClientRect(); chooseSpeaker(r.left, r.bottom + 4); } },
        { label: 'Microphone for voice notes', hint: state.settings.micId ? `${state.settings.micName || 'Chosen microphone'} (the default is used when it is unplugged)` : 'The system’s default', button: 'Choose', action: (e) => { const r = e.currentTarget.getBoundingClientRect(); chooseMic(r.left, r.bottom + 4); } },
        { label: 'Test the microphone', hint: 'Listens for 3 seconds and says whether any sound reached the app', button: 'Test', action: testMic },
      ]],
      ['Narrator', narSettingsRows()],
      ['Speech to text', sttSettingsRows()],
      ['Music', [
        { key: 'musicResume', label: 'Play music when the app starts', hint: 'Starts the last station you played', type: 'toggle' },
        { key: 'privatePlayer', label: 'Keep YouTube out of screen shares', hint: 'Off (usual): YouTube plays inside this window, so people hear it when you share Helium on Discord, Teams and others. On: it plays in a separate hidden window that shares do not pick up', type: 'toggle' },
        ...(mac ? [] : [{ key: 'ytReroute', label: 'YouTube in Discord window shares (experimental)', hint: rerouteNote || 'Discord’s window share hears Helium’s stations but not YouTube, which WebView2 plays from its own process. On: Helium captures that sound and plays it again from its own process, so a share of the Helium window carries it. Needs Windows 11 or an up-to-date Windows 10',
          options: [['off', 'Off'], ['mute', 'On'], ['keep', 'On, without muting WebView2 (try this if On goes silent)']] },
        { label: 'Check the YouTube re-route', hint: 'Play a YouTube song first. Says whether Helium is passing YouTube’s sound on, and how much so far', button: 'Check it', action: checkReroute }]),
        { label: 'Music player', hint: 'Stations are made live by the app’s Rust sound engine, no internet needed', button: 'Open player', action: () => openMusic(true) },
      ]],
      ['App', [
        { key: 'splash', label: 'Show the splash screen at start-up', type: 'toggle' },
        { key: 'startOn', label: 'Open the app on', options: [['desktop', 'The Desktop'], ['last', 'The section I used last']] },
        { label: 'Full screen', hint: 'F11 turns it on and off' + (mac ? ' (or Cmd + Ctrl + F)' : '') + '. The bar at the top stays, with a button to leave', button: 'Full screen', action: () => appFullscreen(!appIsFullscreen()) },
        { key: 'fsBar', label: 'Bar in full screen', hint: 'Hidden: the page gets the whole screen, and the bar slides down when the pointer touches the top edge', options: [['keep', 'Always shown'], ['hide', 'Hidden until needed']], set: (v) => { setPref('fsBar', v); appFullscreenPaint(fsUI.on); }, get: () => (fsHidesBar() ? 'hide' : 'keep') },
        { key: 'quickCapture', label: 'Quick capture hotkey', hint: quickHotkeyNote || 'Ctrl + Alt + H from any program opens a box to jot a task or a reminder, then gets out of the way. Works while the app is running', type: 'toggle' },
        { key: 'spellcheck', label: 'Spell check', hint: 'Uses your computer’s own dictionary, so it stays offline', type: 'toggle' },
        { key: 'closeToTray', label: 'Close button (✕)', hint: 'Reminders and alarms only go off while the app is running. Quitting stops them until you open it again',
          options: [[true, mac ? 'Keep running in the menu bar' : 'Keep running in the tray'], [false, 'Quit the app']] },
        { label: mac ? 'Terminal' : 'PowerShell', hint: 'Opens in its own window. Helium Workspace itself never runs commands', button: mac ? 'Open Terminal' : 'Open PowerShell', action: () => openTerminal(false) },
        ...(mac ? [] : [{ label: 'PowerShell as administrator', hint: 'Windows will ask you to allow it', button: 'Open as administrator', action: () => openTerminal(true) }]),
        { label: mac ? 'Open at login' : api && api.platform !== 'win32' ? 'Start when you log in' : 'Start with Windows', hint: 'Starts hidden, so reminders and alarms work without you opening the app', type: 'login' },
      ]],
      ['Updates', [
        ...updSettingsRows(),
        { label: 'What’s new and what’s coming', hint: 'The list of changes in each version, and what is planned next. It comes with the app; nothing is fetched', button: 'Open', action: () => openNews('changes') },
      ]],
      ['Stream privacy', pvSettingsRows()],
      ['Assistants', asstSettingsRows()],
      ['Privacy', [...lockSettingsRows(), ...boxSettingsRows(), ...(api && api.live2dStatus ? [l2dSettingsRow()] : []), ...(api && api.watchClearData ? [watchPrivacyRow(), watchSleepRow()] : [])]],
      ['Data', [
        { label: 'Data folder', hint: 'Where your calendar is saved', button: 'Open folder', action: () => (api ? api.openDataFolder() : toast('Data is stored in this browser.')) },
        { key: 'backupEvery', label: 'Automatic backups', hint: 'Copies of your data, kept in the “backups” folder inside the data folder', options: [['daily', 'Every day'], ['weekly', 'Every week'], ['off', 'Off']] },
        { key: 'backupKeep', label: 'Keep', hint: 'Older automatic backups are deleted; ones you make yourself never are', options: [[7, '7 backups'], [14, '14 backups'], [30, '30 backups'], [60, '60 backups']] },
        { label: 'Back up now', button: 'Back up', action: backupNow },
        { label: 'Restore', hint: 'Go back to a backup, or bring one in from a file', button: 'Restore…', action: () => openRestore() },
        { label: 'Save a backup file', hint: 'One .json file with your events, tasks, boards, notes, reminders and settings. Library files are not inside it', button: 'Export backup', action: exportBackup },
        { label: 'Export everything', hint: 'A .zip with the backup file plus your library, pictures and music', button: 'Export .zip', action: exportEverything },
        { label: 'Export notes as Markdown', hint: 'Life Notes, sticky notes, tasks and reminders as one readable .md file', button: 'Export .md', action: exportMarkdown },
        { label: 'Export calendar and tasks as CSV', hint: 'Opens in Excel, Numbers or any spreadsheet', button: 'Export .csv', action: exportCsv },
        { label: 'Import a calendar file (.ics)', button: 'Import', action: () => importIcsFiles() },
        { label: 'Open a Helium share file', hint: 'A .helium or .helium-enc file a friend sent you', button: 'Open…', action: () => importShare() },
        { label: 'Reset settings', hint: 'Your events, tasks, boards and notes are kept', button: 'Reset',
          action: () => { state.settings = { ...DEFAULT_SETTINGS }; save(); applySettings(); narApply(); render(); toast('Settings reset.'); } },
      ]],
    ];
  }

  function switchCtl(on, onChange) {
    const lab = el('label', 'switch');
    const inp = el('input');
    inp.type = 'checkbox';
    inp.checked = !!on;
    inp.onchange = () => onChange(inp.checked, inp);
    lab.append(inp, el('span'));
    return lab;
  }

  // a redraw keeps the page where it was and the control you pressed in focus (00-core.js)
  function renderSettings() {
    return keepPlace(() => renderSettingsNow(), $('#view'));
  }
  // which Helium this is, at the top of Settings (3.3). The number comes from the app itself.
  function aboutCard() {
    const card = el('section', 'set-about');
    const logo = el('img'); logo.src = 'assets/logo.png'; logo.alt = '';
    const v = upd.about ? upd.about.version : '';
    const text = el('div', 'set-label');
    text.append(el('div', 'set-about-name', 'Helium Workspace'), el('div', 'set-version', v ? `Version ${v}` : 'Version not known outside the app'), el('div', 'set-hint', 'by Helium U Studios'));
    const news = el('button', 'btn ghost', 'What’s new'); news.type = 'button'; news.onclick = () => openNews('changes');
    card.append(logo, text, news);
    if (v) { const copy = el('button', 'btn ghost', 'Copy'); copy.type = 'button'; copy.title = 'Copy the version, for a bug report'; copy.onclick = () => mcpCopy(`Helium Workspace ${v}`, 'the version'); card.append(copy); }
    return card;
  }
  function renderSettingsNow() {
    const view = $('#view');
    const old = view.querySelector('.settings');
    const top = old ? old.scrollTop : 0;
    const root = el('div', 'settings');
    const inner = el('div', 'settings-inner');
    inner.append(aboutCard());
    for (const [title, rows] of settingsSchema()) {
      const sec = el('section', 'set-sec');
      sec.append(el('h2', null, title));
      for (const r of rows.filter(Boolean)) { // a row a feature does not offer here is left out
        const row = el('div', 'set-row');
        const lab = el('div', 'set-label');
        lab.append(el('div', null, r.label));
        if (r.hint) lab.append(el('div', 'set-hint', r.hint));
        let ctl;
        if (r.button) {
          ctl = el('button', 'btn', r.button);
          ctl.onclick = r.action;
        } else if (r.type === 'toggle') {
          ctl = switchCtl(state.settings[r.key], (v) => setPref(r.key, v));
        } else if (r.type === 'text') {
          ctl = el('input', 'plain-input');
          ctl.type = 'text'; ctl.maxLength = r.max; ctl.placeholder = r.placeholder; ctl.value = r.get();
          ctl.setAttribute('aria-label', r.label);
          ctl.onchange = () => r.set(ctl.value);
        } else if (r.type === 'login') {
          ctl = switchCtl(false, async (v, inp) => { if (api) inp.checked = await api.setLogin(v); });
          const inp = ctl.querySelector('input');
          if (api) api.getLogin().then((v) => (inp.checked = v));
          else inp.disabled = true;
        } else if (r.type === 'anycolor') {
          // any colour at all, or back to the theme's own
          ctl = el('div', 'anycolor');
          const pick = el('input');
          pick.type = 'color';
          pick.value = state.settings[r.key] || (document.body.classList.contains('light') ? '#f6f7f9' : '#111318');
          pick.setAttribute('aria-label', r.label);
          pick.onchange = () => setPref(r.key, pick.value);
          const reset = el('button', 'btn ghost', 'Default');
          reset.disabled = !state.settings[r.key];
          reset.onclick = () => setPref(r.key, '');
          ctl.append(pick, reset);
        } else if (r.type === 'look') {
          ctl = lookPicker(); // three small pictures (76-looks.js)
          row.classList.add('set-look');
        } else if (r.type === 'color') {
          ctl = el('div', 'swatches');
          paintSwatches(ctl, state.settings[r.key], (c) => setPref(r.key, c));
        } else if (!r.options) {
          ctl = el('span'); // a line of information, nothing to change
        } else {
          ctl = el('select');
          for (const [v, l] of r.options) ctl.append(new Option(l, JSON.stringify(v)));
          ctl.value = JSON.stringify(r.get ? r.get() : state.settings[r.key]);
          ctl.setAttribute('aria-label', r.label);
          ctl.onchange = () => (r.set ? r.set(JSON.parse(ctl.value)) : setPref(r.key, JSON.parse(ctl.value))); // a row may keep its value elsewhere (Watch)
        }
        row.append(lab, ctl);
        sec.append(row);
      }
      inner.append(sec);
    }
    const foot = el('div', 'set-foot');
    const logo = el('img');
    logo.src = 'assets/logo.png';
    logo.alt = '';
    foot.append(logo, el('span', null, 'Helium Workspace by Helium U Studios'));
    inner.append(foot);
    root.append(inner);
    view.replaceChildren(root);
    root.scrollTop = top;
  }

  async function exportBackup() {
    if (!api) return toast('Saving files needs the desktop app.');
    await boxSealAll();
    const text = JSON.stringify(dataDoc(), null, 2); // the same document the app saves, so nothing is left out
    try {
      if (await api.saveFile({ name: `Helium Workspace backup ${R.fmtDate(new Date())}.json`, text })) toast('Backup saved.');
    } catch (e) {
      toast('Could not save: ' + e.message);
    }
  }


  // the computer's own list of what is running, by the name it has there
  const taskManagerName = () => (api && api.platform === 'darwin' ? 'Activity Monitor' : api && api.platform === 'linux' ? 'System monitor' : 'Task Manager');
  async function openTaskManager() {
    if (PANE) return paneAsk('openTaskManager');
    if (!api || !api.openTaskManager) return toast('This needs the desktop app.');
    try { await api.openTaskManager(); } catch (e) { toast(String(e && e.message || e)); }
  }
  async function openTerminal(admin) {
    if (!api || !api.openTerminal) return toast('This needs the desktop app.');
    try { await api.openTerminal(admin); } catch (e) { toast(String(e && e.message || e)); }
  }
