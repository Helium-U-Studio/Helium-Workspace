// The places of web/places.js, and the rules of docs/LIVING-BACKGROUNDS.md for all of them, the cities too: nobody in them, one thing that
// moves slowly, near hides far, nothing that appears or disappears in view.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../web/cities.js');
const Brushes = require('../web/brushes.js');
const quick = require('./quick.js');
const studio = require('./studio.js');

const PLACES = require('../web/places.js').ids;
const paint = (id, mode, w = 640) => { const s = studio(), run = C.paint(id, w, w / 16 * 9, mode, s.make); let steps = 0, r; do { r = run.next(); steps++; } while (!r.done); return { ...r.value, steps, ...s }; };
const things = (id, mode, t) => { const { put, cut } = C.passers(id, mode, t), out = []; for (let i = 0; i < 8; i++) if (put[i * 4 + 2]) out.push({ x: put[i * 4], y: put[i * 4 + 1], size: Math.abs(put[i * 4 + 2]), s: put[i * 4 + 2], how: put[i * 4 + 3], name: Object.keys(C.CELLS).find((n) => C.CELLS[n].every((v, k) => Math.abs(v - cut[i * 4 + k]) < 1e-6)), wide: cut[i * 4 + 2] * Math.abs(put[i * 4 + 2]), tall: cut[i * 4 + 3] * Math.abs(put[i * 4 + 2]) }); return out; };

test('the places are there beside the cities', () => {
  assert.deepEqual(PLACES, ['pnight', 'priver', 'valley', 'oasis', 'pmill', 'meadow', 'plavender', 'blossom', 'rain', 'pwheat']); assert.deepEqual(C.IDS, ['drammen', 'newyork', 'damascus', ...PLACES]);
});
test('each place in every light: painted to the end in many steps, every number a number, the same again', () => {
  for (const id of PLACES) for (const mode of C.MODES) {
    const t = performance.now(), r = paint(id, mode); quick(t, 6000, `${id} ${mode}`);
    assert.ok(r.steps > 12, `${id} ${mode}: ${r.steps} steps`); assert.ok(r.pic.log.length > 4000, `${id} ${mode}: ${r.pic.log.length}`);
    assert.ok(r.smokes.length <= 10 && r.smokes.every((s) => s.length === 3 && s.every(Number.isFinite)));
    if (id === 'valley' || id === 'blossom') { assert.equal(r.flow, null); continue; } // their water needs no map
    assert.deepEqual([r.flow.width, r.flow.height, r.flow.data.length], [256, 144, 256 * 144 * 4]);
  }
  assert.deepEqual(paint('oasis', 'night').pic.log, paint('oasis', 'night').pic.log);
});
test('nobody is in them: no person in what is drawn, nor in the names of what passes by', () => {
  const web = path.join(__dirname, '..', 'web'), files = ['cities.js', 'places.js', ...fs.readdirSync(path.join(web, 'src')).filter((f) => /^76[a-z]-/.test(f)).map((f) => `src/${f}`)];
  const word = /\b(walkers?|people|persons?|pedestrians?|umbrellas?|riders?|rowers?|crowd|somebody|figures?|man|men|woman|women|child|children)\b/i, fine = /each a crowd of soft balls|tea that somebody has left/;
  for (const f of files) fs.readFileSync(path.join(web, f), 'utf8').split('\n').forEach((line, i) => { const m = word.exec(line.replace(fine, '')); assert.ok(!m, `${f}:${i + 1}: ${m && m[0]}`); });
  for (const name of Object.keys(C.CELLS)) assert.ok(!word.test(name.replace(/_/g, ' ')), name);
});
// nothing passes by in these: the river and the mist move, the fireflies, and the painted sky, which are in their shaders
const SHADERS = { 'valley night': ['76h-scene-ocean.js', 'VALLEY_BODY'], 'meadow night': ['76k-scene-places.js', 'MEADOW_AIR'], 'plavender day': ['76k-scene-places.js', 'PLACE_FLOWS'], 'plavender evening': ['76k-scene-places.js', 'PLACE_FLOWS'], 'plavender night': ['76k-scene-places.js', 'PLACE_FLOWS'] };
test('something moves in each, and slowly: 0.015 window heights a second at the most, birds 0.06', () => {
  for (const id of C.IDS) for (const mode of C.MODES) {
    let far = 0, turns = 0, swings = 0;
    for (let t = 0; t < C.ROUND * 4; t += 0.5) {
      const a = things(id, mode, t), b = things(id, mode, t + 0.5);
      for (const p of a) { const q = b.filter((o) => o.name.replace(/\d+$/, '') === p.name.replace(/\d+$/, '') && Math.hypot(o.x - p.x, o.y - p.y) < 0.02).sort((o, w) => Math.hypot(o.x - p.x, o.y - p.y) - Math.hypot(w.x - p.x, w.y - p.y))[0]; if (!q) continue; const d = Math.hypot(q.x - p.x, q.y - p.y) * 2; if (p.how >= 4 && p.how < 7) swings = Math.max(swings, Math.abs(q.how - p.how)); assert.ok(d <= 0.0155, `${id} ${mode} ${p.name} at ${t}: ${d}`); far = Math.max(far, d); if (p.how >= 20) { const w = Math.abs(q.how - p.how); if (w < 3) { turns = Math.max(turns, w * 2 * p.tall / 2); assert.ok(w * 2 * p.tall / 2 <= 0.0155, `${id}: the ends of ${p.name}`); } } }
      const u = C.passers(id, mode, t).birds, v = C.passers(id, mode, t + 0.5).birds; for (let i = 0; i < 96; i += 4) if (u[i + 2]) assert.ok(Math.hypot(u[i] - v[i], u[i + 1] - v[i + 1]) * 2 <= 0.06, `${id} ${mode}: a bird at ${t}`);
    }
    const own = SHADERS[`${id} ${mode}`]; if (own) { const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'src', own[0]), 'utf8'), i = src.indexOf(`const ${own[1]} = \``); assert.ok(i > 0 && /\bt \* \(?\./.test(src.slice(i, src.indexOf('`;', i))), `${id} ${mode}: its shader stands still`); continue; }
    assert.ok(far > 0.002 || turns > 0.002 || swings > 0.02, `${id} ${mode}: nothing moves`); // a swing and the lanterns hang and sway
  }
});
test('nothing appears or disappears in view: it comes and goes at an edge, behind something, or from the end of a road', () => {
  const hidden = { oa: (p) => p.x < 0.27 || p.x > 1.40, pr: (p) => p.wide < 0.02, ra: (p) => p.wide < 0.02, pw: (p) => p.x < -.09 || p.x > 1.85 };
  for (const id of C.IDS) for (const mode of C.MODES) { let was = null; for (let t = 0; t < C.ROUND * 4; t += 0.25) {
    const now = things(id, mode, t), out = (p) => p.x + p.wide / 2 < 0.004 || p.x - p.wide / 2 > C.WIDE - 0.004 || p.y - p.tall > 0.99 || (hidden[p.name.slice(0, 2)] || (() => false))(p);
    if (was) for (const [one, two] of [[was, now], [now, was]]) for (const p of one) if (!two.some((q) => q.name.replace(/\d+$/, '').slice(0, 5) === p.name.replace(/\d+$/, '').slice(0, 5) && Math.hypot(q.x - p.x, q.y - p.y) < 0.012) && !out(p)) assert.fail(`${id} ${mode}: ${p.name} at ${t}: ${p.x.toFixed(3)}, ${p.y.toFixed(3)}`);
    was = now;
  } }
});
test('buildings stand still (3.7.2): only a painted sky and water run, and nothing in front of them', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'src', '76k-scene-places.js'), 'utf8'), flows = src.slice(src.indexOf('const PLACE_FLOWS'), src.indexOf('const PLACE_CLEAR'));
  assert.match(flows, /run[^;]*\* max\(step\(\.94, a\), water\)/); assert.match(flows, /water = step\(abs\(a - \.4\), \.06\)/);
});
test('a camel keeps its load for the whole way (3.7.2: they flashed), and no picture of a step is missing', () => {
  const load = (t) => things('oasis', 'day', t).map((p) => p.name.replace(/\d+$/, '')).sort().join(); const seen = new Set();
  for (let t = 40; t < 60; t += 0.05) { const line = load(t); assert.ok(line.split(',').length === 6, `${t}: ${line}`); seen.add(line); }
  assert.deepEqual([...seen], ['oa_a,oa_a,oa_a,oa_a,oa_b,oa_c']);
  for (const n of 'abc') for (let i = 0; i < 24; i++) assert.ok(C.CELLS[`oa_${n}${i}`], `oa_${n}${i}`);
});
test('a swan looks where it swims (3.7.3), and the lanterns on the pond hardly move', () => {
  const R = 1 / 8, swans = (t) => things('priver', 'night', t).filter((p) => /^pr_swan/.test(p.name)).sort((a, b) => a.y - b.y), step = (n) => Number(n.replace('pr_swan', ''));
  let seen = 0;
  for (let t = 0; t < 160; t += 1.7) {
    const now = swans(t), next = swans(t + R); assert.equal(now.length, 2);
    for (const a of now) {
      const b = next.reduce((m, p) => (Math.hypot(p.x - a.x, p.y - a.y) < Math.hypot(m.x - a.x, m.y - a.y) ? p : m)), dx = b.x - a.x, dy = b.y - a.y, up = (step(a.name) / 24 - 0.5) * Math.PI;
      if (Math.abs(dx) > 1e-4) { assert.equal(Math.sign(dx), Math.sign(a.s), `${t}: swims backwards`); seen++; }
      if (Math.abs(dy) > 6e-5) assert.equal(Math.sign(-dy), Math.sign(up), `${t}: looks away from its way`);
      assert.ok(Math.hypot(dx, dy) / R < 0.004);
    }
  }
  assert.ok(seen > 150);
  const at = (t) => things('blossom', 'night', t).filter((p) => p.name === 'bl_light').map((p) => p.x), [a, b] = [at(20), at(30)];
  assert.ok(a.length > 3 && a.every((x) => b.some((y) => y - x > 0.02 && y - x < 0.04)), 'about .003 window heights a second');
});
test('no fish in the garden and no swans in Drammen', () => { for (const name of Object.keys(C.CELLS)) assert.ok(!/^(dr_sw|dr_cyg|bl_carp|bl_koi)/.test(name), name); for (const mode of C.MODES) for (let t = 0; t < 320; t += 5) assert.ok(!things('drammen', mode, t).some((p) => /swan|cygnet/.test(p.name))); });
test('near hides far: camels only on the far ridge and small, the eagle only before the sky', () => {
  let most = 0; for (let t = 0; t < 320; t += 1) { const line = things('oasis', 'evening', t); most = Math.max(most, line.length); for (const p of line) { assert.equal(p.how, 10); assert.ok(p.tall < 0.03 && p.y > 0.49 && p.y < 0.56, `${p.x} ${p.y}`); } } assert.equal(most, 6);
  for (let t = 0; t < 320; t += 1) { const all = things('valley', 'day', t), eagle = all.find((p) => p.name === 'va_eagle'); assert.equal(eagle.how, 10); assert.ok(eagle.wide < 0.05); }
});
test('a ribbon of the painted skies: one line without a jump, that rolls up to the middle of its curl and gets narrower there', () => {
  const { ribbon } = require('../web/places.js').sky, curl = [0.6, 0.3, 0.08, -1, 1.6], pts = ribbon([-0.05, 0.2, 1, 0.1], curl);
  for (let i = 1; i < pts.length; i++) { assert.ok(pts[i].every(Number.isFinite) && pts[i][2] > 0); assert.ok(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) < 0.03, `a jump at ${i}`); }
  const end = pts[pts.length - 1]; assert.ok(Math.hypot(end[0] - 0.6, end[1] - 0.3) < 0.012); assert.ok(end[2] < pts[60][2] / 5);
  const both = ribbon([0.3, 0.2, 0.06, -1, -1.35], curl); assert.ok(Math.hypot(both[0][0] - 0.3, both[0][1] - 0.2) < 0.012); // out of one curl, into another
});
test('the painted skies: the stars keep apart, so that no ring of strokes runs into another star', () => {
  const { stars } = require('../web/places.js').sky; for (const [id, list] of Object.entries(stars)) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const [x, y, r] = list[i], [X, Y, R] = list[j], d = Math.hypot(x - X, y - Y); assert.ok(d > (r + R) * 3.05, `${id} ${i} ${j}: ${d.toFixed(3)} of ${((r + R) * 3.05).toFixed(3)}`); }
});
test('painted night: every star has room for its whole halo, so its rings stay round it', () => {
  const { STARS, CURLS, MOON, HALO } = require('../web/places.js').sky, all = [...STARS.map(([x, y, r]) => [x, y, r * HALO]), [MOON[0], MOON[1], MOON[2] * HALO]];
  for (let i = 0; i < all.length; i++) { for (let j = i + 1; j < all.length; j++) { const d = Math.hypot(all[i][0] - all[j][0], all[i][1] - all[j][1]); assert.ok(d > (all[i][2] + all[j][2]) * 0.98, `${i} ${j}: ${d.toFixed(3)} of ${(all[i][2] + all[j][2]).toFixed(3)}`); } for (const [x, y, r] of CURLS) assert.ok(Math.hypot(all[i][0] - x, all[i][1] - y) > all[i][2] + r * 1.05, `star ${i} and the curl at ${x}`); }
});
test('which light: the painted ones are by night in the dark theme, the rainy street never has a clear day there', () => {
  const at = (id, light) => [3, 7, 12, 18, 23].map((h) => C.modeAt(h, light, id)[0]).join('');
  for (const id of ['pnight', 'priver', 'pmill', 'plavender', 'pwheat']) assert.equal(at(id, false), 'nnnnn'); assert.equal(at('meadow', false), 'neden'); assert.equal(at('blossom', false), 'neden'); assert.equal(at('rain', false), 'neeen'); assert.equal(at('valley', false), 'neden'); for (const id of PLACES) assert.equal(at(id, true), 'ddddd');
});
test('the map the paint moves by: still is 128, one way is above and the other below it', () => {
  const f = Brushes.flow(16 / 9, (x) => [x > 0.9 ? 1 : -1, 0], () => 0.5, () => 2, 4, 2); assert.deepEqual([...f.data.slice(0, 4)], [1, 128, 128, 255]); assert.deepEqual([...f.data.slice(12, 16)], [255, 128, 128, 255]);
});
