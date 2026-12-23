  // ---------- the vault's folder, and writing inside the vault (3.4) ----------
  // A text file or a document is changed here and saved encrypted: its words go from this page to
  // vault.rs and into a `.hwvault` file, and are never on the disk in between, not in the data file,
  // not in a backup and not in the search.
  //
  // Ownership: `vaultUI.view` of kind text or doc holds the words while they are shown, and one
  // timer that saves them. vaultEditEnd() saves what is left and lets go of both.
  const VAULT_SAVE_MS = 600; // typing is saved this long after the first unsaved letter, again and again
  const VAULT_DOC_STYLE = 'body{max-width:760px;margin:40px auto;padding:0 16px;font:16px/1.65 system-ui,sans-serif}img{max-width:100%}';

  // ----- a document is a web page of its own, so it opens anywhere once it is saved as .html -----
  function vaultDocWrap(title, html) {
    return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="generator" content="Helium Workspace"><title>${escH(title)}</title>\n<style>${VAULT_DOC_STYLE}</style></head>\n<body>\n${sanitize(html)}\n</body></html>\n`;
  }
  const vaultDocHtml = (text) => sanitize(new DOMParser().parseFromString(text, 'text/html').body.innerHTML);
  const vaultDocName = (name) => name.replace(/\.hdoc$/i, '');

  /** Opens a text file or document for changing. One that is not plain UTF-8, or too long, is only shown. */
  function vaultEdit(f, bytes) {
    const v = { id: f.id, name: f.name, kind: f.kind, text: '', readOnly: '', eol: '\n', bom: false, timer: 0, job: Promise.resolve(), dirty: false, state: 'saved', get: null, paint: null };
    try {
      if (bytes.length > VAULT_TEXT_MAX && f.kind === 'text') throw new Error('Too long to change here: the first 4 MB are shown. Use “Save a copy…” for all of it.');
      v.text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch (e) {
      v.readOnly = /Too long/.test(e.message) ? e.message : 'This file is not plain UTF-8 text, so it is only shown: saving it here could change it.';
      v.text = new TextDecoder('utf-8').decode(bytes.subarray(0, VAULT_TEXT_MAX));
    }
    // kept as they were, so opening and saving changes nothing else
    if (v.text.startsWith('\uFEFF')) { v.bom = true; v.text = v.text.slice(1); }
    if (v.kind === 'text' && /\r\n/.test(v.text) && !/[^\r]\n/.test(v.text)) v.eol = '\r\n';
    vaultUI.view = v;
    renderLibrary();
  }
  function vaultTouch(v) {
    v.dirty = true;
    vaultSaid(v, 'typing');
    if (!v.timer) v.timer = setTimeout(() => { v.timer = 0; vaultSaveNow(v); }, VAULT_SAVE_MS);
  }
  function vaultSaid(v, now, why) {
    v.state = now; v.why = why || '';
    if (v.paint) v.paint();
  }
  // one save after the other; the newest words win
  function vaultSaveNow(v) {
    clearTimeout(v.timer); v.timer = 0;
    if (!v.dirty || v.readOnly || !v.get) return v.job;
    v.dirty = false;
    const text = v.get();
    v.job = v.job.then(() => api.vaultSave(v.id, text)).then((r) => {
      const f = vaultUI.st && vaultUI.st.files && vaultUI.st.files.find((x) => x.id === v.id);
      if (f) { f.size = r.size; f.modified = r.modified; }
      if (!v.dirty) vaultSaid(v, 'saved');
    }).catch((e) => {
      v.dirty = true;
      vaultSaid(v, 'failed', String(e && e.message || e));
      if (vaultUI.view !== v) toast(`“${vaultDocName(v.name)}” could not be saved: ${v.why}`);
    });
    return v.job;
  }
  const vaultFlush = () => (vaultUI.view && vaultUI.view.get ? vaultSaveNow(vaultUI.view) : Promise.resolve());
  function vaultEditEnd(v) {
    if (!v.get) return;
    vaultSaveNow(v); // reads the words now; the rest may finish after the page has moved on
    v.get = null; v.paint = null;
  }

  function vaultEditor(box) {
    const v = vaultUI.view, doc = v.kind === 'doc';
    box.classList.add('vault-viewing');
    const wrap = el('div', 'lib-reader doc-editor vault-editor');
    const head = el('div', 'lib-bar');
    const back = el('button', 'btn ghost', '← Vault');
    back.id = 'vault-back';
    back.onclick = async () => { await vaultFlush(); if (vaultUI.view === v && v.state === 'failed') return; vaultClear(); vaultRefresh().then(() => renderLibrary()); };
    const title = el('div', 'lib-reader-title', vaultDocName(v.name));
    const said = el('span', 'set-hint vault-said'); said.id = 'vault-said'; said.setAttribute('role', 'status');
    const again = el('button', 'btn', 'Try again'); again.type = 'button'; again.hidden = true; again.onclick = () => { v.dirty = true; vaultSaveNow(v); };
    v.paint = () => { said.textContent = v.readOnly ? 'Shown only' : v.state === 'failed' ? `Not saved: ${v.why}` : v.state === 'typing' ? 'Saving…' : 'Saved, encrypted'; said.classList.toggle('vault-err', v.state === 'failed'); again.hidden = v.state !== 'failed'; };
    const copy = el('button', 'btn ghost', 'Save a copy…');
    copy.onclick = async () => { await vaultFlush(); vaultSaveCopy(v); };
    head.append(back, title, said, again, copy);
    wrap.append(head);
    if (v.readOnly) wrap.append(el('div', 'wx-offline', v.readOnly));
    const pane = el('div', 'lib-body');
    if (!doc) {
      const t = el('textarea', 'vault-edit');
      t.id = 'vault-edit'; t.value = v.text; t.readOnly = !!v.readOnly; t.spellcheck = !!state.settings.spellcheck && /\.(txt|md)$/i.test(v.name);
      t.placeholder = 'Start writing…'; t.setAttribute('aria-label', v.name);
      v.get = () => { v.text = t.value; return (v.bom ? '\uFEFF' : '') + (v.eol === '\r\n' ? t.value.replace(/\n/g, '\r\n') : t.value); };
      t.addEventListener('input', () => vaultTouch(v));
      t.addEventListener('keydown', (e) => { if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); document.execCommand('insertText', false, '\t'); } });
      pane.append(t);
      wrap.append(pane);
      requestAnimationFrame(() => { if (t.isConnected && !v.readOnly) t.focus(); });
    } else {
      const tools = el('div', 'rt-bar doc-tools'), body = el('div', 'lib-page doc-body');
      body.id = 'vault-doc';
      tools.append(...rtControls(() => body));
      const picker = el('input'); picker.type = 'file'; picker.accept = 'image/png,image/jpeg,image/gif,image/webp'; picker.multiple = true; picker.hidden = true;
      const pictures = async (files) => {
        for (const file of files) {
          if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) continue;
          if (body.innerHTML.length > DOC_MAX_CHARS) { toast('This document is full. Put more pictures in a new one.'); return; }
          try { rtApply(body, 'insertImage', await shrinkImage(file)); vaultTouch(v); } catch { toast('Could not add that picture.'); }
        }
      };
      picker.onchange = () => { pictures([...picker.files]); picker.value = ''; };
      const pic = el('button', 'rt-btn', 'Picture'); pic.type = 'button'; pic.title = 'Add a picture'; pic.onmousedown = (e) => e.preventDefault(); pic.onclick = () => picker.click();
      tools.append(pic);
      body.contentEditable = 'true'; body.dataset.placeholder = 'Start writing…'; body.setAttribute('aria-label', vaultDocName(v.name)); body.setAttribute('role', 'textbox'); body.setAttribute('aria-multiline', 'true');
      body.innerHTML = vaultDocHtml(v.text); // cleaned: a file is input from outside
      codeUpgrade(body);
      v.get = () => (v.text = vaultDocWrap(vaultDocName(v.name), body.innerHTML));
      body.addEventListener('input', () => vaultTouch(v));
      body.addEventListener('paste', (e) => { e.preventDefault(); const files = [...e.clipboardData.files]; if (files.length) return pictures(files); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); return undefined; });
      body.addEventListener('dragover', (e) => e.preventDefault());
      body.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); body.focus(); pictures([...e.dataTransfer.files]); });
      body.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (!a) return; e.preventDefault(); if (!(e.ctrlKey || e.metaKey)) return toast('Ctrl + click opens the link.'); const url = safeLink(a.getAttribute('href')); if (url && api) api.openExternal(url).catch(() => toast('Could not open the link.')); return undefined; });
      pane.append(body);
      wrap.append(tools, picker, pane);
      requestAnimationFrame(() => { if (body.isConnected) body.focus(); });
    }
    v.paint();
    box.append(wrap);
    return box;
  }

  function vaultNew(kind) {
    const doc = kind === 'doc';
    askName({ heading: doc ? 'New document in the vault' : 'New text file in the vault', name: '', placeholder: doc ? 'Diary' : 'Notes.txt', maxLength: 200, onSave: async (n) => {
      const name = doc ? `${n}.hdoc` : /\.[A-Za-z0-9]{1,8}$/.test(n) ? n : `${n}.txt`;
      let id = '';
      await vaultDo('Making it…', () => api.vaultNew(name, doc ? vaultDocWrap(n, '') : ''), (r) => { vaultUI.st.files = r.files; id = r.id; });
      const f = id && vaultUI.st.files.find((x) => x.id === id);
      if (f) vaultShow(f);
    } });
  }

  // ----- after the password: what moved, and what was double-clicked -----
  async function vaultOpened(r) {
    if (r && r.moved) vaultUI.moved = r.moved;
    await vaultRefresh();
    if (vaultUI.waiting.length) await vaultVisits();
  }
  async function vaultVisits() {
    vaultUI.waiting = [];
    const r = await api.vaultVisit().catch((e) => { vaultUI.err = String(e && e.message || e); return null; });
    if (!r) return;
    if (r.failed.length) vaultUI.err = r.failed.map((f) => `${f.name}: ${f.error}`).join('\n');
    // shown once the page is no longer busy with the password
    if (r.files.length) setTimeout(() => { if (vaultUI.st && vaultUI.st.open) vaultShow(r.files[0]); }, 60);
  }
  // files Explorer or Finder asked Helium to open: a vault file, or one locked by itself
  async function vaultArrived() {
    if (!api || !api.vaultArrivals || PANE) return;
    const a = await api.vaultArrivals().catch(() => null);
    if (!a || !(a.vault.length || a.locks.length)) return;
    await vaultFlush();
    if (state.mode !== 'library') setMode('library');
    libUI.tab = 'vault'; libUI.open = null; vaultUI.err = ''; vaultUI.form = null; vaultUI.done = null; vaultUI.pick = null;
    vaultClear();
    if (a.vault.length) vaultUI.waiting = a.vault; else vaultUI.pick = { kind: 'unlock', names: a.locks, i: 0 };
    await vaultRefresh();
    if (a.vault.length && vaultUI.st.open) await vaultVisits();
    else if (a.vault.length && !vaultUI.st.exists && !vaultUI.st.adopt) { vaultUI.waiting = []; vaultUI.err = 'This file belongs to a vault that is not on this computer. Copy its whole “Helium Vault” folder here (it holds the vault’s key file) and choose that folder below.'; }
    renderLibrary();
  }

  // ----- the folder -----
  function vaultPlace(why) {
    const box = el('div', 'vault-place');
    const path = el('code', 'vault-path', pvText(vaultUI.st.folder, 'secret'));
    const pick = el('button', 'btn', 'Choose another folder…');
    pick.type = 'button'; pick.id = 'vault-place'; pick.disabled = !!vaultUI.busy;
    pick.onclick = async () => { const st = await api.vaultChoosePlace().catch((e) => { toast(String(e && e.message || e)); return null; }); if (st) { vaultUI.st = st; vaultUI.err = ''; renderLibrary(); } };
    box.append(el('p', 'set-hint', why), path, pick);
    return box;
  }
  function vaultFolderSide(st) {
    const open = el('button', 'btn ghost lib-side-btn', 'Open the folder');
    open.id = 'vault-folder'; open.onclick = () => api.vaultShow().catch((e) => toast(String(e && e.message || e)));
    const move = el('button', 'btn ghost lib-side-btn', st.found ? 'Move the folder…' : 'Choose where it is…');
    move.id = 'vault-move'; move.disabled = !!vaultUI.busy; move.onclick = vaultMoveFolder;
    const names = switchCtl(!st.hide, async (on) => {
      await vaultFlush();
      await vaultDo('Renaming the files…', () => api.vaultHideNames(!on), (r) => { vaultUI.st.files = r.files; vaultUI.st.hide = !on; if (r.failed.length) vaultUI.err = `These keep their old name for now, because something has them open:\n${r.failed.map((f) => f.name).join('\n')}`; });
    });
    names.querySelector('input').id = 'vault-names'; names.querySelector('input').setAttribute('aria-label', 'Show file names in the folder');
    const row = el('div', 'vault-names'); row.append(el('span', null, 'File names in the folder'), names);
    return [el('h3', 'lib-h', 'The vault folder'), el('p', 'set-hint vault-path', pvText(st.folder, 'secret')), open, move, row, el('p', 'set-hint', st.hide ? 'Hidden: files are called by letters and digits there. Helium still shows their names here.' : 'Shown: anyone who opens the folder can read what the files are called, not what is in them.')];
  }
  async function vaultMoveFolder() {
    await vaultFlush();
    await vaultDo('Moving the vault folder…', () => api.vaultMove(), async (list) => { vaultUI.st.files = list; await vaultRefresh(); toast('The vault folder is now ' + vaultUI.st.folder); });
  }
  // what needs saying above the list
  function vaultNotices(st) {
    const out = [];
    if (!st.found) {
      const b = el('button', 'btn primary', 'Choose where it is…'); b.onclick = vaultMoveFolder;
      out.push(vaultCard('The vault folder is not there', el('p', '', 'Helium looked for it at:'), el('code', 'vault-path', pvText(st.folder, 'secret')), el('p', 'set-hint', 'If it is on a drive that is not connected, connect it. If you moved it, choose the folder. Your files have not been changed.'), b));
    }
    if (vaultUI.originals) out.push(vaultOriginals());
    if (vaultUI.programs.length) {
      const ok = el('button', 'btn', 'OK'); ok.onclick = () => { vaultUI.programs = []; renderLibrary(); };
      out.push(vaultCard('Kept where they are', el('p', '', `${vaultUI.programs.join(', ')} ${vaultUI.programs.length === 1 ? 'is part of an installed program' : 'are parts of installed programs'}. A copy is in the vault, and the original stays: without it the program would stop working.`), ok));
    }
    if (vaultUI.moved) {
      const m = vaultUI.moved, ok = el('button', 'btn primary', 'OK'); ok.id = 'vault-moved-ok'; ok.onclick = () => { vaultUI.moved = null; renderLibrary(); };
      out.push(vaultCard('Your vault has moved', el('p', '', `${plural(m.count, 'file')} moved to the vault folder, and each one was opened again to check it.`), ...(m.failed.length ? [el('p', 'vault-err', `${plural(m.failed.length, 'file')} could not be moved: ${m.failed.map((f) => `${f.name} (${f.error})`).join(', ')}`)] : []), ok));
    }
    if (st.kept && !vaultUI.moved) {
      const b = el('button', 'btn', 'Delete the old copies…'); b.id = 'vault-delete-kept';
      b.onclick = () => askConfirm('Delete the vault files from before 3.4? They are copies of what is in the vault folder now, encrypted with the password of that time. Check first that your files open.', 'Delete', () => vaultDo('Deleting…', () => api.vaultDeleteKept().then(() => true), () => { vaultUI.st.kept = false; }));
      const p = el('div', 'vault-kept'); p.append(el('span', 'set-hint', 'The files from before the move are still kept, in case something went wrong. When you have seen that yours open, they can go.'), b);
      out.push(p);
    }
    if (st.bad && st.bad.length) out.push(el('p', 'set-hint vault-bad', `In the folder, but not opened: ${st.bad.map((b) => `${b.name}: ${b.error}`).join(' · ')}`));
    return out;
  }
  // asked every time, with each file ticked by hand or not
  function vaultOriginals() {
    const list = vaultUI.originals, box = el('div', 'vault-origs'), ticks = [];
    for (const o of list) {
      const t = el('input'); t.type = 'checkbox'; t.checked = true; t.dataset.i = String(o.i);
      const l = el('label', 'vault-orig'); l.append(t, el('b', null, o.name), el('span', 'set-hint', pvText(o.folder, 'secret')));
      ticks.push(t); box.append(l);
    }
    const go = el('button', 'btn danger', list.length === 1 ? 'Delete the original' : 'Delete the ticked originals'); go.id = 'vault-orig-delete';
    go.onclick = async () => {
      const which = ticks.filter((t) => t.checked).map((t) => Number(t.dataset.i));
      vaultUI.originals = null;
      if (which.length) await vaultDo('Deleting the originals…', () => api.vaultDeleteOriginals(which), (r) => { if (r.failed.length) vaultUI.err = r.failed.map((f) => `${f.name}: ${f.error}`).join('\n'); if (r.deleted) toast(`${plural(r.deleted, 'original')} deleted.`); });
      else renderLibrary();
    };
    const keep = el('button', 'btn', list.length === 1 ? 'Keep it' : 'Keep them'); keep.id = 'vault-orig-keep'; keep.onclick = () => { vaultUI.originals = null; renderLibrary(); };
    const foot = el('div', 'vault-bar'); foot.append(keep, go);
    return vaultCard(list.length === 1 ? 'Delete the original?' : 'Delete the originals?', el('p', '', `The ${list.length === 1 ? 'copy in the vault was' : 'copies in the vault were'} opened again and ${list.length === 1 ? 'is' : 'are'} the same. The original${list.length === 1 ? '' : 's'} can still be read by anyone who finds ${list.length === 1 ? 'it' : 'them'}.`), box, el('p', 'set-hint', 'Deleting skips the Recycle Bin, where a file can still be read, and cannot be undone here. Special recovery programs can sometimes bring a deleted file back.'), foot);
  }
  function vaultDeleteOne(d) {
    const b = el('button', 'btn danger', 'Delete the original'); b.id = 'vault-orig-one';
    b.onclick = () => askConfirm(`Delete “${d.originals[0].name}”? The locked file was opened again and checked. The original does not go to the Recycle Bin.`, 'Delete', () => vaultDo('Deleting…', () => api.vaultDeleteOriginals([0]), (r) => { d.originals = []; d.gone = r.deleted === 1; if (r.failed.length) vaultUI.err = r.failed[0].error; }));
    return b;
  }
  function wireVaultEdit() {
    window.addEventListener('blur', () => { vaultFlush(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) vaultFlush(); });
    window.addEventListener('pagehide', () => { vaultFlush(); });
    if (api.onVaultArrived) api.onVaultArrived(() => vaultArrived());
    setTimeout(vaultArrived, 400); // what Helium was started with
  }
