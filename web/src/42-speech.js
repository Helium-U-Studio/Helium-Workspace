  // ---------- offline speech-to-text (stt.rs, docs/SPEECH.md) ----------
  // Sound is recorded (startVoice) or read from a voice note, decoded and resampled by the web view
  // to 16 kHz mono, and sent to Rust, where whisper.cpp works out the words. Nothing leaves the
  // computer; the model is downloaded once (labelled "needs internet") or picked from a file.

  const STT_RATE = 16000;
  const STT_MAX_SECONDS = 30 * 60;
  // st: the last stt_status; job: 'dictate' | 'transcribe' | 'download' | ''; got/total: download
  const sttUI = { st: null, job: '', got: 0, total: 0, last: '', err: '' };

  async function sttRefresh() {
    if (!api || !api.sttStatus) return null;
    try { sttUI.st = await api.sttStatus(); } catch { sttUI.st = null; }
    return sttUI.st;
  }
  function sttRepaint() {
    if (state.mode === 'settings') renderSettings();
    if (document.querySelector('.wg.stt')) paintWidgets();
  }
  function sttWhyNot() {
    if (!api || !api.sttStatus) return 'Speech-to-text needs the desktop app.';
    if (!sttUI.st) return 'Speech-to-text is starting up. Try again in a moment.';
    if (!sttUI.st.cpuOk) return 'This computer’s processor is too old for offline speech-to-text (it needs AVX2: Intel from 2013 or AMD from 2015 on).';
    if (!sttUI.st.model) return 'Speech-to-text needs its model first: Settings › Speech to text › Get it (a one-time download), or use a model file you have.';
    return '';
  }

  // A recording or sound file as 16 kHz mono samples. The web view decodes and resamples it.
  async function sttSamples(blob) {
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Off) throw new Error('this web view cannot decode sound');
    const ctx = new Off(1, STT_RATE, STT_RATE);
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    if (audio.duration > STT_MAX_SECONDS) throw new Error('it is longer than 30 minutes; split it into shorter parts');
    const n = audio.length;
    const out = new Float32Array(n);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const d = audio.getChannelData(c);
      for (let i = 0; i < n; i++) out[i] += d[i] / audio.numberOfChannels;
    }
    return out;
  }
  // Words from a recording or sound file; '' when none were heard. Throws with a plain message.
  async function sttWords(blob) {
    const why = sttWhyNot();
    if (why) throw new Error(why);
    let samples;
    try { samples = await sttSamples(blob); } catch (e) { throw new Error('The sound could not be read: ' + (e && e.message || e), { cause: e }); }
    return api.sttTranscribe(samples);
  }

  // Dictate into a contenteditable `body`: records until Stop, then types the words where the
  // cursor was (or at the end). `btn` shows what is happening.
  // `put(text)`: puts the words in by itself, where the text is not a contenteditable of this page (Office).
  function dictateInto(body, btn, put) {
    if (sttUI.job === 'dictate') return stopVoice(true);
    if (sttUI.job) return toast('Speech-to-text is busy. Try again when it has finished.');
    const why = sttWhyNot();
    if (why) return toast(why);
    const sel = document.getSelection();
    const spot = sel && sel.rangeCount && body.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    const label = btn.textContent;
    const done = () => { sttUI.job = ''; btn.textContent = label; btn.classList.remove('on'); btn.setAttribute('aria-pressed', 'false'); if (state.mode === 'office') ofTabs(); };
    sttUI.job = 'dictate';
    btn.textContent = '■ Stop dictating'; btn.classList.add('on'); btn.setAttribute('aria-pressed', 'true');
    startVoice(null, async (blob) => {
      if (!blob) return done();
      btn.textContent = '… Writing';
      try {
        const text = await sttWords(blob);
        if (!text) toast('No words were heard.');
        else if (!body.isConnected) { sttUI.last = text; toast('The page changed, so the words were not typed in. They are in the Speech to text card in Widgets.'); } else if (put) put(text); else sttType(body, spot, text);
      } catch (e) { toast(String(e && e.message || e)); }
      done();
    }).then(() => { if (!voice && sttUI.job === 'dictate' && btn.textContent.startsWith('■')) done(); });
  }
  function sttType(body, spot, text) {
    body.focus();
    const sel = document.getSelection();
    sel.removeAllRanges();
    if (spot && body.contains(spot.startContainer)) sel.addRange(spot);
    else { const r = document.createRange(); r.selectNodeContents(body); r.collapse(false); sel.addRange(r); }
    const r = sel.getRangeAt(0);
    const before = r.startContainer.nodeType === 3 ? r.startContainer.textContent.slice(0, r.startOffset) : '';
    document.execCommand('insertText', false, (before && !/\s$/.test(before) ? ' ' : '') + text);
  }
  function dictateButton(getBody) {
    const b = el('button', 'rt-btn stt-dictate', '🎙 Dictate');
    b.type = 'button';
    b.title = 'Speak and the words are typed here (offline)';
    b.setAttribute('aria-label', 'Dictate: speak and the words are typed here');
    b.setAttribute('aria-pressed', 'false');
    b.onmousedown = (e) => e.preventDefault(); // keep the cursor where it is
    b.onclick = () => { const body = getBody(); if (body) dictateInto(body, b); };
    return b;
  }

  // A voice note's words, added to the end of a Life Note
  async function transcribeClip(p, a, btn, rerender) {
    if (sttUI.job) return toast('Speech-to-text is busy. Try again when it has finished.');
    const why = sttWhyNot();
    if (why) return toast(why);
    sttUI.job = 'transcribe';
    btn.disabled = true; btn.textContent = '… Writing';
    try {
      const res = await fetch(api.mediaUrl(a.file));
      if (!res.ok) throw new Error('The recording is missing.');
      const text = await sttWords(await res.blob());
      if (!text) toast('No words were heard in this recording.');
      else {
        const post = LIFE().posts.find((x) => x.id === p.id);
        if (post) {
          const para = el('p');
          para.append(el('i', null, `${a.name || 'Voice note'}: `), document.createTextNode(text));
          post.html = sanitize((post.html || '') + para.outerHTML);
          post.updated = new Date().toISOString();
          save();
          toast('The words were added to the end of the note.');
        }
      }
    } catch (e) { toast(String(e && e.message || e)); }
    sttUI.job = '';
    rerender();
  }

  // ---------- Settings › Speech to text ----------
  function sttSettingsRows() {
    const st = sttUI.st;
    if (!api || !api.sttStatus) return [{ label: 'Speech to text', hint: 'Needs the desktop app.' }];
    if (!st) return [{ label: 'Speech to text', hint: 'Looking for the speech model…' }];
    const rows = [];
    const mb = (b) => `${Math.round(b / 1048576)} MB`;
    if (!st.cpuOk) rows.push({ label: 'Speech to text', hint: 'This computer’s processor is too old for it (it needs AVX2: Intel from 2013 or AMD from 2015 on).' });
    if (sttUI.job === 'download') {
      rows.push({ label: 'Getting the speech model', hint: `${mb(sttUI.got)}${sttUI.total ? ` of ${mb(sttUI.total)}` : ''}. You can keep using the app.`, button: 'Stop', action: () => api.sttCancel() });
    } else if (st.model) {
      rows.push({ label: 'Speech model', hint: `${st.model.name}, ${mb(st.model.size)}, on this computer${st.model.shipped ? ' (came with the app)' : ''}. Speech-to-text works offline`,
        button: st.model.shipped ? 'Replace…' : 'Remove', action: st.model.shipped ? sttImport : () => askConfirm('Remove the speech model from this computer? You can get it again later.', 'Remove', async () => { await api.sttRemove(); await sttRefresh(); sttRepaint(); }) });
    } else {
      rows.push({ label: 'Speech model', hint: `Not on this computer yet. Get the English model once (${st.offer.mb} MB, needs internet); after that everything is offline`, button: 'Get it', action: sttDownload });
    }
    if (sttUI.err) rows.push({ label: 'Last problem', hint: sttUI.err });
    rows.push({ label: 'Use a model file I have', hint: 'A whisper.cpp model (ggml .bin), e.g. a multilingual one. It replaces the current model', button: 'Choose…', action: sttImport });
    return rows;
  }
  async function sttDownload() {
    if (sttUI.job) return;
    sttUI.job = 'download'; sttUI.got = 0; sttUI.total = 0; sttUI.err = '';
    sttRepaint();
    try { await api.sttDownload(); toast('The speech model is ready. Speech-to-text now works offline.'); } catch (e) { sttUI.err = String(e); if (String(e) !== 'Stopped.') toast('The speech model was not downloaded: ' + e); }
    sttUI.job = '';
    await sttRefresh();
    sttRepaint();
  }
  async function sttImport() {
    if (sttUI.job) return;
    try { const name = await api.sttImport(); if (name) toast(`Using “${name}” for speech-to-text.`); } catch (e) { toast('That model could not be used: ' + e); }
    await sttRefresh();
    sttRepaint();
  }

  // ---------- Widgets › Speech to text ----------
  function sttCard() {
    const card = el('section', 'wg stt');
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Speech to text'), el('span', 'set-hint', 'offline'));
    card.append(head);
    const why = sttWhyNot();
    if (why) {
      card.append(el('div', 'set-hint', why));
      if (sttUI.st && sttUI.st.cpuOk && !sttUI.st.model) { const go = el('button', 'btn ghost wg-mini', 'Open Settings'); go.onclick = () => { state.mode = 'settings'; render(); }; card.append(go); }
      return card;
    }
    const rec = el('button', 'btn wg-mini', sttUI.job === 'dictate' ? '■ Stop' : sttUI.job ? '… Writing' : '🎙 Speak');
    rec.id = 'stt-speak';
    rec.disabled = !!sttUI.job && sttUI.job !== 'dictate';
    rec.onclick = () => {
      if (sttUI.job === 'dictate') return stopVoice(true);
      if (sttUI.job) return;
      sttUI.job = 'dictate'; paintWidgets();
      startVoice(null, async (blob) => {
        if (blob) {
          sttUI.job = 'transcribe'; paintWidgets();
          try { sttUI.last = await sttWords(blob); if (!sttUI.last) toast('No words were heard.'); } catch (e) { toast(String(e && e.message || e)); }
        }
        sttUI.job = ''; paintWidgets();
      }).then(() => { if (!voice && sttUI.job === 'dictate') { sttUI.job = ''; paintWidgets(); } });
    };
    card.append(rec);
    if (sttUI.last) {
      const out = el('div', 'stt-out', sttUI.last);
      out.id = 'stt-out';
      const copy = el('button', 'btn ghost wg-mini', 'Copy');
      copy.onclick = () => api.copyText(sttUI.last).then(() => toast('Copied.')).catch(() => toast('Could not copy.'));
      const note = el('button', 'btn ghost wg-mini', 'New Life Note');
      note.onclick = () => {
        const L = LIFE();
        const now = new Date().toISOString();
        const post = { id: uid(), topic: (L.topics[0] || {}).id || '', title: sttUI.last.split(/(?<=[.!?])\s/)[0].slice(0, 80), html: sanitize(el('p', null, sttUI.last).outerHTML), tags: [], created: now, updated: now };
        L.posts.unshift(post);
        save();
        toast('Made a Life Note from it (Library › Life Notes).');
      };
      const clear = el('button', 'btn ghost wg-mini', 'Clear');
      clear.onclick = () => { sttUI.last = ''; paintWidgets(); };
      const bar = el('div', 'wg-row');
      bar.append(copy, note, clear);
      card.append(out, bar);
    } else card.append(el('div', 'set-hint', 'Press Speak, talk, then Stop. The words appear here; nothing leaves this computer.'));
    return card;
  }

  function wireSpeech() {
    if (!api || !api.sttStatus) return;
    sttRefresh().then(sttRepaint);
    if (api.onSttProgress) api.onSttProgress((p) => { sttUI.got = p.got; sttUI.total = p.total || 0; if (state.mode === 'settings') renderSettings(); });
  }
