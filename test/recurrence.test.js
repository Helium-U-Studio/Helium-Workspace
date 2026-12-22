const assert = require('assert');
const R = require('../web/recurrence.js');

const days = (list) => list.map((o) => R.fmt(o.start));
const range = (a, b) => [R.parse(a), R.parse(b)];
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('single event in range', () => {
  const ev = { id: 'a', start: '2026-12-15T10:00', end: '2026-12-15T11:00' };
  assert.deepStrictEqual(days(R.occurrences(ev, ...range('2026-12-14', '2026-12-21'))), ['2026-12-15T10:00']);
  assert.deepStrictEqual(R.occurrences(ev, ...range('2026-12-16', '2026-12-21')), []);
});

t('multi-day event overlapping range start', () => {
  const ev = { id: 'a', start: '2026-12-10T10:00', end: '2026-12-16T11:00' };
  assert.strictEqual(R.occurrences(ev, ...range('2026-12-14', '2026-12-21')).length, 1);
});

t('daily every 2 days, far past start (jump-ahead)', () => {
  const ev = { id: 'a', start: '2020-01-01T09:00', end: '2020-01-01T09:30', repeat: { freq: 'daily', interval: 2 } };
  // 2026-12-14 is 2539 days after the start (odd), so hits fall on the 15th, 17th, 19th
  assert.deepStrictEqual(days(R.occurrences(ev, ...range('2026-12-14', '2026-12-21'))),
    ['2026-12-15T09:00', '2026-12-17T09:00', '2026-12-19T09:00']);
});

t('weekly Mon/Wed/Fri with until date', () => {
  const ev = { id: 'a', start: '2026-12-01T18:00', end: '2026-12-01T19:00',
    repeat: { freq: 'weekly', interval: 1, byDay: [1, 3, 5], until: '2026-12-11' } };
  assert.deepStrictEqual(days(R.occurrences(ev, ...range('2026-11-01', '2027-01-31'))), [
    '2026-12-02T18:00', '2026-12-04T18:00', '2026-12-07T18:00', '2026-12-09T18:00', '2026-12-11T18:00',
  ]);
});

t('fortnightly', () => {
  const ev = { id: 'a', start: '2026-01-05T08:00', end: '2026-01-05T09:00', repeat: { freq: 'weekly', interval: 2 } };
  assert.deepStrictEqual(days(R.occurrences(ev, ...range('2026-01-01', '2026-02-10'))),
    ['2026-01-05T08:00', '2026-01-19T08:00', '2026-02-02T08:00']);
});

t('monthly on the 31st skips short months', () => {
  const ev = { id: 'a', start: '2026-01-31T12:00', end: '2026-01-31T13:00', repeat: { freq: 'monthly', interval: 1 } };
  assert.deepStrictEqual(days(R.occurrences(ev, ...range('2026-01-01', '2026-06-01'))),
    ['2026-01-31T12:00', '2026-03-31T12:00', '2026-05-31T12:00']);
});

t('yearly on 29 Feb only in leap years', () => {
  const ev = { id: 'a', start: '2024-02-29T00:00', end: '2024-02-29T23:59', allDay: true, repeat: { freq: 'yearly' } };
  assert.deepStrictEqual(days(R.occurrences(ev, ...range('2024-01-01', '2033-01-01'))),
    ['2024-02-29T00:00', '2028-02-29T00:00', '2032-02-29T00:00']);
});

t('deleted single occurrence is skipped', () => {
  const ev = { id: 'a', start: '2026-12-14T09:00', end: '2026-12-14T10:00', repeat: { freq: 'daily' }, exceptions: ['2026-12-16'] };
  assert.deepStrictEqual(days(R.occurrences(ev, ...range('2026-12-14', '2026-12-18'))),
    ['2026-12-14T09:00', '2026-12-15T09:00', '2026-12-17T09:00']);
});

t('wall-clock time held across a DST change', () => {
  const ev = { id: 'a', start: '2026-03-25T09:00', end: '2026-03-25T10:00', repeat: { freq: 'daily' } };
  days(R.occurrences(ev, ...range('2026-03-25', '2026-04-01'))).forEach((d) => assert.ok(d.endsWith('T09:00')));
});

t('week starts on Monday', () => {
  assert.strictEqual(R.fmtDate(R.startOfWeek(R.parse('2026-12-20'))), '2026-12-14'); // Sun -> Mon
  assert.strictEqual(R.fmtDate(R.startOfWeek(R.parse('2026-12-14'))), '2026-12-14');
});

t('repairWhen: a missing end gets the start, a broken start leaves an undated item, good ones are untouched', () => {
  const good = { id: 'a', start: '2026-12-17T15:00', end: '2026-12-17T16:00' };
  assert.strictEqual(R.repairWhen(good), good);
  const undated = { id: 'b', type: 'task' };
  assert.strictEqual(R.repairWhen(undated), undated);
  assert.deepStrictEqual(R.repairWhen({ id: 'c', type: 'task', start: '2026-12-17' }), { id: 'c', type: 'task', start: '2026-12-17', end: '2026-12-17' });
  assert.deepStrictEqual(R.repairWhen({ id: 'd', start: '2026-12-17T10:00', end: 'soon' }).end, '2026-12-17T10:00');
  assert.deepStrictEqual(R.repairWhen({ id: 'e', start: '2026-12-17T10:00', end: '2026-12-16T10:00' }).end, '2026-12-17T10:00', 'an end before the start');
  assert.deepStrictEqual(R.repairWhen({ id: 'f', start: 42, end: '2026-12-17' }), { id: 'f' });
  assert.deepStrictEqual(R.repairWhen({ id: 'g', start: '', end: '' }), { id: 'g' });
});

console.log(`\n${n} tests passed`);
