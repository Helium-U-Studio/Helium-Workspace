  // ---------- Library › Code: language servers (2.9 item 25) ----------
  // Luau (luau-lsp, shipped with Helium), Rust (rust-analyzer) and Python (pyright or pylsp) when
  // they are installed. JavaScript and TypeScript already have the editor's own checker.
  // Rust starts and talks to the server (lsp.rs); this part keeps one session per language for
  // the folder the Code tab works in, sends the open files to it, and turns its answers into
  // the editor's suggestions, hover notes, red underlines, go-to-definition and parameter hints.
  // Ownership: lspUI.sessions holds the sessions (ended on a folder switch, when a server stops or
  // is idle for 10 minutes, and at exit by Rust); one change timeout per open file (cleared when
  // the file closes); the editor providers and the event listener are made once for the app.
  const LSP_LANGS = { luau: ['lua', 'luau'], rust: ['rs'], python: ['py', 'pyw'] };
  const LSP_NAMES = { luau: 'Luau', rust: 'Rust', python: 'Python' };
  const LSP_CHANGE_MS = 250;
  const LSP_MAX_TEXT = 4 << 20; // a bigger file is edited without a server
  const LSP_RECENT = 20; // messages kept for diagnostics, each cut to 2000 characters
  const lspUI = { sessions: new Map(), wired: false, timers: new Map(), byId: new Map(), recent: [], failed: new Map() };
  // which server, if any, a file goes to
  function lspLangOf(path) {
    const ext = (path.split('/').pop().toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
    return Object.keys(LSP_LANGS).find((l) => LSP_LANGS[l].includes(ext)) || '';
  }
  const lspOn = (lang) => !!lang && !(state.settings.codeLspOff || []).includes(lang);
  const lspTabOf = (rel) => cl.open.find((t) => t.path === rel);

  // the event listener and the editor providers, once
  function lspWire() {
    if (lspUI.wired || !api || !api.onLsp || !cl.monaco) return;
    lspUI.wired = true;
    api.onLsp((p) => {
      const s = p && lspUI.byId.get(p.id);
      if (!s) return;
      if (p.msg == null) return lspEnded(s, p.error || '');
      lspUI.recent.push(String(p.msg).slice(0, 2000));
      if (lspUI.recent.length > LSP_RECENT) lspUI.recent.shift();
      s.client.receive(p.msg);
    });
    const m = cl.monaco;
    const ready = (model) => {
      const t = cl.open.find((x) => x.model === model);
      const s = t && t.lsp && lspUI.sessions.get(t.lsp);
      return s && s.state === 'ready' && s.docs.has(t.path) ? { s, t } : null;
    };
    // the server must have the latest text before it is asked about it
    const flush = (t) => { if (lspUI.timers.has(t.path)) { clearTimeout(lspUI.timers.get(t.path)); lspUI.timers.delete(t.path); lspSendChange(t); } };
    const pos = (t, p) => ({ textDocument: { uri: Lsp.uriOf(t.path) }, position: Lsp.toLsp(p) });
    for (const id of ['lua', 'rust', 'python']) {
      m.languages.registerCompletionItemProvider(id, {
        triggerCharacters: ['.', ':', '"', "'", '/', '@'],
        async provideCompletionItems(model, p, ctx) {
          const r = ready(model); if (!r) return null;
          flush(r.t);
          const w = model.getWordUntilPosition(p);
          const word = { startLineNumber: p.lineNumber, endLineNumber: p.lineNumber, startColumn: w.startColumn, endColumn: w.endColumn };
          try {
            const res = await r.s.client.request('textDocument/completion', { ...pos(r.t, p), context: { triggerKind: ctx.triggerCharacter ? 2 : 1, triggerCharacter: ctx.triggerCharacter } });
            return { suggestions: Lsp.completions(res, word) };
          } catch { return null; }
        },
      });
      m.languages.registerHoverProvider(id, {
        async provideHover(model, p) {
          const r = ready(model); if (!r) return null;
          flush(r.t);
          try { return Lsp.hover(await r.s.client.request('textDocument/hover', pos(r.t, p))); } catch { return null; }
        },
      });
      m.languages.registerSignatureHelpProvider(id, {
        signatureHelpTriggerCharacters: ['(', ','],
        async provideSignatureHelp(model, p) {
          const r = ready(model); if (!r) return null;
          flush(r.t);
          try { const v = Lsp.signature(await r.s.client.request('textDocument/signatureHelp', pos(r.t, p))); return v ? { value: v, dispose() {} } : null; } catch { return null; }
        },
      });
      m.languages.registerDefinitionProvider(id, {
        async provideDefinition(model, p) {
          const r = ready(model); if (!r) return null;
          flush(r.t);
          try {
            const list = Lsp.locations(await r.s.client.request('textDocument/definition', pos(r.t, p)));
            // a place in this file, or in an open one, is shown directly; another file is opened
            return list.map((l) => { const o = lspTabOf(l.rel); return { uri: o ? o.model.uri : m.Uri.parse(Lsp.uriOf(l.rel)), range: l.range }; });
          } catch { return null; }
        },
      });
    }
    // go to definition in a file that is not open: open it in a tab, then show the place
    if (m.editor.registerEditorOpener) {
      m.editor.registerEditorOpener({
        openCodeEditor(_src, resource, where) {
          const rel = Lsp.relOf(resource.toString(true));
          if (rel == null) return false;
          codeOpenFile(rel).then(() => {
            if (!cl.editor || !where) return;
            const r = where.startLineNumber ? where : { startLineNumber: where.lineNumber, startColumn: where.column, endLineNumber: where.lineNumber, endColumn: where.column };
            cl.editor.setSelection(r); cl.editor.revealRangeInCenter(r);
          });
          return true;
        },
      });
    }
  }

  // the session for a language in the current folder, started when first needed
  function lspSession(lang) {
    const key = `${codeFolderId() || 'helium'}:${lang}`;
    let s = lspUI.sessions.get(key);
    if (s) return s;
    s = { key, lang, id: 0, state: 'starting', msg: '', note: '', docs: new Set(), client: null };
    lspUI.sessions.set(key, s);
    lspUI.failed.delete(lang);
    s.client = Lsp.client((text) => { if (s.id) api.lspSend(s.id, text).catch(() => {}); }, (method, params) => lspNotified(s, method, params));
    (async () => {
      try {
        const r = await api.lspStart(lang);
        if (lspUI.sessions.get(key) !== s) { api.lspStop(r.id); return; } // the folder changed meanwhile
        s.id = r.id; s.note = r.note || ''; s.sealed = !!r.sealed;
        lspUI.byId.set(s.id, s);
        const folder = { uri: Lsp.ROOT.slice(0, -1), name: 'code' };
        await s.client.request('initialize', { processId: null, clientInfo: { name: 'Helium Workspace' }, rootUri: folder.uri, workspaceFolders: [folder], capabilities: Lsp.CAPABILITIES });
        s.client.notify('initialized', {});
        s.state = 'ready';
        for (const t of cl.open) if (t.lsp === key) lspSendOpen(s, t);
      } catch (e) {
        s.state = 'failed';
        // the server's own reason, when it gave one as it ended, is the better one
        s.msg = lspUI.failed.get(lang) || String(e && e.message || e);
        lspUI.failed.set(lang, s.msg);
      }
      codePaintStatus();
    })();
    return s;
  }
  function lspNotified(s, method, params) {
    if (method === 'textDocument/publishDiagnostics' && params) {
      const t = lspTabOf(Lsp.relOf(params.uri));
      if (t && t.lsp === s.key && cl.monaco) cl.monaco.editor.setModelMarkers(t.model, 'lsp', Lsp.markers(params.diagnostics));
    }
  }
  function lspEnded(s, why) {
    lspUI.byId.delete(s.id);
    s.client.close();
    if (lspUI.sessions.get(s.key) === s) lspUI.sessions.delete(s.key);
    for (const t of cl.open) if (t.lsp === s.key) { if (cl.monaco && !t.model.isDisposed()) cl.monaco.editor.setModelMarkers(t.model, 'lsp', []); t.lsp = ''; }
    // a server that stops while files are open is started again the next time one is opened
    if (why) { lspUI.failed.set(s.lang, why); toast(`The ${LSP_NAMES[s.lang]} language server stopped: ${why}`); }
    codePaintStatus();
  }
  function lspSendOpen(s, t) {
    if (s.docs.has(t.path) || t.model.getValueLength() > LSP_MAX_TEXT) return;
    s.docs.add(t.path);
    t.lspVersion = 1;
    s.client.notify('textDocument/didOpen', { textDocument: { uri: Lsp.uriOf(t.path), languageId: s.lang, version: 1, text: t.model.getValue() } });
  }
  function lspSendChange(t) {
    const s = t.lsp && lspUI.sessions.get(t.lsp);
    if (!s || s.state !== 'ready' || !s.docs.has(t.path) || t.model.isDisposed()) return;
    t.lspVersion = (t.lspVersion || 1) + 1;
    s.client.notify('textDocument/didChange', { textDocument: { uri: Lsp.uriOf(t.path), version: t.lspVersion }, contentChanges: [{ text: t.model.getValue() }] });
  }

  // ---- called by Library › Code ----
  // a file was opened in a tab
  function lspOpened(t) {
    const lang = lspLangOf(t.path);
    if (!lspOn(lang) || !api || !api.lspStart || !window.Lsp) return;
    lspWire();
    const s = lspSession(lang);
    t.lsp = s.key;
    // one listener per file (it goes with the model); a restart only changes t.lsp
    if (!t.lspSub) {
      t.lspSub = t.model.onDidChangeContent(() => {
        if (!t.lsp) return;
        clearTimeout(lspUI.timers.get(t.path));
        lspUI.timers.set(t.path, setTimeout(() => { lspUI.timers.delete(t.path); lspSendChange(t); }, LSP_CHANGE_MS));
      });
    }
    if (s.state === 'ready') lspSendOpen(s, t);
  }
  // a tab is closing (before its model goes)
  function lspClosed(t) {
    clearTimeout(lspUI.timers.get(t.path)); lspUI.timers.delete(t.path);
    const s = t.lsp && lspUI.sessions.get(t.lsp);
    if (s && s.docs.delete(t.path) && s.state === 'ready') s.client.notify('textDocument/didClose', { textDocument: { uri: Lsp.uriOf(t.path) } });
    t.lsp = '';
  }
  function lspSaved(t) {
    const s = t.lsp && lspUI.sessions.get(t.lsp);
    if (s && s.state === 'ready' && s.docs.has(t.path)) s.client.notify('textDocument/didSave', { textDocument: { uri: Lsp.uriOf(t.path) } });
  }
  // a file was renamed: closed under the old name, opened under the new
  function lspRenamed(t, from) {
    const now = t.path; t.path = from; lspClosed(t); t.path = now;
    if (cl.monaco) cl.monaco.editor.setModelMarkers(t.model, 'lsp', []);
    lspOpened(t);
  }
  // every session ends (the folder changed, or a language was turned off)
  function lspStopAll(lang) {
    for (const s of [...lspUI.sessions.values()]) {
      if (lang && s.lang !== lang) continue;
      lspUI.sessions.delete(s.key);
      for (const t of cl.open) if (t.lsp === s.key) lspClosed(t);
      if (s.id) { api.lspStop(s.id).catch(() => {}); lspUI.byId.delete(s.id); }
      s.client.close();
    }
  }
  // the status bar item for the active file
  function lspStatusItem(t, item) {
    const lang = lspLangOf(t.path);
    if (!lang) return;
    const s = t.lsp && lspUI.sessions.get(t.lsp);
    const failed = lspUI.failed.get(lang);
    const text = !lspOn(lang) ? `${LSP_NAMES[lang]} server: off` : !s ? `${LSP_NAMES[lang]} server${failed ? ': not running' : ''}` : s.state === 'ready' ? `${LSP_NAMES[lang]} server: ready` : s.state === 'starting' ? `${LSP_NAMES[lang]} server: starting…` : `${LSP_NAMES[lang]} server: not running`;
    const tip = [s ? s.msg : failed, s && s.note, s && s.sealed ? 'The workspace lock seals the other files in this folder, so only open files are checked.' : ''].filter(Boolean).join(' ') || 'Suggestions, hover notes, problems and go to definition (F12)';
    const b = item(text, tip, () => {
      const r = b.getBoundingClientRect();
      const on = lspOn(lang);
      showMenu(r.left, Math.max(40, r.top - 160), [
        on && failed && (!s || s.state === 'failed') ? { label: failed.slice(0, 120), fn: () => {} } : null,
        on ? { label: 'Restart the server', fn: () => { lspStopAll(lang); for (const x of cl.open) if (lspLangOf(x.path) === lang) lspOpened(x); codePaintStatus(); } } : null,
        { label: on ? `Turn off for ${LSP_NAMES[lang]}` : `Turn on for ${LSP_NAMES[lang]}`, fn: () => {
          const off = new Set(state.settings.codeLspOff || []);
          if (on) { off.add(lang); lspStopAll(lang); for (const x of cl.open) if (lspLangOf(x.path) === lang && cl.monaco) cl.monaco.editor.setModelMarkers(x.model, 'lsp', []); } else off.delete(lang);
          state.settings.codeLspOff = [...off]; save();
          if (!on) for (const x of cl.open) if (lspLangOf(x.path) === lang) lspOpened(x);
          codePaintStatus();
        } },
      ].filter(Boolean));
    });
    if (failed && (!s || s.state === 'failed')) b.classList.add('code-st-warn');
  }

  // the page loaded: servers from before it (a reload, or the lock) are stopped
  function wireLsp() { if (api && api.lspReset) api.lspReset().catch(() => {}); }
  window.heliumDiagnostics.lsp = () => ({
    sessions: [...lspUI.sessions.values()].map((s) => ({ lang: s.lang, state: s.state, msg: s.msg, docs: [...s.docs] })),
    markers: (rel) => { const t = lspTabOf(rel); return t && cl.monaco ? cl.monaco.editor.getModelMarkers({ owner: 'lsp', resource: t.model.uri }) : []; },
    hover: async (rel, line, col) => {
      const t = lspTabOf(rel); const s = t && lspUI.sessions.get(t.lsp);
      if (!s || s.state !== 'ready') return null;
      lspSendChange(t);
      const h = Lsp.hover(await s.client.request('textDocument/hover', { textDocument: { uri: Lsp.uriOf(rel) }, position: Lsp.toLsp({ lineNumber: line, column: col }) }));
      return h ? h.contents.map((c) => c.value).join('\n') : null;
    },
    recent: [...lspUI.recent],
    failed: Object.fromEntries(lspUI.failed),
    timers: lspUI.timers.size,
  });
