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
// Trees on a far bank (drawn anew in 3.7.2). e: from the foot, up is positive, in tree heights; one: a pixel in them; k: which tree it is; way: 1 when the
// light comes from the left. The crown is made of heaps of leaves, the far ones first; its edge is ragged, leaf by leaf, and each heap is lit from above
// and from the side of the light, dark underneath, with gaps where the next one begins. rgb and how much of it covers.
float leaves_(vec2 e, float k){ return n(e * vec2(34., 40.) + k * 5.3) * .56 + n(e * vec2(71., 84.) + k * 9.1) * .44; }
vec3 shades(vec3 deep, vec3 leaf, vec3 bright, float v){ vec3 l = mix(deep, leaf, smoothstep(.12, .48, v)); return mix(l, bright, .72 * smoothstep(.56, .98, v)); }
// kind_: below .62 a broad tree, below .82 a poplar, else a fir
vec4 tree(vec2 e, float kind_, float k, float one, vec3 leaf, vec3 deep, vec3 bright, vec3 bark, float way){ if (abs(e.x) > .62 || e.y < -.06 || e.y > 1.10) return vec4(0.); e.x *= way; float r0 = h(vec2(k, 3.)), r1 = h(vec2(k, 7.)), speck = leaves_(e, k), rag = (speck - .5) * .075 + (n(e * 12. + k * 3.7) - .5) * .060;
  float lean = .030 * (r0 - .5) * e.y, wide = mix(.030, .013, clamp(e.y / .6, 0., 1.)) + .022 * smoothstep(.07, .0, e.y), stem = min(wide - abs(e.x - lean), min(e.y + .05, .66 - e.y)); // the trunk, broader at its foot, and two boughs
  if (kind_ < .62) for (int i = 0; i < 2; i++) { float s = i == 0 ? 1. : -1., y0 = .24 + .06 * (i == 0 ? r0 : r1), up = e.y - y0; stem = max(stem, min(.012 - .010 * up - abs(e.x - lean - s * up * .62), min(up, .30 - up))); }
  vec4 c = vec4(bark * (1.12 - .62 * smoothstep(-.022, .022, e.x - lean)), smoothstep(-one, one, stem));
  if (kind_ > .82) { float u = clamp((e.y - .07) / .93, 0., 1.), tier = u * (6. + 2. * r0) + abs(e.x) * 5. + .35 * n(vec2(e.x * 14. + k, 2.)), f = fract(tier), w = .225 * pow(1. - u, .82) * (.66 + .46 * (1. - f)) * (.9 + .2 * r1), d = min(w - abs(e.x) + rag * .55, e.y - .05 + rag * .3), in_ = smoothstep(-one, one, d); // a fir: tiers of boughs that hang, each dark under the next
    float v = .40 - 1.5 * e.x + .42 * (1. - f) - .46 * smoothstep(.62, 1., f) + (speck - .5) * .8; return vec4(mix(c.rgb, shades(deep * .82, leaf, bright, v), in_), max(c.a, in_)); }
  for (int i = 0; i < 9; i++) { float q = float(i), r = h(vec2(k * 1.7 + q, 11.)), s = h(vec2(k * 2.3 + q, 13.)); vec2 at; float R;
    if (kind_ > .62) { float u = q / 8.; at = vec2((r - .5) * .075, mix(.26, .93, u)); R = mix(.128, .058, u) * (.9 + .25 * s); }
    else { at = i == 0 ? vec2(-.03, .84) : i == 1 ? vec2(-.24, .66) : i == 2 ? vec2(.25, .64) : i == 3 ? vec2(.10, .74) : i == 4 ? vec2(-.13, .72) : i == 5 ? vec2(-.27, .49) : i == 6 ? vec2(.27, .47) : i == 7 ? vec2(-.07, .55) : vec2(.10, .52); at += .085 * (vec2(r, s) - .5); at.x *= .82 + .36 * r1; R = (i < 5 ? .165 : .145) * (.80 + .45 * r); }
    vec2 m = (e - at) / vec2(R * 1.18, R * .92); float len = length(m), d = (1. - len) * R + rag, in_ = smoothstep(-one, one, d); if (d < -.05) continue;
    c.rgb = mix(c.rgb, mix(c.rgb, deep * .7, .55 * c.a), smoothstep(-.040, .0, d) * (1. - in_)); // its shade on what lies behind it
    float v = .40 - .26 * m.x + .34 * m.y + .16 * (at.y - .6) * 2. + (speck - .5) * 1.05 - .20 * smoothstep(-.2, -1., m.y); c = vec4(mix(c.rgb, shades(deep, leaf, bright, v), in_), max(c.a, in_)); }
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
