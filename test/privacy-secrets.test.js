// Stream privacy (2.9, decision 031): every secret field is made through secretInput() in
// web/src/00b-privacy.js, so Private can find, mask and disable it. This test fails when a new
// password, recovery-key or token field is made any other way.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'web', 'src');
const REGISTRY = '00b-privacy.js';
const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.js'));

const lines = (f) => fs.readFileSync(path.join(SRC, f), 'utf8').split('\n').map((text, i) => ({ f, n: i + 1, text }));
const all = files.flatMap(lines);

test('no password input is made outside the registry', () => {
  const bad = all.filter((l) => l.f !== REGISTRY && /\.type\s*=\s*['"]password['"]/.test(l.text));
  assert.deepStrictEqual(bad.map((l) => `${l.f}:${l.n}`), [], 'use secretInput(kind, placeholder) instead');
});

test('every password field in a form description names its secret kind', () => {
  const bad = all.filter((l) => /type:\s*['"]password['"]/.test(l.text) && !/secret:\s*['"][a-z-]+['"]/.test(l.text));
  assert.deepStrictEqual(bad.map((l) => `${l.f}:${l.n}`), [], "add secret: '<kind>' beside type: 'password'");
});

test('recovery keys and tokens are typed into registered fields', () => {
  const bad = all.filter((l) => l.f !== REGISTRY && /\.placeholder\s*=\s*['"](Recovery key|Token|github_pat)/i.test(l.text));
  assert.deepStrictEqual(bad.map((l) => `${l.f}:${l.n}`), [], 'make it with secretInput()');
});

test('the page has no password field of its own in index.html', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  assert.ok(!/type\s*=\s*["']password["']/i.test(html));
});

test('the form helper builds secret fields through the registry', () => {
  const pj = fs.readFileSync(path.join(SRC, '62-projects.js'), 'utf8');
  assert.match(pj, /secretInput\(f\.secret/);
});
