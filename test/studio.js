// A canvas that draws nothing and writes down what it is asked for; every number has to be a number. For the painters' tests.
const assert = require('node:assert');
globalThis.Path2D = class { moveTo() {} lineTo() {} closePath() {} ellipse() {} arc() {} rect() {} };
// a canvas that draws nothing and writes down what it is asked for
function studio() {
  const all = [];
  const make = (width, height) => {
    const log = [], gradient = { addColorStop: (at, c) => { assert.ok(at >= 0 && at <= 1, `stop ${at}`); assert.ok(!/NaN|undefined/.test(c), c); } }, own = { canvas: null };
    const q = new Proxy(own, {
      get: (o, k) => (k in o ? o[k] : k === 'createLinearGradient' || k === 'createRadialGradient' ? (...a) => { assert.ok(a.every(Number.isFinite), `${String(k)} ${a}`); return gradient; }
        : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
          : (...a) => { for (const v of a) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${String(k)}(${a})`); log.push(`${String(k)} ${k === 'fillRect' ? `${o.fillStyle} ` : ''}${a.map((v) => (typeof v === 'number' ? v.toFixed(4) : typeof v)).join()}`); }),
      set: (o, k, v) => { if (typeof v === 'string') assert.ok(!/NaN|undefined/.test(v), `${String(k)} = ${v}`); if (typeof v === 'number') assert.ok(Number.isFinite(v), String(k)); o[k] = v; return true; }
    });
    const c = { width, height, getContext: () => q, log }; own.canvas = c; all.push(c); return c;
  };
  return { make, all };
}
module.exports = studio;
