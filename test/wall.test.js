const test = require('node:test');
const assert = require('node:assert');
const W = require('../web/wall.js');

test('every wallpaper has four colours at every minute, and midnight joins up', () => {
  for (const [id] of W.LIVE) {
    for (let m = 0; m < 1440; m += 7) for (const c of W.colours(id, m / 60)) { assert.strictEqual(c.length, 3); for (const v of c) assert.ok(Number.isInteger(v) && v >= 0 && v <= 255); }
    const near = (a, b) => a.every((c, i) => c.every((v, j) => Math.abs(v - b[i][j]) <= 2));
    assert.ok(near(W.colours(id, 23.99), W.colours(id, 0)), `${id} jumps at midnight`);
    for (const h of [6, 10, 15, 19, 22]) assert.ok(near(W.colours(id, h - 0.01), W.colours(id, h)), `${id} jumps at ${h}`);
  }
});
test('the light theme has clear colours of its own, all light enough for dark words', () => {
  for (const [id] of W.LIVE) for (let h = 0; h < 24; h += 0.5) {
    const [top, low] = W.colours(id, h, true), sum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    assert.ok(sum(top) > 88 && sum(low) > 150, `${id} at ${h}: ${top} ${low}`);
    assert.ok(Math.max(...top) - Math.min(...top) > 60, `${id} at ${h} is pale: ${top}`);
    if (!['drammen', 'newyork', 'damascus'].includes(id)) assert.notDeepStrictEqual(W.colours(id, h, true), W.colours(id, h)); // a city by day is the same in both themes
  }
  assert.strictEqual(W.hourOf(new Date(), false, true), 12);
  assert.deepStrictEqual([W.nameOf('stars', true), W.nameOf('stars', false), W.nameOf('tide', true)], ['Above the clouds', 'Night sky', 'Tide']);
});
test('morning is lighter than the night', () => {
  const light = (h) => W.colours('tide', h)[1].reduce((a, b) => a + b, 0);
  assert.ok(light(10) > light(0) * 2);
});
test('a name or an hour that means nothing still gives a picture', () => {
  assert.strictEqual(W.known('evil'), 'aurora');
  assert.deepStrictEqual(W.colours('evil', NaN), W.colours('aurora', 22));
  assert.deepStrictEqual(W.colours('tide', 25), W.colours('tide', 1));
  assert.match(W.css('stars', 3), /^radial-gradient\(.*linear-gradient\(180deg, rgb\(\d+, \d+, \d+\), rgb\(\d+, \d+, \d+\)\)$/);
});
test('following the day is a choice, and stars come out at night', () => {
  const d = new Date(2026, 5, 1, 9, 30);
  assert.strictEqual(W.hourOf(d, true), 9.5);
  assert.strictEqual(W.hourOf(d, false), 22);
  assert.strictEqual(W.night(12), 0);
  assert.strictEqual(W.night(1), 1);
  assert.strictEqual(W.night(23), 1);
  assert.ok(W.night(19) > 0 && W.night(19) < 1);
});

test('the lanterns over the lake: none by day, fewer at dusk, each inside the band of its four, moving without a jump', () => {
  const few = (a) => [...Array(28)].map((_, i) => [...a.fly.slice(i * 4, i * 4 + 4), i >> 2]).filter((f) => f[3] > 0);
  assert.equal(few(W.lanterns(10, 1.78, 0)).length, 0);
  const a = W.lanterns(10, 1.78, 1), now = few(a), next = few(W.lanterns(10.02, 1.78, 1));
  assert.ok(now.length > 20 && now.every((f) => f[3] <= 1 && f[2] > 0 && f[2] < 1 && a.band[f[4] * 2] < f[1] && a.band[f[4] * 2 + 1] > f[1]));
  assert.ok(few(W.lanterns(10, 1.78, 0.3)).length < now.length);
  assert.ok(now.filter((f) => next.some((g) => Math.hypot(f[0] - g[0], f[1] - g[1]) < 0.002)).length >= now.length - 1);
});
