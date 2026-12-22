const test = require('node:test');
const assert = require('node:assert');
const H = require('../web/habits.js');

const habit = (o) => ({ id: 'h', name: 'Read', days: [], created: '2026-12-01', log: [], ...o });

test('habits: due days, streaks that wait for today, best runs and the rate', () => {
  const h = habit({ log: ['2026-12-14', '2026-12-15', '2026-12-16'] });
  assert.strictEqual(H.streak(h, '2026-12-17'), 3, 'today not done yet: the streak still stands');
  assert.strictEqual(H.streak({ ...h, log: [...h.log, '2026-12-17'] }, '2026-12-17'), 4);
  assert.strictEqual(H.streak(h, '2026-12-18'), 0, 'a missed day breaks it');
  assert.strictEqual(H.best({ ...h, log: ['2026-12-02', '2026-12-03', '2026-12-10', '2026-12-11', '2026-12-12'] }), 3);
  // weekdays only: a weekend does not break the streak (17 Dec 2026 is a Thursday)
  const wk = habit({ days: [1, 2, 3, 4, 5], log: ['2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16'] });
  assert.ok(!H.due(wk, '2026-12-12') && H.due(wk, '2026-12-14'));
  assert.strictEqual(H.streak(wk, '2026-12-17'), 5);
  assert.strictEqual(H.rate(habit({ created: '2026-12-08', log: ['2026-12-10', '2026-12-12'] }), '2026-12-17', 10), 0.2);
  assert.strictEqual(H.rate(habit({ created: '2026-12-20' }), '2026-12-17'), null, 'nothing due before it was made');
  assert.strictEqual(H.streak(habit({ created: '2026-12-17' }), '2026-12-17'), 0);
});

test('habits: ticking days, never the future or before it was made; dates across DST and leap years', () => {
  const h = habit({});
  const t = H.toggle(h, '2026-12-10', '2026-12-17');
  assert.deepStrictEqual(t.log, ['2026-12-10']);
  assert.deepStrictEqual(H.toggle(t, '2026-12-10', '2026-12-17').log, [], 'untick');
  assert.strictEqual(H.toggle(h, '2026-12-18', '2026-12-17'), h, 'the future');
  assert.strictEqual(H.toggle(h, '2026-11-30', '2026-12-17'), h, 'before it was made');
  assert.strictEqual(H.toggle(h, '2026-02-30', '2026-12-17'), h, 'not a date');
  assert.strictEqual(H.addDays('2026-03-28', 2), '2026-03-30', 'over the UK clock change');
  assert.strictEqual(H.addDays('2026-10-24', 2), '2026-10-26');
  assert.strictEqual(H.addDays('2028-02-28', 1), '2028-02-29', 'leap year');
  assert.strictEqual(H.addDays('2026-12-31', 1), '2027-01-01');
  const yearLong = habit({ created: '2025-01-01', log: Array.from({ length: 400 }, (_, i) => H.addDays('2025-12-12', -i)) });
  assert.strictEqual(H.best(yearLong), 346, 'from its first day to the last ticked');
});

test('focus log totals by day and by week (Monday weeks), across month ends and DST', () => {
  const log = [
    { day: '2026-03-28', minutes: 25 }, { day: '2026-03-29', minutes: 50 }, { day: '2026-03-29', minutes: 25 }, // UK clocks go forward on 29 March 2026
    { day: '2026-03-31', minutes: 30 }, { day: '2026-04-01', minutes: 45 }, { day: '2026-04-02', minutes: 700 }, // over 600 counts as 600
    { day: 'bad', minutes: 10 }, { day: '2026-04-01', minutes: -5 }, { day: '2026-02-01', minutes: 25 }, null,
  ];
  const d = H.focusTotals(log, '2026-04-02', 7, 'day');
  assert.deepStrictEqual(d.map((x) => x.from), ['2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31', '2026-04-01', '2026-04-02']);
  assert.deepStrictEqual(d.map((x) => x.minutes), [0, 25, 75, 0, 30, 45, 600]);
  assert.deepStrictEqual(d.map((x) => x.sessions), [0, 1, 2, 0, 1, 1, 1]);
  const w = H.focusTotals(log, '2026-04-02', 3, 'week'); // Thursday 2 April: its week began Monday 30 March
  assert.deepStrictEqual(w.map((x) => x.from), ['2026-03-16', '2026-03-23', '2026-03-30']);
  assert.deepStrictEqual(w.map((x) => x.minutes), [0, 100, 675]);
  // a leap day and a year end
  assert.deepStrictEqual(H.focusTotals([{ day: '2028-02-29', minutes: 10 }], '2028-03-01', 2).map((x) => [x.from, x.minutes]), [['2028-02-29', 10], ['2028-03-01', 0]]);
  assert.strictEqual(H.focusTotals([{ day: '2026-12-28', minutes: 5 }], '2027-01-03', 1, 'week')[0].from, '2026-12-28', 'Sunday 3 Jan 2027 belongs to the week of Monday 28 Dec');
  assert.strictEqual(H.focusTotals([], '2026-04-02', 14).length, 14);
});

test('habit names from a note: list marks, tick boxes and numbers come off; headings, long lines and repeats are left out', () => {
  const t = 'Morning:\n- [ ] Read 20 pages\n* Walk the dog\n☐ Lab notebook\n2. Stretch\n3) Water\n\n  - [x] read 20 pages\n• ' + 'x'.repeat(61) + '\n☑ Journal\r\n';
  assert.deepStrictEqual(H.fromText(t), ['Read 20 pages', 'Walk the dog', 'Lab notebook', 'Stretch', 'Water', 'Journal']);
  assert.deepStrictEqual(H.fromText(''), []);
  assert.strictEqual(H.fromText(Array.from({ length: 40 }, (_, i) => `Habit ${i}`).join('\n')).length, 20);
});

test('focus time on one project this week (2.8b): only its sessions, the app’s own week start, month and DST edges', () => {
  const P = 'p0123456789ab', Q = 'pba9876543210';
  const log = [
    { day: '2026-12-14', minutes: 25, project: P }, // Monday
    { day: '2026-12-16', minutes: 50, project: P }, { day: '2026-12-16', minutes: 25, project: Q }, { day: '2026-12-16', minutes: 25 },
    { day: '2026-12-20', minutes: 700, project: P }, // Sunday; over 600 counts as 600
    { day: '2026-12-13', minutes: 30, project: P }, // the Sunday before
    { day: 'bad', minutes: 10, project: P }, { day: '2026-12-15', minutes: 0, project: P }, null,
  ];
  assert.deepStrictEqual(H.projectWeek(log, '2026-12-18', P, 1), { from: '2026-12-14', minutes: 675, sessions: 3 });
  // weeks that start on Sunday: the 13th is in, the 20th starts the next week
  assert.deepStrictEqual(H.projectWeek(log, '2026-12-18', P, 0), { from: '2026-12-13', minutes: 105, sessions: 3 });
  assert.deepStrictEqual(H.projectWeek(log, '2026-12-18', Q, 1), { from: '2026-12-14', minutes: 25, sessions: 1 });
  assert.strictEqual(H.projectWeek(log, '2026-12-18', null, 1).minutes, 0, 'untagged sessions belong to no project');
  assert.strictEqual(H.projectWeek(log, '2026-12-18', P, 9).from, '2026-12-14', 'a bad week start means Monday');
  // a week across the clocks going forward (UK, 29 March 2026) and across a year end
  assert.strictEqual(H.projectWeek([{ day: '2026-03-29', minutes: 20, project: P }], '2026-03-30', P, 1).minutes, 0, 'Sunday 29 March is the week before Monday 30');
  assert.strictEqual(H.projectWeek([{ day: '2026-03-29', minutes: 20, project: P }], '2026-03-29', P, 1).from, '2026-03-23');
  assert.deepStrictEqual(H.projectWeek([{ day: '2026-12-31', minutes: 15, project: P }], '2027-01-02', P, 1), { from: '2026-12-28', minutes: 15, sessions: 1 });
});
