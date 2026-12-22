// Dates here are checked in a zone with daylight saving. The zone must be set before the
// first Date is made.
process.env.TZ = 'Europe/London';
const assert = require('assert');
const M = require('../web/remind.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const at = (s) => new Date(s.replace(' ', 'T')); // local wall time
const f = (d) => (d ? M.fmtLocal(d) : null);
const rem = (when, repeat = 'none') => ({ at: when, repeat });

t('the test zone really has daylight saving', () => {
  assert.strictEqual(new Date(2027, 0, 15).getTimezoneOffset(), 0);
  assert.strictEqual(new Date(2027, 6, 15).getTimezoneOffset(), -60);
});

t('a one-off is due once, at its time', () => {
  const r = rem('2027-01-10T17:00');
  assert.strictEqual(f(M.next(r, +at('2027-01-10 16:59'))), '2027-01-10T17:00');
  assert.strictEqual(M.next(r, +at('2027-01-10 17:00')), null);
  assert.strictEqual(M.due(r, +at('2027-01-10 16:00'), +at('2027-01-10 16:59')), null);
  assert.strictEqual(f(M.due(r, +at('2027-01-10 16:00'), +at('2027-01-10 17:00'))), '2027-01-10T17:00');
  assert.strictEqual(M.due(r, +at('2027-01-10 17:00'), +at('2027-01-10 18:00')), null, 'never twice');
});

t('daily keeps its wall-clock time across both clock changes', () => {
  const r = rem('2027-03-26T09:00', 'daily');
  // clocks go forward on Sunday 28 March 2027
  assert.strictEqual(f(M.next(r, +at('2027-03-27 09:00'))), '2027-03-28T09:00');
  assert.strictEqual(M.next(r, +at('2027-03-27 09:00')) - at('2027-03-27 09:00'), 23 * 3600000, '23-hour day');
  // clocks go back on Sunday 31 October 2027
  const a = rem('2027-10-29T09:00', 'daily');
  assert.strictEqual(f(M.next(a, +at('2027-10-30 09:00'))), '2027-10-31T09:00');
  assert.strictEqual(M.next(a, +at('2027-10-30 09:00')) - at('2027-10-30 09:00'), 25 * 3600000, '25-hour day');
});

t('a time that does not exist fires just after the gap; a doubled time fires once', () => {
  const gap = rem('2027-03-27T01:30', 'daily');
  const hit = M.next(gap, +at('2027-03-27 01:30'));
  assert.strictEqual(f(hit), '2027-03-28T02:30'); // 01:30 is skipped that night
  assert.strictEqual(f(M.next(gap, +hit)), '2027-03-29T01:30');
  const twice = rem('2027-10-30T01:30', 'daily');
  const first = M.next(twice, +at('2027-10-30 01:30'));
  assert.strictEqual(f(first), '2027-10-31T01:30');
  const after = M.next(twice, +first);
  assert.strictEqual(f(after), '2027-11-01T01:30');
  assert.strictEqual(after - first, 25 * 3600000, 'the second 01:30 that night is not a second reminder');
});

t('weekdays skip the weekend', () => {
  const r = rem('2027-01-04T08:30', 'weekdays'); // a Monday
  assert.strictEqual(f(M.next(r, +at('2027-01-08 08:30'))), '2027-01-11T08:30'); // Friday -> Monday
  assert.strictEqual(f(M.prev(r, +at('2027-01-10 12:00'))), '2027-01-08T08:30'); // Sunday -> Friday
  assert.strictEqual(M.due(r, +at('2027-01-08 08:30'), +at('2027-01-10 23:59')), null);
});

t('weekly stays on its weekday', () => {
  const r = rem('2027-01-06T19:00', 'weekly'); // a Wednesday
  assert.strictEqual(f(M.next(r, +at('2027-01-06 19:00'))), '2027-01-13T19:00');
  assert.strictEqual(f(M.next(r, +at('2027-03-24 19:00'))), '2027-03-31T19:00'); // across the clock change
});

t('monthly on the 31st uses the last day of shorter months', () => {
  const r = rem('2027-01-31T10:00', 'monthly');
  assert.strictEqual(f(M.next(r, +at('2027-01-31 10:00'))), '2027-02-28T10:00');
  assert.strictEqual(f(M.next(r, +at('2027-02-28 10:00'))), '2027-03-31T10:00');
  assert.strictEqual(f(M.next(r, +at('2027-03-31 10:00'))), '2027-04-30T10:00');
  assert.strictEqual(f(M.next(r, +at('2028-01-31 10:00'))), '2028-02-29T10:00'); // leap year
});

t('yearly on 29 February uses the 28th in other years', () => {
  const r = rem('2028-02-29T12:00', 'yearly');
  assert.strictEqual(f(M.next(r, +at('2028-02-29 12:00'))), '2029-02-28T12:00');
  assert.strictEqual(f(M.next(r, +at('2031-03-01 00:00'))), '2032-02-29T12:00');
  assert.strictEqual(f(M.next(rem('2027-12-25T08:00', 'yearly'), +at('2027-12-25 08:00'))), '2028-12-25T08:00');
});

t('nothing is due before a series starts, and the start itself counts', () => {
  const r = rem('2027-06-01T09:00', 'daily');
  assert.strictEqual(M.prev(r, +at('2027-05-31 23:59')), null);
  assert.strictEqual(f(M.next(r, +at('2027-01-01 00:00'))), '2027-06-01T09:00');
  assert.strictEqual(f(M.prev(r, +at('2027-06-01 09:00'))), '2027-06-01T09:00');
});

t('missed occurrences collapse into the latest one', () => {
  const r = rem('2027-01-01T09:00', 'daily');
  // last fired on the 3rd; the computer was off until the 10th at 14:00
  assert.strictEqual(f(M.due(r, +at('2027-01-03 09:00'), +at('2027-01-10 14:00'))), '2027-01-10T09:00');
  assert.strictEqual(M.due(r, +at('2027-01-10 09:00'), +at('2027-01-10 14:00')), null);
});

t('bad stored times are ignored, not thrown', () => {
  for (const bad of ['', null, 'soon', '2027-02-30T09:00', '2027-13-01T09:00', '2027-01-01T24:00', '2027-01-01']) {
    assert.strictEqual(M.next(rem(bad, 'daily'), 0), null, String(bad));
    assert.strictEqual(M.due(rem(bad), 0, Date.now()), null, String(bad));
  }
  assert.strictEqual(f(M.next({ at: '2027-01-01T09:00', repeat: 'nonsense' }, 0)), '2027-01-01T09:00', 'unknown repeat acts as once');
});

// ---- reading typed reminders. "now" is Wednesday 16 December 2026, 16:33.
const now = at('2026-12-16 16:33');
const p = (text) => { const r = M.parse(text, now); return [r.text, f(r.at), r.repeat]; };

t('times of day', () => {
  assert.deepStrictEqual(p('call mum at 5pm'), ['call mum', '2026-12-16T17:00', 'none']);
  assert.deepStrictEqual(p('call mum at 5:30 pm'), ['call mum', '2026-12-16T17:30', 'none']);
  assert.deepStrictEqual(p('standup 09:15'), ['standup', '2026-12-17T09:15', 'none'], 'already past today, so tomorrow');
  assert.deepStrictEqual(p('remind me to stretch at 18.45pm'), ['stretch at 18.45pm', null, 'none'], 'nonsense time is left as text');
  assert.deepStrictEqual(p('lunch at noon'), ['lunch', '2026-12-17T12:00', 'none']);
  assert.deepStrictEqual(p('tea at 5'), ['tea', '2026-12-16T17:00', 'none'], 'bare 1 to 7 is the afternoon');
  assert.deepStrictEqual(p('run at 8'), ['run', '2026-12-17T08:00', 'none']);
  assert.deepStrictEqual(p('meds at midnight'), ['meds', '2026-12-17T00:00', 'none']);
  assert.deepStrictEqual(p('12am check'), ['check', '2026-12-17T00:00', 'none']);
  assert.deepStrictEqual(p('12pm check'), ['check', '2026-12-17T12:00', 'none']);
});

t('relative times', () => {
  assert.deepStrictEqual(p('in 20 min take the bread out'), ['take the bread out', '2026-12-16T16:53', 'none']);
  assert.deepStrictEqual(p('Remind me to call back in 2 hours'), ['call back', '2026-12-16T18:33', 'none']);
  assert.deepStrictEqual(p('check the oven in an hour'), ['check the oven', '2026-12-16T17:33', 'none']);
  assert.deepStrictEqual(p('water plants in 3 days'), ['water plants', '2026-12-19T16:33', 'none']);
  assert.deepStrictEqual(p('review in 2 weeks'), ['review', '2026-12-30T16:33', 'none']);
  assert.deepStrictEqual(p('x in 0 min'), ['x in 0 min', null, 'none']);
});

t('days and dates', () => {
  assert.deepStrictEqual(p('tomorrow buy a card'), ['buy a card', '2026-12-17T09:00', 'none']);
  assert.deepStrictEqual(p('film tonight'), ['film', '2026-12-16T20:00', 'none']);
  assert.deepStrictEqual(p('dentist on friday at 2pm'), ['dentist', '2026-12-18T14:00', 'none']);
  assert.deepStrictEqual(p('bins wednesday 7am'), ['bins', '2026-12-23T07:00', 'none'], 'today at a time already gone means next week');
  assert.deepStrictEqual(p('gift on 25 Dec'), ['gift', '2026-12-25T09:00', 'none']);
  assert.deepStrictEqual(p('renew passport on the 3rd of March at 10am'), ['renew passport', '2027-03-03T10:00', 'none'], 'a date already gone this year means next year');
  assert.deepStrictEqual(p('exam 2027-06-14 09:30'), ['exam', '2027-06-14T09:30', 'none']);
  assert.deepStrictEqual(p('nope on 31 feb'), ['nope on 31 feb', null, 'none']);
});

t('repeats', () => {
  assert.deepStrictEqual(p('stretch every weekday at 11:00'), ['stretch', '2026-12-17T11:00', 'weekdays']);
  assert.deepStrictEqual(p('journal every day at 9pm'), ['journal', '2026-12-16T21:00', 'daily']);
  assert.deepStrictEqual(p('bins every thursday 7am'), ['bins', '2026-12-17T07:00', 'weekly']);
  assert.deepStrictEqual(p('rent monthly'), ['rent', '2026-12-17T09:00', 'monthly']);
  assert.deepStrictEqual(p('birthday card every year on 4 may'), ['birthday card', '2027-05-04T09:00', 'yearly']);
});

t('text with no time is kept whole, and odd input does not throw', () => {
  assert.deepStrictEqual(p('buy stamps'), ['buy stamps', null, 'none']);
  assert.deepStrictEqual(p(''), ['', null, 'none']);
  assert.deepStrictEqual(p('   '), ['', null, 'none']);
  for (const odd of ['at', 'in', 'every', 'at at at 99:99', 'in 999999 days', '🙂 at 5pm', 'a'.repeat(5000)]) M.parse(odd, now);
  assert.deepStrictEqual(p('🙂 at 5pm'), ['🙂', '2026-12-16T17:00', 'none']);
});

t('a parsed repeat lines up with the schedule it produces', () => {
  const r = M.parse('stretch every weekday at 11:00', at('2026-12-18 12:00')); // a Friday, after 11
  assert.strictEqual(f(r.at), '2026-12-19T11:00'); // typed start is Saturday…
  assert.strictEqual(f(M.next({ at: M.fmtLocal(r.at), repeat: r.repeat }, +at('2026-12-18 12:00'))), '2026-12-21T11:00'); // …first ring is Monday
});

// a light fuzz: no input may throw or give an invalid date
t('random input never throws', () => {
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const words = ['at', 'in', 'on', 'every', 'day', 'week', 'monday', 'tomorrow', '5pm', '25:61', '31', 'feb', '2027-02-30', 'min', 'hours', 'to', 'remind me', '9', ':', 'pm', 'the', 'of', 'noon', '-1', '00:00'];
  for (let i = 0; i < 3000; i++) {
    const text = Array.from({ length: 1 + Math.floor(rnd() * 7) }, () => words[Math.floor(rnd() * words.length)]).join(' ');
    const r = M.parse(text, now);
    assert.ok(r.at === null || !Number.isNaN(r.at.getTime()), text);
    assert.ok(M.REPEATS.includes(r.repeat), text);
    if (r.at) { const nx = M.next({ at: M.fmtLocal(r.at), repeat: r.repeat }, +now - 1); assert.ok(nx === null || !Number.isNaN(nx.getTime()), text); }
  }
});
console.log(`\n${n} reminder tests passed`);
