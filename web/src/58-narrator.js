  // ---------- the narrator (3.8, decision 080) ----------
  // A voice that now and then remarks on what happens here. What it says and when it may is in narrator.js (pure); the
  // sounds were made beforehand and come with Helium (narrator.rs), so nothing is sent and nothing has to be worked out.
  // The rest of Helium only says what happened: nar('done'). A remark that cannot be made now is never made later.
  // Ownership: one sound and one object URL while it speaks, and a timer that looks every quarter of a second whether it
  // has to stop; one slow timer (NAR_TICK_MS) while it is on. All of it is let go by narHush() and narApply().
  const NAR_TICK_MS = 20000, NAR_WATCH_MS = 250;
  const NAR_BREATH_MS = 1100; // after something happened, before a word is said: whoever types on is left alone
  const NAR_TYPED_MS = 5000; // no typing for this long before it speaks by itself
  const NAR_ALERT_MS = 12000; // a reminder that has just come has the floor; one that is left lying there has not
  const NAR_START_MS = 6000; // after Helium has opened
  const NAR_DUCK = 0.3; // how loud other sounds are while it speaks
  const NAR_IDLE = 10 * MIN, NAR_HOUR = 60 * MIN, NAR_STILL_HERE = 4 * MIN, NAR_BLANK = 10 * MIN;
  const narUI = { sound: null, url: '', line: null, watch: 0, tick: 0, wait: 0, run: 0, key: 0, alert: 0, at: 0, mode: '', idled: false, done: { day: '', n: 0 }, blank: 0, night: '', test: null, log: [],
    again: Narrator.counter(4, 3 * MIN), later: Narrator.counter(3, 60 * 24 * 3600e3) };
  const NAR_HELLO = ['morning', 'afternoon', 'evening'];
  const narNow = () => (narUI.test && narUI.test.at ? new Date(narUI.test.at) : new Date()); // the in-app tests bring their own clock
  const narSince = (t) => { const d = Date.now() - t; return d >= 0 ? d : Infinity; }; // the clock was set back: long ago, not for ever "just now"
  const NAR = () => Narrator.clean(state.settings.narrator);
  function narKeep(patch) { state.settings.narrator = { ...NAR(), ...patch }; save({ quiet: true }); }

  /** What must never be talked into; it also ends a remark that has begun. '' when there is nothing. */
  function narBusy() {
    const media = [...document.querySelectorAll('video, audio')].some((m) => m !== narUI.sound && !m.paused && !m.muted && !m.ended && m.volume > 0);
    return PV.on ? 'private' : lockUI.st && lockUI.st.locked ? 'locked' : boxUI.open.size ? 'a lock is open'
      : voice || cap.stream || sttUI.job === 'dictate' ? 'recording' : ra.bar ? 'reading aloud' : media ? 'a film or sound'
        : document.body.classList.contains('of-show') ? 'presenting' : document.body.classList.contains('stage') || state.mode === 'watch' ? 'watching' : phUI.box ? 'the phone is shown'
          : ringing || narSince(narUI.alert) < NAR_ALERT_MS ? 'an alarm or reminder' : FOCUS().running && FOCUS().phase === 'work' ? 'focus time' : appIsFullscreen() ? 'full screen' : '';
  }
  // these only keep it from beginning
  const narAway = () => (narUI.test ? '' : document.hidden || !document.hasFocus() ? 'nobody is looking' : '');

  /** Something happened. `key` is for what only counts when it is repeated (a task put off, a section opened). */
  function nar(when, key = '') {
    if (PANE) return paneAsk('nar', when, key);
    const s = state.settings.narrator; if (!s || s.on !== true || readOnly || !api || !api.narratorLine) return undefined;
    if (when === 'later' && !narUI.later(key, Date.now())) return undefined;
    if (when === 'done') { const d = today(); if (narUI.done.day !== d) narUI.done = { day: d, n: 0 }; if (++narUI.done.n === 10) when = 'ten'; }
    return narMaybe(when, true);
  }
  /** Says something about `when`, if nothing is against it. `fresh`: it has only just happened, so a moment is waited. */
  function narMaybe(when, fresh) {
    const why = () => Narrator.whyNot(NAR(), when, narNow(), narBusy() || narAway()), no = why(), began = Date.now();
    narNote(when, no); if (no || narUI.line || narUI.wait) return false;
    narUI.wait = setTimeout(async () => {
      let still = why() || (narSince(narUI.key) < (fresh ? narSince(began) : NAR_TYPED_MS) ? 'typing' : '');
      if (!still) { try { if (await api.narratorCall()) still = 'a call'; } catch { /* not known: as if there were none */ } }
      narUI.wait = 0; still = still || why(); narNote(when, still);
      if (!still) { const s = NAR(), line = Narrator.pick(s.said, when, narUI.test && narUI.test.random || Math.random); if (line) { const day = R.fmtDate(narNow()); if (when === 'late') narUI.night = day; narKeep({ said: Narrator.remember(s.said, line), last: narNow().getTime(), ...(NAR_HELLO.includes(when) ? { day } : {}) }); narSay(line); } }
    }, fresh ? NAR_BREATH_MS : 0);
    return true;
  }
  function narNote(when, why) { narUI.log.push(`${when}: ${why || 'yes'}`); if (narUI.log.length > 40) narUI.log.shift(); }

  /** Says a line at once. `voice` tries another one. */
  async function narSay(line, voice) {
    narHush(); const run = ++narUI.run, s = NAR(); narUI.line = line;
    let blob = null; try { blob = await api.narratorLine(voice || s.voice, line.id); } catch (e) { console.warn('narrator', e); }
    if (run !== narUI.run) return;
    if (!blob) { narHush(); if (voice) toast('The narrator’s voice could not be loaded.'); return; }
    const sound = new Audio(); narUI.sound = sound; narUI.url = URL.createObjectURL(blob); sound.volume = s.volume; sound.src = narUI.url;
    const end = () => { if (run === narUI.run) narHush(); };
    sound.onended = end; sound.onerror = end;
    if (s.words) narWords(line.text);
    narDuck(true);
    const born = performance.now(); let at = -1, moved = born;
    narUI.watch = setInterval(() => {
      const now = performance.now(); if (sound.currentTime !== at) { at = sound.currentTime; moved = now; }
      if ((!voice && narBusy()) || (voice && PV.on) || sound.ended || now - moved > 3000 || now - born > 60000) end(); // no sound device: the words do not stay for ever
    }, NAR_WATCH_MS);
    sound.play().catch((e) => { if (e.name !== 'AbortError') { console.warn('narrator', e); if (!s.words) end(); } });
  }
  function narWords(text) {
    const box = el('div', 'nar-say'), p = el('p', null, text), x = el('button', 'icon-btn'); x.type = 'button'; x.append(icon('x', 14)); x.setAttribute('aria-label', 'Silence the narrator (Esc)'); x.title = 'Silence (Esc)'; x.onclick = narHush;
    box.append(p, x); document.body.append(box);
    const dock = $('#view .dock'), top = dock && dock.offsetHeight ? dock.getBoundingClientRect().top : 0; if (top) box.style.bottom = `${Math.round(innerHeight - top + 14)}px`; // above the Dock, not over it
  }
  /** Silent at once, and everything of the remark let go. */
  function narHush() {
    clearInterval(narUI.watch); clearTimeout(narUI.wait); narUI.watch = narUI.wait = 0; narUI.run++; narUI.line = null;
    if (narUI.sound) { narUI.sound.onended = narUI.sound.onerror = null; narUI.sound.pause(); narUI.sound.removeAttribute('src'); narUI.sound = null; narDuck(false); }
    if (narUI.url) { URL.revokeObjectURL(narUI.url); narUI.url = ''; }
    document.querySelectorAll('.nar-say').forEach((n) => n.remove());
  }
  // the music, YouTube and the ambient sounds, softer while it speaks and then as they were set
  function narDuck(on) {
    const k = on ? NAR_DUCK : 1;
    try { Music.setVolume(state.settings.musicVolume * k); if (yt.item) ytSend('setVolume', [Math.round(ytVolume() * k)]); if (amb.ctx && amb.master && !amb.held.size && !amb.fading) amb.master.gain.setTargetAtTime(ambMix().master * k, amb.ctx.currentTime, 0.12); } catch (e) { console.warn('narrator', e); }
  }

  // ----- what is only seen by looking now and then -----
  function narMode(m) {
    if (PANE) return; const now = Date.now(); if (narUI.mode !== m) { narUI.mode = m; narUI.at = now; }
    if (m !== 'desktop' && NAR().on && narUI.again(m, now)) nar('again');
  }
  function narTick() {
    const s = NAR(); if (!s.on) return undefined; if (narAway()) { narUI.at = Date.now(); return undefined; } // an hour counts only while Helium is in front
    const at = narNow(), now = Date.now(), quiet = Math.min(narSince(lockUI.last || 0), narSince(narUI.key)), day = R.fmtDate(at);
    if (s.day !== day && at.getHours() >= 5) return narMaybe(Narrator.greeting(at.getHours()), false); // once a day
    if (at.getHours() < 5 && narUI.night !== day && quiet < NAR_STILL_HERE) return narMaybe('late', false);
    if (quiet < NAR_IDLE) narUI.idled = false;
    else if (!narUI.idled) { narUI.idled = true; return narMaybe('idle', false); }
    const title = $('#view .doc-title'), body = title && $('#view .doc-body, #view .rt-body, #view [contenteditable="true"]');
    if (title && title.value.trim() && body && !body.textContent.trim() && !body.querySelector('img, table')) { narUI.blank = narUI.blank || now; if (now - narUI.blank > NAR_BLANK) { narUI.blank = now + NAR_HOUR; return narMaybe('title', false); } } else narUI.blank = 0;
    if (now - narUI.at > NAR_HOUR && quiet < NAR_STILL_HERE && !['desktop', 'settings'].includes(state.mode)) { narUI.at = now; return narMaybe('hour', false); }
    return undefined;
  }
  /** After a change of the settings: its timer runs only while it is on. */
  function narApply() {
    if (PANE) return; const on = NAR().on && !!api && !!api.narratorLine;
    if (on && !narUI.tick) { narUI.at = Date.now(); narUI.mode = state.mode; narUI.tick = setInterval(narTick, NAR_TICK_MS); }
    if (!on) { clearInterval(narUI.tick); narUI.tick = 0; narHush(); }
  }
  function narSet(patch) { narKeep(patch); narApply(); if (state.mode === 'settings') render(); ccPaint(); }
  /** Lets a voice be heard, whatever the time and however often. Not while Private is on. */
  function narTry(voice = NAR().voice) { if (PV.on) return void toast('The narrator is silent while Private is on.', undefined, { safe: true }); narSay(Narrator.byId.get(voice === NAR().voice && NAR().on ? 'morning-1' : 'intro-1'), voice); }
  function narSwitch(on = !NAR().on) {
    if (PANE) return paneAsk('narSwitch', on);
    narSet({ on, ...(on ? { last: narNow().getTime(), day: R.fmtDate(narNow()) } : {}) }); // the introduction is the first remark
    if (on && !PV.on) narSay(Narrator.byId.get('intro-1'), NAR().voice); // asked for, so only Private stops it
    return undefined;
  }
  function narSettingsRows() {
    if (!api || !api.narratorLine) return []; const s = NAR(), hours = Array.from({ length: 24 }, (_, h) => { const v = `${String(h).padStart(2, '0')}:00`; return [v, state.settings.h12 ? `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}` : v]; });
    const pick = (key, label, options, hint) => ({ label, hint, options, get: () => NAR()[key], set: (v) => narSet({ [key]: v }) });
    return [
      { label: 'Narrator', hint: 'A dry, calm voice that remarks on what happens here, now and then. Works offline. It never says a name or a title, and is silent with Private on, while a lock is open, in calls (seen on Windows only), with films, Read aloud, presenting, focus time, full screen, and while you type. Esc silences it', options: [[false, 'Off'], [true, 'On']], get: () => NAR().on, set: (v) => narSwitch(v) },
      { label: 'Its voice', hint: (Narrator.VOICES.find((v) => v.id === s.voice) || {}).who, options: Narrator.VOICES.map((v) => [v.id, `${v.name} (${v.who.split(',')[0].toLowerCase()})`]), get: () => NAR().voice, set: (v) => { narSet({ voice: v }); narTry(v); } },
      { label: 'Hear it', hint: 'One line in the voice chosen above', button: 'Play', action: () => narTry() },
      ...(s.on ? [pick('often', 'How often', Object.entries(Narrator.OFTEN).map(([id, o]) => [id, `${o.name} (at most every ${o.gap} minutes)`])),
        pick('volume', 'How loud', [[0.35, 'Soft'], [0.6, 'Medium'], [0.8, 'Normal'], [1, 'Loud']], 'Music goes down while it speaks'),
        pick('words', 'Show its words', [[true, 'Yes'], [false, 'No']], 'At the bottom of the window while it speaks'),
        pick('night', 'Quiet hours', [[false, 'None'], [true, 'Silent for a part of the day']]),
        ...(s.night ? [pick('from', 'Silent from', hours), pick('to', 'Until', hours)] : [])] : []),
    ];
  }
  function wireNarrator() {
    if (PANE) return;
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (narUI.line) narHush(); } else if (e.key.length === 1 || e.key === 'Backspace') narUI.key = Date.now(); }, { capture: true, passive: true });
    narApply();
    setTimeout(() => {
      const v = upd.about ? upd.about.version : '', s = NAR(); if (!s.on || !v) return; const was = s.version; if (was !== v) narKeep({ version: v });
      if (was && was !== v) narMaybe('updated', false); else narTick();
    }, NAR_START_MS);
  }
  window.heliumDiagnostics.narrator = () => ({ ...NAR(), speaking: narUI.line ? narUI.line.id : '', sound: !!narUI.sound, at: narUI.sound ? narUI.sound.currentTime : 0, url: !!narUI.url, watch: !!narUI.watch, tick: !!narUI.tick, busy: narBusy(), log: [...narUI.log] });
  window.heliumDiagnostics.narratorDo = (what, ...a) => ({ test: (t) => { narUI.test = t; }, set: narSet, nar, tick: narTick, hush: narHush, priv: pvSet, alert: () => { narUI.alert = Date.now(); }, idle: () => { lockUI.last = narUI.key = Date.now() - NAR_IDLE - 1000; } })[what](...a);
