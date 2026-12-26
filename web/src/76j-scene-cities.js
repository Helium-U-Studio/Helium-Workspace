  // ---------- cities (3.7.0; Damascus and all that passes by 3.7.1) ----------
  // Drammen, New York and Damascus: web/cities.js paints one, by day, at sunset or at night, as wide as the screen is (up to 3840), in a
  // worker of its own, so that nothing stops meanwhile. From then on the shader does what moves: the water with all that lies in it upside
  // down, thin ice, smoke from the roofs, haze, snow, and over Drammen the northern lights. The lights themselves stand still.
  // In each city something passes slowly: boats, an airship, cars, birds, a flag, a kite. They are on one sheet of small
  // pictures; where each is comes from Cities.passers, once a drawing, and back again after Cities.ROUND seconds.
  // mask (and the a of `base`): 1 sky, .7 things on land, .4 water, 0 what stands in front.
  const CITY_W = 3840, CITY_LEAST_W = 1280, CITY_SMALL_W = 960; // the widest, the narrowest, and what is enough behind glass
  const CITY_UNITS = { city: 4, mask: 5, lamps: 6, back: 7, lback: 4, pieces: 3, flow: 5 }; // `city` is only for what stands still, `lback` only for what moves; no scene uses `mask` and `flow` in one program
  const CITY_BODY = `vec3 scene(){ vec4 what = still(); vec2 at = artAt(v), p = vec2(at.x * ART, at.y); vec3 c = what.rgb; float a = what.a, light = 1. - night * .75, into = p.y - shore(p.x);
  float air = smoothstep(.72, .95, a); if (air > .004) c += lights(p) * air; c += texture2D(lamps, at).rgb * (.42 + .10 * night) * (.97 + .03 * sin(t * 1.7 + p.x * 40.)) * smoothstep(.98, .72, a);
  c += vec3(.10, .62, .42) * night * .05 * (1. - air) * smoothstep(.30, .70, tn(vec2(p.x * 1.6 - t * .02, 4.))) * smoothstep(.70, .34, p.y);
  float wet = 1. - smoothstep(.03, .24, abs(a - .4)); if (wet > .0 && into > -.004) { into = max(into, 0.); // the river: slow, and everything lies in it upside down
    float far = 1. / (into * 5. + .16), row = 9. * log(into + .036), small = tn(vec2(p.x * (4. + 2. * far) + t * .10, row * 2.6 + t * .24)) - .5, long_ = tn(vec2(p.x * (1.3 + far) + t * .06, row * 1.2 - t * .14)) - .5, fine_ = tn(vec2(p.x * (15. + 6. * far) + t * .22, row * 8. + t * .5)) - .5, amp = smoothstep(0., .14, into);
    float x = p.x + (small * .008 + long_ * .014) * amp; vec2 q = vec2(x, shore(x) - into * 1.22 + (small * .014 + long_ * .018 + fine_ * .0040) * amp - .001); q.y = clamp(q.y, .003, .999); vec2 u = vec2(clamp(q.x / ART, .001, .999), q.y);
    float air_ = 0.; vec3 r = vec3(0.), g_ = vec3(0.); for (int i = 0; i < 5; i++) { float o = (float(i) - 2.) * .013 * amp; air_ += smoothstep(.72, .95, texture2D(mask, vec2(u.x + (mod(float(i), 2.) - .5) * .0022 * amp, clamp(u.y + o * 1.4, .003, .999))).r) * .2; r += texture2D(back, vec2(u.x + (mod(float(i), 2.) - .5) * .0022 * amp, clamp(u.y + o, .003, .999))).rgb * (i == 2 ? .28 : .18); } for (int i = 0; i < 6; i++) { float o = (float(i) - 1.5) * .030 * (amp + .15); g_ += texture2D(lback, vec2(u.x + fine_ * .004 * amp, clamp(u.y + o, .003, .999))).rgb / 6.; }
    float sky_ = air_; if (sky_ > .01) r += lights(q) * sky_ * 1.05;
    vec3 deep = mix(c0, vec3(.06, .22, .32), .35) * mix(.75, 1., light), w = mix(r * mix(vec3(.80, .87, 1.), vec3(.90, .95, 1.), day), deep, .13 + .34 * smoothstep(.0, .32, into)); w += g_ * (.85 - .35 * day) * exp(-into * 3.2);
    { float dx = (p.x - sun.x + (small * .05 + long_ * .06) * amp) / (.020 + .10 * into), spark = smoothstep(.02, .34, small + fine_ * .8 + .10); w += sunc * sun.y * exp(-dx * dx) * (.16 + .85 * spark) * (.25 + .75 * smoothstep(.0, .06, into)); } // the sun's or the moon's path
    float glint = smoothstep(.20, .42, small + .45 * long_); w += mix(c1, c2, .5) * glint * (.035 + .06 * light) * smoothstep(.36, .0, into); w = mix(w, w * .80, smoothstep(.012, .0, into) * .7);
    // thin ice that drifts down the river, in soft pale plates
    float ice = tn(vec2(p.x * (2.2 + .7 * far) - t * .030, row * 3.4)) * .62 + tn(vec2(p.x * (6. + 1.6 * far) - t * .030, row * 9.)) * .38; w = afloat(w, p, into, ice);  c = mix(c, w, wet); }
  c = pass(c, p, a);
  // frost smoke over the river and in the valley
  float haze = tn(vec2(p.x * 1.3 - t * .020, p.y * 7. + 2.)) * .60 + tn(vec2(p.x * 3.4 - t * .032, p.y * 17.)) * .40; if (a > .02) c = mix(c, mix(c1, vec3(1.), .10 + .40 * day), smoothstep(.38, .86, haze) * (exp(-pow((p.y - .615) / .042, 2.)) * .34 + exp(-pow((p.y - shore(p.x) - .008) / .022, 2.)) * .40) * AIR * mix(.62, .85, light));
  vec3 fume = mix(mix(c1, vec3(1.), .24 + .5 * day), c3, .12 * night); for (int i = 0; i < 10; i++) { vec3 S = smokes[i]; vec2 q = vec2(p.x - S.x, S.y - p.y); if (S.z <= 0. || q.x < -S.z || q.x > 4. * S.z || q.y < 0.) continue; c = mix(c, fume, .55 * smoke(q, S.z) * smoothstep(.0, .3, a)); }
  c = falls(c, p); return c; }
`;
  const sceneCity = (city, shore, sky, falls, own = '', body = CITY_BODY) => ({
    city,
    both: `uniform sampler2D city, mask, lamps, back, lback, pieces, flow; uniform vec4 put[8], cut[8], birds[24], flock; uniform vec3 smokes[10], sunc; uniform vec2 sun;
const float ART = 1.77778;
vec2 artAt(vec2 s){ float k = asp / ART; return k > 1. ? vec2(s.x, 1. - (1. - s.y) / k) : vec2(clamp(.5 - k * .5, 0., 1. - k) + s.x * k, s.y); }
// and back: where on the screen a point of the picture is (x and y in window heights of the picture)
vec2 onScreen(vec2 q){ float k = asp / ART; return k > 1. ? vec2(q.x / ART, 1. - (1. - q.y) * k) : vec2((q.x / ART - clamp(.5 - k * .5, 0., 1. - k)) / k, q.y); }
`,
    still: `vec4 scene(){ vec2 a = artAt(v); return vec4(texture2D(city, a).rgb, texture2D(mask, a).r); }
`,
    moves: `float shore(float x){ return ${shore}; }
${sky}
${falls}
${own}
float smoke(vec2 q, float s){ if (q.y < -.002 || q.y > 5. * s) return 0.; float u = q.y / s, bend = s * (.12 * u + .085 * u * u * (.7 + .4 * sin(t * .12))) + .05 * s * sin(u * 2.4 - t * .7) * smoothstep(0., 1.4, u), wide = s * (.11 + .150 * u), off = (q.x - bend) / wide; float puff_ = tn(vec2(q.x / s * 2.1, u * 1.8 - t * .50)) * .62 + tn(vec2(q.x / s * 4.3, u * 3.8 - t * .85)) * .38;
  return exp(-off * off * 1.5) * smoothstep(.16, .72, puff_ + .30 * exp(-off * off)) * smoothstep(5., .8, u) * smoothstep(-.01, .15, u); }
// a tail that moves by itself (Cities.tail): u is how far out, 0 at the root; the tip follows the root and curls a little more or less
float tail_(float s){ return (.20 * sin(s * .785398) + .07 * sin(s * 1.256637 + 1.)) * (.62 + .38 * sin(s * .157080 - 1.)); }
// one small picture of the sheet at p, as if it lay there: rgb is already times a
vec4 piece(vec4 b, vec4 r, vec2 p){ float s = abs(b.z); if (s == 0.) return vec4(0.); vec2 e = (p - b.xy) / s;
  if (b.w > 13.5 && b.w < 14.5) { float u = clamp(e.y / r.w, 0., 1.2), w = tail_(t - 1.5 * u) * (.10 + 1.45 * u) + .55 * tail_(t - 2.6) * smoothstep(.62, 1., u) * u; e = vec2(e.x * cos(w) + e.y * sin(w), e.y * cos(w) - e.x * sin(w)); if (abs(e.x) > r.z * .5 || e.y < 0. || e.y > r.w) return vec4(0.); return texture2D(pieces, vec2(r.x + r.z * .5 + e.x, r.y + e.y) * vec2(1., 2.)); }
  if (b.w > 3.5 && b.w < 9.5) { float w = b.w > 6.5 ? (b.w - 8.) * (.25 + 1.15 * clamp(e.y / r.w, 0., 1.)) : b.w - 5.; e = vec2(e.x * cos(w) + e.y * sin(w), e.y * cos(w) - e.x * sin(w)); if (abs(e.x) > r.z * .5 || e.y < 0. || e.y > r.w) return vec4(0.); return texture2D(pieces, vec2(r.x + r.z * .5 + e.x, r.y + e.y) * vec2(1., 2.)); }
  if (b.w > 19.) { float w = b.w - 20., half_ = r.z * .5; e = vec2(e.x * cos(w) + e.y * sin(w), e.y * cos(w) - e.x * sin(w)); if (max(abs(e.x), abs(e.y)) > half_) return vec4(0.); return texture2D(pieces, vec2(r.x + half_ + e.x, r.y + half_ + e.y) * vec2(1., 2.)); }
  if (b.w > 2.5 && b.w < 9.5) { float u = e.x / .132 + .5; e.y -= .0075 * sin(u * 7. - t * 1.88496) * u + .010 * u * u; e.x /= 1. - .03 * sin(t * .785398); }
  else if (b.w > .5 && b.w < 1.5) e.x /= max(.15, (b.w - .6) / .4);
  else if (b.w > 1.5 && b.w < 9.5) { float d = max(0., e.y + r.w - .09); e.x -= .030 * sin(d * 24. - t * 1.5708) * smoothstep(0., .10, d); }
  if (abs(e.x) > r.z * .5 || e.y > 0. || e.y < -r.w) return vec4(0.); if (b.z < 0.) e.x = -e.x; vec4 c = texture2D(pieces, vec2(r.x + r.z * .5 + e.x, r.y + r.w + e.y) * vec2(1., 2.));
  if (b.w > 2.5 && b.w < 9.5) c.rgb *= 1. + .20 * sin((e.x / .132 + .5) * 7. - t * 1.88496 + 1.2) * smoothstep(-.066, -.03, e.x); return c; }
// a bird with its wings out. e: from its middle, in half spans; one: a pixel in them; f: how the wings stand, -1 to 1
float bird(vec2 e, float f, float one){ float x = abs(e.x); if (x > 1.2 || abs(e.y) > 1.2) return 0.; float w = .13 * (1. - x) + .02 - abs(e.y + f * .62 * x - .30 * x * x + .08), m = .17 - length(vec2(e.x * .55, e.y + .02) * vec2(1., 1.25)); return smoothstep(-one, one, max(x > 1.02 ? -1. : w, m)); }
// is a point of the picture free, so that what passes can be seen there? 0 where something stands in front of it (a pillar)
float open_(vec2 q){ vec2 s = onScreen(q); return smoothstep(.02, .22, texture2D(base, vec2(s.x, 1. - s.y)).a); }
// in a painted place a mirror image is laid on in flat strokes too, as the water is
float brush_(vec2 p){ return .16 + .98 * smoothstep(.34, .58, tn(vec2(p.x * 26. + t * .05, p.y * 170.)) * .72 + tn(vec2(p.x * 61., p.y * 95. + 7.)) * .28); }
// all that passes: over the picture and the water, under what stands in front
vec3 pass(vec3 c, vec2 p, float a){ c = traffic(c, p, a); float seen = smoothstep(.02, .22, a), wet = 1. - smoothstep(.03, .24, abs(a - .4));
  if (p.x > flock.x && p.x < flock.z && p.y > flock.y && p.y < flock.w) for (int i = 0; i < 24; i++) { vec4 b = birds[i]; if (b.z <= 0.) continue; vec2 e = (p - b.xy) / b.z; if (abs(e.x) > 1.2 || abs(e.y) > 1.2) continue; vec3 q = day > .5 ? mix(vec3(.98), vec3(.50, .53, .60), step(.62, h(vec2(float(i), 3.)))) : mix(vec3(.24, .16, .26), vec3(.66, .73, .93), step(.5, night)); c = mix(c, q, bird(e, b.w, px / b.z) * seen); }
  for (int i = 0; i < 8; i++) { vec4 b = put[i], r = cut[i]; if (b.z == 0.) continue; float on_ = b.w > 13.5 && b.w < 14.5 ? 1. : b.w > 15.5 && b.w < 16.5 ? wet * .62 * brush_(p) * exp(-max(0., p.y - b.y + r.w * b.z) * 3.) : b.w > 11.5 ? seen : b.w > 9.5 ? max(smoothstep(.78, .84, a), b.w > 10.5 ? wet : 0.) : b.w > 3.5 ? 1. : seen;
    if ((b.w > .5 && b.w < 1.5 || b.w > 10.5 && b.w < 12.5) && p.y > b.y - .004 && wet > 0.) { float s = abs(b.z), way = sign(b.z), d = p.y - b.y, half_ = r.z * .5 * s, dx = (b.x - p.x) * way, free_ = open_(vec2(p.x, b.y - .003)); // the ship upside down in the water, and its wake
      float wob = tn(vec2(p.x * 34. + t * .22, p.y * 90. - t * .5)) - .5, slow = tn(vec2(p.x * 9., p.y * 30. - t * .25)) - .5; if (abs(dx) < half_ * 1.1 && d > 0.) { vec2 up = vec2(p.x + (wob * .010 + slow * .012) * smoothstep(0., .05, d), b.y - d * 1.06 - wob * .006); vec4 m = piece(b, r, up); c = mix(c, m.rgb * mix(vec3(.74, .82, .95), vec3(.86, .93, 1.), day) + c * (1. - m.a), .66 * wet * exp(-d * 5.) * open_(up) * (BRUSH > .5 ? brush_(p) : 1.)); } // no mirror image of what a pillar hides
      float back_ = dx + half_ * .80, wide = .003 + half_ * .62 * smoothstep(0., half_ * 6., back_); if (back_ > 0. && back_ < half_ * 9.) { float edge = exp(-pow((abs(d - .001) - wide * .72) / (.0010 + half_ * .014 + .010 * back_ * s), 2.)), foam = smoothstep(.02, .30, wob + .22 + slow * .4); c = mix(c, mix(c2, vec3(1.), .4), (edge * .34 + .15 * smoothstep(wide, 0., abs(d - .001)) * foam) * foam * smoothstep(0., half_ * .5, back_) * exp(-back_ / (half_ * 3.4)) * step(b.w, 1.5) * wet * free_ * step(-.002, d)); }
      float foot = smoothstep(half_ * .80, half_ * .66, abs(dx + half_ * .02)) * smoothstep(.0030 * s, .0006 * s, abs(d - .0004)); c = mix(c, mix(c2, vec3(1.), .4), foot * free_ * (.30 + .9 * max(wob, 0.))); }
    vec4 m = piece(b, r, p); c = c * (1. - m.a * on_) + m.rgb * on_; }
  return c; }
${body}`
  });
  const CITY_LIGHTS = `vec3 lights(vec2 p){ vec3 c = vec3(0.); if (night < .02 || p.y > .62) return c; for (int i = 0; i < 3; i++) { float k = float(i), x = p.x * (.82 + .16 * k) + k * 2.7 + 5.3, fold = x + .34 * sin(x * 1.45 + t * .045 + k * 1.8) + .16 * tn(vec2(x * 1.7, t * .045 + k)), hem = .50 - .105 * k - .33 * tn(vec2(fold * .62 + t * .008, 6. + k * 3.)) + .050 * sin(fold * 3.1 + t * .035 + k), up = hem - p.y; if (up < -.03) continue;
    float ray = tn(vec2(fold * 19. + t * .10, k)) * .52 + tn(vec2(fold * 53. - t * .08, k + 3.)) * .30 + tn(vec2(fold * 7. - t * .05, k + 7.)) * .30, some = smoothstep(.22, .66, tn(vec2(fold * .7 - t * .012, 11. + k * 5.))); float reach = 3.6 + 5.6 * (1. - ray);
    vec3 hue = mix(vec3(.16, .95, .62), vec3(.24, .62, .92), smoothstep(.02, .20, up)); hue = mix(hue, vec3(.68, .36, .92), smoothstep(.09, .28, up + .08 * ray)); c += hue * (smoothstep(-.014, .020, up) * exp(-max(up, 0.) * reach) * (.16 + 1.25 * ray * ray) + .26 * exp(-abs(up - .008) * 60.) * ray) * some * (.80 - .17 * k); }
  return c * night; }`;
  const CITY_SNOW = `const float AIR = 1., BRUSH = 0.;
vec3 falls(vec3 c, vec2 p){ for (int i = 0; i < 6; i++) { float k = float(i), near_ = step(4.5, k), g = near_ > .5 ? 4.0 : 27. - 4.6 * k, fall = .018 + .011 * k + .026 * near_; vec2 s = p; s.x += (.016 + .012 * k) * sin(t * .19 + k * 1.3) + t * .005 * (1. + k) + .012 * sin(p.y * 7. + t * .45 + k * 2.); s.y -= t * fall; s = s * g + k * 7.7; vec2 id = floor(s); float z = h(id + k * 13.); if (z > mix(.36, .28, near_)) continue;
    vec2 to = .5 + .30 * (vec2(h(id + 3.), h(id + 9.)) - .5) + .08 * vec2(sin(t * (.6 + z) + z * 60.), cos(t * .5 + z * 40.)); float d = length(fract(s) - to), in_ = inside(to, d), size = near_ > .5 ? .055 + .045 * h(id + 15.) : (.0013 + .00058 * k + .0011 * h(id + 15.) * (.4 + .2 * k)) * g;
    float f = (near_ > .5 ? .24 * smoothstep(size, .0, d) : exp(-d * d / (size * size) * 1.1) * (.46 + .09 * k)) * in_; c = mix(c, mix(c2, vec3(1.), .72), f); }
  return c; }
vec3 afloat(vec3 w, vec2 p, float into, float ice){ return mix(w, c2, smoothstep(.660, .70, ice) * .40 * smoothstep(.03, .12, into)); } // thin ice`, CITY_PETALS = `const float AIR = .30, BRUSH = 0.;
vec3 falls(vec3 c, vec2 p){ // petals of jasmine on the evening air
  for (int i = 0; i < 4; i++) { float k = float(i), g = 9. - 1.9 * k; vec2 s = p; s.x += .05 * sin(t * .21 + k * 1.7 + p.y * 3.) - t * (.007 + .003 * k); s.y -= t * (.008 + .0045 * k); s = s * g + k * 5.3; vec2 id = floor(s); float z = h(id + k * 11.); if (z > .30) continue;
    vec2 to = .5 + .24 * (vec2(h(id + 3.), h(id + 9.)) - .5) + .12 * vec2(sin(t * (.5 + z) + z * 60.), cos(t * .4 + z * 40.)), e = fract(s) - to; float w = t * (.5 + z * 2.) + z * 90., turn = .35 + .65 * abs(sin(t * (.7 + z) + z * 31.)); e = vec2(e.x * cos(w) + e.y * sin(w), e.y * cos(w) - e.x * sin(w)) / g; float size = .0021 + .0008 * k, d = length(e / vec2(size, size * .55 * turn)); c = mix(c, mix(c2, vec3(1.), .4) * mix(.80, 1., day), smoothstep(1.15, .75, d) * .92); }
  return c; }
vec3 afloat(vec3 w, vec2 p, float into, float ice){ // petals on the water
  w = mix(w, vec3(.08, .46, .54) * (1. - night * .68), (.34 - .16 * night) * smoothstep(.0, .16, into));
  for (int i = 0; i < 2; i++) { float k = float(i), row = into * 16. + .6 * k; vec2 s = vec2(p.x * (11. - 4. * into) + t * (.020 + .010 * k) + k * 3.7, row); vec2 id = floor(s); float z = h(id + k * 7.); if (z > .34 || into < .02) continue; vec2 m = (fract(s) - .5 - .25 * (vec2(h(id + 2.), h(id + 5.)) - .5)) / vec2(11., 16.); float size = .0024 + .010 * into; w = mix(w, mix(c2, vec3(1.), .3) * mix(.72, 1., day), smoothstep(1.2, .7, length(m / vec2(size, size * .42)) + .3 * sin(atan(m.y * 2.4, m.x) * 5.)) * .9); }
  return w; }`;
  const CITY_CARS = `// cars on the bridge, one lane each way. It is measured in metres, as the painter does (newyork in cities.js): along it from the near tower
vec3 traffic(vec3 c, vec2 p, float a){ if (a < .1 || p.x < .74 || p.x > 1.50 || p.y < .50 || p.y > .69) return c; float q_ = (p.x - .889) / 1.107, along = (138.25 - q_ * 264.4) / (q_ * .9035 + .4286); if (along < 14. || along > 372.) return c;
  float Z = 264.4 + .9035 * along, one = 1.107 / Z, u = (along - 193.7) / 193.7, up = (.692 - p.y) / one + 14. - (41. + 4. * (1. - u * u)); if (up < -.2 || up > 5.) return c; float sharp = px / one;
  for (int i = 0; i < 2; i++) { float k = float(i), way = 1. - 2. * k, s = along / 27. - way * t * .13 + k * .37, id = mod(floor(s), 16.), z = h(vec2(id, 3. + k * 9.)); if (z < .34) continue; float x = ((fract(s) - .5) * 27. + (h(vec2(id, 7.)) - .5) * 9.) * way, y = up - .5 * (1. - k), long_ = z > .90 ? 4.6 : 2.6, tall = z > .90 ? 3.2 : 1.9;
    vec3 q = z > .90 ? vec3(.93, .93, .95) : z > .62 ? vec3(.96, .75, .13) : z > .50 ? vec3(.78, .24, .19) : z > .40 ? vec3(.22, .29, .42) : vec3(.88, .89, .92); q *= mix(vec3(.50, .52, .72), vec3(1.), max(day, .0)); q = mix(q, q * vec3(1.6, 1.25, 1.05), (1. - day) * (1. - night) * .8); q = mix(q, c1, .10 + .22 * along / 387.);
    c = mix(c, q, smoothstep(-sharp, sharp, min(long_ - abs(x), min(y, tall - y))) * .92);
    float lamp = 1. - day; c += lamp * (vec3(1., .92, .70) * exp(-length(vec2((x - long_) * .5, y - .8)) * .85) * 1.1 + vec3(1., .16, .10) * exp(-length(vec2(x + long_, y - .8)) * 1.2) * .8); }
  return c; }`, CITY_STILL = 'vec3 traffic(vec3 c, vec2 p, float a){ return c; }', CITY_NO_LIGHTS = 'vec3 lights(vec2 p){ return vec3(0.); }';
  const SCENE_DRAMMEN = sceneCity('drammen', '.712 + .080 * smoothstep(.60, -.05, x) + .070 * smoothstep(1.32, 1.86, x)', CITY_LIGHTS, CITY_SNOW, CITY_STILL);
  const SCENE_NEWYORK = sceneCity('newyork', '.716', CITY_NO_LIGHTS, CITY_SNOW, CITY_CARS);
  const SCENE_DAMASCUS = sceneCity('damascus', '.7752', CITY_NO_LIGHTS, CITY_PETALS, CITY_STILL);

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
      const x = (low && made.low[name]) || made[name]; if (!x) continue; tex[name] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex[name]);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      if (x.data) { const how = x.clear ? gl.RGBA : gl.LUMINANCE; gl.texImage2D(gl.TEXTURE_2D, 0, how, x.width, x.height, 0, how, gl.UNSIGNED_BYTE, x.data); } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, x);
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
  function cityDress(layer, u, id, mode, t) {
    const { gl, art } = layer, q = Cities.look(id, mode);
    for (const [name, i] of Object.entries(CITY_UNITS)) { if (!u(name)) continue; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, art.tex[name] || null); gl.uniform1i(u(name), i); }
    if (u('sun')) { gl.uniform2fv(u('sun'), q.sun); gl.uniform3fv(u('sunc'), q.sunc); gl.uniform3fv(u('smokes[0]'), art.smokes); }
    if (u('put[0]')) { const go = Cities.passers(id, mode, t); for (const k of ['put', 'cut', 'birds']) gl.uniform4fv(u(`${k}[0]`), go[k]); gl.uniform4fv(u('flock'), go.flock); }
  }
  window.heliumDiagnostics.city = () => ({ ready: city.key, painting: city.run ? city.run.key : '' });
