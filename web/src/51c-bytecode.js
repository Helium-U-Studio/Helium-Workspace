  // ---------- Library › Code: what the code compiles to (3.5.0) ----------
  // Beside the editor: the bytecode of the open file, linked to its lines. Luau comes from luau-lsp,
  // which ships with Helium; Python and Rust from the compiler on this computer (bytecode.rs). The
  // code is compiled and never run. bytecode.js reads the text; what is shown is text only.
  // Ownership: bcUI holds the last answer; its one timer is cleared when the pane goes. The editor's
  // lines are marked through one set of decorations, emptied then as well.
  const BC_WAIT_MS = 450; // after the last key
  const BC_FORMS = {
    luau: [['bytecode', 'Bytecode'], ['native', 'Native code (x64)'], ['arm', 'Native code (ARM)'], ['remarks', 'Compiler’s remarks']],
    python: [['bytecode', 'Bytecode']], rust: [['mir', 'Middle form (MIR)'], ['asm', 'Assembly']],
  };
  const BC_LEVELS = { luau: [['1', 'O1 (Roblox Studio)'], ['2', 'O2 (live games)'], ['0', 'O0 (nothing)']], python: [['0', 'As written'], ['1', 'Without assert']], rust: [['0', 'Debug'], ['2', 'Release (O2)'], ['3', 'O3']] };
  const bcUI = { on: false, form: {}, level: {}, timer: 0, turn: 0, read: null, path: '', marks: null, moves: null };

  const bcLang = (t) => (t ? lspLangOf(t.path) || ({ lua: 'luau', python: 'python', rust: 'rust' })[t.lang] || '' : '');
  function bcToggle() { bcUI.on = !bcUI.on; if (!bcUI.on) bcLeave(); renderLibrary(); }
  function bcLeave() { clearTimeout(bcUI.timer); bcUI.turn++; if (bcUI.marks) bcUI.marks.clear(); if (bcUI.moves) bcUI.moves.dispose(); bcUI.marks = bcUI.moves = bcUI.read = null; }

  // the pane, put beside the editor by renderCode
  function bcPane() {
    const pane = el('div', 'bc-pane'), bar = el('div', 'bc-bar'), body = el('div', 'bc-body');
    pane.setAttribute('aria-label', 'Compiled code'); body.tabIndex = 0;
    body.addEventListener('click', (e) => { const r = e.target.closest('[data-line]'); if (r && cl.editor) { const n = Number(r.dataset.line); cl.editor.revealLineInCenterIfOutsideViewport(n); cl.editor.setPosition({ lineNumber: n, column: 1 }); } });
    pane.append(bar, body);
    return pane;
  }
  // called when another file is shown, when its text changed and when the pane opens
  function bcChanged(now = false) {
    if (!bcUI.on || !$('#view .bc-pane')) return;
    if (!bcUI.moves && cl.editor) bcUI.moves = cl.editor.onDidChangeCursorPosition(() => bcFollow());
    clearTimeout(bcUI.timer);
    if (now) bcAsk(); else bcUI.timer = setTimeout(bcAsk, BC_WAIT_MS);
  }
  async function bcAsk() {
    const pane = $('#view .bc-pane'), t = codeActive();
    if (!pane) return;
    const lang = bcLang(t), turn = ++bcUI.turn, forms = BC_FORMS[lang], bar = pane.querySelector('.bc-bar'), body = pane.querySelector('.bc-body');
    const tell = (text) => { bcUI.read = null; if (bcUI.marks) bcUI.marks.clear(); body.replaceChildren(el('p', 'set-hint', text)); };
    if (!forms) { bar.replaceChildren(el('b', null, 'Compiled code')); return tell(t ? 'Luau, Python and Rust files can be shown here. JavaScript and most other languages have no compiled form that can be read without running the code.' : 'Open a file first.'); }
    const form = forms.some(([f]) => f === bcUI.form[lang]) ? bcUI.form[lang] : forms[0][0], level = bcUI.level[lang] || BC_LEVELS[lang][0][0];
    if (bcUI.path !== `${t.path}|${form}|${level}`) {
      const find = el('input', 'plain-input bc-find'); find.type = 'search'; find.placeholder = 'Find'; find.setAttribute('aria-label', 'Find in the compiled code'); find.oninput = () => bcFind(find.value); find.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') bcFind(find.value, e.shiftKey ? -1 : 1); };
      bar.replaceChildren(...(forms.length > 1 ? [shPick('lib-sort', 'What to show', forms, form, (v) => { bcUI.form[lang] = v; bcAsk(); })] : [el('b', null, 'Bytecode')]), shPick('lib-sort', 'Optimisation', BC_LEVELS[lang], level, (v) => { bcUI.level[lang] = v; bcAsk(); }), find);
      const copy = el('button', 'btn ghost wg-mini', 'Copy'); copy.type = 'button'; copy.onclick = () => { if (bcUI.read) navigator.clipboard.writeText(bcUI.read.text).then(() => toast('Copied.'), () => toast('Could not copy.')); };
      const x = el('button', 'icon-btn', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Close the compiled code'); x.onclick = bcToggle; bar.append(copy, x);
      bcUI.path = `${t.path}|${form}|${level}`; tell('Compiling…');
    }
    let text;
    try { text = lang === 'luau' ? await bcLuau(t, form, Number(level)) : await api.codeBytecode(lang, form, Number(level), t.model.getValue()); } catch (e) { if (turn === bcUI.turn) tell(String(e && e.message || e)); return undefined; }
    if (turn !== bcUI.turn || !body.isConnected) return undefined; // another file, or newer text
    if (!String(text).trim()) return tell(form === 'native' || form === 'arm' ? 'Nothing here becomes native code. Only functions do, not lines that run once.' : 'Nothing to show: the file has no code yet.');
    const r = Bytecode.read(form === 'remarks' || form === 'native' || form === 'arm' ? 'other' : lang, text);
    if (r.error) { // the last good listing stays while something is half typed
      let note = body.querySelector('.bc-wrong'); if (!note) { note = el('button', 'bc-wrong'); note.type = 'button'; body.prepend(note); if (!bcUI.read) body.replaceChildren(note); }
      note.dataset.line = String(r.errorLine); note.textContent = `Line ${r.errorLine}: ${r.error}`; return undefined;
    }
    bcUI.read = { ...r, text, lang }; bcShow(body, r, lang, form); bcFollow(); return undefined;
  }
  // luau-lsp's own requests; the server is the one the editor already uses
  async function bcLuau(t, form, level) {
    if (t.lsp === undefined || !t.lsp) lspOpened(t);
    let s = null; for (let i = 0; i < 60; i++) { s = t.lsp && lspUI.sessions.get(t.lsp); if (s && s.state !== 'starting') break; await new Promise((r) => setTimeout(r, 100)); }
    if (!s || s.state !== 'ready') throw new Error(lspOn('luau') ? 'The Luau helper is not running. Open the file again.' : 'The Luau helper is switched off. Press Luau at the bottom of the editor to turn it on.');
    if (!s.docs.has(t.path)) lspSendOpen(s, t); if (lspUI.timers.has(t.path)) { clearTimeout(lspUI.timers.get(t.path)); lspUI.timers.delete(t.path); lspSendChange(t); }
    const what = { textDocument: { uri: Lsp.uriOf(t.path) }, optimizationLevel: level };
    if (form === 'bytecode') return s.client.request('luau-lsp/bytecode', what);
    if (form === 'remarks') return s.client.request('luau-lsp/compilerRemarks', what);
    return s.client.request('luau-lsp/codeGen', { ...what, codeGenTarget: form === 'arm' ? 'a64' : 'x64_windows' });
  }
  function bcShow(body, r, lang, form) {
    const top = body.scrollTop, list = document.createDocumentFragment(), many = r.functions.length;
    if (many > 1) { const jump = shPick('lib-sort bc-jump', 'Go to a function', [['', `${many} functions, ${r.functions.reduce((a, f) => a + f.ops, 0)} instructions`], ...r.functions.map((f, i) => [String(i), `${f.name} (${f.ops})`])], '', (v) => { if (v) body.querySelector(`[data-fn="${v}"]`).scrollIntoView({ block: 'start' }); jump.value = ''; }); list.append(jump); }
    let fn = 0;
    for (const l of r.lines) {
      const row = el('div', `bc-${l.kind}`);
      if (l.kind === 'fn') { row.dataset.fn = String(fn++); row.textContent = l.text; } else if (l.kind === 'src') { row.append(el('i', null, String(l.line)), el('span', null, l.text)); } else if (l.op) {
        const at = l.text.indexOf(l.op), why = Bytecode.meaning(lang, l.op), op = el('b', null, l.op); if (why) { op.title = why; op.classList.add('known'); }
        row.append(l.text.slice(0, at), op, l.text.slice(at + l.op.length));
      } else row.textContent = l.kind === 'note' ? `Compiler: ${l.text}` : l.text;
      if (l.line) row.dataset.line = String(l.line);
      list.append(row);
    }
    if (r.cut) list.append(el('p', 'set-hint', `Only the first ${Bytecode.LINES_MAX.toLocaleString('en-GB')} of ${r.cut.toLocaleString('en-GB')} lines are shown. Copy gives all of them.`));
    if (form === 'native' || form === 'arm') list.prepend(el('p', 'set-hint', 'What a script with --!native becomes. Roblox compiles it on the player’s own computer.'));
    body.classList.toggle('plain', form === 'remarks'); body.replaceChildren(list); body.scrollTop = top;
  }
  // the instructions of the line the caret is on
  function bcFollow() {
    const body = $('#view .bc-body'); if (!body || !bcUI.read || !cl.editor) return;
    const pos = cl.editor.getPosition(), n = pos ? pos.lineNumber : 0, on = [...body.querySelectorAll(`[data-line="${n}"]`)];
    for (const o of body.querySelectorAll('.here')) o.classList.remove('here'); for (const o of on) o.classList.add('here');
    if (on.length && document.activeElement !== body && !body.contains(document.activeElement)) { const b = body.getBoundingClientRect(), r = on[0].getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom) body.scrollTop += r.top - b.top - b.height / 3; }
    if (!bcUI.marks) bcUI.marks = cl.editor.createDecorationsCollection([]);
    bcUI.marks.set(on.length ? [{ range: new cl.monaco.Range(n, 1, n, 1), options: { isWholeLine: true, className: 'bc-from' } }] : []);
  }
  function bcFind(text, step = 0) {
    const body = $('#view .bc-body'), q = text.trim().toLowerCase(); if (!body) return;
    const was = body.querySelector('.found'); if (was) was.classList.remove('found'); if (!q) return;
    const hits = [...body.children].filter((r) => r.textContent.toLowerCase().includes(q)); if (!hits.length) return;
    const at = was ? hits.indexOf(was) : -1, hit = hits[at < 0 ? 0 : (at + step + hits.length) % hits.length]; hit.classList.add('found'); hit.scrollIntoView({ block: 'center' });
  }
  window.heliumDiagnostics.bytecode = () => ({ on: bcUI.on, functions: bcUI.read ? bcUI.read.functions : null, rows: document.querySelectorAll('#view .bc-op').length, here: [...document.querySelectorAll('#view .bc-op.here')].map((r) => r.textContent.trim()) });
