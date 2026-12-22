const test = require('node:test');
const assert = require('node:assert');
const L = require('../web/lsp.js');

test('paths go to the virtual root and back, encoded', () => {
  const u = L.uriOf('Combat/State machine.luau');
  assert.strictEqual(u, 'file:///helium-root/Combat/State%20machine.luau');
  assert.strictEqual(L.relOf(u), 'Combat/State machine.luau');
  assert.strictEqual(L.relOf('file:///C:/Users/x/a.lua'), null, 'a real path is never taken');
  assert.strictEqual(L.relOf('file:///helium-root/%E0%A4%A'), null, 'broken encoding');
});

test('positions and ranges: 0-based to 1-based', () => {
  assert.deepStrictEqual(L.toLsp({ lineNumber: 1, column: 1 }), { line: 0, character: 0 });
  assert.deepStrictEqual(L.toRange({ start: { line: 2, character: 4 }, end: { line: 2, character: 9 } }), { startLineNumber: 3, startColumn: 5, endLineNumber: 3, endColumn: 10 });
});

test('diagnostics become markers with Monaco severities', () => {
  const m = L.markers([{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 3 } }, severity: 1, message: 'Unknown global', source: 'Luau', code: 1 }, { range: { start: { line: 1, character: 0 }, end: { line: 1, character: 1 } }, severity: 2, message: 'w' }, { message: 'no range' }]);
  assert.strictEqual(m.length, 2);
  assert.strictEqual(m[0].severity, 8);
  assert.strictEqual(m[1].severity, 4);
  assert.strictEqual(m[0].code, '1');
});

test('completions: plain, text edits and snippets', () => {
  const word = { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 3 };
  const c = L.completions({ items: [{ label: 'Instance', kind: 7 }, { label: 'new', kind: 2, textEdit: { newText: 'new(${1})', range: { start: { line: 0, character: 9 }, end: { line: 0, character: 11 } } }, insertTextFormat: 2 }] }, word);
  assert.strictEqual(c[0].insertText, 'Instance');
  assert.deepStrictEqual(c[0].range, word);
  assert.strictEqual(c[0].kind, 5);
  assert.strictEqual(c[1].insertText, 'new(${1})');
  assert.strictEqual(c[1].insertTextRules, 4);
  assert.strictEqual(c[1].range.startColumn, 10);
  assert.deepStrictEqual(L.completions(null, word), []);
});

test('hover in every shape the protocol allows', () => {
  assert.strictEqual(L.hover({ contents: { kind: 'markdown', value: '**x**' } }).contents[0].value, '**x**');
  assert.strictEqual(L.hover({ contents: [{ language: 'luau', value: 'local x: number' }, 'docs'] }).contents.length, 2);
  assert.match(L.hover({ contents: { language: 'luau', value: 'local x' } }).contents[0].value, /```luau/);
  assert.strictEqual(L.hover(null), null);
  assert.strictEqual(L.hover({ contents: [] }), null);
});

test('definitions: only places inside the folder', () => {
  const r = { start: { line: 4, character: 2 }, end: { line: 4, character: 8 } };
  const l = L.locations([{ uri: 'file:///helium-root/Server/Main.luau', range: r }, { uri: 'file:///C:/Program%20Files/x.d.luau', range: r }, { targetUri: 'file:///helium-root/a.luau', targetSelectionRange: r }]);
  assert.deepStrictEqual(l.map((x) => x.rel), ['Server/Main.luau', 'a.luau']);
  assert.strictEqual(l[0].range.startLineNumber, 5);
});

test('the client matches answers, answers the server, and fails waiting requests when it stops', async () => {
  const sent = [];
  const notes = [];
  const c = L.client((t) => sent.push(JSON.parse(t)), (m, p) => notes.push([m, p]));
  const a = c.request('initialize', { x: 1 });
  const b = c.request('textDocument/hover', {});
  assert.strictEqual(sent.length, 2);
  c.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1].id, result: { contents: 'b' } }));
  c.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0].id, result: { capabilities: {} } }));
  assert.deepStrictEqual(await a, { capabilities: {} });
  assert.deepStrictEqual(await b, { contents: 'b' });
  c.receive(JSON.stringify({ jsonrpc: '2.0', id: 99, method: 'workspace/configuration', params: { items: [{}, {}] } }));
  assert.deepStrictEqual(sent[2], { jsonrpc: '2.0', id: 99, result: [{}, {}] }, 'settings asked for: empty answers');
  c.receive(JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'window/workDoneProgress/create' }));
  assert.strictEqual(sent[3].result, null);
  c.receive(JSON.stringify({ jsonrpc: '2.0', method: 'textDocument/publishDiagnostics', params: { uri: 'u', diagnostics: [] } }));
  assert.strictEqual(notes[0][0], 'textDocument/publishDiagnostics');
  c.receive('not json');
  const e = c.request('textDocument/definition', {});
  c.close();
  await assert.rejects(e, /stopped/);
  assert.strictEqual(c.pending(), 0);
  const err = c.request('x', {});
  c.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[sent.length - 1].id, error: { message: 'no such method' } }));
  await assert.rejects(err, /no such method/);
});
