// Language servers for Library › Code (2.9 item 25): the parts that need no page, so Node can
// test them. A JSON-RPC client over a transport given to it (Rust carries the messages), and the
// conversions between LSP and Monaco. The page (71-code-lsp.js) wires them to the editor.
//
// Files are named to the server under a virtual root, `file:///helium-root/`, which Rust swaps
// for the real folder on the way in and out, so the page never holds a path on your computer.
(function (root) {
  'use strict';
  const ROOT = 'file:///helium-root/';
  const REQUEST_TIMEOUT_MS = 15000;

  // a relative path in the Code folder, as an LSP document address, and back
  const uriOf = (rel) => ROOT + String(rel).split('/').map(encodeURIComponent).join('/');
  function relOf(uri) {
    if (typeof uri !== 'string' || !uri.startsWith(ROOT)) return null;
    try { return uri.slice(ROOT.length).split('/').map(decodeURIComponent).join('/'); } catch { return null; }
  }

  // positions: LSP lines and characters count from 0, Monaco's from 1
  const toLsp = (p) => ({ line: p.lineNumber - 1, character: p.column - 1 });
  const toRange = (r) => ({ startLineNumber: r.start.line + 1, startColumn: r.start.character + 1, endLineNumber: r.end.line + 1, endColumn: r.end.character + 1 });

  // LSP DiagnosticSeverity 1..4 to Monaco's MarkerSeverity (Error 8, Warning 4, Info 2, Hint 1)
  const SEVERITY = { 1: 8, 2: 4, 3: 2, 4: 1 };
  function markers(diagnostics) {
    return (Array.isArray(diagnostics) ? diagnostics : []).slice(0, 2000).filter((d) => d && d.range).map((d) => ({
      ...toRange(d.range), severity: SEVERITY[d.severity] || 8, message: String(d.message || '').slice(0, 2000),
      source: d.source ? String(d.source).slice(0, 60) : undefined, code: d.code != null ? String(d.code).slice(0, 60) : undefined,
    }));
  }

  // LSP CompletionItemKind 1..25 to Monaco's CompletionItemKind numbers
  const KIND = { 1: 18, 2: 0, 3: 1, 4: 2, 5: 3, 6: 4, 7: 5, 8: 7, 9: 8, 10: 9, 11: 12, 12: 13, 13: 15, 14: 17, 15: 27, 16: 19, 17: 20, 18: 21, 19: 23, 20: 16, 21: 14, 22: 6, 23: 10, 24: 11, 25: 24 };
  const docText = (d) => (d == null ? '' : typeof d === 'string' ? d : String(d.value || ''));
  function completions(result, word) {
    const items = Array.isArray(result) ? result : (result && Array.isArray(result.items) ? result.items : []);
    return items.slice(0, 1000).map((it) => {
      const edit = it.textEdit && (it.textEdit.range || it.textEdit.insert);
      return {
        label: String(it.label || ''),
        kind: KIND[it.kind] ?? 18,
        detail: it.detail ? String(it.detail) : undefined,
        documentation: it.documentation ? { value: docText(it.documentation) } : undefined,
        insertText: it.textEdit ? String(it.textEdit.newText || '') : String(it.insertText || it.label || ''),
        insertTextRules: it.insertTextFormat === 2 ? 4 : 0, // a snippet
        sortText: it.sortText, filterText: it.filterText,
        range: edit ? toRange(edit) : word,
      };
    });
  }
  // hover contents (MarkupContent, MarkedString or a list of them) as Monaco markdown strings
  function hover(result) {
    if (!result || result.contents == null) return null;
    const c = result.contents;
    const parts = (Array.isArray(c) ? c : [c]).map((x) => (typeof x === 'string' ? x : x.language ? '```' + x.language + '\n' + x.value + '\n```' : String(x.value || ''))).filter(Boolean);
    if (!parts.length) return null;
    return { contents: parts.map((value) => ({ value })), range: result.range ? toRange(result.range) : undefined };
  }
  // a definition answer (Location, Location[] or LocationLink[]) as { rel, range } in this folder
  function locations(result) {
    const list = Array.isArray(result) ? result : result ? [result] : [];
    return list.map((l) => ({ rel: relOf(l.targetUri || l.uri), range: l.targetSelectionRange || l.targetRange || l.range })).filter((l) => l.rel != null && l.range).map((l) => ({ rel: l.rel, range: toRange(l.range) }));
  }
  function signature(result) {
    if (!result || !Array.isArray(result.signatures) || !result.signatures.length) return null;
    return {
      signatures: result.signatures.slice(0, 20).map((s) => ({ label: String(s.label || ''), documentation: s.documentation ? { value: docText(s.documentation) } : undefined, parameters: (s.parameters || []).map((p) => ({ label: p.label, documentation: p.documentation ? { value: docText(p.documentation) } : undefined })) })),
      activeSignature: result.activeSignature || 0, activeParameter: result.activeParameter || 0,
    };
  }

  // What Helium tells a server it can do. Kept small: what the editor uses.
  const CAPABILITIES = {
    textDocument: {
      synchronization: { didSave: true, dynamicRegistration: false },
      completion: { completionItem: { snippetSupport: true, documentationFormat: ['markdown', 'plaintext'] }, contextSupport: true },
      hover: { contentFormat: ['markdown', 'plaintext'] },
      definition: { linkSupport: true },
      signatureHelp: { signatureInformation: { documentationFormat: ['markdown', 'plaintext'] } },
      publishDiagnostics: { relatedInformation: false },
    },
    workspace: { configuration: true, workspaceFolders: true },
    window: { workDoneProgress: false },
  };

  // A JSON-RPC client. `send(text)` carries a message to the server; `receive(text)` is called
  // with each message from it. Requests time out; requests from the server get an answer so it
  // never waits (null, or empty settings).
  function client(send, onNotify) {
    let next = 1;
    const waiting = new Map();
    const c = {
      request(method, params) {
        const id = next++;
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`${method} took too long`)); }, REQUEST_TIMEOUT_MS);
          waiting.set(id, { resolve, reject, timer });
          try { send(JSON.stringify({ jsonrpc: '2.0', id, method, params })); } catch (e) { clearTimeout(timer); waiting.delete(id); reject(e); }
        });
      },
      notify(method, params) { send(JSON.stringify({ jsonrpc: '2.0', method, params })); },
      receive(text) {
        let m;
        try { m = JSON.parse(text); } catch { return; }
        if (!m || typeof m !== 'object') return;
        if (m.id != null && (m.result !== undefined || m.error !== undefined) && !m.method) {
          const w = waiting.get(m.id);
          if (!w) return;
          waiting.delete(m.id); clearTimeout(w.timer);
          if (m.error) w.reject(new Error(String(m.error.message || 'error'))); else w.resolve(m.result);
          return;
        }
        if (m.method && m.id != null) {
          // the server asks: settings get empty answers, everything else null
          const result = m.method === 'workspace/configuration' ? ((m.params && m.params.items) || []).map(() => ({})) : null;
          try { send(JSON.stringify({ jsonrpc: '2.0', id: m.id, result })); } catch { /* the server has gone */ }
          return;
        }
        if (m.method && onNotify) onNotify(m.method, m.params);
      },
      // the server ended: every waiting request fails at once
      close() { for (const [, w] of waiting) { clearTimeout(w.timer); w.reject(new Error('The language server stopped.')); } waiting.clear(); },
      pending: () => waiting.size,
    };
    return c;
  }

  const api = { ROOT, uriOf, relOf, toLsp, toRange, markers, completions, hover, locations, signature, client, CAPABILITIES, REQUEST_TIMEOUT_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Lsp = api;
})(typeof window !== 'undefined' ? window : globalThis);
