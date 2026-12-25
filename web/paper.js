// How a document looks (3.7.0): the art of its cover, its icon, and the way you like to read. For
// project pages, documents written in the Library, and books and text files. Pure and tested; the
// page draws it in web/src/05c-paper.js.
(function (root) {
  'use strict';

  // ----- covers -----
  // A cover is drawn from a few shapes and five colours, so it is sharp at any size and is no file.
  // The seed (a document's id) moves the shapes, so two documents with one cover still differ.
  const COVERS = [
    ['dawn', 'Dawn', 'hills', ['#ffd8a8', '#ff9e80', '#e86a8a', '#8f4a9c', '#43306e']],
    ['ocean', 'Ocean', 'waves', ['#a5ecec', '#4cc3d9', '#2389c9', '#1d5aa8', '#152f6b']],
    ['forest', 'Forest', 'hills', ['#e9f3c4', '#a8d69a', '#5fae83', '#2f7a6b', '#174750']],
    ['dusk', 'Dusk', 'orbs', ['#2a1a5e', '#5b2a86', '#c2418a', '#ff8a5c', '#ffd27d']],
    ['sand', 'Sand', 'waves', ['#fdebc8', '#f6cf94', '#e9a766', '#cf7a4c', '#8f4a3a']],
    ['berry', 'Berry', 'orbs', ['#3b0f3f', '#7a1f5c', '#d43f6e', '#ff7f8f', '#ffd0c2']],
    ['ink', 'Ink', 'lines', ['#0f172a', '#1c2a4a', '#5f86d6', '#8fb3ff', '#dbe7ff']],
    ['mint', 'Mint', 'lines', ['#d9f7ea', '#a9e8d2', '#3aa88c', '#1f7f75', '#0f5257']],
    ['sky', 'Sky', 'orbs', ['#7cc4ff', '#a9dcff', '#ffffff', '#ffe6c9', '#c6d8ff']],
    ['night', 'Night', 'hills', ['#1a2350', '#33408a', '#4a4f9e', '#2b2f6b', '#12163a']],
    ['honey', 'Honey', 'tiles', ['#ffcf5c', '#ffb638', '#f59a23', '#e07a1f', '#ffe7a8']],
    ['iris', 'Iris', 'tiles', ['#8b7bff', '#6d5cf0', '#5342cf', '#a99bff', '#cfc7ff']],
  ];
  const PAINTED = ['cat', 'sunflower', 'river', 'meadow', 'harbour', 'lavender', 'autumn', 'wave']; // the paintings (web/painted.js)
  const COVER_IDS = new Set([...COVERS.map((c) => c[0]), ...PAINTED]);
  const NONE = 'none';
  const W = 1200, H = 320;

  const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
  // numbers from 0 to 1 that are always the same for one seed
  function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const n1 = (x) => Number(x.toFixed(1));

  // a soft line from left to right through points at these heights
  function ridge(ys) {
    const step = W / (ys.length - 1);
    let d = `M0 ${n1(ys[0])}`;
    for (let i = 1; i < ys.length; i++) d += `C${n1((i - 0.5) * step)} ${n1(ys[i - 1])} ${n1((i - 0.5) * step)} ${n1(ys[i])} ${n1(i * step)} ${n1(ys[i])}`;
    return d;
  }
  const sheet = (d, fill, more = '') => `<path d="${d}V${H}H0Z" fill="${fill}"${more}/>`;
  const DRAW = {
    hills(c, r) {
      const sx = 160 + r() * 880, sy = 70 + r() * 60, size = 34 + r() * 20;
      let s = `<circle cx="${n1(sx)}" cy="${n1(sy)}" r="${n1(size * 3.4)}" fill="#fff" opacity=".12"/><circle cx="${n1(sx)}" cy="${n1(sy)}" r="${n1(size * 2)}" fill="#fff" opacity=".16"/><circle cx="${n1(sx)}" cy="${n1(sy)}" r="${n1(size)}" fill="#fff" opacity=".88"/>`;
      for (let k = 0; k < 4; k++) s += sheet(ridge(Array.from({ length: 6 - (k % 2) }, () => 128 + k * 44 + (r() - 0.5) * (74 - k * 8))), c[k + 1], ` opacity="${[0.55, 0.78, 0.92, 1][k]}"`);
      return s;
    },
    waves(c, r) {
      let s = '';
      for (let k = 0; k < 5; k++) { const up = 74 + k * 50, at = r() * 6.28; s += sheet(ridge(Array.from({ length: 9 }, (_, i) => up + Math.sin(at + i * 1.55) * (22 - k * 1.5) + (r() - 0.5) * 12)), c[Math.min(4, k + (k ? 0 : 1))], ` opacity="${[0.45, 0.6, 0.75, 0.9, 1][k]}"`); }
      return s;
    },
    orbs(c, r, id) {
      let s = '', defs = '';
      for (let k = 0; k < 7; k++) {
        const g = `${id}${k}`;
        defs += `<radialGradient id="${g}"><stop offset="0" stop-color="${c[1 + (k % 4)]}"/><stop offset="1" stop-color="${c[1 + (k % 4)]}" stop-opacity="0"/></radialGradient>`;
        s += `<circle cx="${n1((k + r()) * (W / 7))}" cy="${n1(r() * H)}" r="${n1(150 + r() * 190)}" fill="url(#${g})" opacity=".9"/>`;
      }
      return `<defs>${defs}</defs>${s}`;
    },
    lines(c, r) {
      let s = '';
      const at = r() * 6.28, wide = 0.75 + r() * 0.5;
      for (let k = 0; k < 17; k++) s += `<path d="${ridge(Array.from({ length: 11 }, (_, i) => 6 + k * 20 + Math.sin(at + i * wide + k * 0.21) * (16 + k * 1.7) + Math.cos(i * 0.6 + k * 0.4) * 9))}" fill="none" stroke="${c[2 + (k % 2)]}" stroke-width="${k % 4 ? 1.6 : 2.8}" opacity="${n1(0.25 + (k / 17) * 0.6)}"/>`;
      return s;
    },
    tiles(c, r) {
      let s = '';
      const a = 48, h = a * 0.866;
      for (let y = -1; y < H / h + 1; y++) for (let x = -1; x < W / a + 1; x++) {
        const p = r(); if (p < 0.34) continue;
        const X = x * a + (y % 2 ? a / 2 : 0), Y = y * h, up = p < 0.67;
        s += `<path d="M${n1(X)} ${n1(up ? Y + h : Y)}h${a}l${-a / 2} ${n1(up ? -h : h)}z" fill="${c[1 + Math.floor(r() * 4)]}" opacity="${n1(0.35 + r() * 0.6)}"/>`;
      }
      return s;
    },
  };
  /** Which cover a document has: the one chosen, or one that follows from its id. '' for none. */
  function coverOf(doc) {
    if (doc && doc.cover === NONE) return '';
    if (doc && COVER_IDS.has(doc.cover)) return doc.cover;
    return COVERS[hash(doc && doc.id) % COVERS.length][0];
  }
  /** The cover as an SVG picture. Only names, colours and numbers of our own go in. */
  function coverSvg(cover, seed) {
    const c = COVERS.find((x) => x[0] === cover) || COVERS[0], col = c[3], r = dice(hash(`${seed}|${c[0]}`)), id = `g${hash(`${seed}${c[0]}`).toString(36)}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="${id}s" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${col[0]}"/><stop offset="1" stop-color="${col[1]}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#${id}s)"/>${DRAW[c[2]](col, r, id)}</svg>`;
  }
  const coverUrl = (cover, seed) => `url("data:image/svg+xml,${encodeURIComponent(coverSvg(cover, seed)).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29')}")`;

  // ----- the icon: one emoji, or a letter or two -----
  const ICONS = '📄 📘 📗 📙 📕 📓 📝 📌 📎 🗂️ 🗺️ 🧭 💡 🔧 ⚙️ 🧩 🎮 ⚔️ 🛡️ 🎯 🏹 🧪 🧬 🔬 🦠 🧫 🧠 🩺 💊 📊 📈 🧮 💻 🐛 🚀 🔒 🔑 🎨 🎵 🎬 📷 🏠 🌍 ✈️ 🌙 ⭐ 🔥 🌿 🌸 🍄 🌊 ❄️ ☕ 🍪 🐱 🐧 🦉 🏆 ✅ ❤️'.split(' ');
  const ICON_MAX = 2; // signs a person sees as one, not characters
  function cleanIcon(v) {
    if (typeof v !== 'string') return '';
    const s = v.replace(/[\s<>&"'`\p{Cc}]/gu, '').slice(0, 40);
    const signs = typeof Intl === 'object' && Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((x) => x.segment) : [...s];
    return signs.slice(0, /^[\p{L}\p{N}]/u.test(s) ? ICON_MAX : 1).join('');
  }

  // ----- how you like to read -----
  const LOOK = { font: ['sans', 'serif', 'round', 'mono'], width: ['narrow', 'normal', 'wide'], paper: ['auto', 'white', 'cream', 'grey', 'black'], space: ['tight', 'normal', 'airy'] };
  const SIZE = [13, 24, 16]; // least, most, usual
  function cleanLook(v) {
    const o = v && typeof v === 'object' ? v : {}, out = {};
    for (const [k, all] of Object.entries(LOOK)) out[k] = all.includes(o[k]) ? o[k] : k === 'font' || k === 'paper' ? all[0] : 'normal';
    out.size = Number.isFinite(o.size) ? Math.max(SIZE[0], Math.min(SIZE[1], Math.round(o.size))) : SIZE[2];
    out.side = o.side !== false;
    return out;
  }

  // ----- bookmarks -----
  // { id, n (which block of the text), words (how that block begins), cover, ch (chapter of a book), at (when) }
  const MARKS_MAX = 24, MARK_WORDS = 80;
  const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, MARK_WORDS);
  function cleanMarks(v) {
    const seen = new Set(), out = [];
    for (const m of Array.isArray(v) ? v : []) {
      if (!m || typeof m.id !== 'string' || !m.id || m.id.length > 64 || seen.has(m.id) || out.length >= MARKS_MAX) continue;
      seen.add(m.id);
      out.push({ id: m.id, n: Number.isInteger(m.n) && m.n > 0 ? m.n : 0, words: flat(m.words), cover: COVER_IDS.has(m.cover) ? m.cover : COVERS[0][0], ...(Number.isInteger(m.ch) && m.ch > 0 ? { ch: m.ch } : {}), at: typeof m.at === 'string' ? m.at.slice(0, 40) : '' });
    }
    return out;
  }
  /** Which block a bookmark is at now: the text may have been changed since. The nearest one that begins
   *  with its words; else the one in its place. -1 when there is no text. */
  function findMark(texts, m) {
    if (!texts.length) return -1;
    let best = -1;
    if (m.words) for (let i = 0; i < texts.length; i++) if (flat(texts[i]) === m.words && (best < 0 || Math.abs(i - m.n) < Math.abs(best - m.n))) best = i;
    if (best < 0 && m.words.length > 12) { const head = m.words.slice(0, 24); for (let i = 0; i < texts.length; i++) if (flat(texts[i]).startsWith(head) && (best < 0 || Math.abs(i - m.n) < Math.abs(best - m.n))) best = i; }
    return best < 0 ? Math.min(m.n, texts.length - 1) : best;
  }
  // art the other bookmarks do not have, so that they can be told apart: the paintings first
  function nextCover(marks) { const used = marks.map((m) => m.cover), all = [...PAINTED, ...COVERS.map((c) => c[0])]; return all.find((c) => !used.includes(c)) || all[marks.length % all.length]; }

  const PER_MINUTE = 220; // words most people read in a minute
  const minutes = (words) => (words > 0 ? Math.max(1, Math.round(words / PER_MINUTE)) : 0);
  // which heading you are under: the last one that has passed the line `at`
  function current(tops, at) { let k = -1; for (let i = 0; i < tops.length; i++) if (tops[i] <= at) k = i; return k; }

  const api = { COVERS, PAINTED, COVER_IDS, NONE, coverOf, coverSvg, coverUrl, ICONS, cleanIcon, LOOK, SIZE, cleanLook, minutes, current, MARKS_MAX, flat, cleanMarks, findMark, nextCover };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Paper = api;
})(typeof self !== 'undefined' ? self : this);
