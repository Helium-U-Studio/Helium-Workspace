const test = require('node:test');
const assert = require('node:assert');
const quick = require('./quick.js');
const L = require('../web/lab.js');
const T = require('../web/traits.js');

const close = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test('sequences: cleaning FASTA and RNA, reverse complement, composition, translation', () => {
  const c = L.clean('>my gene\nAUG gcu\n12 uaa\n');
  assert.deepStrictEqual([c.seq, c.name, c.rna, c.error], ['ATGGCTTAA', 'my gene', true, '']);
  assert.match(L.clean('ATGXQ').error, /“X”/);
  assert.strictEqual(L.clean('').seq, '');
  assert.strictEqual(L.revcomp('ATGCRYN'), 'NRYGCAT');
  assert.strictEqual(L.revcomp(L.revcomp('ACGTKMSWBDHV')), 'ACGTKMSWBDHV');
  const comp = L.composition('GGCCAT');
  assert.ok(close(comp.gc, 66.66666666666667));
  assert.strictEqual(L.composition('NNNN').gc, 0, 'no known bases');
  assert.strictEqual(L.translate('ATGGCTTAA'), 'MA*');
  assert.strictEqual(L.translate('ATGGCTTAA', 1), 'WL');
  assert.strictEqual(L.translate('ATGNNNTAA'), 'MX*', 'ambiguous codons read as X');
  // every codon of the standard table
  assert.strictEqual(L.translate('TTTTTATTGCTTTGGTAATAGTGA'), 'FLLLW***');
});

test('sequences: ORFs on both strands with 1-based positions; Tm', () => {
  const orf = 'ATG' + 'GCT'.repeat(10) + 'TAA'; // 11 amino acids, 36 bases
  const s = 'CC' + orf + 'GG';
  const found = L.orfs(s, { minAa: 10, table: 1 });
  const plus = found.find((o) => o.strand === '+');
  assert.deepStrictEqual([plus.start, plus.end, plus.aa, plus.frame, plus.protein], [3, 38, 11, 3, 'MAAAAAAAAAA']);
  // the same ORF on the other strand: positions count down on the sequence as given
  const minus = L.orfs(L.revcomp(s), { minAa: 10, table: 1 }).find((o) => o.strand === '-');
  assert.deepStrictEqual([minus.start, minus.end, minus.aa], [38, 3, 11]);
  assert.strictEqual(L.orfs(s, { minAa: 12, table: 1 }).length, 0, 'too short');
  // table 11 also starts at GTG
  const g = 'GTG' + 'GCT'.repeat(10) + 'TGA';
  assert.strictEqual(L.orfs(g, { minAa: 10, table: 1 }).length, 0);
  assert.strictEqual(L.orfs(g, { minAa: 10, table: 11 })[0].protein[0], 'M', 'an alternative start still reads as M');
  // a long random sequence finishes quickly
  let rnd = 7;
  const big = Array.from({ length: 200000 }, () => 'ACGT'[(rnd = (rnd * 1103515245 + 12345) % 2147483648) % 4]).join('');
  const t = performance.now();
  L.orfs(big, { minAa: 50 });
  quick(t, 3000);
  assert.strictEqual(L.tm('ATGC'), 12, 'Wallace: 2(A+T) + 4(G+C)');
  assert.ok(close(L.tm('ATGCATGCATGCATGCATGC'), 64.9 + (41 * (10 - 16.4)) / 20));
});

test('dilutions: C1V1 = C2V2 each way with units, the stock warning, serial dilutions', () => {
  // 10 mM stock to 100 µM in 1 mL: 10 µL of stock, 990 µL of diluent
  const v1 = L.c1v1({ c1: { value: 10, unit: 'mM' }, v1: { unit: 'µL' }, c2: { value: 100, unit: 'µM' }, v2: { value: 1, unit: 'mL' } }, 'v1');
  assert.ok(close(v1.value, 10) && v1.unit === 'µL');
  assert.ok(close(v1.diluent.value, 0.99) && v1.diluent.unit === 'mL');
  const c2 = L.c1v1({ c1: { value: 5, unit: 'mg/mL' }, v1: { value: 20, unit: 'µL' }, c2: { unit: 'µg/mL' }, v2: { value: 2, unit: 'mL' } }, 'c2');
  assert.ok(close(c2.value, 50));
  const c1 = L.c1v1({ c1: { unit: 'M' }, v1: { value: 1, unit: 'mL' }, c2: { value: 1, unit: 'mM' }, v2: { value: 1, unit: 'L' } }, 'c1');
  assert.ok(close(c1.value, 1));
  const v2 = L.c1v1({ c1: { value: 10, unit: 'X' }, v1: { value: 100, unit: 'mL' }, c2: { value: 1, unit: 'X' }, v2: { unit: 'L' } }, 'v2');
  assert.ok(close(v2.value, 1), '10X buffer');
  assert.match(L.c1v1({ c1: { value: 1, unit: 'mM' }, v1: { unit: 'mL' }, c2: { value: 1, unit: 'mg/mL' }, v2: { value: 1, unit: 'mL' } }, 'v1').error, /molar/);
  assert.match(L.c1v1({ c1: { value: 1, unit: 'mM' }, v1: { unit: 'mL' }, c2: { value: -1, unit: 'mM' }, v2: { value: 1, unit: 'mL' } }, 'v1').error, /above zero/);
  assert.ok(L.c1v1({ c1: { value: 1, unit: 'mM' }, v1: { unit: 'mL' }, c2: { value: 2, unit: 'mM' }, v2: { value: 1, unit: 'mL' } }, 'v1').warning, 'a weaker stock is flagged');
  const s = L.serial({ start: { value: 1, unit: 'M' }, factor: 10, steps: 6, vol: { value: 1, unit: 'mL' } });
  assert.strictEqual(s.rows.length, 6);
  assert.ok(close(s.rows[5].conc, 1e-6) && s.rows[5].dilution === 1e6);
  assert.ok(close(s.transfer, 0.1) && close(s.diluent, 0.9));
  assert.match(L.serial({ start: { value: 1, unit: 'M' }, factor: 1, steps: 3, vol: { value: 1, unit: 'mL' } }).error, /more than 1/);
  assert.match(L.serial({ start: { value: 1, unit: 'M' }, factor: 2, steps: 99, vol: { value: 1, unit: 'mL' } }).error, /24/);
});

test('molarity: mass, concentration, volume and molar mass', () => {
  // 500 mL of 0.5 M NaCl (58.44 g/mol) needs 14.61 g
  const m = L.molar({ conc: { value: 0.5, unit: 'M' }, vol: { value: 500, unit: 'mL' }, mw: 58.44 }, 'mass');
  assert.ok(close(m.value, 14.61) && m.unit === 'g');
  const c = L.molar({ mass: { value: 58.44, unit: 'mg' }, vol: { value: 10, unit: 'mL' }, mw: 58.44 }, 'conc');
  assert.ok(close(c.value, 100) && c.unit === 'mM');
  const v = L.molar({ mass: { value: 1, unit: 'g' }, conc: { value: 1, unit: 'M' }, mw: 100 }, 'vol');
  assert.ok(close(v.value, 10) && v.unit === 'mL');
  const w = L.molar({ mass: { value: 5.844, unit: 'g' }, conc: { value: 1, unit: 'M' }, vol: { value: 100, unit: 'mL' } }, 'mw');
  assert.ok(close(w.value, 58.44));
  assert.match(L.molar({ conc: { value: 1, unit: 'mg/mL' }, vol: { value: 1, unit: 'mL' }, mw: 10 }, 'mass').error, /molar unit/);
  assert.match(L.molar({ conc: { value: 1, unit: 'M' }, vol: { value: 1, unit: 'mL' } }, 'mass').error, /three/);
  assert.strictEqual(L.nice(0.000012346), '1.235 × 10⁻⁵');
  assert.strictEqual(L.nice(1.5e9), '1.5 × 10⁹');
  assert.strictEqual(L.nice(14.6100001), '14.61');
});

test('colonies: CFU/mL from a plate, the countable range, and the mean over plates', () => {
  // 150 colonies from 100 µL of the 10⁻⁶ dilution: 1.5 × 10⁹ CFU/mL
  const r = L.cfu({ colonies: 150, dilution: 1e-6, volUl: 100 });
  assert.ok(close(r.value, 1.5e9) && r.inRange && !r.note);
  assert.match(L.cfu({ colonies: 12, dilution: 1e-6, volUl: 100 }).note, /too few/);
  assert.match(L.cfu({ colonies: 420, dilution: 1e-6, volUl: 100 }).note, /too many/);
  assert.match(L.cfu({ colonies: 1.5, dilution: 1e-6, volUl: 100 }).error, /whole/);
  assert.match(L.cfu({ colonies: 10, dilution: 10, volUl: 100 }).error, /fraction/);
  const mean = L.cfuMean([{ colonies: 150, dilution: 1e-6, volUl: 100 }, { colonies: 16, dilution: 1e-7, volUl: 100 }, { colonies: 170, dilution: 1e-6, volUl: 100 }]);
  assert.ok(close(mean.value, 1.6e9) && mean.plates === 2 && mean.allInRange, 'the plate under 30 is left out');
  const only = L.cfuMean([{ colonies: 10, dilution: 1e-3, volUl: 100 }]);
  assert.ok(close(only.value, 1e5) && !only.allInRange);
  assert.match(L.cfuMean([]).error, /No plate/);
});

test('identification key: every path ends in a genus, and every answer is a Sequence ID trait', () => {
  const opts = Object.fromEntries(Object.values(T.OPTIONS).flat().map(([k, , vals]) => [k, vals.map((v) => v[0])]));
  const ends = [];
  const visit = (answers) => {
    const w = L.walk(answers);
    if (w.result) { ends.push(w.result.genus); return; }
    assert.ok(w.question, `a question after ${answers}`);
    assert.ok(opts[w.question.key], `${w.question.key} is a checklist trait`);
    for (const [v] of w.question.a) {
      if (v) assert.ok(opts[w.question.key].includes(v), `${w.question.key}=${v} is a checklist value`);
      visit([...answers, v]);
    }
  };
  visit([]);
  assert.ok(ends.length >= 20 && ends.includes('Staphylococcus') && ends.includes('Klebsiella') && ends.includes('Mycobacterium'), ends.join());
  const w = L.walk(['pos', 'cocci', 'pos', 'pos']);
  assert.strictEqual(w.result.genus, 'Staphylococcus');
  assert.deepStrictEqual(L.ticks(w.path), { gram: 'pos', shape: 'cocci', catalase: 'pos', coagulase: 'pos' });
  assert.strictEqual(L.walk(['neg', 'nonsense']).next, 'gnShape', 'a wrong answer stops at its question');
  assert.deepStrictEqual(L.ticks(L.walk(['pos', 'cocci', 'neg', '']).path), { gram: 'pos', shape: 'cocci', catalase: 'neg' });
});

test('API strips: test order, groups of three, published profiles, cleaning', () => {
  const S = L.STRIPS;
  // strip orders from the package inserts
  assert.deepStrictEqual(S.api20e.tests.map((t) => t[0]), ['ONPG', 'ADH', 'LDC', 'ODC', 'CIT', 'H2S', 'URE', 'TDA', 'IND', 'VP', 'GEL', 'GLU', 'MAN', 'INO', 'SOR', 'RHA', 'SAC', 'MEL', 'AMY', 'ARA', 'OX']);
  assert.deepStrictEqual(S.api20ne.tests.map((t) => t[0]), ['NO3', 'TRP', 'GLU', 'ADH', 'URE', 'ESC', 'GEL', 'PNPG', 'GLUa', 'ARA', 'MNE', 'MAN', 'NAG', 'MAL', 'GNT', 'CAP', 'ADI', 'MLT', 'CIT', 'PAC', 'OX']);
  assert.deepStrictEqual(S.apistaph.tests.map((t) => t[0]), ['0', 'GLU', 'FRU', 'MNE', 'MAL', 'LAC', 'TRE', 'MAN', 'XLT', 'MEL', 'NIT', 'PAL', 'VP', 'RAF', 'XYL', 'SAC', 'MDG', 'NAG', 'ADH', 'URE', 'LSTR']);
  assert.deepStrictEqual(S.api20strep.tests.map((t) => t[0]), ['VP', 'HIP', 'ESC', 'PYRA', 'αGAL', 'βGUR', 'βGAL', 'PAL', 'LAP', 'ADH', 'RIB', 'ARA', 'MAN', 'SOR', 'LAC', 'TRE', 'INU', 'RAF', 'AMD', 'GLYG', 'βHEM']);
  assert.strictEqual(S.api50ch.tests.length, 50);
  assert.deepStrictEqual([S.api50ch.tests[18][0], S.api50ch.tests[19][0], S.api50ch.tests[40][0], S.api50ch.tests[45][0], S.api50ch.tests[49][0]], ['MAN', 'SOR', 'TUR', 'DARL', '5KG']);
  for (const k of ['api20e', 'api20ne', 'apistaph', 'api20strep']) assert.strictEqual(L.apiGroups(k).length, 7, `${k} has a 7-digit profile`);
  // the textbook E. coli on API 20 E, and S. aureus on API Staph (0 control first)
  assert.strictEqual(L.apiProfile('api20e', { ONPG: true, LDC: true, ODC: true, IND: true, GLU: true, MAN: true, SOR: true, RHA: true, MEL: true, ARA: true }), '5144552');
  assert.strictEqual(L.apiProfile('apistaph', { GLU: true, FRU: true, MNE: true, MAL: true, LAC: true, TRE: true, MAN: true, NIT: true, PAL: true, VP: true, SAC: true, NAG: true, ADH: true, URE: true }), '6736153');
  // the 21st test is worth 4 in the last group; nothing read is all zeros
  assert.strictEqual(L.apiProfile('api20e', { OX: true }), '0000004');
  assert.strictEqual(L.apiProfile('api20strep', { 'βHEM': true }), '0000004');
  assert.strictEqual(L.apiProfile('api20ne', {}), '0000000');
  assert.strictEqual(L.apiProfile('api50ch', { GLU: true }), '', '50 CH has no profile');
  assert.strictEqual(L.apiProfile('nope', {}), '');
  // a negative does not add, and "true" as text is not a positive
  assert.strictEqual(L.apiProfile('api20e', { ONPG: false, ADH: 'true', LDC: true }), '4000000');
  assert.deepStrictEqual(L.apiClean('apistaph', { 0: true, GLU: true, FAKE: true, URE: false, MAN: 'yes' }), { GLU: true, URE: false });
  for (const st of Object.values(S)) for (const t of st.tests) assert.ok(t[0] && t[1] && t[2] && t[3], `${st.name} ${t[0]} has a name and both readings`);
});
