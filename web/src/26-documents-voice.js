  // ---------- documents written inside the Library ----------
  // A written document is a Library item with no file: its text lives in the data file as the
  // same cleaned rich text notes use ({ written: true, html }). It can be exported as Markdown
  // or a standalone HTML page, so it is never locked in.
  const DOC_MAX_CHARS = 4 * 1024 * 1024; // a document larger than this (mostly pictures) stops accepting more
  const isWritten = (it) => !!(it && it.written);
  const docText = (it) => String(it.html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');

  // `from` is an optional template: { title, html }
  function newDocument(from) {
    const now = new Date().toISOString();
    const tpl = from && typeof from.html === 'string' ? from : null;
    const it = { id: uid(), file: '', written: true, title: tpl ? tpl.title || '' : '', html: tpl ? sanitize(tpl.html) : '', ext: 'page', size: 0, shelf: guessShelf('page'), tags: [], added: now, updated: now, pos: null };
    LIB().items.push(it);
    save();
    openLibrary(it.id);
    const t = $('#view .doc-title');
    if (t) t.focus();
  }

  function renderDocEditor(it) {
    const wrap = el('div', 'lib-reader doc-editor paper-root');
    paperWear();
    const head = el('div', 'lib-bar');
    const back = el('button', 'btn ghost', '← Library');
    back.onclick = () => { libUI.open = null; renderLibrary(); };
    const title = el('textarea', 'pg-title doc-title');
    title.rows = 1;
    title.placeholder = 'Document title';
    title.maxLength = 200;
    title.value = it.title;
    title.setAttribute('aria-label', 'Document title');
    const grow = () => { title.style.height = 'auto'; title.style.height = `${title.scrollHeight}px`; };
    const touch = () => { it.updated = new Date().toISOString(); it.size = (it.html || '').length; save(); };
    title.addEventListener('input', () => { const v = title.value.replace(/\n/g, ' '); if (v !== title.value) title.value = v; grow(); it.title = v; touch(); });
    const fileName = () => (it.title.trim() || 'Untitled document').replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80);
    const saveMd = () => exportText(`${fileName()}.md`, () => `# ${mdLine(it.title) || 'Untitled document'}\n\n${htmlToMd(it.html)}\n`);
    const saveHtml = () => exportText(`${fileName()}.html`, () => paperFile({ title: it.title || 'Untitled document', icon: Paper.cleanIcon(it.icon), cover: paperCoverFile(it), html: sanitize(it.html) }));
    let marks = null;
    const more = paperBtn('btn ghost', '⋯', 'More: save as Markdown, a web page or a template, print', (b) => { const r = b.getBoundingClientRect(); showMenu(r.left, r.bottom + 4, [{ label: 'Make a Word document of it', fn: () => ofFromHtml(it.title, it.html) }, null, { label: 'Export .md', fn: saveMd }, { label: 'Export .html', fn: saveHtml }, { label: 'Save as template', fn: () => saveAsTemplate(it) }]); });
    more.setAttribute('aria-haspopup', 'menu');
    head.append(back, el('span', 'pg-where', it.shelf), el('div', 'spacer'), el('span', 'set-hint paper-left'), el('span', 'set-hint pg-count'), ...paperTools(() => marks && marks.put()), more);

    const tools = el('div', 'rt-bar doc-tools');
    const body = el('div', 'lib-page doc-body pg-body');
    tools.append(...rtControls(() => body), dictateButton(() => body));
    const tool = (label, tip, fn) => {
      const b = el('button', 'rt-btn', label);
      b.type = 'button';
      b.title = tip;
      b.setAttribute('aria-label', tip);
      b.onmousedown = (e) => e.preventDefault(); // keep the text selection
      b.onclick = fn;
      tools.append(b);
    };
    const picker = el('input');
    picker.type = 'file';
    picker.accept = 'image/png,image/jpeg,image/gif,image/webp';
    picker.multiple = true;
    picker.hidden = true;
    const addPictures = async (files) => {
      for (const file of files) {
        if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) continue;
        if ((it.html || '').length > DOC_MAX_CHARS) { toast('This document is full. Put more pictures in a new one.'); return; }
        try { rtApply(body, 'insertImage', await shrinkImage(file)); } catch { toast('Could not add that picture.'); }
      }
    };
    picker.onchange = () => { addPictures([...picker.files]); picker.value = ''; };
    tool('Picture', 'Add a picture', () => picker.click());
    tool('Link', 'Turn the selected text into a link', () => askName({
      heading: 'Add a link', name: '', maxLength: 500, placeholder: 'https://…',
      onSave: (text) => {
        const url = safeLink(text);
        if (!url) return toast('That doesn’t look like a web address.');
        const sel = rtBody === body && rtRange && !rtRange.collapsed;
        if (sel) rtApply(body, 'createLink', url);
        else rtApply(body, 'insertHTML', `<a href="${escH(url)}">${escH(url)}</a>`);
      },
    }));
    tool('Link to item', 'Link to another item in your Library', () => linkToItem(it, body));
    tool('Unlink', 'Remove the link from the selected text', () => rtApply(body, 'unlink', null));
    tool('☑ Checklist', 'Checklist (press a box to tick it)', () => pgChecklist(body));
    tool('Callout ▾', 'A box for a tip, a note or a warning; or change the one you are in', (e) => { const r = e.currentTarget.getBoundingClientRect(); showMenu(r.left, r.bottom + 4, paperCalloutRows(body)); });

    body.contentEditable = 'true';
    body.dataset.placeholder = 'Start writing, or press / for blocks…';
    body.innerHTML = sanitize(it.html);
    codeUpgrade(body);
    let outT = 0;
    body.addEventListener('input', () => { it.html = sanitize(body.innerHTML); touch(); clearTimeout(outT); outT = setTimeout(() => { if (body.isConnected) pgOutline(body); }, PAGE_OUT_MS); });
    body.addEventListener('paste', (e) => {
      e.preventDefault(); // never take outside HTML: pictures come in as pictures, the rest as plain text
      const files = [...e.clipboardData.files];
      if (files.length) return addPictures(files);
      document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    });
    body.addEventListener('dragover', (e) => e.preventDefault());
    body.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); body.focus(); addPictures([...e.dataTransfer.files]); });
    // links open in the browser with Ctrl / Cmd + click; a plain click just puts the caret there
    body.addEventListener('click', (e) => {
      const li = e.target.closest && e.target.closest('li[data-check]');
      if (li && e.target === li && e.clientX < li.getBoundingClientRect().left + 24) return pgTick(li, body);
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      e.preventDefault();
      if (followItemLink(a)) return; // a link to another Library item opens it here
      if (!(e.ctrlKey || e.metaKey)) return toast('Ctrl + click opens the link.');
      const url = safeLink(a.getAttribute('href'));
      if (url && api) api.openExternal(url).catch(() => toast('Could not open the link.'));
    });
    title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); body.focus(); } });
    const pane = el('div', 'lib-body pg-pane'), paper = el('div', 'pg-paper'), mid = el('div', 'lib-mid');
    const spec = { doc: it, glyph: '📄', set: (change, words) => { const before = snapshot(); Object.assign(it, change); touch(); redo(); undoable(words, before); } };
    let { banner, icon } = paperTop(spec);
    const redo = () => { const fresh = paperTop(spec); banner.replaceWith(fresh.banner); icon.replaceWith(fresh.icon); ({ banner, icon } = fresh); };
    const facts = el('div', 'paper-facts');
    facts.append(paperFact(it.shelf, 'Shelf', 'pill'), paperFact('', 'About how long it takes to read', 'pg-mins'), ...(it.updated ? [paperFact(`Changed ${ago(it.updated)}`, new Date(it.updated).toLocaleString())] : []), ...((it.tags || []).length ? [paperFact(it.tags.map((t) => `#${t}`).join(' '), 'Tags')] : []));
    paper.append(banner, icon, title, facts, body);
    pane.append(paper);
    const side = el('div', 'pg-side'), part = (name, cls) => { const s = el('section', 'pg-part'); s.append(el('h3', null, name), el('div', cls)); side.append(s); return s; };
    part('On this page', 'pg-outline'); part('Bookmarks', 'pg-marks').hidden = true;
    mid.append(pane, side);
    wrap.append(head, tools, picker, mid, backlinksPanel(it));
    paperSlash(body, [['Picture', 'image photo', '▧', () => picker.click()], ['Link to an item', 'library internal', '↗', () => linkToItem(it, body)]]);
    queueMicrotask(() => { // it is on the page now
      if (!wrap.isConnected) return;
      grow(); pgOutline(body);
      paperFollow(pane, body, () => PG.countWords(body.innerText));
      marks = paperMarks(pane, body, { get: () => it.marks, set: (m) => { it.marks = m; save(); } });
    });
    return wrap;
  }

  // ---------- bookcases: a broad category that holds shelves ----------
  // LIB().cases = [{ id, name, shelves: [shelf names] }]. A shelf is in at most one bookcase;
  // shelves in none are listed on their own, as before.
  const CASE_MAX = 60;
  const libCases = () => LIB().cases || (LIB().cases = []);
  const caseOfShelf = (name) => libCases().find((c) => c.shelves.includes(name)) || null;
  const caseOfFilter = () => (libUI.shelf.startsWith('case:') ? libCases().find((c) => c.id === libUI.shelf.slice(5)) || null : null);
  // which items the current sidebar choice shows
  function inLibraryFilter(x) {
    if (libUI.shelf === 'all') return true;
    const bc = caseOfFilter();
    return bc ? bc.shelves.includes(x.shelf) : x.shelf === libUI.shelf;
  }
  function newBookcase() {
    if (libCases().length >= CASE_MAX) return toast(`You can have ${CASE_MAX} bookcases at most.`);
    askName({ heading: 'New bookcase', name: '', placeholder: 'e.g. Medicine, Programming', onSave: (n) => {
      if (libCases().some((c) => c.name.toLowerCase() === n.toLowerCase())) return toast('There’s already a bookcase with that name.');
      const bc = { id: uid(), name: n, shelves: [] };
      libCases().push(bc);
      libUI.shelf = 'case:' + bc.id;
    } });
  }
  function moveShelfToCase(shelf, bc) {
    const before = snapshot();
    for (const c of libCases()) c.shelves = c.shelves.filter((s) => s !== shelf);
    if (bc) bc.shelves.push(shelf);
    save();
    renderLibrary();
    undoable(bc ? `Moved “${shelf}” into “${bc.name}”` : `Took “${shelf}” out of its bookcase`, before);
  }
  function newShelfIn(bc) {
    askName({ heading: `New shelf in ${bc.name}`, name: '', onSave: (n) => {
      if (allShelves().includes(n)) return toast('There’s already a shelf with that name.');
      LIB().shelves.push(n);
      bc.shelves.push(n);
      libUI.shelf = n;
    } });
  }
  function bookcaseMenu(bc) {
    return [
      { label: 'New shelf here…', fn: () => newShelfIn(bc) },
      { label: 'Rename…', fn: () => askName({ heading: 'Rename bookcase', name: bc.name, onSave: (n) => { bc.name = n; } }) },
      pvHideRow(bc.id, () => { if (PV.on && libUI.shelf === 'case:' + bc.id) { libUI.shelf = 'all'; libUI.open = null; } renderLibrary(); }, 'this bookcase and its shelves'),
      null,
      { label: 'Delete bookcase (keeps its shelves)', danger: true, fn: () => {
        const before = snapshot();
        LIB().cases = libCases().filter((c) => c !== bc);
        if (libUI.shelf === 'case:' + bc.id) libUI.shelf = 'all';
        save();
        renderLibrary();
        undoable(`Deleted the bookcase “${bc.name}”`, before);
      } },
    ];
  }
  // extra right-click entries for any shelf: put it in a bookcase, or take it out
  function shelfCaseMenu(shelf) {
    const cur = caseOfShelf(shelf);
    const out = libCases().filter((c) => c !== cur).map((c) => ({ label: `Move to bookcase: ${c.name}`, fn: () => moveShelfToCase(shelf, c) }));
    if (cur) out.push({ label: `Take out of ${cur.name}`, fn: () => moveShelfToCase(shelf, null) });
    return out;
  }

  // ---------- voice recording ----------
  // Records from the microphone with the web view's own recorder and saves the clip into the
  // media folder like any other sound file. Nothing leaves the computer. Turning speech into
  // text is not part of this build.
  const VOICE_MAX_MS = 30 * 60 * 1000; // a recording stops by itself after this long
  // A microphone that Windows blocks for desktop apps, or one that is muted, still "records",
  // but every sample is zero. The level is watched so that this is said at once, not found later.
  const VOICE_SILENT = 0.003; // peak level (0 to 1) below which nothing is reaching the app
  const VOICE_SILENT_WARN_MS = 3000; // how long a recording may stay silent before saying so
  const VOICE_LEVEL_MS = 150; // how often the level meter is read
  const MIC_SILENT_HELP = 'No sound is reaching Helium Workspace from the microphone. Check: Windows Settings › Privacy & security › Microphone › “Let desktop apps access your microphone” is on; the microphone is not muted; and the right one is chosen in Settings › Sound.';
  let voice = null; // the recording in progress: { rec, stream, chunks, timer, started, done, level }
  // The microphone chosen in Settings, or the system's default; the chosen one falls back to the
  // default when it is unplugged.
  async function openMic() {
    const id = typeof state.settings.micId === 'string' ? state.settings.micId : '';
    if (id) {
      try { return await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id } } }); } catch (e) {
        if (!e || (e.name !== 'OverconstrainedError' && e.name !== 'NotFoundError')) throw e;
        toast('The microphone chosen in Settings is not plugged in, so the default one is used.');
      }
    }
    return navigator.mediaDevices.getUserMedia({ audio: true });
  }
  // A level meter on a stream: calls onLevel(peak 0..1) a few times a second until stopped.
  function micLevel(stream, onLevel) {
    // when the level can't be read, nothing is claimed: the peak counts as "sound arrived"
    const unknown = { stop() {}, peak: () => 1 };
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return unknown;
    let ctx, src;
    try { ctx = new Ctx(); src = ctx.createMediaStreamSource(stream); } catch { if (ctx) ctx.close().catch(() => {}); return unknown; }
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    let max = 0;
    const timer = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let p = 0;
      for (const x of buf) p = Math.max(p, Math.abs(x));
      max = Math.max(max, p);
      onLevel(p);
    }, VOICE_LEVEL_MS);
    return { stop() { clearInterval(timer); try { src.disconnect(); } catch { /* already gone */ } ctx.close().catch(() => {}); }, peak: () => max };
  }

  function voiceStopTracks() {
    if (!voice) return;
    clearInterval(voice.timer);
    if (voice.level) voice.level.stop();
    voice.stream.getTracks().forEach((t) => t.stop()); // releases the microphone
    $('#voice-pill').hidden = true;
    voice = null;
  }
  // Records from the microphone. The clip is saved as a voice note and given to `onClip`, or,
  // with `dictate`, handed over as a Blob for speech-to-text and not saved (null when nothing
  // usable was recorded).
  async function startVoice(onClip, dictate) {
    if (voice) return toast('A recording is already running.');
    if (!api) return toast('Recording needs the desktop app.');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      return toast('This computer’s web view can’t record sound. Add a sound file with + Media instead.');
    }
    let stream;
    try {
      stream = await openMic();
    } catch (e) {
      return toast(`Could not use the microphone (${e && e.name || 'blocked'}). Check that a microphone is plugged in and allowed in your system’s privacy settings.`);
    }
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const rec = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
    const v = { rec, stream, chunks: [], started: Date.now(), keep: true, timer: 0, level: null, warned: false };
    voice = v;
    const meter = $('#voice-level');
    v.level = micLevel(stream, (p) => {
      if (meter) meter.style.setProperty('--lv', String(Math.min(1, p * 4)));
      if (!v.warned && Date.now() - v.started > VOICE_SILENT_WARN_MS && v.level && v.level.peak() < VOICE_SILENT) { v.warned = true; toast(MIC_SILENT_HELP); }
    });
    rec.ondataavailable = (e) => { if (e.data && e.data.size) v.chunks.push(e.data); };
    rec.onerror = () => { v.keep = false; toast('The recording stopped because of a microphone problem.'); voiceStopTracks(); };
    rec.onstop = async () => {
      const { chunks, keep, started } = v;
      const mime = rec.mimeType || type || 'audio/webm';
      const silent = v.level && v.level.peak() < VOICE_SILENT;
      voiceStopTracks();
      if (dictate) {
        if (keep && chunks.length && silent) toast(MIC_SILENT_HELP);
        return dictate(keep && chunks.length && !silent ? new Blob(chunks, { type: mime }) : null);
      }
      if (!keep || !chunks.length) return;
      if (silent) {
        // ask before keeping a clip with nothing in it
        return askConfirm('This recording is completely silent: no sound reached the app. ' + MIC_SILENT_HELP + ' Keep it anyway?', 'Keep it', () => keepClip(chunks, mime, started, onClip));
      }
      keepClip(chunks, mime, started, onClip);
    };
    startRecorder(v, rec);
  }
  async function keepClip(chunks, mime, started, onClip) {
    const d = new Date(started);
    const ext = /mp4/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : 'weba';
    const name = `Voice note ${R.fmtDate(d)} ${R.pad(d.getHours())}.${R.pad(d.getMinutes())}.${R.pad(d.getSeconds())}.${ext}`;
    try {
      const saved = await api.mediaSave(new File(chunks, name, { type: mime }));
      if (!saved) return toast('The recording could not be saved.');
      onClip({ file: saved.file, kind: 'audio', name: `Voice note ${R.fmtDate(d)} ${tm(d)}` });
      toast('Voice note saved.');
    } catch (e) {
      toast('The recording could not be saved: ' + (e && e.message || e));
    }
  }
  function startRecorder(v, rec) {
    rec.start(1000); // a chunk a second, so a crash loses little and memory use is steady
    const pill = $('#voice-pill'), time = $('#voice-time');
    const tick = () => {
      const ms = Date.now() - v.started;
      time.textContent = fmtSw(ms, false);
      if (ms >= VOICE_MAX_MS) { toast('Recording stopped at 30 minutes.'); rec.stop(); }
    };
    v.timer = setInterval(tick, 500);
    tick();
    pill.hidden = false;
    $('#voice-stop').focus();
  }
  function stopVoice(keep) {
    if (!voice) return;
    voice.keep = keep;
    if (voice.rec.state !== 'inactive') voice.rec.stop(); else voiceStopTracks();
  }
  // ---------- Settings › Sound: speakers and microphone ----------
  // Speakers: the Rust sound engine (music, stations, alarms) plays through the one chosen.
  // YouTube, Spotify and sound clips in notes play through the system's default output.
  async function chooseSpeaker(x, y) {
    let names = [];
    try { names = api && api.musicOutputs ? await api.musicOutputs() : []; } catch { /* no list: only the default */ }
    const cur = state.settings.soundOut || '';
    const pick = (n) => { setPref('soundOut', n); if (api && api.musicOutput) api.musicOutput(n); };
    showMenu(x, y, [{ label: `${cur ? '  ' : '✓'} The system's default`, fn: () => pick('') }, null,
      ...names.map((n) => ({ label: `${n === cur ? '✓' : '  '} ${n}`, fn: () => pick(n) }))]);
  }
  // Microphones are listed by the web view; their names only show once it has been allowed to
  // use the microphone, so the list asks for it first.
  async function chooseMic(x, y) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return toast('This computer’s web view can’t list microphones.');
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); } catch { /* names may stay blank */ }
    let mics = [];
    try { mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications'); } catch { /* none listed */ }
    const cur = state.settings.micId || '';
    const pick = (id, name) => { state.settings.micName = name; setPref('micId', id); };
    showMenu(x, y, [{ label: `${cur ? '  ' : '✓'} The system's default`, fn: () => pick('', '') }, null,
      ...mics.map((m, i) => { const name = (m.label || `Microphone ${i + 1}`).slice(0, 80); return { label: `${m.deviceId === cur ? '✓' : '  '} ${name}`, fn: () => pick(m.deviceId, name) }; })]);
  }
  // Listens for three seconds and says whether any sound arrived.
  async function testMic() {
    let stream;
    try { stream = await openMic(); } catch (e) { return toast(`Could not use the microphone (${e && e.name || 'blocked'}). ${MIC_SILENT_HELP}`); }
    toast('Listening for 3 seconds: say something.');
    const lv = micLevel(stream, () => {});
    await new Promise((r) => setTimeout(r, 3000));
    const peak = lv.peak();
    lv.stop();
    stream.getTracks().forEach((t) => t.stop());
    toast(peak < VOICE_SILENT ? MIC_SILENT_HELP : `The microphone works (loudest: ${Math.round(Math.min(1, peak) * 100)}%).`);
  }
  // sound clips attached to a Life Note: players under the toolbar
  function lifeClips(p, rerender) {
    const box = el('div', 'life-att');
    (p.attach || []).forEach((a, i) => {
      const row = el('div', 'life-clip');
      const au = el('audio');
      au.controls = true;
      au.preload = 'metadata';
      au.src = api ? api.mediaUrl(a.file) : '';
      au.setAttribute('aria-label', a.name || 'Voice note');
      const x = el('button', 'icon-btn', '✕');
      x.title = 'Remove this recording';
      x.setAttribute('aria-label', `Remove ${a.name || 'recording'}`);
      x.onclick = () => { const before = snapshot(); p.attach.splice(i, 1); save(); rerender(); undoable('Removed the recording', before); };
      const words = el('button', 'btn ghost wg-mini stt-clip', 'Transcribe');
      words.title = 'Add the words of this recording to the end of the note (offline)';
      words.setAttribute('aria-label', `Transcribe ${a.name || 'recording'}`);
      words.onclick = () => transcribeClip(p, a, words, rerender);
      row.append(el('span', 'set-hint', a.name || 'Voice note'), au, words, x);
      box.append(row);
    });
    return box;
  }
  // stop and unload players that are about to be replaced, so none keeps playing unseen
  function releaseLifeClips() {
    document.querySelectorAll('#view .life-att audio').forEach((a) => { a.pause(); a.removeAttribute('src'); a.load(); });
  }
  function wireVoice() {
    $('#voice-stop').onclick = () => stopVoice(true);
    $('#voice-cancel').onclick = () => stopVoice(false);
    $('#btn-voice').onclick = () => startVoice((clip) => addMedia([{ file: clip.file, kind: 'audio', name: clip.name }]));
  }
