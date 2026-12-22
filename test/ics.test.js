const assert = require('assert');
const Ics = require('../web/ics.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const pick = (o) => ({ type: o.type, title: o.title, start: o.start, end: o.end, allDay: o.allDay, repeat: o.repeat, exceptions: o.exceptions, notes: o.notes });

const items = [
  { id: 'a', type: 'event', title: 'Lunch; with, Sam', start: '2026-12-15T12:30', end: '2026-12-15T13:30', allDay: false, notes: 'Line 1\nLine 2', repeat: { freq: 'none' }, exceptions: [] },
  { id: 'b', type: 'event', title: 'Trip', start: '2026-12-18T00:00', end: '2026-12-20T23:59', allDay: true, notes: '', repeat: { freq: 'none' }, exceptions: [] },
  { id: 'c', type: 'event', title: 'Gym', start: '2026-12-01T18:00', end: '2026-12-01T19:00', allDay: false, notes: '',
    repeat: { freq: 'weekly', interval: 2, byDay: [2, 4], until: '2027-03-01' }, exceptions: ['2026-12-17'] },
  { id: 'd', type: 'task', title: 'Send invoice', start: '2026-12-16T00:00', end: '2026-12-16T23:59', allDay: true, notes: '', repeat: { freq: 'none' }, exceptions: [], done: [] },
  { id: 'e', type: 'task', title: 'Push fix', start: '2026-12-16T16:00', end: '2026-12-16T16:30', allDay: false, notes: '', repeat: { freq: 'none' }, exceptions: [], done: ['x'] },
  { id: 'f', type: 'task', title: 'Someday', start: null, end: null, allDay: true, notes: '', repeat: { freq: 'none' }, exceptions: [], done: [] },
];

t('export then import gives the same items back', () => {
  const text = Ics.toICS(items, { name: 'Shared: Test', tz: 'Europe/London' });
  assert.ok(text.startsWith('BEGIN:VCALENDAR\r\n') && text.endsWith('END:VCALENDAR\r\n'));
  text.split('\r\n').forEach((l) => assert.ok(l.length <= 75, 'line too long'));
  const back = Ics.fromICS(text);
  assert.strictEqual(back.name, 'Shared: Test');
  assert.strictEqual(back.items.length, items.length);
  items.forEach((it, i) => assert.deepStrictEqual(pick(back.items[i]), pick(it), it.title));
  assert.strictEqual(back.items[4].done, true);
  assert.strictEqual(back.items[3].done, false);
  assert.strictEqual(back.items[0].uid, 'a@calendar-app');
});

t('imports a file from another calendar app', () => {
  const text = [
    'BEGIN:VCALENDAR', 'X-WR-CALNAME:Football', 'BEGIN:VEVENT', 'UID:1', 'SUMMARY:Kick-off\\, away',
    'DTSTART:20261219T150000Z', 'DTEND:20261219T170000Z', 'RRULE:FREQ=WEEKLY;BYDAY=SA;COUNT=3', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:2', 'SUMMARY:Very long title that has been folded by the other ap', ' p onto two lines',
    'DTSTART;VALUE=DATE:20261225', 'DTEND;VALUE=DATE:20261226', 'END:VEVENT',
    'BEGIN:VEVENT', 'SUMMARY:broken, no start', 'END:VEVENT', 'END:VCALENDAR',
  ].join('\n');
  const { name, items: got } = Ics.fromICS(text);
  assert.strictEqual(name, 'Football');
  assert.strictEqual(got.length, 2);
  assert.strictEqual(got[0].title, 'Kick-off, away');
  assert.strictEqual(got[0].start, '2026-12-19T15:00'); // tests run with TZ=Europe/London
  assert.deepStrictEqual(got[0].repeat, { freq: 'weekly', interval: 1, byDay: [6] });
  assert.strictEqual(got[1].title, 'Very long title that has been folded by the other app onto two lines');
  assert.deepStrictEqual([got[1].start, got[1].end, got[1].allDay], ['2026-12-25T00:00', '2026-12-25T23:59', true]);
});


t('2.8c: a named zone is kept as the event time zone; an unknown one is counted', () => {
  const text = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:a', 'SUMMARY:Standup NY', 'DTSTART;TZID=America/New_York:20270105T090000', 'DTEND;TZID=America/New_York:20270105T093000', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:b', 'SUMMARY:Quoted', 'DTSTART;TZID="Asia/Tokyo":20270106T100000', 'DTEND;TZID="Asia/Tokyo":20270106T110000', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:c', 'SUMMARY:Outlook name', 'DTSTART;TZID=GMT Standard Time:20270107T100000', 'DTEND;TZID=GMT Standard Time:20270107T110000', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:d', 'SUMMARY:UTC', 'DTSTART:20270108T100000Z', 'DTEND:20270108T110000Z', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:e', 'SUMMARY:Mixed', 'DTSTART;TZID=Europe/Paris:20270109T100000', 'DTEND;TZID=Europe/London:20270109T100000', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  const { items } = Ics.fromICS(text);
  const by = (t) => items.find((i) => i.title === t);
  assert.deepStrictEqual([by('Standup NY').tz, by('Standup NY').start, by('Standup NY').end], ['America/New_York', '2027-01-05T09:00', '2027-01-05T09:30']);
  assert.strictEqual(by('Quoted').tz, 'Asia/Tokyo');
  assert.strictEqual(by('Outlook name').tz, undefined);
  assert.strictEqual(by('Outlook name').unknownZone, 'GMT Standard Time');
  assert.strictEqual(by('Outlook name').start, '2027-01-07T10:00', 'kept as written');
  assert.strictEqual(by('UTC').tz, undefined, 'a UTC time is converted, not zoned');
  assert.deepStrictEqual([by('Mixed').tz, by('Mixed').end], ['Europe/Paris', '2027-01-09T11:00'], 'an end that is not after the start (here, written in another zone) means an hour');
});
console.log(`\n${n} tests passed`);
