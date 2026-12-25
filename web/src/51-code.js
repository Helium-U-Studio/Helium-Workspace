  // ---------- code blocks (2.7): Monaco, the editor inside VS Code, bundled offline ----------
  // In documents, Life Notes and event descriptions a code block is <pre data-lang="…"> holding
  // plain text. It is shown coloured (Monaco's colorize) and edited in a full Monaco editor with a
  // language picker; "Open in VS Code" hands a copy to VS Code and "Bring back" reads it again.
  // Monaco (web/vendor/monaco, MIT) is only loaded the first time a code block is shown.
  const CODE_LANGS = [['luau', 'Luau', 'lua', 'luau'], ['lua', 'Lua', 'lua', 'lua'], ['javascript', 'JavaScript', 'javascript', 'js'], ['typescript', 'TypeScript', 'typescript', 'ts'],
    ['python', 'Python', 'python', 'py'], ['rust', 'Rust', 'rust', 'rs'], ['c', 'C', 'c', 'c'], ['cpp', 'C++', 'cpp', 'cpp'], ['csharp', 'C#', 'csharp', 'cs'], ['java', 'Java', 'java', 'java'],
    ['go', 'Go', 'go', 'go'], ['html', 'HTML', 'html', 'html'], ['css', 'CSS', 'css', 'css'], ['json', 'JSON', 'json', 'json'], ['markdown', 'Markdown', 'markdown', 'md'], ['sql', 'SQL', 'sql', 'sql'],
    ['shell', 'Shell', 'shell', 'sh'], ['powershell', 'PowerShell', 'powershell', 'ps1'], ['r', 'R', 'r', 'r'], ['yaml', 'YAML', 'yaml', 'yaml'], ['xml', 'XML', 'xml', 'xml'], ['plaintext', 'Plain text', 'plaintext', 'txt']];
  const CODE_LANG_IDS = new Set(CODE_LANGS.map((l) => l[0]));
  const codeLang = (id) => CODE_LANGS.find((l) => l[0] === id) || CODE_LANGS[CODE_LANGS.length - 1];
  const CODE_MAX = 200000; // characters in one block
  let monacoP = null;
  const monacoErrors = [];
  // Monaco's workers, straight from the app's own files (its default wraps them in blob: URLs,
  // which the app's content security policy does not allow). Names are those of the bundled build.
  const MONACO_WORKERS = { editor: 'editor.worker-Dpo8bqBT.js', json: 'json.worker-BJDtq78O.js', css: 'css.worker-lEaMCAnc.js', html: 'html.worker-rsc3ukne.js', ts: 'ts.worker-UVPVlqGu.js' };
  function monacoWorker(label) {
    const k = label === 'json' ? 'json' : ['css', 'scss', 'less'].includes(label) ? 'css' : ['html', 'handlebars', 'razor'].includes(label) ? 'html' : ['typescript', 'javascript'].includes(label) ? 'ts' : 'editor';
    const w = new Worker(new URL(`vendor/monaco/vs/assets/${MONACO_WORKERS[k]}`, document.baseURI), { type: 'module', name: label });
    w.addEventListener('error', (e) => { monacoErrors.push(`${label}: ${e.message || e.type}`); });
    return w;
  }
  // a disposed editor cancels its pending work with a "Canceled" rejection: not an error
  window.addEventListener('unhandledrejection', (e) => { if (e.reason && e.reason.name === 'Canceled') e.preventDefault(); });
  function loadMonaco() {
    if (monacoP) return monacoP;

    monacoP = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/monaco/vs/loader.js';
      s.onload = () => {
        try {
          window.require.config({ paths: { vs: 'vendor/monaco/vs' } });
          window.require(['vs/editor/editor.main'], () => {
            // editor.main sets its own MonacoEnvironment, which makes workers from blob: URLs that
            // the app's content security policy refuses; ours loads the same files directly
            window.MonacoEnvironment = { getWorker: (_id, label) => monacoWorker(label) };
            resolve(window.monaco);
          }, reject);
        } catch (e) { reject(e); }
      };
      s.onerror = () => reject(new Error('The code editor could not load.'));
      document.head.append(s);
    }).catch((e) => { monacoP = null; throw e; });
    return monacoP;
  }
  const codeTheme = () => (document.body.classList.contains('hc') ? (document.body.classList.contains('light') ? 'hc-light' : 'hc-black') : document.body.classList.contains('light') ? 'vs' : 'vs-dark');
  // the text of a code block, with line breaks however they were stored
  function codeTextOf(pre) {
    let out = '';
    const walk = (n) => {
      for (const ch of n.childNodes) {
        if (ch.nodeType === 3) out += ch.data;
        else if (ch.nodeName === 'BR') out += '\n';
        else { walk(ch); if (ch.nodeName === 'DIV' && !out.endsWith('\n')) out += '\n'; }
      }
    };
    walk(pre);
    return out.replace(/\u200b/g, '').slice(0, CODE_MAX);
  }
  // shows the code blocks inside a rich-text body coloured and clickable
  function codeUpgrade(body) {
    const blocks = [...body.querySelectorAll('pre[data-lang]')];
    if (!blocks.length) return;
    for (const pre of blocks) {
      pre.contentEditable = 'false';
      pre.classList.add('code-block');
      pre.tabIndex = 0;
      pre.title = `${codeLang(pre.dataset.lang)[1]} · click to edit`;
      pre.onclick = () => codeEdit(pre, body);
      pre.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); codeEdit(pre, body); } };
    }
    loadMonaco().then((monaco) => {
      monaco.editor.setTheme(codeTheme()); // else the first block of a dark page has the colours of a light one
      for (const pre of blocks) {
        if (!pre.isConnected) continue;
        const text = codeTextOf(pre);
        monaco.editor.colorize(text, codeLang(pre.dataset.lang)[2], { tabSize: 4 }).then((html) => { if (pre.isConnected) pre.innerHTML = html; }).catch(() => {});
      }
    }).catch(() => { /* shown as plain text */ });
  }
  // code that is only read: coloured, and with a button to copy it
  function codePaint(body) {
    for (const pre of body.querySelectorAll('pre')) {
      const text = codeTextOf(pre), copy = el('button', 'code-copy', 'Copy');
      copy.type = 'button';
      copy.onclick = () => navigator.clipboard.writeText(text).then(() => { copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy'; }, 1200); }, () => toast('Could not copy it.'));
      const box = el('div', 'code-box');
      pre.replaceWith(box); box.append(pre, copy);
      if (!pre.dataset.lang || pre.dataset.lang === 'plaintext' || text.length > CODE_MAX / 4) continue;
      loadMonaco().then((monaco) => { if (!pre.isConnected) return null; monaco.editor.setTheme(codeTheme()); return monaco.editor.colorize(text, codeLang(pre.dataset.lang)[2], { tabSize: 4 }); }).then((html) => { if (html && pre.isConnected) pre.innerHTML = html; }).catch(() => { /* shown as plain text */ });
    }
  }
  // a new block at the caret, then straight into the editor
  function codeInsert(body) {
    if (!body) return;
    body.focus();
    document.execCommand('insertHTML', false, '<pre data-lang="luau" data-new="1">\u200b</pre><p><br></p>');
    const pre = body.querySelector('pre[data-new]');
    if (!pre) return;
    pre.removeAttribute('data-new');
    codeEdit(pre, body);
  }
  // the full editor: Monaco with a language picker, Save, Copy, VS Code
  async function codeEdit(pre, body) {
    const over = el('div', 'overlay code-overlay');
    const box = el('div', 'modal code-modal');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Code editor');
    const head = el('div', 'modal-head');
    const lang = el('select', 'input'); lang.setAttribute('aria-label', 'Language');
    for (const [id, label] of CODE_LANGS) lang.append(new Option(label, id));
    lang.value = CODE_LANG_IDS.has(pre.dataset.lang) ? pre.dataset.lang : 'plaintext';
    const vs = el('button', 'btn ghost', 'Open in VS Code'); vs.type = 'button';
    vs.title = 'Opens a copy in VS Code. Press “Bring back” here to take its changes';
    const back = el('button', 'btn ghost', 'Bring back'); back.type = 'button'; back.hidden = true;
    const copy = el('button', 'btn ghost', 'Copy'); copy.type = 'button';
    const del = el('button', 'btn ghost danger-text', 'Remove block'); del.type = 'button';
    const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button';
    const ok = el('button', 'btn primary', 'Save'); ok.type = 'button';
    head.append(el('h2', null, 'Code'), lang, vs, back, copy, el('div', 'spacer'), del, cancel, ok);
    const host = el('div', 'code-host');
    const note = el('p', 'set-hint code-note', 'Loading the editor…');
    note.setAttribute('aria-live', 'polite');
    box.append(head, host, note);
    over.append(box);
    document.body.append(over);
    let editor = null, fallback = null, vsPath = '';
    const text0 = codeTextOf(pre);
    const value = () => (editor ? editor.getValue() : fallback ? fallback.value : text0).slice(0, CODE_MAX);
    const close = () => { if (editor) { const model = editor.getModel(); editor.setModel(null); editor.dispose(); if (model) model.dispose(); } over.remove(); body.focus(); };
    over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } if (e.key === 's' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ok.click(); } });
    try {
      const monaco = await loadMonaco();
      editor = monaco.editor.create(host, { value: text0, language: codeLang(lang.value)[2], theme: codeTheme(), automaticLayout: true, minimap: { enabled: true }, fontSize: 14, tabSize: 4, scrollBeyondLastLine: false, wordWrap: 'off' });
      editor.focus();
      note.textContent = 'Ctrl + S saves · Escape closes';
    } catch (e) {
      // the editor did not load: a plain box still works
      fallback = el('textarea', 'input code-fallback'); fallback.value = text0; fallback.spellcheck = false;
      host.append(fallback); fallback.focus();
      note.textContent = `The full editor could not load (${String(e && e.message || e)}); this plain box works the same.`;
    }
    lang.onchange = () => { if (editor) window.monaco.editor.setModelLanguage(editor.getModel(), codeLang(lang.value)[2]); };
    copy.onclick = () => (api ? api.copyText(value()) : navigator.clipboard.writeText(value())).then(() => toast('Code copied.')).catch(() => toast('Could not copy.'));
    vs.onclick = async () => {
      if (!api || !api.codeToVscode) return toast('This needs the desktop app.');
      try {
        const name = (body.closest('.life-post') ? 'Life note' : 'Helium code') + ' ' + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
        vsPath = await api.codeToVscode(name, codeLang(lang.value)[3], value());
        back.hidden = false;
        note.textContent = 'Opened a copy in VS Code. Save it there, then press “Bring back”. (If VS Code is not installed, the file opens in your usual editor.)';
      } catch (e) { toast(String(e && e.message || e)); }
    };
    back.onclick = async () => {
      try { const t = await api.codeFromVscode(vsPath); if (editor) editor.setValue(t); else if (fallback) fallback.value = t; note.textContent = 'Brought back the changes from VS Code. Save to keep them.'; } catch (e) { toast(String(e && e.message || e)); }
    };
    del.onclick = () => { pre.remove(); body.dispatchEvent(new Event('input', { bubbles: true })); close(); };
    cancel.onclick = () => { if (!codeTextOf(pre).trim() && !text0.trim()) pre.remove(); body.dispatchEvent(new Event('input', { bubbles: true })); close(); };
    ok.onclick = () => {
      pre.dataset.lang = lang.value;
      pre.textContent = value();
      body.dispatchEvent(new Event('input', { bubbles: true })); // the page it is on saves as usual
      close();
      codeUpgrade(body);
    };
  }
  window.heliumDiagnostics.code = { errors: () => [...monacoErrors], load: () => loadMonaco().then(() => true, (e) => String(e)), langs: () => CODE_LANGS.map((l) => l[0]) };
