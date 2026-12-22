// Ambient sound mixer (2.8c item 17): the sound itself, made in the app (no sound files, no
// downloads). Pure and unit-tested (test/ambient.test.js): sample buffers from a seeded random
// generator, so they are the same every time. 68-ambient.js plays them through Web Audio.
//
// 3.0.1 test 5b: the sounds were thin and obviously looping. Three things were wrong, and all
// three are fixed here rather than in the player:
//   - every layer was hard-clipped to ±1, which is distortion, not loudness. `normalize` scales
//     to a peak instead, so nothing clips.
//   - rain was noise bursts with no body: a tick, not a drop. `bursts` can now ring, which is
//     what makes water sound like water.
//   - waves were a sine, and a sine sounds like a siren, not the sea. `swell` is an asymmetric
//     curve — a slow gather and a quicker break — with every wave a different length.
(function (root) {
  'use strict';

  // a small seeded generator (mulberry32), so tests can check exact output
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Scales a signal so its loudest sample sits at `peak`, leaving the shape alone.
   * This is what clipping is not: clipping flattens the peaks and adds harmonics the sound never
   * had, which is most of why these used to sound harsh. A silent buffer is left as it is.
   */
  function normalize(a, peak = 0.9) {
    let max = 0;
    for (let i = 0; i < a.length; i++) { const v = a[i] < 0 ? -a[i] : a[i]; if (v > max) max = v; }
    if (max === 0) return a;
    const k = peak / max;
    for (let i = 0; i < a.length; i++) a[i] *= k;
    return a;
  }

  /**
   * Scales a signal down only if it would clip, and leaves it alone otherwise.
   * Normalising bursts to a fixed peak would throw away the difference between a quiet drop and a
   * loud crackle, which is the whole point of them; all that is needed is that they never clip.
   */
  function softLimit(a, peak = 0.95) {
    let max = 0;
    for (let i = 0; i < a.length; i++) { const v = a[i] < 0 ? -a[i] : a[i]; if (v > max) max = v; }
    return max > peak ? normalize(a, peak) : a;
  }

  /** n samples of white, pink or brown noise in [-1, 1]. Pink is Paul Kellet's filter; brown is integrated white. */
  function noise(kind, n, seed = 1) {
    const r = rng(seed);
    const out = new Float32Array(n);
    if (kind === 'white') {
      for (let i = 0; i < n; i++) out[i] = r() * 2 - 1;
      return out;
    }
    if (kind === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < n; i++) {
        const w = r() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
      return normalize(out);
    }
    // brown. The leak keeps it from wandering off to a DC offset, which would waste headroom and
    // thump when the loop comes round.
    let last = 0;
    for (let i = 0; i < n; i++) {
      last = (last + 0.02 * (r() * 2 - 1)) / 1.02;
      out[i] = last;
    }
    return normalize(out);
  }

  /**
   * Short sharp sounds scattered in n samples: rain drops, fire crackles.
   * `perSecond` at `rate` samples a second.
   *
   * Options: `length` seconds and `sharp` as before; `ring` adds a damped sine of about that many
   * hertz to each one, randomised a little per burst, which is what turns a dry tick into a drop
   * of water hitting something; `spread` varies the length of each burst, so they are not all the
   * same size. Default `ring` 0 and `spread` 0 keep the plain burst this had before.
   */
  function bursts(n, rate, perSecond, { seed = 7, length = 0.004, sharp = false, ring = 0, spread = 0 } = {}) {
    const r = rng(seed);
    const out = new Float32Array(n);
    const count = Math.round((n / rate) * perSecond);
    for (let k = 0; k < count; k++) {
      const scale = spread ? 1 + (r() * 2 - 1) * spread : 1;
      const len = Math.max(8, Math.round(length * scale * rate));
      if (len >= n) continue;
      const at = Math.floor(r() * (n - len));
      const amp = (sharp ? 0.5 : 0.15) + r() * (sharp ? 0.5 : 0.35);
      // each drop rings at its own pitch, as a different-sized drop would
      const hz = ring ? ring * (0.6 + r() * 0.9) : 0;
      const w = (2 * Math.PI * hz) / rate;
      for (let i = 0; i < len; i++) {
        const env = Math.exp((-i / len) * (sharp ? 9 : 5));
        const body = ring ? Math.sin(w * i) * 0.7 + (r() * 2 - 1) * 0.3 : r() * 2 - 1;
        out[at + i] += body * amp * env;
      }
    }
    return softLimit(out);
  }

  /**
   * A control curve in [floor, 1] that gathers slowly and breaks quickly, over and over, with no
   * two waves the same length: the shape of surf rather than of a sine.
   * `period` is the average seconds a wave takes. Meant to be played as a buffer into a gain, so
   * the shape is heard rather than approximated by an oscillator.
   */
  function swell(n, rate, { period = 11, seed = 5, floor = 0.12 } = {}) {
    const r = rng(seed);
    const out = new Float32Array(n);
    let i = 0;
    while (i < n) {
      const secs = period * (0.7 + r() * 0.6);
      const len = Math.max(1, Math.round(secs * rate));
      const rise = Math.round(len * (0.55 + r() * 0.2)); // the gather is the longer half
      const top = floor + (1 - floor) * (0.75 + r() * 0.25); // not every wave is as big
      for (let k = 0; k < len && i < n; k++, i++) {
        const t = k < rise ? k / rise : (k - rise) / Math.max(1, len - rise);
        // a soft rise, then a steeper fall with a little foam left behind it
        const v = k < rise
          ? floor + (top - floor) * (t * t * (3 - 2 * t))
          : floor + (top - floor) * Math.pow(1 - t, 1.8);
        out[i] = v;
      }
    }
    return out;
  }

  // the sounds, in the order they are listed; `parts` says how 68-ambient.js builds each
  const SOUNDS = [
    { id: 'rain', name: 'Rain', parts: ['pink:highpass500:lowpass11000', 'body', 'drops'] },
    { id: 'wind', name: 'Wind', parts: ['brown:bandpass:two slow lfos', 'whistle'] },
    { id: 'waves', name: 'Waves', parts: ['brown:lowpass:swell', 'foam'] },
    { id: 'fire', name: 'Fire crackle', parts: ['brown:lowpass320', 'hiss', 'crackle'] },
    { id: 'white', name: 'White noise', parts: ['white'] },
    { id: 'pink', name: 'Pink noise', parts: ['pink'] },
    { id: 'brown', name: 'Brown noise', parts: ['brown'] },
  ];

  /** The saved mix, cleaned: { master 0..1, sounds: { id: { on, vol 0..1 } }, timer minutes }. */
  function cleanMix(m) {
    const o = m && typeof m === 'object' ? m : {};
    const num = (v, d) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
    const sounds = {};
    for (const s of SOUNDS) {
      const x = o.sounds && o.sounds[s.id];
      sounds[s.id] = { on: !!(x && x.on), vol: num(x && x.vol, 0.5) };
    }
    return { master: num(o.master, 0.6), sounds, timer: [0, 15, 30, 60, 90].includes(o.timer) ? o.timer : 0 };
  }

  const api = { rng, noise, normalize, softLimit, bursts, swell, SOUNDS, cleanMix };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Ambient = api;
})(typeof window !== 'undefined' ? window : globalThis);
