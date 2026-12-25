// Drammen and New York (web/cities.js): painted to the end, the same every time, with nothing that is not a number.
const test = require('node:test');
const assert = require('node:assert');
const C = require('../web/cities.js');
const quick = require('./quick.js');

const studio = require('./studio.js');
const paint = (id, mode, w = 640) => { const s = studio(), run = C.paint(id, w, w / 16 * 9, mode, s.make); let steps = 0, r; do { r = run.next(); steps++; } while (!r.done); return { ...r.value, steps, ...s }; };

test('each city by day, at sunset and at night: painted to the end in many steps, every number a number', () => {
  for (const id of C.IDS) for (const mode of C.MODES) {
    const t = performance.now(), r = paint(id, mode);
    quick(t, 2500, `${id} ${mode}`);
    assert.ok(r.steps > 30, `${id} ${mode}: ${r.steps} steps`);
    assert.ok(r.pic.log.length > 4000, `${id} ${mode}: ${r.pic.log.length}`);
    assert.deepEqual([r.pic.width, r.pic.height, r.mask.width, r.lights.width, r.lback.width], [640, 360, 640, 160, 160]);
    assert.ok(r.smokes.length > 0 && r.smokes.length <= 10 && r.smokes.every((s) => s.length === 3 && s.every(Number.isFinite)));
    assert.deepEqual(paint(id, mode).pic.log, r.pic.log); // the same again
  }
});
test('the size does not change what is drawn', () => {
  const a = paint('newyork', 'day', 640).mask.log.filter((x) => x.startsWith('fillRect')), b = paint('newyork', 'day', 1920).mask.log.filter((x) => x.startsWith('fillRect'));
  assert.equal(a.length, b.length);
});
test('what the graphics card gets: the mask as one byte a point, the mirror at half size, a small copy', () => {
  const r = paint('drammen', 'night', 1280), p = C.parts(r, r.make);
  assert.deepEqual([p.city.width, p.mask.data.length, p.back.width, p.low.city.width, p.low.mask.data.length], [1280, 1280 * 720, 640, 960, 960 * 540]);
});
test('what passes by: always a number, on the sheet, and back again after two rounds (one in a film)', () => {
  const near = (a, b) => ['put', 'cut', 'birds', 'flock'].every((k) => a[k].every((v, i) => Number.isFinite(v) && Math.abs(v - b[k][i]) < 1e-3));
  for (const id of C.IDS) for (const mode of C.MODES) for (const t of [0, 7.3, 41, 79.9, 5000]) {
    const a = C.passers(id, mode, t), f = C.passers(id, mode, t, 2);
    assert.ok(near(a, C.passers(id, mode, t + C.ROUND * 2)), `${id} ${mode} ${t}`); assert.ok(near(f, C.passers(id, mode, t + C.ROUND, 2)), `film ${id} ${mode} ${t}`);
    assert.ok([0, 1, 2, 3, 4, 5, 6, 7].filter((i) => a.put[i * 4 + 2]).length >= 2, `${id}: something moves`);
    assert.notDeepEqual([...a.put, ...a.birds], [...C.passers(id, mode, t + 1).put, ...C.passers(id, mode, t + 1).birds]);
  }
  for (const [name, [x, y, w, h]] of Object.entries(C.CELLS)) assert.ok(x >= 0 && y >= 0 && x + w <= 1 && y + h <= 0.5, name);
});
test('the cat of Damascus: her tail hangs still, and sways slowly twice in forty seconds', () => {
  const at = (t) => { const p = C.passers('damascus', 'day', t).put, i = [0, 1, 2, 3, 4, 5, 6, 7].find((k) => p[k * 4 + 3] > 6.5); return p[i * 4 + 3] - 8; }; let moves = 0, was = false, quickest = 0;
  for (let t = 0; t < 40; t += 0.1) { const now = Math.abs(at(t)) > 0.06; if (now && !was && Math.abs(at(t + 0.5)) > Math.abs(at(t))) moves++; was = now; quickest = Math.max(quickest, Math.abs(at(t + 0.1) - at(t)) * 10); }
  assert.equal(moves, 4); assert.ok(quickest < 0.6, `${quickest}`); // to one side and to the other, twice
});
test('the flag over Damascus is the one of 2025: green above, white, black below, three red stars', () => {
  const log = paint('damascus', 'day').sheet.log, at = log.findIndex((x) => x.startsWith('fillRect rgba(11,122,67,1)'));
  const y = [0, 1, 2].map((i) => Number(log[at + i].split(' ').pop().split(',')[1]));
  assert.ok(at >= 0); assert.match(log[at + 1], /^fillRect rgba\(251,250,245,1\)/); assert.match(log[at + 2], /^fillRect rgba\(23,23,27,1\)/); assert.ok(y[0] < y[1] && y[1] < y[2]);
  assert.equal(log.slice(at + 3, at + 3 + 39).filter((x) => x.startsWith('beginPath')).length, 3);
});
test('which light at which hour; the light theme is always by day', () => {
  const at = (light) => [0, 5.9, 6, 7.9, 8, 15.9, 16, 19.9, 20, 23, -1, 24].map((h) => C.modeAt(h, light)[0]).join('');
  assert.equal(at(false), 'nneeddeennnn');
  assert.equal(at(true), 'dddddddddddd');
  for (const id of C.IDS) for (const mode of C.MODES) { const q = C.look(id, mode); assert.ok([...q.cols.flat(), q.night, q.day, ...q.sun, ...q.sunc].every(Number.isFinite)); assert.equal(q.cols.length, 4); }
});
test('a city or a light there is not is refused', () => {
  for (const [id, mode] of [['paris', 'day'], ['drammen', 'noon'], ['__proto__', 'day'], ['constructor', 'day']]) assert.throws(() => C.paint(id, 640, 360, mode, studio().make).next(), /no such city/);
});
