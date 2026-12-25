  // ---------- the painted backgrounds (3.7.0) ----------
  // Painted night, Sunflower field, River lights, Lavender hills: a painting of web/painted.js, one for the dark theme and one for the light,
  // laid down stroke by stroke on a canvas (a little at a time, so nothing stops) and given to the graphics card.
  // From then on the shader moves the paint itself: along the strokes in the sky and on the water, with the wind
  // in the flowers, and it lets lamps and stars glitter. Where it flows is a second, small picture (Painted.flow).
  // `paint`: [name, options] for dark and light; `mid`: what stays in view when the window is narrow (0 left, 1 right).
  const ART_W = 2048, ART_H = 1152, FLOW_W = 256, FLOW_H = 144, ART_SLICE_MS = 7;
  const scenePainted = (dark, light, mid = 0.5) => ({
    paint: { dark, light },
    both: `uniform sampler2D art, flow;
const float ART = ${(ART_W / ART_H).toFixed(5)};
// a place on the screen as a place in the painting: it covers the window; what does not fit is cut off at the top or the sides
vec2 artAt(vec2 s){ float k = asp / ART; return k > 1. ? vec2(s.x, 1. - (1. - s.y) / k) : vec2(clamp(${mid.toFixed(3)} - k * .5, 0., 1. - k) + s.x * k, s.y); }
`,
    still: `vec4 scene(){ vec2 a = artAt(v), d = (artAt(v + vec2(px / asp, px)) - a) * .27; return vec4((texture2D(art, a + d).rgb + texture2D(art, a - d).rgb + texture2D(art, a + vec2(d.x, -d.y)).rgb + texture2D(art, a + vec2(-d.x, d.y)).rgb) * .25, 1.); }
`,
    moves: `vec3 at(vec2 s){ return texture2D(base, vec2(s.x, 1. - s.y)).rgb; }
vec3 scene(){ vec4 m = texture2D(flow, artAt(v)); vec2 run = (m.rg * 255. - 128.) / 127., one = max(asp / ART, 1.) * vec2(1. / asp, 1.);
  float gust = tn(vec2(v.x * asp * 1.6 - t * .42, 3.5)) - .5, wind = m.b * (.55 * sin(t * 1.15 + v.x * asp * 5. + v.y * 3.) + 1.5 * gust); vec2 s = v + vec2(wind, .22 * abs(wind)) * .012 * one;
  // the paint runs a little way and starts again; two that take turns, each unseen when it jumps back
  float a = fract(t / 8.), b = fract(t / 8. + .5); vec2 d = run * .085 * one; vec3 c = mix(at(s - d * (a - .5)), at(s - d * (b - .5)), abs(a * 2. - 1.));
  float spark = tn(vec2(v.x * asp * 26., v.y * 26.) + vec2(t * .7, -t * .45)) * .7 + .3 * sin(t * 1.9 + v.x * 61. + v.y * 37.); return c * (1. + m.a * (.42 * spark - .06)); }
`
  });
  const SCENE_PNIGHT = scenePainted(['cat', {}], ['meadow', {}], 0.6);
  const SCENE_PSUN = scenePainted(['sunflower', { dusk: true }], ['sunflower', {}]);
  const SCENE_PRIVER = scenePainted(['harbour', {}], ['river', {}], 0.62);
  const SCENE_PLAVENDER = scenePainted(['lavender', { dusk: true }], ['lavender', {}], 0.42);

  // ----- the painter -----
  // The paintings that are ready, by name: at most two (dark and light of the one in use), 9 MB each. One is painted
  // at a time; another asked for meanwhile takes its place.
  const wallArts = new Map(); let wallArtRun = null;
  const wallArtKey = ([id, o]) => `${id}${o.dusk ? ' dusk' : ''}`;
  function wallArt(what) {
    const key = wallArtKey(what), done = wallArts.get(key);
    if (done) return done;
    if (wallArtRun && wallArtRun.key === key) return null;
    const cv = document.createElement('canvas'); cv.width = ART_W; cv.height = ART_H;
    const brush = paintBrush(cv.getContext('2d', { alpha: false })), all = Painted.paint(what[0], ART_W, ART_H, 'wall', { fine: true, ...what[1] }), run = { key };
    wallArtRun = run;
    const step = () => {
      if (wallArtRun !== run) { cv.width = cv.height = 0; return; } // another one is wanted now
      const until = performance.now() + ART_SLICE_MS;
      while (performance.now() < until) for (let i = 0; i < 60; i++) { const s = all.next(); if (s.done) { wallArtRun = null; wallArts.set(key, { key, cv, flow: Painted.flow(what[0], FLOW_W, FLOW_H, ART_W / ART_H, 'wall') }); while (wallArts.size > 2) { const old = wallArts.keys().next().value; wallArts.get(old).cv.width = 0; wallArts.delete(old); } wallLater(true); return; } brush(s.value); }
      setTimeout(step, 0);
    };
    setTimeout(step, 0);
    return null;
  }
  const wallArtDrop = (layer) => { if (!layer.art) return; for (const x of Object.values(layer.art.tex)) layer.gl.deleteTexture(x); layer.art = null; };
  function wallArtPut(layer, made) {
    const { gl } = layer;
    if (layer.art && layer.art.key === made.key) return;
    wallArtDrop(layer);
    const tex = () => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; };
    gl.activeTexture(gl.TEXTURE0);
    const art = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, made.cv);
    const flow = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FLOW_W, FLOW_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, made.flow);
    layer.art = { key: made.key, tex: { art, flow } }; layer.made = '';
  }
  /** Gives the layer the painting this kind needs. false: it is still being painted; what was there stays. */
  function wallArtFor(layer, kind, light) {
    const scene = WALL_SCENES[kind];
    if (layer === wall.back) cityDrop(); // another background now: the city's painting is let go
    if (!scene || !scene.paint) { wallArtDrop(layer); return true; }
    const what = light ? scene.paint.light : scene.paint.dark;
    if (layer.art && layer.art.key === wallArtKey(what)) return true;
    const made = wallArt(what);
    if (made) wallArtPut(layer, made);
    return !!made;
  }
  // for the small pictures of the chooser: a quick one of its own
  function wallArtSmall(layer, kind, light) {
    const scene = WALL_SCENES[kind];
    if (!scene || !scene.paint) return;
    const [id, o] = light ? scene.paint.light : scene.paint.dark, cv = document.createElement('canvas'); cv.width = 640; cv.height = 360;
    paintOn(cv.getContext('2d', { alpha: false }), 640, 360, id, 'wall', o);
    wallArtPut(layer, { key: `small ${id}${o.dusk ? ' dusk' : ''}`, cv, flow: Painted.flow(id, FLOW_W, FLOW_H, ART_W / ART_H, 'wall') });
  }
  window.heliumDiagnostics.wallArts = () => ({ ready: [...wallArts.keys()], painting: wallArtRun ? wallArtRun.key : '' });
