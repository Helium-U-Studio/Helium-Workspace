// The built-in trait table (web/traits.js): every value is one the editor offers, and the table
// does not contradict itself or the microbiology it is meant to repeat (3.0.1 test 5).
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../web/traits.js');

const G = T.BUILT_IN;
const names = Object.keys(G);
const vals = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const has = (name, key, v) => vals(G[name][key]).includes(v);

test('every genus gives the traits an identification starts from', () => {
  assert.ok(names.length >= 41, `${names.length} genera`);
  for (const n of names) {
    for (const k of ['gram', 'shape', 'arrangement', 'oxygen', 'catalase', 'oxidase', 'spores', 'acidfast']) {
      assert.notEqual(G[n][k], undefined, `${n} has no ${k}`);
    }
    assert.match(n, T.GENUS_NAME_RE, `${n} is not a genus name`);
  }
});

test('every value is one the editor offers, and every resistance key exists', () => {
  const options = new Map();
  for (const list of Object.values(T.OPTIONS)) for (const [key, , choices] of list) options.set(key, new Set(choices.map(([v]) => v)));
  for (const n of names) {
    for (const [key, v] of Object.entries(G[n])) {
      if (key === 'r' || key === 'note') continue;
      if (T.TOLERANCE_KEYS.includes(key)) { assert.ok(['grows', 'inhibited', 'var'].includes(v), `${n}.${key} = ${v}`); continue; }
      assert.ok(options.has(key), `${n} has an unknown trait ${key}`);
      for (const x of vals(v)) assert.ok(x === 'var' || options.get(key).has(x), `${n}.${key} = ${x} is not an option`);
    }
    for (const k of G[n].r || []) assert.ok(T.RESISTANCE_KEYS.includes(k), `${n} is resistant to an unknown ${k}`);
  }
});

test('the Gram stain agrees with the resistances that follow from it', () => {
  for (const n of names) {
    const r = G[n].r || [];
    if (G[n].gram === 'neg') {
      // no vancomycin through an outer membrane; daptomycin needs a Gram-positive membrane
      assert.ok(r.includes('vancomycin'), `${n} is Gram-negative but not vancomycin-resistant`);
      assert.ok(r.includes('daptomycin'), `${n} is Gram-negative but not daptomycin-resistant`);
      assert.ok(!r.includes('aztreonam') || ['Acinetobacter'].includes(n), `${n} is Gram-negative and aztreonam-resistant, which needs a reason`);
    } else {
      // EUCAST: Gram-positives are intrinsically resistant to aztreonam and polymyxins
      assert.ok(r.includes('aztreonam'), `${n} is Gram-positive but not aztreonam-resistant`);
      assert.ok(r.includes('colistin'), `${n} is Gram-positive but not colistin-resistant`);
      assert.ok(!r.includes('vancomycin'), `${n} is Gram-positive and vancomycin-resistant, which is acquired, not intrinsic`);
    }
  }
});

test('oxygen agrees with the drugs that need it', () => {
  for (const n of names) {
    const ox = vals(G[n].oxygen), r = G[n].r || [];
    // metronidazole is only turned into its active form without oxygen
    if (ox.every((o) => o === 'aerobe' || o === 'facultative')) assert.ok(r.includes('metronidazole'), `${n} never grows anaerobically but is not metronidazole-resistant`);
    // aminoglycosides are carried in by an oxygen-driven pump
    if (ox.every((o) => o === 'anaerobe')) {
      assert.ok(r.includes('gentamicin') && r.includes('kanamycin'), `${n} is a strict anaerobe but not aminoglycoside-resistant`);
      assert.ok(!r.includes('metronidazole') || n === 'Cutibacterium', `${n} is anaerobic and metronidazole-resistant, which needs a reason`);
    }
  }
});

test('shape, arrangement and the tests that go with them', () => {
  // acid-fast walls are mycolic-acid walls: those genera are the actinomycetes here
  for (const n of names) {
    if (has(n, 'acidfast', 'yes') || has(n, 'acidfast', 'var')) {
      assert.equal(G[n].gram, 'pos', `${n} is acid-fast but Gram-negative`);
      assert.ok(['Mycobacterium', 'Nocardia', 'Rhodococcus'].includes(n), `${n} is acid-fast, which is unexpected`);
    }
    // coagulase is a staphylococcal test; it is only meaningful on Gram-positive cocci
    if (G[n].coagulase !== undefined) assert.ok(G[n].gram === 'pos' && has(n, 'shape', 'cocci'), `${n} has a coagulase value but is not a Gram-positive coccus`);
    // Lancefield grouping is a streptococcal wall antigen
    if (G[n].lancefield !== undefined) assert.ok(['Streptococcus', 'Enterococcus'].includes(n), `${n} has a Lancefield group`);
    if (has(n, 'spores', 'yes')) assert.ok(['Bacillus', 'Clostridium', 'Clostridioides', 'Streptomyces'].includes(n), `${n} forms spores, which is unexpected`);
  }
});

test('the genera every teaching lab separates are still separable', () => {
  // the classic pairs, and the trait that tells them apart
  const apart = [
    ['Staphylococcus', 'Streptococcus', 'catalase'],
    ['Staphylococcus', 'Micrococcus', 'oxidase'],
    ['Escherichia', 'Salmonella', 'lactose'],
    ['Escherichia', 'Shigella', 'motile'],
    ['Pseudomonas', 'Acinetobacter', 'oxidase'],
    ['Neisseria', 'Moraxella', 'shape'],
    ['Nocardia', 'Streptomyces', 'acidfast'],
  ];
  for (const [a, b, key] of apart) {
    const x = vals(G[a][key]).join(','), y = vals(G[b][key]).join(',');
    assert.notEqual(x, y, `${a} and ${b} have the same ${key} (${x}), so the table cannot tell them apart`);
  }
  // and the discs that separate the two Gram-positive cocci
  assert.ok((G.Staphylococcus.r || []).includes('bacitracin'), 'Staphylococcus should be bacitracin (0.04 U) resistant');
  assert.ok(!(G.Micrococcus.r || []).includes('bacitracin'), 'Micrococcus should be bacitracin (0.04 U) susceptible');
  assert.ok((G.Micrococcus.r || []).includes('lysostaphin'), 'Micrococcus should be lysostaphin resistant');
  assert.ok(!(G.Staphylococcus.r || []).includes('lysostaphin'), 'Staphylococcus should be lysostaphin susceptible');
});

test('what grows on MacConkey agrees with the Gram stain', () => {
  for (const n of names) {
    if (G[n].macconkey === 'grows') assert.equal(G[n].gram, 'neg', `${n} grows on MacConkey but is Gram-positive`);
    // lactose on MacConkey only means something for a genus that grows on it
    if (G[n].lactose !== undefined) assert.notEqual(G[n].macconkey, 'inhibited', `${n} has a MacConkey lactose value but does not grow on MacConkey`);
  }
});

test('the user’s table is merged over the built-ins and can always be put back', () => {
  const mine = { version: T.TABLE_VERSION, genera: { Escherichia: { gram: 'pos' }, Madeupella: { gram: 'neg', shape: ['rods'] } } };
  const merged = T.mergedGenera(mine);
  assert.equal(merged.Escherichia.gram, 'pos', 'my change wins');
  assert.equal(merged.Escherichia.shape, undefined, 'a changed genus replaces the built-in whole (the editor starts from a copy of it)');
  assert.ok(merged.Madeupella, 'my own genus is there');
  assert.equal(T.originOf('Escherichia', mine), 'overridden');
  assert.equal(T.originOf('Madeupella', mine), 'added');
  assert.equal(T.originOf('Salmonella', mine), 'built-in');
  // putting everything back leaves exactly the built-ins
  const back = T.mergedGenera({ version: T.TABLE_VERSION, genera: {} });
  assert.deepEqual(Object.keys(back).sort(), names.slice().sort());
  assert.equal(back.Escherichia.gram, 'neg');
});
