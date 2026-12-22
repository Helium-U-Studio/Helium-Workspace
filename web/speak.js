// Read aloud (2.8c item 20): splitting text into pieces the system voice reads one at a time.
// Long single utterances stop part-way in Chromium-based web views, so text goes in sentence-sized
// pieces. Pure and unit-tested (test/speak.test.js).
(function (root) {
  'use strict';

  const MAX = 220;

  /** Text → pieces of at most `max` characters, split at sentence ends, then commas, then spaces. */
  function chunk(text, max = MAX) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return [];
    const sentences = t.split(/(?<=[.!?…;:])\s+(?=\S)/);
    const out = [];
    let cur = '';
    const push = (s) => {
      if (!s) return;
      if (s.length <= max) {
        if (cur && cur.length + 1 + s.length <= max) cur += ' ' + s;
        else { if (cur) out.push(cur); cur = s; }
        return;
      }
      // a long sentence: at commas, else at spaces, else hard
      if (cur) { out.push(cur); cur = ''; }
      let rest = s;
      while (rest.length > max) {
        const win = rest.slice(0, max + 1);
        let at = Math.max(win.lastIndexOf(', '), win.lastIndexOf('; '));
        if (at < max / 3) at = win.lastIndexOf(' ');
        if (at < max / 3) at = max;
        else at += 1;
        out.push(rest.slice(0, at).trim());
        rest = rest.slice(at).trim();
      }
      cur = rest;
    };
    for (const s of sentences) push(s);
    if (cur) out.push(cur);
    return out;
  }

  const api = { chunk, MAX };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Speak = api;
})(typeof window !== 'undefined' ? window : globalThis);
