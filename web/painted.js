// Small paintings of Helium's own (3.7.0): bookmarks, and covers for documents. Pure: a scene and a size
// give a list of brush strokes, always the same for one seed; web/src/05d-painted.js puts them on a canvas.
//
// A scene says for every point which colour it is and which way the brush goes there. The painter
// lays large strokes first, then smaller ones, then what the scene paints by hand (a sunflower, a cat).
// Places are in heights of the picture: y from 0 to 1, x from 0 to wide (width / height).
(function (root) {
  'use strict';
  const SCENES = [['cat', 'Cat and moon'], ['sunflower', 'Sunflower'], ['river', 'River at sunset'], ['meadow', 'Meadow'], ['harbour', 'Harbour lights'], ['lavender', 'Lavender'], ['autumn', 'Autumn path'], ['wave', 'Sea']];
  const IDS = new Set(SCENES.map((s) => s[0]));

  const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
  function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const C = new Map();
  const col = (c) => { if (typeof c !== 'string') return c; let v = C.get(c); if (!v) { v = hex(c); C.set(c, v); } return v; };
  const mix = (a, b, t) => { const x = col(a), y = col(b), k = clamp(t); return [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k]; };
  const ramp = (stops, t) => { for (let i = 1; i < stops.length; i++) if (t <= stops[i][0] || i === stops.length - 1) return mix(stops[i - 1][1], stops[i][1], (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])); return col(stops[0][1]); };
  // soft noise from 0 to 1
  function noise(seed) {
    const at = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const n = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (at(X, Y) * (1 - u) + at(X + 1, Y) * u) * (1 - v) + (at(X, Y + 1) * (1 - u) + at(X + 1, Y + 1) * u) * v; };
    return (x, y) => n(x, y) * 0.62 + n(x * 2.1 + 5, y * 2.1 + 9) * 0.26 + n(x * 4.3 + 2, y * 4.3 + 7) * 0.12;
  }

  // each: (wide, r, n) -> { at(x, y) the colour, way(x, y) the angle, hand(brush, blob) what is painted last }
  const PAINT = {
    cat(wide, r, n) {
      const fx = wide < 1 ? wide * 0.5 : wide * 0.7, moon = [fx + (wide < 1 ? 0.055 : 0.2), 0.17, 0.062], eyes = [[fx - (wide < 1 ? 0.075 : 0.58), wide < 1 ? 0.39 : 0.34, wide < 1 ? 0.115 : 0.2, -1], [moon[0], moon[1], 0.2, 1]];
      if (wide > 1) for (let k = 0; k * 0.85 < wide - 1; k++) eyes.push([0.12 + k * 0.85 + r() * 0.14, k % 2 ? 0.2 : 0.5 + r() * 0.08, 0.11 + r() * 0.03, k % 2 ? 1 : -1]);
      const stars = Array.from({ length: Math.round(9 + wide * 9) }, () => [r() * wide, r() * 0.55, 0.006 + r() * 0.009]);
      const roof = (x) => 0.845 + 0.02 * Math.sin(x * 9 + 1) + 0.05 * Math.abs(x - fx);
      return {
        at(x, y) {
          if (y > roof(x)) return mix(mix('#1b2138', '#33405f', n(x * 30, y * 9)), '#0d1120', step(0.86, 1, y));
          let c = ramp([[0, '#0a1740'], [0.4, '#1c4590'], [0.72, '#3d7bbd'], [0.9, '#8fb8cf']], y + (n(x * 5, y * 5) - 0.5) * 0.35);
          for (const [a, b, s] of eyes) { const d = Math.hypot(x - a, y - b) / s, ring = 0.5 + 0.5 * Math.sin(d * 15 + Math.atan2(y - b, x - a) * 2); c = mix(c, ring > 0.5 ? '#a9cbea' : '#17357c', 0.72 * step(1.35, 0.25, d)); }
          const m = Math.hypot(x - moon[0], y - moon[1]) / moon[2]; c = mix(c, '#f6d66b', 0.85 * step(2.6, 1, m)); if (m < 1.05) c = mix('#fff4c4', '#f9d254', m * m);
          return c;
        },
        live(x, y) { const cat = step(0.05, 0.13, Math.hypot(x - fx - 0.02, (y - 0.76) * 0.75)), sky = step(0.015, 0.06, roof(x) - y) * cat; let near = 0, glow = 0.5 * step(2.4, 0.4, Math.hypot(x - moon[0], y - moon[1]) / moon[2]); for (const [a, b, s] of eyes) near = Math.max(near, step(1.8, 0.4, Math.hypot(x - a, y - b) / s)); for (const [a, b, s] of stars) glow = Math.max(glow, step(s * 2.6, s * 0.5, Math.hypot(x - a, y - b))); const tail = wide < 1 ? 0 : 0.9 * step(0.075, 0.02, Math.hypot(x - fx - 0.145, y - 0.752)); return [(0.42 + 0.5 * near) * sky * (1 - 0.8 * glow), tail, glow * cat]; }, // its tail twitches in a wind of its own
        way(x, y) { if (y > roof(x)) return 0.05; let vx = Math.cos(1.1 * Math.sin(x * 4 + y * 5)), vy = 0.5 * Math.sin(x * 6 + 1); for (const [a, b, s, w] of [...eyes, [...moon, 1]]) { const dx = x - a, dy = y - b, d = Math.hypot(dx, dy) / s, k = 3.4 * Math.exp(-d * d * 0.9) * w; vx += (-dy / (d * s + 1e-4)) * k + 0; vy += (dx / (d * s + 1e-4)) * k; } return Math.atan2(vy, vx); },
        hand(brush, blob, shape) {
          for (const [a, b, q, c] of [[0, 0, 1, '#f9d968'], [-0.12, -0.14, 0.8, '#fdeaa0'], [-0.2, -0.22, 0.5, '#fff8d8']]) blob(moon[0] + a * moon[2], moon[1] + b * moon[2], moon[2] * q, moon[2] * q, c, 0.9);
          for (const [x, y, s] of stars) if (Math.hypot(x - moon[0], y - moon[1]) > 0.14) { blob(x, y, s * 2.1, s * 2.1, '#7fb0e6', 0.35); blob(x, y, s, s, '#fff0b0', 1); }
          // the cat, sitting on the roof with its back to us, looking up at the moon
          const s = wide < 1 ? 0.085 : 0.098, b = roof(fx) + 0.006, K = '#0b0d16', fur = () => mix('#0b0d16', '#2b3352', r() * 0.8);
          brush([[fx + s * 0.62, b - s * 0.1], [fx + s * 1.3, b + s * 0.02], [fx + s * 1.55, b - s * 0.5], [fx + s * 1.28, b - s * 0.88]], s * 0.23, K);
          blob(fx, b - s * 0.72, s * 0.76, s * 0.86, K, 1); blob(fx - s * 0.02, b - s * 1.3, s * 0.55, s * 0.62, K, 1); blob(fx, b - s * 1.95, s * 0.55, s * 0.49, K, 1);
          for (const k of [-1, 1]) { shape([[fx + k * s * 0.06, b - s * 2.36], [fx + k * s * 0.45, b - s * 2.78], [fx + k * s * 0.54, b - s * 1.98]], K); brush([[fx + k * s * 0.42, b - s * 2.68], [fx + k * s * 0.5, b - s * 2.2]], s * 0.045, '#6f83b8'); }
          for (let i = 0; i < 46; i++) { const a = r() * 6.28, q = Math.sqrt(r()), x = fx + Math.cos(a) * q * s * 0.62, y = b - s * 0.85 + Math.sin(a) * q * s * 0.75; brush([[x, y], [x + s * 0.03, y + s * 0.2]], s * 0.05, fur()); }
          for (const [a, q] of [[-0.8, 0.5], [-0.3, 0.55], [0.35, 0.55]]) brush([[fx + a * s * 0.9 + s * 0.12, b - s * (1.5 + q)], [fx + a * s * 0.8 + s * 0.2, b - s * (1.3 + q * 0.6)]], s * 0.055, '#6f83b8');
        },
      };
    },
    sunflower(wide, r, n) {
      const heads = wide < 1 ? [[wide * 0.5, 0.36, 0.148]] : [[0.034, 0.13, 0.56, 0.03], [0.058, 0.21, 0.58, 0.05], [0.098, 0.36, 0.63, 0.09], [0.15, 0.62, 0.72, 0.1]].flatMap(([size, gap, y, up], row) => Array.from({ length: Math.ceil(wide / gap) + 1 }, (_, k) => [(k + (row % 2) * 0.5 + (r() - 0.5) * 0.45) * gap, y - r() * up, size * (0.86 + r() * 0.28)]));
      return {
        at(x, y) { const k = n(x * 6, y * 6), sky = ramp([[0, '#8fb2c8'], [0.35, '#c9d3cf'], [0.6, '#e9d9a4']], y + (k - 0.5) * 0.4), green = ramp([[0.5, '#a5ad4f'], [0.75, '#5f7f3c'], [1, '#2c4a34']], y + (n(x * 11, y * 5) - 0.5) * 0.5); return mix(sky, green, step(0.5, 0.68, y + (n(x * 9, 3) - 0.5) * 0.22)); },
        live: (x, y) => [0.4 * step(0.5, 0.2, y), 0.85 * step(0.02, 0.3, y) * step(1.05, 0.55, y), 0],
        way: (x, y) => (y < 0.56 ? 0.5 * Math.sin(x * 7 + y * 6) : -1.45 + 0.7 * Math.sin(x * 23 + y * 4)),
        hand(brush, blob, shape) {
          for (const [x, y, s] of heads) {
            brush([[x, y + s * 0.5], [x + s * 0.12, y + s * 2], [x - s * 0.05, 1.05]], s * 0.17, '#4f7434'); brush([[x + s * 0.04, y + s * 0.5], [x + s * 0.17, y + s * 2], [x, 1.05]], s * 0.05, '#8fae4e');
            for (const k of [-1, 1]) { const q = y + s * (2.1 + k * 0.3); for (let j = 0; j < 7; j++) brush([[x + k * s * 0.1, q], [x + k * s * (0.55 + j * 0.05), q - s * (0.35 - j * 0.09)], [x + k * s * (1.15 - Math.abs(j - 3) * 0.1), q - s * (0.1 - j * 0.09)]], s * 0.13, mix('#3f6a35', '#9ab458', r())); }
            for (let ring = 0; ring < 3; ring++) for (let j = 0; j < 17; j++) {
              const a = (j + ring * 0.37 + r() * 0.3) / 17 * 6.283, out = s * (1.06 - ring * 0.15 + r() * 0.12), c = ramp([[0, '#c8741c'], [0.4, '#eea323'], [0.75, '#f8c431'], [1, '#ffe678']], clamp(0.18 + ring * 0.24 + r() * 0.4 - Math.sin(a) * 0.16)), w = s * (0.175 - ring * 0.02), cs = Math.cos(a), sn = Math.sin(a);
              const at = (d, side) => [x + cs * d - sn * side, y + sn * d + cs * side], bend = (r() - 0.5) * s * 0.1;
              shape([at(s * 0.3, -w * 0.35), at(out * 0.55, -w), at(out * 0.82, -w * 0.62 + bend * 0.6), at(out, bend), at(out * 0.82, w * 0.62 + bend * 0.6), at(out * 0.55, w), at(s * 0.3, w * 0.35)], c);
              brush([at(s * 0.4, 0), at(out * 0.62, bend * 0.4), at(out * 0.88, bend * 0.8)], w * 0.3, mix(c, '#b8651a', 0.45)); brush([at(s * 0.45, -w * 0.4), at(out * 0.6, -w * 0.5), at(out * 0.8, -w * 0.3 + bend * 0.5)], w * 0.2, mix(c, '#fff3b0', 0.6));
            }
            blob(x, y, s * 0.44, s * 0.42, '#4a2714', 1);
            const seeds = Math.round(Math.min(120, 20 + s * 700)); for (let j = 0; j < seeds; j++) { const a = j * 2.39996, d = Math.sqrt(j / seeds) * s * 0.42; blob(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.96, s * 0.38 / Math.sqrt(seeds), s * 0.33 / Math.sqrt(seeds), mix(d > s * 0.27 ? '#8a4a1c' : '#3a1d10', d > s * 0.2 && d < s * 0.3 ? '#e09a3c' : '#a8622a', r()), 1); }
          }
        },
      };
    },
    river(wide, r, n) {
      const sx = wide < 1 ? wide * 0.56 : wide * 0.62, sy = 0.25, line = 0.43, bank = (x) => 0.79 + 0.05 * Math.sin(x * 5 + 0.6) + 0.02 * Math.sin(x * 21);
      return {
        at(x, y) {
          if (y > bank(x)) return mix(ramp([[0, '#b08a3e'], [0.45, '#7c8f45'], [0.8, '#3f6a4b'], [1, '#2d4a45']], n(x * 13, y * 13) * 1.2 - 0.1), '#22384a', step(0.86, 1.04, y) * 0.6);
          const up = y < line ? y : line - (y - line) * 1.02, d = Math.hypot(x - sx, (up - sy) * 1.05);
          let c = ramp([[0, '#86a8c9'], [0.35, '#e8b9b0'], [0.62, '#f8c98c'], [1, '#ffd98a']], up / line + (n(x * 6, up * 8) - 0.5) * 0.7); c = mix(c, '#fff0bd', 0.9 * step(0.17, 0.02, d));
          const top = line - 0.03 - 0.045 * n(x * 9, 2); if (up > top) c = mix('#4f7f86', '#2f5a66', n(x * 20, up * 30));
          if (y > line) { c = mix(c, '#6f93b5', 0.24 + 0.3 * n(x * 4, y * 26)); c = mix(c, '#fff1c4', 0.9 * step(0.055 + (y - line) * 0.06, 0.0, Math.abs(x - sx + 0.018 * Math.sin(y * 90)))); }
          return c;
        },
        live: (x, y) => (y > bank(x) - 0.01 ? [0, 0.75 * step(0.98, 0.72, y), 0] : y > line ? [0.4 * step(line, line + 0.05, y), 0.55 * step(bank(x) - 0.13, bank(x) - 0.03, y), step(0.09 + (y - line) * 0.1, 0.01, Math.abs(x - sx))] : [0.34 * step(line - 0.06, line - 0.16, y) * step(0.05, 0.12, Math.hypot(x - sx, y - sy)), x < 0.24 ? 0.3 * step(0.24, 0.1, x) : 0, 0]),
        way: (x, y) => (y > bank(x) ? -1.2 + Math.sin(x * 40 + y * 13) * 0.9 : y > line ? 0.04 * Math.sin(x * 30) : 0.45 * Math.sin(x * 5 + y * 9) + 0.15),
        hand(brush, blob) {
          blob(sx, sy, 0.047, 0.047, '#fff6d4', 1);
          for (let j = 0; j < 26 + wide * 34; j++) { const x = r() * wide, y = bank(x) + 0.02 + r() * 0.05, h = 0.05 + r() * 0.09; brush([[x, y + 0.02], [x + (r() - 0.5) * 0.02, y - h * 0.5], [x + (r() - 0.4) * 0.05, y - h]], 0.0065, mix('#5b6f34', '#d9b45a', r())); }
          for (let j = 0; j < 40 + wide * 60; j++) { const x = r() * wide, y = bank(x) + 0.03 + r() * 0.18; blob(x, y, 0.006 + r() * 0.006, 0.006, ['#f3c9d2', '#ffffff', '#e8785a', '#f4d36a', '#9aa8e8'][Math.floor(r() * 5)], 0.95); }
          const side = wide < 1 ? 0 : wide * 0.02; for (let j = 0; j < 70; j++) { const x = side + Math.pow(r(), 1.7) * 0.19, y = 0.02 + r() * (0.42 - x * 1.3); brush([[x, y], [x + 0.012, y + 0.02 * (r() - 0.2)]], 0.017, mix('#8a6a2c', '#e2b04a', r())); }
        },
      };
    },
    meadow(wide, r, n) {
      const h1 = (x) => 0.5 + 0.045 * Math.sin(x * 4.4 + 0.5), h2 = (x) => 0.58 + 0.05 * Math.sin(x * 3.1 + 2.2), clouds = Array.from({ length: Math.round(3 + wide * 3) }, (_, k) => [wide < 1 ? wide * (0.2 + 0.6 * r()) : (k + r()) * wide / (3 + wide * 3), 0.1 + r() * 0.28, 0.07 + r() * 0.07]);
      return {
        at(x, y) {
          if (y > h2(x)) return ramp([[0, '#c3d75a'], [0.4, '#86b94a'], [0.75, '#4b9148'], [1, '#2c6a4a']], (y - h2(x)) * 1.6 + (n(x * 12, y * 22) - 0.5) * 0.9 + 0.12);
          if (y > h1(x)) return mix('#5f9f63', '#a9cf6c', n(x * 9, y * 16));
          let c = ramp([[0, '#2b79bf'], [0.5, '#5fb0dd'], [1, '#bfe3e6']], y * 1.9 + (n(x * 6, y * 6) - 0.5) * 0.6);
          for (const [a, b, s] of clouds) { const d = Math.hypot((x - a) * 0.72, y - b) / s + (n(x * 16, y * 16) - 0.5) * 0.9; c = mix(c, y > b + s * 0.25 ? '#b7c9df' : '#ffffff', step(1.05, 0.55, d)); }
          return c;
        },
        live: (x, y) => [0.62 * step(h1(x) - 0.03, h1(x) - 0.1, y), 0.9 * step(h2(x) + 0.05, 0.86, y), 0],
        way(x, y) { if (y > h2(x)) return -0.5 + Math.sin(x * 6 + y * 11) * 0.5; if (y > h1(x)) return 0.2 * Math.cos(x * 4.4); let a = 0.25 * Math.sin(x * 5 + y * 7); for (const [p, q, s] of clouds) { const d = Math.hypot(x - p, y - q); if (d < s * 1.3) a = (x - p) / s * 0.95 * (y < q ? 1 : -0.35); } return a; },
        hand(brush, blob) {
          for (let j = 0; j < 5 + wide * 5; j++) { const x = r() * wide, y = h1(x) + 0.01, s = 0.014 + r() * 0.018; blob(x, y - s * 0.6, s, s * 0.9, mix('#2d5f45', '#4c8a4a', r()), 1); }
          for (let j = 0; j < 60 + wide * 90; j++) { const x = r() * wide, y = 0.7 + Math.pow(r(), 0.8) * 0.32, h = 0.02 + (y - 0.66) * 0.14; brush([[x, y], [x + (r() - 0.5) * h * 0.5, y - h]], 0.0055, mix('#2f7446', '#b9d65c', r())); }
          for (let j = 0; j < 60 + wide * 110; j++) { const y = 0.66 + Math.pow(r(), 0.8) * 0.33, s = 0.004 + (y - 0.62) * 0.022; blob(r() * wide, y, s, s, ['#ffffff', '#ffe14d', '#f59ac0', '#8f8af0', '#ff7b5a'][Math.floor(r() * 5)], 1); }
        },
      };
    },
    harbour(wide, r, n) {
      const line = 0.6, lamps = Array.from({ length: Math.round(4 + wide * 5) }, (_, k) => [(k + 0.3 + r() * 0.4) * wide / Math.round(4 + wide * 5), r()]), stars = Array.from({ length: Math.round(8 + wide * 12) }, () => [r() * wide, r() * 0.46, 0.012 + r() * 0.016]), bx = wide < 1 ? wide * 0.42 : wide * 0.72;
      return {
        at(x, y) {
          let c = y < line ? ramp([[0, '#0d1c4e'], [0.55, '#2450a0'], [1, '#4f86bf']], y / line + (n(x * 8, y * 8) - 0.5) * 0.7) : ramp([[0, '#2c5a9f'], [0.5, '#173a7c'], [1, '#0a1a44']], (y - line) / (1 - line) + (n(x * 7, y * 30) - 0.5) * 0.7);
          if (Math.abs(y - line) < 0.022 + 0.018 * n(x * 14, 1)) c = mix('#101a38', '#27406a', n(x * 40, y * 40));
          if (y < line) for (const [a, b, s] of stars) c = mix(c, '#bcd8f5', 0.75 * step(s * 2.2, s * 0.4, Math.hypot(x - a, y - b)));
          else for (const [a, k] of lamps) c = mix(c, k > 0.5 ? '#ffb347' : '#ffd977', step(0.02, 0.004, Math.abs(x - a + 0.006 * Math.sin(y * 120 + k * 9))) * step(line + 0.2 + 0.18 * k, line, y) * (0.55 + 0.45 * Math.sin(y * 170 + k * 20)));
          return c;
        },
        live(x, y) { const boat = step(0.06, 0.15, Math.hypot(x - bx, (y - 0.79) * 0.8)); let glow = 0; if (y < line) for (const [a, b, s] of stars) glow = Math.max(glow, step(s * 1.5, s * 0.3, Math.hypot(x - a, y - b))); else for (const [a] of lamps) glow = Math.max(glow, step(0.024, 0.006, Math.abs(x - a)) * step(line + 0.42, line + 0.03, y)); return [(y > line ? 0.42 * step(line, line + 0.05, y) : 0.5 * step(line - 0.03, line - 0.1, y) * (1 - 0.7 * glow)) * boat, 0.3 * (1 - boat), glow * boat]; },
        way(x, y) { if (y > line - 0.02) return 0.03 * Math.sin(x * 40 + y * 30); let a = 0.6 * Math.sin(x * 6 + y * 8); for (const [p, q, s] of stars) if (Math.hypot(x - p, y - q) < s * 2) a = Math.atan2(x - p, -(y - q)); return a; },
        hand(brush, blob) {
          for (const [x, y, s] of stars) blob(x, y, s * 0.3, s * 0.3, '#fff7cf', 1);
          for (const [x] of lamps) { blob(x, line - 0.012, 0.014, 0.012, '#ffb347', 0.5); blob(x, line - 0.012, 0.006, 0.006, '#fff0b8', 1); }
          const y = 0.84, s = 0.1; brush([[bx - s, y - s * 0.18], [bx - s * 0.5, y + s * 0.12], [bx + s * 0.55, y + s * 0.12], [bx + s * 1.05, y - s * 0.24]], s * 0.26, '#1a1420'); brush([[bx - s * 0.95, y - s * 0.24], [bx, y - s * 0.06], [bx + s, y - s * 0.3]], s * 0.05, '#c9884a');
          brush([[bx + s * 0.05, y], [bx + s * 0.12, y - s * 1.5]], s * 0.055, '#2a1f28'); for (let j = 0; j < 9; j++) brush([[bx - s * 0.9 + j * s * 0.2, y + s * 0.34], [bx - s * 0.7 + j * s * 0.2, y + s * 0.36]], 0.007, '#0a1230');
        },
      };
    },
    lavender(wide, r, n) {
      const fx = wide < 1 ? wide * 0.45 : wide * 0.4, line = 0.46, sun = [wide < 1 ? wide * 0.68 : wide * 0.68, 0.25];
      return {
        at(x, y) {
          if (y > line) { const d = (y - line + 0.035), row = Math.sin(((x - fx) / d) * 2.1), near = step(line, 1, y); let c = row > -0.25 ? mix(mix('#8a63c4', '#b58ae6', n(x * 30, y * 30)), '#5a3a9c', near * 0.45 + 0.3 * step(0.7, -0.2, row)) : mix('#7a8a4a', '#4f6a44', n(x * 20, y * 20)); c = mix('#c79ac9', c, step(line, line + 0.09, y)); return c; }
          const hill = 0.405 + 0.03 * Math.sin(x * 5 + 1); if (y > hill) return mix('#7d7fb8', '#5d6aa6', n(x * 10, y * 18));
          const d = Math.hypot(x - sun[0], y - sun[1]); return mix(ramp([[0, '#5f86c9'], [0.4, '#e59fae'], [0.75, '#ffb56e'], [1, '#ffd98a']], y / 0.41 + (n(x * 5, y * 9) - 0.5) * 0.55), '#fff3c0', 0.92 * step(0.14, 0.02, d));
        },
        live: (x, y) => (y > line ? [0, 0.6 * step(line + 0.05, 0.85, y), 0] : [0.42 * step(0.4, 0.3, y) * step(0.05, 0.14, Math.hypot(x - sun[0], y - sun[1])), 0, 0]),
        way: (x, y) => (y > line ? Math.atan2(y - line + 0.03, x - fx) : 0.35 * Math.sin(x * 6 + y * 5)),
        hand(brush, blob) {
          blob(sun[0], sun[1], 0.04, 0.04, '#fff8da', 1);
          const x = wide < 1 ? wide * 0.24 : wide * 0.2, y = 0.455; brush([[x, y], [x + 0.004, y - 0.08]], 0.012, '#4a3a3a'); for (let j = 0; j < 46; j++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.056; blob(x + Math.cos(a) * q, y - 0.115 + Math.sin(a) * q * 0.9, 0.015, 0.012, mix('#2f5a48', '#8fae5a', clamp(0.5 - Math.sin(a) * 0.5 + (r() - 0.5) * 0.4)), 1); }
          for (let j = 0; j < 130 + wide * 200; j++) { const yy = 0.6 + r() * 0.42, d = yy - line + 0.035, k = Math.round(((r() - 0.5) * wide * 1.3) / d / 2.99), xx = fx + (k * 2.99 + 0.75 + (r() - 0.5) * 1.5) * d; if (xx > 0 && xx < wide) brush([[xx, yy], [xx + (r() - 0.5) * 0.008, yy - 0.014 - d * 0.035]], 0.004 + d * 0.008, mix('#7a4fc0', '#e3c4ff', r())); }
        },
      };
    },
    autumn(wide, r, n) {
      const fx = wide * 0.5, line = 0.56, half = (y) => 0.012 + (y - line) * (wide < 1 ? 0.3 : 0.75), mid = (y) => fx + 0.05 * Math.sin((y - line) * 9);
      return {
        at(x, y) {
          if (y > line) { const d = Math.abs(x - mid(y)) / half(y); if (d < 1) return mix(mix('#e8cf9c', '#c9a877', n(x * 24, y * 40)), '#8f6f5a', step(0.6, 1, d) * 0.6); return ramp([[0, '#e39a34'], [0.35, '#c9622a'], [0.65, '#8f7a34'], [1, '#54643a']], n(x * 16, y * 18) * 1.25 - 0.1); }
          const open_ = step(0.05, 0.36, Math.abs(x - fx) / Math.max(wide * 0.5, 0.3) * 0.36 + (0.34 - y) * 0.42 + (n(x * 7, y * 7) - 0.5) * 0.22), sky = ramp([[0, '#9cc3d9'], [1, '#fbe3b0']], y / line), leaf = ramp([[0, '#7f2f22'], [0.3, '#c44a24'], [0.55, '#ea8a2c'], [0.8, '#f7bd45'], [1, '#fff0a0']], n(x * 12 + 3, y * 12) * 1.5 - 0.22);
          return mix(sky, leaf, open_);
        },
        live: (x, y) => [0, 0.45 * step(line, 0.3, y), 0],
        way: (x, y) => (y > line ? (Math.abs(x - mid(y)) < half(y) ? 0.02 : 0.25 * Math.sin(x * 20)) : Math.sin(x * 31 + y * 27) * 1.6),
        hand(brush, blob) {
          const trees = wide < 1 ? [[0.1, 0.72, 0.022], [0.9, 0.7, 0.02], [0.27, 0.61, 0.011], [0.74, 0.605, 0.01]] : Array.from({ length: Math.ceil(wide * 3) }, () => { const k = r(); return [k, 0.6 + 0.14 * Math.abs(k - 0.5) * 2 + r() * 0.03, 0.01 + 0.015 * Math.abs(k - 0.5) * 2]; });
          for (const [k, y, w] of trees) { const x = k * wide; if (Math.abs(x - mid(y)) < half(y) + w) continue; brush([[x, y], [x + w * 0.4, y - 0.2], [x - w * 0.5, y - 0.42], [x + w, y - 0.6]], w * 1.5, '#3b2622'); brush([[x + w * 0.35, y], [x + w * 0.7, y - 0.2], [x, y - 0.4]], w * 0.35, '#8a5a42'); for (const s of [-1, 1]) brush([[x, y - 0.27], [x + s * w * 4, y - 0.36], [x + s * w * 6, y - 0.44]], w * 0.5, '#3b2622'); }
          for (let j = 0; j < 150 + wide * 260; j++) { const x = r() * wide, y = r() < 0.72 ? r() * 0.5 : line + r() * 0.44; if (y < 0.5 && Math.abs(x - fx) < wide * 0.5 * (y / 0.5) * 0.52) continue; blob(x, y, 0.007 + r() * 0.007, 0.005 + r() * 0.005, ramp([[0, '#9c3022'], [0.4, '#e2762a'], [0.8, '#f8c04a'], [1, '#fff2b0']], r()), 0.95); }
        },
      };
    },
    wave(wide, r, n) {
      const cx = wide < 1 ? wide * 0.62 : wide * 0.66, cy = 0.47, R = wide < 1 ? 0.2 : 0.26, crest = (x) => 0.47 + 0.03 * Math.sin(x * 7), top = (x) => 0.31 + 1.5 * Math.pow(Math.max(0, x < cx ? cx - x - 0.02 : (x - cx) * 0.9), 1.25);
      return {
        at(x, y) {
          let c;
          if (y < Math.min(crest(x), top(x))) c = ramp([[0, '#6fb0d8'], [0.6, '#cfe3dc'], [1, '#fbe6bd']], y / 0.46 + (n(x * 5, y * 7) - 0.5) * 0.5);
          else { const d = Math.hypot(x - cx, (y - cy) * 1.1) / R; c = ramp([[0, '#0d4a6e'], [0.35, '#1c7f95'], [0.65, '#3fb6b0'], [0.9, '#a8e6d6']], clamp(1.08 - (y - 0.3) * 1.35 + (n(x * 8, y * 12) - 0.5) * 0.7)); if (d < 1.1) c = mix(c, '#0a4260', 0.6 * step(1.1, 0.5, d) * step(cy + R * 0.7, cy - R * 0.5, y) + 0.25 * step(1.1, 0.7, d) * (0.5 + 0.5 * Math.sin(d * 24))); c = mix(c, '#f4fffb', step(0.62, 0.8, n(x * 9 + 4, y * 15)) * 0.55 * step(0.62, 0.95, y)); }
          const edge = Math.abs(y - top(x)); if (y > 0.28 && y < 0.62) c = mix(c, '#ffffff', 0.95 * step(0.036, 0.008, edge + (n(x * 26, y * 26) - 0.5) * 0.03));
          return c;
        },
        live: (x, y) => [y < Math.min(crest(x), top(x)) - 0.03 ? 0.3 : 0.5 * step(0, 0.05, y - Math.min(crest(x), top(x))), 0, 0.35 * step(0.6, 0.8, y)],
        way(x, y) { if (y < Math.min(crest(x), top(x))) return 0.3 * Math.sin(x * 5); const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy); return d < R * 1.7 ? Math.atan2(dx, -dy * 1.6) + 0.45 * step(0.6, 0, d / R) : 0.12 * Math.sin(x * 16 + y * 9); },
        hand(brush, blob) {
          for (let j = 0; j < 120 + wide * 130; j++) { const x = r() * wide, y = top(x) + (r() - 0.62) * 0.07; if (y < 0.62) blob(x, y, 0.004 + r() * 0.009, 0.004 + r() * 0.007, mix('#ffffff', '#c9efe8', r()), 0.95); }
          for (let j = 0; j < 40 + wide * 50; j++) { const x = r() * wide, y = 0.72 + r() * 0.27; brush([[x, y], [x + 0.03, y - 0.006], [x + 0.06, y + 0.002]], 0.004 + r() * 0.004, mix('#e8fffa', '#7fd0c8', r())); }
          if (wide > 1) for (let j = 0; j < 4; j++) { const x = wide * (0.12 + j * 0.06), y = 0.14 + r() * 0.1; brush([[x - 0.028, y - 0.006], [x - 0.012, y - 0.016], [x, y], [x + 0.012, y - 0.016], [x + 0.028, y - 0.006]], 0.0055, '#46566a'); }
        },
      };
    },
  };

  // evening over a scene that is painted by day: the light goes, what is low in the sky stays warm
  const dusk = (c, y) => { const v = col(c); if (v[0] > 244 && v[1] > 240 && v[2] > 200) return [238, 238, 250]; if (v[0] > 190 && v[2] < 125 && v[1] > 90) return [v[0] * 0.8, v[1] * 0.62, v[2] * 0.55 + 28]; const l = (v[0] * 0.3 + v[1] * 0.55 + v[2] * 0.15) / 255, low = Math.exp(-Math.pow((y - 0.5) / 0.17, 2)); return [v[0] * (0.30 + 0.30 * low) + 22 * l + 10, v[1] * (0.34 + 0.10 * low) + 24 * l + 12, v[2] * (0.58 + 0.04 * low) + 50 * l + 30]; };
  const LAYERS = [[0.05, 0.62, 16, 1], [0.026, 0.66, 22, 0.95], [0.0145, 0.92, 28, 0.9]]; // size, distance, how much the colour varies, cover
  const FINE = [[0.05, 0.62, 14, 1], [0.024, 0.66, 20, 0.95], [0.0125, 0.8, 26, 0.92], [0.0075, 1.15, 30, 0.88]]; // for a whole screen
  /** The strokes of a painting `w` by `h` pixels, in the order they are laid: { p: [[x, y]…], w, c: [r, g, b], a }
   *  (a line), { e: [x, y, rx, ry], c, a } (a dab) or { g: [[x, y]…], c, a } (a shape). Everything in pixels. */
  const strokes = (id, w, h, seed, o) => [...paint(id, w, h, seed, o)];
  // the same one after the other, so that a large one can be painted a little at a time. o: { fine, dusk }
  function* paint(id, w, h, seed, o = {}) {
    const s0 = hash(`${id}|${seed}`), r = dice(s0), n = noise(s0 & 0xffff), wide = w / h, s = (PAINT[id] || PAINT.meadow)(wide, r, n), tone = o.dusk ? dusk : col, out = [];
    const put = (pts, width, c, a = 1) => out.push({ p: pts.map(([x, y]) => [x * h, y * h]), w: Math.max(0.8, width * h), c: tone(c, pts[0][1]), a });
    for (const [size, gap, shake, a] of o.fine ? FINE : LAYERS) {
      const cells = [];
      for (let y = -gap * size; y < 1 + size; y += size * gap) for (let x = -gap * size; x < wide + size; x += size * gap * 1.5) cells.push([x + (r() - 0.5) * size * 1.5, y + (r() - 0.5) * size]);
      for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
      for (const [x0, y0] of cells) {
        const at = s.at(clamp(x0, 0, wide), clamp(y0, 0, 1)), k = (r() - 0.5) * shake, warm = (r() - 0.5) * shake * 0.5, pts = [[x0, y0]], len = size * (2.2 + r() * 1.9), turn = r() < 0.5 ? 0 : Math.PI;
        let x = x0, y = y0;
        for (let q = 0; q < 4; q++) { const t = s.way(x, y) + turn; x += Math.cos(t) * len / 4; y += Math.sin(t) * len / 4; pts.push([x, y]); }
        put(pts, size * (0.5 + r() * 0.24), [clamp(at[0] + k + warm, 0, 255), clamp(at[1] + k, 0, 255), clamp(at[2] + k - warm, 0, 255)], a);
        yield out.pop();
      }
    }
    s.hand((pts, width, c) => put(pts, width, c), (x, y, rx, ry, c, a = 1) => out.push({ e: [x * h, y * h, Math.max(0.5, rx * h), Math.max(0.5, ry * h)], c: tone(c, y), a }), (pts, c) => out.push({ g: pts.map(([x, y]) => [x * h, y * h]), c: tone(c, pts[0][1]), a: 1 }));
    if (o.dusk) for (let j = 0; j < 40 * wide; j++) { const y = Math.pow(r(), 1.5) * 0.34, q = 0.0012 + r() * 0.0022; out.push({ e: [r() * w, y * h, q * h, q * h], c: [226, 232, 255], a: 0.5 + r() * 0.5 }); }
    yield* out;
  }

  /** How a painting moves: `w` by `h` points of four numbers from 0 to 255. The first two: which way the paint flows, and how
   *  much (128 is still). Then how much the wind moves it, and how much it glitters. */
  function flow(id, w, h, wide, seed) {
    const s0 = hash(`${id}|${seed}`), s = (PAINT[id] || PAINT.meadow)(wide, dice(s0), noise(s0 & 0xffff)), out = new Uint8Array(w * h * 4);
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) {
      const x = (i + 0.5) / w * wide, y = (j + 0.5) / h, [run, wind, glow] = s.live(x, y), a = s.way(x, y);
      out[k] = Math.round(128 + 127 * clamp(run) * Math.cos(a)); out[k + 1] = Math.round(128 + 127 * clamp(run) * Math.sin(a)); out[k + 2] = Math.round(255 * clamp(wind)); out[k + 3] = Math.round(255 * clamp(glow));
    }
    return out;
  }

  const api = { SCENES, IDS, strokes, paint, flow };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Painted = api;
})(typeof self !== 'undefined' ? self : this);
