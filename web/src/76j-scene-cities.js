  // ---------- cities in winter (3.7.0) ----------
  // Drammen and New York: web/cities.js paints one, by day, at sunset or at night, as wide as the screen is (up to 3840), in a
  // worker of its own, so that nothing stops meanwhile. From then on the shader does what moves: the water with all that lies in it upside
  // down, thin ice, smoke from the roofs, haze, snow, and over Drammen the northern lights. The lights themselves stand still.
  // mask (and the a of `base`): 1 sky, .7 things on land, .4 water, 0 what stands in front.
  const CITY_W = 3840, CITY_LEAST_W = 1280, CITY_SMALL_W = 960; // the widest, the narrowest, and what is enough behind glass
  const CITY_UNITS = { city: 4, mask: 5, lamps: 6, back: 7, lback: 4 }; // `city` is only for what stands still, `lback` only for what moves
  const sceneCity = (city, shore, sky) => ({
    city,
    both: `uniform sampler2D city, mask, lamps, back, lback; uniform vec3 smokes[10], sunc; uniform vec2 sun;
const float ART = 1.77778;
vec2 artAt(vec2 s){ float k = asp / ART; return k > 1. ? vec2(s.x, 1. - (1. - s.y) / k) : vec2(clamp(.5 - k * .5, 0., 1. - k) + s.x * k, s.y); }
`,
    still: `vec4 scene(){ vec2 a = artAt(v); return vec4(texture2D(city, a).rgb, texture2D(mask, a).r); }
`,
    moves: `float shore(float x){ return ${shore}; }
${sky}
float smoke(vec2 q, float s){ if (q.y < -.002 || q.y > 5. * s) return 0.; float u = q.y / s, bend = s * (.12 * u + .085 * u * u * (.7 + .4 * sin(t * .12))) + .05 * s * sin(u * 2.4 - t * .7) * smoothstep(0., 1.4, u), wide = s * (.11 + .150 * u), off = (q.x - bend) / wide; float puff_ = tn(vec2(q.x / s * 2.1, u * 1.8 - t * .50)) * .62 + tn(vec2(q.x / s * 4.3, u * 3.8 - t * .85)) * .38;
  return exp(-off * off * 1.5) * smoothstep(.16, .72, puff_ + .30 * exp(-off * off)) * smoothstep(5., .8, u) * smoothstep(-.01, .15, u); }
vec3 scene(){ vec4 what = still(); vec2 at = artAt(v), p = vec2(at.x * ART, at.y); vec3 c = what.rgb; float a = what.a, light = 1. - night * .75, into = p.y - shore(p.x);
  float air = smoothstep(.72, .95, a); c += lights(p) * air + texture2D(lamps, at).rgb * (.42 + .10 * night) * (.97 + .03 * sin(t * 1.7 + p.x * 40.)) * smoothstep(.98, .72, a);
  c += vec3(.10, .62, .42) * night * .05 * (1. - air) * smoothstep(.30, .70, tn(vec2(p.x * 1.6 - t * .02, 4.))) * smoothstep(.70, .34, p.y);
  float wet = 1. - smoothstep(.03, .24, abs(a - .4)); if (wet > .0 && into > -.004) { into = max(into, 0.); // the river: slow, and everything lies in it upside down
    float far = 1. / (into * 5. + .16), row = 9. * log(into + .036), small = tn(vec2(p.x * (4. + 2. * far) + t * .10, row * 2.6 + t * .24)) - .5, long_ = tn(vec2(p.x * (1.3 + far) + t * .06, row * 1.2 - t * .14)) - .5, fine_ = tn(vec2(p.x * (15. + 6. * far) + t * .22, row * 8. + t * .5)) - .5, amp = smoothstep(0., .14, into);
    float x = p.x + (small * .008 + long_ * .014) * amp; vec2 q = vec2(x, shore(x) - into * 1.22 + (small * .014 + long_ * .018 + fine_ * .0040) * amp - .001); q.y = clamp(q.y, .003, .999); vec2 u = vec2(clamp(q.x / ART, .001, .999), q.y);
    float air_ = 0.; vec3 r = vec3(0.), g_ = vec3(0.); for (int i = 0; i < 5; i++) { float o = (float(i) - 2.) * .013 * amp; air_ += smoothstep(.72, .95, texture2D(mask, vec2(u.x + (mod(float(i), 2.) - .5) * .0022 * amp, clamp(u.y + o * 1.4, .003, .999))).r) * .2; r += texture2D(back, vec2(u.x + (mod(float(i), 2.) - .5) * .0022 * amp, clamp(u.y + o, .003, .999))).rgb * (i == 2 ? .28 : .18); } for (int i = 0; i < 6; i++) { float o = (float(i) - 1.5) * .030 * (amp + .15); g_ += texture2D(lback, vec2(u.x + fine_ * .004 * amp, clamp(u.y + o, .003, .999))).rgb / 6.; }
    float sky_ = air_; r += lights(q) * sky_ * 1.05;
    vec3 deep = mix(c0, vec3(.06, .22, .32), .35) * mix(.75, 1., light), w = mix(r * mix(vec3(.80, .87, 1.), vec3(.90, .95, 1.), day), deep, .13 + .34 * smoothstep(.0, .32, into)); w += g_ * (.85 - .35 * day) * exp(-into * 3.2);
    { float dx = (p.x - sun.x + (small * .05 + long_ * .06) * amp) / (.020 + .10 * into), spark = smoothstep(.02, .34, small + fine_ * .8 + .10); w += sunc * sun.y * exp(-dx * dx) * (.16 + .85 * spark) * (.25 + .75 * smoothstep(.0, .06, into)); } // the sun's or the moon's path
    float glint = smoothstep(.20, .42, small + .45 * long_); w += mix(c1, c2, .5) * glint * (.035 + .06 * light) * smoothstep(.36, .0, into); w = mix(w, w * .80, smoothstep(.012, .0, into) * .7);
    // thin ice that drifts down the river, in soft pale plates
    float ice = tn(vec2(p.x * (2.2 + .7 * far) - t * .030, row * 3.4)) * .62 + tn(vec2(p.x * (6. + 1.6 * far) - t * .030, row * 9.)) * .38; w = mix(w, c2, smoothstep(.660, .70, ice) * .40 * smoothstep(.03, .12, into)); c = mix(c, w, wet); }
  // frost smoke over the river and in the valley
  float haze = tn(vec2(p.x * 1.3 - t * .020, p.y * 7. + 2.)) * .60 + tn(vec2(p.x * 3.4 - t * .032, p.y * 17.)) * .40; if (a > .02) c = mix(c, mix(c1, vec3(1.), .10 + .40 * day), smoothstep(.38, .86, haze) * (exp(-pow((p.y - .615) / .042, 2.)) * .34 + exp(-pow((p.y - shore(p.x) - .008) / .022, 2.)) * .40) * mix(.62, .85, light));
  vec3 fume = mix(mix(c1, vec3(1.), .24 + .5 * day), c3, .12 * night); for (int i = 0; i < 10; i++) { vec3 S = smokes[i]; vec2 q = vec2(p.x - S.x, S.y - p.y); if (S.z <= 0. || q.x < -S.z || q.x > 4. * S.z || q.y < 0.) continue; c = mix(c, fume, .55 * smoke(q, S.z) * smoothstep(.0, .3, a)); }
  for (int i = 0; i < 6; i++) { float k = float(i), near_ = step(4.5, k), g = near_ > .5 ? 4.0 : 27. - 4.6 * k, fall = .018 + .011 * k + .026 * near_; vec2 s = p; s.x += (.016 + .012 * k) * sin(t * .19 + k * 1.3) + t * .005 * (1. + k) + .012 * sin(p.y * 7. + t * .45 + k * 2.); s.y -= t * fall; s = s * g + k * 7.7; vec2 id = floor(s); float z = h(id + k * 13.); if (z > mix(.36, .28, near_)) continue;
    vec2 to = .5 + .30 * (vec2(h(id + 3.), h(id + 9.)) - .5) + .08 * vec2(sin(t * (.6 + z) + z * 60.), cos(t * .5 + z * 40.)); float d = length(fract(s) - to), in_ = inside(to, d), size = near_ > .5 ? .055 + .045 * h(id + 15.) : (.0013 + .00058 * k + .0011 * h(id + 15.) * (.4 + .2 * k)) * g;
    float f = (near_ > .5 ? .24 * smoothstep(size, .0, d) : exp(-d * d / (size * size) * 1.1) * (.46 + .09 * k)) * in_; c = mix(c, mix(c2, vec3(1.), .72), f); }
  return c; }
`
  });
  const CITY_LIGHTS = `vec3 lights(vec2 p){ vec3 c = vec3(0.); if (night < .02 || p.y > .62) return c; for (int i = 0; i < 3; i++) { float k = float(i), x = p.x * (.82 + .16 * k) + k * 2.7 + 5.3, fold = x + .34 * sin(x * 1.45 + t * .045 + k * 1.8) + .16 * tn(vec2(x * 1.7, t * .045 + k)), hem = .50 - .105 * k - .33 * tn(vec2(fold * .62 + t * .008, 6. + k * 3.)) + .050 * sin(fold * 3.1 + t * .035 + k), up = hem - p.y; if (up < -.03) continue;
    float ray = tn(vec2(fold * 19. + t * .10, k)) * .52 + tn(vec2(fold * 53. - t * .08, k + 3.)) * .30 + tn(vec2(fold * 7. - t * .05, k + 7.)) * .30, some = smoothstep(.22, .66, tn(vec2(fold * .7 - t * .012, 11. + k * 5.))); float reach = 3.6 + 5.6 * (1. - ray);
    vec3 hue = mix(vec3(.16, .95, .62), vec3(.24, .62, .92), smoothstep(.02, .20, up)); hue = mix(hue, vec3(.68, .36, .92), smoothstep(.09, .28, up + .08 * ray)); c += hue * (smoothstep(-.014, .020, up) * exp(-max(up, 0.) * reach) * (.16 + 1.25 * ray * ray) + .26 * exp(-abs(up - .008) * 60.) * ray) * some * (.80 - .17 * k); }
  return c * night; }`;
  const SCENE_DRAMMEN = sceneCity('drammen', '.712 + .080 * smoothstep(.60, -.05, x) + .070 * smoothstep(1.32, 1.86, x)', CITY_LIGHTS);
  const SCENE_NEWYORK = sceneCity('newyork', '.716', 'vec3 lights(vec2 p){ return vec3(0.); }');

  // ----- the painter -----
  // The painting in use, at most one: as large as four bytes a point of it and a little more. One is painted at a time.
  const city = { key: '', made: null, run: null, failed: '' };
  const cityWide = () => { const k = Math.min(2, window.devicePixelRatio || 1), w = Math.max(screen.width * k, screen.height * k * 16 / 9); return Math.min(CITY_W, Math.max(CITY_LEAST_W, Math.ceil(w / 32) * 32)); };
  const cityFree = (made) => { if (!made) return; for (const o of [made, made.low]) for (const k of Object.keys(CITY_UNITS)) { const x = o[k]; if (x && x.close) x.close(); else if (x && x.getContext) x.width = 0; } };
  /** Paints one: done(parts) once, or done(null) when it could not be. Returns what stops it. */
  function cityPaint(id, mode, W, done) {
    const H = W / 16 * 9; let worker = null, off = false;
    const here = () => { // no worker, or one without a canvas (an older system): on the page, a little at a time
      const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, all = Cities.paint(id, W, H, mode, make);
      const step = () => { if (off) return; try { const until = performance.now() + ART_SLICE_MS; let r; do r = all.next(); while (!r.done && performance.now() < until); if (!r.done) { setTimeout(step, 0); return; } done(Cities.parts(r.value, make)); } catch (e) { console.warn('city', e); done(null); } };
      setTimeout(step, 0);
    };
    const end = () => { if (worker) { worker.onmessage = worker.onerror = null; worker.terminate(); worker = null; } };
    if (typeof OffscreenCanvas !== 'function' || typeof Worker !== 'function') here();
    else {
      worker = new Worker('cities.js');
      worker.onmessage = ({ data }) => { end(); if (off) cityFree(data.low && data); else if (data.error) { console.warn('city', data.error); here(); } else done(data); };
      worker.onerror = (e) => { console.warn('city', e.message); end(); if (!off) here(); };
      worker.postMessage({ id, mode, W, H });
    }
    return () => { off = true; end(); };
  }
  const cityStop = () => { if (city.run) { city.run.stop(); city.run = null; } };
  function cityDrop() { cityStop(); cityFree(city.made); city.made = null; city.key = ''; }
  function cityPut(layer, key, made, low) {
    const { gl } = layer, tex = {};
    wallArtDrop(layer);
    gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (const name of Object.keys(CITY_UNITS)) {
      const x = (low && made.low[name]) || made[name]; tex[name] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex[name]);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      if (x.data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, x.width, x.height, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, x.data); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, x);
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const smokes = new Float32Array(30); made.smokes.forEach((q, i) => smokes.set(q, i * 3));
    layer.art = { key, tex, smokes }; layer.made = '';
  }
  /** Gives the layer the city it needs. false: it is still being painted; what was there stays, and a new drawing is asked for when it is ready. */
  function cityFor(layer, id, mode, wide) {
    const W = cityWide(), want = `${id} ${mode} ${W}`, low = wide <= CITY_SMALL_W, key = `${want}${low ? ' small' : ''}`;
    if (layer.art && layer.art.key === key) return true;
    if (city.key === want) { cityPut(layer, key, city.made, low); return true; }
    if (city.run && city.run.key === want) return false;
    if (city.failed === want) { wallBad.add(3 + Wall.LIVE.findIndex(([k]) => k === id)); wallLater(true); return false; }
    cityStop();
    const run = { key: want, stop: null }; city.run = run;
    run.stop = cityPaint(id, mode, W, (made) => { city.run = null; if (!made) { city.failed = want; wallLater(true); return; } cityFree(city.made); Object.assign(city, { key: want, made }); wallLater(true); });
    return false;
  }
  function cityDress(layer, u, id, mode) {
    const { gl, art } = layer, q = Cities.look(id, mode);
    for (const [name, i] of Object.entries(CITY_UNITS)) { if (!u(name)) continue; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, art.tex[name]); gl.uniform1i(u(name), i); }
    if (u('sun')) { gl.uniform2fv(u('sun'), q.sun); gl.uniform3fv(u('sunc'), q.sunc); gl.uniform3fv(u('smokes[0]'), art.smokes); }
  }
  window.heliumDiagnostics.city = () => ({ ready: city.key, painting: city.run ? city.run.key : '' });
