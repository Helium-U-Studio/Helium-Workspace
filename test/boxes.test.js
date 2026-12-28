// What belongs to a locked thing (web/boxes.js): taken out whole, nothing left behind, put back the same.
const test = require('node:test');
const assert = require('node:assert');
const B = require('../web/boxes.js');
const R = require('../web/recurrence.js');
const P = require('../web/pages.js');

const doc = () => ({
  version: 10,
  categories: [{ id: 'c1', name: 'Work', color: '#111' }, { id: 'c2', name: 'Secret plans', color: '#222' }, { id: 'c3', name: 'Home' }],
  events: [
    { id: 'e1', title: 'Seminar', category: 'c1', start: '2026-12-29T10:00', end: '2026-12-29T11:00', reminder: 10 },
    { id: 'e2', title: 'Hidden dinner', category: 'c2', start: '2026-12-29T19:00', end: '2026-12-29T21:00', reminder: 60, attach: [{ file: '17-dinner.png', kind: 'image' }] },
    { id: 'k1', type: 'task', title: 'Card one', board: 'b1', list: 'l1', done: [] }, { id: 'k2', type: 'task', title: 'Card two', board: 'b2', list: 'l2', category: 'c2', done: [] },
    { id: 'm1', type: 'task', title: 'Milestone', roadmap: 'w1', done: [] }],
  workspaces: [{ id: 'w0', name: 'Other', boards: [] }, { id: 'w1', name: 'Game', boards: [{ id: 'b1', name: 'Combat', lists: [{ id: 'l1', name: 'To do' }] }, { id: 'b2', name: 'Art', lists: [{ id: 'l2', name: 'To do' }] }] }],
  pages: [{ id: 'g1', ws: 'w1', parent: null, title: 'Design', html: '<img data-file="55.png">', banner: '56.png' }, { id: 'g2', ws: 'w1', parent: 'g1', title: 'Below' }, { id: 'g3', ws: 'w1', parent: null, title: 'Beside' }],
  notes: [{ id: 'n1', title: 'Note', html: 'x' }, { id: 'n2', kind: 'image', src: '9-pic.png' }], links: [{ id: 'x1', from: 'n1', to: 'n2' }],
  library: { items: [{ id: 'i1', title: 'My paper', file: '123-My "paper".docx' }, { id: 'i2', title: 'Else', file: '9-else.pdf' }], shelves: ['Books'], trash: [] },
  life: { topics: [{ id: 't' }], posts: [{ id: 'p1', topic: 't', title: 'Post' }] },
  flash: { decks: [{ id: 'd1', name: 'Deck' }], cards: [{ id: 'f1', deck: 'd1', front: 'a', frontImg: '3.png' }] },
  desktop: { items: [{ id: 'k', kind: 'file', name: 'My paper', libFile: '123-My "paper".docx' }, { id: 'a', kind: 'app' }], seeded: true },
  sheets: [{ id: 's1', name: 'OD' }], folios: [{ id: 'o1', name: 'Me', cover: '8.png', items: [{ media: [{ file: '7.mp4' }] }] }], lab: { timers: [], notebook: [{ id: 'y1', title: 'Plates' }] },
  settings: { downloads: [{ id: 'z', title: 'My paper', item: 'i1' }, { id: 'zz', item: 'i2' }], prefs: {} },
});
const ALL = [['category', 'c2'], ['project', 'w1'], ['board', 'b1'], ['page', 'g1'], ['item', 'i1'], ['sheet', 's1'], ['note', 'n1'], ['post', 'p1'], ['deck', 'd1'], ['folio', 'o1'], ['entry', 'y1']];
const sorted = (d) => JSON.stringify(d, (k, v) => (Array.isArray(v) && v.length && v[0] && v[0].id ? [...v].sort((a, b) => (a.id < b.id ? -1 : 1)) : v));

test('every kind is taken out whole and comes back the same; nothing given is changed', () => {
  for (const [kind, id] of ALL) {
    const d = doc(), before = JSON.stringify(d), t = B.take(d, { kind, id });
    assert.equal(B.kindOf(d, id), kind); assert.ok(t.data, kind); assert.equal(JSON.stringify(d), before, `${kind}: the data given stays as it is`);
    assert.equal(B.kindOf(t.doc, id), null, `${kind} is gone`); assert.ok(!JSON.stringify(t.doc).includes(`"${id}"`), `${kind}: its id is nowhere any more`);
    const back = B.put(t.doc, JSON.parse(JSON.stringify(t.data)));
    assert.equal(sorted(back), sorted(d), kind); assert.equal(B.needs(t.doc, t.data), null);
  }
});
test('nothing of a locked paper stays: not its download, its icon or its file name', () => {
  const t = B.take(doc(), { kind: 'item', id: 'i1' }), left = JSON.stringify(t.doc);
  assert.ok(!left.includes('My ')); assert.equal(t.doc.settings.downloads.length, 1); assert.equal(t.doc.desktop.items.length, 1); assert.deepEqual(t.doc.library.shelves, ['Books']);
  // the page's state keeps the downloads at the top
  const s = doc(); s.downloads = s.settings.downloads; s.settings = { theme: 'dark' };
  const u = B.take(s, { kind: 'item', id: 'i1' }); assert.equal(u.doc.downloads.length, 1); assert.deepEqual(u.doc.settings, { theme: 'dark' }); assert.equal(B.put(u.doc, u.data).downloads.length, 2);
});
test('a category comes back to its place, a board into its project', () => {
  const t = B.take(doc(), { kind: 'category', id: 'c2' }); assert.deepEqual(B.put(t.doc, t.data).categories.map((c) => c.id), ['c1', 'c2', 'c3']);
  const b = B.take(doc(), { kind: 'board', id: 'b1' }); assert.deepEqual(B.put(b.doc, b.data).workspaces[1].boards.map((x) => x.id), ['b1', 'b2']);
});
test('several at once: the most particular first, so a page keeps its own lock inside a locked project', () => {
  const d = doc(), { doc: rest, data } = B.strip(d, [{ key: 'P', kind: 'project', id: 'w1' }, { key: 'C', kind: 'category', id: 'c2' }, { key: 'G', kind: 'page', id: 'g1' }]);
  assert.deepEqual(data.get('G').lists.pages.map((p) => p.id), ['g1', 'g2']); assert.deepEqual(data.get('P').lists.pages.map((p) => p.id), ['g3']);
  assert.deepEqual(data.get('C').lists.events.map((e) => e.id), ['e2', 'k2']); assert.equal(rest.workspaces.length, 1);
  let back = rest; for (const x of data.values()) back = B.put(back, x); assert.equal(sorted(back), sorted(d));
  assert.equal(B.strip(d, [{ key: 'Q', kind: 'sheet', id: 'nope' }]).data.get('Q'), null);
});
test('a board without its project says so; opened alone, it becomes part of the project when that comes back', () => {
  const d = doc(), b = B.take(d, { kind: 'board', id: 'b1' }), w = B.take(b.doc, { kind: 'project', id: 'w1' });
  assert.equal(B.needs(w.doc, b.data), 'w1');
  const alone = B.put({ ...w.doc, workspaces: [...w.doc.workspaces, { id: 'w1', name: 'Opened without its project', boards: [] }] }, b.data), both = B.put(alone, w.data);
  assert.equal(both.workspaces.filter((x) => x.id === 'w1').length, 1); const game = both.workspaces.find((x) => x.id === 'w1');
  assert.equal(game.name, 'Game'); assert.deepEqual(game.boards.map((x) => x.id).sort(), ['b1', 'b2']);
});
test('pages that go round in a circle do not hang', () => {
  const d = doc(); d.pages = [{ id: 'g1', ws: 'w1', parent: 'g2' }, { id: 'g2', ws: 'w1', parent: 'g1' }]; assert.equal(B.take(d, { kind: 'page', id: 'g1' }).data.lists.pages.length, 2);
});
test('files: each one it uses, and new names everywhere, also with quotes in them', () => {
  const f = (kind, id) => B.files(B.take(doc(), { kind, id }).data, P.filesIn).map((x) => `${x.folder}/${x.file}`).sort();
  assert.deepEqual(f('category', 'c2'), ['media/17-dinner.png']); assert.deepEqual(f('item', 'i1'), ['library/123-My "paper".docx']); assert.deepEqual(f('page', 'g1'), ['doc-media/55.png', 'doc-media/56.png']);
  assert.deepEqual(f('folio', 'o1'), ['media/7.mp4', 'media/8.png']); assert.deepEqual(f('deck', 'd1'), ['media/3.png']); assert.deepEqual(f('note', 'n2'), ['media/9-pic.png']);
  const data = B.take(doc(), { kind: 'item', id: 'i1' }).data, now = JSON.parse(B.rename(JSON.stringify(data), [['123-My "paper".docx', '00000000000000000042.docx']]));
  assert.equal(now.lists['library.items'][0].file, '00000000000000000042.docx'); assert.equal(now.lists['desktop.items'][0].libFile, '00000000000000000042.docx'); assert.equal(now.lists['library.items'][0].title, 'My paper');
});
test('rings: only times, only what is still to come, not for what is done; across a change of the clocks', () => {
  const data = (events) => ({ lists: { events } }), at = (s) => new Date(s).getTime(), now = at('2026-12-28T12:00');
  const r = B.rings(B.take(doc(), { kind: 'category', id: 'c2' }).data, now, R); assert.deepEqual(r, [at('2026-12-29T18:00')]);
  assert.deepEqual(B.rings(data([{ id: 'x', type: 'task', start: '2026-12-29T00:00', end: '2026-12-29T23:59', allDay: true, reminder: 0, done: ['2026-12-29'] }]), now, R), []);
  assert.deepEqual(B.rings(data([{ id: 'x', start: '2026-12-29T00:00', end: '2026-12-29T23:59', allDay: true, reminder: 0 }]), now, R), [at('2026-12-29T09:00')]);
  const daily = B.rings(data([{ id: 'x', start: '2026-03-20T08:00', end: '2026-03-20T09:00', reminder: 0, repeat: { freq: 'daily' } }]), at('2026-03-20T12:00'), R);
  assert.ok(daily.length >= 13 && daily.every((t) => new Date(t).getHours() === 8), 'eight in the morning on every day'); assert.deepEqual(B.rings(data([{ id: 'x', start: '2027-03-01T08:00', end: '2027-03-01T09:00', reminder: 0 }]), now, R), []);
});
test('stored locks are read carefully, and a hidden one says nothing about itself', () => {
  const good = { id: '0123456789abcdef', show: 'hidden', head: {}, enc: { sealed: 'x' } };
  assert.deepEqual(B.clean([good, { ...good }, null, { id: '../x' }, 'x', { id: 'ABCDEF0123456789' }]), [good]); assert.deepEqual(B.clean({}), []);
  assert.ok(B.usable(good)); assert.ok(!B.usable({ id: good.id, head: {} }));
  const found = B.find(doc(), { kind: 'board', id: 'b1' }); assert.deepEqual(B.face('hidden', { kind: 'board' }, found), { show: 'hidden' });
  assert.deepEqual(B.face('name', { kind: 'board' }, found), { show: 'name', kind: 'board', name: 'Combat', parent: 'w1' });
});
