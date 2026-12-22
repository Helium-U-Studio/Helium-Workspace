const test = require('node:test');
const assert = require('node:assert');
const S = require('../web/speak.js');

test('short text is one piece; sentences are packed up to the limit', () => {
  assert.deepStrictEqual(S.chunk('Hello there.'), ['Hello there.']);
  assert.deepStrictEqual(S.chunk('  One.   Two!  Three?  ', 9), ['One. Two!', 'Three?']);
  assert.deepStrictEqual(S.chunk(''), []);
  assert.deepStrictEqual(S.chunk(null), []);
});

test('no piece is longer than the limit, and nothing is lost', () => {
  const long = 'The parry window opens on frame six, closes on frame eleven, and a perfect parry staggers the attacker for half a second while their posture bar fills; ' .repeat(6)
    + 'Then a very long word: ' + 'x'.repeat(500) + '.';
  const parts = S.chunk(long, 120);
  assert.ok(parts.every((p) => p.length <= 120), Math.max(...parts.map((p) => p.length)));
  assert.strictEqual(parts.join(' ').replace(/\s+/g, ''), long.replace(/\s+/g, ''));
  assert.ok(parts.some((p) => p.endsWith(',')), 'long sentences break at commas first');
});

test('abbreviations and numbers do not matter for correctness, only for where it pauses', () => {
  const t = 'Dr. Ada checked 3.5 ml. Then she left.';
  assert.strictEqual(S.chunk(t).join(' '), t);
});
