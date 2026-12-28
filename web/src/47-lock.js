  // ---------- the workspace lock (2.7): lock screen, auto-lock, locked notes (lock.rs) ----------
  // Off until turned on in Settings › Privacy. When on, Helium starts at a lock screen; the data is
  // only loaded once the password is right. Locking (Ctrl + Shift + L, after a quiet spell, or when
  // the window is minimised) saves, forgets the key and reloads into the lock screen.
  // Reminders still fire while locked: their times and titles for the next 14 days are handed to
  // Rust after each save (lock-reminders.json), and the lock screen rings them.
  const LOCK_AHEAD_DAYS = 14;
  const LOCK_IDLE_CHECK_MS = 30 * 1000;
  const LOCK_PLAIN_DELAY_MS = 2000;
  const LOCK_TIMER_MAX_MS = 2 ** 31 - 1; // setTimeout's limit (about 24.8 days)
  const lockUI = { st: null, last: Date.now(), idle: 0, plain: 0, open: new Map(), busy: false };

  // ----- before anything loads: locked? -----
  // true when the lock screen was shown (and the app must not start)
  async function lockGate() {
    if (!api || !api.lockStatus) return false;
    try { lockUI.st = await api.lockStatus(); } catch { lockUI.st = null; }
    if (!lockUI.st || !lockUI.st.enabled || lockUI.st.unlocked) return false;
    // Stream privacy holds on the lock screen too (reminders ring from it): read it first
    if (api.privacyGet) { try { pvApply(await api.privacyGet()); } catch { pvApply({ on: true }); } }
    let data = null;
    try { data = await api.load(); } catch { /* the lock screen still shows */ }
    lockScreen(data && Array.isArray(data.reminders) ? data.reminders : []);
    return true;
  }
  function lockScreen(reminders) {
    document.body.classList.add('is-locked');
    missionForget(); ccOpen(false); dockEdgeHide(); qlClose();
    const box = el('div', 'lock-screen');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'lock-title');
    const card = el('form', 'lock-card');
    card.autocomplete = 'off';
    const logo = el('img', 'lock-logo'); logo.src = 'assets/logo.png'; logo.alt = ''; logo.onerror = () => logo.remove();
    const h = el('h1', null, 'Helium Workspace is locked'); h.id = 'lock-title';
    const pw = secretInput('password', 'Password'); pw.autocomplete = 'current-password';
    const go = el('button', 'btn primary', 'Unlock'); go.type = 'submit';
    const msg = el('p', 'lock-msg'); msg.setAttribute('aria-live', 'polite');
    const forgot = el('button', 'link', 'Forgot it? Use your recovery key'); forgot.type = 'button';
    const ring = el('p', 'set-hint', reminders.length ? `Reminders still go off while locked (${reminders.filter((r) => r.at > Date.now()).length} coming up).` : 'Reminders still go off while locked.');
    card.append(logo, h, pw, go, msg, forgot, ring);
    card.onsubmit = async (e) => {
      e.preventDefault();
      if (!pw.value) return;
      go.disabled = true; msg.textContent = 'Checking…';
      try {
        if (await api.lockUnlock(pw.value)) { msg.textContent = 'Opening…'; location.reload(); return; }
        msg.textContent = 'That password is not right.'; pw.select();
      } catch (err) { msg.textContent = String(err && err.message || err); }
      go.disabled = false;
    };
    forgot.onclick = () => { card.replaceWith(lockRecoverForm(() => location.reload())); };
    // the window's own buttons, since the rest of the app is not wired while locked
    const ctl = el('div', 'lock-ctl');
    try {
      const w = window.__TAURI__ && window.__TAURI__.window.getCurrentWindow();
      if (w) for (const [label, fn] of [['–', () => w.minimize()], ['✕', () => w.close()]]) { const b = el('button', 'icon-btn', label); b.type = 'button'; b.setAttribute('aria-label', label === '✕' ? 'Close' : 'Minimise'); b.onclick = fn; ctl.append(b); }
    } catch { /* no window buttons: the system's own frame is used */ }
    box.append(ctl, card);
    document.body.append(box);
    pw.focus();
    if (api.ready) requestAnimationFrame(() => api.ready());
    lockRingWhileLocked(reminders);
    lockHelloOffer(card, pw, go, msg);
    return card;
  }
  // 2.9: Windows Hello first, when it is on: asked for at once; Cancel or a failure leaves the
  // password box ready. The password and the recovery key always work as well.
  async function lockHelloOffer(card, pw, go, msg, opened = () => location.reload()) {
    if (!api.lockHelloStatus) return;
    let st;
    try { st = await api.lockHelloStatus(); } catch { return; }
    if (!st || !st.on || !st.available) return;
    const hello = el('button', 'btn lock-hello', 'Unlock with Windows Hello'); hello.type = 'button';
    hello.id = 'lock-hello';
    card.insertBefore(hello, pw);
    const run = async () => {
      hello.disabled = true; msg.textContent = 'Waiting for Windows Hello…';
      try {
        const r = await api.lockHelloUnlock();
        if (r && r.ok) { msg.textContent = 'Opening…'; opened(); return; }
        msg.textContent = r && r.cancelled ? 'Use your password, or try Windows Hello again.' : (r && r.message) || 'Windows Hello did not open it. Use your password.';
      } catch (err) { msg.textContent = String(err && err.message || err); }
      hello.disabled = false;
      pw.focus();
    };
    hello.onclick = run;
    run();
  }
  // 2.9: Library files, pictures and music are sealed in the background after the lock goes on
  // and after each unlock; Settings shows how far it is, and a toast says when it is done
  function lockWireFiles() {
    if (!api || !api.onLockFiles) return;
    api.onLockFiles(({ done, total }) => {
      lockUI.files = { done, total };
      if (total && done === total) toast(`Your Library files, pictures and music are encrypted (${total} file${total === 1 ? '' : 's'}).`, undefined, { safe: true });
      if (state.mode === 'settings') render();
    });
  }
  // Settings › Privacy › Unlock with Windows Hello
  function lockHelloRow() {
    if (!api || !api.lockHelloStatus) return null;
    if (lockUI.hello === undefined) {
      lockUI.hello = null; // asked; Settings redraws when the answer comes
      api.lockHelloStatus().then((s) => { lockUI.hello = s; if (state.mode === 'settings') render(); }).catch(() => { lockUI.hello = { available: false, on: false }; });
    }
    const s = lockUI.hello;
    if (!s) return { label: 'Unlock with Windows Hello', hint: 'Checking…' };
    if (!s.available) return { label: 'Unlock with Windows Hello', hint: api.platform === 'win32' ? 'Windows Hello is not set up on this PC. Set up a fingerprint, face or PIN in Windows Settings › Accounts › Sign-in options, then come back.' : 'Only on Windows for now. Touch ID on a Mac needs the Mac build, which is not ready yet.' };
    if (s.on) return { label: 'Unlock with Windows Hello', hint: 'On: your fingerprint, face or Windows Hello PIN unlocks Helium. Your password and recovery key still work. A new password turns this off.', button: 'Turn off', action: async () => {
      try { await api.lockHelloOff(); lockUI.hello = { ...s, on: false }; toast('Windows Hello no longer unlocks Helium.', undefined, { safe: true }); } catch (e) { toast(String(e && e.message || e), undefined, { safe: true }); }
      render();
    } };
    return { label: 'Unlock with Windows Hello', hint: 'Off. Use your fingerprint, face or Windows Hello PIN instead of typing your password when Helium is locked. Your password and recovery key keep working.', button: 'Turn on…', action: lockHelloTurnOn };
  }
  function lockHelloTurnOn() {
    lockDialog('Turn on Windows Hello', (box, close) => {
      box.append(el('p', 'set-hint', 'Type your workspace password once. Windows then asks for your fingerprint, face or PIN, twice: once to make Helium’s key, once to use it.'));
      const pw = pwField('Workspace password'); pw.autocomplete = 'current-password';
      const msg = el('p', 'lock-msg'); msg.setAttribute('aria-live', 'polite');
      const foot = el('div', 'modal-foot');
      const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button'; cancel.onclick = close;
      const go = el('button', 'btn primary', 'Turn on'); go.type = 'submit';
      foot.append(el('div', 'spacer'), cancel, go);
      box.append(pw, msg, foot);
      box.onsubmit = async (e) => {
        e.preventDefault();
        if (!pw.value) return;
        go.disabled = true; msg.textContent = 'Waiting for Windows Hello…';
        try {
          const r = await api.lockHelloOn(pw.value);
          if (r && r.ok) { close(); lockUI.hello = { available: true, on: true }; toast('Windows Hello now unlocks Helium.', undefined, { safe: true }); render(); return; }
          msg.textContent = r && r.wrong ? 'That password is not right.' : r && r.cancelled ? 'Windows Hello was cancelled. Nothing changed.' : (r && r.message) || 'Windows Hello could not be turned on.';
        } catch (err) { msg.textContent = String(err && err.message || err); }
        go.disabled = false;
      };
      setTimeout(() => pw.focus(), 0);
    });
  }
  // the reminders kept readable ring from the lock screen, one timeout each (the list is short)
  function lockRingWhileLocked(list) {
    const now = Date.now();
    for (const r of list.slice(0, 500)) {
      const wait = r.at - now;
      if (!(wait > 0 && wait < LOCK_TIMER_MAX_MS)) continue;
      setTimeout(() => { if (api) api.notify({ title: r.title || 'Reminder', body: r.body || 'It is due now.' }).catch(() => {}); }, wait);
    }
  }
  function lockRecoverForm(done) {
    const f = el('form', 'lock-card');
    f.autocomplete = 'off';
    const code = secretInput('recovery', 'Recovery key: XXXX-XXXX-…', 'input lock-code'); code.setAttribute('aria-label', 'Recovery key');
    const p1 = secretInput('password', 'New password (8 or more characters)'); p1.setAttribute('aria-label', 'New password'); p1.autocomplete = 'new-password';
    const p2 = secretInput('password', 'New password again'); p2.setAttribute('aria-label', 'New password again'); p2.autocomplete = 'new-password';
    const go = el('button', 'btn primary', 'Set the new password'); go.type = 'submit';
    const msg = el('p', 'lock-msg'); msg.setAttribute('aria-live', 'polite');
    f.append(el('h1', null, 'Use your recovery key'), code, p1, p2, go, msg);
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (p1.value !== p2.value) { msg.textContent = 'The two passwords are not the same.'; return; }
      go.disabled = true; msg.textContent = 'Checking…';
      try {
        const rec = await api.lockRecover(code.value, p1.value);
        lockUI.hello = undefined; // a recovery takes Windows Hello off: ask again
        if (!rec) { msg.textContent = 'That recovery key is not right.'; go.disabled = false; return; }
        f.replaceWith(lockShowRecovery(rec, 'Your password is changed. Your old recovery key no longer works; here is the new one.', done));
      } catch (err) { msg.textContent = String(err && err.message || err); go.disabled = false; }
    };
    return f;
  }
  // the recovery key, shown once: it must be saved before going on
  function lockShowRecovery(rec, lead, done) {
    const f = el('div', 'lock-card');
    // Stream privacy: a recovery key is never drawn while Private is on (Copy still works)
    const key = el('code', 'lock-rec', pvText(rec, 'secret'));
    if (PV.on) key.title = 'Hidden while Private is on. Copy it, or turn Private off to see it.';
    const copy = el('button', 'btn', 'Copy'); copy.type = 'button';
    copy.onclick = () => (api ? api.copyText(rec) : navigator.clipboard.writeText(rec)).then(() => toast('Recovery key copied. Paste it somewhere safe, not on this computer.')).catch(() => toast('Could not copy.'));
    const ok = el('input'); ok.type = 'checkbox'; ok.id = 'lock-saved';
    const lab = el('label', 'lock-tick'); lab.htmlFor = 'lock-saved'; lab.append(ok, document.createTextNode(' I have saved my recovery key'));
    const go = el('button', 'btn primary', 'Continue'); go.type = 'button'; go.disabled = true;
    ok.onchange = () => { go.disabled = !ok.checked; };
    go.onclick = done;
    f.append(el('h1', null, 'Your recovery key'), el('p', null, lead), key, copy, el('p', 'set-hint', 'It is shown only now. Without your password or this key, nobody (not even Helium U Studios) can open your workspace.'), lab, go);
    return f;
  }

  // ----- while unlocked: the readable reminder list, auto-lock -----
  function lockPlainList() {
    const now = Date.now(), until = now + LOCK_AHEAD_DAYS * R.DAY, out = [];
    // 3.8: what has a lock of its own is never named here, open or not: at most that there is a reminder
    const evs = state.events.filter((e) => e.start && e.reminder != null && !boxHas(e.id));
    for (const b of state.boxes) if (b.ring) for (const at of b.rings || []) if (at > now && at < until) out.push({ at, title: b.show === 'name' ? `Reminder in “${b.name}”` : 'A reminder', body: 'It is locked. Open it to see what it is.' });
    if (evs.length) {
      for (const o of R.allOccurrences(evs, new Date(now - R.DAY), new Date(until + R.DAY))) {
        const at = reminderTime(o);
        if (at > now && at < until && !isDone(o)) out.push({ at, title: isTask(o.ev) ? `☐ ${o.ev.title}` : o.ev.title, body: whenText(o) });
      }
    }
    for (const r of state.reminders) {
      for (let at = remindNext(r, now), k = 0; at && at.getTime() < until && k < 60; at = Remind.next(r, at.getTime()), k++) out.push({ at: at.getTime(), title: `⏰ ${r.text}`, body: 'Reminder' });
    }
    for (const a of state.alarms) {
      for (let from = new Date(now), k = 0; k < LOCK_AHEAD_DAYS; k++) {
        const at = nextRing(a, from);
        if (!at || at.getTime() >= until) break;
        out.push({ at: at.getTime(), title: `⏰ ${a.label || 'Alarm'}`, body: `Alarm for ${a.time}` });
        from = new Date(at.getTime() + 1000);
      }
    }
    for (const t of state.lab.timers) if (!boxHas(t.id) && t.endsAt && !t.done && t.endsAt < until) out.push({ at: t.endsAt, title: `${t.name} done`, body: 'Lab timer' });
    return out.sort((a, b) => a.at - b.at).slice(0, 500);
  }
  // after a save, the list is handed over (at most once every two seconds)
  function lockAfterSave() {
    if (!lockUI.st || !lockUI.st.enabled || !api || !api.lockReminders) return;
    clearTimeout(lockUI.plain);
    lockUI.plain = setTimeout(() => { lockUI.plain = 0; api.lockReminders(lockPlainList()).catch((e) => console.warn('lock reminders', e)); }, LOCK_PLAIN_DELAY_MS);
  }
  async function lockNowAction() {
    if (PANE) return paneAsk('lockNowAction');
    if (boxUI.open.size && !(lockUI.st && lockUI.st.enabled)) return boxShutAll().then(() => toast('Locked.')).catch((e) => toast(`Could not lock: ${String(e && e.message || e)}`)); // only what has a lock of its own
    if (!lockUI.st || !lockUI.st.enabled || !api) return toast('Turn on the workspace lock in Settings › Privacy first.');
    if (lockUI.busy) return;
    lockUI.busy = true;
    try {
      await ofEnd(); // open documents are saved and put away while the key is still there
      await flushSave();
      if (api.lockReminders) await api.lockReminders(lockPlainList());
      await api.lockNow(); // Rust forgets the key and reloads this page into the lock screen
    } catch (e) { toast(`Could not lock: ${String(e && e.message || e)}`); }
    lockUI.busy = false;
  }
  function wireLock() {
    const seen = () => { lockUI.last = Date.now(); };
    for (const ev of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, seen, { capture: true, passive: true });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && (e.key === 'L' || e.key === 'l')) { e.preventDefault(); lockNowAction(); }
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && lockUI.st && lockUI.st.enabled && state.settings.lockOnHide) lockNowAction(); });
    clearInterval(lockUI.idle);
    lockUI.idle = setInterval(() => {
      const mins = Number(state.settings.lockIdle) || 0;
      if (mins && lockUI.st && lockUI.st.enabled && Date.now() - lockUI.last > mins * 60000) lockNowAction();
    }, LOCK_IDLE_CHECK_MS);
    if (lockUI.st && lockUI.st.enabled) lockAfterSave();
  }

  // ----- Settings › Privacy -----
  function lockDialog(title, build) {
    const over = el('div', 'overlay');
    const box = el('form', 'modal small lock-dlg');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    box.autocomplete = 'off';
    const close = () => over.remove();
    over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
    box.append(el('h2', null, title));
    build(box, close);
    over.append(box);
    document.body.append(over);
    const first = box.querySelector('input');
    if (first) first.focus();
    return over;
  }
  const pwField = (ph) => { const i = secretInput('password', ph); i.autocomplete = 'new-password'; return i; };
  function lockTurnOn() {
    lockDialog('Lock this workspace', (box, close) => {
      const p1 = pwField('Password (8 or more characters)'), p2 = pwField('Password again');
      const msg = el('p', 'lock-msg'); msg.setAttribute('aria-live', 'polite');
      const foot = el('div', 'modal-foot');
      const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button'; cancel.onclick = close;
      const go = el('button', 'btn primary', 'Turn on the lock'); go.type = 'submit';
      foot.append(el('div', 'spacer'), cancel, go);
      box.append(el('p', null, 'Your events, tasks, notes, boards, Lab notebook and settings, your backups and the text Helium keeps from Library files are encrypted on this computer. Helium asks for the password each time it starts.'),
        el('p', 'set-hint', 'So reminders can still go off while Helium is locked, the times and titles of the next 14 days of reminders stay readable, except those of something with a lock of its own. Library files, pictures, videos and music are encrypted in the background.'),
        p1, p2, msg, foot);
      box.onsubmit = async (e) => {
        e.preventDefault();
        if (p1.value !== p2.value) { msg.textContent = 'The two passwords are not the same.'; return; }
        if (p1.value.length < 8) { msg.textContent = 'Use at least 8 characters.'; return; }
        go.disabled = true; msg.textContent = 'Encrypting…';
        try {
          await flushSave(); await boxSealAll();
          const rec = await api.lockSetup(p1.value, dataDoc());
          box.replaceChildren(lockShowRecovery(rec, 'The lock is on. Helium restarts now to finish.', () => api.lockRestart()));
        } catch (err) { msg.textContent = String(err && err.message || err); go.disabled = false; }
      };
    });
  }
  function lockChangePassword() {
    lockDialog('Change the workspace password', (box, close) => {
      const old = pwField('Current password'), p1 = pwField('New password (8 or more characters)'), p2 = pwField('New password again');
      old.autocomplete = 'current-password';
      const msg = el('p', 'lock-msg'); msg.setAttribute('aria-live', 'polite');
      const foot = el('div', 'modal-foot');
      const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button'; cancel.onclick = close;
      const go = el('button', 'btn primary', 'Change'); go.type = 'submit';
      foot.append(el('div', 'spacer'), cancel, go);
      box.append(old, p1, p2, msg, foot);
      box.onsubmit = async (e) => {
        e.preventDefault();
        if (p1.value !== p2.value) { msg.textContent = 'The two new passwords are not the same.'; return; }
        go.disabled = true; msg.textContent = 'Changing…';
        try {
          const rec = await api.lockChange(old.value, p1.value);
          lockUI.hello = undefined; // a new password takes Windows Hello off: ask again
          if (!rec) { msg.textContent = 'The current password is not right.'; go.disabled = false; return; }
          box.replaceChildren(lockShowRecovery(rec, 'Your password is changed, and so is your recovery key: the old one no longer works.', close));
        } catch (err) { msg.textContent = String(err && err.message || err); go.disabled = false; }
      };
    });
  }
  function lockTurnOff() {
    lockDialog('Turn off the workspace lock', (box, close) => {
      const pw = pwField('Password'); pw.autocomplete = 'current-password';
      const msg = el('p', 'lock-msg'); msg.setAttribute('aria-live', 'polite');
      const foot = el('div', 'modal-foot');
      const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button'; cancel.onclick = close;
      const go = el('button', 'btn danger', 'Turn off'); go.type = 'submit';
      foot.append(el('div', 'spacer'), cancel, go);
      box.append(el('p', null, 'Everything is decrypted and stored readable again. Locked notes stay locked until you unlock each one. Helium restarts afterwards.'), pw, msg, foot);
      box.onsubmit = async (e) => {
        e.preventDefault();
        go.disabled = true; msg.textContent = 'Decrypting…';
        try {
          await flushSave(); await boxSealAll();
          if (!(await api.lockDisable(pw.value, dataDoc()))) { msg.textContent = 'That password is not right.'; go.disabled = false; return; }
          api.lockRestart();
        } catch (err) { msg.textContent = String(err && err.message || err); go.disabled = false; }
      };
    });
  }
  function lockSettingsRows() {
    if (!api || !api.lockStatus) return [{ label: 'Workspace lock', hint: 'Needs the desktop app.' }];
    if (!lockUI.st || !lockUI.st.enabled) {
      return [{ label: 'Lock this workspace', hint: 'Off. Encrypts your data, Library files, pictures, videos and music on this computer and asks for a password when Helium starts. Reminders still go off while locked', button: 'Turn on…', action: lockTurnOn }];
    }
    return [
      { label: 'Workspace lock', hint: `On: your data, Library files, pictures, videos and music are encrypted on this computer${lockUI.files && lockUI.files.total && lockUI.files.done < lockUI.files.total ? ` (encrypting files: ${lockUI.files.done} of ${lockUI.files.total})` : ''}. A full export (Settings › Backup) holds them as they are on disk, encrypted.`, button: 'Lock now', action: lockNowAction },
      { key: 'lockIdle', label: 'Lock after', hint: 'No typing or clicking in Helium for this long', options: [[0, 'Never'], [5, '5 minutes'], [10, '10 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour']] },
      { key: 'lockOnHide', label: 'Lock when the window is minimised or hidden', type: 'toggle' },
      { label: 'Lock hotkey', hint: 'Ctrl + Shift + L locks Helium at once' },
      lockHelloRow(),
      { label: 'Password', button: 'Change…', action: lockChangePassword },
      { label: 'Turn off the lock', hint: 'Decrypts everything again', button: 'Turn off…', action: lockTurnOff },
    ];
  }

  // ----- locked notes (Lab notebook entries and Life Notes) -----
  // A locked item keeps its title readable; its text is sealed with the workspace key (`enc`) and
  // is left out of search. Opening one asks for the password and holds the text only in memory.
  const lockedOpen = (id) => lockUI.open.has(id);
  const lockedText = (id) => lockUI.open.get(id) || '';
  async function lockAskPassword(why) {
    return new Promise((resolve) => {
      lockDialog(why, (box, close) => {
        const pw = pwField('Workspace password'); pw.autocomplete = 'current-password';
        const msg = el('p', 'lock-msg'); msg.setAttribute('aria-live', 'polite');
        const foot = el('div', 'modal-foot');
        const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button'; cancel.onclick = () => { close(); resolve(false); };
        const go = el('button', 'btn primary', 'OK'); go.type = 'submit';
        foot.append(el('div', 'spacer'), cancel, go);
        box.append(pw, msg, foot);
        box.onsubmit = async (e) => {
          e.preventDefault();
          go.disabled = true;
          try { if (await api.lockCheck(pw.value)) { close(); resolve(true); return; } msg.textContent = 'That password is not right.'; } catch (err) { msg.textContent = String(err && err.message || err); }
          go.disabled = false;
        };
      });
    });
  }
  // `field`: where the item keeps its text ('body' for notebook entries, 'html' for Life Notes)
  async function toggleLocked(item, after, field = 'body') {
    if (!lockUI.st || !lockUI.st.enabled) return toast('Locking a note uses your workspace password. Turn on the workspace lock in Settings › Privacy first.', { label: 'Settings', fn: () => setMode('settings') });
    try {
      if (!item.locked) {
        item.enc = await api.lockSealText(String(item[field] || ''));
        item[field] = '';
        item.locked = true;
        lockUI.open.delete(item.id);
        save(); toast('Locked. Its title stays visible; the text needs your password.');
      } else {
        if (!lockedOpen(item.id) && !(await lockAskPassword('Unlock this note'))) return;
        item[field] = lockedOpen(item.id) ? lockedText(item.id) : await api.lockOpenText(item.enc || '');
        delete item.enc;
        item.locked = false;
        lockUI.open.delete(item.id);
        save(); toast('Unlocked.');
      }
    } catch (e) { toast(String(e && e.message || e)); }
    if (after) after();
  }
  // what a locked item shows until it is opened
  function lockedNotice(item, after) {
    const b = el('button', 'btn primary', 'Open with password');
    b.onclick = async () => {
      if (!(await lockAskPassword('Open a locked note'))) return;
      try { lockUI.open.set(item.id, await api.lockOpenText(item.enc || '')); } catch (e) { return toast(String(e && e.message || e)); }
      if (after) after();
    };
    return [el('p', 'lab-locked', '🔒 This note is locked. Its text is encrypted and left out of search.'), b];
  }
  // an edit to an open locked item: sealed again a moment later
  const lockedSeal = new Map();
  function lockedEdit(item, text) {
    lockUI.open.set(item.id, text);
    clearTimeout(lockedSeal.get(item.id));
    lockedSeal.set(item.id, setTimeout(async () => {
      lockedSeal.delete(item.id);
      try { item.enc = await api.lockSealText(text); item.updated = Date.now(); save(); } catch (e) { toast(`Could not save the locked note: ${String(e && e.message || e)}`); }
    }, 600));
  }
  window.heliumDiagnostics.lock = () => ({ st: lockUI.st, open: [...lockUI.open.keys()], plain: lockPlainList().length });
  // for the scripted tests: the steps the Settings dialogs take, without the dialogs or a restart
  window.heliumDiagnostics.lockTest = {
    addEvent: (title) => { const at = new Date(Date.now() + 3 * 3600e3); const ev = { id: 'lock-test', title, start: Remind.fmtLocal(at), end: Remind.fmtLocal(new Date(at.getTime() + 3600e3)), allDay: false, reminder: 10, color: '' }; state.events.push(ev); save(); return ev.id; },
    rename: (id, title) => { const ev = state.events.find((e) => e.id === id); if (ev) { ev.title = title; save(); } },
    remove: (id) => { state.events = state.events.filter((e) => e.id !== id); state.lab.notebook = state.lab.notebook.filter((n) => n.id !== id); save(); },
    setup: async (pw) => { await flushSave(); const rec = await api.lockSetup(pw, dataDoc()); lockUI.st = await api.lockStatus(); return rec; },
    disable: async (pw) => { await flushSave(); const ok = await api.lockDisable(pw, dataDoc()); lockUI.st = await api.lockStatus(); return ok; },
    flush: async () => { await flushSave(); if (api.lockReminders) await api.lockReminders(lockPlainList()); },
    lockNote: async (text) => { const n = labNoteNew(text); n.title = 'Locked one'; await toggleLocked(n, null); await flushSave(); return { id: n.id, locked: n.locked, body: n.body, enc: n.enc || '' }; },
    // the lock screen with Windows Hello on: is it offered, and does it open (without the reload)?
    helloScreen: async () => {
      const card = el('form', 'lock-card'); const pw = el('input'); const go = el('button'); const msg = el('p');
      card.append(pw, go, msg);
      let opened = false;
      await lockHelloOffer(card, pw, go, msg, () => { opened = true; });
      for (let i = 0; i < 40 && !opened; i++) await new Promise((r) => setTimeout(r, 100));
      return { offered: !!card.querySelector('#lock-hello'), opened, msg: msg.textContent };
    },
    screen: () => { lockScreen([{ at: Date.now() + 60000, title: 'x' }]); const ok = !!document.querySelector('.lock-screen input[type=password]') && document.body.classList.contains('is-locked'); document.querySelector('.lock-screen').remove(); document.body.classList.remove('is-locked'); return ok; },
  };
