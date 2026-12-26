// The parts pdf.js loads by itself: without them scanned books are blank pages (3.7.2)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const WEB = path.join(__dirname, '..', 'web');

test('pdf.js: every reader gives it the same parts, by full address', () => {
  const src = fs.readdirSync(path.join(WEB, 'src')).map((f) => fs.readFileSync(path.join(WEB, 'src', f), 'utf8')).join('\n');
  const calls = src.match(/\.getDocument\(/g).length;
  assert.equal(src.match(/\.\.\.pdfParts\(\)/g).length, calls);
  assert.ok(calls >= 2);
  assert.ok(!/wasmUrl: `/.test(src), 'a short address is read from the worker’s own folder');
});

test('pdf.js: the decoders for scanned pages are in the app, both kinds', () => {
  const dir = path.join(WEB, 'vendor', 'pdfjs');
  const worker = fs.readFileSync(path.join(dir, 'pdf.worker.min.mjs'), 'utf8');
  for (const name of ['openjpeg', 'jbig2']) {
    assert.ok(worker.includes(`"${name}.wasm"`) && worker.includes(`"${name}_nowasm_fallback.js"`));
    assert.equal(fs.readFileSync(path.join(dir, 'wasm', `${name}.wasm`)).subarray(0, 4).toString('latin1'), '\0asm');
    assert.ok(fs.statSync(path.join(dir, 'wasm', `${name}_nowasm_fallback.js`)).size > 50000);
  }
});
