const test = require('node:test');
const assert = require('node:assert');
const { LIST, forDay } = require('../web/quotes.js');

test('every quote has words, a person and a source or null, and is there once', () => {
  assert.ok(LIST.length >= 50);
  assert.equal(new Set(LIST.map((q) => q.text)).size, LIST.length);
  for (const q of LIST) {
    assert.ok(q.text.length > 5 && q.text.length <= 130, q.text);
    assert.match(q.text, /[.!?]$/, q.text);
    assert.ok(q.who.length > 3);
    assert.ok(q.src === null || (typeof q.src === 'string' && q.src.length > 3));
  }
});
test('all of them come round before one comes back, for days and for clicks', () => {
  const n = LIST.length;
  assert.equal(new Set(Array.from({ length: n }, (_, i) => forDay(20000 + i))).size, n);
  assert.equal(new Set(Array.from({ length: n }, (_, i) => forDay(20000, i))).size, n);
  assert.equal(forDay(20000), forDay(20000 + n));
  assert.ok(forDay(-5));
});
