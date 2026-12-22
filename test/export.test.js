const assert = require('assert');
const X = require('../web/export.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('plain cells are left alone', () => {
  assert.strictEqual(X.cell('Buy milk'), 'Buy milk');
  assert.strictEqual(X.cell(42), '42');
  assert.strictEqual(X.cell(null), '');
  assert.strictEqual(X.cell(undefined), '');
  assert.strictEqual(X.cell(false), 'false');
});
t('commas, quotes and line breaks are quoted', () => {
  assert.strictEqual(X.cell('a,b'), '"a,b"');
  assert.strictEqual(X.cell('say "hi"'), '"say ""hi"""');
  assert.strictEqual(X.cell('line 1\nline 2'), '"line 1\nline 2"');
  assert.strictEqual(X.cell('x\r\ny'), '"x\r\ny"');
});
t('formula-like text is neutralised', () => {
  assert.strictEqual(X.cell('=1+1'), "'=1+1");
  assert.strictEqual(X.cell('+44 20 7946 0000'), "'+44 20 7946 0000");
  assert.strictEqual(X.cell('-5 degrees'), "'-5 degrees");
  assert.strictEqual(X.cell('@home'), "'@home");
  assert.strictEqual(X.cell('=HYPERLINK("http://x","y")'), '"\'=HYPERLINK(""http://x"",""y"")"');
  assert.strictEqual(X.cell('a=b'), 'a=b');
});
t('rows become CRLF lines', () => {
  assert.strictEqual(X.csv([['Type', 'Title'], ['task', 'a,b'], ['event', 'Ünï ✓']]), 'Type,Title\r\ntask,"a,b"\r\nevent,Ünï ✓\r\n');
  assert.strictEqual(X.csv([]), '\r\n');
});
t('negative and signed numbers are not treated as formulas', () => {
  assert.strictEqual(X.cell('-3'), '-3');
  assert.strictEqual(X.cell('+1.5e2'), '+1.5e2');
  assert.strictEqual(X.cell('-3+cmd'), "'-3+cmd");
  assert.strictEqual(X.cell('=1+1'), "'=1+1");
});

console.log(`\n${n} export tests passed`);
