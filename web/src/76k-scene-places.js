  // ---------- places (3.7.1) ----------
  // Painted by web/places.js as the cities are by web/cities.js. The moving parts of three of them are in files of their own:
  // 76f (Rainy town), 76h (Hidden valley), 76i (Desert oasis); all of them are put together here.
  // Painted night and River lights: web/places.js draws them and web/brushes.js turns them into strokes, once, in the worker of the cities.
  // Here the paint itself moves: along its strokes in the sky and on the water (`flow`: rg where to, b in the wind, a how much it glitters),
  // stars and lamps glow a little brighter and darker, slowly, and what passes by goes over it (pass, as in the cities).
  // A place never takes paint from something else: a sample from behind another part of the mask is left out.
  const PLACE_FLOWS = `vec4 from(vec2 s){ return texture2D(base, vec2(s.x, 1. - s.y)); }
vec3 paint(vec2 s, float a, vec3 own){ vec4 c = from(s); return mix(own, c.rgb, smoothstep(.12, .05, abs(c.a - a))); }
vec3 scene(){ vec4 what = still(); vec2 at = artAt(v), p = vec2(at.x * ART, at.y); vec3 c = what.rgb; float a = what.a; vec4 m = texture2D(flow, at); vec2 run = (m.rg * 255. - 128.) / 127., one = max(asp / ART, 1.) * vec2(1. / asp, 1.);
  float gust = tn(vec2(p.x * 1.6 - t * .42, 3.5)) - .5, wind = m.b * (.55 * sin(t * 1.15 + p.x * 5. + p.y * 3.) + 1.5 * gust); vec2 s = v + vec2(wind, .22 * abs(wind)) * .012 * one;
  if (dot(run, run) > .0004) { // the paint runs a little way and starts again; two that take turns, each unseen when it jumps back
    float k = t / 9. + .35 * tn(p * 5.), x = fract(k), y = fract(k + .5); vec2 d = run * .060 * one; c = mix(paint(s - d * (x - .5), a, c), paint(s - d * (y - .5), a, c), smoothstep(.15, .85, abs(x * 2. - 1.))); } else if (m.b > .01) c = paint(s, a, c);
  float spark = tn(p * 26. + vec2(t * .5, -t * .32)) * .7 + .3 * sin(t * .9 + p.x * 61. + p.y * 37.); c *= 1. + m.a * (.30 * spark - .04); c += texture2D(lamps, at).rgb * (.34 + .05 * sin(t * .55 + p.x * 9.)) * smoothstep(.98, .72, a);
  c = pass(c, p, a); return falls(c, p); }
`;
  const PLACE_CLEAR = `const float AIR = 0.;
vec3 falls(vec3 c, vec2 p){ return c; }
vec3 afloat(vec3 w, vec2 p, float into, float ice){ return w; }`;
  const SCENE_PNIGHT = sceneCity('pnight', '.668', CITY_NO_LIGHTS, PLACE_CLEAR, CITY_STILL, PLACE_FLOWS);
  const SCENE_PRIVER = sceneCity('priver', '(x > .600 ? .590 + (x - .600) * .3229 : .608 + .030 * smoothstep(.56, -.05, x))', CITY_NO_LIGHTS, PLACE_CLEAR, CITY_STILL, PLACE_FLOWS);
  const SCENE_VALLEY = sceneCity('valley', '.9', CITY_NO_LIGHTS, PLACE_CLEAR, CITY_STILL, VALLEY_BODY);
  const SCENE_OASIS = sceneCity('oasis', '.722', CITY_NO_LIGHTS, PLACE_CLEAR, CITY_STILL, OASIS_BODY);
  const SCENE_PMILL = sceneCity('pmill', '.9', CITY_NO_LIGHTS, PLACE_CLEAR, CITY_STILL, PLACE_FLOWS);
  const SCENE_RAIN = sceneCity('rain', '.6', CITY_NO_LIGHTS, PLACE_CLEAR, CITY_STILL, TOWN_BODY);
  // Firefly meadow: seeds in the air by day, and slow shadows of clouds; at night the fireflies, each on a small round of its own, which light
  // up and go out again over some seconds, never all at once
  const MEADOW_AIR = `const float AIR = 0.;
vec3 falls(vec3 c, vec2 p){ float a = still().a, ground = smoothstep(.80, .74, a), cloud = tn(vec2(p.x * 1.5 - t * .010, p.y * 4.4)) * .68 + tn(vec2(p.x * 4.1 - t * .019, p.y * 11.)) * .32; c *= 1. - .17 * day * smoothstep(.46, .70, cloud) * ground;
  float mist = tn(vec2(p.x * 2.1 - t * .011, p.y * 18. + 2.)) * .62 + tn(vec2(p.x * 5.4 - t * .018, p.y * 40.)) * .38; c = mix(c, mix(c1, vec3(1.), .10 + .30 * day), smoothstep(.36, .80, mist) * exp(-pow((p.y - .598) / .022, 2.)) * mix(.55, .42, day) * smoothstep(.3, .6, a));
  for (int i = 0; i < 5; i++) { float k = float(i), z = k / 4., w = mix(.062, .21, z * z + .1 * z); vec2 q = vec2(p.x + k * 3.7, p.y - .5) / w; q.y += h(vec2(floor(q.x), k + 60.)); vec2 id = floor(q); float u = h(id + k * 17.), e = h(id + k * 31. + 5.), o = h(id + k * 47. + 9.); float base = .5 + (id.y + .5 - h(vec2(id.x, k + 60.))) * w, here = step(mix(.575, .60, z), base) * step(base, mix(.640, .96, z)) * step(day > .5 ? .66 : .24 + .16 * z, e); if (here < .5) continue;
    vec2 at = .5 + .17 * vec2(sin(t * (.10 + .08 * e) + o * 6.3) + .5 * sin(t * .23 + u * 6.3), sin(t * (.12 + .07 * u) + e * 6.3) + .4 * sin(t * .19 + o * 6.3)); float r = length(q - id - at) * w, size = mix(.0011, .0042, z);
    if (day > .5) { c = mix(c, vec3(1.), .70 * smoothstep(size * .8, size * .3, r)); continue; }
    float on_ = pow(.5 + .5 * sin(t * (.42 + .30 * e) + u * 6.3), 2.) * mix(.55, 1., night); vec3 glow = mix(vec3(.72, 1., .36), vec3(1., .92, .46), o); float soft = max(0., 1. - r / (w * .24)); c += glow * on_ * (1.2 * smoothstep(size, size * .3, r) + .46 * exp(-r * r / (size * size * 14.)) + .17 * soft * soft); }
  return c; }
vec3 afloat(vec3 w, vec2 p, float into, float ice){ return w; }`;
  const SCENE_BLOSSOM = sceneCity('blossom', '.664', CITY_NO_LIGHTS, BLOSSOM_AIR, CITY_STILL);
  const SCENE_MEADOW = sceneCity('meadow', '.99', CITY_NO_LIGHTS, MEADOW_AIR, CITY_STILL, PLACE_FLOWS);
  const SCENE_PLAVENDER = sceneCity('plavender', '.9', CITY_NO_LIGHTS, PLACE_CLEAR, CITY_STILL, PLACE_FLOWS);
  const SCENE_PWHEAT = sceneCity('pwheat', '.9', CITY_NO_LIGHTS, PLACE_CLEAR, CITY_STILL, PLACE_FLOWS);
