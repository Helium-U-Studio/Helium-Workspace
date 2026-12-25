  // ---------- read aloud (2.8c item 20) ----------
  // The system's own voices, offline: only voices marked as local are offered, so no text is sent
  // to an online voice service. The 🔊 button in every formatting bar (documents, Life Notes,
  // sticky notes) reads the selection or the whole text; the PDF reader's Read aloud reads the
  // selection or from the page you are on. A small bar has Pause, Stop, speed and voice. It stops
  // when you go to another section, and on Escape.
  // On Windows Helium makes the speech itself, a sentence at a time (aloud.rs, 3.7.1), and plays it like any other sound: the web
  // view's own voice sounded hollow on some computers. Elsewhere, or when that fails, the web view speaks.
  const RA_RATES = [0.75, 1, 1.25, 1.5, 2];
  const RA_WATCH_MS = 400; // how often it is looked whether a sentence has ended without a word
  const RA_STUCK_MS = 5000; // a sound that does not go on for this long is given up
  const RA_VOICE_WAIT_MS = 1500; // voices can arrive a moment after start-up
  const ra = { bar: null, queue: [], i: 0, label: '', paused: false, run: 0, own: null, sound: null, made: new Map(), watch: 0 };

  const raHas = () => typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function';
  function raVoices() {
    if (!raHas()) return [];
    return speechSynthesis.getVoices().filter((v) => v.localService);
  }
  async function raVoicesSoon() {
    let v = raVoices();
    if (v.length || !raHas()) return v;
    await new Promise((res) => {
      const t = setTimeout(res, RA_VOICE_WAIT_MS);
      speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); res(); }, { once: true });
    });
    v = raVoices();
    return v;
  }
  function raVoice(voices) {
    const want = state.settings.readVoice, first = (n) => String(n || '').split(' - ')[0].trim(); // "Microsoft Hazel - English (United Kingdom)" was chosen before 3.7.1; Windows calls her "Microsoft Hazel"
    return voices.find((v) => v.voiceURI === want) || voices.find((v) => v.own && want && first(want) === first(v.name)) || voices.find((v) => v.default) || voices.find((v) => /^en/i.test(v.lang)) || voices[0];
  }
  const raRate = () => (RA_RATES.includes(state.settings.readRate) ? state.settings.readRate : 1);

  // the voices Helium speaks with itself, in the shape of the web view's; asked for each time, as one can be added while Helium runs
  async function raOwn() {
    try { ra.own = api && api.aloudVoices ? (await api.aloudVoices()).map((v) => ({ name: v.name, lang: v.lang, voiceURI: v.id, default: v.default, own: true })) : []; } catch (e) { console.warn('read aloud', e); ra.own = []; }
    return ra.own;
  }
  let raAsked = 0;
  async function raStart(text, label) {
    const pieces = Speak.chunk(text), asked = ++raAsked;
    if (!pieces.length) return toast('There is no text to read.');
    const own = await raOwn();
    if (!own.length && !raHas()) return toast('Read aloud is not available here: this web view has no speech voices.');
    const voices = own.length ? own : await raVoicesSoon();
    if (asked !== raAsked) return; // pressed twice: only the last one reads
    if (!voices.length) {
      return toast(navigator.platform && /mac/i.test(navigator.platform)
        ? 'This Mac has no voice for reading aloud. Add one in System Settings › Accessibility › Spoken Content.'
        : 'This computer has no voice for reading aloud. On Windows: Settings › Time & language › Speech › Manage voices › Add voices.');
    }
    raStop();
    ra.queue = pieces; ra.i = 0; ra.label = label || 'Reading aloud'; ra.paused = false;
    const run = ++ra.run;
    raBar(voices);
    raSpeak(run, voices);
  }
  function raSpeak(run, voices) {
    if (run !== ra.run || !ra.bar) return;
    if (ra.i >= ra.queue.length) return raStop();
    if (ra.own && ra.own.length) return raSay(run);
    const u = new SpeechSynthesisUtterance(ra.queue[ra.i]);
    const v = raVoice(voices || raVoices());
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = raRate();
    const next = () => { if (run !== ra.run) return; ra.i++; raPaintBar(); raSpeak(run); };
    u.onend = next;
    u.onerror = (e) => { if (run !== ra.run) return; if (e.error === 'interrupted' || e.error === 'canceled') return; next(); };
    raPaintBar();
    speechSynthesis.speak(u);
  }
  // ----- spoken by Helium itself -----
  // The sentence being read and the next one are kept ready; a changed voice or speed makes the next one anew.
  const raKey = (i, voice, rate) => `${i} ${rate} ${voice}`;
  function raMake(i) {
    if (i >= ra.queue.length) return null;
    const voice = (raVoice(ra.own) || {}).voiceURI || '', rate = raRate(), key = raKey(i, voice, rate);
    if (!ra.made.has(key)) { const p = api.aloudSay(ra.queue[i], voice, rate); p.catch(() => {}); ra.made.set(key, p); }
    for (const k of [...ra.made.keys()]) if (k !== key && Number(k.split(' ')[0]) <= i - 1) ra.made.delete(k);
    return ra.made.get(key);
  }
  async function raSay(run) {
    raPaintBar();
    let blob = null;
    try { blob = await raMake(ra.i); } catch (e) { console.warn('read aloud', e); }
    if (run !== ra.run) return;
    let gone = false; const next = () => { if (run !== ra.run || gone) return; gone = true; ra.i++; raPaintBar(); raSpeak(run); };
    if (!blob) {
      if (ra.i > 0) { next(); return; }
      // not even the first sentence: the web view's voices then, when it has any
      const other = raVoices(); if (!other.length) { raStop(); toast('Windows could not read this. Try another voice.'); return; }
      ra.own = []; ra.bar.remove(); raBar(other); raSpeak(run, other); return;
    }
    raMake(ra.i + 1);
    const sound = ra.sound || (ra.sound = new Audio()); raHush();
    ra.url = URL.createObjectURL(blob); sound.src = ra.url;
    sound.onended = next; sound.onerror = () => { if (sound.src) next(); };
    // a short sentence that was paused right at its start can end without saying so (WebKit): looked at now and then
    let at = -1, since = performance.now();
    clearInterval(ra.watch); ra.watch = setInterval(() => {
      if (run !== ra.run || gone) return; const now = performance.now();
      if (ra.paused || sound.currentTime !== at) { at = sound.currentTime; since = now; }
      if (!ra.paused && (sound.ended || now - since > RA_STUCK_MS)) next(); // the next sentence rather than silence
    }, RA_WATCH_MS);
    if (!ra.paused) sound.play().catch((e) => { if (e.name !== 'AbortError') { console.warn('read aloud', e); next(); } });
  }
  function raHush() {
    if (ra.sound) { ra.sound.onended = ra.sound.onerror = null; ra.sound.pause(); ra.sound.removeAttribute('src'); }
    if (ra.url) { URL.revokeObjectURL(ra.url); ra.url = ''; }
  }
  function raStop() {
    ra.run++; clearInterval(ra.watch); ra.watch = 0; raHush(); ra.sound = null; ra.made.clear();
    if (raHas()) { try { speechSynthesis.cancel(); } catch { /* nothing was speaking */ } }
    ra.queue = []; ra.i = 0; ra.paused = false;
    if (ra.bar) { ra.bar.remove(); ra.bar = null; }
  }
  function raPaintBar() {
    if (!ra.bar) return;
    ra.bar.querySelector('.ra-what').textContent = `${ra.label} · ${Math.min(ra.i + 1, ra.queue.length)} of ${ra.queue.length}`;
    ra.bar.querySelector('.ra-pause').textContent = ra.paused ? 'Resume' : 'Pause';
  }
  function raBar(voices) {
    const bar = el('div', 'ra-bar');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Reading aloud');
    const what = el('span', 'ra-what');
    what.setAttribute('aria-live', 'polite');
    const pause = el('button', 'btn ra-pause', 'Pause'); pause.type = 'button';
    pause.onclick = () => {
      ra.paused = !ra.paused;
      if (ra.own && ra.own.length) { if (ra.sound) { if (ra.paused) ra.sound.pause(); else if (ra.sound.src) ra.sound.play().catch((e) => console.warn('read aloud', e)); } } else if (ra.paused) speechSynthesis.pause(); else speechSynthesis.resume();
      raPaintBar();
    };
    const stop = el('button', 'btn ghost', 'Stop'); stop.type = 'button'; stop.onclick = raStop;
    const rate = el('select', 'al-snooze'); rate.setAttribute('aria-label', 'Reading speed');
    for (const r of RA_RATES) rate.append(new Option(`${r}×`, String(r)));
    rate.value = String(raRate());
    rate.onchange = () => { state.settings.readRate = Number(rate.value); save(); }; // from the next sentence
    const voice = el('select', 'al-snooze ra-voice'); voice.setAttribute('aria-label', 'Voice');
    for (const v of voices) voice.append(new Option(`${v.name}${v.lang ? ` (${v.lang})` : ''}`, v.voiceURI));
    voice.value = (raVoice(voices) || {}).voiceURI || '';
    voice.onchange = () => { state.settings.readVoice = voice.value; save(); };
    bar.append(el('span', 'ra-ic', '🔊'), what, pause, stop, rate, voice);
    bar.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); raStop(); } });
    document.body.append(bar);
    ra.bar = bar;
    raPaintBar();
    pause.focus();
  }
  // the text a formatting bar's button reads: the selection inside that text, or all of it
  function raFrom(body) {
    if (!body) return '';
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.rangeCount && body.contains(sel.getRangeAt(0).commonAncestorContainer)) return sel.toString();
    return body.innerText || '';
  }
  window.heliumDiagnostics.readAloud = () => ({ on: !!ra.bar, at: ra.i, pieces: ra.queue.length, label: ra.label, paused: ra.paused, has: raHas(), voices: raVoices().length, own: (ra.own || []).length, made: ra.made.size, playing: !!ra.sound && !ra.sound.paused });
