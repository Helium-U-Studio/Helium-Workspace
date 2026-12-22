// Events pinned to a time zone. The "local" zone is fixed to London so the results do not
// depend on the machine running the tests; this line has to come before any Date is made.
process.env.TZ = 'Europe/London';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../web/recurrence.js');
const Ics = require('../web/ics.js');

const iso = (ms) => new Date(ms).toISOString().slice(0, 16);
const local = (list) => list.map((o) => `${R.fmt(o.start)}-${R.fmtTime(o.end)}`);
const range = (a, b) => [R.parse(a), R.parse(b)];
const NY = 'America/New_York';

test('a clock time becomes the right moment, clock changes included', () => {
  assert.strictEqual(iso(R.zoneToInstant(NY, 2027, 0, 15, 9, 0)), '2027-01-15T14:00', 'winter: five hours behind UTC');
  assert.strictEqual(iso(R.zoneToInstant(NY, 2027, 6, 15, 9, 0)), '2027-07-15T13:00', 'summer: four hours behind');
  assert.strictEqual(iso(R.zoneToInstant(NY, 2027, 2, 14, 2, 30)), '2027-03-14T07:30', '02:30 does not exist that night: it becomes 03:30');
  assert.strictEqual(iso(R.zoneToInstant(NY, 2027, 10, 7, 1, 30)), '2027-11-07T05:30', '01:30 happens twice: the first one');
  assert.strictEqual(iso(R.zoneToInstant('Asia/Kolkata', 2027, 4, 1, 12, 0)), '2027-05-01T06:30', 'half-hour zones');
  assert.strictEqual(iso(R.zoneToInstant('Asia/Riyadh', 2027, 4, 1, 12, 0)), '2027-05-01T09:00', 'a zone with no clock changes');
  assert.strictEqual(iso(R.zoneToInstant('Pacific/Auckland', 2027, 0, 1, 0, 30)), '2026-12-31T11:30', 'a day ahead');
});

test('zone names are checked', () => {
  for (const ok of [NY, 'Europe/London', 'UTC', 'Asia/Tokyo']) assert.ok(R.validZone(ok), ok);
  for (const bad of ['', 'Mars/Olympus', 'New York', null, undefined, 42, 'x'.repeat(80)]) assert.ok(!R.validZone(bad), String(bad));
  assert.ok(!R.isZoned({ tz: NY, start: '2027-03-01T09:00', allDay: true }), 'all-day items have no zone');
  assert.ok(!R.isZoned({ tz: 'Mars/Olympus', start: '2027-03-01T09:00' }));
  assert.ok(!R.isZoned({ tz: NY, start: null }));
});

test('a weekly New York meeting moves for a London viewer while the two countries disagree', () => {
  // the US changes its clocks on 14 March 2027, the UK on 28 March
  const ev = { id: 'm', tz: NY, start: '2027-03-01T09:00', end: '2027-03-01T10:00', repeat: { freq: 'weekly', interval: 1 } };
  assert.deepStrictEqual(local(R.occurrences(ev, ...range('2027-03-01T00:00', '2027-04-06T00:00'))),
    ['2027-03-01T14:00-15:00', '2027-03-08T14:00-15:00', '2027-03-15T13:00-14:00', '2027-03-22T13:00-14:00', '2027-03-29T14:00-15:00', '2027-04-05T14:00-15:00']);
  // and again in autumn: UK back on 31 October, US on 7 November
  assert.deepStrictEqual(local(R.occurrences(ev, ...range('2027-10-18T00:00', '2027-11-09T00:00'))),
    ['2027-10-18T14:00-15:00', '2027-10-25T14:00-15:00', '2027-11-01T13:00-14:00', '2027-11-08T14:00-15:00']);
});

test('an event can land on another local day; skipping and "until" go by its own zone', () => {
  const tokyo = { id: 't', tz: 'Asia/Tokyo', start: '2027-06-10T07:30', end: '2027-06-10T08:30', repeat: { freq: 'daily', interval: 1, until: '2027-06-13' }, exceptions: ['2027-06-11'] };
  const occ = R.occurrences(tokyo, ...range('2027-06-01T00:00', '2027-07-01T00:00'));
  assert.deepStrictEqual(local(occ), ['2027-06-09T23:30-00:30', '2027-06-11T23:30-00:30', '2027-06-12T23:30-00:30'], 'Tokyo mornings are the evening before in London; 11 June (Tokyo) is skipped');
  assert.deepStrictEqual(occ.map((o) => o.day), ['2027-06-10', '2027-06-12', '2027-06-13']);
  assert.deepStrictEqual(occ.map((o) => o.key), ['t|2027-06-10', 't|2027-06-12', 't|2027-06-13']);
  // a range that only catches the local evening still finds it
  assert.deepStrictEqual(local(R.occurrences(tokyo, ...range('2027-06-09T23:00', '2027-06-10T00:00'))), ['2027-06-09T23:30-00:30']);
  assert.deepStrictEqual(R.occurrences(tokyo, ...range('2027-06-10T01:00', '2027-06-11T00:00')), []);
});

test('weekdays, month ends and leap days are those of the event zone', () => {
  // Auckland, Monday 08:00 is Sunday evening in London; byDay is Monday (1) in Auckland
  const akl = { id: 'a', tz: 'Pacific/Auckland', start: '2027-06-07T08:00', end: '2027-06-07T09:00', repeat: { freq: 'weekly', interval: 1, byDay: [1, 3] } };
  assert.deepStrictEqual(local(R.occurrences(akl, ...range('2027-06-06T00:00', '2027-06-14T00:00'))), ['2027-06-06T21:00-22:00', '2027-06-08T21:00-22:00', '2027-06-13T21:00-22:00']);
  const m31 = { id: 'b', tz: NY, start: '2027-01-31T20:00', end: '2027-01-31T21:00', repeat: { freq: 'monthly', interval: 1 } };
  assert.deepStrictEqual(local(R.occurrences(m31, ...range('2027-01-01T00:00', '2027-06-01T00:00'))), ['2027-02-01T01:00-02:00', '2027-04-01T01:00-02:00'], 'only months with a 31st, shown on the next London morning');
  const leap = { id: 'c', tz: NY, start: '2024-02-29T12:00', end: '2024-02-29T13:00', repeat: { freq: 'yearly', interval: 1 } };
  assert.deepStrictEqual(local(R.occurrences(leap, ...range('2025-01-01T00:00', '2029-01-01T00:00'))), ['2028-02-29T17:00-18:00']);
});

test('an event keeps its clock length across a clock change, and never ends before it starts', () => {
  const night = { id: 'n', tz: NY, start: '2027-03-13T23:00', end: '2027-03-14T04:00', repeat: { freq: 'none' } };
  const [o] = R.occurrences(night, ...range('2027-03-13T00:00', '2027-03-15T00:00'));
  assert.strictEqual((o.end - o.start) / 3600000, 4, '23:00 to 04:00 on the clock is four real hours that night');
  const gap = { id: 'g', tz: NY, start: '2027-03-14T02:10', end: '2027-03-14T02:50', repeat: { freq: 'none' } };
  const [g] = R.occurrences(gap, ...range('2027-03-13T00:00', '2027-03-15T00:00'));
  assert.ok(g.end >= g.start);
});

test('moments are written back as the event zone clock time', () => {
  const ev = { tz: NY, start: '2027-03-01T09:00', end: '2027-03-01T10:00' };
  assert.strictEqual(R.fmt(R.startOf(ev)), '2027-03-01T14:00');
  assert.strictEqual(R.fmt(R.endOf(ev)), '2027-03-01T15:00');
  assert.strictEqual(R.fmtFor(ev, R.parse('2027-07-20T18:30')), '2027-07-20T13:30', 'dropped at 18:30 London in July is 13:30 in New York');
  assert.strictEqual(R.fmtFor(ev, R.startOf(ev)), ev.start, 'round trip');
  const floating = { start: '2027-03-01T09:00', end: '2027-03-01T10:00' };
  assert.strictEqual(R.fmt(R.startOf(floating)), '2027-03-01T09:00');
  assert.strictEqual(R.fmtFor(floating, R.parse('2027-07-20T18:30')), '2027-07-20T18:30');
  assert.strictEqual(R.fmtFor({ ...ev, tz: 'Mars/Olympus' }, R.parse('2027-07-20T18:30')), '2027-07-20T18:30', 'an unknown zone falls back to floating');
});

test('events without a zone are untouched', () => {
  const ev = { id: 'f', start: '2027-03-27T09:00', end: '2027-03-27T10:00', repeat: { freq: 'daily', interval: 1 } };
  const occ = R.occurrences(ev, ...range('2027-03-27T00:00', '2027-03-30T00:00'));
  assert.deepStrictEqual(local(occ), ['2027-03-27T09:00-10:00', '2027-03-28T09:00-10:00', '2027-03-29T09:00-10:00']);
  assert.ok(occ.every((o) => o.day === undefined));
});

test('a shared calendar file names the event zone', () => {
  const text = Ics.toICS([{ id: 'm', type: 'event', title: 'Sync', tz: NY, start: '2027-03-01T09:00', end: '2027-03-01T10:00', repeat: { freq: 'weekly', interval: 1, until: '2027-03-15' }, exceptions: ['2027-03-08'] },
    { id: 'f', type: 'event', title: 'Local', start: '2027-03-01T09:00', end: '2027-03-01T10:00', repeat: { freq: 'none' } }], { name: 'x', tz: 'Europe/London' });
  assert.match(text, /DTSTART;TZID=America\/New_York:20270301T090000\r?\nDTEND;TZID=America\/New_York:20270301T100000/);
  assert.match(text, /UNTIL=20270316T035959Z/, 'the end of 15 March in New York, not in London');
  assert.match(text, /EXDATE;TZID=America\/New_York:20270308T090000/);
  assert.match(text, /DTSTART;TZID=Europe\/London:20270301T090000/);
});
