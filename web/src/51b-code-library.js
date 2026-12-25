  // ---------- Library › Code (2.7 test 2): write code and save it, in Monaco ----------
  // Monaco is the editor inside VS Code, so this works like VS Code: an Explorer of the code
  // folder (code.rs keeps it in <data>/code, real files that VS Code can open too), tabs for the
  // open files with a dot while one has unsaved changes, Ctrl + S to save (or auto save), Ctrl + F
  // to find, F1 for Monaco's command palette, Ctrl + P to open a file by name, and a status bar.
  // Ownership: one Monaco editor while the Code tab is shown (disposed when you leave it); one
  // model per open tab (at most CODE_TABS_MAX, disposed when the tab closes); one auto-save
  // timeout. A Monaco text model knows its own undo history, so it survives leaving the tab.
  const CODE_TABS_MAX = 20;
  const CODE_AUTOSAVE_MS = 900;
  const CODE_EXT_LANG = {
    lua: 'lua', luau: 'lua', js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript', mts: 'typescript', py: 'python', pyw: 'python',
    rs: 'rust', c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', cxx: 'cpp', hpp: 'cpp', hh: 'cpp', cs: 'csharp', java: 'java', kt: 'kotlin', kts: 'kotlin', go: 'go', swift: 'swift', rb: 'ruby', php: 'php',
    html: 'html', htm: 'html', css: 'css', scss: 'scss', less: 'less', json: 'json', jsonc: 'json', md: 'markdown', markdown: 'markdown', sql: 'sql', sh: 'shell', bash: 'shell', zsh: 'shell',
    ps1: 'powershell', psm1: 'powershell', bat: 'bat', cmd: 'bat', r: 'r', yaml: 'yaml', yml: 'yaml', xml: 'xml', svg: 'xml', ini: 'ini', toml: 'ini', cfg: 'ini', dart: 'dart', scala: 'scala',
    pl: 'perl', jl: 'julia', fs: 'fsharp', vb: 'vb', graphql: 'graphql', proto: 'protobuf', sol: 'solidity', dockerfile: 'dockerfile', tex: 'plaintext', txt: 'plaintext', csv: 'plaintext', log: 'plaintext',
  };
  const CODE_LANG_NAMES = { lua: 'Lua / Luau', javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python', rust: 'Rust', c: 'C', cpp: 'C++', csharp: 'C#', java: 'Java', kotlin: 'Kotlin', go: 'Go', swift: 'Swift', ruby: 'Ruby', php: 'PHP', html: 'HTML', css: 'CSS', scss: 'SCSS', less: 'Less', json: 'JSON', markdown: 'Markdown', sql: 'SQL', shell: 'Shell', powershell: 'PowerShell', bat: 'Batch', r: 'R', yaml: 'YAML', xml: 'XML', ini: 'INI / TOML', dart: 'Dart', scala: 'Scala', perl: 'Perl', julia: 'Julia', fsharp: 'F#', vb: 'Visual Basic', graphql: 'GraphQL', protobuf: 'Protobuf', solidity: 'Solidity', dockerfile: 'Dockerfile', plaintext: 'Plain text' };
  const codeLangOf = (path) => { const n = path.split('/').pop().toLowerCase(); if (n === 'dockerfile') return 'dockerfile'; const ext = n.includes('.') ? n.split('.').pop() : ''; return CODE_EXT_LANG[ext] || 'plaintext'; };
  const codeBase = (p) => p.split('/').pop();
  const codeParent = (p) => p.split('/').slice(0, -1).join('/');
  const cl = { entries: null, loading: false, open: [], active: '', editor: null, host: null, monaco: null, err: '', closed: new Set(), timer: 0, views: new Map(), quick: null, cursor: '' };
  // one open file: { path, model, saved (Monaco's alternative version id when last saved), lang, busy }

  async function codeRefresh() {
    if (!api || !api.codeList) { cl.entries = []; return; }
    cl.loading = true;
    try { const r = await api.codeList(); cl.entries = Array.isArray(r.entries) ? r.entries : []; cl.err = r.more ? 'Only the first 3000 files and folders are listed.' : ''; } catch (e) { cl.entries = cl.entries || []; cl.err = String(e && e.message || e); }
    cl.loading = false;
  }
  const codeDirty = (t) => !!t.model && t.model.getAlternativeVersionId() !== t.saved;
  const codeTab = (path) => cl.open.find((t) => t.path === path);
  const codeActive = () => codeTab(cl.active);

  async function codeOpenFile(path) {
    let t = codeTab(path);
    if (!t) {
      if (cl.open.length >= CODE_TABS_MAX) {
        const spare = cl.open.find((x) => !codeDirty(x) && x.path !== cl.active);
        if (!spare) return toast(`That is ${CODE_TABS_MAX} open files. Save and close some first.`);
        codeCloseTab(spare.path, true);
      }
      let text;
      try { text = await api.codeRead(path); } catch (e) { return toast(String(e && e.message || e)); }
      const monaco = await codeMonaco();
      if (!monaco) return;
      const lang = codeLangOf(path);
      const model = monaco.editor.createModel(text, lang);
      t = { path, model, saved: model.getAlternativeVersionId(), lang };
      model.onDidChangeContent(() => { codePaintTabs(); codeAutoSave(); bcChanged(); });
      cl.open.push(t);
      lspOpened(t);
    }
    if (cl.editor && cl.active && codeTab(cl.active)) cl.views.set(cl.active, cl.editor.saveViewState());
    cl.active = path;
    if (state.mode === 'library' && libUI.tab === 'code') {
      // the first file: the welcome screen gives way to the editor
      if (!cl.host || !cl.host.isConnected) return renderLibrary();
      codeShowActive(); codePaintTabs(); renderLibrarySide();
    }
  }
  async function codeMonaco() {
    if (cl.monaco) return cl.monaco;
    try { cl.monaco = await loadMonaco(); return cl.monaco; } catch (e) { toast(`The code editor could not load: ${String(e && e.message || e)}`); return null; }
  }
  // puts the active tab's model in the editor, making the editor if it is not there yet
  function codeShowActive() {
    const t = codeActive();
    const host = cl.host;
    if (!host || !host.isConnected) return;
    if (!t) { if (cl.editor) cl.editor.setModel(null); codePaintStatus(); return; }
    if (!cl.editor) {
      const m = cl.monaco;
      cl.editor = m.editor.create(host, { model: null, theme: codeTheme(), automaticLayout: true, minimap: { enabled: true }, fontSize: state.settings.codeFontSize || 14, tabSize: 4, insertSpaces: true,
        scrollBeyondLastLine: false, wordWrap: state.settings.codeWrap ? 'on' : 'off', renderWhitespace: 'selection', bracketPairColorization: { enabled: true }, smoothScrolling: !document.body.classList.contains('calm'), stickyScroll: { enabled: true } });
      // VS Code's own keys
      cl.editor.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.KeyS, () => codeSave(cl.active));
      cl.editor.addCommand(m.KeyMod.CtrlCmd | m.KeyMod.Alt | m.KeyCode.KeyS, () => codeSaveAll());
      cl.editor.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.KeyP, () => codeQuickOpen());
      cl.editor.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.KeyW, () => codeCloseTab(cl.active));
      cl.editor.onDidChangeCursorPosition(() => codePaintStatus());
      cl.editor.onDidBlurEditorText(() => { if (state.settings.codeAutoSave !== false) codeSaveAll(true); });
    }
    if (cl.editor.getModel() !== t.model) {
      cl.editor.setModel(t.model);
      const v = cl.views.get(t.path);
      if (v) cl.editor.restoreViewState(v);
    }
    cl.editor.focus();
    codePaintStatus();
    bcChanged(true);
  }
  function codeAutoSave() {
    if (state.settings.codeAutoSave === false) return;
    clearTimeout(cl.timer);
    cl.timer = setTimeout(() => { cl.timer = 0; codeSaveAll(true); }, CODE_AUTOSAVE_MS);
  }
  async function codeSave(path, quiet = false) {
    const t = codeTab(path);
    if (!t || t.busy || !codeDirty(t)) return true;
    t.busy = true;
    const version = t.model.getAlternativeVersionId();
    try {
      const text = t.model.getValue();
      await api.codeWrite(path, text);
      if (!codeFolderId()) rSavedElsewhere(path, text); // the same script may be open in Lab › R
      t.saved = version;
      lspSaved(t);
      if (!quiet) toast(`Saved “${codeBase(path)}”.`);
      return true;
    } catch (e) {
      toast(`“${codeBase(path)}” was not saved: ${String(e && e.message || e)}`);
      return false;
    } finally {
      t.busy = false;
      codePaintTabs();
      // typed while it was saving: save again
      if (codeDirty(t) && state.settings.codeAutoSave !== false) codeAutoSave();
    }
  }
  async function codeSaveAll(quiet = false) {
    for (const t of [...cl.open]) if (codeDirty(t)) await codeSave(t.path, quiet);
  }
  function codeCloseTab(path, force = false) {
    const t = codeTab(path);
    if (!t) return;
    const close = () => {
      if (cl.editor && cl.editor.getModel() === t.model) cl.editor.setModel(null);
      lspClosed(t);
      t.model.dispose();
      cl.views.delete(path);
      const i = cl.open.indexOf(t);
      cl.open.splice(i, 1);
      if (cl.active === path) { const next = cl.open[Math.min(i, cl.open.length - 1)]; cl.active = next ? next.path : ''; }
      if (state.mode === 'library' && libUI.tab === 'code') { if (!cl.open.length) renderLibrary(); else { codeShowActive(); codePaintTabs(); renderLibrarySide(); } }
    };
    if (!force && codeDirty(t)) {
      return askConfirm(`${codeBase(path)} has changes that are not saved. Close it without saving?`, 'Close without saving', close);
    }
    close();
  }
  // leaving the Code tab: its editor goes; the open files (and their undo) stay
  function codeLeave() {
    cl.stale = true; // the folder is read again when the tab is shown (VS Code may change it meanwhile)
    if (!cl.editor) return;
    if (cl.active) cl.views.set(cl.active, cl.editor.saveViewState());
    if (state.settings.codeAutoSave !== false) codeSaveAll(true);
    cl.editor.setModel(null);
    cl.editor.dispose();
    cl.editor = null;
  }

  // ---- making, renaming and deleting ----
  function codeNew(dir, parent = '') {
    const where = parent ? `${parent}/` : '';
    askName({ heading: dir ? 'New folder' : 'New file', name: '', maxLength: 120, placeholder: dir ? 'Folder name' : 'File name, like main.luau or notes.md', onSave: async (name) => {
      const n = String(name || '').trim();
      if (!n) return;
      const path = where + n.replace(/\\/g, '/').replace(/^\/+/, '');
      try { await api.codeCreate(path, dir); } catch (e) { return toast(String(e && e.message || e)); }
      if (dir) cl.closed.delete(path);
      await codeRefresh();
      if (!dir) await codeOpenFile(path); else renderLibrary();
    } });
  }
  function codeRename(path) {
    askName({ heading: 'Rename', name: codeBase(path), maxLength: 120, onSave: async (name) => {
      const n = String(name || '').trim();
      if (!n || n === codeBase(path)) return;
      const to = (codeParent(path) ? `${codeParent(path)}/` : '') + n;
      await codeSave(path, true);
      try { await api.codeRename(path, to); } catch (e) { return toast(String(e && e.message || e)); }
      // open tabs inside it follow it
      for (const t of cl.open) {
        if (t.path === path || t.path.startsWith(`${path}/`)) {
          const np = to + t.path.slice(path.length);
          if (cl.active === t.path) cl.active = np;
          const was = t.path;
          t.path = np;
          lspRenamed(t, was);
          const lang = codeLangOf(np);
          if (lang !== t.lang && cl.monaco) { cl.monaco.editor.setModelLanguage(t.model, lang); t.lang = lang; }
        }
      }
      await codeRefresh();
      renderLibrary();
    } });
  }
  async function codeDelete(path) {
    const inside = cl.open.filter((t) => t.path === path || t.path.startsWith(`${path}/`));
    if (inside.some(codeDirty)) return toast('Save or close its unsaved files first.');
    let kept;
    try { kept = await api.codeDelete(path); } catch (e) { return toast(String(e && e.message || e)); }
    for (const t of inside) codeCloseTab(t.path, true);
    await codeRefresh();
    renderLibrary();
    toast(`Deleted “${codeBase(path)}”.`, { label: 'Undo', fn: async () => { try { await api.codeUndelete(kept, path); await codeRefresh(); renderLibrary(); } catch (e) { toast(String(e && e.message || e)); } } });
  }
  async function codeVsCode(path) {
    try { await api.codeOpenVscode(path || null); toast(path ? `Opening “${codeBase(path)}” in VS Code…` : 'Opening your code folder in VS Code…'); } catch (e) { toast(String(e && e.message || e)); }
  }
  function codeMenu(t) {
    const row = t.closest('[data-code-path]');
    if (!row) return [{ label: 'New file', fn: () => codeNew(false) }, { label: 'New folder', fn: () => codeNew(true) }, null, { label: 'Open the folder in VS Code', fn: () => codeVsCode('') }];
    const path = row.dataset.codePath, dir = row.dataset.codeKind === 'dir';
    return [
      ...(dir ? [{ label: 'New file here', fn: () => codeNew(false, path) }, { label: 'New folder here', fn: () => codeNew(true, path) }, null] : [{ label: 'Open', fn: () => codeOpenFile(path) }]),
      { label: 'Rename…', key: 'F2', fn: () => codeRename(path) },
      { label: 'Copy path', fn: () => labCopy(path, 'Path copied.') },
      { label: 'Open in VS Code', fn: () => codeVsCode(path) },
      null,
      { label: 'Delete', key: 'Del', danger: true, fn: () => codeDelete(path) },
    ];
  }

  // ---- Ctrl + P: open a file by name ----
  function codeQuickOpen() {
    if (cl.quick) return;
    const over = el('div', 'overlay code-quick-overlay');
    const box = el('div', 'code-quick');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Open a file');
    const input = el('input', 'input'); input.placeholder = 'Type a file name'; input.setAttribute('aria-label', 'File name');
    const list = el('div', 'code-quick-list'); list.setAttribute('role', 'listbox');
    let sel = 0, rows = [];
    const close = () => { over.remove(); cl.quick = null; if (cl.editor) cl.editor.focus(); };
    const paint = () => {
      const q = input.value.trim().toLowerCase();
      rows = (cl.entries || []).filter((e) => e.kind === 'file' && (!q || e.path.toLowerCase().includes(q))).slice(0, 50);
      sel = Math.min(sel, Math.max(0, rows.length - 1));
      list.replaceChildren(...rows.map((e, i) => { const r = el('button', 'code-quick-row' + (i === sel ? ' on' : '')); r.type = 'button'; r.setAttribute('role', 'option'); r.append(el('b', null, codeBase(e.path)), el('span', 'set-hint', codeParent(e.path))); r.onclick = () => { close(); codeOpenFile(e.path); }; return r; }));
      if (!rows.length) list.append(el('p', 'set-hint', 'No file matches.'));
    };
    input.oninput = () => { sel = 0; paint(); };
    input.onkeydown = (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(rows.length - 1, sel + 1); paint(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); paint(); } else if (e.key === 'Enter' && rows[sel]) { e.preventDefault(); const p = rows[sel].path; close(); codeOpenFile(p); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    };
    over.addEventListener('mousedown', (e) => { if (e.target === over) close(); });
    box.append(input, list);
    over.append(box);
    document.body.append(over);
    cl.quick = over;
    paint();
    input.focus();
  }

  // ---- the page ----
  // 2.8c item 24: which folder the Code tab works in, Helium's own or a project's
  function codeFolderId() {
    const id = state.settings.codeFolder;
    return typeof id === 'string' && (pjUI.list || []).some((p) => p.id === id && p.present) ? id : '';
  }
  async function codeSwitchFolder(id) {
    await codeSaveAll(true);
    for (const t of [...cl.open]) codeCloseTab(t.path, true);
    lspStopAll();
    state.settings.codeFolder = id || '';
    save();
    if (api && api.codeUse) api.codeUse(id || null);
    cl.entries = null; cl.closed.clear(); cl.active = '';
    renderLibrary();
  }
  function codeFolderPicker() {
    if (!pjUI.list) { pjLoad(false).then(() => { if (state.mode === 'library' && libUI.tab === 'code') renderLibrarySide(); }); }
    const now = codeFolderId();
    if (api && api.codeUse) api.codeUse(now || null);
    // the project list arrives after the first paint: a saved project folder then takes over
    if (cl.place !== undefined && cl.place !== now && !cl.open.length) { cl.entries = null; cl.closed.clear(); }
    cl.place = now;
    const box = el('div', 'code-folder');
    const sel = el('select', 'lib-sort');
    sel.setAttribute('aria-label', 'Folder the Code tab works in');
    sel.append(new Option('Helium’s code folder', ''));
    for (const p of vProjects()) if (p.present) sel.append(new Option(`Project: ${p.name}`, p.id));
    sel.value = now;
    sel.onchange = () => codeSwitchFolder(sel.value);
    box.append(sel);
    if (now) {
      const p = pjUI.list.find((x) => x.id === now);
      box.append(el('p', 'set-hint', `Saving writes straight into ${p.name}'s own files. Deleted files wait in Helium's trash until it restarts. .git, node_modules and target are not shown.${lockUI.st && lockUI.st.enabled ? ' The workspace lock does not seal a project’s files.' : ''}`));
    } else if (!(pjUI.list || []).length) {
      box.append(el('p', 'set-hint', 'Add a project folder on the Desktop to edit its files here.'));
    }
    return box;
  }
  function codeSide(side) {
    side.append(codeFolderPicker());
    const head = el('div', 'code-ex-head');
    head.append(el('h3', 'lib-h', 'Explorer'));
    const tool = (label, tip, fn) => { const b = el('button', 'icon-btn code-ex-btn', label); b.type = 'button'; b.title = tip; b.setAttribute('aria-label', tip); b.onclick = fn; head.append(b); };
    tool('+', 'New file', () => codeNew(false));
    tool('▭', 'New folder', () => codeNew(true));
    tool('↻', 'Refresh', async () => { await codeRefresh(); renderLibrary(); });
    tool('⊟', 'Collapse all', () => { for (const e of cl.entries || []) if (e.kind === 'dir') cl.closed.add(e.path); renderLibrarySide(); });
    const tree = el('div', 'code-tree');
    tree.setAttribute('role', 'tree');
    tree.setAttribute('aria-label', 'Code files');
    if (cl.stale && cl.entries !== null && !cl.loading) { cl.stale = false; codeRefresh().then(() => { if (state.mode === 'library' && libUI.tab === 'code') renderLibrarySide(); }); }
    if (cl.entries === null) { if (!cl.loading) codeRefresh().then(() => { if (state.mode === 'library' && libUI.tab === 'code') renderLibrary(); }); tree.append(el('p', 'set-hint', 'Reading the folder…')); }
    else if (!cl.entries.length) tree.append(el('p', 'set-hint', 'No files yet. Press + to make one.'));
    for (const e of cl.entries || []) {
      // hidden when a folder above it is closed
      const parts = e.path.split('/');
      let hidden = false;
      for (let i = 1; i < parts.length; i++) if (cl.closed.has(parts.slice(0, i).join('/'))) { hidden = true; break; }
      if (hidden) continue;
      const dir = e.kind === 'dir';
      const r = el('button', 'code-row' + (e.path === cl.active ? ' active' : '') + (dir ? ' dir' : ''));
      r.type = 'button';
      r.dataset.codePath = e.path; r.dataset.codeKind = e.kind;
      r.setAttribute('role', 'treeitem');
      if (dir) r.setAttribute('aria-expanded', String(!cl.closed.has(e.path)));
      r.style.paddingLeft = `${8 + (parts.length - 1) * 14}px`;
      const t = codeTab(e.path);
      r.append(el('span', 'code-twisty', dir ? (cl.closed.has(e.path) ? '▸' : '▾') : ''), el('span', 'code-name', parts[parts.length - 1]), t && codeDirty(t) ? el('span', 'code-dot', '●') : el('span'));
      r.title = e.path;
      r.onclick = () => { if (dir) { if (cl.closed.has(e.path)) cl.closed.delete(e.path); else cl.closed.add(e.path); renderLibrarySide(); } else codeOpenFile(e.path); };
      r.onkeydown = (ev) => { if (ev.key === 'F2') { ev.preventDefault(); codeRename(e.path); } else if (ev.key === 'Delete') { ev.preventDefault(); ev.stopPropagation(); codeDelete(e.path); } };
      tree.append(r);
    }
    if (cl.err) tree.append(el('p', 'set-hint', cl.err));
    const foot = el('div', 'code-ex-foot');
    const vs = el('button', 'btn ghost wg-mini', 'Open the folder in VS Code'); vs.type = 'button'; vs.onclick = () => codeVsCode('');
    foot.append(vs);
    side.append(head, tree, foot);
  }
  function codePaintTabs() {
    const bar = $('#view .code-tabs');
    if (!bar) return;
    bar.replaceChildren(...cl.open.map((t) => {
      const b = el('div', 'code-tab' + (t.path === cl.active ? ' active' : '') + (codeDirty(t) ? ' dirty' : ''));
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(t.path === cl.active));
      b.title = t.path; b.tabIndex = 0;
      const x = el('button', 'code-tab-x', codeDirty(t) ? '●' : '×'); x.type = 'button'; x.setAttribute('aria-label', `Close ${codeBase(t.path)}`);
      x.onclick = (e) => { e.stopPropagation(); codeCloseTab(t.path); };
      b.append(el('span', null, codeBase(t.path)), x);
      b.onclick = () => codeOpenFile(t.path);
      b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); codeOpenFile(t.path); } };
      b.onauxclick = (e) => { if (e.button === 1) codeCloseTab(t.path); };
      return b;
    }));
    // the Explorer's unsaved dots
    for (const r of document.querySelectorAll('#side-library .code-row')) {
      const t = codeTab(r.dataset.codePath);
      r.lastChild.replaceWith(t && codeDirty(t) ? el('span', 'code-dot', '●') : el('span'));
    }
  }
  function codePaintStatus() {
    const bar = $('#view .code-status');
    if (!bar) return;
    const t = codeActive();
    bar.replaceChildren();
    const item = (text, tip, fn) => { const b = el(fn ? 'button' : 'span', 'code-st', text); if (tip) b.title = tip; if (fn) { b.type = 'button'; b.onclick = fn; } bar.append(b); return b; };
    if (!t) { item('No file open'); } else {
      const pos = cl.editor && cl.editor.getPosition();
      item(t.path, 'The file’s place in your code folder');
      bar.append(el('span', 'spacer'));
      if (pos) item(`Ln ${pos.lineNumber}, Col ${pos.column}`);
      const opts = t.model.getOptions();
      item(`${opts.insertSpaces ? 'Spaces' : 'Tabs'}: ${opts.tabSize}`, 'Indentation: press to change', () => {
        const r = bar.getBoundingClientRect();
        showMenu(r.right - 220, r.top - 200, [2, 4, 8].flatMap((n) => [{ label: `Spaces: ${n}`, fn: () => { t.model.updateOptions({ insertSpaces: true, tabSize: n }); codePaintStatus(); } }]).concat([{ label: 'Tabs: 4', fn: () => { t.model.updateOptions({ insertSpaces: false, tabSize: 4 }); codePaintStatus(); } }]));
      });
      lspStatusItem(t, item);
      item('UTF-8');
      const eol = t.model.getEOL() === '\r\n' ? 'CRLF' : 'LF';
      item(eol, 'Line endings: press to change', () => { t.model.pushEOL(eol === 'CRLF' ? 0 : 1); codePaintTabs(); codePaintStatus(); codeAutoSave(); });
      const lang = item(CODE_LANG_NAMES[t.lang] || t.lang, 'Language: press to change', () => {
        const r = lang.getBoundingClientRect();
        showMenu(r.left, Math.max(40, r.top - 420), Object.entries(CODE_LANG_NAMES).map(([id, name]) => ({ label: `${id === t.lang ? '✓ ' : ''}${name}`, fn: () => { cl.monaco.editor.setModelLanguage(t.model, id); t.lang = id; codePaintStatus(); } })));
      });
    }
    const auto = state.settings.codeAutoSave !== false;
    item(auto ? 'Auto save: on' : 'Auto save: off', 'Press to turn auto save on or off', () => { state.settings.codeAutoSave = !auto; save(); if (!auto) codeSaveAll(true); codePaintStatus(); });
  }
  function renderCode() {
    const wrap = el('div', 'code-page');
    const tabs = el('div', 'code-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Open files');
    const acts = el('div', 'code-acts');
    const btn = (label, tip, fn, cls = 'btn ghost wg-mini') => { const b = el('button', cls, label); b.type = 'button'; b.title = tip; b.onclick = fn; acts.append(b); return b; };
    btn('Save', 'Save this file (Ctrl + S)', () => codeSave(cl.active));
    btn('Save all', 'Save every open file (Ctrl + Alt + S)', () => codeSaveAll());
    btn('Find', 'Find and replace in this file (Ctrl + F, Ctrl + H)', () => { if (cl.editor) { cl.editor.focus(); cl.editor.trigger('helium', 'actions.find', null); } });
    btn('Go to file', 'Open a file by name (Ctrl + P)', () => codeQuickOpen());
    btn('Commands', 'All of the editor’s commands (F1)', () => { if (cl.editor) { cl.editor.focus(); cl.editor.trigger('helium', 'editor.action.quickCommand', null); } });
    const by = btn('Bytecode', 'What this file compiles to, beside it: Luau, Python and Rust. The code is not run', bcToggle); by.setAttribute('aria-pressed', bcUI.on ? 'true' : 'false'); by.classList.toggle('on', bcUI.on);
    btn('VS Code', 'Open this file in VS Code itself', () => codeVsCode(cl.active || ''));
    const top = el('div', 'code-top'); top.append(tabs, acts);
    if (!cl.host) { cl.host = el('div', 'code-editor'); }
    const empty = el('div', 'code-empty');
    empty.append(el('h2', null, 'Code'), el('p', 'set-hint', 'Write and save code files here, in the same editor VS Code uses. They are real files in Helium’s data folder, kept on this computer.'));
    const er = el('div', 'lab-row');
    const nf = el('button', 'btn primary', 'New file'); nf.onclick = () => codeNew(false);
    const nd = el('button', 'btn', 'New folder'); nd.onclick = () => codeNew(true);
    er.append(nf, nd);
    empty.append(er, el('p', 'set-hint code-keys', 'Ctrl + S save · Ctrl + P go to a file · Ctrl + F find · Ctrl + H replace · F1 commands · Ctrl + / comment · Alt + ↑↓ move a line · Ctrl + W close'));
    const main = el('div', 'code-main');
    main.append(cl.open.length ? cl.host : empty);
    if (bcUI.on && cl.open.length) { main.append(bcPane()); main.classList.add('with-bc'); bcUI.path = ''; }
    const status = el('div', 'code-status');
    wrap.append(top, main, status);
    // after it is on the page: the editor goes into its host
    queueMicrotask(async () => {
      codePaintTabs();
      if (cl.open.length) { await codeMonaco(); codeShowActive(); } else codePaintStatus();
    });
    return wrap;
  }
  // back in Helium (from VS Code, say): the Explorer reads the folder again
  window.addEventListener('focus', () => { cl.stale = true; if (state.mode === 'library' && libUI.tab === 'code') renderLibrarySide(); });
  // don't lose typing: leaving the app's window saves when auto save is on
  window.addEventListener('blur', () => { if (cl.open.length && state.settings.codeAutoSave !== false) codeSaveAll(true); });
  window.heliumDiagnostics.codeLib = () => ({ entries: (cl.entries || []).map((e) => `${e.kind}:${e.path}`), open: cl.open.map((t) => ({ path: t.path, dirty: codeDirty(t), lang: t.lang })), active: cl.active, editor: !!cl.editor, text: codeActive() ? codeActive().model.getValue() : null,
    type: (text) => { const t = codeActive(); if (t) t.model.pushEditOperations([], [{ range: t.model.getFullModelRange(), text }], () => null); }, save: () => codeSave(cl.active, true),
    refresh: () => codeRefresh(), openFile: (p) => codeOpenFile(p), closeTab: (p) => codeCloseTab(p, true), switchFolder: (id) => codeSwitchFolder(id) });
