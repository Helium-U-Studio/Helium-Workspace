  // ---------- looks (3.3.2): Current, Glass, Water, and what is drawn behind the page ----------
  // Settings › Appearance › Look. Glass: bars, menus, dialogs and the Desktop's cards are frosted
  // panes with the background showing through (styles.css). Water: the same, and the panes that lie
  // on the background bend it at their edges like a droplet and ripple where they are touched.
  // The pages you read and write on stay solid in both.
  //
  // The background is one element behind the whole page (#wall). For Glass over a still background
  // it is plain CSS. For Water, and for the living wallpapers, it holds a canvas drawn with WebGL:
  // the wallpaper into a texture, a blurred copy of it, then both onto the screen with the panes'
  // shapes (docs/ARCHITECTURE.md, "Looks and the wall"). Without WebGL, Water looks like Glass.
  //
  // Ownership: `wall` holds the one canvas, its context, one animation frame and one timer at most.
  // wallStop() lets all of them go; nothing runs while the page is hidden or another app is in front.
  const LOOKS = [['current', 'Current'], ['glass', 'Glass'], ['water', 'Water']];
  const LOOK_CLEAR = [['clear', 'Clear'], ['balanced', 'Balanced'], ['frosted', 'Frosted']];
  const WALL_LIVE_MS = 80; // a living wallpaper is redrawn about 12 times a second: it moves slowly
  const WALL_LIVE_W = 720; // …and drawn small, since it has no sharp edges
  const WALL_STARS_W = 1600; // stars do have
  const WALL_PIC_W = 2048; // your own picture, at most this wide on the graphics card
  const WALL_SOFT = 6; // the blurred copy is this many times smaller
  const WALL_DAY_MS = 5 * 60 * 1000; // a still picture of a living wallpaper follows the clock this often
  const WALL_PANES = 32; // panes bent at once; more than a full Desktop has
  const WALL_RIPPLES = 8;
  const RIPPLE_S = 1.9; // how long one ripple lasts
  const RIPPLE_STEP_PX = 34, RIPPLE_STEP_MS = 70; // moving over a pane leaves one at most this often
  const WALL_SLOW_MS = 42; // frames slower than this for a while: draw with fewer pixels
  const WALL_SURFACES = '.titlebar, .sidebar, .hd-card, .hd-find, .hd-act, .hd .web-bar, .hd .pj-strip, .dt-panel';
  const seeThroughMQ = window.matchMedia('(prefers-reduced-transparency: reduce)');
  seeThroughMQ.addEventListener('change', () => lookApply());
  // the look in force: high contrast, and a computer that asks for less transparency, keep Current
  const lookSet = () => (LOOKS.some(([k]) => k === state.settings.look) ? state.settings.look : 'current');
  const lookNow = () => (state.settings.contrast === 'high' || seeThroughMQ.matches ? 'current' : lookSet());
  const lookClear = () => (LOOK_CLEAR.some(([k]) => k === state.settings.lookClear) ? state.settings.lookClear : 'balanced');
  const wall = { box: null, canvas: null, gl: null, raf: 0, timer: 0, day: 0, time: 40, last: 0, fresh: true, ripples: [], at: null, scale: 1, slow: 0, prev: 0, pic: null, draws: 0, broken: false, watch: null, settle: 0, blurred: false };

  function lookApply() {
    const look = lookNow(), b = document.body.classList;
    b.toggle('look-g', look !== 'current');
    b.toggle('look-glass', look === 'glass');
    b.toggle('look-water', look === 'water');
    for (const [k] of LOOK_CLEAR) b.toggle(`look-${k}`, look !== 'current' && lookClear() === k);
    wallApply();
  }
  const wallBg = () => cleanDeskBg(state.settings.deskBg);
  // a part of a split view has a background only while it shows the Desktop
  const wallWanted = () => { const desk = state.mode === 'desktop', live = wallBg().kind === 'live'; return lookNow() !== 'current' ? desk || !PANE : desk && live; };
  function wallApply() {
    const on = wallWanted(), bg = wallBg(), water = lookNow() === 'water';
    document.body.classList.toggle('wall-on', on);
    if (!on) return wallStop();
    if (!wall.box) { wall.box = el('div'); wall.box.id = 'wall'; wall.box.setAttribute('aria-hidden', 'true'); document.body.prepend(wall.box); }
    // where drawing is not possible, or not needed, plain CSS does it
    wall.box.style.background = bg.kind === 'live' ? Wall.css(bg.live, Wall.hourOf(new Date(), bg.day)) : deskBgCss(bg);
    if ((water || bg.kind === 'live') && wallOpen()) {
      wall.fresh = true;
      wallLater();
      // sections slide in and cards settle: the panes are measured again when they have
      clearTimeout(wall.settle);
      wall.settle = setTimeout(wallLater, 320);
      wallRun();
    } else wallClose();
    document.body.classList.toggle('wall-gl', !!wall.gl && water);
  }
  function wallStop() {
    wallClose();
    if (wall.box) { wall.box.remove(); wall.box = null; }
    document.body.classList.remove('wall-gl');
  }

  // ----- the canvas -----
  const WALL_VERT = 'attribute vec2 a; varying vec2 v; void main(){ v = vec2(a.x * .5 + .5, .5 - a.y * .5); gl_Position = vec4(a, 0., 1.); }';
  // the wallpaper itself. v runs from the top left (0, 0) to the bottom right (1, 1)
  const WALL_PAPER = `precision highp float; varying vec2 v;
uniform float kind, t, asp, angle, dim, night; uniform vec3 c0, c1, c2, c3, bg; uniform sampler2D pic;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float glow(vec2 at, vec2 r, float end){ return clamp(1. - length((v - at) / r) / end, 0., 1.); }
vec3 aurora(){ vec3 c = mix(c0, c1, smoothstep(0., 1., v.y)); float x = v.x * asp;
  for (int i = 0; i < 3; i++) { float k = float(i);
    float y = .42 + .13 * k + .07 * sin(x * 1.5 + t * .10 + k * 1.9) + .30 * (fbm(vec2(x * .9 + k * 5.3, t * .035 + k)) - .5);
    float d = y - v.y; float band = smoothstep(-.05, .03, d) * exp(-max(d, 0.) * (3.6 + k));
    float rays = .45 + .75 * n(vec2(x * 11. + k * 7. + fbm(vec2(x * 2., t * .06)) * 3., t * .09));
    c += mix(c2, c3, clamp(fbm(vec2(x * .8 - t * .03, k * 3.)) * 1.5 - .15, 0., 1.)) * band * rays * (.62 - .12 * k); }
  return c; }
vec3 tide(){ vec3 c = mix(c0, c1, smoothstep(0., .62, v.y)); float x = v.x * asp;
  c += c3 * .35 * glow(vec2(.72, .30), vec2(.34 / asp * 1.6, .34), 1.);
  for (int i = 0; i < 6; i++) { float k = float(i);
    float y = .50 + .085 * k + (.012 + .006 * k) * sin(x * (5.2 - .5 * k) + t * (.22 + .05 * k) + k * 2.1) + .014 * sin(x * 2.1 - t * .13 + k);
    float in_ = smoothstep(-.002, .004, v.y - y);
    vec3 w = mix(mix(c2, c1, .45 - .07 * k), c2 * (.95 - .09 * k), clamp((v.y - y) * 6., 0., 1.));
    w += c3 * .32 * exp(-(v.y - y) * 70.) * step(0., v.y - y);
    c = mix(c, w, in_ * .86); }
  return c; }
vec3 drift(){ vec2 p = vec2(v.x * asp, v.y) * 1.25; vec2 q = vec2(fbm(p + t * .020), fbm(p + vec2(5.2, 1.3) - t * .017));
  vec2 r = vec2(fbm(p + 2.2 * q + vec2(1.7, 9.2) + t * .013), fbm(p + 2.2 * q + vec2(8.3, 2.8) - t * .011)); float f = fbm(p + 2.4 * r);
  vec3 c = mix(c0, c1, smoothstep(.15, .85, v.y * .55 + f * .7)); c = mix(c, c2, smoothstep(.38, .78, q.x) * .72); return mix(c, c3, smoothstep(.40, .80, r.y) * .62); }
vec3 stars(){ vec3 c = mix(c0, c1, pow(v.y, 1.6)); vec2 p = vec2(v.x * asp, v.y); float turn = t * .0016;
  vec2 m = mat2(.82, -.57, .57, .82) * (p - vec2(.5 * asp, .4)); float milk = exp(-m.y * m.y * 9.) * fbm(m * 3.2 + vec2(turn * 6., 2.));
  c += mix(c2, c3, fbm(m * 2. + 4.)) * milk * (.35 + .55 * night);
  for (int i = 0; i < 3; i++) { float k = float(i), g = 26. + 22. * k; vec2 s = (p + vec2(turn * (1. + k), 0.)) * g; vec2 id = floor(s); float z = h(id + k * 31.);
    vec2 at = vec2(h(id + 3.1), h(id + 7.7)) * .7 + .15; float d = length(fract(s) - at);
    c += vec3(.92, .95, 1.) * step(.80, z) * smoothstep(.09 - .015 * k, 0., d) * (.55 + .45 * sin(t * (.5 + z * 1.3) + z * 40.)) * night * (1.1 - .22 * k); }
  return c; }
void main(){ vec3 c;
  if (kind < .5) { c = bg; c = mix(c, vec3(1., .478, .612), .14 * glow(vec2(.18, .96), vec2(.45), .70)); c = mix(c, vec3(.184, .624, .722), .24 * glow(vec2(.78, 1.), vec2(.60), .72));
    c = mix(c, vec3(.733, .420, .851), .26 * glow(vec2(.92, .08), vec2(.50), .70)); c = mix(c, c0, .30 * glow(vec2(.12, 0.), vec2(.60, .55), .70)); }
  else if (kind < 1.5) { vec2 d = vec2(sin(angle), -cos(angle)); float l = abs(asp * d.x) + abs(d.y); c = mix(c0, c1, clamp(dot((v - .5) * vec2(asp, 1.), d) / l + .5, 0., 1.)); }
  else if (kind < 2.5) c = texture2D(pic, v).rgb;
  else if (kind < 3.5) c = aurora(); else if (kind < 4.5) c = tide(); else if (kind < 5.5) c = drift(); else c = stars();
  c += (h(v * 911. + .5) - .5) / 160.; // no stripes in the long gradients
  gl_FragColor = vec4(mix(c, bg, dim), 1.); }`;
  const WALL_BLUR = `precision highp float; varying vec2 v; uniform sampler2D src; uniform vec2 step_;
void main(){ vec2 p = vec2(v.x, 1. - v.y); vec4 c = texture2D(src, p) * .204; c += (texture2D(src, p + step_ * 1.41) + texture2D(src, p - step_ * 1.41)) * .304; c += (texture2D(src, p + step_ * 3.29) + texture2D(src, p - step_ * 3.29)) * .094; gl_FragColor = c; }`;
  // onto the screen: the wallpaper, and on it the panes. p is in the page's own pixels
  const WALL_SCREEN = `precision highp float; varying vec2 v; uniform sampler2D sharp, soft; uniform vec2 res; uniform vec4 box[${WALL_PANES}]; uniform float rad[${WALL_PANES}]; uniform float count;
uniform vec4 rip[${WALL_RIPPLES}]; uniform vec3 tint; uniform float fill, clear_, lift;
vec3 far(vec2 p){ vec2 q = p / res; return texture2D(sharp, vec2(q.x, 1. - q.y)).rgb; }
vec3 near(vec2 p){ vec2 q = p / res; q.y = 1. - q.y; vec3 c = mix(texture2D(soft, q).rgb, texture2D(sharp, q).rgb, clear_); return clamp(mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.42), 0., 1.); }
vec2 waves(vec2 p, out float shine){ vec2 o = vec2(0.); shine = 0.;
  for (int i = 0; i < ${WALL_RIPPLES}; i++) { vec4 r = rip[i]; if (r.w <= 0.) continue; vec2 d = p - r.xy; float l = max(length(d), 1.), f = l - r.z * 250.;
    float w = sin(f * .13) * exp(-abs(f) * .030) * exp(-r.z * 2.1) * r.w * smoothstep(0., 14., l); o += d / l * w; shine += w * dot(d / l, vec2(-.5, -.86)); }
  return o; }
void main(){ vec2 p = v * res; float sh; vec2 w = waves(p, sh); vec3 c = far(p + w * 3.) + sh * .035;
  for (int i = 0; i < ${WALL_PANES}; i++) { if (float(i) >= count) break; vec4 b = box[i]; vec2 m = p - (b.xy + b.zw * .5); vec2 hs = b.zw * .5; float r = rad[i];
    vec2 far_ = abs(m) - hs; if (far_.x > 26. || far_.y > 30.) continue;
    vec2 q = abs(m) - hs + r; float d = min(max(q.x, q.y), 0.) + length(max(q, 0.)) - r;
    if (r > 0.) { vec2 qs = abs(m - vec2(0., 7.)) - hs + r; float ds = min(max(qs.x, qs.y), 0.) + length(max(qs, 0.)) - r; c *= 1. - .20 * exp(-max(ds, 0.) * .11) * step(0., d); }
    if (d > .6) continue;
    vec2 n_ = (q.x > 0. && q.y > 0.) ? normalize(q) : (q.x > q.y ? vec2(1., 0.) : vec2(0., 1.)); n_ *= vec2(m.x < 0. ? -1. : 1., m.y < 0. ? -1. : 1.);
    float in_ = -d, band = min(30., min(hs.x, hs.y) * .72), k = 1. - clamp(in_ / band, 0., 1.); float bend = k * k * k;
    vec2 at = p - n_ * bend * band * 1.5 + w * 11.;
    vec3 g = vec3(near(at - n_ * bend * 5.).r, near(at).g, near(at + n_ * bend * 5.).b);
    g = mix(g, tint, fill * (1. - .45 * bend)); float up = dot(n_, vec2(-.42, -.91));
    float rim = smoothstep(1.9, .3, in_); g += rim * (.10 + .42 * pow(abs(up), 2.2)) * lift; g += bend * (.10 * max(up, 0.) + .055 * max(-up, 0.)) * lift; g += sh * .17 * lift;
    c = mix(c, g, clamp(.5 - d, 0., 1.)); }
  gl_FragColor = vec4(c, 1.); }`;

  function wallOpen() {
    if (wall.gl) return true;
    if (wall.broken) return false;
    const canvas = el('canvas');
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) { wall.broken = true; return false; }
    const program = (frag) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, WALL_VERT], [gl.FRAGMENT_SHADER, frag]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
        gl.attachShader(p, s); gl.deleteShader(s); // goes with the program
      }
      gl.bindAttribLocation(p, 0, 'a');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'program');
      const at = {};
      return { p, u: (name) => (name in at ? at[name] : (at[name] = gl.getUniformLocation(p, name))) };
    };
    try {
      Object.assign(wall, { paper: program(WALL_PAPER), blur: program(WALL_BLUR), screen: program(WALL_SCREEN) });
    } catch (e) {
      console.warn('wall', e); // the graphics driver will not have it: Water is drawn as Glass
      wall.broken = true;
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return false;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    wall.gl = gl; wall.canvas = canvas; wall.tex = {}; wall.scale = 1; wall.slow = 0;
    // the graphics card was reset or taken away: plain Glass until it is back
    canvas.addEventListener('webglcontextlost', (e) => { if (wall.gl !== gl) return; e.preventDefault(); wall.gl = null; document.body.classList.remove('wall-gl'); });
    canvas.addEventListener('webglcontextrestored', () => { if (wall.canvas !== canvas) return; wallClose(); lookApply(); });
    wall.box.replaceChildren(canvas);
    wall.watch = new ResizeObserver(() => wallLater(true));
    wall.watch.observe(wall.box);
    return true;
  }
  function wallClose() {
    cancelAnimationFrame(wall.raf); clearTimeout(wall.timer); clearTimeout(wall.settle); clearInterval(wall.day);
    if (wall.watch) wall.watch.disconnect();
    const gl = wall.gl;
    Object.assign(wall, { gl: null, raf: 0, timer: 0, settle: 0, day: 0, watch: null, ripples: [], pic: null, tex: null, paper: null, blur: null, screen: null });
    if (gl) { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); } // frees its memory now, not at some later clean-up
    if (wall.canvas) { wall.canvas.remove(); wall.canvas = null; }
  }
  // a texture that can be drawn into, made again when its size changes
  function wallTarget(name, w, h) {
    const gl = wall.gl, was = wall.tex[name];
    if (was && was.w === w && was.h === h) return was;
    if (was) { gl.deleteTexture(was.tex); gl.deleteFramebuffer(was.fb); }
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return (wall.tex[name] = { tex, fb, w, h });
  }
  // "#rrggbb" or "rgb(…)" as three numbers from 0 to 1
  function wallRgb(text) {
    const m = /^#([0-9a-f]{6})$/i.exec(String(text).trim());
    if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
    const n = String(text).match(/[\d.]+/g);
    return n && n.length >= 3 ? n.slice(0, 3).map((x) => Number(x) / 255) : [0, 0, 0];
  }
  const wallVar = (name) => wallRgb(getComputedStyle(document.body).getPropertyValue(name));

  // Your own picture as a texture, cut to the window's shape. Read through the media scheme, which
  // allows it; if it cannot be read, the CSS picture behind the canvas is used instead.
  async function wallPicture(file, asp) {
    const key = `${file}|${asp.toFixed(3)}`;
    if (wall.pic && wall.pic.key === key) return;
    wall.pic = { key, ready: false };
    const gl = wall.gl, mine = wall.pic;
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = api.mediaUrl(file);
      await img.decode();
      if (wall.gl !== gl || wall.pic !== mine) return; // closed, or another picture chosen, meanwhile
      const c = document.createElement('canvas');
      c.width = Math.min(WALL_PIC_W, Math.round(img.naturalHeight * asp), img.naturalWidth) || 1;
      c.height = Math.max(1, Math.round(c.width / asp));
      const k = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
      c.getContext('2d').drawImage(img, (c.width - img.naturalWidth * k) / 2, (c.height - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
      const t = wallTarget('pic', c.width, c.height);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      c.width = c.height = 0;
      mine.ready = true;
      wallLater(true);
    } catch (e) {
      console.warn('wall picture', e);
      if (wall.gl === gl) { wallClose(); document.body.classList.remove('wall-gl'); }
    }
  }

  // ----- drawing -----
  function wallLater(fresh) {
    if (fresh === true) wall.fresh = true;
    if (wall.gl && !wall.raf) wall.raf = requestAnimationFrame(wallDraw);
  }
  function wallPaper(w, h) {
    const gl = wall.gl, bg = wallBg(), asp = w / h, live = bg.kind === 'live';
    if (bg.kind === 'image') { wallPicture(bg.file, asp); if (!wall.pic || !wall.pic.ready) return false; }
    const wide = Math.max(64, Math.min(w * (window.devicePixelRatio || 1) * wall.scale, live ? (bg.live === 'stars' ? WALL_STARS_W : WALL_LIVE_W) : bg.kind === 'image' ? WALL_PIC_W : WALL_LIVE_W));
    const to = wallTarget('sharp', Math.round(wide), Math.max(1, Math.round(wide / asp)));
    const { p, u } = wall.paper;
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb);
    gl.viewport(0, 0, to.w, to.h);
    const hour = Wall.hourOf(new Date(), bg.day);
    const cols = live ? Wall.colours(bg.live, hour).map((c) => c.map((x) => x / 255)) : [bg.kind === 'gradient' ? wallRgb(bg.a) : wallVar('--accent'), wallRgb(bg.b), [0, 0, 0], [0, 0, 0]];
    cols.forEach((c, i) => gl.uniform3f(u(`c${i}`), ...c));
    gl.uniform3f(u('bg'), ...wallVar('--bg'));
    gl.uniform1f(u('kind'), live ? 3 + Wall.LIVE.findIndex(([k]) => k === bg.live) : bg.kind === 'image' ? 2 : bg.kind === 'gradient' ? 1 : 0);
    gl.uniform1f(u('t'), wall.time);
    gl.uniform1f(u('asp'), asp);
    gl.uniform1f(u('angle'), bg.angle * Math.PI / 180);
    // a living wallpaper is made of deep colours: the light theme needs more of its own light over them
    gl.uniform1f(u('dim'), bg.kind === 'default' ? 0 : Math.min(0.85, bg.dim / 100 + (live && document.body.classList.contains('light') ? 0.32 : 0)));
    gl.uniform1f(u('night'), live ? Wall.night(hour) : 0);
    gl.activeTexture(gl.TEXTURE0);
    if (bg.kind === 'image') gl.bindTexture(gl.TEXTURE_2D, wall.tex.pic.tex); else gl.bindTexture(gl.TEXTURE_2D, null);
    gl.uniform1i(u('pic'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }
  function wallSoften(w, h) {
    const gl = wall.gl, sw = Math.max(16, Math.round(w / WALL_SOFT)), sh = Math.max(16, Math.round(h / WALL_SOFT));
    const a = wallTarget('soft', sw, sh), b = wallTarget('soft2', sw, sh);
    const { p, u } = wall.blur;
    gl.useProgram(p);
    gl.uniform1i(u('src'), 0);
    gl.viewport(0, 0, sw, sh);
    const pass = (from, to, x, y) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.bindTexture(gl.TEXTURE_2D, from.tex); gl.uniform2f(u('step_'), x / sw, y / sh); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    pass(wall.tex.sharp, b, 1, 0); pass(b, a, 0, 1); pass(a, b, 1.6, 0); pass(b, a, 0, 1.6);
  }
  // the panes on the screen now, in the page's pixels: [x, y, w, h, corner]
  function wallPanes() {
    if (lookNow() !== 'water') return [];
    const H = window.innerHeight, out = [];
    for (const n of document.querySelectorAll(WALL_SURFACES)) {
      const r = n.getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || r.bottom < -20 || r.top > H + 20) continue;
      const corner = Math.min(parseFloat(getComputedStyle(n).borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
      // the bar at the top runs off the window on three sides, so only its lower edge is a rim
      out.push(n.classList.contains('titlebar') ? [r.left - 40, r.top - 40, r.width + 80, r.height + 40, 0] : [r.left, r.top, r.width, r.height, corner]);
      if (out.length === WALL_PANES) break;
    }
    return out;
  }
  function wallDraw(now) {
    wall.raf = 0;
    const gl = wall.gl;
    if (!gl || !wall.box || !wall.box.isConnected) return;
    const w = window.innerWidth, h = window.innerHeight;
    if (!w || !h) return;
    wallPace(now);
    if (wall.fresh) { if (!wallPaper(w, h)) return; wallSoften(w, h); wall.fresh = false; }
    const dpr = Math.min(2, window.devicePixelRatio || 1) * wall.scale;
    const cw = Math.max(1, Math.round(w * dpr)), ch = Math.max(1, Math.round(h * dpr));
    if (wall.canvas.width !== cw || wall.canvas.height !== ch) { wall.canvas.width = cw; wall.canvas.height = ch; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
    const { p, u } = wall.screen;
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, wall.tex.soft.tex); gl.uniform1i(u('soft'), 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, wall.tex.sharp.tex); gl.uniform1i(u('sharp'), 0);
    gl.uniform2f(u('res'), w, h);
    const panes = wallPanes(), box = new Float32Array(WALL_PANES * 4), rad = new Float32Array(WALL_PANES);
    panes.forEach((b, i) => { box.set(b.slice(0, 4), i * 4); rad[i] = b[4]; });
    gl.uniform4fv(u('box[0]'), box); gl.uniform1fv(u('rad[0]'), rad); gl.uniform1f(u('count'), panes.length);
    const light = document.body.classList.contains('light'), c = lookClear();
    gl.uniform3f(u('tint'), ...wallVar('--panel'));
    gl.uniform1f(u('fill'), { clear: 0.30, balanced: 0.46, frosted: 0.64 }[c] + (light ? 0.08 : 0));
    gl.uniform1f(u('clear_'), { clear: 0.55, balanced: 0.12, frosted: 0 }[c]);
    gl.uniform1f(u('lift'), light ? 1.5 : 1);
    wall.ripples = wall.ripples.filter((r) => (now - r.at) / 1000 < RIPPLE_S);
    const rip = new Float32Array(WALL_RIPPLES * 4);
    wall.ripples.forEach((r, i) => rip.set([r.x, r.y, Math.max(0, (now - r.at) / 1000), r.s], i * 4));
    gl.uniform4fv(u('rip[0]'), rip);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    wall.draws++;
    wall.panes = panes.length;
    if (wall.ripples.length) wallLater();
  }
  // On a computer without a real graphics card every pixel costs: fewer of them, before it is felt
  function wallPace(now) {
    const gap = now - wall.prev;
    wall.prev = now;
    if (!wall.ripples.length || gap > 500 || wall.scale <= 0.4) { wall.slow = 0; return; }
    wall.slow = gap > WALL_SLOW_MS ? wall.slow + 1 : Math.max(0, wall.slow - 1);
    if (wall.slow > 12) { wall.slow = 0; wall.scale = wall.scale > 0.7 ? 0.7 : 0.4; wall.fresh = true; }
  }
  // the living wallpaper's clock: only on the Desktop, in front, and with motion allowed
  const wallMoves = () => !!wall.gl && wallBg().kind === 'live' && state.mode === 'desktop' && !document.hidden && !wall.blurred && !calmMotion() && !document.querySelector('.mc, .agenda-full, .lock-screen');
  function wallRun() {
    clearInterval(wall.day);
    wall.day = wallBg().kind === 'live' ? setInterval(() => wallLater(true), WALL_DAY_MS) : 0; // the light of the day moves on even when nothing else does
    if (wall.timer || !wallMoves()) return;
    wall.last = performance.now();
    const step = () => {
      wall.timer = 0;
      if (!wallMoves()) return;
      const now = performance.now();
      wall.time += Math.min(0.25, (now - wall.last) / 1000);
      wall.last = now;
      wallLater(true);
      wall.timer = setTimeout(step, WALL_LIVE_MS);
    };
    wall.timer = setTimeout(step, WALL_LIVE_MS);
  }

  // ----- ripples -----
  function rippleAt(x, y, s) {
    if (!wall.gl || lookNow() !== 'water' || calmMotion()) return false;
    if (wall.ripples.length >= WALL_RIPPLES) wall.ripples.shift();
    wall.ripples.push({ x, y, s, at: performance.now() });
    wallLater();
    return true;
  }
  // On a dialog or a menu, which lie over the page and not over the background, a ring is drawn
  // instead. One element, used again.
  let ringEl = null;
  function rippleRing(x, y) {
    if (!ringEl) { ringEl = el('span', 'w-ring'); ringEl.setAttribute('aria-hidden', 'true'); document.body.append(ringEl); }
    ringEl.style.left = `${x}px`; ringEl.style.top = `${y}px`;
    ringEl.classList.remove('go'); void ringEl.offsetWidth; ringEl.classList.add('go');
  }
  function wireLooks() {
    document.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || lookNow() !== 'water' || calmMotion() || !(e.target instanceof Element)) return;
      if (e.target.closest('.modal, .ctx-menu, .music-pop, #split-pop, #cc-pop, .pal-box, .widgets, .dock-bar, .fan, .ql')) return rippleRing(e.clientX, e.clientY);
      if (e.target.closest(WALL_SURFACES) || (state.mode === 'desktop' && e.target.closest('#view'))) rippleAt(e.clientX, e.clientY, 1);
    }, { passive: true, capture: true });
    document.addEventListener('pointermove', (e) => {
      if (!wall.gl || e.pointerType === 'touch' || lookNow() !== 'water' || !(e.target instanceof Element) || !e.target.closest(WALL_SURFACES)) return;
      const now = performance.now(), a = wall.at;
      if (a && (now - a.t < RIPPLE_STEP_MS || Math.hypot(e.clientX - a.x, e.clientY - a.y) < RIPPLE_STEP_PX)) return;
      wall.at = { x: e.clientX, y: e.clientY, t: now };
      rippleAt(e.clientX, e.clientY, 0.38);
    }, { passive: true });
    // what the panes lie on moves with them
    document.addEventListener('scroll', (e) => { if (wall.gl && state.mode === 'desktop' && e.target instanceof Element && e.target.classList.contains('dt-wrap')) wallLater(); }, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { wallLater(true); wallRun(); } });
    window.addEventListener('blur', () => { wall.blurred = true; });
    window.addEventListener('focus', () => { wall.blurred = false; wallRun(); });
  }

  // ----- the choice in Settings: three small pictures -----
  function lookPicker() {
    const box = el('div', 'look-pick');
    box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', 'Look');
    for (const [id, label] of LOOKS) {
      const on = lookSet() === id;
      const b = el('button', `look-opt${on ? ' on' : ''}`);
      b.type = 'button'; b.dataset.look = id;
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
      const pic = el('span', `look-pic lp-${id}`); pic.setAttribute('aria-hidden', 'true');
      pic.append(el('i', 'lp-bar'), el('i', 'lp-card'), el('i', 'lp-card two'), el('i', 'lp-dock'));
      b.append(pic, el('span', 'look-name', label));
      b.onclick = () => { setPref('look', id); const again = document.querySelector(`.look-opt[data-look="${id}"]`); if (again) again.focus(); };
      b.onkeydown = (e) => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        const i = LOOKS.findIndex(([k]) => k === id), next = LOOKS[(i + d + LOOKS.length) % LOOKS.length][0];
        box.querySelector(`[data-look="${next}"]`).click();
      };
      box.append(b);
    }
    return box;
  }
  window.heliumDiagnostics.wall = () => ({ look: lookNow(), on: !!wall.box, gl: !!wall.gl, broken: wall.broken, draws: wall.draws, panes: wall.panes || 0, ripples: wall.ripples.length, moving: !!wall.timer, time: wall.time, scale: wall.scale, waiting: !!wall.raf, kind: wallBg().kind });
  // the colour on the screen at a point, for the in-app test: drawn and read in one go
  window.heliumDiagnostics.wallPixel = (x, y) => { if (!wall.gl) return null; cancelAnimationFrame(wall.raf); wallDraw(performance.now()); const gl = wall.gl, k = wall.canvas.width / window.innerWidth, out = new Uint8Array(4); gl.readPixels(Math.round(x * k), wall.canvas.height - 1 - Math.round(y * k), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out); return [...out]; };
  window.heliumDiagnostics.wallFocus = (on) => { wall.blurred = !on; if (on) wallRun(); };
