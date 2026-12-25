  // ---------- looks (3.3.2): Current, Glass, Water, and what is drawn behind the page ----------
  // Settings › Appearance › Look. Helium (kept as 'current'): the app's own flat panels. Glass: frosted sheets with the background showing through, and
  // controls as on a Mac. Water: clear droplets that bend the background at their edges, and
  // controls as on an iPhone. Since 3.4 both reach every section, and the controls differ too
  // (web/looks.css); the words of a document, code and PDFs lie on a nearly solid sheet.
  //
  // The background is one element behind the whole page (#wall), and the panes on it are drawn with
  // WebGL: the wallpaper into a small texture, a blurred copy of it, then each pane from the two.
  // Two canvases (3.4.1), so that a pane never comes apart from the words on it:
  //   back   in #wall: the wallpaper, and the panes that stay where they are (bars, the sheet)
  //   cards  inside the scrolled Desktop, a little taller than the window: the Desktop's panes. The
  //          browser scrolls it with the words, without waiting for a script; what is seen through
  //          a pane follows a frame later, which cannot be noticed.
  // Glass takes only the soft picture from here (its colour and rim are CSS), which costs far less
  // than a blur of its own under every card, done again for every frame. Without WebGL both looks
  // are plain CSS (docs/ARCHITECTURE.md, "Looks and the wall").
  //
  // Ownership: `wall` holds the two layers, one animation frame and one timer at most. wallClose()
  // lets all of them go; nothing runs while the window is minimised.
  const LOOKS = [['current', 'Helium'], ['glass', 'Glass'], ['water', 'Water']];
  const LOOK_CLEAR = [['clear', 'Clear'], ['balanced', 'Balanced'], ['frosted', 'Frosted']];
  // how a moving background is drawn: [ms between drawings, share of the screen's pixels]. It starts
  // at the first and goes down a step when the computer cannot keep up. Never far down: it should
  // stay sharp (3.4.0 went to 0.4 on every computer, by mistake). Drawings are counted in the
  // screen's own frames (3.6): a timer of 33 ms fell now two, now three frames apart, and looked it
  const WALL_STEPS = [[1000 / 60, 1], [1000 / 30, 1], [50, 1], [50, 0.75]];
  const WALL_NO_CARD = [120, 0.5]; // the "graphics card" is the processor
  const WALL_AGAIN_MS = 60 * 1000; // a step up is tried again after this, then after twice as long…
  const WALL_ELSEWHERE_MS = 1000 / 30; // outside the Desktop fewer drawings do
  const WALL_BEHIND_MS = 50; // …and fewer still behind another program's window
  const WALL_SHARE = 0.4; // of the time between two drawings, what the graphics card may work on one: the rest is for the page
  const WALL_LOOK_MS = 250; // where the panes are is asked again this often, besides after every change
  // It never waits for what you do. For this long after a scroll or a press its speed is only not
  // judged: a late drawing then says nothing about the computer
  const WALL_BUSY_MS = 160;
  const WALL_PRESS_MS = 450;
  const WALL_FULL_W = 2560; // living wallpapers are drawn at the screen's own size, up to this
  const WALL_BEHIND_W = 480; // what is only seen softly, through a card
  const WALL_PIC_W = 2048; // your own picture, at most this wide on the graphics card
  const WALL_GAS = 0.7; // the night sky's gas has no hard edges, so it is kept a little smaller
  const WALL_SOFT = 6; // the blurred copy is this many times smaller
  const GLASS_BLUR_PX = 48; // the blur behind glass at 100
  const WALL_DAY_MS = 5 * 60 * 1000; // a still picture of a living wallpaper follows the clock this often
  const WALL_PANES = 80; // panes drawn at once; more than a full Desktop has
  const WALL_SPARE = 260; // px of cards drawn above and below what is seen, for a fast scroll
  const WALL_SLOW_MS = 13; // drawings this much later than asked for, for a while: draw less
  const WALL_FIXED = '.sidebar, body.look-glass:not(.fs-hide) > .titlebar, body.sheet > #view';
  const WALL_CARDS = '.hd-card, .hd-find, .hd-act, .web-bar, .pj-strip, .dt-panel';
  const seeThroughMQ = window.matchMedia('(prefers-reduced-transparency: reduce)');
  seeThroughMQ.addEventListener('change', () => lookApply());
  // the look in force: high contrast, and a computer that asks for less transparency, keep Current
  const lookSet = () => (LOOKS.some(([k]) => k === state.settings.look) ? state.settings.look : 'current');
  const lookNow = () => (state.settings.contrast === 'high' || seeThroughMQ.matches ? 'current' : lookSet());
  const lookClear = () => (LOOK_CLEAR.some(([k]) => k === state.settings.lookClear) ? state.settings.lookClear : 'balanced');
  const wall = { box: null, hold: null, back: null, cards: null, gl: null, raf: 0, timer: 0, day: 0, time: 40, last: 0, scale: 1, slow: 0, prev: 0, frame: 0, hz: 1000 / 60, skip: 0, measured: 0, every: 1000 / 60, due: 1000 / 60, level: 0, since: 0, again: WALL_AGAIN_MS, noCard: false, media: null, parked: 0, draws: 0, broken: false, watch: null, settle: 0, blurred: false, busy: 0, follow: 0, lay: true, fixed: [], move: null };

  function lookApply() {
    const look = lookNow(), b = document.body.classList;
    b.toggle('look-g', look !== 'current');
    b.toggle('look-glass', look === 'glass');
    b.toggle('look-water', look === 'water');
    for (const [k] of LOOK_CLEAR) b.toggle(`look-${k}`, look !== 'current' && lookClear() === k);
    const glass = wallGlass();
    if (glass.px === null) document.body.style.removeProperty('--g-blur'); else document.body.style.setProperty('--g-blur', `${glass.px.toFixed(1)}px`);
    wallApply();
  }
  // How soft what lies behind glass is: as How clear has it, or your own amount (0: not at all).
  // `clear`: how much of the sharp picture is in it; `k`: how wide the blur of the rest is
  function wallGlass() {
    const own = state.settings.glassBlur, c = lookClear();
    if (Number.isFinite(own)) { const px = Math.max(0, Math.min(100, own)) / 100 * GLASS_BLUR_PX; return { px, clear: Math.max(0, 1 - px / 10), k: Math.max(0.25, px / 24) }; }
    return lookNow() === 'water' ? { px: null, clear: { clear: 0.55, balanced: 0.12, frosted: 0 }[c], k: 1 } : { px: null, clear: 0, k: { clear: 0.55, balanced: 1, frosted: 1.5 }[c] };
  }
  const wallBg = () => cleanDeskBg(state.settings.deskBg);
  // a part of a split view has a background only while it shows the Desktop
  const wallWanted = () => { const desk = state.mode === 'desktop', bg = wallBg(); return lookNow() !== 'current' ? desk || !PANE : desk && (bg.kind === 'live' || bg.kind === 'video' || (bg.kind === 'image' && bg.blur > 0)); };
  const wallLight = () => document.body.classList.contains('light');
  const wallHour = (bg) => Wall.hourOf(new Date(), bg.day, wallLight());
  function wallApply() {
    const on = wallWanted(), bg = wallBg(), look = lookNow();
    document.body.classList.toggle('wall-on', on);
    // every section but the Desktop lies on one sheet; a part of a split view lies on its window's
    document.body.classList.toggle('sheet', look !== 'current' && state.mode !== 'desktop' && !PANE);
    if (!on) return wallPark();
    clearTimeout(wall.parked); wall.parked = 0;
    if (wall.box && !wall.box.isConnected) { document.body.prepend(wall.box); wall.lay = true; }
    if (!wall.box) { wall.box = el('div'); wall.box.id = 'wall'; wall.box.setAttribute('aria-hidden', 'true'); document.body.prepend(wall.box); }
    // the living ones are drawn, a picture or a video is an element of its own, the rest is CSS
    wall.box.style.background = bg.kind === 'live' ? Wall.css(bg.live, wallHour(bg), wallLight()) : bg.kind === 'gradient' ? deskBgCss(bg) : '';
    wallMedia(bg);
    // a wallpaper without fine detail looks the same blurred: small controls on it need no blur
    document.body.classList.toggle('wall-soft', bg.kind === 'default' || bg.kind === 'gradient');
    // a GIF moves by itself and cannot be read frame by frame: glass over it is plain CSS
    if ((bg.kind === 'live' || (look !== 'current' && !bg.anim)) && wallOpen()) {
      wallHang();
      wallLater(true);
      // sections slide in and cards settle: the panes are measured again when they have
      clearTimeout(wall.settle);
      wall.settle = setTimeout(wallLater, 320);
    } else wallClose();
    wallRun();
    document.body.classList.toggle('wall-gl', !!wall.gl && look !== 'current');
  }
  // Your own picture or video, as an element behind everything: the browser shows it at its own
  // quality and plays a video without a script. The veil on it is Soften.
  function wallMedia(bg) {
    const want = (bg.kind === 'image' || bg.kind === 'video') && api && api.mediaUrl && api.mediaUrl(bg.file) ? `${bg.kind}|${bg.file}` : '';
    if (wall.media && wall.media.key !== want) wallUnmedia();
    if (!want) return;
    if (!wall.media) {
      const node = el(bg.kind === 'video' ? 'video' : 'div', 'wall-media'), veil = el('div', 'wall-veil'), url = api.mediaUrl(bg.file);
      if (bg.kind === 'video') {
        node.crossOrigin = 'anonymous'; node.muted = true; node.loop = true; node.playsInline = true; node.preload = 'auto'; node.disablePictureInPicture = true;
        node.onloadeddata = () => { wallLater(true); wallRun(); };
        node.src = url;
      } else node.style.backgroundImage = `url("${url.replace(/["\\\n]/g, '')}")`;
      wall.media = { key: want, node, veil };
      wall.box.prepend(node, veil);
    }
    const { node, veil } = wall.media;
    node.style.filter = bg.blur ? `blur(${bg.blur}px)` : '';
    // larger than the window, so that its soft edge is outside
    node.style.left = node.style.top = `${-2 * bg.blur}px`; node.style.width = node.style.height = `calc(100% + ${4 * bg.blur}px)`;
    veil.style.opacity = String(wallDim(bg));
  }
  function wallUnmedia() {
    const m = wall.media;
    if (!m) return;
    wall.media = null;
    if (m.key.startsWith('video')) { m.node.onloadeddata = null; m.node.pause(); m.node.removeAttribute('src'); m.node.load(); } // lets go of the file and the decoder
    m.node.remove(); m.veil.remove();
  }
  // a veil of the page's own colour. Over the light theme half of it does as much
  const wallDim = (bg) => bg.dim / 100 * (wallLight() ? 0.5 : 1);
  // In the Helium look only the Desktop has a wallpaper. Another section takes it off the page but
  // keeps it for a while: making it ready again each time would be felt.
  const WALL_KEEP_MS = 60 * 1000;
  function wallPark() {
    if (!wall.gl || lookNow() !== 'current' || wallBg().kind !== 'live') return wallStop();
    cancelAnimationFrame(wall.timer); wall.timer = 0; clearInterval(wall.day); clearTimeout(wall.settle); cancelAnimationFrame(wall.raf); wall.raf = 0;
    wall.box.remove();
    clearTimeout(wall.parked);
    wall.parked = setTimeout(wallStop, WALL_KEEP_MS);
    document.body.classList.remove('wall-gl', 'wall-soft');
  }
  function wallStop() {
    clearTimeout(wall.parked); wall.parked = 0;
    wallClose(); wallUnmedia();
    if (wall.box) { wall.box.remove(); wall.box = null; }
    document.body.classList.remove('wall-gl', 'wall-soft');
  }

  // ----- the canvases -----
  const WALL_VERT = 'attribute vec2 a; varying vec2 v; void main(){ v = vec2(a.x, 1. - a.y); gl_Position = vec4(a * 2. - 1., 0., 1.); }';
  // The wallpapers, at the screen's own resolution. v runs from the top left (0, 0) to the bottom
  // right (1, 1); `px` is the height of one pixel, so edges and stars are sharp at any size.
  // Only what moves is worked out for every drawing (WALL_PAPER). What stands still (the Milky Way,
  // clouds, hills, the sea floor, the stars behind the aurora) is drawn once into `base` (WALL_BASE), and what
  // depends only on how far to the right a point is (the aurora's folds) once for each column into
  // `rows` (WALL_ROWS). That is what lets it be this fine and still cost little.
  // tn is noise read from a small texture (one look-up instead of four sums).
  const WALL_HEAD = `precision highp float; varying vec2 v;
uniform float kind, t, asp, night, px, day; uniform vec3 c0, c1, c2, c3; uniform sampler2D noise;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// 1 near its middle in a cell, 0 from the cell's nearest side on: a glow fades out before it is cut off there
float inside(vec2 at, float d){ vec2 m = min(at, 1. - at); float r = min(m.x, m.y); return smoothstep(r, r * .30, d); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return texture2D(noise, (i + f + .5) / 256.).r; }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * tn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float big(vec2 p){ return .62 * n(p) + .26 * n(p * 2.1 + 9.) + .12 * tn(p * 4.3 + 3.); }
float glow(vec2 at, vec2 r, float end){ return clamp(1. - length((v - at) / r) / end, 0., 1.); }
// one sheet of stars: a star is a point of light a pixel or two across, the brightest with a halo
vec3 sheet(vec2 p, float g, float many, float k){ vec2 s = p * g, id = floor(s); float z = h(id + k * 31.7);
  if (z > many) return vec3(0.); float big_ = pow(h(id + k * 5.3 + 2.), 7.); vec2 at = vec2(h(id + 3.1 + k), h(id + 7.7 + k)) * .7 + .15; float d = length(fract(s) - at), in_ = inside(at, d); d /= g * px;
  if (d > 24.) return vec3(0.); float size = .62 + 1.15 * big_, light = (.22 + .95 * big_) * (.86 + .14 * sin(t * (.7 + 2.3 * h(id + 9.)) + z * 400.));
  return mix(vec3(.72, .83, 1.), vec3(1., .90, .76), h(id + 11.3)) * light * in_ * (exp(-d * d / (size * size)) + big_ * .16 * exp(-d / 3.6)); }
// Snowfall: where the hut stands (its middle, on the ground), and how large it is
const float HUT = .070; vec2 hut(){ return vec2(.665 * asp, .800); }
// the lake (kind 11): where its water begins
const float LAKE = .655;
vec3 sky(vec2 p, float extra){ return sheet(p, 9., .55, 1.) + sheet(p, 19., .34 + extra * .3, 2.) + sheet(p, 37., .24 + extra * .5, 3.) + sheet(p, 71., .10 + extra * .55, 4.) * .8; }
`;
  const WALL_BASE = `${WALL_HEAD}
// hills against the sky: the further, the paler. a: how much sky there is
float ridge(float x, float k){ return .55 * n(vec2(x * 1.7 + k * 13., k)) + .28 * n(vec2(x * 4.1 + k * 7., k + 3.)) + .12 * tn(vec2(x * 11. + k, k + 5.)) + .05 * tn(vec2(x * 37., k + 9.)); }
vec4 hills(vec4 c, float x, vec3 near_, vec3 far_, float at, float tall){ for (int i = 0; i < 3; i++) { float k = float(i), y = at + .055 * k - tall * (1. - .25 * k) * ridge(x * (1. - .18 * k), k + 1.);
    c = mix(c, vec4(mix(far_, near_, (k + 1.) / 3.), 0.), smoothstep(-px, px, v.y - y)); } return c; }
vec4 aurora(){ float x = v.x * asp; vec3 c = mix(c0, c1, smoothstep(.05, .95, v.y)) + sky(vec2(x, v.y), 0.) * night * smoothstep(.95, .35, v.y);
  return hills(vec4(c, 1.), x, day > .5 ? mix(c0, vec3(.10, .30, .42), .45) : c0 * .42, day > .5 ? mix(c1, c0, .55) : mix(c0, c1, .55) * .85, .985, .22); }
// the water itself, a reef in the distance and the sea floor. a: how far off a thing is (1: open water)
vec4 sea(){ float x = v.x * asp; vec3 c = mix(c0, c1, smoothstep(-.05, .95, v.y)); c = mix(c, c2, (day > .5 ? .46 : .26) * exp(-v.y * 4.2)); c += c2 * (day > .5 ? .0 : .10) * exp(-v.y * 3.6) * (1. - .55 * abs(v.x - .42)); c = mix(c, c1, .22 * fbm(vec2(x * 1.4, v.y * 2.2 + 4.)) * v.y); float open_ = 1.;
  for (int i = 0; i < 3; i++) { float k = float(i), y = .84 + .065 * k - (.21 - .055 * k) * (.6 * n(vec2(x * (1.25 + .4 * k) + k * 11.3, k + 2.)) + .26 * n(vec2(x * 4.7 + k * 5., k + 8.)) + .14 * tn(vec2(x * 13. + k * 3., k)));
    float up = v.y - y, in_ = smoothstep(-px, px, up); vec3 rock = mix(mix(c0, c1, .75), day > .5 ? mix(c0, vec3(.12, .34, .46), .55) : c1 * .40, (k + 1.) / 3.2); rock += c2 * (day > .5 ? .16 : .07 + .10 * (1. - night)) * smoothstep(.05, .0, up) * (.4 + .9 * tn(vec2(x * 31., v.y * 47. + k * 9.)));
    rock *= .90 + .20 * fbm(vec2(x * 9. + k * 4., v.y * 16.)); c = mix(c, rock, in_); open_ = mix(open_, .62 - .30 * k, in_); }
  return vec4(c, open_); }
vec4 tide(){ float x = v.x * asp; vec3 c = mix(c0, c1, smoothstep(0., .60, v.y)); float far = length(vec2(x, v.y) - vec2(.72 * asp, .34));
  c += sky(vec2(x, v.y), 0.) * night * smoothstep(.5, .1, v.y); c = mix(c, mix(c3, vec3(1.), .35), .92 * smoothstep(px, -px, far - .052)); c += c3 * (.30 * exp(-far * 5.2) + .22 * exp(-far * 22.)) * (day > .5 ? .5 : 1.);
  return vec4(mix(c, mix(c1, c3, .5), smoothstep(.52, .78, fbm(vec2(x * 1.6, v.y * 7. + 3.))) * .42 * smoothstep(.56, .20, v.y)), 1.); }
// the light theme's: morning above the clouds. The sun, thin high clouds, and peaks far off
vec4 morning(){ float x = v.x * asp; vec3 rose = mix(mix(c0, c1, .5), vec3(1., .86, .93), .78), c = mix(mix(c0, rose, smoothstep(.0, .40, v.y)), c1, smoothstep(.30, .56, v.y)); float far = length(vec2(x, v.y) - vec2(.66 * asp, .43));
  c = mix(c, vec3(1., .86, .62), .75 * exp(-far * 3.4)); c = mix(c, vec3(1., .97, .88), .80 * exp(-far * 13.)); c = mix(c, vec3(1., .99, .94), smoothstep(px, -px, far - .040));
  float high = fbm(vec2(x * 1.3 + v.y * 1.1, v.y * 8.5 + 2.)) * .62 + fbm(vec2(x * 5.5, v.y * 27.)) * .38; c = mix(c, mix(c3, vec3(1.), .5), smoothstep(.47, .72, high) * .58 * smoothstep(.44, .12, v.y));
  for (int i = 0; i < 2; i++) { float k = float(i), a = 1. - abs(2. * n(vec2(x * (1.9 + .8 * k) + k * 9.3 + .4, 7. + k)) - 1.), b = 1. - abs(2. * n(vec2(x * (5.3 + k) + k * 3., 3. + k)) - 1.);
    float up = v.y - (.655 + .02 * k - (.155 - .055 * k) * a * a - .036 * b * a - .012 * tn(vec2(x * 29., k + 4.)) - .005 * tn(vec2(x * 83., k + 6.))); float snow = smoothstep(.030, .012, up + .030 * (tn(vec2(x * 24., v.y * 70. + k * 8.)) - .5));
    vec3 rock = mix(mix(c0, c2, .62), c1, .50 - .20 * k); rock = mix(rock, vec3(1., .96, .95), snow * .72); c = mix(c, mix(rock, c1, smoothstep(.02, .13, up) * .6), smoothstep(-px, px, up)); }
  return vec4(c, 1.); }
// the gas is not here: it moves (WALL_ROWS). a: how much sky there is
vec4 stars(){ if (day > .5) return morning(); vec2 p = vec2(v.x * asp, v.y); return hills(vec4(mix(c0, c1, pow(v.y, 1.7)), 1.), p.x, c0 * .32, mix(c0, c1, .5) * .62, 1.0, .19); }
// a clear sky without a galaxy: only the smallest stars are drawn here, the others twinkle
vec4 twinkle(){ vec2 p = vec2(v.x * asp, v.y); vec3 c = mix(mix(c0, c2, smoothstep(.10, .70, v.y)), c1, smoothstep(.50, 1., v.y)); float air = fbm(p * vec2(.9, 1.6) + 11.);
  c = mix(c, c3, .34 * smoothstep(.40, .75, air) * smoothstep(.95, .35, v.y)); float up = smoothstep(day > .5 ? .74 : .98, .30, v.y);
  c += (sheet(p, 61., .30, 4.) * .55 + sheet(p, 97., .34, 5.) * .36) * up; return hills(vec4(c, up), p.x + 3.7, day > .5 ? mix(c0, vec3(.16, .14, .38), .4) : c0 * .30, day > .5 ? mix(c1, c0, .48) : mix(c0, c1, .5) * .60, 1.0, .19); }
// heaped clouds: lit from the lamp's side, flat and grey below. returns light and how thick
vec2 heap(vec2 p, vec2 lamp){ vec2 q = p * vec2(2.3, 4.4) + 3.; float d = fbm(q + .55 * fbm(q * 2.3)), e = fbm(q + normalize(lamp - p) * vec2(.11, .21) + .55 * fbm(q * 2.3)); return vec2(clamp(.62 + (d - e) * 3.4, 0., 1.), smoothstep(.50, .72, d)); }
// a wood's edge: round crowns side by side, each lit from above. x: how far below the top, y: light
vec2 crowns(vec2 p, float w, float k){ vec2 best = vec2(-1., 0.); float c = floor(p.x / w);
  for (int j = -2; j <= 2; j++) { float id = c + float(j), r = w * (.62 + .62 * h(vec2(id, k))), top = w * 1.3 * h(vec2(id, k + 4.)); vec2 e = vec2(p.x - (id + .5 + .5 * (h(vec2(id, k + 8.)) - .5)) * w, p.y + top); e += r * .20 * (vec2(tn(p * 5.2 / w + id), tn(p * 5.2 / w + id + 40.)) - .5) + r * .12 * (tn(p * 13. / w + id * 3.) - .5);
    float in_ = e.y > 0. ? r - abs(e.x) : r - length(e); if (in_ > best.x) best = vec2(in_, clamp(.5 - .62 * e.y / r - .16 * e.x / r, 0., 1.)); } return best; }
// a meadow: moon (by day the sun), clouds, far woods, and the ground the grass stands on
vec4 meadow(){ vec2 p = vec2(v.x * asp, v.y); float low = smoothstep(.02, .62, v.y), light = max(day, 1. - night); vec3 c = mix(c0, c1, pow(low, 1.35)); vec2 at = vec2(.73 * asp, day > .5 ? .20 : mix(.30, .19, night)); float far = length(p - at); vec3 lamp = mix(c3, vec3(.90, .94, 1.), night);
  c += (sky(p, .3) * .9) * night * smoothstep(.52, .12, v.y); c = mix(c, lamp, (day > .5 ? .50 : .42) * exp(-far * (3.4 + 2.8 * night))); c = mix(c, lamp, .55 * exp(-far * 13.));
  float edge = mix(.036, .034, night), disc = smoothstep(px * 1.5, -px * 1.5, far - edge), marks = night * (.05 + .17 * smoothstep(.30, .72, fbm((p - at) * 78. + 3.))); c = mix(c, vec3(1., .985, .92), light * .9 * exp(-max(far - edge, 0.) * 46.)); c = mix(c, mix(vec3(1., .995, .96), vec3(.96, .98, 1.) * (1. - marks), night), disc);
  vec2 cloud = heap(p, at); float cover = cloud.y * smoothstep(.62, .38, v.y) * smoothstep(-.10, .10, v.y); vec3 white = mix(mix(c1, vec3(1.), .55 + .4 * day), mix(c0, c1, .55), night), grey = mix(mix(c0, c1, .62), mix(c0, c1, .30), night); vec3 lit = mix(grey, white + lamp * .22 * exp(-far * 3.) , cloud.x); c = mix(c, lit, cover * (day > .5 ? .88 : mix(.74, .30, night)));
  float open_ = 1.; float hill = v.y - (.615 - .075 * n(vec2(p.x * 1.15, 3.)) - .018 * n(vec2(p.x * 4.3, 5.))), h_ = smoothstep(-px, px, hill); c = mix(c, mix(mix(c1, c0, .34), mix(c1, lamp, .2), smoothstep(0., .09, hill) * .8), h_); open_ = mix(open_, .6, h_);
  for (int i = 0; i < 2; i++) { float k = float(i), w = .017 + .013 * k; vec2 a = crowns(vec2(p.x + k * 3.7, v.y - (.632 + .030 * k - .030 * n(vec2(p.x * 1.9 + k * 6., 7.)))), w, k + 1.); float in_ = smoothstep(-px, px, a.x);
    vec3 leaf = mix(c2 * mix(.30, .62, light), mix(c2, lamp, .30) * mix(.55, 1.06, light), a.y * a.y); leaf = mix(leaf, mix(c1, lamp, .15), .52 - .24 * k); c = mix(c, leaf, in_); open_ = mix(open_, .5, in_); }
  float in_ = smoothstep(-.003, .008, v.y - (.665 + .020 * n(vec2(p.x * 1.1, 9.)))); vec3 ground = mix(mix(c2, c1, .42), c2 * mix(.34, .62, light), smoothstep(.66, .92, v.y)); float near_ = smoothstep(.66, .84, v.y);
  ground *= .86 + .20 * tn(vec2(p.x * mix(420., 230., near_), v.y * mix(260., 90., near_))) + .16 * fbm(vec2(p.x * 3.1, v.y * 26. + 5.)); ground += lamp * light * .10 * exp(-abs(p.x - at.x) * 1.6) * smoothstep(.80, .67, v.y); return vec4(mix(c, ground, in_), mix(open_, 0., in_)); }
// a fir as in a picture book: five skirts of boughs, one over the other, each with rounded corners, a soft shade on
// the one below and a smooth cap of snow. e: from its foot, up is positive, in tree heights; one: a pixel in them
float soft_(float a, float b, float k){ float q = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, q) - k * q * (1. - q); }
vec4 fir(vec2 e, float k, float one, vec3 deep, vec3 leaf, vec3 shade, vec3 white){ vec4 c = vec4(deep * .8, smoothstep(-one, one, min(.020 - abs(e.x), min(e.y + .02, .14 - e.y)))); float full = .92 + .22 * h(vec2(k, 5.)); if (e.y < -.05 || e.y > 1.03 || abs(e.x) > .34) return vec4(0.);
  for (int i = 0; i < 5; i++) { float q = float(i), foot = .055 + .172 * q, tall = .375 - .032 * q, w = (.250 - .040 * q) * full; vec2 m = vec2(e.x, e.y - foot); float a = m.x / w, u = m.y / tall; if (u < -.35 || u > 1.03 || abs(a) > 1.2) continue;
    float hem = -.034 * a * a + .0065 * sin(a * 8.5 + k * 2.3 + q * 1.9), side = w * (1. - pow(clamp(u, 0., 1.), .88)) - abs(m.x), d = soft_(side, m.y - hem, .020) - .002, in_ = smoothstep(-one, one, d);
    c.rgb *= 1. - .34 * smoothstep(-.050, .002, d) * (1. - in_) * step(.5, q); // its shade on the skirt below
    vec3 bough = mix(deep, leaf, clamp(.18 + .62 * u - .26 * a, 0., 1.)); bough = mix(bough, deep, .35 * smoothstep(.030, .0, m.y - hem));
    float cap = (.31 + .085 * sin(a * 5.2 + q * 2.1 + k) + .05 * sin(a * 11. + k * 3. + q)) * w * (.80 + .55 * u), snow_ = max(smoothstep(one * 1.6, -one * 1.6, side - cap), smoothstep(.70, .76, u + .03 * sin(a * 9. + k))) * smoothstep(.02, .10, u + .035 * sin(a * 7. + q)); vec3 pile = mix(shade, white, clamp(.66 - .52 * a + .18 * u - .35 * smoothstep(cap * .45, cap, side), 0., 1.));
    bough = mix(bough, pile, snow_); c = vec4(mix(mix(bough, c.rgb, c.a), bough, in_), max(c.a, in_)); }
  return c; }
vec4 snow(){ vec2 p = vec2(v.x * asp, v.y); float light = max(day, 1. - night); vec3 c = mix(c0, c1, pow(smoothstep(.0, .66, v.y), 1.25)), lamp = mix(vec3(1., .95, .86), vec3(.72, .82, 1.), night); vec2 at = vec2(.24 * asp, day > .5 ? .22 : .30); float far = length(p - at);
  c += sky(p, .4) * night * smoothstep(.60, .10, v.y); c = mix(c, mix(c3, vec3(1.), .5), light * (.55 * exp(-far * 3.1) + .45 * exp(-far * 11.))); c = mix(c, vec3(1., .99, .95), light * smoothstep(px * 1.5, -px * 1.5, far - .030));
  vec2 cloud = heap(p * vec2(.8, 1.25) + 7., at + 7.); c = mix(c, mix(mix(c0, c1, .6), mix(c1, vec3(1.), .45 * light), cloud.x), cloud.y * smoothstep(.58, .30, v.y) * (day > .5 ? .72 : mix(.55, .26, night)));
  // two ranges, their snow lit from the left, the further paler
  for (int i = 0; i < 2; i++) { float k = float(i), x = p.x * (1.15 + .20 * k) + k * 7.3 + .9, a = 1. - abs(2. * n(vec2(x, 5. + k)) - 1.), b = 1. - abs(2. * n(vec2(x * 3.1 + 2., 9. + k)) - 1.), top = .60 + .035 * k - (.27 - .10 * k) * a * a - .060 * b * a - .016 * tn(vec2(p.x * 31., k + 4.)) - .006 * tn(vec2(p.x * 90., k + 6.)), up = v.y - top;
    float fold = tn(vec2(p.x * 13. + up * 22. * (.4 + b), up * 9. + k * 4.)) * .6 + tn(vec2(p.x * 34. - up * 46., up * 24.)) * .4, side = smoothstep(.36, .64, fold); vec3 bright = mix(c2, lamp, .35) * mix(.62, 1., light), dim_ = mix(c0, c2, .42) * mix(.62, .92, light), rock = mix(dim_, bright, side);
    rock = mix(rock, mix(c0, c1, .35) * mix(.5, .8, light), smoothstep(.60, .80, tn(vec2(p.x * 52., up * 34. + 9.)) * .6 + fold * .4) * smoothstep(.005, .07, up) * .75); c = mix(c, mix(rock, c1, (.44 - .18 * k) + .45 * smoothstep(.02, .20, up)), smoothstep(-px, px, up)); }
  // firs, row by row down to the clearing: the further, the paler
  for (int i = 0; i < 3; i++) { float k = float(i), w = .021 + .022 * k + .021 * k * k, ground = .655 + .040 * k + .020 * k * k + (k > 1.5 ? .0 : .012) * n(vec2(p.x * 2.2, k + 2.)); float cell = floor(p.x / w);
    float hill = smoothstep(-px, px, v.y - ground); vec3 field = mix(mix(c2, c1, .40 - .16 * k), c2 * mix(.60, .97, light), .5); c = mix(c, mix(field, mix(c0, c2, .55) * mix(.6, 1., light), .16 * smoothstep(.0, .07, v.y - ground)), hill);
    vec3 away = c1, white = mix(mix(c2, lamp, .34) * mix(.80, 1.02, light), away, .30 - .13 * k), shade = mix(mix(c0, c2, .62) * mix(.62, .96, light), away, .30 - .13 * k), deep = mix(mix(c0, vec3(.07, .20, .16), .84) * mix(.62, 1.15, light), away, .40 - .18 * k), leaf = mix(mix(c0, vec3(.22, .46, .33), .86) * mix(.60, 1.18, light), away, .36 - .16 * k);
    for (int j = -2; j <= 2; j++) { float id = cell + float(j), r = h(vec2(id, k + 11.)), foot = (id + .5 + .62 * (h(vec2(id, k + 21.)) - .5)) * w, tall = w * (k > 1.5 ? 1.75 + 1.15 * r : 2.1 + 1.6 * r); if (r < (k > 1.5 ? .30 : .08) || (k > .5 && abs(foot - hut().x + .012) < .105 + .07 * (k - 1.))) continue;
      vec4 tree = fir(vec2(p.x - foot, ground + .010 * k - v.y) / tall, id + k * 9., px / tall, deep, leaf, shade, white); c = mix(c, tree.rgb, tree.a); } }
  // the snow in front, in long soft waves with blue hollows
  float wave = .775 + .020 * sin(p.x * 2.1 + .6) + .014 * n(vec2(p.x * 3.4, 4.)), front = v.y - wave, in_ = smoothstep(-px, px * 2., front), fine = tn(p * 260.) * .6 + tn(p * 130. + 7.) * .4; vec3 shade = mix(c0, c2, mix(.50, .70, light)) * mix(.80, 1., light), top_ = mix(c2, lamp, .32); vec3 white = mix(top_, shade, .10 + .35 * smoothstep(.06, .0, front));
  for (int i = 0; i < 3; i++) { float k = float(i), y = wave + .030 + .050 * k + .028 * (n(vec2(p.x * (2.0 - .3 * k) + k * 4.7, k + 14.)) - .5) + .016 * sin(p.x * (2.8 - .5 * k) + k * 2.3), up = v.y - y; white = mix(white, mix(top_, shade, clamp(.02 + .95 * smoothstep(.0, .075, up) * (.55 + .65 * tn(vec2(p.x * 3.3 + k * 5., v.y * 9.))), 0., 1.)), smoothstep(-px, px * 3., up)); white *= 1. - .10 * smoothstep(-.014, 0., up) * step(up, 0.); }
  float path = abs(p.x - hut().x - .004 - .9 * (v.y - .80) * (v.y - .80) * 6. + .010 * sin(v.y * 60.)) - (.007 + .11 * (v.y - .80)); white = mix(white, shade * .93, smoothstep(.012, -.006, path + .010 * (fine - .5)) * smoothstep(.79, .82, v.y) * (.42 + .3 * tn(vec2(p.x * 60., v.y * 95.)))); white *= mix(.68, 1., light) * (.965 + .06 * fine); c = mix(c, white, in_);
  // the hut: boards, a roof heavy with snow, a chimney. Its lamps are lit in WALL_PAPER
  vec2 e = (p - hut()) / HUT; e.y = -e.y; if (abs(e.x) < 2.6 && e.y > -.4 && e.y < 2.4) { float wall_ = min(1. - abs(e.x), min(e.y + .12, 1.75 - e.y - abs(e.x) * .82)); vec3 wood = mix(vec3(.20, .12, .09), vec3(.50, .31, .20), light) * (.78 + .30 * step(.16, fract(e.y * 6.5)) + .16 * tn(vec2(e.x * 6., floor(e.y * 6.5) * 3.))); wood *= .72 + .28 * smoothstep(1., -.6, e.x);
    float pipe = min(.13 - abs(e.x - .52), min(e.y - .9, 1.86 - e.y)); c = mix(c, wood * .8, smoothstep(-.02, .02, pipe)); c = mix(c, mix(c2, lamp, .3) * mix(.72, 1., light), smoothstep(-.02, .02, min(.17 - abs(e.x - .52), .07 - abs(e.y - 1.88)))); c = mix(c, wood, smoothstep(-.02, .02, wall_));
    float slope = 1.72 - abs(e.x) * .82, roof = min(1.28 - abs(e.x), min(e.y - slope + .13, slope + .17 + .05 * n(vec2(e.x * 3., 2.)) - e.y)); vec3 pile = mix(c2, lamp, .35) * mix(.66, 1.02, light) * (.86 + .14 * smoothstep(-1., 1., e.y - slope + e.x * -.4)); c = mix(c, pile, smoothstep(-.02, .03, roof)); c = mix(c, wood * .5, smoothstep(.02, -.01, abs(e.y - slope + .15) - .022) * step(abs(e.x), 1.26));
    float drift = e.y - (.02 + .07 * n(vec2(e.x * 2.6, 6.))); c = mix(c, mix(c2, lamp, .2) * mix(.62, .98, light), smoothstep(.03, -.03, drift) * smoothstep(1.5, 1.05, abs(e.x)) * smoothstep(-.34, -.04, e.y)); }
  return vec4(c, smoothstep(.62, .50, v.y)); }
// a lake among round hills, a village on its far bank. The water is made in WALL_PAPER, from what stands above it.
// a: 1 the open sky, .7 land, .4 water, 0 what stands in front
float box(vec2 e, vec2 m, vec2 half_){ vec2 q = abs(e - m) - half_; return -(min(max(q.x, q.y), 0.) + length(max(q, 0.))); }
// a tree as in a picture book. e: from its foot, up is positive, in tree heights; one: a pixel in them; way: 1 when the light comes from the left.
// kind_: below .62 a round crown of soft heaps, below .82 a poplar, else a fir. rgb and how much of it covers
vec4 tree(vec2 e, float kind_, float k, float one, vec3 leaf, vec3 deep, vec3 bright, vec3 bark, float way){ if (abs(e.x) > .62 || e.y < -.06 || e.y > 1.08) return vec4(0.); e.x *= way;
  if (kind_ > .82) { vec4 f = fir(e * vec2(1.12, 1.), k, one, deep, leaf, mix(leaf, bright, .30), mix(leaf, bright, .62)); return f; }
  float wide = .026 + .020 * smoothstep(.10, .0, e.y), stem = min(wide - abs(e.x), min(e.y + .05, .50 - e.y)); vec4 c = vec4(bark * (1. - .35 * smoothstep(-.01, .03, e.x)), smoothstep(-one, one, stem));
  if (kind_ > .62) { vec2 q = vec2(e.x / (.128 * (1. - .30 * smoothstep(.45, 1., e.y))), (e.y - .56) / .44); float d = (1. - length(q)) * .128, in_ = smoothstep(-one, one, d), lit = clamp(.50 - .46 * q.x + .20 * q.y, 0., 1.); vec3 l = mix(deep, leaf, smoothstep(.08, .52, lit)); l = mix(l, bright, .62 * smoothstep(.55, 1., lit)); l = mix(l, deep, .30 * smoothstep(-.55, -1., q.y)); return vec4(mix(c.rgb, l, in_), max(c.a, in_)); }
  for (int i = 0; i < 6; i++) { float q = float(i), r = .5 + .5 * sin(k * 7.3 + q * 2.4); // heaps of leaves from the back to the front, each lit from above
    vec2 at = i == 0 ? vec2(.02, .74) : i == 1 ? vec2(-.21, .60) : i == 2 ? vec2(.22, .57) : i == 3 ? vec2(-.10, .47) : i == 4 ? vec2(.13, .45) : vec2(-.02, .63); float R = (i == 0 ? .235 : i == 1 ? .185 : i == 2 ? .175 : i == 3 ? .165 : i == 4 ? .150 : .190) * (.90 + .20 * r); at += .030 * vec2(sin(k * 3.1 + q * 1.7), cos(k * 2.3 + q));
    vec2 m = (e - at) / R; float d = (1. - length(m)) * R, in_ = smoothstep(-one, one, d), lit = clamp(.46 - .30 * m.x + .50 * m.y, 0., 1.); vec3 l = mix(deep, leaf, smoothstep(.0, .55, lit)); l = mix(l, bright, .66 * smoothstep(.62, 1., lit)); c.rgb = mix(c.rgb, mix(c.rgb, deep, .30 * c.a), smoothstep(-.055, .0, d) * (1. - in_)); c = vec4(mix(c.rgb, l, in_), max(c.a, in_)); }
  return c; }
vec4 lake(){ vec2 p = vec2(v.x * asp, v.y); float light = max(day, 1. - night), open_ = 1.; vec3 lamp = mix(mix(c3, vec3(1.), .5), vec3(.80, .86, 1.), night), c = mix(c0, c1, pow(smoothstep(-.02, LAKE, v.y), 1.35)); vec2 at = vec2(.30 * asp, day > .5 ? .24 : mix(.40, .20, night)); float far = length(p - at);
  c += sky(p, .35) * night * smoothstep(.56, .10, v.y); c = mix(c, lamp, (.50 * light + .16 * night) * exp(-far * 3.2) + (.40 * light + .30 * night) * exp(-far * 12.)); float edge = mix(.036, .030, night); c = mix(c, mix(mix(mix(c3, vec3(1.), .45), vec3(1., .985, .93), day), vec3(.95, .96, 1.) * (1. - .16 * smoothstep(.35, .7, fbm((p - at) * 60. + 3.))), night), smoothstep(px * 1.5, -px * 1.5, far - edge));
  vec2 cloud = heap(p * vec2(.75, 1.3) + 12., at + 12.); c = mix(c, mix(mix(c0, c1, .62), mix(c1, vec3(1.), .55 * light), cloud.x), cloud.y * smoothstep(.52, .26, v.y) * smoothstep(.02, .16, far - edge) * mix(.62, .20, night));
  for (int i = 0; i < 3; i++) { float k = float(i), x = p.x * (1.25 + .35 * k) + k * 5.1 + 1.7, top = LAKE - .012 - (.225 - .062 * k) * smoothstep(.10, .95, n(vec2(x, 21. + k))) - .020 * n(vec2(x * 2.6, 31. + k)), up = v.y - top, in_ = smoothstep(-px, px, up);
    vec3 near_ = c2 * mix(.52, 1.04, light), hill = mix(near_, c1, .58 - .20 * k); hill = mix(hill, mix(hill, lamp, .34), smoothstep(.05, .0, up) * (.35 + .65 * light) * smoothstep(1.2, .0, abs(p.x - at.x))); hill = mix(hill, c1, .30 * smoothstep(.03, .16, up)); c = mix(c, hill, in_); open_ = mix(open_, .7, in_); }
  // the wood along the bank, and the houses before it
  for (int i = 0; i < 3; i++) { float k = float(i), w = i == 0 ? .021 : i == 1 ? .034 : .062, foot = LAKE - .010 + .0045 * k, cell = floor(p.x / w), way = 1.; if (v.y < foot - .115 || v.y > foot + .006) continue;
    if (i == 0) { float up = v.y - (foot - .016 - .012 * n(vec2(p.x * 6., 47.))), in_ = smoothstep(-px, px, up); c = mix(c, mix(c2 * mix(.34, .84, light), c1, .42), in_); open_ = mix(open_, .7, in_); } // the dusk between the trunks
    for (int j = -2; j <= 2; j++) { float id = cell + float(j), r = h(vec2(id, k + 101.)), z = h(vec2(id, k + 103.)); if (i == 2 && z < .30) continue; float X = (id + .5 + .55 * (h(vec2(id, k + 105.)) - .5)) * w, kind_ = h(vec2(id, k + 107.)), tall = (i == 0 ? .040 : i == 1 ? .056 : .070) * (.78 + .48 * r) * (kind_ > .62 && kind_ < .82 ? 1.28 : 1.), away = .50 - .19 * k; way = X > at.x ? 1. : -1.;
      vec3 wood_ = mix(c2, vec3(.33, .58, .42), .62 * (1. - day)); vec3 hue = r < .30 ? mix(wood_, vec3(.62, .74, .30), .42) : r < .58 ? mix(wood_, vec3(.26, .56, .46), .40) : r < .82 ? mix(wood_, vec3(.46, .68, .40), .45) : z < .62 ? vec3(.93, .66, .34) : vec3(.90, .56, .47); if (kind_ > .82) hue = mix(wood_, vec3(.18, .46, .40), .55); float dark_ = day > .5 ? 0. : smoothstep(.10, 1., night), dusk = (1. - day) * night * (1. - night) * 4.; hue = mix(hue * mix(vec3(1.), vec3(1.06, .82, .84), min(dusk * 1.6, 1.)), hue * mix(c1, c2, .45) * 1.55 + mix(c0, c1, .5) * .14, dark_); hue = mix(hue, c1, away * mix(.55, .30, dark_));
      float dim_ = mix(1., .92, dark_); vec3 leaf = hue * mix(.86, 1.02, light) * dim_, deep = mix(hue * .56, c0, .22) * dim_, bright = mix(hue, lamp, mix(.42, .30, dark_)) * mix(1.12, 1., dark_) * dim_, bark = mix(vec3(.42, .30, .24), c1, away * .5) * mix(.32, 1., light); vec4 one_ = tree(vec2(p.x - X, foot - v.y) / tall, kind_, id + k * 17., px / tall, leaf, deep, bright, bark, way); c = mix(c, one_.rgb, one_.a); open_ = mix(open_, .7, one_.a); } }
  for (int i = 0; i < 9; i++) { float k = float(i), r = h(vec2(k, 61.)), s = .0165 + .0075 * r, X = (.085 + .098 * k + .030 * (r - .5) + (k > 4.5 ? .05 : 0.)) * asp; vec2 e = vec2(p.x - X, LAKE + .002 - v.y) / s; if (abs(e.x) > 2. || e.y < -.2 || e.y > 3.4) continue; float one = px / s, tall = .95 + .5 * h(vec2(k, 63.)), slope = tall + .98 - abs(e.x) * .86;
    vec3 wall_ = (r < .34 ? vec3(.96, .88, .76) : r < .67 ? vec3(.90, .74, .66) : vec3(.80, .87, .90)), tile = h(vec2(k, 67.)) < .5 ? vec3(.80, .40, .32) : vec3(.44, .50, .66); float shade = mix(.44, 1., light); vec3 cool = mix(mix(c0, c1, .72) * 1.9, vec3(1.), light); wall_ *= shade * cool * (1. - .16 * smoothstep(-.2, 1., e.x * sign(X - at.x))); tile *= shade * cool;
    float pipe = box(e, vec2(.48, tall + .75), vec2(.11, .34)); c = mix(c, wall_ * .75, smoothstep(-one, one, pipe)); float in_ = smoothstep(-one, one, min(1. - abs(e.x), min(e.y + .1, slope - e.y))); c = mix(c, wall_, in_); open_ = mix(open_, .7, in_);
    float roof = min(1.24 - abs(e.x), min(e.y - slope + .17, slope + .13 - e.y)); float r_ = smoothstep(-one, one, roof); c = mix(c, mix(tile, lamp * shade, .18 * smoothstep(-.1, .13, e.y - slope)), r_); open_ = mix(open_, .7, r_);
    float pane = max(box(e, vec2(-.42, tall * .52), vec2(.19, .22)), max(box(e, vec2(.42, tall * .52), vec2(.19, .22)), box(e, vec2(0., tall + .34), vec2(.13, .15)))); vec3 glass = mix(vec3(.30, .38, .46), mix(c3, vec3(1., .93, .72), .45), max(night, .55 * (1. - day) * step(.5, r))); c = mix(c, glass, smoothstep(-one, one, pane)); }
  float bank = smoothstep(-px, px, v.y - LAKE + .004 + .004 * n(vec2(p.x * 7., 71.))); c = mix(c, c2 * mix(.30, .78, light), bank); open_ = mix(open_, .7, bank); float wet = smoothstep(-px, px, v.y - LAKE); c = mix(c, c0, wet); open_ = mix(open_, .4, wet);
  // in front: a jetty with a lamp on the right
  vec3 plank = vec3(.52, .36, .26) * mix(.34, 1., light) * mix(mix(c0 * 2.2, vec3(1.), .35), vec3(1.), light); float x0 = .775 * asp, deck = min(p.x - x0, min(v.y - .868, .890 - v.y)), one = px; float post = -1.; for (int i = 0; i < 4; i++) { float X = x0 + .030 + .125 * float(i); post = max(post, min(.0085 - abs(p.x - X), min(v.y - .838, 1.02 - v.y))); }
  vec3 dark = plank * mix(.62, .42, smoothstep(.89, 1., v.y)); c = mix(c, dark * (1. - .25 * smoothstep(-.004, .009, mod(p.x - x0 - .030 + .0625, .125) - .0625)), smoothstep(-one, one, post)); open_ = mix(open_, 0., smoothstep(-one, one, post)); float line = smoothstep(.0016, .0, abs(mod(p.x - x0, .031) - .0155) - .0004); vec3 top_ = mix(plank * .74, plank * 1.12, smoothstep(.879, .874, v.y)) * (1. - .30 * line); c = mix(c, top_, smoothstep(-one, one, deck)); open_ = mix(open_, 0., smoothstep(-one, one, deck));
  float pole = max(min(.0042 - abs(p.x - x0 - .030), min(v.y - .705, .87 - v.y)), min(.0030 - abs(v.y - .712), min(p.x - x0 + .012, x0 + .034 - p.x))); c = mix(c, dark, smoothstep(-one, one, pole)); open_ = mix(open_, 0., smoothstep(-one, one, pole));
  return vec4(c, open_); }
void main(){ vec4 c = kind < 3.5 ? aurora() : kind < 4.5 ? tide() : kind < 6.5 ? stars() : kind < 7.5 ? twinkle() : kind < 8.5 ? sea() : kind < 9.5 ? meadow() : kind < 10.5 ? snow() : lake(); gl_FragColor = clamp(c, 0., 1.); }`;
  // two rows for each of the aurora's three curtains: its lower edge in two parts (one byte is too
  // coarse for a sharp edge), its rays and how strong it is; then how far up it reaches
  // …and, for the night sky, its gas: worked out once, then made to flow by reading it from places
  // that drift apart (WALL_PAPER, `gas`), so it reaches a little past every edge. a: how many stars there are to see through it
  const WALL_ROWS = `${WALL_HEAD}
void gas(){ vec2 wide_ = (v - .5) * 1.14 + .5, p = vec2(wide_.x * asp, wide_.y); vec2 q = mat2(.80, -.60, .60, .80) * (p - vec2(.56 * asp, .42)); float wide = .11 + .07 * n(vec2(q.x * 1.6, 3.));
  float veil = exp(-q.y * q.y / (2. * wide * wide)), cloud = fbm(q * 4.2 + 1.7 * fbm(q * 2.3 + 5.)), fine = fbm(q * 17. + 3.); float dust = smoothstep(.46, .66, fbm(q * vec2(3.1, 7.4) + 1.3 * cloud + 40.)) * exp(-pow(q.y / (wide * .62), 2.));
  float milk = veil * (.30 + 1.25 * smoothstep(.28, .72, cloud)) * (.72 + .56 * fine) * (1. - .80 * dust); vec3 haze = mix(c2, c3, smoothstep(.35, .65, fbm(q * 1.9 + 9.)));
  gl_FragColor = clamp(vec4((haze * .72 + vec3(.10, .09, .08) * smoothstep(.55, 1.1, milk)) * milk * (.30 + .70 * night) + (h(v * 733.) - .5) / 255., clamp(.35 + .65 * milk, 0., 1.) * (1. - .7 * dust)), 0., 1.); }
void main(){ if (kind > 5.5) { gas(); return; } float row = floor((1. - v.y) * 6.), k = floor(row / 2.), x = v.x * asp, dir = 1. - 2. * mod(k, 2.);
  float w = x * (1.05 + .22 * k) + k * 4.7 + t * .012 * dir, u = w + big(vec2(w * 1.3, t * .028 + k * 3.)) * 1.05;
  float ray = .50 * tn(vec2(u * 26. + k * 9., t * .16 + k)) + .32 * tn(vec2(u * 71., t * .23 + k * 5.)) + .18 * tn(vec2(u * 173., t * .3));
  if (mod(row, 2.) > .5) { gl_FragColor = vec4((2.1 + 6.6 * (1. - big(vec2(u * 2.6 + 31., t * .05 + k))) + 2.2 * (1. - ray)) / 12., 0., 0., 1.); return; }
  float y = clamp(.50 + .10 * k - .30 * (big(vec2(u * .85, t * .020 + k * 7.)) - .22) + .045 * sin(u * 2.3 + t * .11), 0., .999) * 255.;
  gl_FragColor = vec4(floor(y) / 255., fract(y), ray, smoothstep(.12, .52, big(vec2(u * .6 - t * .01, k * 5. + 2.)))); }`;
  const WALL_PAPER = `${WALL_HEAD}
uniform float angle, dim; uniform vec3 bg; uniform sampler2D pic, base, rows; uniform vec4 fit; uniform vec4 fly[28]; uniform vec2 band[7]; // the lanterns over the lake (Wall.lanterns): where, how near, how much of it shows. Four by four by height; band: how far four of them reach
vec4 still(){ return texture2D(base, vec2(v.x, 1. - v.y)); }
vec3 aurora(){ vec4 b = still(); vec3 c = b.rgb; if (b.a < .01) return c;
  for (int i = 0; i < 3; i++) { float k = float(i); vec4 a_ = texture2D(rows, vec2(v.x, (k * 2. + .5) / 6.)); float up = a_.r + a_.g / 255. - v.y; if (up < -.05) continue;
    float ray = a_.b, reach = texture2D(rows, vec2(v.x, (k * 2. + 1.5) / 6.)).r * 12.;
    float body = smoothstep(-.006, .016, up) * exp(-max(up, 0.) * reach) * (.34 + 1.05 * ray * ray + .22 * ray), hem = exp(-abs(up - .006) * 95.) * (.35 + .65 * ray), a = (body * .95 + hem * .34) * (.95 - .22 * k) * a_.a * b.a;
    vec3 col = mix(mix(c2, vec3(1.), .16 * hem), c3, smoothstep(.02, .42, up + .10 * (ray - .5))); c = day > .5 ? mix(c, col, clamp(a * 1.7, 0., .94)) : c + col * a; }
  return c; }
// the waves from the nearest back: what lies behind one is not worked out
vec3 tide(){ float x = v.x * asp, left = 1.; vec3 c = vec3(0.); if (v.y > .48) for (int i = 6; i >= 0; i--) { float k = float(i);
    float y = .52 + .068 * k + (.007 + .0052 * k) * sin(x * (6.4 - .55 * k) + t * (.24 + .05 * k) + k * 2.1) + .012 * sin(x * 2.1 - t * .15 + k * 1.3) + .006 * (tn(vec2(x * 9. + k * 11. + t * .12, k)) - .5) * (1. + k * .5);
    float into = v.y - y; if (into < -px) continue; float depth = k / 6.;
    vec3 w = mix(mix(c2, c1, .52 - .5 * depth), c2 * mix(day > .5 ? .92 : .8, day > .5 ? .60 : .42, depth), clamp(into * (9. - 5. * depth), 0., 1.));
    float grain = tn(vec2(x * (60. - 34. * depth) + t * .5, into * (420. - 260. * depth) - t * .7)); w += c3 * .10 * smoothstep(.60, .95, grain) * exp(-into * 9.);
    w += c3 * (exp(-into / (px * 1.6)) * .55 + exp(-into * 95.) * .20) * (.45 + .55 * tn(vec2(x * 23. + k * 5. + t * .2, k * 3.)));
    w += c3 * exp(-pow((x - .72 * asp) * (3.4 - 1.6 * depth), 2.)) * smoothstep(.66, .92, grain) * .75 * (1. - .5 * depth);
    float cover = smoothstep(-px, px, into); c += w * cover * left; left *= 1. - cover; if (left < .01) return c; }
  return c + still().rgb * left; }
// broad folds of silk lying over one another, each with a lit edge and a shadow on the one behind
vec3 drift(){ float x = v.x * asp, left = 1.; vec3 c = vec3(0.);
  for (int i = 5; i >= 0; i--) { float k = float(i), dir = 1. - 2. * mod(k, 2.), turn = x * (1.25 + .16 * k) + k * 2.4;
    float y = -.02 + .185 * k + (.34 - .05 * k) * (x - .5 * asp) * dir * .62 + (.15 + .02 * k) * sin(turn + t * (.045 + .008 * k) * dir) + .16 * (n(vec2(x * .9 + k * 7.3, t * .03 + k)) - .5);
    float into = v.y - y; if (into < -.16) continue;
    if (into > -px) { float lean = clamp(.5 + .45 * cos(turn + t * .045 * dir), 0., 1.);
      vec3 a = mix(c2, c3, clamp(.5 + .5 * sin(k * 1.9 + x * .9 + t * .02), 0., 1.)), b = mix(c0, c1, clamp(.22 * k + .25 * lean, 0., 1.)), f = mix(b, a, exp(-max(into, 0.) * (2.6 + 1.6 * lean)) * (day > .5 ? .92 : .80)) * (1. + .10 * (lean - .5));
      float weave = sin(into * (58. + 22. * lean) + 5. * tn(vec2(x * 1.6 + k * 3., into * 3.))); f += mix(a, vec3(1.), .3) * (.022 * weave + .035 * smoothstep(.90, 1., weave)) * exp(-into * 4.5);
      f += mix(a, vec3(1.), .55) * (exp(-max(into, 0.) / (px * 1.4)) * .34 + exp(-max(into, 0.) * 46.) * .14) * (.35 + .65 * lean);
      float cover = smoothstep(-px, px, into); c += f * cover * left; left *= 1. - cover; if (left < .01) return c; }
    left *= 1. - (day > .5 ? .16 : .42) * exp(min(into, 0.) * 24.) * smoothstep(px, -px, into); }
  vec3 b = mix(c0, c1, smoothstep(0., 1., v.y * .7 + .3 * v.x)); return c + mix(b, c2, .55 * glow(vec2(.20, .10), vec2(.7, .8), 1.)) * left; }
// a sea of clouds, from the nearest back. Each is lit from the sun's side
float puff(vec2 p){ return .52 * tn(p) + .27 * tn(p * 2.07 + 5.) + .13 * tn(p * 4.3 + 9.) + .08 * tn(p * 9.1 + 2.); }
vec3 clouds(){ float x = v.x * asp, left = 1.; vec3 c = vec3(0.); if (v.y > .50) for (int i = 5; i >= 0; i--) { float k = float(i), f = 7.6 - 1.05 * k, near_ = k / 5.;
    float y = .585 + .074 * k + .020 * k * (n(vec2(x * (1.7 - .15 * k) + k * 5.7 + t * .004 * (1. + k), k)) - .5); if (v.y < y - .10) continue;
    vec2 p = vec2(x * f + k * 13.7 + t * (.010 + .013 * k), v.y * f * 1.75 - t * .004 + k * 3.); float d = puff(p), into = v.y - y + (.105 + .055 * near_) * (d - .44); if (into < -.004) continue;
    float to = clamp((.66 * asp - x) * 1.6, -1., 1.), lit = clamp(.42 + 3.6 * (d - puff(p + vec2(.16 * to, -.30))), 0., 1.); float deep = clamp(into / (.085 + .05 * near_), 0., 1.);
    vec3 shade = mix(mix(c2, c1, .45 * (1. - near_)), c0, .10 * near_), w = mix(c3, shade, clamp(.10 + deep * .86 + .40 * (1. - lit) - .24 * lit, 0., 1.));
    w += vec3(1., .90, .74) * .07 * lit * (1. - deep) + (vec3(1., .82, .60) - w) * .42 * exp(-abs(x - .66 * asp) * 2.2) * (1. - near_) * (.5 + .5 * lit) ;
    float cover = smoothstep(-.004, .007 + .006 * near_, into); c += w * cover * left; left *= 1. - cover; if (left < .01) return c; }
  return c + still().rgb * left; }
// The gas flows along the arm of the galaxy and curls a little. Two readings, each carried off for 48
// seconds and then set back while the other hides it: it streams for ever and never comes apart
vec4 gas(vec2 p){ vec2 flow = vec2(.80, -.60) * .055 + (vec2(tn(p * 2.3 + 3.), tn(p * 2.3 + 71.)) - .5) * .11; float a = fract(t / 48.), b = fract(t / 48. + .5), w = abs(1. - 2. * a);
  vec2 to = vec2(1. / asp, 1.); vec2 one = (v - flow * (a - .5) * to - .5) / 1.14 + .5, two = (v - flow * (b - .5) * to - .5) / 1.14 + .5; return mix(texture2D(rows, vec2(one.x, 1. - one.y)), texture2D(rows, vec2(two.x, 1. - two.y)), w); }
vec3 stars(){ if (day > .5) return clouds(); vec4 b = still(); vec2 p = vec2(v.x * asp, v.y); vec3 c = b.rgb; if (b.a < .01) return c; vec4 g = gas(p); c += g.rgb * (.94 + .12 * tn(p * 1.7 + t * .03)) * b.a; float thick = clamp((g.a - .35) * 1.6, 0., 1.); b.a *= g.a;
  c += (sheet(p, 71., .10 + thick * .55, 4.) * .8 + sheet(p, 113., thick * .5, 5.) * .55 + sheet(p, 9., .55, 1.) + sheet(p, 19., .28 + b.a * .3, 2.) + sheet(p, 37., .10 + b.a * .55, 3.)) * mix(.30, 1., night) * min(1., b.a * 2.8);
  float k = floor(t / 13.), go = (t - k * 13.) / .85; // now and then one falls
  if (go < 1.) { vec2 a = vec2((.15 + .7 * h(vec2(k, 2.))) * asp, .08 + .30 * h(vec2(k, 5.))), dir = normalize(vec2(h(vec2(k, 7.)) > .5 ? 1. : -1., .42)), e = p - a - dir * go * .55; float along = dot(e, dir), off = abs(dot(e, vec2(-dir.y, dir.x))) / px;
    c += vec3(.85, .93, 1.) * night * exp(-off * off / 1.8) * smoothstep(-.17, 0., along) * step(along, 0.) * sin(go * 3.14); }
  return c; }
// light on the water's skin as it falls on what lies below: bright lines that wander and part
float web(vec2 p){ vec2 w = vec2(tn(p * .9 + t * .09), tn(p * .9 + 40. - t * .08)) * 1.7; float a = 1. - abs(2. * tn(p * 1.5 + w + t * .05) - 1.), b = 1. - abs(2. * tn(p * 2.3 - w * .8 - t * .06 + 9.) - 1.); return pow(a, 7.) * .75 + pow(b, 9.) * .55; }
// a jellyfish: its bell opens and closes, its arms trail behind. at: its middle, s: its size
vec4 jelly(vec2 p, vec2 at, float s, float beat){ vec2 e = (p - at) / s; if (abs(e.x) > 3.2 || e.y < -3.2 || e.y > 4.6) return vec4(0.); float halo = exp(-dot(e, e) * .5) * smoothstep(3.2, 2., length(e)); if (abs(e.x) > 1.5) return vec4(0., 0., 0., halo); float pull = .5 + .5 * sin(beat), w = .92 - .20 * pull, up = .78 + .16 * pull;
  float d = length(vec2(e.x / w, e.y / up)), rim = .10 * sin(e.x * 9. + beat) * .4, bell = smoothstep(1., .93, d) * smoothstep(.16 + rim, .05 + rim, e.y), edge = exp(-abs(d - .96) * 15.) * smoothstep(.16, .0, e.y), ribs = .5 + .5 * cos(atan(e.x, up - e.y) * 15.);
  float light = bell * (.20 + .26 * (1. - d) + .20 * ribs * d) + edge * .55 + exp(-dot(e - vec2(0., -.22), e - vec2(0., -.22)) * 7.) * .60; float arms = 0.;
  if (e.y > .0) for (int i = 0; i < 6; i++) { float k = float(i) - 2.5, x = k * .27 * w + (.05 + .085 * e.y) * sin(e.y * 2.4 - beat * .9 + k * 1.7), long_ = 2.5 + 1.5 * h(vec2(k, 3.)); arms += exp(-pow((e.x - x) * s / px / (1.1 + (abs(k) < 1. ? 2.6 : 0.) * exp(-e.y)), 2.)) * smoothstep(long_, .1, e.y) * .55; }
  return vec4(light + arms, light, arms, halo); }
// one fish, seen from the side: body, tail that beats. dir: 1 swims to the right
float fish(vec2 e, float dir, float beat){ e.x *= dir; e.y += .13 * sin(e.x * 2.2 - beat) * smoothstep(.5, -1.5, e.x); float body = -1.;
  if (abs(e.x) < 1.) { float half_ = .43 * sqrt(1. - e.x * e.x) * (.58 + .42 * smoothstep(-1., .35, e.x)); half_ += e.y < 0. ? .19 * smoothstep(.42, -.22, e.x) * smoothstep(-.66, -.30, e.x) : .10 * smoothstep(.12, -.30, e.x) * smoothstep(-.60, -.36, e.x); body = half_ - abs(e.y); }
  float a = (-.74 - e.x) / .62, tail = a < 0. || a > 1. ? -1. : min(.07 + .42 * a - abs(e.y), abs(e.y) - .62 * (a - .60)); return max(body, tail); }
vec3 sea(){ vec4 b = still(); float x = v.x * asp, sun = 1. - night; vec2 p = vec2(x, v.y); vec3 c = b.rgb;
  // light that falls in from above, in slow shafts
  vec2 from = vec2(.38 * asp, -.42); float turn = (x - from.x) / (v.y - from.y), shaft = smoothstep(.42, .92, tn(vec2(turn * 5.2 + t * .030, t * .05)) * .62 + tn(vec2(turn * 12.5 - t * .045, 9. + t * .06)) * .38) * exp(-v.y * (1.55 + night * .9)) * smoothstep(1.55, .15, abs(turn));
  float beam = shaft * (.35 + .65 * b.a); c = day > .5 ? mix(c, c2, beam * .50) : c + c2 * beam * (.16 + .30 * sun);
  // the skin of the water at the top, and its web of light on the floor
  if (v.y < .16) c = mix(c, c2, smoothstep(.16, 0., v.y) * clamp(web(vec2(x * 4.5, 7. + v.y * 46.)), 0., 1.) * (day > .5 ? .75 : .14 + .40 * sun));
  if (b.a < .9) c = mix(c, c2, clamp(web(vec2(x * 7., v.y * 21.)), 0., 1.) * (day > .5 ? .62 : .07 + .34 * sun) * (.95 - b.a) * smoothstep(.64, .95, v.y + .12));
  // fish by day: a shoal that turns together
  if (sun > .02) for (int i = 0; i < 11; i++) { float k = float(i), far = h(vec2(k, 41.)), s = mix(.012, .027, far), way = h(vec2(floor(k / 6.), 8.)) > .5 ? 1. : -1., pace = (.020 + .010 * far) * way, wide = asp + .5;
    vec2 at = vec2(mod(h(vec2(floor(k / 6.), 3.)) * wide + (h(vec2(k, 5.)) - .5) * .46 + t * pace, wide) - .25, .32 + .20 * floor(k / 6.) + (h(vec2(k, 6.)) - .5) * .19 + .016 * sin(t * .23 + k)); vec2 e = (p - at) / s; if (abs(e.x) > 2.2 || abs(e.y) > .9) continue;
    float f = fish(e, way, t * (3.6 + far * 2.) + k * 2.), in_ = smoothstep(-px / s, px / s, f); vec3 skin = day > .5 ? mix(c3, c2, .30 + .45 * smoothstep(.1, -.3, e.y)) : mix(mix(c1, c3, .34), c2, .42 * smoothstep(.1, -.35, e.y)); skin = mix(skin, c1 * .4, smoothstep(.10, .06, length((e - vec2(.62 * way, -.07)) * vec2(1., 1.)))); c = mix(c, mix(b.rgb, skin, .50 + .45 * far), in_ * sun * .92); }
  // jellyfish by night, each with its own light around it
  if (night > .02) for (int i = 0; i < 7; i++) { float k = float(i), s = .026 + .050 * pow(h(vec2(k, 21.)), 1.6), high = 1.62, beat = t * (.85 + .4 * h(vec2(k, 23.))) + k * 2.2; vec2 at = vec2((.16 + .125 * k + .05 * h(vec2(k, 25.))) * asp + .045 * sin(t * .06 + k * 1.9), high - .42 - mod((k * .618 + .22) * high + t * (.0055 + .004 * h(vec2(k, 29.))), high) + s * .10 * sin(beat));
    vec4 j = jelly(p, at, s, beat); vec3 tint = mix(c3, vec3(1., .62, .86), .75 * step(.5, h(vec2(k, 31.)))); c += tint * (j.x * .84 + j.w * .10) * night; }
  // what floats in the water and catches the light; at night it glows by itself
  for (int i = 0; i < 3; i++) { float k = float(i), g = 9. + 9. * k; vec2 q = p * g + vec2(.35 * sin(t * .11 + k * 2.), t * (.09 + .05 * k)), id = floor(q); float z = h(id + k * 19.); if (z > .34) continue; vec2 to = vec2(h(id + 4.), h(id + 8.)) * .36 + .32 + .08 * vec2(sin(t * .5 + z * 90.), cos(t * .4 + z * 70.)); float d = length(fract(q) - to), in_ = inside(to, d); d /= g * px;
    c += in_ * mix(c2, c3, night) * (exp(-d * d / (1.6 + 2.4 * z)) * .55 + night * .16 * exp(-d / 4.5)) * (.35 + .65 * sin(t * (.5 + z) + z * 300.) * sin(t * (.5 + z) + z * 300.)) * (day > .5 ? .8 : 1.) * smoothstep(0., .1, v.y); }
  return c; }
// blades of grass, three rows of them, the wind going through; and what is in the air: seeds by day, fireflies at night
vec3 meadow(){ vec4 b = still(); vec2 p = vec2(v.x * asp, v.y); vec3 c = b.rgb; float sun = 1. - night; vec3 lamp = mix(c3, vec3(.62, .78, .92), night);
  float haze = tn(vec2(p.x * 1.7 - t * .035, v.y * 6. + 2.)) * .6 + tn(vec2(p.x * 4.1 - t * .06, v.y * 15.)) * .4; c = mix(c, mix(c1, vec3(1.), day > .5 ? .55 : .10), smoothstep(.30, .85, haze) * smoothstep(.57, .655, v.y) * smoothstep(.80, .69, v.y) * (day > .5 ? .50 : .44));
  if (v.y > .66) for (int i = 0; i < 3; i++) { float k = float(i), w = .0085 + .0085 * k + .004 * k * k, root = .80 + .115 * k + .012 * k * k, tall = .075 + .062 * k + .02 * k * k; if (v.y < root - tall * 1.12) break;
    float high_ = max(root - v.y, 0.) / tall, gust = tn(vec2(p.x * 1.5 - t * .32, k)) - .42, X = p.x - tall * high_ * high_ * gust * .85, cover = smoothstep(-.02, .05, v.y - root); 
      // the wind bends the row as one, so that no blade leaves its place by more than the three beside it
      vec3 dark = c2 * mix(.40, .24, k * .5) * mix(1., 1.55, max(day, sun * .7)), blade = dark;
    for (int j = -3; j <= 3; j++) { float id = floor(X / w) + float(j), r = h(vec2(id, k * 7. + 1.)), up = (root + .012 * r - v.y) / (tall * (.52 + .58 * h(vec2(id, k + 3.)))); if (up > 1.10) continue; float u = max(up, 0.);
      float own = (r - .5) * .42 + .07 * sin(t * (1.1 + r) + id), foot = (id + .5 + (r - .5) * .9) * w; float x = X - foot - tall * u * u * own; float d = abs(x) - w * .20 * pow(max(1. - u, 0.), .75);
      float in_ = smoothstep(px, -px, d) * step(up, 1.); if (in_ > .0) { vec3 g = mix(dark, c2 * mix(.62, 1.25, max(day, sun)), u * u); g += lamp * (.17 + .15 * max(day, sun)) * u * smoothstep(.0, w * .16, x * sign(.73 * asp - p.x)) ; blade = mix(blade, g, in_); cover = max(cover, in_); }
      if (max(day, sun) > .1 && r > .86 && k > .5) { vec2 e = vec2(X - foot - tall * own, (up - 1.) * tall * (.52 + .58 * h(vec2(id, k + 3.)))) / (w * .34); float q = length(e), turn = atan(e.y, e.x); float petal = smoothstep(.12, -.12, q - .72 - .28 * abs(cos(turn * 2.5 + r * 9.)));
        vec3 kind_ = r > .96 ? vec3(1., .56, .52) : r > .91 ? vec3(1., .86, .36) : vec3(1., .98, .97); vec3 f = mix(kind_, r > .91 && r <= .96 ? vec3(.95, .62, .16) : vec3(1., .82, .30), smoothstep(.36, .22, q)); float a = petal * max(day, sun); blade = mix(blade, f * mix(.80, 1., day), a); cover = max(cover, a); } }
    c = mix(c, blade, cover); }
  if (night > .02 && v.y > .30) for (int i = 0; i < 3; i++) { float k = float(i), g = 5.2 + 3.4 * k; vec2 q = p * g + vec2(.5 * sin(t * .07 + k * 2.) - t * .05, .3 * sin(t * .09 + k)) + k * 3.3, id = floor(q); float z = h(id + k * 23.); if (z > .52) continue;
    vec2 to = .5 + .20 * vec2(sin(t * (.21 + .2 * z) + z * 80.) + .35 * sin(t * .73 + z * 31.), cos(t * (.17 + .2 * z) + z * 50.) + .35 * cos(t * .61 + z * 17.)) / 1.35; float d = length(fract(q) - to), in_ = inside(to, d); d /= g * px * (1.9 - .45 * k);
    float beat = .5 + .5 * sin(t * (.55 + .7 * h(id + 5.)) + z * 400.); beat = beat * beat * (3. - 2. * beat); c += in_ * night * (.10 + .90 * beat) * (mix(c3, vec3(1.), .55) * exp(-d * d / 3.2) + c3 * (.30 * exp(-d / 4.6) + .10 * exp(-d / 15.))) * smoothstep(.30, .52, v.y); }
  float seeds = max(day, sun * .8); if (seeds > .05) for (int i = 0; i < 2; i++) { float k = float(i), g = 4.2 + 3.1 * k; vec2 q = p * g + vec2(-t * (.085 + .04 * k), .5 * sin(t * .13 + k) + t * .012) + k * 5.7, id = floor(q); float z = h(id + k * 29.); if (z > .27) continue;
    vec2 to = .5 + .17 * vec2(sin(t * .31 + z * 70.), cos(t * .27 + z * 40.)), e = fract(q) - to; float d = length(e), in_ = inside(to, d), size = (11. - 3.5 * k) * (.7 + z); d /= g * px; float turn = atan(e.y, e.x) + .5 * sin(t * .4 + z * 9.);
    float fluff = smoothstep(.55, 1., abs(cos(turn * 4.5))) * smoothstep(size, size * .55, d) * .55 + exp(-d * d / 2.2) * .9 + .16 * exp(-d / 5.); c = mix(c, vec3(1., .99, .95), clamp(fluff * in_, 0., 1.) * seeds * .85 * smoothstep(.10, .40, v.y)); }
  if (seeds > .3) for (int i = 0; i < 4; i++) { float k = float(i), go = t * (.020 + .006 * k) + k * .31, wide = asp + .3; vec2 at = vec2(mod(go * wide * (k > 1.5 ? -1. : 1.) + k * .23, wide) - .15 + .035 * sin(t * .9 + k * 2.), .70 + .055 * k * .8 + .040 * sin(t * .55 + k * 1.7) + .012 * sin(t * 3.1 + k)); float s = .0085 + .0022 * k; vec2 e = (p - at) / s; if (abs(e.x) > 2.2 || abs(e.y) > 2.2) continue;
    float tilt = .35 * sin(t * .7 + k); e = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * e; float open_ = .22 + .78 * abs(sin(t * (7.5 + k) + k)); vec2 w = vec2(abs(e.x) / open_, e.y); float up_ = length((w - vec2(.72, -.48)) * vec2(1., 1.15)) - .74, low_ = length((w - vec2(.56, .52)) * vec2(1.1, 1.)) - .52, d = min(up_, low_), aa = px / s;
    vec3 wing = mod(k, 2.) < .5 ? vec3(1., .72, .26) : vec3(.62, .80, 1.); wing = mix(wing, wing * .45, smoothstep(-.20, -.04, d)); wing = mix(wing, vec3(1.), .8 * smoothstep(.13, .06, length(w - vec2(1.02, -.62)))); c = mix(c, wing * (.72 + .28 * open_), smoothstep(aa, -aa, d) * seeds); c = mix(c, vec3(.16, .11, .10), smoothstep(aa, -aa, max(abs(e.x) - .10, abs(e.y) - .72)) * seeds); }
  return c; }
// the hut's lamps and smoke, and snow falling: far flakes small and slow, near ones large and soft
vec3 snow(){ vec4 b = still(); vec2 p = vec2(v.x * asp, v.y); vec3 c = b.rgb; float light = max(day, 1. - night), lit = mix(.10, 1., 1. - light); vec2 q = p - hut(), e = q / HUT; e.y = -e.y;
  if (night > .02 && v.y < .52) for (int i = 0; i < 2; i++) { float k = float(i), x = p.x * (1. - .25 * k) + k * 3.1, fold = x + .22 * sin(x * 2.3 + t * .05 + k) + .10 * tn(vec2(x * 2.1, t * .05 + k)), hem = .50 - .12 * k - .40 * tn(vec2(fold * .85 + t * .010, 6. + k * 3.)) + .035 * sin(fold * 4.1 + t * .04), up = hem - v.y; if (up < -.03) continue; float ray = tn(vec2(fold * 21. + t * .12, k)) * .55 + tn(vec2(fold * 57. - t * .10, k + 3.)) * .45, some = smoothstep(.30, .72, tn(vec2(fold * .9 - t * .014, 11. + k * 5.)));
    c += mix(vec3(.13, .80, .56), vec3(.46, .32, .90), smoothstep(.03, .24, up + .06 * ray)) * smoothstep(-.018, .022, up) * exp(-max(up, 0.) * (6. + 6. * (1. - ray))) * (.25 + .95 * ray * ray) * some * (.56 - .18 * k) * night * b.a; }
  float flick = .90 + .07 * tn(vec2(t * 3.1, 1.)) + .05 * sin(t * 1.3); vec3 warm = c3 * flick;
  if (abs(e.x) < 1.2 && e.y > -.1 && e.y < 1.5) { float pane = 9.; for (int i = 0; i < 2; i++) { float s = i == 0 ? -.46 : .56; vec2 w = abs(vec2(e.x - s, e.y - .62)) - vec2(.20, .22); pane = min(pane, max(w.x, w.y)); } float bars = min(min(abs(e.x + .46), abs(e.x - .56)), abs(e.y - .62)); vec2 loft = abs(vec2(e.x, e.y - 1.24)) - vec2(.11, .10); pane = min(pane, max(loft.x, loft.y));
    vec3 glass = mix(mix(warm, vec3(1., .93, .74), .45), mix(c0, vec3(.30, .28, .30), .6), light * .72); c = mix(c, vec3(.12, .07, .05), smoothstep(.07, .05, pane) * .85); c = mix(c, glass * (1. - .72 * smoothstep(.035, .02, bars) * step(pane, .0) * step(e.y, .95)), smoothstep(.015, -.015, pane)); vec2 door = abs(vec2(e.x - .06, e.y - .42)) - vec2(.15, .36); c = mix(c, vec3(.17, .10, .07) * (1. + light), smoothstep(.02, -.02, max(door.x, door.y))); }
  c += warm * lit * (.34 * exp(-dot(q, q) * 95.) * (1. - .5 * light) + (v.y > hut().y - .004 ? .55 * exp(-abs(q.x) * 13. - (v.y - hut().y) * 17.) * (.6 + .4 * tn(p * vec2(26., 60.))) : 0.)); // on the snow before the door
  vec2 out_ = vec2(q.x - .52 * HUT, -q.y - 1.95 * HUT); if (out_.y > -.002 && out_.y < .34) { float bend = .07 * out_.y + .9 * out_.y * out_.y * (.7 + .5 * sin(t * .11)) + .016 * sin(out_.y * 26. - t * .9) * smoothstep(0., .1, out_.y), wide = .007 + .13 * out_.y, off = (out_.x - bend) / wide; float puff_ = tn(vec2(out_.x * 46., out_.y * 40. - t * 1.3)) * .6 + tn(vec2(out_.x * 90., out_.y * 85. - t * 2.1)) * .4;
    float a = exp(-off * off * 1.6) * smoothstep(.12, .75, puff_ + .25 * exp(-off * off)) * smoothstep(.34, .06, out_.y) * smoothstep(-.002, .01, out_.y); c = mix(c, mix(mix(c1, vec3(1.), .35 + .4 * light), warm, .25 * (1. - light) * exp(-out_.y * 24.)), a * .62); }
  for (int i = 0; i < 7; i++) { float k = float(i), near_ = step(5.5, k), g = near_ > .5 ? 3.6 : 34. - 5.0 * k, fall = .030 + .017 * k + .05 * near_; vec2 s = p; s.x += .022 * k * sin(t * .23 + k) + t * .005 * (1. + k) + .010 * sin(v.y * 9. + t * .6 + k * 2.); s.y -= t * fall; s = s * g + k * 7.7; vec2 id = floor(s); float z = h(id + k * 13.); if (z > mix(.46, .30, near_)) continue;
    vec2 to = .5 + .30 * (vec2(h(id + 3.), h(id + 9.)) - .5) + .07 * vec2(sin(t * (.8 + z) + z * 60.), cos(t * .7 + z * 40.)); float d = length(fract(s) - to), in_ = inside(to, d), size = near_ > .5 ? .040 + .040 * h(id + 15.) : (.0010 + .00048 * k + .0009 * h(id + 15.) * (.4 + .2 * k)) * g;
    float a = (near_ > .5 ? .20 * smoothstep(size, 0., d) : exp(-d * d / (size * size) * 1.1) * (.55 + .07 * k)) * in_ * mix(.86, 1., light); c = mix(c, mix(mix(c2, vec3(1.), .66), warm, .45 * lit * (1. - light) * exp(-dot(q, q) * 34.)), a); }
  return c; }
// a paper lantern: a round top, sides that draw in to the open foot, the flame seen through the paper. x: the paper, y: its light, z: the glow around
vec3 paper(vec2 e, float one, float beat){ float d2 = dot(e, e); if (d2 > 18.) return vec3(0.); float half_ = e.y < -.45 ? .80 * sqrt(max(1. - pow((-.45 - e.y) / .62, 2.), 0.)) : .80 - .20 * (e.y + .45) / 1.5, d = min(half_ - abs(e.x), 1.05 - e.y); if (e.y < -1.07) d = -1.;
  float in_ = smoothstep(-one, one, d), rib = .5 + .5 * cos(3.1416 * 3. * asin(clamp(e.x / max(half_, .01), -1., 1.)) / 1.5708), light = (.58 + .52 * exp(-dot(e - vec2(0., .72), e - vec2(0., .72)) * 1.15) - .20 * smoothstep(.1, -1., e.y)) * (.93 + .07 * rib) * (1. - .14 * smoothstep(.16, .0, half_ - abs(e.x))) * beat;
  return vec3(in_, light, exp(-d2 * .32) * smoothstep(18., 7., d2) * beat); }
// a balloon: the envelope in stripes, its mouth, ropes and basket. e: from its middle, 1 is its half width
vec4 balloon(vec2 e, float one, vec3 a, vec3 b, float side){ if (abs(e.x) > 1.1 || e.y < -1.1 || e.y > 2.2) return vec4(0.); float u = clamp((e.y - .30) / 1.05, 0., 1.), half_ = e.y < .30 ? sqrt(max(1. - e.y * e.y, 0.)) : mix(.954, .20, u) + .15 * u * (1. - u), in_ = smoothstep(-one, one, min(half_ - abs(e.x), min(1.35 - e.y, e.y + 1.)));
  float turn = asin(clamp(e.x / max(half_, .01), -1., 1.)), f = turn * 2.55, stripe = smoothstep(-one * 2., one * 2., cos(f * 2.4)), band = smoothstep(.34 + one, .34 - one, abs(e.y + .02 + .06 * cos(turn)) * 2.6); vec3 c = mix(b, a, stripe); c = mix(c, mix(a, b, stripe), band * .9); c = mix(c, a, smoothstep(1.16 - one, 1.16 + one, e.y));
  float seam = smoothstep(.10, .0, abs(fract(f * 2.4 / 3.1416) - .5)) * .06; float lit = clamp(.74 + .30 * side * e.x - .26 * e.y - .22 * abs(e.x) * abs(e.x), .0, 1.2); c *= mix(vec3(.62, .62, .78), vec3(1.06, 1.04, .98), lit) * (1. - seam); c += .16 * exp(-dot(e - vec2(.38 * side, -.46), e - vec2(.38 * side, -.46)) * 7.);
  vec4 o = vec4(c, in_); float rope = min(one * .9 - abs(abs(e.x) - mix(.19, .15, clamp((e.y - 1.35) / .4, 0., 1.))), min(e.y - 1.34, 1.74 - e.y)); o = mix(o, vec4(.25, .18, .15, 1.), smoothstep(-one, one, rope) * .8); vec2 q = abs(vec2(e.x, e.y - 1.88)) - vec2(.135, .125); float basket = .045 - length(max(q, 0.)) - min(max(q.x, q.y), 0.); o = mix(o, vec4(mix(vec3(.55, .36, .22), vec3(.80, .58, .36), smoothstep(1.80, 1.74, e.y)) * (.85 + .15 * step(.5, fract(e.y * 13.))), 1.), smoothstep(-one, one, basket)); return o; }
// all that is above the water: what stands still, and what floats. Asked once more, upside down, for the water
vec3 above(vec2 p, float one){ vec4 b = texture2D(base, vec2(p.x / asp, 1. - p.y)); vec3 c = b.rgb; float dusk = day > .5 ? 0. : 1., sun = day > .5 ? 1. : 1. - smoothstep(.25, .75, night);
  if (sun > .01) for (int i = 0; i < 7; i++) { float k = float(i), z = i < 3 ? .15 + .10 * k : .50 + .13 * (k - 3.), s = mix(.020, .092, z * z), wide = asp + .5; vec2 at = vec2(mod((.16 + .295 * k + (k > 3.5 ? .21 : 0.) - (k > 4.5 ? .05 : 0.)) * wide + t * (.0011 + .0026 * z), wide) - .25, .50 - .30 * fract(k * .618 + .31) - .05 * z + .010 * sin(t * (.13 + .02 * k) + k * 2.1)); vec2 e = (p - at) / s; if (abs(e.x) > 1.2 || e.y < -1.2 || e.y > 2.3) continue; float lean = .035 * sin(t * .21 + k * 1.7); e.x += lean * e.y;
    float w = mod(k, 5.); vec3 cloth = w < .5 ? vec3(.93, .42, .36) : w < 1.5 ? vec3(.24, .62, .66) : w < 2.5 ? vec3(.96, .70, .28) : w < 3.5 ? vec3(.52, .44, .78) : vec3(.36, .60, .88); vec4 o = balloon(e, one / s, cloth, w < .5 ? vec3(1., .95, .84) : w < 1.5 ? vec3(.98, .92, .78) : w < 2.5 ? vec3(.90, .44, .34) : w < 3.5 ? vec3(.98, .78, .80) : vec3(1., .97, .92), sign(.30 * asp - at.x));
    o.rgb = mix(o.rgb * mix(mix(c1, vec3(1.), .4), vec3(1.), day), c1, .46 * (1. - z) * (1. - z)); c = mix(c, o.rgb, o.a * sun); }
  if (dusk > .01) for (int g = 0; g < 7; g++) { if (p.y < band[g].x || p.y > band[g].y) continue; for (int i = 0; i < 4; i++) { vec4 f = fly[g * 4 + i]; if (f.w <= 0.) break; float z = f.z, s = mix(.0042, .034, z * z); vec2 e = (p - f.xy) / s; if (dot(e, e) > 18.) continue; float lean = .10 * sin(t * .5 + f.z * 40.); e.x += lean * e.y;
    float beat = .92 + .08 * sin(t * (2.1 + .3 * z) + f.z * 90.); vec3 o = paper(e, one / s, beat), hot = mix(c3, vec3(1., .95, .72), clamp(o.y * 1.25 - .52, 0., 1.)), red = mix(c3, vec3(.96, .34, .16), .72); float there = f.w; c += mix(red, c3, .5) * o.z * (.13 + .15 * z) * there * (1. - o.x); c = mix(c, mix(red, hot, clamp(o.y * 1.35 - .30, 0., 1.)) * (.62 + .46 * o.y), o.x * there * mix(.80, 1., z)); } }
  return c; }
vec3 lake(){ vec2 p = vec2(v.x * asp, v.y); vec4 b = still(); if (b.a < .02) { vec3 c = b.rgb; return c + (1. - day) * night * c3 * .55 * exp(-length(p - vec2(.775 * asp - .010, .752)) * 26.); } float light = max(day, 1. - night), into = v.y - LAKE; vec3 c;
  if (into < 0.) c = above(p, px); else { // the water: what is above, upside down, drawn out and broken by small waves
    float far = 1. / (into * 5. + .16), row = 9. * log(into + .035), small = tn(vec2(p.x * (5. + 2.2 * far) + t * .10, row * 4.2 + t * .55)) - .5, long_ = tn(vec2(p.x * (1.7 + far) - t * .07, row * 1.7 - t * .30)) - .5, amp = smoothstep(0., .10, into); vec2 q = vec2(p.x + (small * .020 + long_ * .022) * amp, LAKE - .004 - into * 1.16 + (small * .030 + long_ * .034) * amp);
    c = above(vec2(q.x, max(q.y, .004)), px * (1.6 + 5. * amp)); vec3 deep = mix(mix(c0, c2, .42) * mix(.52, .92, light), c1, .16); c = mix(c * mix(vec3(.80, .84, .96), vec3(.93, .97, 1.), light), deep, .20 + .34 * smoothstep(.0, .36, into)); float glint = smoothstep(.20, .42, small + .45 * long_); c += mix(c1, c3, .35) * glint * (.05 + .07 * light) * smoothstep(.36, .0, into); c = mix(c, mix(c1, vec3(1.), .4 * light), .45 * exp(-into * 150.) * light + .20 * exp(-into * 60.)); }
  float haze = tn(vec2(p.x * 1.9 - t * .022, v.y * 11. + 2.)) * .62 + tn(vec2(p.x * 4.7 - t * .036, v.y * 26.)) * .38; c = mix(c, mix(c1, vec3(1.), .30 + .30 * light), smoothstep(.34, .84, haze) * exp(-pow(into / .040, 2.)) * mix(.42, .62, light)); 
  if (b.a < .4) c = mix(b.rgb, c, b.a / .4); vec2 l = vec2(p.x - .775 * asp + .010, v.y - .752); float s = .014, beat = .95 + .05 * sin(t * 1.7); vec3 o = paper(vec2(l.x + .06 * sin(t * .8) * (l.y + .04), l.y) / s, px / s, beat); vec3 lamp = mix(mix(vec3(.93, .52, .40), vec3(1., .82, .60), o.y), mix(c3, vec3(1., .94, .74), o.y) * (.5 + .6 * o.y), day > .5 ? 0. : night); float cord = smoothstep(px, 0., abs(l.x) - .0008) * step(-.040, l.y) * step(l.y, -.012); c = mix(c, vec3(.16, .11, .10), cord);
  if (day < .5) c += c3 * night * (.34 * exp(-length(l) * 17.) + .10 * exp(-length(l) * 5.)); c = mix(c, lamp, o.x); return c; }
// a star that flares up and dies down in its own time, the bright ones with a fine cross of light
vec3 gem(vec2 p, float g, float many, float k){ vec2 s = p * g, id = floor(s); float z = h(id + k * 17.3); if (z > many) return vec3(0.);
  float big_ = pow(h(id + k * 3.7 + 1.), 3.2), beat = .5 + .5 * sin(t * (.8 + 2.6 * h(id + 4.4)) + z * 600.); beat = .16 + .84 * beat * beat * beat; vec2 at = vec2(h(id + 6.1 + k), h(id + 8.9 + k)) * .56 + .22, e = fract(s) - at; float in_ = inside(at, length(e)); e /= g * px; float d = length(e); if (d > 46.) return vec3(0.);
  float size = .70 + .95 * big_, core = exp(-d * d / (size * size)) * (.45 + .9 * big_), halo = big_ * .20 * exp(-d / 4.2), reach = 2.2 + 11. * big_ * beat; vec2 a = abs(e);
  float cross_ = smoothstep(.34, .60, big_) * (exp(-a.y * a.y / .55 - a.x / reach) + exp(-a.x * a.x / .55 - a.y / reach)) * .62;
  return mix(vec3(.70, .82, 1.), vec3(1., .88, .70), h(id + 12.7)) * (core + halo + cross_) * beat * in_; }
vec3 twinkle(){ vec4 b = still(); vec2 p = vec2(v.x * asp, v.y); vec3 c = b.rgb; if (b.a < .01) return c;
  c += (gem(p, 6., .62, 1.) * 1.15 + gem(p, 11., .50, 2.) + gem(p + 1.3, 19., .42, 3.) * .85 + gem(p + 2.1, 33., .30, 4.) * .7) * b.a * mix(.65, 1., night) * 1.15;
  for (int i = 0; i < 2; i++) { float j = float(i), k = floor((t + j * 4.7) / 9.) + j * 50., go = fract((t + j * 4.7) / 9.) * 11.; if (go > 1.) continue;
    vec2 a = vec2((.12 + .76 * h(vec2(k, 2.))) * asp, .06 + .28 * h(vec2(k, 5.))), dir = normalize(vec2(h(vec2(k, 7.)) > .5 ? 1. : -1., .30 + .35 * h(vec2(k, 9.)))), e = p - a - dir * go * .5; float along = dot(e, dir), off = abs(dot(e, vec2(-dir.y, dir.x))) / px;
    c += vec3(.90, .95, 1.) * exp(-off * off / 1.7) * smoothstep(-.15, 0., along) * step(along, 0.) * sin(go * 3.14) * b.a; }
  return c; }
void main(){ vec3 c;
  if (kind < .5) { c = day > .5 ? mix(vec3(.72, .81, 1.), vec3(1., .88, .86), smoothstep(.1, 1., v.y)) : bg; c = mix(c, vec3(1., .478, .612), (day > .5 ? .50 : .34) * glow(vec2(.18, .96), vec2(.45), .70)); c = mix(c, vec3(.184, .624, .722), (day > .5 ? .62 : .48) * glow(vec2(.78, 1.), vec2(.60), .72));
    c = mix(c, vec3(.733, .420, .851), (day > .5 ? .56 : .50) * glow(vec2(.92, .08), vec2(.50), .70)); c = mix(c, c0, (day > .5 ? .66 : .56) * glow(vec2(.12, 0.), vec2(.60, .55), .70)); }
  else if (kind < 1.5) { vec2 d = vec2(sin(angle), -cos(angle)); float l = abs(asp * d.x) + abs(d.y); c = mix(c0, c1, clamp(dot((v - .5) * vec2(asp, 1.), d) / l + .5, 0., 1.)); }
  else if (kind < 2.5) c = texture2D(pic, v * fit.zw + fit.xy).rgb;
  else if (kind < 3.5) c = aurora(); else if (kind < 4.5) c = tide(); else if (kind < 5.5) c = drift(); else if (kind < 6.5) c = stars(); else if (kind < 7.5) c = twinkle(); else if (kind < 8.5) c = sea(); else if (kind < 9.5) c = meadow(); else if (kind < 10.5) c = snow(); else c = lake();
  c += (h(v * 911. + .5) - .5) / 160.; // no stripes in the long gradients
  gl_FragColor = vec4(mix(clamp(c, 0., 1.), bg, dim), 1.); }`;
  const WALL_BLUR = `precision highp float; varying vec2 v; uniform sampler2D src; uniform vec2 step_;
void main(){ vec2 p = vec2(v.x, 1. - v.y); vec4 c = texture2D(src, p) * .204; c += (texture2D(src, p + step_ * 1.41) + texture2D(src, p - step_ * 1.41)) * .304; c += (texture2D(src, p + step_ * 3.29) + texture2D(src, p - step_ * 3.29)) * .094; gl_FragColor = c; }`;
  const WALL_COPY = 'precision mediump float; varying vec2 v; uniform sampler2D src; void main(){ gl_FragColor = vec4(texture2D(src, vec2(v.x, 1. - v.y)).rgb, 1.); }';
  // One pane: a rectangle a little larger than it (`grow`: its shadow), so nothing is worked out
  // where there is no pane. p is in the canvas's own CSS pixels; `org` is where the canvas is in
  // the window, `win` the window's size: the wallpaper is found through them.
  const WALL_PANE_VERT = 'attribute vec2 a; uniform vec4 box; uniform vec2 size, grow; varying vec2 p; void main(){ p = mix(box.xy - grow, box.xy + box.zw + grow, a); gl_Position = vec4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., 0., 1.); }';
  const WALL_PANE = `precision highp float; varying vec2 p; uniform sampler2D sharp, soft; uniform vec4 box; uniform float rad, water, fill, clear_, lift, vivid; uniform vec2 org, win; uniform vec3 tint;
vec3 near(vec2 at){ vec2 q = (at + org) / win; q.y = 1. - q.y; vec3 c = mix(texture2D(soft, q).rgb, texture2D(sharp, q).rgb, clear_); return clamp(mix(vec3(dot(c, vec3(.3, .59, .11))), c, vivid), 0., 1.); }
float edge(vec2 m, vec2 hs){ vec2 q = abs(m) - hs + rad; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - rad; }
void main(){ vec2 hs = box.zw * .5, m = p - box.xy - hs; float d = edge(m, hs), cover = clamp(.5 - d, 0., 1.);
  if (water < .5) { gl_FragColor = vec4(near(p) * cover, cover); return; }
  float dark = .20 * exp(-max(edge(m - vec2(0., 7.), hs), 0.) * .11) * step(0., d); vec3 g = vec3(0.);
  if (d <= .6) { vec2 q = abs(m) - hs + rad;
    vec2 n_ = (q.x > 0. && q.y > 0.) ? normalize(q) : (q.x > q.y ? vec2(1., 0.) : vec2(0., 1.)); n_ *= vec2(m.x < 0. ? -1. : 1., m.y < 0. ? -1. : 1.);
    float in_ = -d, band = min(30., min(hs.x, hs.y) * .72), k = 1. - clamp(in_ / band, 0., 1.); float bend = k * k * k;
    vec2 at = p - n_ * bend * band * 1.5;
    if (bend < .001) g = near(p); else g = vec3(near(at - n_ * bend * 5.).r, near(at).g, near(at + n_ * bend * 5.).b);
    g = mix(g, tint, fill * (1. - .45 * bend)); float up = dot(n_, vec2(-.42, -.91));
    float rim = smoothstep(1.9, .3, in_); g += rim * (.09 + .50 * pow(abs(up), 2.4)) * lift; g += bend * (.10 * max(up, 0.) + .055 * max(-up, 0.)) * lift;
    dark = 1. - (1. - dark) * (1. - .22 * smoothstep(1.6, .2, abs(d - .6))); }
  gl_FragColor = vec4(clamp(g, 0., 1.) * cover, cover + dark * (1. - cover)); }`;

  // one canvas with its programs and textures. Contexts cannot share, so each has the wallpaper
  function wallLayer() {
    const canvas = el('canvas');
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const program = (vert, frag) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        gl.attachShader(p, s); gl.deleteShader(s); // goes with the program
      }
      gl.bindAttribLocation(p, 0, 'a');
      gl.linkProgram(p);
      const at = {};
      return { p, u: (name) => (name in at ? at[name] : (at[name] = gl.getUniformLocation(p, name))) };
    };
    const layer = { canvas, gl, tex: {}, pic: null, stale: true, seen: null, made: '', clock: gl.getExtension('EXT_disjoint_timer_query'), asked: null, ms: 0 };
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    layer.noCard = !!info && /swiftshader|llvmpipe|softpipe|basic render|software/i.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
    // all are started before the first is asked about: the driver works on them side by side
    Object.assign(layer, { paper: program(WALL_VERT, WALL_PAPER), blur: program(WALL_VERT, WALL_BLUR), base: program(WALL_VERT, WALL_BASE), rows: program(WALL_VERT, WALL_ROWS), pane: program(WALL_PANE_VERT, WALL_PANE), copy: program(WALL_VERT, WALL_COPY) });
    for (const { p } of [layer.paper, layer.base, layer.rows, layer.blur, layer.pane, layer.copy]) {
      if (gl.getProgramParameter(p, gl.LINK_STATUS)) continue;
      const why = [gl.getProgramInfoLog(p), ...(gl.getAttachedShaders(p) || []).map((x) => gl.getShaderInfoLog(x))].filter(Boolean).join(' ').slice(0, 400) || 'program', lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      throw new Error(why);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    // 256 x 256 random numbers, repeated: the fine detail of the living wallpapers
    const grain = new Uint8Array(256 * 256 * 4); let seed = 20261223;
    for (let i = 0; i < grain.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; grain[i] = seed >>> 24; }
    layer.grain = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, layer.grain);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, grain);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // the graphics card was reset or taken away: plain CSS until it is back
    const mine = () => wall.back === layer || wall.cards === layer;
    canvas.addEventListener('webglcontextlost', (e) => { if (!mine()) return; e.preventDefault(); wall.gl = null; document.body.classList.remove('wall-gl'); if (wall.hold) wall.hold.remove(); });
    canvas.addEventListener('webglcontextrestored', () => { if (!mine()) return; wallClose(); lookApply(); });
    return layer;
  }
  const wallLose = (layer) => { if (!layer) return; layer.canvas.remove(); const lose = layer.gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }; // frees its memory now, not at some later clean-up
  // The cards' layer is only there for Glass and Water
  function wallOpen() {
    if (wall.broken || (wall.back && !wall.gl)) return false; // it will not work here; or lost, and not back yet
    const glass = lookNow() !== 'current';
    try {
      if (!wall.back) {
        const back = wallLayer();
        if (!back) throw new Error('no WebGL');
        Object.assign(wall, { back, gl: back.gl, slow: 0, lay: true, noCard: back.noCard });
        wallStep(wall.level);
        wall.box.append(back.canvas);
        wall.watch = new ResizeObserver((all) => wallLater(all.some((x) => x.target === wall.box)));
        wall.watch.observe(wall.box);
        wall.watch.observe($('#view')); // the sheet a section lies on
        wall.changes = new MutationObserver(() => { wall.lay = true; });
        wall.changes.observe($('#view'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
      }
      if (glass && !wall.cards) {
        wall.cards = wallLayer();
        if (!wall.cards) throw new Error('no second WebGL');
        wall.hold = el('div', 'wall-cards'); wall.hold.setAttribute('aria-hidden', 'true'); wall.hold.append(wall.cards.canvas);
      } else if (!glass && wall.cards) { wall.hold.remove(); wallLose(wall.cards); wall.cards = wall.hold = wall.move = null; }
    } catch (e) { // the graphics driver will not have it: plain CSS
      console.warn('wall', e);
      wall.broken = true;
      wallClose();
      return false;
    }
    return true;
  }
  function wallClose() {
    cancelAnimationFrame(wall.raf); cancelAnimationFrame(wall.timer); clearTimeout(wall.settle); clearInterval(wall.day);
    if (wall.watch) wall.watch.disconnect();
    if (wall.changes) wall.changes.disconnect();
    if (wall.hold) wall.hold.remove();
    const { back, cards } = wall;
    Object.assign(wall, { gl: null, back: null, cards: null, hold: null, raf: 0, timer: 0, settle: 0, day: 0, watch: null, changes: null, fixed: [], move: null, follow: 0 });
    wallLose(back); wallLose(cards);
  }
  // The Desktop is made anew when something on it changes: the canvas goes back in at once, with
  // the picture it had, so there is no frame without cards.
  function wallHang() {
    const wrap = lookNow() !== 'current' && state.mode === 'desktop' ? document.querySelector('#view > .dt-wrap') : null;
    if (!wall.hold) return null;
    if (!wrap) wall.hold.remove(); else if (wall.hold.parentNode !== wrap) wrap.append(wall.hold);
    return wrap;
  }
  // a texture that can be drawn into, made again when its size changes
  function wallTarget(layer, name, w, h) {
    const gl = layer.gl, was = layer.tex[name];
    if (was && was.w === w && was.h === h) return was;
    if (was) { gl.deleteTexture(was.tex); gl.deleteFramebuffer(was.fb); }
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return (layer.tex[name] = { tex, fb, w, h });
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
  async function wallPicture(layer, file, asp) {
    const key = `${file}|${asp.toFixed(3)}`;
    if (layer.pic && layer.pic.key === key) return;
    layer.pic = { key, ready: false };
    const gl = layer.gl, mine = layer.pic, open = () => wall.back === layer || wall.cards === layer;
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = api.mediaUrl(file);
      await img.decode();
      if (!open() || layer.pic !== mine) return; // closed, or another picture chosen, meanwhile
      const c = document.createElement('canvas');
      c.width = Math.min(WALL_PIC_W, Math.round(img.naturalHeight * asp), img.naturalWidth) || 1;
      c.height = Math.max(1, Math.round(c.width / asp));
      const k = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
      c.getContext('2d').drawImage(img, (c.width - img.naturalWidth * k) / 2, (c.height - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
      const t = wallTarget(layer, 'pic', c.width, c.height);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      c.width = c.height = 0;
      mine.ready = true;
      wallLater(true);
    } catch (e) {
      console.warn('wall picture', e);
      if (open()) { wallClose(); document.body.classList.remove('wall-gl'); }
    }
  }

  // ----- drawing -----
  const wallStale = () => { for (const layer of [wall.back, wall.cards]) if (layer) layer.stale = true; };
  // `true`: the wallpaper itself has changed. 'scroll': the panes are where they were on the page
  function wallLater(what) {
    if (!wall.gl) return;
    if (what === true) wallStale();
    if (what !== 'scroll') wall.lay = true;
    if (!wall.raf) wall.raf = requestAnimationFrame(wallDraw);
  }
  // cards are gliding to new places for this long: measured again on every frame until then
  function wallFollow(ms) { if (!wall.gl) return; wall.follow = Math.max(wall.follow, performance.now() + ms); wallLater(); }
  // the frame of the video that is showing now, as a texture
  function wallFilm(layer) {
    const node = wall.media && wall.media.key.startsWith('video') ? wall.media.node : null, { gl } = layer;
    if (!node || node.readyState < 2 || !node.videoWidth) return null;
    if (!layer.film) {
      layer.film = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, layer.film);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    gl.bindTexture(gl.TEXTURE_2D, layer.film);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, node); } catch (e) { console.warn('wall video', e); setTimeout(() => { wallClose(); document.body.classList.remove('wall-gl'); }, 0); return null; } // plain CSS glass over it
    return { tex: layer.film, asp: node.videoWidth / node.videoHeight };
  }
  function wallCommon(layer, u, { kind, cols, asp, night, light, t, h }) {
    const { gl } = layer;
    cols.forEach((c, i) => gl.uniform3f(u(`c${i}`), ...c));
    for (const [name, v] of [['kind', kind], ['t', t], ['asp', asp], ['night', night], ['px', 1 / h], ['day', light ? 1 : 0]]) gl.uniform1f(u(name), v);
    if (kind > 10.5 && u('fly[0]')) { const f = Wall.lanterns(t, asp, light ? 0 : night); gl.uniform4fv(u('fly[0]'), f.fly); gl.uniform2fv(u('band[0]'), f.band); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, layer.grain); gl.uniform1i(u('noise'), 1);
  }
  // what a living wallpaper is put together from: the part that stands still, when its size or
  // colours are others than last time, and the aurora's columns for this moment
  function wallParts(layer, to, at) {
    const { gl } = layer, draw = (prog, target) => { gl.useProgram(prog.p); gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb); gl.viewport(0, 0, target.w, target.h); wallCommon(layer, prog.u, { ...at, h: to.h }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    const key = JSON.stringify([to.w, to.h, at.kind, at.cols, at.night, at.light]);
    if (at.kind !== 5 && layer.made !== key) { draw(layer.base, wallTarget(layer, 'base', to.w, to.h)); if (at.kind === 6 && !at.light) draw(layer.rows, wallTarget(layer, 'rows', Math.ceil(to.w * WALL_GAS), Math.ceil(to.h * WALL_GAS))); layer.made = key; }
    if (at.kind === 3) draw(layer.rows, wallTarget(layer, 'rows', to.w, 6));
  }
  function wallPartsUsed(layer, u) {
    const { gl, tex } = layer;
    [['base', 2], ['rows', 3]].forEach(([name, i]) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[name] ? tex[name].tex : null); gl.uniform1i(u(name), i); });
  }
  function wallPaper(layer, w, h) {
    const gl = layer.gl, bg = wallBg(), asp = w / h, live = bg.kind === 'live';
    if (bg.kind === 'image') { wallPicture(layer, bg.file, asp); if (!layer.pic || !layer.pic.ready) return false; }
    const film = bg.kind === 'video' ? wallFilm(layer) : null;
    if (bg.kind === 'video' && !film) return false;
    // seen by itself, or through clear glass: every pixel. Seen softly: fewer do as well
    const sharp = (live && layer === wall.back) || wallGlass().clear > 0.25, light = wallLight();
    const wide = Math.max(64, Math.min(w * Math.min(2, window.devicePixelRatio || 1) * wall.scale, bg.kind === 'default' || bg.kind === 'gradient' ? 480 : !sharp ? WALL_BEHIND_W : bg.kind === 'image' ? WALL_PIC_W : WALL_FULL_W));
    const to = wallTarget(layer, 'sharp', Math.round(wide), Math.max(1, Math.round(wide / asp)));
    const hour = wallHour(bg), kind = live ? 3 + Wall.LIVE.findIndex(([k]) => k === bg.live) : bg.kind === 'image' || film ? 2 : bg.kind === 'gradient' ? 1 : 0;
    const cols = live ? Wall.colours(bg.live, hour, light).map((c) => c.map((x) => x / 255)) : [bg.kind === 'gradient' ? wallRgb(bg.a) : wallVar('--accent'), wallRgb(bg.b), [0, 0, 0], [0, 0, 0]];
    const night = live ? (light ? (bg.live === 'twinkle' ? 1 : 0) : Wall.night(hour)) : 0;
    if (live) wallParts(layer, to, { kind, cols, asp, night, light, t: wall.time });
    const { p, u } = layer.paper;
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb);
    gl.viewport(0, 0, to.w, to.h);
    wallCommon(layer, u, { kind, cols, asp, night, light, t: wall.time, h: to.h });
    gl.uniform3f(u('bg'), ...wallVar('--bg'));
    gl.uniform1f(u('angle'), bg.angle * Math.PI / 180);
    gl.uniform1f(u('dim'), bg.kind === 'default' ? 0 : wallDim(bg));
    const part = film ? film.asp / asp : 1; // a video covers the window: what sticks out is cut off
    gl.uniform4f(u('fit'), ...(part > 1 ? [(1 - 1 / part) / 2, 0, 1 / part, 1] : [0, (1 - part) / 2, 1, part]));
    wallPartsUsed(layer, u);
    gl.activeTexture(gl.TEXTURE0);
    if (bg.kind === 'image') gl.bindTexture(gl.TEXTURE_2D, layer.tex.pic.tex); else if (film) gl.bindTexture(gl.TEXTURE_2D, film.tex); else gl.bindTexture(gl.TEXTURE_2D, null);
    gl.uniform1i(u('pic'), 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }
  // a blur `x`, `y` wide in the pixels of what is drawn on, from one texture into another
  function wallPass(layer, from, to, x, y) {
    const { gl } = layer, { p, u } = layer.blur;
    gl.useProgram(p);
    gl.uniform1i(u('src'), 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb);
    gl.viewport(0, 0, to.w, to.h);
    gl.uniform2f(u('step_'), x / to.w, y / to.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // `radius` in the page's pixels. In between it is made smaller in two steps, so that a star does
  // not blink as it falls between the pixels that are looked at
  function wallBlur(layer, name, from, w, h, less, k) {
    const sw = Math.max(16, Math.round(w / less)), sh = Math.max(16, Math.round(h / less));
    let src = from;
    if (from.w > sw * 2.4) { const mw = Math.round(Math.sqrt(from.w * sw)), mh = Math.round(Math.sqrt(from.h * sh)), a = wallTarget(layer, `${name}-a`, mw, mh), b = wallTarget(layer, `${name}-b`, mw, mh); wallPass(layer, from, a, 0.4, 0); wallPass(layer, a, b, 0, 0.4); src = b; }
    const a = wallTarget(layer, name, sw, sh), b = wallTarget(layer, `${name}-2`, sw, sh);
    wallPass(layer, src, b, k, 0); wallPass(layer, b, a, 0, k); wallPass(layer, a, b, 1.6 * k, 0); wallPass(layer, b, a, 0, 1.6 * k);
    return a;
  }
  function wallSoften(layer, w, h) {
    const bg = wallBg(), own = bg.kind === 'default' || bg.kind === 'gradient' ? 0 : bg.blur;
    // the blur you set for the background itself; about four pixels wide for each `k`
    if (own) { const less = Math.max(1, Math.min(8, own / 6)); layer.seen = wallBlur(layer, 'seen', layer.tex.sharp, w, h, less, own / less / 3.8); } else layer.seen = layer.tex.sharp;
    wallBlur(layer, 'soft', layer.seen, w, h, WALL_SOFT, wallGlass().k);
  }
  // where the panes are: the fixed ones in the window, the cards on the page they scroll with
  function wallMeasure() {
    const corner = (n, r) => Math.min(parseFloat(getComputedStyle(n).borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
    const look = lookNow();
    wall.fixed = []; wall.move = null; wall.lay = false; wall.measured = performance.now();
    if (look === 'current') return;
    for (const n of document.querySelectorAll(WALL_FIXED)) {
      const r = n.getBoundingClientRect();
      if (r.width >= 8 && r.height >= 8) wall.fixed.push([r.left, r.top, r.width, r.height, corner(n, r)]);
    }
    const wrap = wallHang();
    if (!wrap) return;
    const at = wrap.getBoundingClientRect(), top = at.top - wrap.scrollTop, end = wall.hold.previousElementSibling, panes = [];
    for (const n of wrap.querySelectorAll(WALL_CARDS)) {
      const r = n.getBoundingClientRect();
      if (r.width >= 8 && r.height >= 8 && panes.length < WALL_PANES) panes.push([r.left - at.left, r.top - top, r.width, r.height, corner(n, r)]);
    }
    // as tall as the page without it, so that it adds nothing to scroll to
    const tall = Math.max(wrap.clientHeight, end ? Math.floor(end.getBoundingClientRect().bottom - top) : 0);
    wall.hold.style.height = `${tall}px`;
    wall.move = { wrap, panes, left: at.left, top: at.top, w: wrap.clientWidth, h: wrap.clientHeight, tall };
  }
  function wallPanesOn(layer, panes, size, org, win) {
    const { gl } = layer, { p, u } = layer.pane, light = document.body.classList.contains('light'), c = lookClear(), water = lookNow() === 'water';
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, layer.tex.soft.tex); gl.uniform1i(u('soft'), 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, layer.seen.tex); gl.uniform1i(u('sharp'), 0);
    gl.uniform2f(u('size'), ...size); gl.uniform2f(u('org'), ...org); gl.uniform2f(u('win'), ...win);
    gl.uniform2f(u('grow'), water ? 27 : 1, water ? 38 : 1);
    gl.uniform1f(u('water'), water ? 1 : 0);
    gl.uniform3f(u('tint'), ...wallVar('--panel'));
    gl.uniform1f(u('fill'), { clear: 0.30, balanced: 0.46, frosted: 0.64 }[c] + (light ? 0.08 : 0));
    gl.uniform1f(u('clear_'), wallGlass().clear);
    gl.uniform1f(u('lift'), light ? 1.5 : 1);
    gl.uniform1f(u('vivid'), water ? 1.42 : 1.6);
    gl.enable(gl.BLEND);
    for (const b of panes) { gl.uniform4f(u('box'), b[0], b[1], b[2], b[3]); gl.uniform1f(u('rad'), b[4]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.BLEND);
  }
  // the canvas in its own pixels, ready to be drawn on
  function wallSheet(layer, w, h) {
    const k = Math.min(2, window.devicePixelRatio || 1) * wall.scale, cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k)), { canvas, gl } = layer;
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
  }
  function wallDrawBack(w, h) {
    const layer = wall.back, { gl } = layer;
    wallSheet(layer, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (wallBg().kind === 'live') { // the others are elements and CSS behind this canvas
      gl.useProgram(layer.copy.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, layer.seen.tex); gl.uniform1i(layer.copy.u('src'), 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (wall.fixed.length) wallPanesOn(layer, wall.fixed, [w, h], [0, 0], [w, h]);
  }
  function wallDrawCards(w, h) {
    const layer = wall.cards, { gl, canvas } = layer, m = wall.move;
    const tall = Math.min(m.tall, m.h + 2 * WALL_SPARE), at = m.wrap.scrollTop, y = Math.round(Math.max(0, Math.min(m.tall - tall, at - WALL_SPARE)));
    wallSheet(layer, m.w, tall);
    if (m.drawnW !== m.w || m.drawnH !== tall) { canvas.style.width = `${m.w}px`; canvas.style.height = `${tall}px`; m.drawnW = m.w; m.drawnH = tall; }
    canvas.style.transform = `translateY(${y}px)`;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const seen = m.panes.filter((b) => b[1] + b[3] > y - 40 && b[1] < y + tall + 40).map((b) => [b[0], b[1] - y, b[2], b[3], b[4]]);
    wallPanesOn(layer, seen, [m.w, tall], [m.left, m.top - at + y], [w, h]);
  }
  function wallDraw(now) {
    wall.raf = 0;
    if (!wall.gl || !wall.box || !wall.box.isConnected) return;
    const w = window.innerWidth, h = window.innerHeight;
    if (!w || !h) return;
    const lay = wall.lay || now - wall.measured > WALL_LOOK_MS || (wall.move && !wall.move.wrap.isConnected);
    if (lay) wallMeasure();
    const { back, cards } = wall, desk = !!wall.move && !!cards;
    wallPace(now);
    for (const layer of [back, desk ? cards : null]) {
      if (!layer) continue;
      const again = layer.stale || lay || layer === cards;
      const ok = wallTimed(layer, () => {
        if (layer.stale) { if (!wallPaper(layer, w, h)) return false; wallSoften(layer, w, h); layer.stale = false; }
        if (again) { if (layer === back) wallDrawBack(w, h); else wallDrawCards(w, h); }
        return true;
      });
      if (!ok) return;
    }
    wall.draws++;
    wall.panes = wall.fixed.length + (desk ? wall.move.panes.length : 0);
    if (now < wall.follow) wallLater();
  }
  // How long the graphics card works on a drawing (`layer.ms`), where it can say so: every tenth
  // is timed, and the answer is fetched later, when it is there. Nothing waits for it.
  function wallTimed(layer, draw) {
    const { gl, clock } = layer;
    if (!clock) return draw();
    if (layer.asked && clock.getQueryObjectEXT(layer.asked, clock.QUERY_RESULT_AVAILABLE_EXT)) {
      const ms = clock.getQueryObjectEXT(layer.asked, clock.QUERY_RESULT_EXT) / 1e6;
      if (!gl.getParameter(clock.GPU_DISJOINT_EXT) && ms > 0) layer.ms = layer.ms ? layer.ms * 0.7 + ms * 0.3 : ms;
      clock.deleteQueryEXT(layer.asked); layer.asked = null;
    }
    if (layer.asked || wall.draws % 10) return draw();
    layer.asked = clock.createQueryEXT();
    clock.beginQueryEXT(clock.TIME_ELAPSED_EXT, layer.asked);
    try { return draw(); } finally { clock.endQueryEXT(clock.TIME_ELAPSED_EXT); }
  }
  const wallMs = () => (wall.back && wall.back.ms || 0) + (wall.move && wall.cards && wall.cards.ms || 0);
  function wallStep(level) {
    wall.level = level; wall.since = performance.now(); wall.slow = 0;
    const [every, scale] = wall.noCard ? WALL_NO_CARD : WALL_STEPS[level];
    if (scale !== wall.scale && wall.gl) wallStale();
    wall.every = every; wall.scale = scale;
  }
  // Too much work for the graphics card, or drawings that come much later than they were asked for,
  // many times over: a step down. After a while a step up is tried again, if there is room for it,
  // since the computer may only have been busy with something else.
  function wallPace(now) {
    const gap = now - wall.prev, ms = wallMs();
    wall.prev = now;
    if (!wall.timer || wall.noCard || gap > 500 || wall.blurred || now < wall.busy) { wall.slow = 0; return; }
    wall.slow = gap > wall.due + WALL_SLOW_MS || ms > wall.due * WALL_SHARE ? wall.slow + 1 : Math.max(0, wall.slow - 1);
    if (wall.slow > 15) { if (wall.level < WALL_STEPS.length - 1) { if (wall.up) wall.again *= 2; wall.up = false; wallStep(wall.level + 1); } else wall.slow = 0; } else if (wall.level && now - wall.since > wall.again) {
      if (ms && ms > WALL_STEPS[wall.level - 1][0] * WALL_SHARE * 0.8) { wall.since = now; return; } // no room for it
      wall.up = true; wallStep(wall.level - 1);
    }
  }
  // The living wallpaper's clock: wherever it can be seen, and motion is allowed. Nothing
  // you do stops it, another window neither (it may be beside Helium, or be a dialog of Helium's own). Stage and the lock screen cover it whole.
  const wallFront = () => !!wall.box && wall.box.isConnected && !document.hidden && !calmMotion() && !document.querySelector('body.stage, .lock-screen');
  const wallMoves = () => !!wall.gl && ['live', 'video'].includes(wallBg().kind) && wallFront();
  function wallRun() {
    clearInterval(wall.day);
    wall.day = wallBg().kind === 'live' ? setInterval(() => wallLater(true), WALL_DAY_MS) : 0; // the light of the day moves on even when nothing else does
    const film = wall.media && wall.media.key.startsWith('video') ? wall.media.node : null;
    if (film) { if (wallFront()) { if (film.paused) film.play().catch(() => {}); } else if (!film.paused) film.pause(); }
    if (wall.timer || !wallMoves()) return;
    wall.last = wall.frame = performance.now(); wall.skip = 0;
    const step = () => {
      const now = performance.now(), gap = now - wall.frame;
      wall.frame = now;
      if (gap > 3 && gap < 25) wall.hz += (gap - wall.hz) * 0.04; // how long one frame of this screen is
      wall.timer = requestAnimationFrame(step);
      wall.due = wall.blurred ? Math.max(WALL_BEHIND_MS, wall.every) : state.mode === 'desktop' ? wall.every : Math.max(WALL_ELSEWHERE_MS, wall.every);
      if (state.settings.wallPace === 'calm') wall.due = Math.max(1000 / 30, wall.due);
      // counted in frames, so that they are evenly apart; by the clock when the page itself is slow
      if (++wall.skip < Math.round(wall.due / wall.hz) && now - wall.last < wall.due + wall.hz) return;
      wall.skip = 0;
      if (!wallMoves()) { cancelAnimationFrame(wall.timer); wall.timer = 0; return; }
      wall.time += Math.min(2, (now - wall.last) / 1000);
      wall.last = now;
      wallStale();
      cancelAnimationFrame(wall.raf); wallDraw(now); // at once: this is a frame of the screen
    };
    wall.timer = requestAnimationFrame(step);
  }

  function wireLooks() {
    document.addEventListener('scroll', (e) => {
      wall.busy = performance.now() + WALL_BUSY_MS;
      if (wall.gl && wall.move && e.target === wall.move.wrap) wallLater('scroll'); // what is seen through the cards
    }, { passive: true, capture: true });
    document.addEventListener('pointerdown', () => { wall.busy = Math.max(wall.busy, performance.now() + WALL_PRESS_MS); }, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wallLater(true); wallRun(); });
    // a press into a player or another page inside Helium takes the focus from this one, not from the app
    window.addEventListener('blur', () => setTimeout(() => { wall.blurred = !document.hasFocus(); }, 0));
    window.addEventListener('focus', () => { wall.blurred = false; });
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
  window.heliumDiagnostics.wall = () => ({ look: lookNow(), on: !!wall.box && wall.box.isConnected, gl: !!wall.gl, broken: wall.broken, draws: wall.draws, panes: wall.panes || 0, moving: !!wall.timer, every: wall.every, level: wall.level, ms: wallMs(), hz: wall.hz, noCard: wall.noCard, size: wall.back ? [wall.back.canvas.width, wall.back.canvas.height, wall.back.tex.sharp ? wall.back.tex.sharp.w : 0] : null, film: !!(wall.media && wall.media.key.startsWith('video') && !wall.media.node.paused), time: wall.time, scale: wall.scale, waiting: !!wall.raf, kind: wallBg().kind });
  // the colour on the screen at a point, for the in-app test: drawn and read in one go
  window.heliumDiagnostics.wallPixel = (x, y) => {
    if (!wall.gl) return null;
    cancelAnimationFrame(wall.raf); wall.lay = true; wallDraw(performance.now());
    const read = ({ gl, canvas }, px, py, w, h) => { const out = new Uint8Array(4); gl.readPixels(Math.round(px * canvas.width / w), canvas.height - 1 - Math.round(py * canvas.height / h), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out); return [...out]; };
    const under = read(wall.back, x, y, window.innerWidth, window.innerHeight), m = wall.move;
    if (!m || !wall.cards || x < m.left || x >= m.left + m.w || y < m.top || y >= m.top + m.h) return under;
    const c = wall.cards.canvas, r = c.getBoundingClientRect(), over = read(wall.cards, x - r.left, y - r.top, r.width, r.height);
    return under.map((v, i) => (i === 3 ? 255 : Math.round(over[i] + v * (1 - over[3] / 255))));
  };
  // how far the drawn cards are from the page's own, in px: 0 while scrolling and bouncing
  window.heliumDiagnostics.wallOff = () => { const m = wall.move, n = m && m.wrap.querySelector('.hd-card'); if (!n) return null; const p = m.panes[[...m.wrap.querySelectorAll(WALL_CARDS)].filter((x) => { const r = x.getBoundingClientRect(); return r.width >= 8 && r.height >= 8; }).indexOf(n)], hold = wall.hold.getBoundingClientRect(), r = n.getBoundingClientRect(); return Math.hypot(hold.left + p[0] - r.left, hold.top + p[1] - r.top); };
  window.heliumDiagnostics.wallFocus = (on) => { wall.blurred = !on; };
  // as on a computer with a graphics card, for looking at it on one without
  window.heliumDiagnostics.wallFull = () => { wall.noCard = false; wallStep(0); wall.lay = true; wallLater(true); };
  // small pictures of the living wallpapers for the choice of background, drawn once for each theme
  const wallThumbs = new Map();
  function wallThumb(id) {
    const light = wallLight();
    if (wallThumbs.has(`${id}${light}`)) return wallThumbs.get(`${id}${light}`);
    let layer = null;
    try { layer = wall.broken ? null : wallLayer(); } catch { /* the plain colours are shown instead */ }
    if (!layer) return '';
    const { gl, canvas } = layer, to = { w: 320, h: 180 };
    canvas.width = to.w; canvas.height = to.h;
    Wall.LIVE.forEach(([k], i) => {
      const at = { kind: 3 + i, cols: Wall.colours(k, light ? 12 : 22, light).map((c) => c.map((x) => x / 255)), asp: 16 / 9, night: light ? (k === 'twinkle' ? 1 : 0) : 1, light, t: 40 }, { p, u } = layer.paper;
      wallParts(layer, to, at);
      gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, to.w, to.h);
      wallCommon(layer, u, { ...at, h: to.h }); wallPartsUsed(layer, u);
      gl.uniform1f(u('dim'), 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.uniform1i(u('pic'), 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      wallThumbs.set(`${k}${light}`, canvas.toDataURL('image/jpeg', 0.86));
    });
    wallLose(layer);
    return wallThumbs.get(`${id}${light}`);
  }
