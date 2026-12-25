'use strict';
// The assistants' editing rules (3.3, decision 048): web/assist-text.js, assist-kinds.js, assist.js
const test = require('node:test');
const assert = require('node:assert');
const quick = require('./quick.js');
const T = require('../web/assist-text.js');
const { KINDS, AREAS } = require('../web/assist-kinds.js');
const A = require('../web/assist.js');

let n = 0;
const card = (id, title, list, x = {}) => ({ id, type: 'task', title, start: null, end: null, allDay: true, category: null, repeat: { freq: 'none' }, reminder: null, desc: '', notes: '', exceptions: [], done: [], checklist: [], priority: 0, board: 'b1', list, order: 0, ...x });
function data() {
  return {
    events: [
      { id: 'e1', type: 'event', title: 'Meeting', start: '2026-12-24T10:00', end: '2026-12-24T11:30', allDay: false, category: 'c1', repeat: { freq: 'none' }, reminder: 10, desc: '<p>Bring <b>notes</b></p>', notes: 'Bring notes', exceptions: [] },
      { id: 'secret', type: 'event', title: 'Private thing', start: '2026-12-24T10:00', end: '2026-12-24T11:00', allDay: false, sensitive: true, repeat: { freq: 'none' }, exceptions: [] },
      card('k1', 'Parry window', 'l1', { milestone: 'm1' }), card('k2', 'Posture bar', 'l1', { order: 1 }), card('k3', 'Hidden card', 'l1', { order: 2, sensitive: true }),
      { ...card('t1', 'Buy milk', null), board: null, start: '2026-12-24T00:00', end: '2026-12-24T23:59' },
      { id: 'm1', type: 'event', title: 'Vertical slice', start: '2027-01-10T00:00', end: '2027-01-10T23:59', allDay: true, roadmap: 'w1', repeat: { freq: 'none' }, exceptions: [] },
    ],
    categories: [{ id: 'c1', name: 'Work', color: '#7c9cff', hidden: false }, { id: 'c2', name: 'Secret cat', color: '#ffffff', hidden: false, gone: true }],
    workspaces: [{ id: 'w1', name: 'Game', boards: [{ id: 'b1', name: 'Sprint', lists: [{ id: 'l1', name: 'To Do' }, { id: 'l2', name: 'Doing' }, { id: 'l3', name: 'Done' }] }], docColumns: [{ id: 'd1', name: 'Draft' }, { id: 'd2', name: 'Final' }] },
      { id: 'w2', name: 'Other', boards: [{ id: 'b2', name: 'Bugs', lists: [{ id: 'l9', name: 'To Do' }] }], docColumns: [{ id: 'd9', name: 'Draft' }] }],
    pages: [{ id: 'p1', ws: 'w1', parent: null, pos: 0, column: 'd1', order: 0, title: 'Combat', summary: '', banner: null, html: '<p>Parry is 200 ms.</p><img data-file="1.png">', cards: ['k1'] }, { id: 'p2', ws: 'w1', parent: 'p1', pos: 0, column: 'd1', order: 1, title: 'Posture', summary: '', banner: null, html: '', cards: [] }],
    notes: [{ id: 'n1', title: 'Idea', html: '<p>one</p>', color: '#fde68a', x: 0, y: 0, w: 240, h: 210, z: 1 }, { id: 'n2', title: '', html: '<p>two</p>', color: '#fde68a', x: 0, y: 0, w: 240, h: 210, z: 2 }, { id: 'pic', kind: 'image', src: 'x.png' }],
    links: [], alarms: [], reminders: [],
    flash: { decks: [{ id: 'dk', name: 'Micro' }], cards: [] }, desktop: { items: [{ id: 'a1', kind: 'app', name: 'Studio', path: 'C:\\x.exe', parent: null }, { id: 'f1', kind: 'folder', name: 'Games', parent: null }] },
    sheets: [{ id: 's1', name: 'Budget', cells: { A1: 'x', A2: '2', A3: '=A2*3' }, charts: [], chartAt: 0 }], lab: { notebook: [], plates: [], timers: [] },
    habits: [{ id: 'h1', name: 'Read', emoji: '', days: [], created: '2026-12-01', log: ['2026-12-22'] }], templates: [], online: [],
    library: { items: [{ id: 'x1', file: 'a.pdf', title: 'Paper', ext: 'pdf', shelf: 'Books', tags: [] }, { id: 'x2', written: true, title: 'Essay', html: '<p>Hello</p>', shelf: 'Mine', tags: [] }], shelves: ['Books', 'Documents', 'Mine'], cases: [], trash: [] },
    life: { topics: [{ id: 'tp', name: 'Learning', color: '#7c9cff' }], posts: [{ id: 'lp', topic: 'tp', title: 'Locked', html: '', locked: true, tags: [] }] },
    settings: { theme: 'dark', worldClocks: ['Oslo|Europe/Oslo'] },
  };
}
const ALL = Object.fromEntries(AREAS.map(([a]) => [a, 'edit']));
function ctx(areas = ALL, extra = {}) {
  const at = { off: 0, read: 1, write: 2, edit: 3 };
  return { can: (a, l) => at[areas[a] || 'off'] >= at[l], shared: (k, it) => !(it && (it.sensitive || it.locked || it.gone)), uid: () => `new${++n}`, now: '2026-12-23T01:00:00.000Z', ms: 1000000, today: '2026-12-23',
    clean: (h) => h, markdown: (h) => T.words(h), pictures: (h) => h.match(/<img[^>]*>/g) || [], swap: (h, a, b) => { if (h.split(a).length !== 2) throw new Error(`“${a}” is not there once.`); return h.replace(a, () => T.esc(b)); },
    validZone: (z) => z === 'Europe/London', parseMusic: (s) => (/youtu/.test(s) ? { kind: 'youtube', ref: null, video: 'abc', name: 'YouTube video' } : null), colours: ['#111111', '#222222'], noteColours: ['#fde68a'], centre: { x: 0, y: 0 }, eventMinutes: 60, eventReminder: 10, taskReminder: 0,
    settings: [{ key: 'theme', label: 'Theme', options: [['dark', 'Dark'], ['light', 'Light']] }, { key: 'worldClocks', label: 'World clocks', type: 'cities', cities: [{ id: 'Oslo|Europe/Oslo', name: 'Oslo' }, { id: 'Tokyo|Asia/Tokyo', name: 'Tokyo' }] }], ...extra };
}
const run = (d, changes, c = ctx()) => A.plan(c, d, changes);
const one = (d, action, kind, id, fields, c) => run(d, [{ action, kind, ...(id ? { id } : {}), ...(fields ? { fields } : {}) }], c);
const ev = (d, id) => d.events.find((e) => e.id === id);
const fails = (fn, re) => assert.throws(fn, (e) => { assert.match(e.message, re); return true; });

test('assist text: Markdown becomes rich text, with nothing in it able to run or load', () => {
  const h = (s, p) => T.toHtml(s, p).html;
  assert.strictEqual(h('# A\n\nb **c** *d* ~~e~~ ==f== `<g>`'), '<h1>A</h1><p>b <b>c</b> <i>d</i> <s>e</s> <mark>f</mark> <code>&lt;g&gt;</code></p>');
  assert.strictEqual(h('- a\n  - b\n- [x] c\n- [ ] d'), '<ul><li>a<ul><li>b</li></ul></li><li data-check="1">c</li><li data-check="0">d</li></ul>');
  assert.strictEqual(h('1. a\n2. b\n- c'), '<ol><li>a</li><li>b</li></ol><ul><li>c</li></ul>');
  assert.strictEqual(h('| a | b |\n| --- | --- |\n| 1 | x \\| y |'), '<table><tbody><tr><th>a</th><th>b</th></tr><tr><td>1</td><td>x | y</td></tr></tbody></table>');
  assert.strictEqual(h('```luau\nlocal x = **1**\n\nend\n```\nafter'), '<pre data-lang="luau">local x = **1**\n\nend</pre><p>after</p>');
  assert.strictEqual(h('[a](https://x.org/a_b_c) [b](javascript:alert(1)) [c](#page:p1)'), '<p><a href="https://x.org/a_b_c">a</a> b) <a href="#page:p1">c</a></p>');
  assert.strictEqual(h('<img src=x onerror=alert(1)> ![x](https://evil/x.png)'), '<p>&lt;img src=x onerror=alert(1)&gt; x</p>');
  assert.deepStrictEqual(T.toHtml('![one](picture:2) ![no](picture:9)', ['<img 1>', '<img 2>']), { html: '<p><img 2> no</p>', used: 1 });
  assert.strictEqual(h('snake_case_name and 2 * 3 * 4'), '<p>snake_case_name and 2 * 3 * 4</p>');
  assert.strictEqual(T.line('a\u202Eb\u0000\n c', 10), 'ab c', 'no control characters, no reversed text, one line');
  const t0 = performance.now(); T.toHtml('*'.repeat(20000)); T.toHtml('['.repeat(20000)); T.toHtml('`'.repeat(5000)); T.toHtml('| '.repeat(5000)); quick(t0, 3000, 'odd input does not hang it');
});

test('assist: a card and every one of its drop-down lists', () => {
  const d = data();
  const r = one(d, 'update', 'card', 'k1', { list: 'doing', priority: 'High', category: 'Work', due: '2027-01-02T14:00', reminder: '1 day before', milestone: 'Vertical slice', repeat: 'weekly', repeat_days: ['monday', 'fri'], colour: '#3EC3D6', checklist: ['Tune', { text: 'Test', done: true }] });
  const k = ev(d, 'k1');
  assert.deepStrictEqual([k.list, k.priority, k.category, k.start, k.end, k.allDay, k.reminder, k.milestone, k.color], ['l2', 3, 'c1', '2027-01-02T14:00', '2027-01-02T14:30', false, 1440, 'm1', '#3ec3d6']);
  assert.deepStrictEqual(k.repeat, { freq: 'weekly', interval: 1, byDay: [1, 5] });
  assert.deepStrictEqual(k.checklist.map((c) => [c.text, c.done]), [['Tune', false], ['Test', true]]);
  assert.match(r.lines[0], /^Change card “Parry window”/);
  assert.match(r.lines[0], /priority: None → High/);
  assert.match(r.lines[0], /list: To Do → Doing/);
  fails(() => one(data(), 'update', 'card', 'k1', { priority: 'Very' }), /“priority” has to be one of: None, Low, Medium, High, Urgent/);
  fails(() => one(data(), 'update', 'card', 'k1', { list: 'Nowhere' }), /no list called “Nowhere”\. There is: Sprint \/ To Do, Sprint \/ Doing/);
  fails(() => one(data(), 'update', 'card', 'k1', { category: 'Secret cat' }), /no category called/, 'a hidden choice reads as missing');
  assert.ok(!JSON.stringify(A.describe(ctx(), data(), { kind: 'card' })).includes('Secret cat'));
  assert.deepStrictEqual(A.describe(ctx(), data(), { kind: 'card' }).fields.priority.choices, ['None', 'Low', 'Medium', 'High', 'Urgent']);
});

test('assist: moving and ticking a card does what it does by hand', () => {
  const d = data();
  one(d, 'update', 'card', 'k2', { position: 1 });
  assert.deepStrictEqual(d.events.filter((e) => e.list === 'l1').sort((a, b) => a.order - b.order).map((e) => e.id), ['k2', 'k1', 'k3']);
  one(d, 'update', 'card', 'k1', { done: true });
  assert.strictEqual(ev(d, 'k1').list, 'l3'); assert.strictEqual(ev(d, 'k1').done.length, 1);
  one(d, 'update', 'card', 'k1', { done: false });
  assert.strictEqual(ev(d, 'k1').list, 'l1', 'back where it came from'); assert.deepStrictEqual(ev(d, 'k1').done, []);
  one(d, 'update', 'card', 'k1', { list: 'Done' });
  assert.strictEqual(ev(d, 'k1').done.length, 1, 'into Done ticks it');
  one(d, 'update', 'card', 'k1', { board: 'Bugs' });
  assert.deepStrictEqual([ev(d, 'k1').board, ev(d, 'k1').list, ev(d, 'k1').milestone], ['b2', 'l9', undefined], 'a milestone of another project is let go');
  one(d, 'update', 'card', 'k1', { board: null });
  assert.strictEqual(A.get(ctx(), d, { kind: 'task', id: 'k1' }).title, 'Parry window', 'off its board it is a task');
  one(d, 'update', 'task', 'k1', { list: 'l9' });
  assert.strictEqual(ev(d, 'k1').board, 'b2');
});

test('assist: dates, all day, length, time zones and month ends', () => {
  const d = data(), e = () => ev(d, 'e1');
  one(d, 'update', 'event', 'e1', { start: '2026-12-31T23:00' });
  assert.deepStrictEqual([e().start, e().end], ['2026-12-31T23:00', '2027-01-01T00:30'], 'keeps its length, over the year end');
  one(d, 'update', 'event', 'e1', { start: '2028-02-28', end: '2028-03-01' });
  assert.deepStrictEqual([e().start, e().end, e().allDay], ['2028-02-28T00:00', '2028-03-01T23:59', true]);
  one(d, 'update', 'event', 'e1', { start: '2027-02-28' });
  assert.strictEqual(e().end, '2027-03-02T23:59', 'three days stay three days');
  one(d, 'update', 'event', 'e1', { start: '2027-03-28T01:30', timezone: 'Europe/London' });
  assert.deepStrictEqual([e().start, e().end, e().tz], ['2027-03-28T01:30', '2027-03-28T02:30', 'Europe/London'], 'wall-clock times, also when the clocks change');
  fails(() => one(data(), 'update', 'event', 'e1', { start: '2027-02-29' }), /real date|YYYY-MM-DD/);
  fails(() => one(data(), 'update', 'event', 'e1', { end: '2026-12-24T09:00' }), /end has to be after the start/);
  fails(() => one(data(), 'update', 'event', 'e1', { timezone: 'Mars' }), /not a time zone/);
  fails(() => one(data(), 'update', 'event', 'e1', { repeat: 'daily', repeat_until: '2026-01-01' }), /ends before it starts/);
  one(d, 'update', 'task', 't1', { due: null });
  assert.deepStrictEqual([ev(d, 't1').start, ev(d, 't1').reminder], [null, null]);
  fails(() => one(d, 'update', 'task', 't1', { repeat: 'daily' }), /no date cannot repeat/);
  const r = one(d, 'create', 'event', null, { title: 'New', start: '2026-12-25T09:00' }).results[0];
  assert.deepStrictEqual([ev(d, r.id).end, ev(d, r.id).reminder], ['2026-12-25T10:00', 10]);
});

test('assist: a whole project in one go, later changes using earlier ones', () => {
  const d = data();
  const r = run(d, [
    { action: 'create', kind: 'project', ref: 'p', fields: { name: 'New game', first_board: null } },
    { action: 'create', kind: 'board', ref: 'b', fields: { project: '$p', name: 'Combat', lists: ['Ideas', 'Now', 'Done'] } },
    { action: 'create', kind: 'milestone', ref: 'm', fields: { project: '$p', title: 'Alpha', start: '2027-02-01' } },
    { action: 'create', kind: 'card', ref: 'c', fields: { board: '$b', list: 'Now', title: 'Dash', milestone: '$m' } },
    { action: 'create', kind: 'page', ref: 'g', fields: { project: '$p', title: 'Design', text: '# Pillars\n\n- one', cards: ['$c'], column: 'Final' } },
    { action: 'create', kind: 'page', fields: { project: '$p', title: 'Inside', parent: '$g' } },
  ].slice(0, 4).concat([{ action: 'create', kind: 'page_column', fields: { project: '$p', name: 'Later' } }, { action: 'create', kind: 'page', ref: 'g', fields: { project: '$p', title: 'Design', text: '# Pillars\n\n- one', cards: ['$c'], column: 'Later' } }, { action: 'create', kind: 'page', fields: { project: '$p', title: 'Inside', parent: '$g' } }]));
  const w = d.workspaces.find((x) => x.name === 'New game'), c = d.events.find((e) => e.title === 'Dash'), g = d.pages.find((p) => p.title === 'Design');
  assert.strictEqual(w.boards.length, 1); assert.strictEqual(c.list, w.boards[0].lists[1].id); assert.strictEqual(c.milestone, d.events.find((e) => e.title === 'Alpha').id);
  assert.strictEqual(g.html, '<h1>Pillars</h1><ul><li>one</li></ul>'); assert.deepStrictEqual(g.cards, [c.id]); assert.strictEqual(w.docColumns.find((x) => x.id === g.column).name, 'Later');
  assert.strictEqual(d.pages.find((p) => p.title === 'Inside').parent, g.id);
  assert.strictEqual(r.real, 7); assert.strictEqual(r.deletes, 0);
  assert.match(r.lines[5], /cards: Dash/, 'names, not ids');
  assert.ok(!r.lines.some((l) => /new\d+/.test(l)), 'no ids in what the person reads, so asking twice gives the same words');
  fails(() => run(data(), [{ action: 'create', kind: 'board', fields: { project: '$x', name: 'n' } }]), /uses \$x, which no earlier change here made/);
});

test('assist: writing. Whole text, added text, words changed in place; pictures that would go are said', () => {
  const d = data(), p = () => d.pages.find((x) => x.id === 'p1');
  const r = one(d, 'update', 'page', 'p1', { replace_text: [{ find: '200 ms', with: '150 ms <b>' }], append_text: '## Next', description: 'How it feels' });
  assert.strictEqual(p().html, '<p>Parry is 150 ms &lt;b&gt;.</p><img data-file="1.png"><h2>Next</h2>');
  assert.match(r.lines[0], /“200 ms” → “150 ms <b>”/);
  const w = one(d, 'update', 'page', 'p1', { text: 'All new' });
  assert.match(w.lines[0], /⚠ 1 of its pictures is not in the new text and will go/);
  const d2 = data();
  assert.ok(!/⚠/.test(one(d2, 'update', 'page', 'p1', { text: 'New ![pic](picture:1)' }).lines[0]));
  assert.strictEqual(d2.pages[0].html, '<p>New <img data-file="1.png"></p>');
  one(d2, 'update', 'library_item', 'x2', { append_text: 'More' });
  assert.strictEqual(d2.library.items[1].html, '<p>Hello</p><p>More</p>');
  fails(() => one(d2, 'update', 'library_item', 'x1', { text: 'no' }), /no text of its own/);
  one(d2, 'update', 'event', 'e1', { append_text: 'and **pens**' });
  assert.strictEqual(ev(d2, 'e1').notes, 'Bring notes\nand pens', 'the plain copy follows');
  one(d2, 'create', 'library_item', null, { title: 'Report', text: '# R', shelf: 'Mine' });
  assert.strictEqual(d2.library.items[2].written, true);
  one(d2, 'create', 'lab_note', null, { title: 'Streak plate', text: 'Aim:\nIsolate' });
  assert.strictEqual(d2.lab.notebook[0].body, 'Aim:\nIsolate');
});

test('assist: what is private is never found, read, changed or named; the person is told when a delete takes it along', () => {
  const d = data(), c = ctx();
  const all = Object.keys(KINDS).map((kind) => JSON.stringify([A.find(c, d, { kind, limit: 200 }), A.describe(c, d, { kind })])).join('\n');
  for (const w of ['Private thing', 'Hidden card', 'Secret cat', 'Locked', 'C:\\\\x.exe', 'a.pdf', 'x.png']) assert.ok(!all.includes(w), w);
  fails(() => A.get(c, d, { kind: 'card', id: 'k3' }), /no card with that id that is shared/);
  fails(() => A.get(c, d, { kind: 'card', id: 'zzz' }), /no card with that id that is shared/);
  fails(() => one(d, 'update', 'card', 'k3', { title: 'x' }), /no card with that id/);
  fails(() => one(d, 'delete', 'life_note', 'lp'), /no Life Note with that id/);
  const r = one(d, 'delete', 'project', 'w1');
  assert.match(r.lines[0], /^Delete project “Game” with 1 board, 3 cards, 1 milestone and 2 pages \(1 of them private/);
  assert.ok(!JSON.stringify(r.results).includes('private'), 'only the person is told');
  assert.deepStrictEqual([d.events.map((e) => e.id), d.pages.length], [['e1', 'secret', 't1'], 0]);
});

test('assist: permissions. Read, add and edit are three different things, area by area', () => {
  const c = ctx({ tasks: 'write', boards: 'read', calendar: 'off', pages: 'read' });
  assert.ok(run(data(), [{ action: 'create', kind: 'task', fields: { title: 'x' } }], c).real);
  fails(() => one(data(), 'update', 'task', 't1', { title: 'x' }, c), /does not let assistants change or delete things in “Tasks”/);
  fails(() => one(data(), 'delete', 'task', 't1', undefined, c), /change or delete/);
  fails(() => one(data(), 'create', 'card', null, { board: 'Sprint', title: 'x' }, c), /add things in “Projects, boards and cards”/);
  fails(() => one(data(), 'create', 'task', null, { title: 'x', board: 'Sprint' }, c), /add things in “Projects/, 'a task cannot slip onto a board');
  fails(() => A.find(c, data(), { kind: 'event' }), /is not shared/);
  assert.strictEqual(A.find(c, data(), { kind: 'category' }).total, 1, 'categories are choices of a task too');
  fails(() => one(data(), 'delete', 'project', 'w1', undefined, ctx({ boards: 'edit', pages: 'read' })), /also deletes its documentation/);
  // something added in the same list may be filled in without the edit permission
  assert.ok(run(data(), [{ action: 'create', kind: 'task', ref: 'a', fields: { title: 'x' } }, { action: 'update', kind: 'task', id: '$a', fields: { priority: 'Low' } }], c).real);
});

test('assist: one thing wrong stops the whole list, and says which', () => {
  fails(() => run(data(), [{ action: 'create', kind: 'task', fields: { title: 'ok' } }, { action: 'create', kind: 'task', fields: { titel: 'x' } }]), /^Change 2 \(create task\): a task has no “titel”.*Nothing was changed/);
  fails(() => run(data(), []), /at least one/); fails(() => run(data(), Array(101).fill({})), /at most 100/);
  fails(() => run(data(), [{ action: 'explode', kind: 'task' }]), /needs an action/);
  for (const kind of ['watch', 'vault', 'lock', '__proto__', 'constructor', 'assistants', 'gmail']) fails(() => run(data(), [{ action: 'update', kind, id: 'x', fields: { a: 1 } }]), /no kind called/);
  for (const key of ['__proto__', 'sensitive', 'locked', 'constructor']) fails(() => run(data(), [{ action: 'update', kind: 'card', id: 'k1', fields: JSON.parse(`{"${key}":false}`) }]), /has no/);
  fails(() => one(data(), 'update', 'setting', 'closeToTrayX', { value: true }), /no setting with that id/);
  fails(() => one(data(), 'update', 'desktop_icon', 'a1', { path: 'calc.exe' }), /has no “path”/);
  assert.strictEqual(one(data(), 'update', 'card', 'k1', { title: 'Parry window' }).real, 0, 'nothing different: nothing to ask');
});

test('assist: every kind can be added, changed and deleted, and the data it leaves is whole', () => {
  const make = { event: { title: 'A', start: '2026-12-25' }, category: { name: 'A' }, reminder: { text: 'A', at: '2026-12-25T09:00', repeat: 'Every weekday' }, alarm: { time: '07:30', days: ['mon'] }, task: { title: 'A' }, project: { name: 'A' }, board: { project: 'Game', name: 'A' }, list: { board: 'Sprint', name: 'A' }, card: { list: 'Doing', title: 'A' }, milestone: { project: 'w1', title: 'A', start: '2027-01-01', end: '2027-01-05' }, page: { project: 'Game', title: 'A' }, page_column: { project: 'Game', name: 'A' }, sticky_note: { text: 'A' }, note_link: { from: 'n1', to: 'n2' }, life_note: { title: 'A', topic: 'Learning' }, topic: { name: 'A' }, library_item: { title: 'A' }, shelf: { name: 'A' }, bookcase: { name: 'A' }, document_template: { name: 'A', text: 'x' }, sheet: { name: 'A', cells: { a1: 1, B2: '=A1*2' } }, deck: { name: 'A' }, flashcard: { deck: 'Micro', front: 'q', back: 'a' }, habit: { name: 'A', days: ['sunday'] }, template: { name: 'A', kind: 'card', priority: 'High', text: 'x' }, lab_note: { title: 'A' }, lab_plate: { label: 'A', colonies: 40 }, lab_timer: { name: 'A', seconds: 90 }, desktop_icon: { name: 'A' }, music_link: { link: 'https://youtu.be/abc' } };
  const change = { reminder: { text: 'B' }, alarm: { label: 'B', on: false }, shelf: { name: 'B' }, note_link: null, flashcard: { front: 'B' }, lab_plate: { label: 'B', volume_ul: 50.5 }, sheet: { name: 'B', cells: { A1: null }, chart: { type: 'Bar', from: 'a1', to: 'b9' } }, event: { title: 'B' }, task: { title: 'B' }, card: { title: 'B' }, milestone: { title: 'B', reached: true }, page: { title: 'B', parent: 'p1' }, sticky_note: { title: 'B', x: 5 }, life_note: { title: 'B', tags: ['x'] }, library_item: { title: 'B', add_note: 'see p. 4' }, lab_note: { title: 'B', append_text: 'more' } };
  assert.deepStrictEqual(Object.keys(KINDS).filter((k) => !make[k]), ['setting'], 'every kind is tried here');
  for (const kind of Object.keys(make)) {
    const d = data(), count = () => A.find(ctx(), d, { kind }).total, before = count();
    const id = one(d, 'create', kind, null, make[kind]).results[0].id;
    assert.strictEqual(count(), before + 1, `${kind} added`);
    assert.ok(A.get(ctx(), d, { kind, id }).id, kind);
    let now = id;
    if (change[kind] !== null) { const r = one(d, 'update', kind, id, change[kind] || { name: 'B' }); assert.strictEqual(r.real, 1, `${kind} changed`); now = r.results[0].id; assert.strictEqual(r.results[0].title, 'B', kind); }
    const del = one(d, 'delete', kind, now);
    assert.strictEqual(del.deletes, 1); assert.strictEqual(count(), before, `${kind} deleted`);
    assert.doesNotThrow(() => structuredClone(d));
  }
});

test('assist: a list of changes touches only the parts of the data its kinds name; helium-mcp names the same kinds', () => {
  // the page copies only those parts (72b-assist-edit.js), so writing to any other would skip the question
  const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
  const tries = [['card', 'k1', { priority: 1, milestone: null, board: 'Bugs', done: true, append_text: 'x' }], ['event', 'e1', { category: null, repeat: 'daily' }], ['category', 'c1', { name: 'Z' }], ['project', 'w1', { about: 'x' }], ['board', 'b1', { position: 1, project: 'Other' }], ['list', 'l2', { position: 1, limit: 3 }], ['milestone', 'm1', { project: 'Other' }], ['page', 'p2', { column: 'Final', parent: null, cards: ['k1'] }], ['page_column', 'd1', { position: 2 }], ['sticky_note', 'n1', { colour: '#ffffff' }], ['topic', 'tp', { name: 'Z' }], ['library_item', 'x2', { shelf: 'Books', add_note: 'x' }], ['shelf', 'Mine', { name: 'Z' }], ['sheet', 's1', { cells: { A1: '1' } }], ['deck', 'dk', { name: 'Z' }], ['habit', 'h1', { emoji: '📚' }], ['desktop_icon', 'a1', { folder: 'Games' }], ['setting', 'theme', { value: 'Light' }]];
  for (const [kind, id, fields] of tries) {
    for (const del of [false, true]) {
      if (del && kind === 'setting') continue;
      const d = data();
      for (const k of Object.keys(d)) if (!KINDS[kind].keys.includes(k)) freeze(d[k]);
      assert.doesNotThrow(() => one(d, del ? 'delete' : 'update', kind, id, del ? undefined : fields), `${kind} ${del ? 'delete' : 'update'}`);
    }
  }
  const rust = require('node:fs').readFileSync(require('node:path').join(__dirname, '../mcp-helper/src/main.rs'), 'utf8');
  assert.strictEqual(/const KINDS: &str\s*=\s*"([^"]*)"/.exec(rust)[1], Object.keys(KINDS).join(', '));
});

test('assist: containers keep or take what is in them, as in Helium', () => {
  const d = data();
  one(d, 'delete', 'category', 'c1'); assert.deepStrictEqual([ev(d, 'e1').category, ev(d, 'e1').color], [null, '#7c9cff']);
  one(d, 'delete', 'page', 'p1'); assert.strictEqual(d.pages[0].parent, null, 'the page inside moves up');
  one(d, 'delete', 'shelf', 'Mine'); assert.strictEqual(d.library.items[1].shelf, 'Documents');
  fails(() => one(d, 'delete', 'shelf', 'Books'), /own shelves/); fails(() => one(d, 'update', 'shelf', 'Books', { name: 'Z' }), /own shelves/);
  assert.match(one(d, 'delete', 'library_item', 'x1').lines[0], /and its file/); assert.deepStrictEqual(d.library.trash, ['a.pdf']);
  one(d, 'delete', 'milestone', 'm1'); assert.strictEqual(ev(d, 'k1').milestone, undefined);
  one(d, 'delete', 'card', 'k1'); assert.ok(!JSON.stringify(d.pages).includes('k1'));
  const d2 = data(); one(d2, 'delete', 'page_column', 'd1'); assert.ok(d2.pages.every((p) => p.column === 'd2'));
  fails(() => one(d2, 'delete', 'page_column', 'd9'), /at least one/);
  one(d2, 'update', 'desktop_icon', 'a1', { folder: 'Games' }); assert.strictEqual(d2.desktop.items[0].path, 'C:\\x.exe', 'the program is untouched');
  one(d2, 'update', 'habit', 'h1', { mark_done: ['2026-12-23'] }); assert.deepStrictEqual(d2.habits[0].log, ['2026-12-22', '2026-12-23']);
  fails(() => one(d2, 'update', 'habit', 'h1', { mark_done: ['2026-12-24'] }), /still to come/);
});

test('assist: settings by their own choices only, with the old value shown', () => {
  const d = data(), r = one(d, 'update', 'setting', 'theme', { value: 'Light' });
  assert.strictEqual(d.settings.theme, 'light'); assert.match(r.lines[0], /Change setting “Theme”\n {3}value: Dark → Light/);
  one(d, 'update', 'setting', 'worldClocks', { value: ['tokyo', 'Oslo'] }); assert.deepStrictEqual(d.settings.worldClocks, ['Tokyo|Asia/Tokyo', 'Oslo|Europe/Oslo']);
  fails(() => one(d, 'update', 'setting', 'theme', { value: 'url(x)' }), /has to be one of: Dark, Light/);
  fails(() => one(d, 'delete', 'setting', 'theme'), /can only be changed/);
  assert.deepStrictEqual(A.get(ctx(), d, { kind: 'setting', id: 'theme' }), { kind: 'setting', id: 'theme', value: 'Light', choices: ['Dark', 'Light'] });
});

test('assist: finding, with words, containers, dates and pages of results; sheets show what formulas come to', () => {
  const d = data(), c = ctx();
  assert.deepStrictEqual(A.find(c, d, { kind: 'card', query: 'PARRY' }).items.map((x) => x.id), ['k1']);
  assert.strictEqual(A.find(c, d, { kind: 'card', inside: 'l1' }).total, 2); assert.strictEqual(A.find(c, d, { kind: 'card', inside: 'w2' }).total, 0);
  assert.strictEqual(A.find(c, d, { kind: 'event', from: '2026-12-24', to: '2026-12-24' }).total, 1);
  const p = A.find(c, d, { kind: 'card', limit: 1 }); assert.deepStrictEqual([p.items.length, p.total, p.next_offset], [1, 2, 1]);
  assert.deepStrictEqual(A.get(c, d, { kind: 'sheet', id: 's1' }).results, { A3: '6' });
  assert.ok(A.describe(c, d).kinds.length === Object.keys(KINDS).length);
});

test('assist: a question with 10,000 cards in the data stays quick', () => {
  const d = data(); for (let i = 0; i < 10000; i++) d.events.push(card(`z${i}`, `Card ${i}`, 'l1', { order: i + 3 }));
  const t0 = performance.now();
  run(d, Array.from({ length: 100 }, (_, i) => ({ action: 'update', kind: 'card', id: `z${i}`, fields: { priority: 'High', category: 'Work' } })));
  const ms = Math.round(performance.now() - t0);
  quick(t0, 5000);
  console.log(`# 100 changes among 10,000 cards: ${ms} ms`);
});
