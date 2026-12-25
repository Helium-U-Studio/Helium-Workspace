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
