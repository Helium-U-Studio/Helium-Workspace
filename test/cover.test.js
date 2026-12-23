'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Cover = require('../web/cover.js');

test('a message keeps the app’s words and loses yours', () => {
  const cases = [
    ['Saved “Lag phase in cold broth” to your Library. It now works offline.', 'Saved “•••” to your Library. It now works offline.'],
    ['Could not download: no internet connection', 'Could not download: no internet connection'],
    ['Moved “A” into “B”', 'Moved “•••” into “•••”'],
    ['That is 12 feeds. Remove one first.', 'That is 12 feeds. Remove one first.'],
    ['Free copies found for 3 of 20.', 'Free copies found for 3 of 20.'],
    ['cut off “half a name', 'cut off “•••”'],
    ['Saved a copy (not encrypted): C:\\Users\\Someone Here\\Desktop\\taxes.pdf', 'Saved a copy (not encrypted): •••'],
    ['Could not read /home/someone/My Files/a.txt. Try again.', 'Could not read •••. Try again.'],
    ['someone@example.org could not sign in', '••• could not sign in'],
    ['Opening https://example.org/a?b=c now', 'Opening ••• now'],
    ['taxes-2026.final.xlsx is damaged', '••• is damaged'],
    ['Library › + Add files. Send items to your phone/tablet.', 'Library › + Add files. Send items to your phone/tablet.'],
    ['Snoozed until 14:05.', 'Snoozed until 14:05.'],
    ['', ''], [null, ''],
  ];
  for (const [from, to] of cases) assert.equal(Cover.message(from), to, String(from));
});

test('covering twice changes nothing, and nothing gets longer than its limit', () => {
  for (const s of ['Saved “x” to C:\\a b\\c.', 'a@b.co', 'x'.repeat(5000), '“'.repeat(400)]) {
    const once = Cover.message(s);
    assert.equal(Cover.message(once), once);
    assert.ok(once.length <= Cover.MAX);
  }
});

// The covering relies on names being in quotes. This finds a message that shows a name without.
test('every message in the app puts names in curly quotes', () => {
  const dir = path.join(__dirname, '..', 'web', 'src');
  const NAMES = /\$\{[^}]*(?:\.(?:name|title|label|topic|text)\b(?!\s*[.(]length)|codeBase\()[^}]*\}/;
  const bad = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of src.matchAll(/\b(?:toast|undoable)\(/g)) {
      let depth = 1, i = m.index + m[0].length;
      const from = i;
      for (; i < src.length && depth && i < from + 900; i++) { if (src[i] === '(') depth++; else if (src[i] === ')') depth--; }
      const first = src.slice(from, i - 1).split(/, \{ label|, before/)[0].replace(/“[^”]*”/g, '').replace(/e && e\.name|p\.name\)\.join\(' and '\)/g, ''); // an error's kind; a primer's name
      if (NAMES.test(first) && !/safe: true/.test(src.slice(from, i))) bad.push(`${f}:${src.slice(0, m.index).split('\n').length} ${first.slice(0, 90)}`);
    }
  }
  assert.deepEqual(bad, []);
});
