  // ---------- the backgrounds that are pictures (3.7.0) ----------
  // Snowfall, Lantern lake, Blossom garden and Rainy town: each has two programs of its own (wallPrograms).
  // `still`: vec4 scene(), all that never moves, drawn once; what its a means is the scene's own affair.
  // `moves`: vec3 scene(), drawn every time, over still(). `both` goes into the two of them.
  // In the pictures p is in window heights from the top left corner; e is a thing's own measure, up is positive.
  const SCENE_PARTS = `
float box(vec2 e, vec2 m, vec2 half_){ vec2 q = abs(e - m) - half_; return -(min(max(q.x, q.y), 0.) + length(max(q, 0.))); }
float on(float d){ return smoothstep(-px, px, d); }
float soft_(float a, float b, float k){ float q = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, q) - k * q * (1. - q); }
`;
  // trees as in a picture book
  const SCENE_TREES = `
// a fir as in a picture book: five skirts of boughs, one over the other, each with rounded corners, a soft shade on
// the one below and a smooth cap of snow. e: from its foot, up is positive, in tree heights; one: a pixel in them
vec4 fir(vec2 e, float k, float one, vec3 deep, vec3 leaf, vec3 shade, vec3 white){ vec4 c = vec4(deep * .8, smoothstep(-one, one, min(.020 - abs(e.x), min(e.y + .02, .14 - e.y)))); float full = .92 + .22 * h(vec2(k, 5.)); if (e.y < -.05 || e.y > 1.03 || abs(e.x) > .34) return vec4(0.);
  for (int i = 0; i < 5; i++) { float q = float(i), foot = .055 + .172 * q, tall = .375 - .032 * q, w = (.250 - .040 * q) * full; vec2 m = vec2(e.x, e.y - foot); float a = m.x / w, u = m.y / tall; if (u < -.35 || u > 1.03 || abs(a) > 1.2) continue;
    float hem = -.034 * a * a + .0065 * sin(a * 8.5 + k * 2.3 + q * 1.9), side = w * (1. - pow(clamp(u, 0., 1.), .88)) - abs(m.x), d = soft_(side, m.y - hem, .020) - .002, in_ = smoothstep(-one, one, d);
    c.rgb *= 1. - .34 * smoothstep(-.050, .002, d) * (1. - in_) * step(.5, q); // its shade on the skirt below
    vec3 bough = mix(deep, leaf, clamp(.18 + .62 * u - .26 * a, 0., 1.)); bough = mix(bough, deep, .35 * smoothstep(.030, .0, m.y - hem));
    float cap = (.31 + .085 * sin(a * 5.2 + q * 2.1 + k) + .05 * sin(a * 11. + k * 3. + q)) * w * (.80 + .55 * u), snow_ = max(smoothstep(one * 1.6, -one * 1.6, side - cap), smoothstep(.70, .76, u + .03 * sin(a * 9. + k))) * smoothstep(.02, .10, u + .035 * sin(a * 7. + q)); vec3 pile = mix(shade, white, clamp(.66 - .52 * a + .18 * u - .35 * smoothstep(cap * .45, cap, side), 0., 1.));
    bough = mix(bough, pile, snow_); c = vec4(mix(mix(bough, c.rgb, c.a), bough, in_), max(c.a, in_)); }
  return c; }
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
`;
  const sceneStill = (s) => `${WALL_HEAD}${SCENE_PARTS}${s.both || ''}${WALL_HEAP}${s.still}
void main(){ gl_FragColor = clamp(scene(), 0., 1.); }`;
  const sceneMoves = (s) => `${WALL_HEAD}uniform float dim; uniform vec3 bg; uniform sampler2D base;
${SCENE_PARTS}vec4 still(){ return texture2D(base, vec2(v.x, 1. - v.y)); }
${s.both || ''}${s.moves}
void main(){ vec3 c = scene();
  c += (h(v * 911. + .5) - .5) / 160.; // no stripes in the long gradients
  gl_FragColor = vec4(mix(clamp(c, 0., 1.), bg, dim), 1.); }`;
