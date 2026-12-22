// Natural-language events (web/nlevent.js). Run in Europe/London so the clocks-change cases mean
// what they say.
process.env.TZ = 'Europe/London';
const test = require('node:test');
const assert = require('node:assert');
const N = require('../web/nlevent.js');

// Friday 18 December 2026, 10:00
const NOW = new Date(2026, 11, 18, 10, 0);
const p = (s, now = NOW, opts) => N.parse(s, now, opts);
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

test('a title, a day and a time, with the default length', () => {
  const r = p('lunch with Sam friday 1pm', NOW, { defaultMinutes: 60 });
  assert.strictEqual(r.error, null);
  assert.strictEqual(r.title, 'Lunch with Sam');
  assert.strictEqual(day(r.start), '2026-12-18', 'today is Friday and 1pm is still to come');
  assert.strictEqual(day(p('lunch friday 9am').start), '2026-12-25', '9am today has gone, so next Friday');
  assert.strictEqual(hm(r.start), '13:00');
  assert.strictEqual(hm(r.end), '14:00');
  assert.strictEqual(r.allDay, false);
  assert.deepStrictEqual(r.repeat, { freq: 'none' });
  assert.strictEqual(hm(p('call mum tomorrow 18:30', NOW, { defaultMinutes: 30 }).end), '19:00');
});

test('durations', () => {
  const r = p('dentist 3 jan 9:30 for 45 min');
  assert.strictEqual(r.title, 'Dentist');
  assert.strictEqual(day(r.start), '2027-01-03', 'a date gone this year is next year');
  assert.deepStrictEqual([hm(r.start), hm(r.end)], ['09:30', '10:15']);
  assert.strictEqual(hm(p('gym tomorrow 7am for an hour').end), '08:00');
  assert.strictEqual(hm(p('gym tomorrow 7am for half an hour').end), '07:30');
  assert.strictEqual(hm(p('exam tomorrow 9am for 2 hours 15 minutes').end), '11:15');
  assert.strictEqual(hm(p('exam tomorrow 9am for 1h30').end), '10:30');
  assert.strictEqual(hm(p('exam tomorrow 9am for 1.5 h').end), '10:30');
});

test('ranges of time, with am and pm worked out', () => {
  const r = p('revision 2-4pm tomorrow');
  assert.strictEqual(r.title, 'Revision');
  assert.deepStrictEqual([day(r.start), hm(r.start), hm(r.end)], ['2026-12-19', '14:00', '16:00']);
  assert.deepStrictEqual([hm(p('meeting 11-1pm tomorrow').start), hm(p('meeting 11-1pm tomorrow').end)], ['11:00', '13:00']);
  assert.deepStrictEqual([hm(p('shift 1pm to 3pm friday').start), hm(p('shift 1pm to 3pm friday').end)], ['13:00', '15:00']);
  assert.deepStrictEqual([hm(p('lab 13:00-15:30 monday').start), hm(p('lab 13:00-15:30 monday').end)], ['13:00', '15:30']);
  assert.deepStrictEqual([hm(p('club from 1 to 3 saturday').start), hm(p('club from 1 to 3 saturday').end)], ['13:00', '15:00']);
  assert.deepStrictEqual([hm(p('breakfast 7-8am tomorrow').start), hm(p('breakfast 7-8am tomorrow').end)], ['07:00', '08:00']);
  assert.deepStrictEqual([hm(p('noon thing 12-1pm tomorrow').start), hm(p('noon thing 12-1pm tomorrow').end)], ['12:00', '13:00']);
  const night = p('party 10pm-2am saturday');
  assert.deepStrictEqual([day(night.start), hm(night.start), day(night.end), hm(night.end)], ['2026-12-19', '22:00', '2026-12-20', '02:00']);
  assert.strictEqual(p('broken 15:00-14:00 tomorrow').error, 'ends-first');
});

test('all day, and ranges of days', () => {
  const a = p('conference 3 jan all day');
  assert.deepStrictEqual([a.allDay, day(a.start), hm(a.start), day(a.end), hm(a.end)], [true, '2027-01-03', '00:00', '2027-01-03', '23:59']);
  const t = p('trip 3 jan to 6 jan');
  assert.deepStrictEqual([t.title, t.allDay, day(t.start), day(t.end)], ['Trip', true, '2027-01-03', '2027-01-06']);
  const b = p('holiday 23-27 dec');
  assert.deepStrictEqual([b.title, day(b.start), day(b.end)], ['Holiday', '2026-12-23', '2026-12-27']);
  const y = p('ski 30 dec - 2 jan');
  assert.deepStrictEqual([day(y.start), day(y.end)], ['2026-12-30', '2027-01-02'], 'across the new year');
  assert.strictEqual(day(p('festival from 3 to 6 jan 2028').end), '2028-01-06');
  const dateOnly = p('dentist friday');
  assert.strictEqual(dateOnly.allDay, true, 'a day with no time is an all-day event, not 09:00');
});

test('month ends and the leap day', () => {
  assert.strictEqual(p('report 29 feb').error, 'no-when', '2027 has no 29 February');
  const leap = p('report 29 feb 2028 3pm');
  assert.deepStrictEqual([day(leap.start), hm(leap.start)], ['2028-02-29', '15:00']);
  assert.strictEqual(day(p('rent 31 jan 9am').start), '2027-01-31');
  assert.strictEqual(p('rent 31 apr').error, 'no-when');
  assert.strictEqual(p('trip 30 jan to 31 feb').error, 'no-when');
});

test('repeats', () => {
  const f = p('football every tuesday 7pm');
  assert.deepStrictEqual(f.repeat, { freq: 'weekly', interval: 1, byDay: [2] });
  assert.deepStrictEqual([day(f.start), hm(f.start)], ['2026-12-22', '19:00']);
  assert.strictEqual(f.title, 'Football');
  assert.deepStrictEqual(p('standup weekdays 9:15 for 15 min').repeat.freq, 'none', '"weekdays" alone is not a repeat word');
  assert.deepStrictEqual(p('standup every weekday 9:15 for 15 min').repeat, { freq: 'weekly', interval: 1, byDay: [1, 2, 3, 4, 5] });
  assert.deepStrictEqual(p('walk every day 8am').repeat, { freq: 'daily', interval: 1 });
  assert.deepStrictEqual(p('rent every month 1 jan').repeat, { freq: 'monthly', interval: 1 });
  assert.deepStrictEqual(p('birthday every year 4 may').repeat, { freq: 'yearly', interval: 1 });
});

test('no date or time means no guess', () => {
  const r = p('buy a new keyboard');
  assert.strictEqual(r.error, 'no-when');
  assert.strictEqual(r.title, 'Buy a new keyboard');
  assert.strictEqual(r.start, null);
  assert.strictEqual(p('').error, 'no-when');
  assert.strictEqual(p('3-6').error, 'no-when', 'two bare numbers are not a time range');
});

test('the clocks changing (UK, 2026)', () => {
  // 29 March: 01:00 becomes 02:00. A one-hour event from 00:30 lasts one real hour, to 02:30 on the clock.
  const spring = p('night shift 29 mar 00:30 for 1 hour', new Date(2026, 2, 1, 10, 0));
  assert.deepStrictEqual([day(spring.start), hm(spring.start), hm(spring.end)], ['2026-03-29', '00:30', '02:30']);
  assert.strictEqual(spring.end - spring.start, 3600000);
  // 25 October: 02:00 becomes 01:00 again. 00:30 for one hour ends at 01:30 the first time round.
  const autumn = p('night shift 25 oct 00:30 for 1 hour', new Date(2026, 9, 1, 10, 0));
  assert.strictEqual(autumn.end - autumn.start, 3600000);
  // a range is wall-clock times: 00:30 to 03:00 on 29 March is two and a half hours on the clock, 1.5 real hours
  const range = p('night 00:30-03:00 29 mar', new Date(2026, 2, 1, 10, 0));
  assert.deepStrictEqual([hm(range.start), hm(range.end)], ['00:30', '03:00']);
  assert.strictEqual(range.end - range.start, 1.5 * 3600000);
});

test('the helpers', () => {
  assert.strictEqual(N.hasClock(' lunch 1pm '), true);
  assert.strictEqual(N.hasClock(' lunch friday '), false);
  assert.strictEqual(N.hasClock(' at noon '), true);
  assert.strictEqual(N.timeRange([null, '', '3', null, undefined, '6', null, undefined]), null);
});
