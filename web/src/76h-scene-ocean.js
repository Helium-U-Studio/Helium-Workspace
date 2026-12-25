  // ---------- Hidden valley (3.7.1; the file has kept the name of the ocean that was here in 3.7.0) ----------
  // The picture, the river with all it mirrors in it, is painted in web/places.js (hiddenValley). Here it is let breathe: the water trembles and
  // glitters, more the nearer it is; the shadows of clouds go slowly over the slopes and the meadows; mist lies over the river far away.
  // VX and EYE are the painter's too: where the valley ends and how high we look.
  const VALLEY_BODY = `const float VX = .860, EYE = .420;
vec3 scene(){ vec4 what = still(); vec2 at = artAt(v), p = vec2(at.x * ART, at.y); vec3 c = what.rgb; float a = what.a, light = 1. - night * .62, down = max(p.y - EYE, .012), Z = 1. / down, X = (p.x - VX) * Z, wet = 1. - smoothstep(.03, .24, abs(a - .4)); { float e = px * 2.2; wet *= smoothstep(.20, .08, max(abs(texture2D(base, vec2(v.x, 1. - v.y - e)).a - .4), abs(texture2D(base, vec2(v.x, 1. - v.y + e)).a - .4)) - .06); } vec2 one = max(asp / ART, 1.) * vec2(1. / asp, 1.);
  if (wet > 0.) { float w1 = tn(vec2(X * 3.4 + t * .10, Z * 9. - t * .55)) - .5, w2 = tn(vec2(X * 8.5 - t * .14, Z * 23. + t * .95)) - .5, w3 = tn(vec2(X * 1.3, Z * 3.2 - t * .20)) - .5; vec2 d = vec2(w1 * .55 + w2 * .45, w3 * .35 + w2 * .25) * down * vec2(.060, .034) * one; vec4 q = texture2D(base, vec2(v.x + d.x, 1. - v.y - d.y)); c = mix(c, q.rgb, smoothstep(.16, .06, abs(q.a - .4)));
    float dx = (p.x - sun.x) / (.030 + .32 * down), way_ = exp(-dx * dx), spark = smoothstep(.20, .40, w1 * .55 + w2 * .75 + .04); c += (mix(c1, vec3(1.), .6) * .13 * light + sunc * way_ * mix(.62, .20, day)) * spark * wet * smoothstep(.0, .05, down); c *= 1. + .10 * w3; }
  float ground = smoothstep(.80, .74, a) * (1. - wet); vec2 m_ = vec2(p.x * 1.7 + p.y * .8, p.y * 4.2); float cloud = tn(m_ + vec2(-t * .0105, t * .0016)) * .68 + tn(m_ * 2.7 + vec2(-t * .021, 4.)) * .32; c *= 1. - .19 * mix(.45, 1., day) * smoothstep(.46, .70, cloud) * ground;
  float mist = tn(vec2(p.x * 2.6 - t * .012, p.y * 16. + 2.)) * .62 + tn(vec2(p.x * 6.4 - t * .020, p.y * 34.)) * .38; if (a > .02) c = mix(c, mix(c1, vec3(1.), .12 + .34 * day), smoothstep(.40, .80, mist) * exp(-pow((p.y - .492) / .034, 2.)) * exp(-pow((p.x - VX) / .62, 2.)) * mix(.62, .46, day));
  return pass(c, p, a); }
`;
