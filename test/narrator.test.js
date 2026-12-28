// The narrator: its rules, its lines, and that every line has been spoken as it is written.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const N = require('../web/narrator.js');
const at = (h, m = 0, d = 10) => new Date(2026, 2, d, h, m);
const on = (more) => N.clean({ on: true, ...more });

test('off until it is turned on; odd settings become sensible ones', () => {
  for (const s of [undefined, null, 7, 'x', [], {}, { on: 'yes' }]) assert.equal(N.clean(s).on, false);
  const c = N.clean({ on: true, voice: '../grace', often: 'constructor', volume: NaN, from: '25:00', to: 9, said: ['done-1', 'done-1', 'nope', 3], last: -5, day: {}, night: 1 });
  assert.deepEqual([c.voice, c.often, c.volume, c.from, c.to, c.said, c.last, c.day, c.night], ['grace', 'rarely', 0.8, '22:00', '08:00', ['done-1'], 0, '', false]);
  assert.deepEqual(N.clean(c), c);
  assert.equal(N.whyNot(N.clean({}), 'done', at(12), ''), 'off');
});
test('women and men to choose from', () => {
  assert.ok(N.VOICES.filter((v) => v.who.startsWith('Woman')).length >= 2 && N.VOICES.filter((v) => v.who.startsWith('Man')).length >= 4);
});
test('it keeps quiet for as long as was chosen, and a clock set back does not silence it for days', () => {
  for (const [often, gap] of [['rarely', 20], ['sometimes', 8], ['often', 3]]) {
    const s = on({ often, last: at(12).getTime() });
    assert.equal(N.whyNot(s, 'done', at(12, gap - 1), ''), 'too soon'); assert.equal(N.whyNot(s, 'done', at(12, gap), ''), '');
  }
  assert.equal(N.whyNot(on({ last: at(12, 0, 20).getTime() }), 'done', at(12), ''), '');
  assert.equal(N.whyNot(on(), 'done', at(12), 'a call'), 'a call'); assert.equal(N.whyNot(on(), 'nothing', at(12), ''), 'nothing to say');
});
test('quiet hours, also over midnight and over a change of the clocks', () => {
  const s = on({ night: true, from: '22:00', to: '08:00' });
  for (const [h, m, want] of [[21, 59, false], [22, 0, true], [23, 59, true], [0, 0, true], [7, 59, true], [8, 0, false]]) assert.equal(N.hushed(s, at(h, m)), want, `${h}:${m}`);
  const day = on({ night: true, from: '09:00', to: '17:00' }); assert.deepEqual([8, 9, 16, 17].map((h) => N.hushed(day, at(h))), [false, true, true, false]);
  assert.equal(N.hushed(on({ night: true, from: '10:00', to: '10:00' }), at(10)), false); assert.equal(N.hushed(on({ from: '00:00', to: '23:00' }), at(10)), false);
  for (const d of [new Date(2026, 2, 29, 3, 30), new Date(2026, 9, 25, 1, 30)]) assert.equal(N.hushed(s, d), true);
});
test('after midnight only gentle remarks', () => {
  assert.equal(N.whyNot(on(), 'late', at(2), ''), ''); assert.equal(N.whyNot(on(), 'pet', at(2), ''), '');
  for (const w of ['again', 'lose', 'later', 'title', 'idle', 'add']) assert.equal(N.whyNot(on(), w, at(2), ''), 'night');
  assert.deepEqual([0, 4, 5, 11, 12, 17, 18, 23].map(N.greeting), ['late', 'late', 'morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening']);
});
test('a line comes back only after all others of its kind, and never twice in a row', () => {
  let r = 1; const random = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (const when of Object.keys(N.LINES)) {
    const n = N.LINES[when].length; let said = [], before = ''; const heard = [];
    for (let i = 0; i < n * 6; i++) { const l = N.pick(said, when, random); if (n > 1) assert.notEqual(l.id, before, when); before = l.id; heard.push(l.id); said = N.remember(said, l); assert.ok(said.length <= n); }
    assert.equal(new Set(heard.slice(0, n)).size, n, `${when}: all of them first`); assert.equal(new Set(heard).size, n);
  }
  assert.equal(N.pick([], 'nothing', random), null); assert.ok(N.pick([], 'done', () => 1)); // even a random number of 1
  assert.deepEqual(N.remember(['add-1'], N.byId.get('done-1')), ['add-1', 'done-1'], 'the other kinds are left alone');
});
test('what counts only when repeated', () => {
  const c = N.counter(3, 1000); assert.deepEqual([c('a', 0), c('a', 10), c('b', 11), c('a', 20), c('a', 30)], [false, false, false, true, false]);
  const d = N.counter(2, 1000); assert.deepEqual([d('a', 0), d('a', 1000), d('a', 1999)], [false, false, true]);
  const e = N.counter(2, 1e9); for (let i = 0; i < 1000; i++) e(`k${i}`, i); assert.equal(e('k0', 1001), false, 'only the last fifty are kept'); assert.equal(e('k999', 1001), true);
});
test('the lines: no two alike, fit to be read at a glance, about nobody in particular', () => {
  assert.ok(N.all.length >= 100); assert.equal(new Set(N.all.map((l) => l.text)).size, N.all.length);
  for (const l of N.all) {
    assert.ok(l.text.length >= 20 && l.text.length <= 160, l.id); assert.match(l.text, /^[A-Z][\x20-\x7e]+[.]$/, `${l.id}: plain letters, a full stop`);
    assert.doesNotMatch(l.text, /\b(she|he|her|his|fat|weight|diet|poor|money|grade|stupid|lazy|ugly|dead|kill|hate)\b/i, l.id);
  }
});
test('every line of every voice was spoken from these very words', () => {
  for (const v of N.VOICES) {
    const b = fs.readFileSync(path.join(__dirname, '..', 'src-tauri', 'narrator', `${v.id}.pack`)), n = b.readUInt32LE(0), list = JSON.parse(b.subarray(4, 4 + n)), room = b.length - 4 - n;
    assert.deepEqual(Object.keys(list), N.all.map((l) => l.id), `${v.id}: run scripts/narrator.py`);
    for (const l of N.all) { const [from, len, sum] = list[l.id]; assert.equal(sum, N.sum(l.text), `${v.id} ${l.id} was changed but not spoken again`); assert.ok(from + len <= room && b.toString('latin1', 4 + n + from, 8 + n + from) === 'OggS'); }
  }
});
