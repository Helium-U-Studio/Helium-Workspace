// Drammen and New York (web/cities.js): painted to the end, the same every time, with nothing that is not a number.
const test = require('node:test');
const assert = require('node:assert');
const C = require('../web/cities.js');
const quick = require('./quick.js');

global.Path2D = class { moveTo() {} lineTo() {} closePath() {} ellipse() {} arc() {} rect() {} };
// a canvas that draws nothing and writes down what it is asked for
function studio() {
  const all = [];
  const make = (width, height) => {
    const log = [], gradient = { addColorStop: (at, c) => { assert.ok(at >= 0 && at <= 1, `stop ${at}`); assert.ok(!/NaN|undefined/.test(c), c); } }, own = { canvas: null };
    const q = new Proxy(own, {
      get: (o, k) => (k in o ? o[k] : k === 'createLinearGradient' || k === 'createRadialGradient' ? (...a) => { assert.ok(a.every(Number.isFinite), `${String(k)} ${a}`); return gradient; }
        : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
          : (...a) => { for (const v of a) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${String(k)}(${a})`); log.push(`${String(k)} ${a.map((v) => (typeof v === 'number' ? v.toFixed(4) : typeof v)).join()}`); }),
      set: (o, k, v) => { if (typeof v === 'string') assert.ok(!/NaN|undefined/.test(v), `${String(k)} = ${v}`); if (typeof v === 'number') assert.ok(Number.isFinite(v), String(k)); o[k] = v; return true; }
    });
    const c = { width, height, getContext: () => q, log }; own.canvas = c; all.push(c); return c;
  };
  return { make, all };
}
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
test('which light at which hour; the light theme is always by day', () => {
  const at = (light) => [0, 5.9, 6, 7.9, 8, 15.9, 16, 19.9, 20, 23, -1, 24].map((h) => C.modeAt(h, light)[0]).join('');
  assert.equal(at(false), 'nneeddeennnn');
  assert.equal(at(true), 'dddddddddddd');
  for (const id of C.IDS) for (const mode of C.MODES) { const q = C.look(id, mode); assert.ok([...q.cols.flat(), q.night, q.day, ...q.sun, ...q.sunc].every(Number.isFinite)); assert.equal(q.cols.length, 4); }
});
test('a city or a light there is not is refused', () => {
  for (const [id, mode] of [['paris', 'day'], ['drammen', 'noon'], ['__proto__', 'day'], ['constructor', 'day']]) assert.throws(() => C.paint(id, 640, 360, mode, studio().make).next(), /no such city/);
});
