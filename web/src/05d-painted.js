  // ---------- the small paintings on a canvas (3.7.0; web/painted.js) ----------
  // Painted once for each picture and size, then kept as a picture (WebP where there is one). Paint is
  // thick: every stroke has a light upper edge and a dark lower one.
  const PAINT_KEPT = 60;
  const paintArt = new Map(); // scene, seed, size -> its address; the newest PAINT_KEPT
  // a painter: call it with a stroke of web/painted.js
  function paintBrush(c) {
    const rgb = (x, a = 1) => `rgba(${x[0] | 0}, ${x[1] | 0}, ${x[2] | 0}, ${a})`, shade = (x, k) => x.map((v) => Math.max(0, Math.min(255, v + k)));
    c.lineCap = 'round'; c.lineJoin = 'round';
    const line = (p, dx, dy) => { c.beginPath(); c.moveTo(p[0][0] + dx, p[0][1] + dy); for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0] + dx, p[i][1] + dy, (p[i][0] + p[i + 1][0]) / 2 + dx, (p[i][1] + p[i + 1][1]) / 2 + dy); const e = p[p.length - 1]; c.lineTo(e[0] + dx, e[1] + dy); c.stroke(); };
    return (s) => {
      if (s.e) { c.fillStyle = rgb(s.c, s.a); c.beginPath(); c.ellipse(s.e[0], s.e[1], s.e[2], s.e[3], 0, 0, Math.PI * 2); c.fill(); return; }
      if (s.g) { c.fillStyle = rgb(s.c, s.a); c.beginPath(); s.g.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.fill(); return; }
      const o = s.w * 0.2;
      if (s.w > 2.4) { c.lineWidth = s.w; c.strokeStyle = rgb(shade(s.c, -26), s.a * 0.55); line(s.p, o * 0.5, o); }
      c.lineWidth = s.w * 0.92; c.strokeStyle = rgb(s.c, s.a); line(s.p, 0, 0);
      if (s.w > 2.4) { c.lineWidth = Math.max(0.6, s.w * 0.2); c.strokeStyle = rgb(shade(s.c, 24), s.a * 0.6); line(s.p, -o * 0.4, -o * 1.2); }
    };
  }
  function paintOn(c, w, h, id, seed, o) { const brush = paintBrush(c); for (const s of Painted.paint(id, w, h, seed, o)) brush(s); }
  function paintUrl(id, seed, w, h) {
    const key = `${id}|${seed}|${w}x${h}`;
    let v = paintArt.get(key);
    if (v) return v;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    paintOn(cv.getContext('2d', { alpha: false }), w, h, id, seed);
    v = cv.toDataURL('image/webp', 0.86); if (!v.startsWith('data:image/webp')) v = cv.toDataURL('image/jpeg', 0.88);
    cv.width = cv.height = 0;
    paintArt.set(key, v); if (paintArt.size > PAINT_KEPT) paintArt.delete(paintArt.keys().next().value);
    return v;
  }
  // the art of a bookmark (tall) or a cover (wide), as CSS: drawn shapes, or a painting
  const RIBBON_PX = [132, 384], COVER_PX = [1200, 320], COVER_SMALL = [300, 120];
  const markCss = (cover, seed) => (Painted.IDS.has(cover) ? `url("${paintUrl(cover, seed, ...RIBBON_PX)}")` : Paper.coverUrl(cover, seed));
  const artCss = (cover, seed, small) => (Painted.IDS.has(cover) ? `url("${paintUrl(cover, seed, ...(small ? COVER_SMALL : COVER_PX))}")` : Paper.coverUrl(cover, seed));
