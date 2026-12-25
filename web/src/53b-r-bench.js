  // ---------- R (3.6): the workbench, Lab › R ----------
  // Scripts above, the console below them; beside them Variables, Files and Packages, and Plots and
  // Help. The scripts are files of Library › Code's own folder, in the folder "R".
  // Ownership: one Monaco editor while the page is shown (disposed on leaving); a text model for each
  // open script, disposed when its tab closes; the console's element is kept and put back, so its
  // text and place stay. Nothing here runs while the page is not shown.
  const R_DIR = 'R', R_TABS_MAX = 12, R_LINES_MAX = 5000, R_HISTORY_MAX = 300, R_SAVE_MS = 900, R_ROWS = 100;
  const R_FIRST = `# This is a script. Ctrl + Enter runs the line you are on,
# Ctrl + Shift + Enter runs all of it.

boxplot(len ~ dose, data = ToothGrowth, col = "lightblue",
        xlab = "Dose (mg/day)", ylab = "Tooth length")

t.test(len ~ supp, data = ToothGrowth)
`;
  const R_FIRST_REPORT = `---
title: "My report"
---

## What was done

Words go here, with **bold** and lists. Code goes in chunks like this one.

\`\`\`{r}
summary(ToothGrowth$len)
\`\`\`

The mean length was \`r mean(ToothGrowth$len)\`.

\`\`\`{r, echo=FALSE, fig.cap="Length at each dose"}
boxplot(len ~ dose, data = ToothGrowth)
\`\`\`
`;
  const rb = { tabs: [], at: -1, editor: null, host: null, monaco: null, out: null, input: null, lines: 0, history: [], histAt: 0, draft: '', timer: 0, side: { top: 'vars', low: 'plots' }, vq: '', pq: '', pkgs: null, help: null, helps: [], table: 0, scripts: [], shown: false, resize: 0, ro: null, comp: null, picked: 0, provider: false };
  const R_COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[A-Za-z]`, 'g'); // colours for a terminal, which this is not
  const rTab = () => rb.tabs[rb.at] || null;
  const rBtn = (cls, label, tip, fn) => { const b = el('button', cls, label); b.type = 'button'; if (tip) { b.title = tip; if (label.length < 3) b.setAttribute('aria-label', tip); } b.onclick = fn; return b; };
  const rMod = () => (api && api.platform === 'darwin' ? '⌘' : 'Ctrl');

  // ----- the page -----
  function renderR(side) {
    rSidePaint(side);
    const old = $('#view .rb');
    if (old && rb.shown) { rPaintAll(); return; }
    rLeave();
    const wrap = el('div', 'rb'), left = el('div', 'rb-left'), right = el('div', 'rb-right');
    const work = el('section', 'rb-box rb-work'), con = el('section', 'rb-box rb-con'), top = el('section', 'rb-box rb-top'), low = el('section', 'rb-box rb-low');
    work.setAttribute('aria-label', 'Scripts'); con.setAttribute('aria-label', 'Console');
    work.append(el('div', 'rb-tabs'), el('div', 'rb-bar'), el('div', 'rb-body'));
    if (!rb.out) { rb.out = el('div', 'rb-out'); rb.out.tabIndex = 0; rb.out.setAttribute('role', 'log'); rb.out.setAttribute('aria-label', 'What R answers'); rb.out.onclick = rOutClick; rb.out.append(el('div', 'rb-hello', 'What you run answers here. Type below, or run a script above.')); }
    const inWrap = el('div', 'rb-in'), inp = el('textarea', 'rb-input'); inp.rows = 1; inp.spellcheck = false; inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('aria-label', 'Type R code; Enter runs it'); inp.placeholder = 'Type R code and press Enter'; inp.value = rb.draft; rb.input = inp; rInputWire(inp);
    inWrap.append(el('span', 'rb-mark', '>'), inp);
    const chead = el('div', 'rb-chead'); con.append(chead, rb.out, inWrap);
    top.append(el('div', 'rb-ptabs'), el('div', 'rb-pane')); low.append(el('div', 'rb-ptabs'), el('div', 'rb-pane'));
    left.append(work, rSplit('left', 'Height of the scripts'), con); right.append(top, rSplit('right', 'Height of the variables'), low);
    wrap.append(left, rSplit('across', 'Width of the scripts'), right);
    $('#view').replaceChildren(wrap); rb.shown = true; rSplits();
    rb.host = null;
    rb.ro = new ResizeObserver(() => { clearTimeout(rb.resize); rb.resize = setTimeout(rPlotSize, 250); }); rb.ro.observe(low);
    rPaintAll(); rb.out.scrollTop = rb.out.scrollHeight;
    rScriptsLoad().then(() => { if (!rb.shown) return; rSidePaint($('#side-lab')); if (!rb.tabs.length) rWelcome(); else rShow(rb.at); });
    if (!rx.pcStatus && api) api.rStatus().then((s) => { rx.pcStatus = s; rPaintState(); rPaintFiles(); }).catch(() => { /* shown as not found */ });
    if (rx.state === 'off') rStart(); // so that it is ready by the time something is typed
  }
  function rLeave() {
    if (!rb.shown) return;
    rb.shown = false; if (rb.input) rb.draft = rb.input.value;
    const t = rTab(); if (t && rb.editor && t.model) t.view = rb.editor.saveViewState();
    if (rb.editor) { rb.editor.setModel(null); rb.editor.dispose(); rb.editor = null; }
    if (rb.ro) { rb.ro.disconnect(); rb.ro = null; } clearTimeout(rb.resize); rSaveAll();
  }
  function rPaintAll() { rPaintTabs(); rPaintState(); rPaintPanes(); }
  // sizes in percent, kept in the settings
  function rSplits() { const l = state.settings.rLayout || {}, w = $('#view .rb'); if (w) for (const [k, v] of [['across', 58], ['left', 55], ['right', 42]]) w.style.setProperty(`--${k}`, `${Math.max(15, Math.min(85, Number(l[k]) || v))}%`); }
  function rSplit(key, name) {
    const s = el('div', `rb-split ${key}`); s.tabIndex = 0; s.setAttribute('role', 'separator'); s.setAttribute('aria-label', name); s.setAttribute('aria-orientation', key === 'across' ? 'vertical' : 'horizontal');
    const set = (v) => { state.settings.rLayout = { ...(state.settings.rLayout || {}), [key]: Math.round(Math.max(15, Math.min(85, v)) * 10) / 10 }; rSplits(); };
    const now = () => Number((state.settings.rLayout || {})[key]) || { across: 58, left: 55, right: 42 }[key];
    s.onpointerdown = (e) => {
      if (e.button !== 0) return; e.preventDefault(); s.setPointerCapture(e.pointerId); s.classList.add('on');
      const box = s.parentElement.getBoundingClientRect();
      s.onpointermove = (m) => set(key === 'across' ? (m.clientX - box.left) / box.width * 100 : (m.clientY - box.top) / box.height * 100);
      s.onpointerup = s.onpointercancel = () => { s.onpointermove = s.onpointerup = s.onpointercancel = null; s.classList.remove('on'); save(); };
    };
    s.onkeydown = (e) => { const d = { ArrowLeft: -3, ArrowUp: -3, ArrowRight: 3, ArrowDown: 3 }[e.key]; if (!d) return; e.preventDefault(); set(now() + d); save(); };
    s.ondblclick = () => { const l = { ...(state.settings.rLayout || {}) }; delete l[key]; state.settings.rLayout = l; rSplits(); save(); };
    return s;
  }

  // ----- the side panel: scripts -----
  async function rScriptsLoad() { if (!api) return; try { const r = await api.rScripts(); rb.scripts = r.entries.filter((e) => !e.dir && /\.(r|rmd)$/i.test(e.path)); } catch (e) { rb.scripts = []; toast(String(e && e.message || e)); } }
  function rSidePaint(side) {
    if (!side) return;
    side.replaceChildren(el('h3', 'lib-h', 'Scripts'));
    side.append(rBtn('btn ghost lib-side-add', '+ New script', '', () => rNew('script', R_FIRST, 'R')), rBtn('btn ghost lib-side-add', '+ New report', 'Text and R code in one file (R Markdown)', () => rNew('report', R_FIRST_REPORT, 'Rmd')));
    for (const f of rb.scripts) {
      const on = rTab() && rTab().path === f.path, b = rBtn('lab-side-row' + (on ? ' on' : ''), '', f.path, () => rOpen(f.path));
      b.append(el('span', 'lab-side-name', f.path.split('/').pop())); b.dataset.script = f.path; if (on) b.setAttribute('aria-current', 'true');
      b.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [{ label: 'Open', fn: () => rOpen(f.path) }, { label: 'Rename…', fn: () => rRename(f.path) }, { label: 'Show in Library › Code', fn: () => rInCode(f.path) }, null, { label: 'Delete', fn: () => rDelete(f.path) }]); };
      side.append(b);
    }
    if (!rb.scripts.length) side.append(el('p', 'set-hint', 'No scripts yet.'));
  }
  async function rNew(stem, text, ext) {
    if (!api) return toast('This needs the desktop app.');
    const taken = new Set(rb.scripts.map((s) => s.path.toLowerCase())); let n = 1; while (taken.has(`${R_DIR}/${stem} ${n}.${ext}`.toLowerCase())) n++;
    const path = `${R_DIR}/${stem} ${n}.${ext}`;
    try { await api.rScriptNew(R_DIR, true).catch(() => { /* it is there already */ }); await api.rScriptWrite(path, text); } catch (e) { return toast(String(e && e.message || e)); }
    await rScriptsLoad(); return rOpen(path);
  }
  function rRename(path) {
    const old = path.split('/').pop();
    askName({ heading: 'Name of the script', name: old, maxLength: 100, stay: true, onSave: async (v) => {
      const to = `${path.split('/').slice(0, -1).join('/')}/${/\.(r|rmd)$/i.test(v) ? v : `${v}${/\.\w+$/.exec(old)[0]}`}`.replace(/^\//, '');
      try { await rSaveAll(); await api.rScriptRename(path, to); const t = rb.tabs.find((x) => x.path === path); if (t) t.path = to; await rScriptsLoad(); rSidePaint($('#side-lab')); rPaintTabs(); } catch (e) { toast(String(e && e.message || e)); }
    } });
  }
  async function rDelete(path) {
    try {
      const kept = await api.rScriptDelete(path), i = rb.tabs.findIndex((t) => t.path === path); if (i >= 0) rClose(i, true);
      await rScriptsLoad(); rSidePaint($('#side-lab'));
      toast(`Deleted “${path.split('/').pop()}”.`, { label: 'Undo', fn: async () => { try { await api.rScriptBack(kept, path); await rScriptsLoad(); rSidePaint($('#side-lab')); } catch (e) { toast(String(e && e.message || e)); } } });
    } catch (e) { toast(String(e && e.message || e)); }
  }
  async function rInCode(path) { await rSaveAll(); if (codeFolderId()) { toast('Library › Code shows a project now. Switch it to Helium’s own folder to find your scripts.'); } goLibrary('code', () => codeOpenFile(path)); }

  // ----- tabs: scripts, tables, reports -----
  async function rOpen(path) {
    let i = rb.tabs.findIndex((t) => t.path === path);
    if (i < 0) {
      if (rb.tabs.length >= R_TABS_MAX) { const spare = rb.tabs.findIndex((t, k) => k !== rb.at && !rDirty(t)); if (spare < 0) return toast('Close a tab first.'); rClose(spare, true); }
      if (!codeFolderId() && codeTab(path)) await codeSave(path, true); // typed in Library › Code and not saved yet
      let text; try { text = await api.rScriptRead(path); } catch (e) { return toast(String(e && e.message || e)); }
      if (!rb.monaco) { try { rb.monaco = await loadMonaco(); rProvide(rb.monaco); } catch (e) { return toast(`The editor could not load: ${e && e.message || e}`); } }
      const model = rb.monaco.editor.createModel(text, /\.rmd$/i.test(path) ? 'markdown' : 'r'), t = { kind: 'script', path, model, saved: model.getAlternativeVersionId() };
      model.onDidChangeContent(() => { clearTimeout(rb.timer); rb.timer = setTimeout(rSaveAll, R_SAVE_MS); rPaintDots(); });
      rb.tabs.push(t); i = rb.tabs.length - 1;
    }
    return rShow(i);
  }
  const rDirty = (t) => t.kind === 'script' && t.model.getAlternativeVersionId() !== t.saved;
  async function rSaveAll() {
    clearTimeout(rb.timer);
    for (const t of rb.tabs) {
      if (!rDirty(t) || t.busy) continue;
      t.busy = true; const v = t.model.getAlternativeVersionId(), text = t.model.getValue();
      try { await api.rScriptWrite(t.path, text); t.saved = v; if (!codeFolderId()) { const c = codeTab(t.path); if (c && !codeDirty(c) && c.model.getValue() !== text) { c.model.setValue(text); c.saved = c.model.getAlternativeVersionId(); } } } catch (e) { toast(`“${t.path.split('/').pop()}” was not saved: ${e && e.message || e}`); } finally { t.busy = false; }
    }
    rPaintDots();
  }
  /** Library › Code has saved a file: the same script open here shows it too */
  function rSavedElsewhere(path, text) { const t = rb.tabs.find((x) => x.path === path); if (t && !rDirty(t) && t.model.getValue() !== text) { t.model.setValue(text); t.saved = t.model.getAlternativeVersionId(); } }
  function rClose(i, quiet) {
    const t = rb.tabs[i]; if (!t) return;
    const go = () => { if (t.model) { if (rb.editor && rb.editor.getModel() === t.model) rb.editor.setModel(null); t.model.dispose(); } rb.tabs.splice(i, 1); if (rb.at >= i) rb.at = Math.max(rb.tabs.length ? 0 : -1, rb.at - 1); if (rb.shown) { if (rb.tabs.length) rShow(rb.at); else rWelcome(); } };
    if (!quiet && rDirty(t)) { rSaveAll().then(go); return; }
    go();
  }
  function rShow(i) {
    if (!rb.shown) { rb.at = i; return; }
    const was = rTab(); if (was && was.model && rb.editor && rb.editor.getModel() === was.model) was.view = rb.editor.saveViewState();
    rb.at = Math.max(0, Math.min(i, rb.tabs.length - 1));
    const t = rTab(), body = $('#view .rb-body'); if (!t) return;
    rPaintTabs(); rBarPaint(); rSidePaint($('#side-lab'));
    if (t.kind === 'script') {
      if (!rb.host || !rb.host.isConnected) { if (rb.editor) { rb.editor.dispose(); rb.editor = null; } rb.host = el('div', 'rb-host'); body.replaceChildren(rb.host); }
      if (!rb.editor) rEditorMake();
      rb.editor.setModel(t.model); if (t.view) rb.editor.restoreViewState(t.view); rb.editor.focus();
    } else {
      if (rb.editor) { rb.editor.setModel(null); rb.editor.dispose(); rb.editor = null; rb.host = null; }
      if (t.kind === 'table') rTablePaint(t, body); else body.replaceChildren(t.node);
    }
  }
  function rWelcome() {
    rb.at = -1; const body = $('#view .rb-body'); if (!body) return;
    if (rb.editor) { rb.editor.dispose(); rb.editor = null; rb.host = null; }
    const w = el('div', 'rb-welcome'); w.append(el('h2', null, 'R'), el('p', 'set-hint', 'Write a script, run it line by line, and see the answers, plots and tables. The built-in R works offline and cannot touch your files.'));
    const row = el('div', 'lib-bar'); row.append(rBtn('btn primary', 'New script', '', () => rNew('script', R_FIRST, 'R')), rBtn('btn', 'New report', '', () => rNew('report', R_FIRST_REPORT, 'Rmd'))); w.append(row);
    const list = vSheets().slice(-6).reverse(); if (list.length) { w.append(el('p', 'set-hint', 'Or start from a sheet:')); const r2 = el('div', 'wg-adds'); for (const s of list) r2.append(rBtn('btn ghost', pvText(s.name), `Read “${s.name}” into R`, () => rUseSheet(s))); w.append(r2); }
    body.replaceChildren(w); rPaintTabs(); rBarPaint(); rSidePaint($('#side-lab'));
  }
  function rPaintTabs() {
    const bar = $('#view .rb-tabs'); if (!bar) return;
    bar.setAttribute('role', 'tablist'); bar.replaceChildren(...rb.tabs.map((t, i) => {
      const b = el('div', 'rb-tab' + (i === rb.at ? ' on' : '')), go = rBtn('rb-tname', t.kind === 'script' ? t.path.split('/').pop() : t.kind === 'table' ? `▦ ${t.name}` : `▤ ${t.name}`, t.path || t.name, () => rShow(i));
      go.setAttribute('role', 'tab'); go.setAttribute('aria-selected', String(i === rb.at)); b.append(go, rBtn('rb-x', '✕', `Close ${t.path || t.name}`, () => rClose(i))); b.onauxclick = (e) => { if (e.button === 1) rClose(i); }; return b;
    })); rPaintDots();
  }
  function rPaintDots() { document.querySelectorAll('#view .rb-tab').forEach((b, i) => b.classList.toggle('dirty', !!rb.tabs[i] && rDirty(rb.tabs[i]))); }
  function rBarPaint() {
    const bar = $('#view .rb-bar'), t = rTab(); if (!bar) return;
    bar.replaceChildren(); bar.hidden = !t || t.kind !== 'script'; if (bar.hidden) return;
    const rmd = /\.rmd$/i.test(t.path);
    bar.append(rBtn('btn primary', '▶ Run', `Runs the statement you are in, or what is selected (${rMod()} + Enter)`, () => rRunHere()), rBtn('btn ghost', rmd ? 'Run all chunks' : 'Run all', `${rMod()} + Shift + Enter`, () => rRunAll()));
    if (rmd) bar.append(rBtn('btn ghost', 'Make the report', 'Runs it in an empty workspace and shows the page', () => rReport(t)));
    bar.append(rBtn('btn ghost', 'Use a sheet ▾', 'Reads a sheet of Helium into R', (e) => { const r = e.currentTarget.getBoundingClientRect(), l = vSheets(); if (!l.length) return toast('There are no sheets yet. Make one in Library › Sheets.'); return showMenu(r.left, r.bottom + 4, l.slice(-30).reverse().map((s) => ({ label: pvText(s.name).slice(0, 60), fn: () => rUseSheet(s, true) }))); }));
  }
  // `into`: the line goes into the script, where it is run again next time; else it is run at once
  function rUseSheet(s, into) {
    const line = `${RTalk.varName(s.name)} <- read_sheet("${s.name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}")`;
    if (into && rb.editor && rTab() && rTab().kind === 'script' && !/\.rmd$/i.test(rTab().path)) { const p = rb.editor.getPosition(); rb.editor.executeEdits('sheet', [{ range: new rb.monaco.Range(p.lineNumber, 1, p.lineNumber, 1), text: `${line}\n` }]); }
    rConsoleRun(line);
  }

  // ----- the editor -----
  function rEditorMake() {
    const m = rb.monaco, e = rb.editor = m.editor.create(rb.host, { model: null, theme: codeTheme(), automaticLayout: true, minimap: { enabled: false }, fontSize: state.settings.codeFontSize || 14, tabSize: 2, insertSpaces: true, scrollBeyondLastLine: false, wordWrap: 'on', bracketPairColorization: { enabled: true }, smoothScrolling: !calmMotion(), quickSuggestions: { other: true, comments: false, strings: false }, fixedOverflowWidgets: true });
    e.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.Enter, () => rRunHere());
    e.addCommand(m.KeyMod.CtrlCmd | m.KeyMod.Shift | m.KeyCode.Enter, () => rRunAll());
    e.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.KeyS, () => { rSaveAll().then(() => toast('Saved.')); });
    e.addCommand(m.KeyCode.F1, () => { const p = e.getPosition(), w = RTalk.wordAt(e.getModel().getLineContent(p.lineNumber), p.column - 1); if (w) rHelpAsk(w); });
    e.addCommand(m.KeyMod.Alt | m.KeyCode.Minus, () => e.trigger('r', 'type', { text: ' <- ' })); // as in RStudio
    e.addCommand(m.KeyMod.CtrlCmd | m.KeyMod.Shift | m.KeyCode.KeyM, () => e.trigger('r', 'type', { text: ' |> ' }));
  }
  // in a report, only the lines of the chunk the caret is in
  function rChunkAt(text, line) { const p = RTalk.report(text).parts.filter((x) => x.code != null); return p.find((x) => line >= x.line && line <= x.line + x.code.split('\n').length) || null; }
  function rRunHere() {
    const t = rTab(), e = rb.editor; if (!t || !e || t.kind !== 'script') return;
    const sel = e.getSelection(), text = t.model.getValue(), name = t.path.split('/').pop();
    if (sel && !sel.isEmpty()) { rSend(t.model.getValueInRange(sel), { first: sel.startLineNumber, file: name }); return; }
    const line = e.getPosition().lineNumber; let code = text, off = 0;
    if (/\.rmd$/i.test(t.path)) { const c = rChunkAt(text, line); if (!c) { toast('Put the caret in a chunk of code.'); return; } code = c.code; off = c.line - 1; }
    const s = RTalk.statementAt(code, line - off); if (!s) return;
    rSend(code.split('\n').slice(s.from - 1, s.to).join('\n'), { first: s.from + off, file: name });
    const n = Math.min(s.next + off, t.model.getLineCount()); e.setPosition({ lineNumber: n, column: 1 }); e.revealLineInCenterIfOutsideViewport(n);
  }
  async function rRunAll() {
    const t = rTab(); if (!t || t.kind !== 'script') return;
    const text = t.model.getValue(), name = t.path.split('/').pop();
    if (!/\.rmd$/i.test(t.path)) { rSend(text, { file: name }); return; }
    for (const c of RTalk.report(text).parts) if (c.code != null && c.opts.eval && !await rSend(c.code, { first: c.line, file: name })) return;
  }
  function rSend(code, opts = {}) { if (!code.trim()) return Promise.resolve(true); return rRun(code, opts); }

  // completion, from R itself, in the editor and the console
  async function rComplete(line, pos) { if (rx.state !== 'ready') return null; return rAsk((n) => `.hw$complete(${RTalk.quote(line)}, ${pos}, ${n})`); }
  function rProvide(monaco) {
    if (rb.provider) return; rb.provider = true;
    monaco.languages.registerCompletionItemProvider('r', { triggerCharacters: ['$', '@', ':', '('], provideCompletionItems: async (model, at) => {
      if (!rb.tabs.some((t) => t.model === model)) return { suggestions: [] };
      const m = await rComplete(model.getLineContent(at.lineNumber), at.column - 1); if (!m) return { suggestions: [] };
      const from = at.column - (m.token || '').length, range = { startLineNumber: at.lineNumber, endLineNumber: at.lineNumber, startColumn: from, endColumn: at.column };
      return { suggestions: m.list.map((l) => ({ label: l, insertText: l, range, kind: monaco.languages.CompletionItemKind[/=$/.test(l) ? 'Property' : /[$@]/.test(l) ? 'Field' : /::$/.test(l) ? 'Module' : 'Function'] })) };
    } });
  }

  // ----- the console -----
  function rStateText() {
    const pc = rKind() === 'pc', name = pc ? 'R on this PC' : 'Built-in R', v = rx.info ? ` ${rx.info.version}` : '';
    return { off: `${name}: not started`, starting: `${name} is starting…`, ready: `${name}${v}`, busy: `${name}${v} is working…`, failed: `${name} is not running` }[rx.state];
  }
  function rPaintState() {
    const h = $('#view .rb-chead'); if (!h) return;
    const kind = rBtn('btn ghost rb-kind', `${rStateText()} ▾`, 'Which R runs your code', (e) => { const r = e.currentTarget.getBoundingClientRect(); rKindMenu(r.left, r.bottom + 4); });
    kind.dataset.state = rx.state; h.replaceChildren(el('i', `rb-dot ${rx.state}`), kind, el('div', 'spacer'));
    if (rx.state === 'busy' || rx.state === 'starting') h.append(rBtn('btn ghost danger-text', '■ Stop', 'Stops what R is doing. Variables from before this run come back', () => rStop()));
    else if (rx.state === 'failed' || rx.state === 'off') h.append(rBtn('btn primary', 'Start', '', () => rStart(true)));
    else h.append(rBtn('btn ghost', 'Restart', 'A clean R: without variables or packages', () => (rx.vars.length ? askConfirm(`Restart R? Its ${rx.vars.length} variables go. Scripts and plots stay.`, 'Restart', () => rRestart()) : rRestart())));
    h.append(rBtn('btn ghost', 'Clear', 'Empties this list. R keeps its variables', () => { rb.out.replaceChildren(); rb.lines = 0; }));
    $('#view .rb').dataset.state = rx.state; const inp = rb.input; if (inp) inp.placeholder = rx.state === 'busy' ? 'R is working. What you type now runs after it' : 'Type R code and press Enter';
  }
  function rKindMenu(x, y) {
    const s = rx.pcStatus, pc = rKind() === 'pc';
    showMenu(x, y, [
      { label: `${pc ? '' : '✓ '}Built-in R (offline, cannot touch your files)`, fn: () => rKindSet('box') },
      s && s.found ? { label: `${pc ? '✓ ' : ''}R on this PC (can do whatever a program can)`, fn: () => rKindSet('pc') } : { label: 'R on this PC: not found', disabled: true, fn() {} },
      null,
      { label: 'Pick another R on this PC…', fn: () => rPcPick('program') },
      ...(s && s.allowed ? [{ label: 'No longer allow the R on this PC', fn: async () => { rx.pcStatus = await api.rForbid(); if (rKind() === 'pc') rKindSet('box'); } }] : []),
    ]);
  }
  function rKindSet(k) { if (rKind() === k && rAlive()) return; rx.queue = []; rEnd(); rx.keep = null; rx.pkgs = []; rx.kept = null; rx.vars = []; rx.files = []; rb.pkgs = null; if (k === 'pc') state.settings.rKind = 'pc'; else delete state.settings.rKind; save(); rPaintPanes(); rStart(); }
  async function rPcPick(what) { try { rx.pcStatus = await api.rPick(what); if (rKind() === 'pc' && rAlive()) { toast('This holds from the next start of R.'); } rPaintState(); rPaintFiles(); } catch (e) { toast(String(e && e.message || e)); } }

  // one line of R's answer: kinds src, text, warn, msg, err, note
  function rLine(cls, text) {
    if (!rb.out) return null;
    const at = rb.out, down = at.scrollHeight - at.scrollTop - at.clientHeight < 30;
    let box = at.lastElementChild;
    if (cls !== 'text' || !box || !box.classList.contains('r-text') || box.textContent.length > 20000) { box = el('pre', `r-${cls}`); at.append(box); rb.lines++; }
    if (cls === 'text') {
      // a progress bar goes back to the start of its line and writes over it
      let all = box.textContent + text.replace(R_COLOUR, '');
      if (/\r(?!\n)/.test(all)) all = all.split('\n').map((l) => l.replace(/\r$/, '').split('\r').reduce((a, b) => b + a.slice(b.length), '')).join('\n') + (all.endsWith('\r') ? '\r' : '');
      box.textContent = all;
    } else box.textContent = text;
    while (at.childElementCount > R_LINES_MAX / 4) at.firstElementChild.remove();
    if (down) at.scrollTop = at.scrollHeight;
    return box;
  }
  const rSay = (kind, text) => rLine(kind, text);
  function rConsoleHear(m) {
    if (m.t === 'text') rLine('text', m.m);
    else if (m.t === 'src') rLine('src', m.code.map((l, i) => `${i ? '+' : '>'} ${l}`).join('\n'));
    else if (m.t === 'warn') rLine('warn', `Warning${m.call ? ` in ${m.call}` : ''}: ${m.m}`);
    else if (m.t === 'msg') rLine('msg', m.m);
    else if (m.t === 'toomuch') rLine('note', 'That is over 4 million letters. The rest of this run is not shown; R goes on working.');
    else if (m.t === 'rtable') rLine('text', `${m.rows} rows`);
    else if (m.t === 'err') {
      const b = rLine('err', `Error${m.call ? ` in ${m.call}` : ''}: ${m.m}`); if (!b) return;
      if (m.line) { b.dataset.line = String(m.line); b.title = `Line ${m.line}. Click to go there`; }
      if (m.trace && m.trace.length > 1) { const d = el('details', 'r-trace'); d.append(el('summary', null, 'How it got there'), el('pre', null, m.trace.map((x, i) => `${m.trace.length - i}: ${x}`).join('\n'))); rb.out.append(d); }
      if (m.need) { const r = el('div', 'r-need'); r.append(rBtn('btn', `Install ${m.need}`, 'Needs internet', () => rInstall([m.need]))); rb.out.append(r); }
      rb.out.scrollTop = rb.out.scrollHeight;
    }
  }
  function rOutClick(e) { const r = e.target.closest('[data-line]'); if (!r || !rb.editor || String(getSelection())) return; const n = Number(r.dataset.line); rb.editor.revealLineInCenter(n); rb.editor.setPosition({ lineNumber: n, column: 1 }); rb.editor.focus(); }
  function rConsoleRun(code) {
    if (rb.history[rb.history.length - 1] !== code) { rb.history.push(code); if (rb.history.length > R_HISTORY_MAX) rb.history.shift(); }
    rb.histAt = rb.history.length; if (rb.out) rb.out.scrollTop = rb.out.scrollHeight;
    return rRun(code, {});
  }
  function rInputWire(inp) {
    const fit = () => { inp.style.height = 'auto'; inp.style.height = `${Math.min(180, inp.scrollHeight)}px`; }, put = (v) => { inp.value = v; fit(); inp.setSelectionRange(v.length, v.length); };
    inp.oninput = () => { fit(); rCompClose(); };
    inp.onblur = () => setTimeout(rCompClose, 150);
    inp.onkeydown = async (e) => {
      e.stopPropagation(); // the app's one-letter shortcuts
      if (rb.comp && rCompKey(e)) return;
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { const code = inp.value; if (!code.trim()) return e.preventDefault(); if (!RTalk.whole(code)) return undefined; e.preventDefault(); put(''); rConsoleRun(code.replace(/\s+$/, '')); return undefined; }
      if (e.key === 'ArrowUp' && !inp.value.slice(0, inp.selectionStart).includes('\n') && rb.histAt > 0) { e.preventDefault(); if (rb.histAt === rb.history.length) rb.saved = inp.value; put(rb.history[--rb.histAt]); return undefined; }
      if (e.key === 'ArrowDown' && !inp.value.slice(inp.selectionEnd).includes('\n') && rb.histAt < rb.history.length) { e.preventDefault(); rb.histAt++; put(rb.histAt === rb.history.length ? rb.saved || '' : rb.history[rb.histAt]); return undefined; }
      if (e.key.toLowerCase() === 'l' && e.ctrlKey) { e.preventDefault(); rb.out.replaceChildren(); rb.lines = 0; return undefined; }
      if (e.key === 'Escape') { if (rx.state === 'busy') { e.preventDefault(); rStop(); } else if (inp.value) { e.preventDefault(); put(''); } return undefined; }
      if (e.key === 'Tab' && !e.shiftKey && inp.selectionStart && inp.value.trim()) {
        e.preventDefault(); const line = inp.value.slice(0, inp.selectionStart).split('\n').pop(), m = await rComplete(line, line.length); if (!m || !m.list.length) return undefined;
        if (m.list.length === 1) rCompPut(m.token, m.list[0]); else rCompShow(m);
      }
      return undefined;
    };
    setTimeout(fit);
  }
  function rCompPut(token, full) { const i = rb.input, a = i.selectionStart; i.setRangeText(full, a - token.length, a, 'end'); rCompClose(); i.focus(); i.style.height = 'auto'; i.style.height = `${Math.min(180, i.scrollHeight)}px`; }
  function rCompClose() { if (rb.comp) { rb.comp.node.remove(); rb.comp = null; } }
  function rCompShow(m) { rCompClose(); const node = el('div', 'rb-comp'); node.setAttribute('role', 'listbox'); m.list.slice(0, 60).forEach((l, i) => { const b = rBtn('', l, '', () => rCompPut(m.token, l)); b.setAttribute('role', 'option'); b.tabIndex = -1; b.onmousedown = (e) => e.preventDefault(); if (!i) b.classList.add('on'); node.append(b); }); rb.input.parentElement.append(node); rb.comp = { node, m, at: 0 }; }
  function rCompKey(e) {
    const c = rb.comp, all = [...c.node.children], to = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (to || e.key === 'Tab') { e.preventDefault(); all[c.at].classList.remove('on'); c.at = (c.at + (to || (e.shiftKey ? -1 : 1)) + all.length) % all.length; all[c.at].classList.add('on'); all[c.at].scrollIntoView({ block: 'nearest' }); return true; }
    if (e.key === 'Enter') { e.preventDefault(); rCompPut(c.m.token, c.m.list[c.at]); return true; }
    if (e.key === 'Escape') { e.preventDefault(); rCompClose(); return true; }
    return false;
  }
