'use strict';
const test = require('node:test'), assert = require('node:assert'), Sky = require('../web/sky.js');
const at = (o) => ({ code: 0, now: 720, rise: 480, set: 1000, isDay: true, wind: 10, from: 240, ...o });
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

test('every weather code has a kind of sky, and an unknown one is cloudy', () => {
  const all = { 0: 'clear', 1: 'clear', 2: 'partly', 3: 'cloud', 45: 'fog', 48: 'fog', 51: 'drizzle', 57: 'drizzle', 61: 'rain', 67: 'rain', 71: 'snow', 77: 'snow', 80: 'rain', 82: 'rain', 85: 'snow', 86: 'snow', 95: 'storm', 96: 'storm', 99: 'storm' };
  for (const [c, k] of Object.entries(all)) assert.strictEqual(Sky.kindOf(Number(c)), k, c);
  for (const c of [undefined, null, 42, -1, 'x']) assert.strictEqual(Sky.kindOf(c), 'cloud');
});
test('the light comes and goes with sunrise and sunset', () => {
  assert.strictEqual(Sky.scene(at({ now: 720 })).day, 1);
  assert.strictEqual(Sky.scene(at({ now: 100 })).day, 0);
  assert.ok(Math.abs(Sky.scene(at({ now: 480 })).day - 0.5) < 0.01);
  assert.ok(Sky.scene(at({ now: 1000 })).glow > 0.95 && Sky.scene(at({ now: 720 })).glow === 0);
  let was = Sky.scene(at({ now: 0 })).colours;
  for (let m = 1; m < 1440; m++) { const c = Sky.scene(at({ now: m })).colours; c.forEach((x, i) => x.forEach((v, j) => assert.ok(Math.abs(v - was[i][j]) < 9 && v >= 0 && v <= 255, `${m}`))); was = c; }
});
test('no sunrise or sunset (far north, or an old forecast): goes by whether it is day', () => {
  assert.strictEqual(Sky.scene(at({ rise: null, set: null, isDay: false })).day, 0);
  assert.strictEqual(Sky.scene(at({ rise: 700, set: 700, isDay: true })).day, 1);
});
test('white words can be read on every sky: never too light where they stand', () => {
  for (const code of [0, 2, 3, 45, 55, 65, 75, 99]) for (let now = 0; now < 1440; now += 15) assert.ok(lum(Sky.scene(at({ code, now })).colours[1]) < 135, `${code} at ${now}`);
});
test('a storm is darker than rain, and rain than a clear day', () => {
  const l = (code) => lum(Sky.scene(at({ code })).colours[0]);
  assert.ok(l(95) < l(65) && l(65) <= l(0) + 12);
});
test('the wind pushes to the side it blows to', () => {
  assert.ok(Sky.scene(at({ wind: 40, from: 90 })).wind < 0 && Sky.scene(at({ wind: 40, from: 270 })).wind > 0);
  assert.ok(Math.abs(Sky.scene(at({ wind: 900 })).wind) <= 1);
});
test('the sentence about the coming hours', () => {
  const time = Array.from({ length: 48 }, (_, i) => `2026-12-${24 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
  const h = (f) => ({ time, weather_code: time.map((_, i) => f(i)) });
  assert.strictEqual(Sky.summary(h((i) => (i > 28 ? 61 : 3)), 19, 3), 'Rain from about 05:00.');
  assert.strictEqual(Sky.summary(h((i) => (i < 21 ? 61 : 3)), 19, 61), 'Rain until about 21:00.');
  assert.strictEqual(Sky.summary(h((i) => (i > 21 ? 95 : 61)), 19, 61), 'Rain now, thunderstorms from about 22:00.');
  assert.strictEqual(Sky.summary(h(() => 73), 3, 73), 'Snow for the rest of the day.');
  assert.strictEqual(Sky.summary(h(() => 1), 3, 1), 'Staying dry for the next 24 hours.');
  assert.strictEqual(Sky.summary(null, 0, 1), ''); assert.strictEqual(Sky.summary({ time: [], weather_code: [] }, 0, 61), '');
});
test('the moon: known new and full moons', () => {
  const near = (d, p) => { const x = Math.abs(Sky.moonPhase(Date.parse(d)) - p); assert.ok(Math.min(x, 1 - x) < 0.03, `${d} ${Sky.moonPhase(Date.parse(d))}`); };
  near('2024-04-08T18:21:00Z', 0); near('2024-08-19T18:26:00Z', 0.5); near('2025-03-14T06:55:00Z', 0.5); near('1999-08-11T11:08:00Z', 0);
});
test('lightning: at most three flashes in any second, dark most of the time', () => {
  let rises = [], was = 0, up = false, dark = 0;
  for (let i = 0; i < 60 * 120; i++) { const l = Sky.flash(i / 120).light; if (l > was + 0.05 && !up) { rises.push(i / 120); up = true; } else if (l < was) up = false; if (l < 0.05) dark++; was = l; }
  assert.ok(rises.length >= 7, String(rises.length));
  rises.forEach((r) => assert.ok(rises.filter((x) => x >= r && x < r + 1).length <= 3));
  assert.ok(dark / 7200 > 0.8);
});
