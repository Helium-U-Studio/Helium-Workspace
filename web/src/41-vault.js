  // ---------- Library › Vault: files encrypted on this computer (vault.rs, docs/VAULT.md) ----------
  // The files lie in a folder the user chose, one `.hwvault` file each (3.4). Writing inside the
  // vault, the folder's settings and files opened from Explorer are in 41b-vault-edit.js.
  // The page never holds a key or keeps a password: password boxes are emptied as soon as their
  // value is sent. Decrypted bytes live only while a file is shown, and go when it is closed, when
  // the tab or mode changes, and when the vault locks (by hand, by the idle timer, or on exit).

  const VAULT_IDLE_CHOICES = [[1, '1 minute'], [5, '5 minutes'], [10, '10 minutes'], [30, '30 minutes'], [60, '1 hour'], [240, '4 hours'], [0, 'Never']];
  const VAULT_IDLE_DEFAULT = 10;
  const VAULT_TEXT_MAX = 4 << 20; // text shown, in bytes
  const VAULT_KIND = { pdf: 'PDF', image: 'Picture', text: 'Text', doc: 'Document', other: 'File' };
  // st: the last vault_status; form: 'recover' | 'change' | null; view: { id, name, kind, url? }
  // pick: { kind 'lock' | 'unlock', names, i } after Lock / Unlock a file; done: its result
  const vaultUI = { st: null, loading: false, busy: '', err: '', form: null, recovery: null, view: null, pick: null, done: null, originals: null, programs: [], moved: null, waiting: [] };

  const vaultIdle = () => (Number.isInteger(state.settings.vaultIdle) ? state.settings.vaultIdle : VAULT_IDLE_DEFAULT);

  // Lets go of whatever file is being shown: its PDF document, its picture's address
  function vaultClear() {
    const v = vaultUI.view;
    vaultUI.view = null;
    if (!v) return;
    vaultEditEnd(v); // what was just typed is saved, encrypted, before it goes
    if (pdfNow && pdfNow.id === 'vault:' + v.id) pdfClose();
    if (v.url) URL.revokeObjectURL(v.url);
  }
  async function vaultRefresh() {
    if (!api || !api.vaultStatus) return;
    vaultUI.loading = true;
    try { vaultUI.st = await api.vaultStatus(); vaultUI.err = ''; } catch (e) { vaultUI.st = { exists: true, open: false, broken: String(e) }; }
    vaultUI.loading = false;
  }
  // Runs a vault call with the page showing `label` meanwhile, then `after(result)` (when there is
  // one), then draws the page once; errors appear on the page
  async function vaultDo(label, fn, after) {
    if (vaultUI.busy) return null;
    vaultUI.busy = label; vaultUI.err = '';
    if (libUI.tab === 'vault') renderLibrary();
    try {
      const r = await fn();
      if (after && r != null) await after(r);
      return r;
    } catch (e) { vaultUI.err = String(e); return null; } finally {
      vaultUI.busy = '';
      if (libUI.tab === 'vault') renderLibrary();
    }
  }
  function vaultLocked(byTimer, unsaved) {
    vaultClear();
    vaultUI.st = vaultUI.st ? { ...vaultUI.st, exists: true, open: false, files: undefined, bad: undefined } : null;
    vaultUI.form = null; vaultUI.originals = null; vaultUI.programs = []; vaultUI.moved = null;
    if (state.mode === 'library' && libUI.tab === 'vault') renderLibrary();
    if (unsaved && unsaved.length) return toast(`Changes made in another program could not be kept for: ${unsaved.join(', ')}. Its copy is still open there: unlock the vault again to try once more.`);
    if (byTimer) toast(`The vault locked itself after ${vaultIdle() === 1 ? 'a minute' : `${vaultIdle()} minutes`} unused.`);
  }

  function pwBox(placeholder, id, fresh) {
    const i = secretInput('password', placeholder, 'plain-input vault-pw');
    i.id = id; i.maxLength = 1024;
    i.autocomplete = fresh ? 'new-password' : 'current-password';
    i.setAttribute('aria-label', placeholder);
    return i;
  }
  // a rough guide while typing a new password, never a rule beyond the 8-character minimum
  function pwStrength(p) {
    if (p.length < 8) return ['weak', `${8 - p.length} more character${p.length === 7 ? '' : 's'} needed`];
    const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
    const words = p.trim().split(/\s+/).length;
    if (p.length >= 16 || (words >= 4 && p.length >= 14)) return ['good', 'Strong'];
    if (p.length >= 12 && (kinds >= 2 || words >= 3)) return ['ok', 'Good'];
    return ['weak', 'Weak: longer is stronger (a few unusual words work well)'];
  }
  function pwPair(onEnter) {
    const a = pwBox('New password', 'vault-pw1', true);
    const b = pwBox('The same again', 'vault-pw2', true);
    const meter = el('div', 'vault-meter set-hint');
    meter.setAttribute('aria-live', 'polite');
    a.oninput = () => { const [c, t] = a.value ? pwStrength(a.value) : ['', '']; meter.className = 'vault-meter set-hint ' + c; meter.textContent = t; };
    b.onkeydown = (e) => { if (e.key === 'Enter') onEnter(); };
    const check = () => (a.value.length < 8 ? 'Use at least 8 characters.' : a.value !== b.value ? 'The two passwords are not the same.' : '');
    const clear = () => { a.value = ''; b.value = ''; meter.textContent = ''; };
    return { boxes: [a, b, meter], value: () => a.value, check, clear };
  }
  function vaultErr(box) {
    if (!vaultUI.err) return;
    const e = el('div', 'vault-err', vaultUI.err);
    e.setAttribute('role', 'alert');
    box.append(e);
  }
  function vaultCard(title, ...kids) {
    const c = el('div', 'vault-card');
    c.append(el('h2', 'vault-h', title), ...kids.filter(Boolean));
    return c;
  }

  function vaultSide(side) {
    side.append(el('h3', 'lib-h', 'Vault'));
    const st = vaultUI.st;
    const line = el('div', 'set-hint vault-state', !st ? '…' : st.open ? `Unlocked · ${plural(st.files.length, 'file')}` : st.exists ? 'Locked' : 'Not made yet');
    side.append(line);
    if (st && st.open) {
      const lock = el('button', 'btn ghost lib-side-btn', 'Lock now');
      lock.id = 'vault-lock';
      lock.onclick = async () => { await vaultFlush(); const unsaved = await api.vaultLock(); vaultLocked(false, unsaved); };
      const change = el('button', 'btn ghost lib-side-btn', 'Change the password…');
      change.onclick = () => { vaultClear(); vaultUI.form = 'change'; vaultUI.err = ''; renderLibrary(); };
      side.append(lock, change, ...vaultFolderSide(st));
    }
    side.append(el('h3', 'lib-h', 'Single files'));
    const lf = el('button', 'btn ghost lib-side-btn', 'Lock a file…');
    lf.id = 'vault-lockfile';
    lf.onclick = () => vaultPick('lock');
    const uf = el('button', 'btn ghost lib-side-btn', 'Unlock a file…');
    uf.id = 'vault-unlockfile';
    uf.onclick = () => vaultPick('unlock');
    side.append(lf, uf, el('p', 'set-hint', 'A locked file (.hwlock) can be kept anywhere, even on a USB stick or in the cloud. Only Helium Workspace opens it, with its password.'));
    side.append(el('h3', 'lib-h', 'Lock by itself after'));
    const idle = el('select', 'lib-sort');
    idle.id = 'vault-idle';
    idle.setAttribute('aria-label', 'Lock the vault by itself after');
    for (const [m, n] of VAULT_IDLE_CHOICES) idle.append(new Option(n, String(m)));
    idle.value = String(vaultIdle());
    idle.onchange = () => { state.settings.vaultIdle = Number(idle.value); save(); api.vaultSetIdle(vaultIdle()).catch(() => {}); };
    side.append(idle, el('p', 'set-hint', 'It also locks when you close the app. Everything stays on this computer.'));
  }

  async function vaultPick(kind) {
    if (!api) return;
    vaultUI.done = null; vaultUI.err = '';
    const names = await api.vaultPick(kind).catch((e) => { toast('Could not pick: ' + e); return []; });
    if (!names.length) return;
    vaultClear();
    vaultUI.pick = { kind, names, i: 0 };
    renderLibrary();
  }

  function renderVault() {
    const box = el('div', 'vault');
    box.setAttribute('aria-busy', vaultUI.busy ? 'true' : 'false');
    if (!api || !api.vaultStatus) { box.append(el('p', 'set-hint', 'The vault needs the desktop app.')); return box; }
    if (!vaultUI.st) {
      box.append(el('p', 'set-hint', 'Opening…'));
      if (!vaultUI.loading) vaultRefresh().then(() => { if (libUI.tab === 'vault') renderLibrary(); });
      return box;
    }
    if (vaultUI.busy) box.append(el('div', 'vault-busy set-hint', vaultUI.busy));
    if (vaultUI.pick) return vaultPickPanel(box);
    if (vaultUI.recovery) return vaultRecoveryShown(box);
    const st = vaultUI.st;
    if (st.broken) { box.append(vaultCard('The vault can’t be opened', el('p', '', st.broken))); return box; }
    if (!st.exists && !st.adopt) return vaultCreateForm(box);
    if (!st.open) return vaultUI.form === 'recover' ? vaultRecoverForm(box) : vaultUnlockForm(box);
    if (vaultUI.form === 'change') return vaultChangeForm(box);
    if (vaultUI.view) return vaultViewer(box);
    return vaultList(box);
  }

  function vaultCreateForm(box) {
    const pw = pwPair(() => go.click());
    const go = el('button', 'btn primary', 'Make the vault');
    go.id = 'vault-create';
    go.disabled = !!vaultUI.busy;
    go.onclick = async () => {
      const bad = pw.check();
      if (bad) { vaultUI.err = bad; return renderLibrary(); }
      const password = pw.value();
      pw.clear();
      await vaultDo('Making the vault…', () => api.vaultCreate(password), async (code) => { vaultUI.recovery = code; await vaultRefresh(); });
    };
    const why = el('div', 'vault-why');
    why.append(
      el('p', '', 'Files you put in the vault are encrypted on this computer (AES-256). Without the password nobody can read them, not even with the app.'),
      el('p', 'vault-warn', 'If you forget the password and lose the recovery key, the files cannot be recovered by anyone. You’ll get the recovery key next: write it down.'));
    const card = vaultCard('Make a vault', why, vaultPlace('The vault is a folder you can see. Files in it end in .hwvault: anyone can see that they are there, and nobody can open them without the password.'), ...pw.boxes, go);
    vaultErr(card);
    box.append(card);
    requestAnimationFrame(() => { const a = $('#vault-pw1'); if (a) a.focus(); });
    return box;
  }

  function vaultRecoveryShown(box) {
    const code = el('div', 'vault-code', pvText(vaultUI.recovery, 'secret')); // never drawn while Private is on
    code.id = 'vault-recovery';
    code.setAttribute('aria-label', 'Recovery key');
    const copy = el('button', 'btn ghost', 'Copy');
    copy.onclick = () => api.copyText(vaultUI.recovery).then(() => toast('Recovery key copied. Paste it somewhere safe, then clear your clipboard.')).catch(() => toast('Could not copy.'));
    const tick = el('input'); tick.type = 'checkbox'; tick.id = 'vault-wrote';
    const lab = el('label', 'vault-tick'); lab.append(tick, document.createTextNode(' I’ve written it down somewhere safe'));
    const go = el('button', 'btn primary', 'Continue');
    go.id = 'vault-continue';
    go.disabled = true;
    tick.onchange = () => { go.disabled = !tick.checked; };
    go.onclick = () => { vaultUI.recovery = null; renderLibrary(); };
    box.append(vaultCard('Your recovery key',
      el('p', '', 'This opens the vault if you forget the password. It is shown only now. Keep it away from this computer, on paper or in a password manager.'),
      code, copy, lab, go));
    return box;
  }

  function vaultUnlockForm(box) {
    const pw = pwBox('Vault password', 'vault-pw', false);
    const go = el('button', 'btn primary', 'Unlock');
    go.id = 'vault-unlock';
    go.disabled = !!vaultUI.busy;
    const run = async () => {
      if (!pw.value) return;
      const password = pw.value;
      pw.value = '';
      const old = vaultUI.st.old;
      await vaultDo(old ? 'Moving your files to the vault folder and checking each one…' : 'Unlocking…', () => api.vaultUnlock(password), vaultOpened);
    };
    go.onclick = run;
    pw.onkeydown = (e) => { if (e.key === 'Enter') run(); };
    const forgot = el('button', 'btn link', 'Forgot it? Use the recovery key');
    forgot.id = 'vault-forgot';
    forgot.onclick = () => { vaultUI.form = 'recover'; vaultUI.err = ''; renderLibrary(); };
    const st = vaultUI.st, wait = vaultUI.waiting;
    const card = vaultCard(...[wait.length ? `Unlock to open ${wait.length === 1 ? `“${wait[0].replace(/\.hwvault$/i, '')}”` : `${wait.length} files`}` : st.adopt ? 'This folder holds a vault' : 'The vault is locked',
      st.old ? vaultPlace('New in 3.4: the vault is a folder you can see. When you unlock it now, your files move there, still encrypted, and each one is checked. The old ones are kept until you delete them.') : null,
      st.adopt ? vaultPlace('Type its password to use it on this computer.') : null, pw, go, forgot].filter(Boolean));
    vaultErr(card);
    box.append(card);
    requestAnimationFrame(() => { const a = $('#vault-pw'); if (a && !vaultUI.busy) a.focus(); });
    return box;
  }

  function vaultRecoverForm(box) {
    const code = secretInput('recovery', 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX', 'plain-input vault-codein');
    code.id = 'vault-codein'; code.maxLength = 64;
    code.setAttribute('aria-label', 'Recovery key');
    const pw = pwPair(() => go.click());
    const go = el('button', 'btn primary', 'Unlock and set the password');
    go.id = 'vault-recover';
    go.disabled = !!vaultUI.busy;
    go.onclick = async () => {
      const bad = !code.value.trim() ? 'Type the recovery key.' : pw.check();
      if (bad) { vaultUI.err = bad; return renderLibrary(); }
      const [c, password] = [code.value, pw.value()];
      code.value = ''; pw.clear();
      await vaultDo('Unlocking…', () => api.vaultRecover(c, password), async (r) => { vaultUI.form = null; await vaultOpened(r); toast('Unlocked. The vault now has the new password; the recovery key still works.'); });
    };
    const back = el('button', 'btn ghost', 'Back');
    back.onclick = () => { vaultUI.form = null; vaultUI.err = ''; renderLibrary(); };
    const card = vaultCard('Use the recovery key', el('p', 'set-hint', 'Capitals, dashes and spaces don’t matter.'), code, ...pw.boxes, go, back);
    vaultErr(card);
    box.append(card);
    return box;
  }

  function vaultChangeForm(box) {
    const old = pwBox('Current password', 'vault-old', false);
    const pw = pwPair(() => go.click());
    const go = el('button', 'btn primary', 'Change the password');
    go.id = 'vault-change';
    go.disabled = !!vaultUI.busy;
    go.onclick = async () => {
      const bad = !old.value ? 'Type the current password.' : pw.check();
      if (bad) { vaultUI.err = bad; return renderLibrary(); }
      const [o, password] = [old.value, pw.value()];
      old.value = ''; pw.clear();
      await vaultDo('Changing the password…', () => api.vaultChangePassword(o, password).then(() => true), () => { vaultUI.form = null; toast('Password changed. Your recovery key still works.'); });
    };
    const back = el('button', 'btn ghost', 'Cancel');
    back.onclick = () => { vaultUI.form = null; vaultUI.err = ''; renderLibrary(); };
    const card = vaultCard('Change the vault password', old, ...pw.boxes, go, back);
    vaultErr(card);
    box.append(card);
    return box;
  }

  function vaultAddResult(r) {
    if (!r) return;
    vaultUI.st.files = r.files;
    if (r.failed.length) vaultUI.err = r.failed.map((f) => `${f.name}: ${f.error}`).join('\n');
    vaultUI.originals = r.originals && r.originals.length ? r.originals : null;
    vaultUI.programs = r.programs || [];
    if (r.added.length) toast(`${plural(r.added.length, 'file')} encrypted into the vault and checked.`);
  }

  function vaultList(box) {
    const st = vaultUI.st;
    const bar = el('div', 'vault-bar');
    const add = el('button', 'btn primary', 'Add files…');
    add.id = 'vault-add';
    add.disabled = !!vaultUI.busy;
    add.onclick = () => vaultDo('Encrypting…', () => api.vaultAdd(), vaultAddResult);
    const txt = el('button', 'btn', 'New text file');
    txt.id = 'vault-newtext'; txt.disabled = !!vaultUI.busy || !st.found;
    txt.onclick = () => vaultNew('text');
    const doc = el('button', 'btn', 'New document');
    doc.id = 'vault-newdoc'; doc.disabled = txt.disabled;
    doc.onclick = () => vaultNew('doc');
    bar.append(add, txt, doc, el('span', 'set-hint', `${plural(st.files.length, 'file')} · ${fmtSize(st.files.reduce((n, f) => n + f.size, 0))}`));
    box.append(bar);
    vaultErr(box);
    box.append(...vaultNotices(st));
    if (!st.files.length) { box.append(el('p', 'set-hint vault-empty', 'Nothing here yet. Add files, write something new, or move a Library item in with right-click › Move to the vault.')); return box; }
    const list = el('div', 'vault-list');
    list.setAttribute('role', 'list');
    for (const f of st.files) {
      const row = el('div', 'vault-row');
      row.setAttribute('role', 'listitem');
      row.dataset.vault = f.id;
      const name = el('button', 'vault-name', f.name);
      name.title = f.kind === 'other' ? 'Open in its usual program' : 'Show it here';
      name.onclick = () => vaultShow(f);
      const info = el('span', 'set-hint', `${VAULT_KIND[f.kind] || 'File'} · ${fmtSize(f.size)} · ${f.modified > f.added + 60000 ? 'changed' : 'added'} ${new Date(f.modified > f.added + 60000 ? f.modified : f.added).toLocaleDateString()}${f.in ? ` · in ${f.in}` : ''}`);
      const more = el('button', 'btn ghost wg-mini', '⋯');
      more.setAttribute('aria-label', `More for ${f.name}`);
      more.onclick = (e) => { const r = more.getBoundingClientRect(); vaultMenu(f, r.left, r.bottom); e.stopPropagation(); };
      row.oncontextmenu = (e) => { e.preventDefault(); vaultMenu(f, e.clientX, e.clientY); };
      row.append(name, info, more);
      list.append(row);
    }
    box.append(list);
    return box;
  }

  function vaultMenu(f, x, y) {
    showMenu(x, y, [
      f.kind !== 'other' && { label: ['text', 'doc'].includes(f.kind) ? 'Open it here' : 'Show it here', fn: () => vaultShow(f) },
      f.kind !== 'doc' && { label: 'Open in its usual program…', fn: () => vaultOpenOutside(f) },
      { label: 'Save a copy (not encrypted)…', fn: () => vaultSaveCopy(f) },
      { label: api && api.platform === 'darwin' ? 'Show in Finder' : 'Show in the folder', fn: () => api.vaultShow(f.id).catch((e) => toast(String(e && e.message || e))) },
      { label: 'Rename…', fn: () => askName({ heading: 'Rename', name: f.kind === 'doc' ? f.name.replace(/\.hdoc$/, '') : f.name, maxLength: 240, onSave: (n) => vaultDo('Renaming…', () => api.vaultRename(f.id, f.kind === 'doc' ? `${n}.hdoc` : n), (r) => { vaultUI.st.files = r; }) }) },
      null,
      { label: 'Delete from the vault…', danger: true, fn: () => askConfirm(`Delete “${f.name}” from the vault? This can’t be undone: the encrypted copy is gone for good.`, 'Delete', async () => {
        await vaultDo('Deleting…', () => api.vaultDelete(f.id), (r) => { vaultUI.st.files = r; toast('Deleted from the vault.'); });
      }) },
    ].filter((m) => m !== false));
  }
  function vaultOpenOutside(f) {
    askConfirm(`To open “${f.name}” in another program, a decrypted copy is put in a private temporary folder. What you save there comes back into the vault, encrypted. Close it in the other program before the vault locks: the copy is deleted then. That program may still list it in its recent files.`, 'Open it', () => {
      vaultDo('Opening…', () => api.vaultOpen(f.id));
    });
  }
  async function vaultSaveCopy(f) {
    await vaultDo('Saving a copy…', () => api.vaultExport(f.id, f.kind === 'doc' ? f.name.replace(/\.hdoc$/, '.html') : f.name), (path) => toast('Saved a copy (not encrypted): ' + path));
  }

  async function vaultShow(f) {
    if (f.kind === 'other') return vaultOpenOutside(f);
    if (f.size > 300 * 1048576) { vaultUI.err = 'This file is too big to show here (over 300 MB). Use “Save a copy…” or “Open in its usual program…”.'; return renderLibrary(); }
    let buf = null;
    await vaultDo('Decrypting…', () => api.vaultRead(f.id), (b) => { buf = b; });
    if (!buf) return;
    vaultClear();
    const bytes = new Uint8Array(buf);
    const v = { id: f.id, name: f.name, kind: f.kind, bytes: null, url: null, text: null };
    if (f.kind === 'text' || f.kind === 'doc') return vaultEdit(f, bytes);
    if (f.kind === 'image') v.url = URL.createObjectURL(new Blob([bytes]));
    else v.bytes = bytes; // handed to pdf.js, which takes it over
    vaultUI.view = v;
    renderLibrary();
  }

  function vaultViewer(box) {
    const v = vaultUI.view;
    if (v.kind === 'text' || v.kind === 'doc') return vaultEditor(box);
    const head = el('div', 'lib-reader-head');
    const back = el('button', 'btn ghost', '← Vault');
    back.id = 'vault-back';
    back.onclick = () => { vaultClear(); renderLibrary(); };
    const copy = el('button', 'btn ghost', 'Save a copy…');
    copy.onclick = () => vaultSaveCopy(v);
    head.append(back, el('div', 'lib-reader-title', v.name), el('span', 'set-hint', 'From the vault · not saved anywhere while shown'), copy);
    const body = el('div', 'lib-reader-body vault-view');
    box.classList.add('vault-viewing');
    box.append(head, body);
    if (v.kind === 'pdf') {
      // a vault PDF: no highlights and no text for search, so nothing of it is written anywhere
      const it = { id: 'vault:' + v.id, title: v.name, vault: true, highlights: [] };
      if (pdfNow && pdfNow.id === it.id) pdfOpen(pdfNow.it, body, null);
      else if (v.bytes) { const b = v.bytes; v.bytes = null; pdfOpen(it, body, b); }
    } else if (v.kind === 'image') {
      const img = el('img', 'vault-img');
      img.src = v.url; img.alt = v.name;
      body.append(img);
    }
    return box;
  }

  function vaultPickPanel(box) {
    const p = vaultUI.pick;
    const lock = p.kind === 'lock';
    const name = p.names[p.i];
    const card = vaultCard(lock ? `Lock “${name}”` : `Unlock “${name}”`);
    if (vaultUI.done) {
      const d = vaultUI.done;
      const show = el('button', 'btn ghost', 'Show in folder');
      show.id = 'vault-show';
      show.onclick = () => api.vaultShowFolder(d.shown).catch((e) => toast('Could not show it: ' + e));
      const next = el('button', 'btn primary', p.i + 1 < p.names.length ? `Next: ${p.names[p.i + 1]}` : 'Done');
      next.id = 'vault-next';
      next.onclick = () => { vaultUI.done = null; if (p.i + 1 < p.names.length) p.i++; else vaultUI.pick = null; renderLibrary(); };
      card.append(...[el('p', 'vault-ok', `${lock ? 'Locked' : 'Unlocked'}: ${d.name}`), el('p', 'set-hint', `In ${d.folder}`),
        lock && !(d.originals || []).length ? el('p', 'set-hint', d.gone ? 'The original is deleted.' : 'The original is still there, and anyone can read it.') : null, show, lock && (d.originals || []).length ? vaultDeleteOne(d) : null, next].filter(Boolean));
      box.append(card);
      return box;
    }
    const pw = lock ? pwPair(() => go.click()) : null;
    const one = lock ? null : pwBox('Its password', 'vault-filepw', false);
    const go = el('button', 'btn primary', lock ? 'Lock it' : 'Unlock it');
    go.id = 'vault-filego';
    go.disabled = !!vaultUI.busy;
    go.onclick = async () => {
      const bad = lock ? pw.check() : !one.value ? 'Type its password.' : '';
      if (bad) { vaultUI.err = bad; return renderLibrary(); }
      const password = lock ? pw.value() : one.value;
      if (lock) pw.clear(); else one.value = '';
      await vaultDo(lock ? 'Locking…' : 'Unlocking…', () => (lock ? api.vaultLockFile(p.i, password) : api.vaultUnlockFile(p.i, password)), (r) => { vaultUI.done = r; });
    };
    if (one) one.onkeydown = (e) => { if (e.key === 'Enter') go.click(); };
    const cancel = el('button', 'btn ghost', 'Cancel');
    cancel.onclick = () => { vaultUI.pick = null; vaultUI.err = ''; renderLibrary(); };
    card.append(el('p', 'set-hint', lock
      ? `Makes “${name}.hwlock” beside it. Only Helium Workspace opens it, with this password; there is no recovery key for a single file.`
      : 'Puts the file back beside the locked one, under its own name.'), ...(lock ? pw.boxes : [one]), go, cancel);
    if (p.names.length > 1) card.append(el('p', 'set-hint', `File ${p.i + 1} of ${p.names.length}`));
    vaultErr(card);
    box.append(card);
    requestAnimationFrame(() => { const a = $(lock ? '#vault-pw1' : '#vault-filepw'); if (a) a.focus(); });
    return box;
  }

  // Library › right-click › Move to the vault: encrypted and checked, then removed from the Library
  function moveToVault(it) {
    if (!api || !api.vaultAddLibrary || !it.file) return;
    if (!vaultUI.st || !vaultUI.st.open) {
      libUI.tab = 'vault'; libUI.open = null;
      renderLibrary();
      return toast(vaultUI.st && vaultUI.st.exists === false ? 'Make the vault first, then move the item in.' : 'Unlock the vault first, then move the item in.');
    }
    const ext = (it.file.match(/\.[A-Za-z0-9]{1,8}$/) || [''])[0];
    const name = it.title.toLowerCase().endsWith(ext.toLowerCase()) ? it.title : it.title + ext;
    askConfirm(`Move “${it.title}” into the vault? It is encrypted and checked, then removed from the Library (with its Library notes and highlights). If you added it from a file on your computer, that file is still where it was, and anyone can read it.`, 'Move to the vault', async () => {
      let r;
      try { r = await api.vaultAddLibrary(it.file, name); } catch (e) { return toast('Could not move it: ' + e); }
      if (!r || !r.added.length) return toast('Could not move it: ' + ((r && r.failed[0] && r.failed[0].error) || 'unknown error'));
      vaultUI.st.files = r.files;
      if (pdfNow && pdfNow.id === it.id) pdfClose();
      LIB().items = LIB().items.filter((x) => x !== it);
      libSel.delete(it.id);
      if (libUI.open === it.id) libUI.open = null;
      save();
      // straight away, not at the next start like an ordinary delete: no readable copy stays behind
      try { await api.libraryRemove(it.file); } catch (e) { console.error(e); }
      renderLibrary();
      toast(`Moved “${it.title}” into the vault.`);
    });
  }

  function wireVault() {
    if (!api || !api.vaultSetIdle) return;
    api.vaultSetIdle(vaultIdle()).catch(() => {});
    if (api.onVaultLocked) api.onVaultLocked((unsaved) => vaultLocked(true, unsaved));
    wireVaultEdit();
  }
