// The sky behind the weather: which sky it is (`scene`), a sentence about the coming hours
// (`summary`), and the painter that draws it on a canvas. No page, no state, no internet.
// Everything that looks random is worked out from a number, so a moment always looks the same.
(function (root) {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const mix = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
  const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v, 0, 255))).join(',')},${a})`;
  /** A number from 0 to 1 that belongs to `n` */
  function hash(n) { let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }

  /** clear, partly, cloud, fog, drizzle, rain, snow or storm, from the weather code (WMO 4677) */
  function kindOf(code) {
    if (code === 0 || code === 1) return 'clear';
    if (code === 2) return 'partly';
    if (code === 45 || code === 48) return 'fog';
    if (code >= 51 && code <= 57) return 'drizzle';
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if (code >= 95 && code <= 99) return 'storm';
    return 'cloud';
  }
  const HEAVY = { 55: 1, 57: 1, 63: 0.7, 65: 1, 66: 0.6, 67: 1, 73: 0.7, 75: 1, 80: 0.6, 81: 0.8, 82: 1, 86: 1, 95: 0.9, 96: 1, 99: 1 };
  const COVER = { clear: 0, partly: 0.42, cloud: 0.92, fog: 0.8, drizzle: 0.9, rain: 1, snow: 0.86, storm: 1 };
  /** Minutes since midnight in "2026-12-24T09:19" or "09:19"; null when it is neither */
  function minutes(text) { const m = /(\d\d):(\d\d)/.exec(String(text || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
  const TWILIGHT = 45; // minutes the light takes to come and go

  const P = {
    night: ['#050918', '#101a40', '#2a3a72'], day: ['#1b5cb0', '#3a85d2', '#7db9ea'], glow: ['#2c3a78', '#a85c86', '#f29a68'],
    greyDay: ['#4e6078', '#6b7e94', '#8c9cad'], greyNight: ['#10141f', '#1b2130', '#2b3344'], stormDay: ['#262d3c', '#39424f', '#555f6d'], stormNight: ['#080a13', '#121724', '#232a3a'],
  };
  for (const k in P) P[k] = P[k].map(hex);

  /**
   * What the sky looks like.
   * at: { code, now, rise, set (minutes since midnight at the place), isDay, wind (km/h), from (degrees the wind comes from) }
   * → { kind, day 0..1, glow 0..1, cover, heavy, wind -1..1, high 0..1 (the sun's height), colours: [top, middle, low] }
   */
  function scene(at) {
    const kind = kindOf(at.code), { now, rise, set } = at;
    let day, glow = 0, high = 0.6;
    if (now == null || rise == null || set == null || set <= rise) day = at.isDay ? 1 : 0;
    else {
      day = smooth(rise - TWILIGHT, rise + TWILIGHT, now) * (1 - smooth(set - TWILIGHT, set + TWILIGHT, now));
      glow = Math.max(clamp(1 - Math.abs(now - rise) / (TWILIGHT * 1.6)), clamp(1 - Math.abs(now - set) / (TWILIGHT * 1.6)));
      high = Math.sin(Math.PI * clamp((now - rise) / (set - rise)));
    }
    const cover = COVER[kind], grey = kind === 'storm' ? 1 : smooth(0.4, 1, cover) * 0.92;
    const clear = [0, 1, 2].map((i) => mix3(mix3(P.night[i], P.day[i], day), P.glow[i], glow * 0.85));
    const dull = [0, 1, 2].map((i) => (kind === 'storm' ? mix3(P.stormNight[i], P.stormDay[i], day) : mix3(P.greyNight[i], P.greyDay[i], day)));
    const colours = [0, 1, 2].map((i) => mix3(clear[i], mix3(dull[i], P.glow[i], glow * 0.18), grey).map(Math.round));
    const push = clamp((at.wind || 0) / 60), side = at.from == null ? -1 : Math.sin(at.from * Math.PI / 180) >= 0 ? -1 : 1; // from the east: it goes to the left
    return { kind, day, glow, cover, heavy: HEAVY[at.code] || 0.4, wind: side * push, high, colours };
  }

  const WET = new Set(['drizzle', 'rain', 'snow', 'storm']);
  const WORD = { drizzle: 'Drizzle', rain: 'Rain', snow: 'Snow', storm: 'Thunderstorms', fog: 'Fog' };
  /** One sentence about the next hours. hourly: { time[], weather_code[] }, from: index of this hour, code: what it is doing now */
  function summary(hourly, from, code) {
    const codes = (hourly && hourly.weather_code) || [], times = (hourly && hourly.time) || [];
    const end = Math.min(times.length, codes.length, from + 24), now = kindOf(code), hour = (i) => String(times[i]).slice(11, 16);
    if (WET.has(now) || now === 'fog') {
      for (let i = from + 1; i < end; i++) {
        const k = kindOf(codes[i]);
        if (k !== now && !(WET.has(now) && WET.has(k))) return `${WORD[now]} until about ${hour(i)}.`;
        if (k === 'storm' && now !== 'storm') return `${WORD[now]} now, thunderstorms from about ${hour(i)}.`;
      }
      return end - from > 1 ? `${WORD[now]} for the rest of the day.` : '';
    }
    for (let i = from + 1; i < end; i++) { const k = kindOf(codes[i]); if (WORD[k]) return `${WORD[k]} from about ${hour(i)}.`; }
    return end - from > 1 ? 'Staying dry for the next 24 hours.' : '';
  }

  const MOON_DAYS = 29.530588853, MOON_NEW = Date.UTC(2000, 0, 6, 18, 14); // a new moon to count from
  /** How far the moon is through its month: 0 new, 0.25 first quarter, 0.5 full */
  function moonPhase(ms) { const d = ((ms - MOON_NEW) / 86400000) % MOON_DAYS; return ((d + MOON_DAYS) % MOON_DAYS) / MOON_DAYS; }

  // ----- the painter -----
  const NW = 384, NH = 192; // the cloud picture; it joins up from right to left
  let noise = null;
  function value(x, y, nx, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const at = (i, j) => hash((((i % nx) + nx) % nx) * 374761 + j * 668265 + seed * 9973);
    return mix(mix(at(xi, yi), at(xi + 1, yi), u), mix(at(xi, yi + 1), at(xi + 1, yi + 1), u), v);
  }
  function clouds() {
    if (noise) return noise;
    noise = new Float32Array(NW * NH);
    for (let y = 0; y < NH; y++) for (let x = 0; x < NW; x++) {
      let sum = 0, amp = 0.5, nx = 5;
      for (let o = 0; o < 6; o++) { sum += amp * value(x / NW * nx, y / NH * nx * 0.56, nx, o); amp *= 0.5; nx *= 2; }
      noise[y * NW + x] = sum;
    }
    return noise;
  }
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // the clouds as a picture: how much sky they take, and their light and dark sides
  function cloudPicture(cover, light, dark) {
    const n = clouds(), c = canvas(NW, NH), g = c.getContext('2d'), im = g.createImageData(NW, NH), cut = mix(0.62, 0.30, cover);
    for (let y = 0; y < NH; y++) {
      const edge = smooth(0, 0.22, y / NH) * (1 - smooth(0.62, 1, y / NH));
      for (let x = 0; x < NW; x++) {
        const i = y * NW + x, d = n[i], above = n[Math.max(0, y - 7) * NW + (x + 4) % NW], a = smooth(cut, cut + 0.24, d) * edge, k = clamp(0.62 + (d - above) * 3.4 - (d - cut) * 0.5);
        for (let j = 0; j < 3; j++) im.data[i * 4 + j] = mix(dark[j], light[j], k);
        im.data[i * 4 + 3] = a * 255;
      }
    }
    g.putImageData(im, 0, 0);
    const two = canvas(NW * 2, NH), t = two.getContext('2d'); // twice side by side: drawn as one, no seam shows
    t.drawImage(c, 0, 0); t.drawImage(c, NW, 0);
    return two;
  }
  function moonPicture(phase, r) {
    const s = Math.ceil(r * 2 + 4), c = canvas(s, s), g = c.getContext('2d'), m = s / 2;
    g.save(); g.beginPath(); g.arc(m, m, r, 0, 7); g.clip();
    const skin = g.createRadialGradient(m - r * 0.3, m - r * 0.3, r * 0.1, m, m, r); skin.addColorStop(0, '#fffdf3'); skin.addColorStop(1, '#d9d6c8');
    g.fillStyle = skin; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 16; i++) { const a = hash(i + 40) * 6.283, d = Math.sqrt(hash(i + 80)) * r * 0.86, z = r * (0.05 + 0.2 * hash(i + 120) ** 2); g.fillStyle = `rgba(120,120,128,${0.1 + 0.16 * hash(i + 160)})`; g.beginPath(); g.arc(m + Math.cos(a) * d, m + Math.sin(a) * d, z, 0, 7); g.fill(); }
    // the side in shadow: half a disc, plus or minus an ellipse
    const wax = phase < 0.5, bulge = Math.cos(phase * 2 * Math.PI); // 1 new, -1 full
    g.fillStyle = 'rgba(10,14,34,.93)'; g.beginPath();
    g.arc(m, m, r + 1, Math.PI / 2, Math.PI * 1.5, !wax); // the dark half: left while it grows
    g.ellipse(m, m, Math.abs(bulge) * (r + 1), r + 1, 0, Math.PI * 1.5, Math.PI / 2, wax ? bulge < 0 : bulge > 0);
    g.fill(); g.restore();
    return c;
  }

  const STARS = 130, DROPS = 150, FLAKES = 110;
  const SLOT = 8; // seconds in which there is one stroke of lightning (never more than two flashes in a second)
  /** When lightning strikes in these 8 seconds, and how bright it is at second `t` (0..1) */
  function flash(t) {
    const slot = Math.floor(t / SLOT), at = t - slot * SLOT - 0.6 - hash(slot + 900) * (SLOT - 2.4);
    return { slot, at, light: at < 0 ? 0 : Math.min(1, Math.exp(-at * 7) + (at > 0.22 ? 0.65 * Math.exp(-(at - 0.22) * 5) : 0)) };
  }

  class Painter {
    /** @param {HTMLCanvasElement} c the canvas to draw on; size() before the first draw() */
    constructor(c) { this.c = c; this.g = c.getContext('2d'); this.w = this.h = 0; this.scene = null; this.key = ''; }
    size(w, h, scale) { const W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale)); if (this.c.width !== W || this.c.height !== H) { this.c.width = W; this.c.height = H; } this.w = w; this.h = h; this.k = scale; }
    set(s, ms) {
      const key = JSON.stringify([s.kind, s.colours, Math.round(s.day * 20), Math.round(s.glow * 20)]);
      this.scene = s; this.ms = ms;
      if (key === this.key) return;
      this.key = key;
      const storm = s.kind === 'storm', warm = [255, 206, 170];
      const light = mix3(mix3([92, 104, 138], [255, 255, 255], s.day), warm, s.glow * 0.7), dark = mix3(mix3([26, 32, 52], [150, 170, 196], s.day), [176, 112, 130], s.glow * 0.6);
      this.far = s.cover > 0.05 || s.kind === 'clear' ? cloudPicture(s.kind === 'clear' ? 0.02 : s.cover, storm ? mix3(light, [96, 104, 122], 0.7) : mix3(light, s.colours[1], s.cover * 0.4), storm ? [18, 22, 32] : mix3(dark, s.colours[0], 0.45)) : null;
      this.moon = moonPicture(moonPhase(ms), 19 * 2);
    }
    drift(img, t, speed, y, h, wide, alpha) {
      const g = this.g, W = this.w * wide, x = -((((t * speed + W * 7) % W) + W) % W);
      g.globalAlpha = alpha; g.drawImage(img, x, y, W * 2, h); // wide is over 1, so two are always enough
      g.globalAlpha = 1;
    }
    /** Draws second `t`. ledge: { x, y, w } where rain lands (the top of a pane), or null */
    draw(t, ledge) {
      const s = this.scene, { g, w, h } = this, night = 1 - s.day, open = 1 - s.cover, blow = s.wind || 0.12;
      if (!s || !w || !h) return;
      g.setTransform(this.k, 0, 0, this.k, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      const back = g.createLinearGradient(0, 0, 0, h);
      s.colours.forEach((c, i) => back.addColorStop([0, 0.42, 1][i], css(c)));
      g.fillStyle = back; g.fillRect(0, 0, w, h);
      if (night > 0.03 && open > 0.03) this.stars(t, night * open);
      this.light(t, open);
      if (this.far) {
        const top = Math.min(h, 420);
        if (s.kind === 'fog') { this.drift(this.far, t, 5, -top * 0.2, top * 1.1, 2.2, 0.5); this.drift(this.far, t, -7, top * 0.2, h, 2.8, 0.42); this.drift(this.far, t, 9, h * 0.4, h * 0.8, 3.2, 0.38); } else {
          this.drift(this.far, t, 3 + blow * 10, -top * 0.24, top * 0.9, 1.9, s.kind === 'clear' ? 0.5 : 0.85);
          if (s.cover > 0.3) this.drift(this.far, t + 60, 7 + blow * 22, -top * 0.1, top * 1.05, 2.7, 0.55 + 0.35 * s.cover);
        }
      }
      if (s.kind === 'storm') this.bolt(t);
      if (s.kind === 'rain' || s.kind === 'storm' || s.kind === 'drizzle') this.rain(t, blow, ledge);
      if (s.kind === 'snow') this.snow(t, blow);
    }
    stars(t, much) {
      const { g, w, h } = this;
      for (let i = 0; i < STARS; i++) {
        const x = hash(i * 3 + 1) * w, y = hash(i * 3 + 2) ** 1.25 * h * 0.92, z = hash(i * 3 + 3), big = z > 0.93, r = big ? 1.35 : 0.45 + z * 0.55;
        const a = much * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (0.6 + z * 1.9) + i * 2.4))) * (0.45 + 0.55 * z);
        g.fillStyle = i % 5 === 0 ? `rgba(255,226,196,${a})` : i % 3 === 0 ? `rgba(196,214,255,${a})` : `rgba(255,255,255,${a})`;
        g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
        if (big) { g.strokeStyle = `rgba(230,238,255,${a * 0.45})`; g.lineWidth = 0.6; const l = 3.5 + 2.5 * Math.sin(t * 0.9 + i); g.beginPath(); g.moveTo(x - l, y); g.lineTo(x + l, y); g.moveTo(x, y - l); g.lineTo(x, y + l); g.stroke(); }
      }
      // now and then one falls
      const slot = Math.floor(t / 19), at = (t - slot * 19 - 4 - hash(slot + 70) * 10) / 0.9;
      if (at > 0 && at < 1) {
        const x = (0.15 + 0.6 * hash(slot + 71)) * w + at * 130, y = (0.04 + 0.2 * hash(slot + 72)) * h + at * 52, a = Math.sin(at * Math.PI) * much, tail = g.createLinearGradient(x - 62, y - 25, x, y);
        tail.addColorStop(0, 'rgba(255,255,255,0)'); tail.addColorStop(1, `rgba(255,255,255,${a})`); g.strokeStyle = tail; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 62, y - 25); g.lineTo(x, y); g.stroke();
      }
    }
    light(t, open) {
      const { g, w } = this, s = this.scene, x = w * 0.84, y = mix(172, 88, s.high), see = smooth(0.05, 0.6, open);
      if (see <= 0) return;
      if (s.day > 0.05) {
        const a = s.day * see, c = mix3([255, 250, 226], [255, 206, 150], s.glow);
        g.globalCompositeOperation = 'lighter';
        const halo = g.createRadialGradient(x, y, 0, x, y, 210); halo.addColorStop(0, css(c, 0.62 * a)); halo.addColorStop(0.12, css(c, 0.34 * a)); halo.addColorStop(0.45, css(c, 0.09 * a)); halo.addColorStop(1, css(c, 0));
        g.fillStyle = halo; g.fillRect(0, 0, w, y + 210);
        g.save(); g.translate(x, y); // rays that turn very slowly, each at its own strength
        for (let i = 0; i < 9; i++) { g.save(); g.rotate(i * 0.698 + t * 0.012); const l = 120 + 60 * hash(i + 9), ray = g.createLinearGradient(0, 0, l, 0); ray.addColorStop(0, css(c, 0.16 * a * (0.6 + 0.4 * Math.sin(t * 0.35 + i * 2)))); ray.addColorStop(1, css(c, 0)); g.fillStyle = ray; g.beginPath(); g.moveTo(0, -3); g.lineTo(l, -15); g.lineTo(l, 15); g.lineTo(0, 3); g.fill(); g.restore(); }
        g.restore(); g.globalCompositeOperation = 'source-over';
        const disc = g.createRadialGradient(x, y, 0, x, y, 23); disc.addColorStop(0, `rgba(255,255,250,${a})`); disc.addColorStop(0.72, css(mix3([255, 246, 210], [255, 220, 170], s.glow), a)); disc.addColorStop(1, css(c, 0)); g.fillStyle = disc; g.beginPath(); g.arc(x, y, 23, 0, 7); g.fill();
      }
      const n = (1 - s.day) * see;
      if (n > 0.05) {
        const full = Math.sin(Math.PI * moonPhase(this.ms)), y1 = 100, halo = g.createRadialGradient(x, y1, 10, x, y1, 120); halo.addColorStop(0, `rgba(200,214,255,${0.30 * n * full})`); halo.addColorStop(1, 'rgba(200,214,255,0)');
        g.fillStyle = halo; g.fillRect(x - 120, 0, 240, 230); g.globalAlpha = n; g.drawImage(this.moon, x - 20, y1 - 20, 40, 40); g.globalAlpha = 1;
      }
    }
    rain(t, blow, ledge) {
      const { g, w, h } = this, s = this.scene, soft = s.kind === 'drizzle', many = Math.round(DROPS * (soft ? 0.5 : 0.55 + 0.45 * s.heavy)), lean = blow * 0.55;
      for (let d = 0; d < 3; d++) { // far, middle, near
        const len = (soft ? 7 : 13) + d * (soft ? 4 : 9), fall = (soft ? 330 : 620) + d * 190;
        g.strokeStyle = `rgba(210,226,255,${[0.16, 0.24, 0.34][d]})`; g.lineWidth = [0.7, 0.95, 1.3][d]; g.lineCap = 'round'; g.beginPath();
        for (let i = d; i < many; i += 3) {
          const tall = h + len * 2, run = hash(i + 300) * tall + t * fall * (0.85 + 0.3 * hash(i + 500)), turn = Math.floor(run / tall), y = run % tall - len;
          const x = ((hash(i * 7 + turn * 131 + 600) * (w + 160) - 80 + (y - h / 2) * lean) % (w + 160) + w + 160) % (w + 160) - 80;
          g.moveTo(x, y); g.lineTo(x - lean * len, y - len);
        }
        g.stroke();
      }
      if (!ledge) return;
      for (let i = 0; i < 22; i++) { // drops that burst on the edge
        const run = t * (soft ? 1.1 : 2.1) + hash(i + 1200), turn = Math.floor(run), at = run - turn, x = ledge.x + 8 + hash(i * 17 + turn * 97) * (ledge.w - 16), a = (1 - at) * 0.55;
        g.fillStyle = `rgba(222,234,255,${a})`;
        for (const [side, up] of [[-1, 7], [1, 9], [0.25, 12]]) { g.beginPath(); g.arc(x + side * at * 8, ledge.y - Math.sin(at * Math.PI) * up * (0.5 + 0.5 * hash(i + turn)), 0.8, 0, 7); g.fill(); }
      }
    }
    snow(t, blow) {
      const { g, w, h } = this, many = Math.round(FLAKES * (0.55 + 0.45 * this.scene.heavy));
      for (let i = 0; i < many; i++) {
        const z = hash(i + 2000), r = 0.8 + z * z * 2.4, run = hash(i + 2200) * (h + 20) + t * (20 + 46 * z), y = run % (h + 20) - 10, x = ((hash(i + 2400) * w + Math.sin(t * (0.4 + z * 0.5) + i) * 14 + t * blow * 40 * (0.4 + z)) % w + w) % w;
        g.fillStyle = `rgba(255,255,255,${0.35 + 0.5 * z})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    }
    bolt(t) {
      const { g, w, h } = this, f = flash(t);
      if (f.light < 0.02) return;
      const x0 = (0.14 + 0.5 * hash(f.slot + 910)) * w, low = Math.min(h, 460), sheet = g.createRadialGradient(x0, 60, 0, x0, 60, Math.max(w, 300));
      sheet.addColorStop(0, `rgba(206,216,255,${0.5 * f.light})`); sheet.addColorStop(1, `rgba(150,170,240,${0.06 * f.light})`); g.fillStyle = sheet; g.fillRect(0, 0, w, h);
      if (f.at > 0.5) return;
      const line = (x, y, to, seed, step, wide) => {
        g.beginPath(); g.moveTo(x, y);
        const forks = [];
        for (let i = 0; y < to; i++) { x += (hash(seed + i * 3) - 0.5) * step * 1.7; y += step * (0.5 + 0.7 * hash(seed + i * 3 + 1)); g.lineTo(x, y); if (hash(seed + i * 3 + 2) > 0.72) forks.push([x, y]); }
        g.lineWidth = wide * 5; g.strokeStyle = `rgba(160,180,255,${0.22 * f.light})`; g.stroke(); g.lineWidth = wide; g.strokeStyle = `rgba(248,250,255,${f.light})`; g.stroke();
        return forks;
      };
      g.lineCap = 'round'; g.lineJoin = 'round';
      const forks = line(x0, 24, low * (0.62 + 0.3 * hash(f.slot + 911)), f.slot * 1000 + 5, 17, 2);
      forks.slice(0, 4).forEach(([x, y], i) => line(x, y, y + 60 + 60 * hash(f.slot + i), f.slot * 1000 + 300 + i * 50, 12, 0.9));
    }
  }

  const Sky = { kindOf, scene, summary, minutes, moonPhase, flash, Painter };
  if (typeof module !== 'undefined' && module.exports) module.exports = Sky; else root.Sky = Sky;
})(typeof window !== 'undefined' ? window : globalThis);
