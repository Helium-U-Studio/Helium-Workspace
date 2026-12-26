  // Blossom garden (3.7.0): what moves in it. The garden itself is painted by web/places.js since 3.7.1, the water is that of the cities; here are the
  // petals on the wind and on the pond
  const BLOSSOM_AIR = `const float AIR = .50, BRUSH = 0.;
vec3 falls(vec3 c, vec2 p){ float light = max(day, 1. - night); // they turn as they fall, the near ones large and soft
  for (int i = 0; i < 5; i++) { float k = float(i), near_ = step(3.5, k), g = near_ > .5 ? 3.4 : 16. - 3.0 * k; vec2 s = p; s.x += t * (.012 + .007 * k) + .020 * sin(p.y * 6. + t * .4 + k * 2.); s.y -= t * (.013 + .006 * k); s = s * g + k * 9.1; vec2 id = floor(s); float z = h(id + k * 13.); if (z > (near_ > .5 ? .16 : .19)) continue;
    vec2 to = .5 + .26 * (vec2(h(id + 3.), h(id + 9.)) - .5) + .10 * vec2(sin(t * (.5 + z) + z * 60.), cos(t * .45 + z * 40.)), e = fract(s) - to; float in_ = inside(to, length(e)), spin = t * (.4 + .9 * h(id + 6.)) + z * 80., tip = .30 + .70 * abs(sin(t * (.6 + z) + z * 30.)); e = vec2(e.x * cos(spin) - e.y * sin(spin), (e.x * sin(spin) + e.y * cos(spin)) / tip); float size = near_ > .5 ? .085 : (.0034 + .0011 * k) * g * (.8 + .5 * h(id + 15.)); e /= size;
    float notch = .22 * smoothstep(.34, .0, abs(e.x)) * smoothstep(.2, .9, e.y), d = length(vec2(e.x * (1.12 + .34 * e.y), e.y * .80)) + notch, soft = near_ > .5 ? .75 : .20; vec3 l = mix(c2, vec3(1.), .10 + .52 * tip) * mix(.86, 1., light); l = mix(l, c2 * vec3(.92, .62, .78), .40 * smoothstep(.1, -.8, e.y)); c = mix(c, l, smoothstep(1. + soft * .4, 1. - soft, d) * in_ * (near_ > .5 ? .30 : .94)); }
  return c; }
vec3 afloat(vec3 w, vec2 p, float into, float ice){ float light = max(day, 1. - night);
  // petals that lie on the water: single ones everywhere, and long rafts of them that the wind has brought together
  float raft = smoothstep(.56, .74, tn(vec2(p.x * 1.9 - t * .006, into * 15.)) * .7 + tn(vec2(p.x * 5.3 - t * .008, into * 41.)) * .3);
  for (int i = 0; i < 3; i++) { float k = float(i), g = 20. + 9. * k; vec2 s = vec2(p.x - t * (.008 + .003 * k), p.y * 2.3) * g + k * 5.1, id = floor(s); float z = h(id + k * 17.); if (z > .075 + .68 * raft) continue; vec2 to = .5 + .34 * (vec2(h(id + 3.), h(id + 5.)) - .5), e = fract(s) - to; float a_ = z * 40. + t * .08, d = length(vec2(e.x * cos(a_) - e.y * sin(a_), (e.x * sin(a_) + e.y * cos(a_)) * 1.6)); w = mix(w, mix(c2, vec3(1.), .20 + .5 * h(id + 8.)) * mix(.70, 1., light), smoothstep(.19, .12, d) * smoothstep(.015, .10, into)); }
  return w; }`;
