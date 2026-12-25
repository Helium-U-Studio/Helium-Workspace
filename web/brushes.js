// Paint: turns a drawn picture into brush strokes, for the painted living backgrounds (3.7.1).
// Every stroke takes its colour from the picture under it, follows a direction, and ends where the colour changes, so that edges stay.
// Large strokes first, small ones where there is something to see. Then the light catches the ridges of the paint.
// Pure but for the canvas it is given; a generator, so that it can be done a little at a time.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Brushes = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  /**
   * K: a city's tools (cities.js); the picture is on K.g. way(x, y): the direction there, [dx, dy], any length.
   * layers: [width, length, strokes, how strong, only where there is detail 0 to 1], from the coarse to the fine, in window heights.
   * box: only there, [left, top, right, bottom]. lively: how far colours stray; ridge: how much the paint stands out.
   */
  function* strokes(K, way, layers, { lively = 1, ridge = 0.5, calm = () => 0, box = null } = {}) {
    const { g, A, H, W, R } = K, q = K.mk(1280, 720), RW = 1280, RH = 720; q.imageSmoothingQuality = 'high'; q.drawImage(g.canvas, 0, 0, RW, RH);
    const d = q.getImageData(0, 0, RW, RH).data, at = (x, y) => (Math.max(0, Math.min(RH - 1, (y * RH) | 0)) * RW + Math.max(0, Math.min(RW - 1, (x / A * RW) | 0))) * 4; yield;
    // where there is something to see: how much the colour changes round a point
    const busy = (x, y) => { let most = 0; const i = at(x, y); for (const [a, b] of [[0.006, 0], [-0.006, 0], [0, 0.006], [0, -0.006]]) { const j = at(x + a, y + b); most = Math.max(most, Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2])); } return Math.min(1, most / 120); };
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; let n = 0;
    for (const [w, L, many, strong, fine] of layers) {
      const [bx, by, bX, bY] = box || [0, 0, A, 1], bw = bX - bx, bh = bY - by, cols = Math.max(1, Math.ceil(Math.sqrt(many * bw / bh))), rows = Math.ceil(many / cols), order = []; for (let i = 0; i < cols * rows; i++) order.push(i); for (let i = order.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]]; } yield;
      for (const o of order) {
        const x = bx + ((o % cols) + R()) / cols * bw, y = by + (((o / cols) | 0) + R()) / rows * bh, b = busy(x, y); if (++n % 700 === 0) yield;
        if (fine ? b < fine * (0.4 + R() * 0.8) : b > 0.55 && R() < 0.75) continue; if (R() < calm(x, y)) continue;
        const i = at(x, y), c = [d[i], d[i + 1], d[i + 2]], up = (R() - 0.5) * 34 * lively, tint = [(R() - 0.5) * 22 * lively, (R() - 0.5) * 16 * lively, (R() - 0.5) * 26 * lively], near = (j) => Math.abs(d[j] - c[0]) + Math.abs(d[j + 1] - c[1]) + Math.abs(d[j + 2] - c[2]);
        // along the way, both ends, until the colour is another
        const pts = [[x, y]]; for (const s of [1, -1]) { let X = x, Y = y; for (let k = 0; k < 4; k++) { const [a, e] = way(X, Y), l = Math.hypot(a, e) || 1; X += a / l * s * L / 8; Y += e / l * s * L / 8; if (near(at(X, Y)) > 74) break; if (s > 0) pts.push([X, Y]); else pts.unshift([X, Y]); } }
        if (pts.length < 2) { const [a, e] = way(x, y), l = Math.hypot(a, e) || 1; pts.push([x + a / l * w * 0.6, y + e / l * w * 0.6]); }
        const trace = (off) => { const [a, e] = way(x, y), l = Math.hypot(a, e) || 1, ox = -e / l * off, oy = a / l * off; g.beginPath(); g.moveTo(pts[0][0] + ox, pts[0][1] + oy); for (let k = 1; k < pts.length - 1; k++) g.quadraticCurveTo(pts[k][0] + ox, pts[k][1] + oy, (pts[k][0] + pts[k + 1][0]) / 2 + ox, (pts[k][1] + pts[k + 1][1]) / 2 + oy); const z = pts[pts.length - 1]; g.lineTo(z[0] + ox, z[1] + oy); g.stroke(); };
        const W_ = w * (0.7 + R() * 0.6), col = (k, a) => `rgba(${c.map((v, j) => Math.max(0, Math.min(255, v + up * k + tint[j])) | 0).join()},${a})`;
        g.globalAlpha = 1; g.strokeStyle = col(1, strong); g.lineWidth = W_; trace(0); g.strokeStyle = col(1.9, strong * 0.75); g.lineWidth = W_ * 0.30; trace(-W_ * 0.26); g.strokeStyle = col(-0.9, strong * 0.60); g.lineWidth = W_ * 0.24; trace(W_ * 0.30);
      }
    }
    g.restore(); yield;
    // the ridges: lit from the upper left
    if (ridge) { const step = Math.max(8, Math.round(H / 24)), k = ridge * 0.9; for (let y0 = 0; y0 < H; y0 += step) { const h = Math.min(step, H - y0), top = Math.max(0, y0 - 1), img = g.getImageData(0, top, W, Math.min(H - top, h + 2)), a = img.data, l = new Float32Array(a.length >> 2), rows = a.length / 4 / W; for (let i = 0; i < l.length; i++) l[i] = a[i * 4] * 0.3 + a[i * 4 + 1] * 0.59 + a[i * 4 + 2] * 0.11;
      const from = y0 - top; for (let y = from; y < from + h; y++) for (let x = 0; x < W; x++) { const i = y * W + x, u = y > 0 ? i - W : i, z = y < rows - 1 ? i + W : i, r = Math.max(-26, Math.min(26, (l[z + (x < W - 1 ? 1 : 0)] - l[u - (x > 0 ? 1 : 0)]) * k)); a[i * 4] -= r; a[i * 4 + 1] -= r; a[i * 4 + 2] -= r; }
      g.putImageData(img, 0, top, 0, from, W, h); yield; } }
  }
  /** The map the shader moves the paint by: way as above but its length counts (1: fast), sway(x, y): in the wind, spark(x, y): glitters; all 0 to 1. */
  function flow(A, way, sway, spark, w = 256, h = 144) {
    const a = new Uint8Array(w * h * 4), v = (x) => Math.max(0, Math.min(255, Math.round(x)));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = (i + 0.5) / w * A, y = (j + 0.5) / h, [p, q] = way(x, y), o = (j * w + i) * 4; a[o] = v(128 + 127 * p); a[o + 1] = v(128 + 127 * q); a[o + 2] = v(255 * sway(x, y)); a[o + 3] = v(255 * spark(x, y)); }
    return { width: w, height: h, data: a, clear: true };
  }
  return { strokes, flow };
});
