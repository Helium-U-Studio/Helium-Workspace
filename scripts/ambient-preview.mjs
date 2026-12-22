// Renders the ambient sounds to .wav files, so they can be listened to without building the app.
//
//   node scripts/ambient-preview.mjs [outdir] [seconds]
//
// web/ambient.js makes the layers; the app plays them through Web Audio (web/src/68-ambient.js).
// There is no Web Audio in Node, so the filters and the slow modulations are done here with the
// same shapes and the same numbers as that file. Keep the two in step: this is a listening aid,
// not a second implementation of the app — if the graph in 68-ambient.js changes, change it here.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const A = require('../web/ambient.js');

const RATE = 24000;
const OUT = process.argv[2] || 'dist/ambient-preview';
const SECS = Number(process.argv[3]) || 25;

/** One RBJ biquad section, its coefficients recomputed whenever the frequency moves. */
function biquad(type, rate) {
  let b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const set = (f, q) => {
    const w = (2 * Math.PI * Math.min(Math.max(f, 10), rate / 2 - 100)) / rate;
    const cw = Math.cos(w), sw = Math.sin(w), al = sw / (2 * q);
    let B0, B1, B2, A0, A1, A2;
    if (type === 'lowpass') { B0 = (1 - cw) / 2; B1 = 1 - cw; B2 = B0; }
    else if (type === 'highpass') { B0 = (1 + cw) / 2; B1 = -(1 + cw); B2 = B0; }
    else { B0 = al; B1 = 0; B2 = -al; } // bandpass, constant 0 dB peak
    A0 = 1 + al; A1 = -2 * cw; A2 = 1 - al;
    b0 = B0 / A0; b1 = B1 / A0; b2 = B2 / A0; a1 = A1 / A0; a2 = A2 / A0;
  };
  return {
    set,
    run(x) {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      return y;
    },
  };
}

/** A looping layer: reads the buffer round and round, as a looping BufferSource does. */
const looper = (data, startAt = 0) => {
  let i = Math.floor(startAt * RATE) % data.length;
  return () => { const v = data[i]; i = (i + 1) % data.length; return v; };
};

const chain = (...stages) => (x) => stages.reduce((v, f) => f(v), x);

/** Builds one channel of a sound: returns a function giving the next sample. */
function build(id, ch) {
  const seed = (n) => n + ch * 1000;
  const bed = Math.round(13 * RATE), sparse = Math.round(17 * RATE), move = Math.round(19 * RATE);
  if (id === 'white' || id === 'pink' || id === 'brown') {
    const n = looper(A.noise(id, bed, seed(11)));
    return () => n();
  }
  if (id === 'rain') {
    const hiss = looper(A.noise('pink', bed, seed(21)), ch * 1.7);
    const hp = biquad('highpass', RATE); hp.set(500, 0.707);
    const lp = biquad('lowpass', RATE); lp.set(11000, 0.707);
    const body = looper(A.noise('brown', Math.round(15 * RATE), seed(25)), ch * 1.7 + 1.7);
    const blp = biquad('lowpass', RATE); blp.set(700, 0.707);
    const drops = looper(A.bursts(sparse, RATE, 55, { seed: seed(22), length: 0.012, ring: 2200, spread: 0.7 }), ch * 1.7 + 3.4);
    const dhp = biquad('highpass', RATE); dhp.set(900, 0.707);
    const h = chain((x) => hp.run(x), (x) => lp.run(x));
    return () => h(hiss()) * 0.75 + blp.run(body()) * 0.35 + dhp.run(drops()) * 0.5;
  }
  if (id === 'wind') {
    const bedN = looper(A.noise('brown', bed, seed(31)), ch * 1.7);
    const bp = biquad('bandpass', RATE);
    const whN = looper(A.noise('pink', move, seed(35)), ch * 1.7 + 3.4);
    const wbp = biquad('bandpass', RATE);
    let t = 0;
    return () => {
      t++;
      const s = t / RATE;
      bp.set(420 + 260 * Math.sin(2 * Math.PI * 0.037 * s) + 140 * Math.sin(2 * Math.PI * 0.061 * s), 0.6);
      wbp.set(1400 + 700 * Math.sin(2 * Math.PI * 0.029 * s), 2.5);
      const g = 0.75 + 0.3 * Math.sin(2 * Math.PI * 0.043 * s);
      const wg = 0.06 + 0.05 * Math.sin(2 * Math.PI * 0.053 * s);
      return bp.run(bedN()) * g + wbp.run(whN()) * wg;
    };
  }
  if (id === 'waves') {
    const bedN = looper(A.noise('brown', bed, seed(41)), ch * 1.7);
    const lp = biquad('lowpass', RATE); lp.set(900, 0.707);
    const sw = looper(A.swell(move, RATE, { period: 11, seed: seed(61) }), ch * 1.7 + 1.7);
    const foamN = looper(A.noise('pink', Math.round(16 * RATE), seed(45)), ch * 1.7 + 5.1);
    const fhp = biquad('highpass', RATE); fhp.set(1800, 0.707);
    const fsw = looper(A.swell(Math.round(21 * RATE), RATE, { period: 11, seed: seed(65), floor: 0 }), ch * 1.7 + 6.8);
    return () => lp.run(bedN()) * sw() * 0.9 + fhp.run(foamN()) * fsw() * 0.22;
  }
  // fire
  const bedN = looper(A.noise('brown', bed, seed(51)), ch * 1.7);
  const lp = biquad('lowpass', RATE); lp.set(320, 0.707);
  const hissN = looper(A.noise('pink', Math.round(15 * RATE), seed(55)), ch * 1.7 + 1.7);
  const hbp = biquad('bandpass', RATE); hbp.set(1100, 0.7);
  const cr = looper(A.bursts(sparse, RATE, 7, { seed: seed(52), sharp: true, length: 0.003, spread: 0.8, ring: 900 }), ch * 1.7 + 3.4);
  const chp = biquad('highpass', RATE); chp.set(700, 0.707);
  return () => lp.run(bedN()) * 0.8 + hbp.run(hissN()) * 0.1 + chp.run(cr()) * 0.5;
}

/** 16-bit stereo WAV. */
function wav(left, right, rate) {
  const n = left.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, left[i])), r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
  }
  return buf;
}

mkdirSync(OUT, { recursive: true });
const n = Math.round(SECS * RATE);
for (const s of A.SOUNDS) {
  const L = new Float32Array(n), R = new Float32Array(n);
  const l = build(s.id, 0), r = build(s.id, 1);
  for (let i = 0; i < n; i++) { L[i] = l(); R[i] = r(); }
  // the app's own per-sound volume starts at 0.5, with the main volume at 0.6
  const g = 0.5 * 0.6;
  for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; }
  let peak = 0, sum = 0;
  for (let i = 0; i < n; i++) { const v = Math.abs(L[i]); if (v > peak) peak = v; sum += L[i] * L[i]; }
  const file = join(OUT, `${s.id}.wav`);
  writeFileSync(file, wav(L, R, RATE));
  console.log(`${s.name.padEnd(14)} peak ${peak.toFixed(3)}  rms ${Math.sqrt(sum / n).toFixed(4)}  -> ${file}`);
}
