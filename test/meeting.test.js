// Meeting-time planner (web/meeting.js), run on a London clock.
process.env.TZ = 'Europe/London';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../web/meeting.js');

const slot = (s, h) => s.find((x) => x.h === h);
const z = (s, h, tz) => slot(s, h).zones.find((x) => x.tz === tz);

test('London, New York and Tokyo on an ordinary winter day', () => {
  const s = M.slots('2026-12-18', ['Europe/London', 'America/New_York', 'Asia/Tokyo']);
  assert.strictEqual(s.length, 24);
  assert.deepStrictEqual([z(s, 14, 'America/New_York').h, z(s, 14, 'Asia/Tokyo').h, z(s, 14, 'Asia/Tokyo').dayShift], [9, 23, 0]);
  assert.strictEqual(z(s, 16, 'Asia/Tokyo').dayShift, 1, '16:00 in London is 01:00 tomorrow in Tokyo');
  assert.strictEqual(s.filter((x) => x.all).length, 0, 'no hour is working hours in all three');
  const two = M.slots('2026-12-18', ['Europe/London', 'America/New_York']);
  assert.deepStrictEqual(two.filter((x) => x.all).map((x) => x.h), [14, 15, 16], 'London 14–17 is New York 9–12');
});

test('New York changes its clocks three weeks before London (8 March 2026)', () => {
  const before = M.slots('2026-03-07', ['America/New_York']);
  const after = M.slots('2026-03-09', ['America/New_York']);
  assert.strictEqual(z(before, 14, 'America/New_York').h, 9, 'five hours behind before');
  assert.strictEqual(z(after, 14, 'America/New_York').h, 10, 'four hours behind after');
  const back = M.slots('2026-11-02', ['America/New_York']);
  assert.strictEqual(z(back, 14, 'America/New_York').h, 9, 'five again after 1 November');
});

test('the hour London skips on 29 March 2026, and the one it has twice on 25 October', () => {
  const spring = M.slots('2026-03-29', ['Europe/London', 'Asia/Tokyo']);
  assert.strictEqual(slot(spring, 1).skipped, true, '01:00 does not exist that day');
  assert.strictEqual(slot(spring, 1).at, null);
  assert.strictEqual(slot(spring, 2).skipped, false);
  assert.strictEqual(spring.filter((x) => x.skipped).length, 1);
  assert.strictEqual(z(spring, 0, 'Asia/Tokyo').h, 9, 'still winter time at midnight');
  assert.strictEqual(z(spring, 3, 'Asia/Tokyo').h, 11, 'summer time from 02:00');
  const autumn = M.slots('2026-10-25', ['Europe/London']);
  assert.strictEqual(autumn.filter((x) => x.skipped).length, 0);
  assert.strictEqual(autumn.length, 24);
});

test('half-hour zones, unknown zones, a bad day, and other working hours', () => {
  const s = M.slots('2026-12-18', ['Asia/Kolkata', 'Not/AZone']);
  assert.strictEqual(slot(s, 4).zones.length, 1, 'an unknown zone is left out');
  assert.deepStrictEqual([z(s, 4, 'Asia/Kolkata').h, z(s, 4, 'Asia/Kolkata').mi], [9, 30]);
  assert.strictEqual(z(s, 3, 'Asia/Kolkata').working, false, '08:30 is before 9');
  assert.strictEqual(z(s, 11, 'Asia/Kolkata').working, true, '16:30 is before 17');
  assert.strictEqual(z(s, 12, 'Asia/Kolkata').working, false, '17:30 is after');
  assert.deepStrictEqual(M.slots('2026-13-01', ['Europe/London']), []);
  const late = M.slots('2026-12-18', ['Europe/London'], 12, 20);
  assert.deepStrictEqual(late.filter((x) => x.all).map((x) => x.h), [12, 13, 14, 15, 16, 17, 18, 19]);
  assert.strictEqual(M.slots('2026-12-18', []).some((x) => x.all), false);
});
