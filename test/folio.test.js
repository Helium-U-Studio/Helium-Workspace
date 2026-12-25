// Portfolios (web/folio.js): what is kept, dates, order, and the web page.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Folio = require('../web/folio.js');
const parts = [{ id: 'a', name: 'Projects' }, { id: 'b', name: 'Courses' }];
const item = (id, more = {}) => ({ id, part: 'a', title: id, ...more });
const folio = (items, more = {}) => Folio.clean([{ id: 'f', name: 'Mine', parts, items, ...more }])[0];

test('a damaged portfolio is repaired, and what is not understood is left out', () => {
  assert.deepEqual(Folio.clean(null), []);
  assert.deepEqual(Folio.clean([null, 5, {}, { id: '' }]), []);
  const p = Folio.clean([{ id: 'f', colour: 'red;}', layout: 'x', kind: 'y', cover: '../../a.png', items: [{ id: 'i', part: 'gone', from: '2024-13', to: 'now', hours: -4, media: [{ file: '..\\x', kind: 'image' }, { file: 'ok.png', kind: 'image' }, { file: 'x.exe', kind: 'program' }] }, { title: 'no id' }] }, { id: 'f', name: 'twice' }]);
  assert.equal(p.length, 1);
  assert.equal(p[0].name, 'Portfolio'); assert.equal(p[0].cover, ''); assert.equal(p[0].colour, Folio.COLOURS[0]); assert.equal(p[0].layout, 'grid');
  assert.equal(p[0].items.length, 1);
  const x = p[0].items[0];
  assert.equal(x.part, p[0].parts[0].id); assert.equal(x.from, ''); assert.equal(x.to, 'now'); assert.equal('hours' in x, false);
  assert.deepEqual(x.media.map((m) => m.file), ['ok.png']);
  assert.deepEqual(Folio.clean(p), p, 'cleaning twice changes nothing');
});
test('only web and mail addresses become links', () => {
  assert.equal(Folio.href('example.com/work'), 'https://example.com/work');
  assert.equal(Folio.href('me@example.com'), 'mailto:me@example.com');
  assert.equal(Folio.href('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'file:///c:/x', '//evil', 'https://a.com/"onload="x', 'a b', '', null]) assert.equal(Folio.href(bad), '', String(bad));
});
test('dates in words, and the newest first', () => {
  assert.equal(Folio.dates({ from: '2024-09', to: 'now' }), 'Sep 2024 – now');
  assert.equal(Folio.dates({ from: '2024-09', to: '2024-09' }), 'Sep 2024');
  assert.equal(Folio.dates({ from: '', to: '2025-01' }), 'Jan 2025');
  assert.equal(Folio.dates({ from: '', to: '' }), '');
  const o = Folio.byTime([{ id: 1, from: '', to: '' }, { id: 2, from: '2020-01', to: '2021-01' }, { id: 3, from: '2024-01', to: 'now' }, { id: 4, from: '2025-02', to: '' }, { id: 5, from: '2025-01', to: 'now' }]);
  assert.deepEqual(o.map((x) => x.id), [5, 3, 4, 2, 1]);
});
test('skills, hours, searching and moving', () => {
  const p = folio([item('x', { tags: 'Rust, C,Rust', hours: 7.5 }), item('y', { tags: ['Rust'], hours: 2, html: '<p>About <b>bees</b></p>' }), item('z', { part: 'b' })]);
  assert.deepEqual(Folio.skills(p), [['Rust', 2], ['C', 1]]);
  assert.equal(Folio.hours(p.items), 9.5);
  assert.deepEqual(Folio.shown(p, 'a', 'bees', '').map((x) => x.id), ['y']);
  assert.deepEqual(Folio.shown(p, 'a', 'b', '').map((x) => x.id), ['y'], 'the tag <b> is not a word');
  assert.deepEqual(Folio.shown(p, 'a', '', 'C').map((x) => x.id), ['x']);
  assert.deepEqual(Folio.move(p.items, 'z', 'a', 'x').map((x) => x.id + x.part), ['za', 'xa', 'ya']);
  assert.deepEqual(Folio.move(p.items, 'x', 'b', null).map((x) => x.id + x.part), ['ya', 'zb', 'xb']);
  assert.equal(Folio.move(p.items, 'none', 'a', 'x'), p.items);
});
test('the web page: nothing typed can become code, entries kept for yourself stay out, empty parts too', () => {
  const p = folio([item('one', { title: '<img src=x onerror=alert(1)>', sub: '"><script>', tags: ['<b>'], links: [{ label: '<i>', url: 'example.com' }, { label: 'bad', url: 'javascript:1' }], media: [{ file: 'a.png', kind: 'image', name: '" onload="x' }, { file: 'b.mp4', kind: 'video', name: '' }] }), item('two', { title: 'Only for me', own: true })], { name: 'A & B', line: '</style>', cover: 'c.png' });
  const h = Folio.page(p, { html: (s) => s, src: (m) => (m.kind === 'video' ? '' : `data:${m.file}`) });
  assert.equal(/<script|<img src=x|onload="x|javascript:|Only for me|<\/style>[^\n<]*<\/p>|<video/.test(h.replace(/<style>[\s\S]*?<\/style>/, '')), false);
  assert.match(h, /&lt;img src=x onerror=alert\(1\)&gt;/); assert.match(h, /href="https:\/\/example\.com"/);
  assert.equal(h.includes('>Courses<'), false, 'a part without entries');
  assert.match(h, /background-image:url\('data:c\.png'\)/);
});
test('the ink on the colour can be read', () => { assert.equal(Folio.ink('#ffffff'), '#10131c'); assert.equal(Folio.ink('#202040'), '#ffffff'); });

test('a share file: what is only for you and Library files stay out; what comes in gets new ids and only the files that came with it', () => {
  const p = Folio.clean([{ id: 'a', name: 'Mine', cover: 'c.png', parts: [{ id: 'p', name: 'Work' }, { id: 'q', name: 'More' }], items: [
    { id: 'x', part: 'q', title: 'One', html: '<p>hi</p>', media: [{ file: '1.png', kind: 'image', name: 'one' }, { file: 'gone.png', kind: 'image' }], files: [{ id: 'L1', name: 'Paper' }], links: [{ url: 'example.com' }] }, { id: 'y', part: 'p', title: 'Secret', own: true, media: [{ file: '2.png', kind: 'image' }] }] }])[0];
  const out = Folio.toShare(p); assert.equal(JSON.stringify(out).includes('Secret') || JSON.stringify(out).includes('L1') || JSON.stringify(out).includes('2.png'), false);
  let n = 0; const got = Folio.fromShare(JSON.parse(JSON.stringify(out)), { id: () => `n${n++}`, html: (h) => String(h || '').replace(/</g, '('), file: (f) => ({ '1.png': { file: 'new.png', kind: 'image' }, 'c.png': { file: 'v.mp4', kind: 'video' } })[f], now: '2026-12-25' });
  assert.deepEqual([got.name, got.cover, got.items.length, got.items[0].title, got.items[0].html], ['Mine', '', 1, 'One', '(p>hi(/p>']); assert.deepEqual(got.items[0].media.map((m) => m.file), ['new.png']);
  assert.equal(got.parts.find((s) => s.id === got.items[0].part).name, 'More'); assert.ok(!['a', 'x', 'p', 'q'].some((id) => JSON.stringify(got).includes(`"id":"${id}"`)));
  for (const bad of [null, 3, {}, { items: 'x' }]) assert.equal(Folio.fromShare(bad, { id: () => 'i', html: String, file: () => null, now: '' }), null);
  assert.equal(Folio.fromShare({ items: [null, 4, { title: 'T', media: 'x', links: [{ url: 'javascript:alert(1)' }] }] }, { id: () => `z${n++}`, html: () => '', file: () => null, now: '' }).items[0].links.length, 0);
});

test('one entry alone, and a portfolio as text', () => {
  const p = Folio.clean([{ id: 'a', name: 'Mine', line: 'Line', links: [{ label: 'Mail', url: 'me@example.com' }], parts: [{ id: 'p', name: 'Work' }, { id: 'q', name: 'Empty' }], items: [{ id: 'x', part: 'p', title: 'One', sub: 'Lead', from: '2026-01', to: '2026-03', links: [{ url: 'https://example.com/a' }] }, { id: 'y', part: 'p', title: 'Secret', own: true }] }])[0];
  assert.equal(Folio.plain(p), 'Mine\nLine\n\nWork\n• One · Lead · Jan 2026 – Mar 2026\n  https://example.com/a\n\nMail: me@example.com');
  const one = Folio.only(p, p.items[0]); assert.deepEqual([one.name, one.line, one.items.length, one.parts.length, one.links.length], ['One', 'Lead', 1, 1, 0]); assert.equal(p.items.length, 2);
});
