// The picture of an iPhone's screen as it comes from phone.rs (3.8): what a message holds, and what a decoder has to
// know before it starts. Pure: no page, no decoder, so Node can test it.
(function (root) {
  'use strict';
  const KEY = 1, LOST = 2, WORDS = 0x80, HEAD = 5;
  /** A message: { words } about the session, or { key, lost, time, data } with H.264 in it. Null when it is neither. */
  function read(bytes) {
    if (!bytes || !bytes.length) return null;
    if (bytes[0] & WORDS) return { words: String.fromCharCode(...bytes.subarray(1, 40)) };
    if (bytes.length <= HEAD) return null;
    return { key: !!(bytes[0] & KEY), lost: !!(bytes[0] & LOST), time: ((bytes[1] << 24) | (bytes[2] << 16) | (bytes[3] << 8) | bytes[4]) >>> 0, data: bytes.subarray(HEAD) };
  }
  /** Where each piece (NAL) of a picture begins and ends, without its start code: [{ type, from, to }]. */
  function pieces(d) {
    const at = [];
    for (let i = 0; i + 2 < d.length; i++) if (d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 1) { at.push([i > 0 && d[i - 1] === 0 ? i - 1 : i, i + 3]); i += 2; }
    return at.map(([, from], k) => ({ type: d[from] & 31, from, to: k + 1 < at.length ? at[k + 1][0] : d.length })).filter((p) => p.to > p.from);
  }
  /** What a decoder needs before the first picture: { codec, sets } from its parameter sets, or null when they are not in it. */
  function start(d) {
    const all = pieces(d), sps = all.find((p) => p.type === 7), pps = all.find((p) => p.type === 8);
    if (!sps || !pps || sps.to - sps.from < 4) return null;
    const hex = (i) => d[sps.from + i].toString(16).padStart(2, '0'), sets = new Uint8Array(8 + (sps.to - sps.from) + (pps.to - pps.from));
    sets.set([0, 0, 0, 1]); sets.set(d.subarray(sps.from, sps.to), 4); const next = 4 + sps.to - sps.from; sets.set([0, 0, 0, 1], next); sets.set(d.subarray(pps.from, pps.to), next + 4);
    return { codec: `avc1.${hex(1)}${hex(2)}${hex(3)}`.toUpperCase().replace('AVC1', 'avc1'), sets };
  }
  const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
  /** The sender counts in 1/90000 s and starts again after 13 hours; decoders want microseconds that only go up. */
  function clock() {
    let last = null, add = 0;
    return (t) => { if (last !== null) add += ((t - last) | 0); else add = 0; last = t; return Math.round(Math.max(0, add) * 100 / 9); };
  }
  /** The size of the picture in a box: as large as fits, never out of shape. */
  function fit(w, h, W, H) { const k = Math.min(W / w, H / h); return { w: Math.round(w * k), h: Math.round(h * k) }; }
  const api = { read, pieces, start, same, clock, fit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Phone = api;
})(typeof window !== 'undefined' ? window : globalThis);
