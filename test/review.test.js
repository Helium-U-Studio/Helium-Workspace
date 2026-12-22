// Year in review (web/review.js)
process.env.TZ = 'Europe/London';
const test = require('node:test');
const assert = require('node:assert');
globalThis.Recur = require('../web/recurrence.js');
globalThis.Habits = require('../web/habits.js');
const V = require('../web/review.js');

const data = {
  categories: [{ id: 'c1', name: 'Uni' }, { id: 'c2', name: 'SkyArena' }],
  events: [
    { id: 'e1', type: 'event', title: 'Lecture', start: '2026-01-05T10:00', end: '2026-01-05T12:00', allDay: false, category: 'c1', repeat: { freq: 'weekly', interval: 1, byDay: [1] } },
    { id: 'e2', type: 'event', title: 'Trip', start: '2026-03-03T00:00', end: '2026-03-05T23:59', allDay: true, repeat: { freq: 'none' } },
    { id: 'e3', type: 'event', title: 'NYE', start: '2025-12-31T22:00', end: '2026-01-01T02:00', allDay: false, repeat: { freq: 'none' } },
    { id: 'e4', type: 'event', title: 'Sync', start: '2026-03-29T00:30', end: '2026-03-29T03:00', allDay: false, category: 'c2', repeat: { freq: 'none' } },
    { id: 't1', type: 'task', title: 'Essay', start: '2026-02-10T23:59', end: '2026-02-10T23:59', done: ['x'], repeat: { freq: 'none' } },
    { id: 't2', type: 'task', title: 'Water plants', start: '2026-01-01T09:00', repeat: { freq: 'daily', interval: 1 }, done: ['2026-01-01', '2026-01-02', '2025-12-31', '2026-06-30'] },
    { id: 't3', type: 'task', title: 'Not done', start: '2026-02-11T09:00', done: [], repeat: { freq: 'none' } },
    { id: 't4', type: 'task', title: 'No date', done: ['x'], updated: '2026-07-04T10:00:00Z', repeat: { freq: 'none' } },
  ],
  focusLog: [
    { day: '2026-01-02', minutes: 25, project: 'p0123456789ab' }, { day: '2026-01-02', minutes: 700 }, { day: '2025-12-30', minutes: 50 }, { day: '2026-12-18', minutes: 45, project: 'p0123456789ab' },
  ],
  habits: [
    { name: 'Stretch', created: '2025-11-01', days: [], log: ['2025-12-31', '2026-01-01', '2026-01-02', '2026-01-03', '2026-02-01'] },
    { name: 'Read', created: '2026-05-01', days: [], log: ['2026-05-01'] },
    { name: 'Old', created: '2024-01-01', days: [], log: ['2025-01-01'] },
  ],
  library: { items: [{ added: '2026-04-01T00:00:00Z' }, { added: '2025-04-01T00:00:00Z' }, {}] },
  notes: [{ created: '2026-02-02T00:00:00Z' }, { created: 'bad' }],
  life: { posts: [{ created: '2026-08-08T00:00:00Z' }, { created: '2026-09-09T00:00:00Z' }] },
};

test('events: occurrences in the year, hours of timed ones, by month, busiest day, top categories', () => {
  const r = V.year(data, 2026);
  // 52 Mondays of lectures in 2026, the trip, the sync; NYE began in 2025 and is left out
  assert.strictEqual(r.events.count, 52 + 1 + 1);
  assert.strictEqual(r.events.byMonth[0], 4, 'four Mondays in January 2026');
  assert.strictEqual(r.events.byMonth[2], 5 + 1 + 1, 'five Mondays, the trip and the sync in March');
  // 52 lectures × 2 h, the trip is all-day (no hours), the sync 00:30–03:00 across the clocks going forward is 1.5 real hours
  assert.strictEqual(r.events.hours, 104 + 1.5);
  assert.deepStrictEqual(r.categories.map((c) => [c.name, c.count]), [['Uni', 52], ['SkyArena', 1]]);
  assert.deepStrictEqual(r.busiest, { day: '2026-01-05', count: 1 }, 'ties go to the earliest day');
});

test('tasks, focus, habits, library and notes', () => {
  const r = V.year(data, 2026);
  assert.strictEqual(r.tasks.done, 1 + 3 + 1, 'the essay, three ticks of the daily task in 2026, the undated one by when it was updated');
  assert.strictEqual(r.tasks.byMonth[0], 2);
  assert.strictEqual(r.tasks.byMonth[6], 1);
  assert.strictEqual(r.focus.minutes, 25 + 600 + 45, 'capped at 600 a session, 2025 left out');
  assert.strictEqual(r.focus.sessions, 3);
  assert.deepStrictEqual(r.focus.byProject, { p0123456789ab: 70 });
  assert.deepStrictEqual(r.habits.map((h) => [h.name, h.days, h.best]), [['Stretch', 4, 3], ['Read', 1, 1]], 'the 31 December tick does not count towards 2026');
  assert.strictEqual(r.library, 1);
  assert.deepStrictEqual(r.notes, { sticky: 1, life: 2 });
});

test('empty data, other years, and the list of years', () => {
  const empty = V.year({}, 2026);
  assert.strictEqual(empty.events.count, 0);
  assert.strictEqual(empty.busiest, null);
  assert.deepStrictEqual(empty.categories, []);
  assert.strictEqual(V.year(data, 2025).events.count, 1, 'NYE belongs to 2025');
  assert.deepStrictEqual(V.years(data), [2026, 2025]);
  assert.deepStrictEqual(V.years({}), []);
});
