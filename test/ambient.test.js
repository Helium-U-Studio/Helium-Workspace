const test = require('node:test');
const assert = require('node:assert');
const A = require('../web/ambient.js');

// how much a signal changes from one sample to the next: high for white noise, low for brown
const roughness = (a) => { let s = 0; for (let i = 1; i < a.length; i++) s += Math.abs(a[i] - a[i - 1]); return s / (a.length - 1); };
const level = (a) => { let s = 0; for (const x of a) s += x * x; return Math.sqrt(s / a.length); };

test('noise: the right length, inside [-1, 1], the same every time, and white > pink > brown in roughness', () => {
  const n = 48000;
  const w = A.noise('white', n), p = A.noise('pink', n), b = A.noise('brown', n);
  for (const a of [w, p, b]) {
    assert.strictEqual(a.length, n);
    assert.ok(a.every((x) => x >= -1 && x <= 1));
    assert.ok(level(a) > 0.05, 'loud enough to hear');
  }
  assert.deepStrictEqual(A.noise('pink', 100, 3), A.noise('pink', 100, 3));
  assert.notDeepStrictEqual(A.noise('pink', 100, 3), A.noise('pink', 100, 4));
  assert.ok(roughness(w) > roughness(p) && roughness(p) > roughness(b), `${roughness(w)} ${roughness(p)} ${roughness(b)}`);
});

test('bursts: about the asked number per second, silent between them, crackles louder than drops', () => {
  const rate = 8000, n = rate * 4;
  const drops = A.bursts(n, rate, 30, { seed: 1 });
  const crackle = A.bursts(n, rate, 3, { seed: 2, sharp: true, length: 0.002 });
  const silent = (a) => a.filter((x) => x === 0).length / a.length;
  assert.ok(silent(drops) > 0.3 && silent(crackle) > 0.9, `${silent(drops)} ${silent(crackle)}`);
  assert.ok(Math.max(...crackle.map(Math.abs)) > Math.max(...drops.map(Math.abs)));
  assert.ok(drops.every((x) => x >= -1 && x <= 1));
});

test('the saved mix is cleaned', () => {
  const m = A.cleanMix({ master: 3, sounds: { rain: { on: 1, vol: -2 }, bogus: { on: true } }, timer: 45 });
  assert.strictEqual(m.master, 1);
  assert.deepStrictEqual(m.sounds.rain, { on: true, vol: 0 });
  assert.strictEqual(m.sounds.bogus, undefined);
  assert.strictEqual(m.timer, 0);
  assert.deepStrictEqual(Object.keys(A.cleanMix(null).sounds), A.SOUNDS.map((s) => s.id));
  assert.strictEqual(A.cleanMix(null).sounds.wind.on, false, 'nothing is on unless chosen');
});

// ---------- 3.0.1 test 5b ----------

test('normalize puts the loudest sample at the peak, and leaves silence alone', () => {
  const a = Float32Array.from([0.1, -0.2, 0.05]);
  A.normalize(a, 0.8);
  assert.ok(Math.abs(Math.max(...a.map(Math.abs)) - 0.8) < 1e-6);
  assert.ok(a[1] < 0, 'the shape is kept, not just the size');
  assert.ok(Math.abs(a[0] / a[2] - 2) < 1e-6, 'the ratios between samples do not change');
  const quiet = Float32Array.from([0, 0, 0]);
  assert.deepStrictEqual([...A.normalize(quiet, 0.8)], [0, 0, 0]);
});

test('softLimit only turns a signal down, never up', () => {
  const loud = Float32Array.from([2, -3, 1]);
  A.softLimit(loud, 0.9);
  assert.ok(Math.abs(Math.max(...loud.map(Math.abs)) - 0.9) < 1e-6);
  const quiet = Float32Array.from([0.1, -0.2]);
  A.softLimit(quiet, 0.9);
  assert.deepStrictEqual([...quiet], [0.1, -0.2].map((x) => Math.fround(x)), 'already quiet: untouched');
});

test('nothing a sound is built from ever clips', () => {
  // clipping is what made these harsh: a flattened peak is distortion, not loudness
  const rate = 24000, n = rate * 4;
  const layers = [
    A.noise('white', n, 11), A.noise('pink', n, 21), A.noise('brown', n, 31),
    A.bursts(n, rate, 55, { seed: 22, length: 0.012, ring: 2200, spread: 0.7 }),
    A.bursts(n, rate, 7, { seed: 52, sharp: true, length: 0.003, spread: 0.8, ring: 900 }),
  ];
  for (const a of layers) {
    const peak = Math.max(...a.map(Math.abs));
    assert.ok(peak <= 1, `peak ${peak}`);
    // a run of samples all sitting at the same value is what a clipped peak looks like
    let run = 0, worst = 0;
    for (let i = 1; i < a.length; i++) { run = Math.abs(a[i]) > 0.9 && a[i] === a[i - 1] ? run + 1 : 0; if (run > worst) worst = run; }
    assert.ok(worst < 3, `${worst} samples held flat at the peak`);
  }
});

test('a ringing burst has a pitch in it, a plain one does not', () => {
  const rate = 24000, n = rate * 2;
  // zero crossings: a damped sine crosses regularly, noise crosses about half the time
  const crossRate = (a) => { let c = 0, used = 0; for (let i = 1; i < a.length; i++) { if (a[i] === 0 && a[i - 1] === 0) continue; used++; if ((a[i] < 0) !== (a[i - 1] < 0)) c++; } return used ? c / used : 0; };
  const plain = A.bursts(n, rate, 20, { seed: 3, length: 0.02 });
  const rung = A.bursts(n, rate, 20, { seed: 3, length: 0.02, ring: 1200 });
  assert.ok(crossRate(rung) < crossRate(plain), `rung ${crossRate(rung)} vs plain ${crossRate(plain)}`);
  assert.notDeepStrictEqual([...plain], [...rung]);
  assert.deepStrictEqual([...A.bursts(n, rate, 20, { seed: 3, length: 0.02, ring: 1200 })], [...rung], 'still the same every time');
});

test('spread makes the bursts different sizes', () => {
  const rate = 8000, n = rate * 6;
  const runs = (a) => { const out = []; let len = 0; for (const x of a) { if (x !== 0) len++; else if (len) { out.push(len); len = 0; } } return out; };
  const same = runs(A.bursts(n, rate, 10, { seed: 9, length: 0.02 }));
  const varied = runs(A.bursts(n, rate, 10, { seed: 9, length: 0.02, spread: 0.8 }));
  const spreadOf = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) / m; };
  assert.ok(varied.length > 3 && same.length > 3);
  assert.ok(spreadOf(varied) > spreadOf(same) * 2, `${spreadOf(varied)} vs ${spreadOf(same)}`);
});

test('the swell gathers slowly and breaks quickly, and no two waves are the same', () => {
  const rate = 2000, n = rate * 120;
  const s = A.swell(n, rate, { period: 10, seed: 5, floor: 0.1 });
  assert.strictEqual(s.length, n);
  assert.ok(s.every((x) => x >= 0 && x <= 1), 'it is a gain, so it stays in 0..1');
  // a spread of 240,000 arguments overflows the stack, so these are looped
  let hi = 0, lo = 1;
  for (const x of s) { if (x > hi) hi = x; if (x < lo) lo = x; }
  assert.ok(hi > 0.75 && lo < 0.2, `swells to ${hi}, falls back to ${lo}`);
  // peaks: the gaps between them must vary, or it is just a sine with extra steps
  const peaks = [];
  for (let i = 1; i < n - 1; i++) if (s[i] > s[i - 1] && s[i] >= s[i + 1] && s[i] > 0.5) peaks.push(i);
  const gaps = [];
  for (let i = 1; i < peaks.length; i++) if (peaks[i] - peaks[i - 1] > rate) gaps.push(peaks[i] - peaks[i - 1]);
  assert.ok(gaps.length >= 4, `only ${gaps.length} waves in two minutes`);
  assert.ok(new Set(gaps).size > 1, 'every wave the same length is a siren, not the sea');
  // the rise should take longer than the fall
  const top = peaks.find((i) => s[i] > 0.7);
  let up = 0, down = 0;
  for (let i = top; i > 0 && s[i] > s[i - 1]; i--) up++;
  for (let i = top; i < n - 1 && s[i] >= s[i + 1]; i++) down++;
  assert.ok(up > down, `rise ${up} samples, fall ${down}`);
  assert.deepStrictEqual([...A.swell(rate * 10, rate, { period: 10, seed: 5 })], [...A.swell(rate * 10, rate, { period: 10, seed: 5 })]);
});

test('every sound names the layers it is built from', () => {
  for (const s of A.SOUNDS) {
    assert.ok(s.id && s.name, 'each has an id and a name');
    assert.ok(Array.isArray(s.parts) && s.parts.length, `${s.id} says what it is made of`);
  }
  assert.strictEqual(new Set(A.SOUNDS.map((s) => s.id)).size, A.SOUNDS.length, 'no duplicate ids');
});
