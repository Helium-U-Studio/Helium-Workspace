  // ---------- updates (3.2, decision 047) ----------
  // Looks for a new version of Helium, downloads it, and puts it in place of this one. Rust does all
  // of that and checks the signature (updates.rs); this part asks, shows how far it is, and saves
  // everything first. Nothing goes online until the person says yes, here or in Settings › Updates.
  const UPD_START_MS = 20 * 1000; // after start-up, so that opening Helium is never held up by it
  const UPD_LOOK_MS = 60 * 60 * 1000; // how often it sees whether a day has passed
  const UPD_DAY_MS = 24 * 60 * 60 * 1000;
  const upd = { about: null, phase: 'idle', found: null, note: '', got: 0, total: 0, shown: false };
  // phase: 'idle' | 'checking' | 'found' | 'downloading' | 'ready' | 'installing'

  const updHas = () => !!(api && api.updateCheck);
  const updBusy = () => ['checking', 'downloading', 'installing'].includes(upd.phase);
  const updWords = (e) => { const m = String(e && e.message || e); return m === 'offline' ? 'No internet connection. Helium keeps working without one.' : m; };
  const updMb = (n) => `${Math.max(0.1, n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;

  function updPhase(phase, note) {
    upd.phase = phase;
    upd.note = note || '';
    updCard();
    if (state.mode === 'settings') render();
  }

  // `quiet`: the daily look. It says nothing when there is nothing to say.
  async function updCheck(quiet) {
    if (!updHas() || updBusy()) return;
    const before = upd.phase;
    if (!quiet) updPhase('checking');
    try {
      const f = await api.updateCheck();
      state.settings.updateLooked = Date.now();
      save({ quiet: true });
      upd.found = f || null;
      if (!f) return updPhase('idle', quiet ? '' : 'You have the newest version.');
      upd.shown = !quiet || state.settings.updateSkip !== f.version;
      updPhase(f.ready ? 'ready' : 'found');
    } catch (e) {
      if (quiet) { upd.phase = before; return; }
      updPhase(upd.found ? 'found' : 'idle', updWords(e));
    }
  }
  function updDaily() {
    if (state.settings.updates !== 'on' || upd.phase !== 'idle' || navigator.onLine === false) return;
    const last = Number(state.settings.updateLooked) || 0;
    if (last <= Date.now() && Date.now() - last < UPD_DAY_MS) return; // a clock set back does not stop it for good
    updCheck(true);
  }

  async function updDownload() {
    if (!upd.found || updBusy()) return;
    if (upd.about && upd.about.whyNot) return api.openExternal(upd.about.page);
    upd.got = 0; upd.total = 0; upd.shown = true;
    updPhase('downloading');
    try {
      await api.updateDownload();
      updPhase('ready');
    } catch (e) {
      const m = String(e && e.message || e);
      updPhase('found', m === 'stopped' ? 'Stopped. Nothing was changed.' : updWords(e));
    }
  }

  async function updInstall() {
    if (upd.phase !== 'ready') return;
    // a window with something half-written in it would be lost
    if (document.querySelector('.overlay:not([hidden])')) return toast('Close the open window first, so nothing you are writing is lost.', null, { safe: true });
    updPhase('installing');
    try {
      if (typeof codeLeave === 'function' && state.mode === 'library') codeLeave();
      if (state.mode === 'boards') pgLeave();
      await flushSave();
      await ofEnd(); // what is open in Office is saved first
      await api.updateInstall(); // Helium closes and opens again by itself
    } catch (e) {
      updPhase('found', updWords(e));
    }
  }

  // one card in the corner, redrawn as things move on
  function updCard() {
    const old = $('#alerts [data-key=update]');
    const f = upd.found;
    if (!f || !upd.shown || !['found', 'downloading', 'ready', 'installing'].includes(upd.phase)) { if (old) old.remove(); return; }
    const had = old && old.contains(document.activeElement) ? document.activeElement.dataset.act : '';
    const card = el('div', 'alert');
    card.dataset.key = 'update';
    card.setAttribute('role', 'status');
    const bar = el('span', 'bar');
    bar.style.background = 'var(--accent)';
    const actions = el('div', 'a-actions');
    const btn = (act, cls, label, fn) => { const b = el('button', cls, label); b.type = 'button'; b.dataset.act = act; b.onclick = fn; actions.append(b); };
    const later = () => { upd.shown = false; updCard(); toast('You can update any time in Settings › Updates.', null, { safe: true }); };
    let title = `Helium ${f.version} is out`;
    let text = `You have ${upd.about ? upd.about.version : 'an older version'}.`;
    const extra = [];
    if (upd.phase === 'found') {
      if (upd.about && upd.about.whyNot) { text = upd.about.whyNot; btn('go', 'btn primary', 'Open the download page', updDownload); }
      else btn('go', 'btn primary', 'Update', updDownload);
      btn('news', 'btn ghost', 'What’s new', updNews);
      btn('later', 'btn ghost', 'Later', later);
    } else if (upd.phase === 'downloading') {
      title = `Downloading Helium ${f.version}`;
      text = updHow();
      const track = el('div', 'upd-track');
      track.setAttribute('role', 'progressbar');
      track.setAttribute('aria-label', title);
      track.append(el('i'));
      extra.push(track);
      btn('stop', 'btn ghost', 'Stop', () => api.updateCancel());
    } else if (upd.phase === 'ready') {
      title = `Helium ${f.version} is ready`;
      text = 'Helium saves your work, makes a backup, then closes and opens again.';
      btn('go', 'btn primary', 'Restart and update', updInstall);
      btn('later', 'btn ghost', 'Later', later);
    } else {
      title = `Updating to Helium ${f.version}`;
      text = 'Helium closes for a moment and opens again by itself.';
    }
    card.append(bar, el('div', 'a-kind', 'Update'), el('div', 'a-title', title), el('div', 'a-when', upd.note || text), ...extra, actions);
    if (old) old.replaceWith(card); else $('#alerts').append(card);
    if (upd.phase === 'downloading') updPaint();
    if (had) { const b = card.querySelector(`[data-act=${had}]`) || card.querySelector('button'); if (b) b.focus(); }
  }
  const updHow = () => (upd.total ? `${updMb(upd.got)} of ${updMb(upd.total)}` : upd.got ? `${updMb(upd.got)} so far` : 'Starting…');
  function updPaint() {
    const card = $('#alerts [data-key=update]');
    const track = card && card.querySelector('.upd-track');
    if (!track) return;
    const part = upd.total ? Math.min(1, upd.got / upd.total) : 0;
    card.querySelector('.a-when').textContent = updHow();
    track.firstChild.style.width = `${(part * 100).toFixed(1)}%`;
    if (upd.total) track.setAttribute('aria-valuenow', String(Math.round(part * 100))); else track.removeAttribute('aria-valuenow');
  }

  // what the new version changes, as the release says it: plain text, never HTML
  function updNews() {
    if (!upd.found) return;
    openNews('changes');
    const body = $('#news-body');
    body.replaceChildren(el('h3', null, `Helium ${upd.found.version}`));
    let list = null;
    for (const line of String(upd.found.notes || '').split('\n')) {
      const t = line.trim();
      if (!t) continue;
      if (/^[-*] /.test(t)) { if (!list) { list = el('ul'); body.append(list); } list.append(newsLine(t.slice(2))); continue; }
      list = null;
      body.append(/^#+ /.test(t) ? el('h4', null, t.replace(/^#+ /, '')) : el('p', 'set-hint', t));
    }
    if (body.children.length === 1) body.append(el('p', 'set-hint', 'This version came without a list of changes.'));
    const skip = el('button', 'link', `Don’t tell me about ${upd.found.version} again`);
    skip.type = 'button';
    skip.onclick = () => { state.settings.updateSkip = upd.found.version; save(); upd.shown = false; openNews(false); updCard(); };
    const p = el('p'); p.append(skip); body.append(p);
    body.scrollTop = 0;
  }

  // Settings › Updates
  function updSettingsRows() {
    if (!updHas()) return [];
    const v = upd.about ? upd.about.version : '';
    const f = upd.found;
    const row = { label: `Helium Workspace ${v}`, hint: upd.note || 'Needs internet. Your data stays when Helium updates, and a backup is made first', button: 'Check for updates', action: () => updCheck(false) };
    if (upd.phase === 'checking') Object.assign(row, { hint: 'Looking on GitHub…', button: 'Checking…', action: () => {} });
    else if (upd.phase === 'found' && f) Object.assign(row, { hint: upd.note || (upd.about && upd.about.whyNot) || `Helium ${f.version} is out`, button: upd.about && upd.about.whyNot ? 'Open the download page' : `Update to ${f.version}`, action: updDownload });
    else if (upd.phase === 'downloading' && f) Object.assign(row, { hint: `Downloading Helium ${f.version}…`, button: 'Stop', action: () => api.updateCancel() });
    else if (upd.phase === 'ready' && f) Object.assign(row, { hint: `Helium ${f.version} is downloaded and checked. Helium saves your work, makes a backup, then closes and opens again`, button: 'Restart and update', action: updInstall });
    else if (upd.phase === 'installing') Object.assign(row, { hint: 'Helium closes for a moment and opens again by itself', button: 'Updating…', action: () => {} });
    return [row, {
      label: 'Look for new versions', hint: 'Needs internet. Helium asks GitHub which version is newest. GitHub sees your internet address, as any website does; Helium sends nothing about you or your data',
      options: [['on', 'Once a day'], ['off', 'Only when I ask']],
      get: () => (state.settings.updates === 'on' ? 'on' : 'off'),
      set: (x) => { state.settings.updates = x; save(); render(); updDaily(); },
    }];
  }

  // Asked once, and never on the same start as the first-run question about reminders.
  function askUpdates() {
    if (!updHas() || state.settings.updates !== 'ask' || !state.settings.autostartAsked) return;
    const card = el('div', 'alert');
    card.dataset.key = 'updates-ask';
    const bar = el('span', 'bar');
    bar.style.background = 'var(--accent)';
    const answer = (v) => { card.remove(); state.settings.updates = v; save(); if (state.mode === 'settings') render(); };
    const yes = el('button', 'btn primary', 'Yes, once a day');
    yes.onclick = () => { answer('on'); updDaily(); };
    const no = el('button', 'btn ghost', 'No');
    no.onclick = () => { answer('off'); toast('You can look any time in Settings › Updates.', null, { safe: true }); };
    const actions = el('div', 'a-actions');
    actions.append(yes, no);
    card.append(bar, el('div', 'a-kind', 'Updates'), el('div', 'a-title', 'Tell you when there is a new Helium?'),
      el('div', 'a-when', 'Needs internet. Helium asks GitHub which version is newest, and sends nothing about you or your data. You decide when to update.'), actions);
    $('#alerts').append(card);
  }

  async function startUpdates() {
    if (!updHas()) return;
    api.onUpdateProgress((p) => { upd.got = p.got || 0; upd.total = p.total || 0; updPaint(); });
    try {
      upd.about = await api.updateAbout();
      if (state.mode === 'settings') render(); // the version at the top of Settings
      const done = await api.updateFinished();
      if (done && done.ok) toast(`Helium is now ${done.to}.`, { label: 'What’s new', fn: () => openNews('changes') }, { safe: true });
      else if (done) toast(`The update to ${done.to} did not go in. Helium is still ${upd.about.version}. Try again in Settings › Updates.`, null, { safe: true });
    } catch { /* Settings › Updates still works */ }
    askUpdates();
    setTimeout(updDaily, UPD_START_MS); // both last as long as the page
    setInterval(updDaily, UPD_LOOK_MS);
  }
  window.heliumDiagnostics.updates = () => ({ phase: upd.phase, note: upd.note, found: upd.found && upd.found.version, got: upd.got, total: upd.total, whyNot: upd.about && upd.about.whyNot, choice: state.settings.updates });
