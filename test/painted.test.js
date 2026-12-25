// The small paintings (web/painted.js): whole, the same every time, and quick enough.
const test = require('node:test');
const assert = require('node:assert');
const P = require('../web/painted.js');
const quick = require('./quick.js');

test('every painting has strokes that are numbers, the same for one seed and others for another', () => {
  for (const [id] of P.SCENES) for (const [w, h] of [[132, 384], [600, 160]]) {
    const t = performance.now(), a = P.strokes(id, w, h, 'x');
    quick(t, 400, id);
    assert.ok(a.length > 800 && a.length < 60000, `${id} ${w}: ${a.length}`);
    for (const s of a) {
      const all = [...(s.e || (s.p || s.g).flat()), ...s.c, s.a, s.w || 1];
      assert.ok(all.every(Number.isFinite), id);
      assert.ok(s.c.every((v) => v >= 0 && v <= 255), `${id}: ${s.c}`);
    }
    assert.deepEqual(P.strokes(id, w, h, 'x').slice(0, 50), a.slice(0, 50));
    assert.notDeepEqual(P.strokes(id, w, h, 'y').slice(0, 50), a.slice(0, 50));
  }
});
test('how a painting moves: still where the cat sits, flowing in the sky, four numbers for every point', () => {
  for (const [id] of P.SCENES) { const f = P.flow(id, 64, 36, 16 / 9, 'wall'); assert.equal(f.length, 64 * 36 * 4); assert.ok(f.some((v, i) => i % 4 < 2 ? Math.abs(v - 128) > 20 : v > 40), id); }
  const f = P.flow('cat', 128, 72, 16 / 9, 'wall'), at = (x, y) => [...f.slice((Math.floor(y * 72) * 128 + Math.floor(x * 128)) * 4).slice(0, 2)];
  assert.ok(at(0.705, 0.78).every((v) => Math.abs(v - 128) < 6), `the cat: ${at(0.705, 0.78)}`);
  assert.ok(at(0.4, 0.4).some((v) => Math.abs(v - 128) > 25), `the sky: ${at(0.4, 0.4)}`);
});
