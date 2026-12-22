// Tests for web/genetools.js (3.0.1 test 5).
//
// The restriction positions, melting temperatures and alignment scores are checked against
// Biopython, whose values were written to test/fixtures/genetools-biopython.json by a script
// recorded in that folder's README. Biopython is the reference implementation microbiologists
// actually use, so agreeing with it to the digit is the only claim worth making about this module.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const G = require('../web/genetools.js');
const ref = require('./fixtures/genetools-biopython.json');

// A fixed 600 bp sequence with ordinary base composition, for the primer rules to work on.
// Written out rather than generated so the test is the same run to run.
const SEQ600 = [
  'AGCTCTACTGGATTGCAATCCATTCACGTCTTGAGCTCGAAAGAAAAAGATACTTCGTGC',
  'ATCGCGAAGCTACCACAGGGAATAGGTAACAGGGATAATCTGGGTGACGCCTGGCGCTCA',
  'ATAACCGACTACATGCGGCGCTTATTGCCGCTCGTGCAGTCCATGACCGAGACCAACCAT',
  'TTAGAATGGTGAGATCTCTCCACAACACTCCTTTCCATCTTTAGTCTCCTGTCTTCTAAA',
  'GGGTTACTGCTGCAAGGACGGATTAAATAAGCCAAATGACCATGCACGTGTTACGCTAAG',
  'CGGGCATCCGGCAACGGAGGATGCCTATTTAAAAGTCTGATCTGCGCTAATTCCACACGC',
  'TACGCACCCATGGCACGACTTGGGCTATGAAGAAGCCAACTGTGACGATGGTAGGGGTCT',
  'TGCGCATTCTTTTGTCGCGTTTTCCACAACCGCTCGCGATCCCTTGTTCGTACTTGGCAG',
  'ATCCTCTAACCCCCGCAGTCACATAGCCGCGAAACGCTTAGCGCAACCCGCTATAGTTCG',
  'ATTCCTTGATACATTCGGGGCTGGGCGATAAAGGGGGTTACCAATGTGGGATTAATTAGT',
].join('');

test('melting temperature agrees with Biopython (DNA_NN3, entropy salt correction)', () => {
  assert.ok(ref.tm.length >= 30, 'the fixture should cover a spread of lengths and GC');
  let worst = 0;
  for (const c of ref.tm) {
    const mine = G.tmNN(c.seq, { primer: 500e-9, na: 0.05 });
    assert.notStrictEqual(mine, null, `${c.seq} should have a Tm`);
    worst = Math.max(worst, Math.abs(mine - c.tm));
  }
  // the module rounds to 0.01 °C, so anything inside that is agreement
  assert.ok(worst <= 0.01, `worst difference from Biopython was ${worst} °C`);
});

test('melting temperature refuses an ambiguous or too-short sequence', () => {
  assert.strictEqual(G.tmNN('ACGTN'), null);
  assert.strictEqual(G.tmNN('A'), null);
  assert.strictEqual(G.tmNN(''), null);
});

test('restriction sites agree with Biopython, linear and circular', () => {
  let compared = 0;
  for (const c of ref.sites) {
    const mine = {};
    for (const x of G.sites(c.seq, { circular: !!c.circular })) (mine[x.enzyme] = mine[x.enzyme] || []).push(x.at + 1);
    for (const k of Object.keys(mine)) mine[k] = [...new Set(mine[k])].sort((a, b) => a - b);
    for (const enzyme of new Set([...Object.keys(mine), ...Object.keys(c.cuts)])) {
      assert.deepStrictEqual(mine[enzyme] || [], c.cuts[enzyme] || [], `${enzyme} on the ${c.circular ? 'circular' : 'linear'} sequence`);
      compared++;
    }
  }
  assert.ok(compared >= 20, `only ${compared} enzyme results compared`);
});

test('a site on the reverse strand is found as well as one on the forward strand', () => {
  // NdeI (CATATG) is palindromic; HinfI (GANTC) is not, so its complement must be searched too
  const fwd = G.sites('TTTGAGTCTTT', { enzymes: ['HinfI'] });
  const rev = G.sites('TTTGACTCTTT', { enzymes: ['HinfI'] });
  assert.strictEqual(fwd.length, 1);
  assert.strictEqual(rev.length, 1, 'GACTC is GAGTC read the other way and must be found');
});

test('an ambiguous base in a recognition site matches what it stands for', () => {
  // HinfI is GANTC: all four bases must match the N
  for (const n of 'ACGT') assert.strictEqual(G.sites(`AAGA${n}TCAA`, { enzymes: ['HinfI'] }).length, 1, `GA${n}TC`);
});

test('a digest of a linear sequence returns fragments that sum to its length', () => {
  const seq = 'AAAAGAATTCTTTTTTGGATCCAAAAAAAA';
  const d = G.digest(seq, { enzymes: ['EcoRI', 'BamHI'] });
  assert.strictEqual(d.cuts.length, 2);
  assert.strictEqual(d.fragments.reduce((n, f) => n + f.length, 0), seq.length);
  assert.deepStrictEqual(d.fragments.map((f) => f.length), [...d.fragments.map((f) => f.length)].sort((a, b) => b - a), 'longest first, as a gel reads');
});

test('a circular sequence cut once gives one fragment of its whole length', () => {
  const seq = 'AAAAGAATTC' + 'TTTTTTTTTTTTTTTTTTTT';
  const d = G.digest(seq, { enzymes: ['EcoRI'], circular: true });
  assert.strictEqual(d.cuts.length, 1);
  assert.strictEqual(d.fragments.length, 1);
  assert.strictEqual(d.fragments[0].length, seq.length);
});

test('an uncut linear sequence is one fragment; an uncut circular one is none', () => {
  assert.deepStrictEqual(G.digest('AAAAAAAA', { enzymes: ['EcoRI'] }).fragments, [{ from: 1, to: 8, length: 8 }]);
  assert.deepStrictEqual(G.digest('AAAAAAAA', { enzymes: ['EcoRI'], circular: true }).fragments, []);
});

test('single cutters and non-cutters are the two halves of choosing a cloning site', () => {
  const seq = 'GGGGGAATTCGGGGGGGGGGGGGGGGGGGG';
  assert.ok(G.cutters(seq, 1).includes('EcoRI'));
  assert.ok(!G.nonCutters(seq).includes('EcoRI'));
  assert.ok(G.nonCutters(seq).includes('BamHI'), 'GGATCC is not in this sequence');
  for (const e of G.cutters(seq, 1)) assert.ok(!G.nonCutters(seq).includes(e), `${e} cannot be both`);
});

test('alignment scores agree with Biopython', () => {
  assert.ok(ref.align.length >= 10);
  for (const c of ref.align) {
    const r = G.align(c.a, c.b, { match: 2, mismatch: -1, gap: -2 });
    assert.strictEqual(r.score, c.score, `${c.a} vs ${c.b}`);
  }
});

test('an alignment of a sequence with itself is complete identity and no gaps', () => {
  const s = 'ACGTTGCAACGTTGCAACGT';
  const r = G.align(s, s);
  assert.strictEqual(r.identity, 1);
  assert.strictEqual(r.gaps, 0);
  assert.strictEqual(r.a, r.b);
});

test('alignment refuses a pair too long to hold in memory rather than filling it', () => {
  const huge = "A".repeat(G.MAX_ALIGN + 1);
  assert.deepStrictEqual(G.align(huge, 'ACGT'), { tooLong: true, max: G.MAX_ALIGN });
  assert.strictEqual(G.align('', 'ACGT'), null);
});

test('local alignment finds a shared stretch inside two otherwise unrelated sequences', () => {
  const core = 'ACGTTGCAACGTTGCA';
  const r = G.align('TTTTTTTTTT' + core + 'GGGGGGGGGG', 'CCCCC' + core + 'AAAAA', { local: true });
  assert.ok(r.identity > 0.9, `identity was ${r.identity}`);
  assert.ok(r.a.includes(core.slice(0, 10)));
});

test('guides sit next to a PAM and carry their position on the right strand', () => {
  const seq = 'A'.repeat(10) + 'ACGTACGTACGTACGTACGT' + 'TGG' + 'A'.repeat(10);
  const gs = G.guides(seq);
  const hit = gs.find((g) => g.seq === 'ACGTACGTACGTACGTACGT');
  assert.ok(hit, 'the 20 bases before an NGG should be a guide');
  assert.strictEqual(hit.pam, 'TGG');
  assert.strictEqual(hit.strand, '+');
  assert.strictEqual(hit.from, 11);
  assert.strictEqual(hit.to, 30);
  assert.strictEqual(seq.slice(hit.from - 1, hit.to), hit.seq, 'from/to must point at the guide');
});

test('a guide on the reverse strand reports a position that reads back correctly', () => {
  const guide = 'ACGTACGTACGTACGTACGT';
  const seq = 'TTTTT' + 'CCA' + G.rc(guide) + 'TTTTT'; // CCN on top == NGG on the bottom
  const hit = G.guides(seq).find((g) => g.seq === guide);
  assert.ok(hit, 'a guide on the bottom strand should be found');
  assert.strictEqual(hit.strand, '-');
  assert.strictEqual(G.rc(seq.slice(hit.from - 1, hit.to)), guide);
});

test('a guide is marked down for a poly-T run, bad GC and repeats elsewhere', () => {
  const polyT = G.guides('A'.repeat(5) + 'ACGTTTTTACGTACGTACGT' + 'TGG' + 'A'.repeat(5)).find((g) => g.poly);
  assert.ok(polyT, 'a TTTT run should be flagged');
  assert.ok(polyT.score < 100);
  // the same guide twice in one sequence: each should see one off-target
  const g = 'ACGTACGTACGTACGTACGT';
  const twice = G.guides(`AAAAA${g}TGGAAAAA${g}TGGAAAAA`).filter((x) => x.seq === g);
  assert.strictEqual(twice.length, 2);
  for (const x of twice) assert.strictEqual(x.offTargets, 1, 'each copy sees the other');
});

test('other enzymes use their own PAM and guide length', () => {
  const g21 = 'ACGTACGTACGTACGTACGTA';
  const sa = G.guides('AAAAA' + g21 + 'AAGAAT' + 'AAAAA', { enzyme: 'SaCas9' }).find((x) => x.seq === g21);
  assert.ok(sa, 'SaCas9 reads NNGRRT and a 21-base guide');
  assert.strictEqual(sa.pam, 'AAGAAT');
  const cas12 = G.guides('AAAAA' + 'TTTC' + 'ACGTACGTACGTACGTACGTACG' + 'AAAAA', { enzyme: 'Cas12a' });
  assert.ok(cas12.some((x) => x.pam === 'TTTC'), 'Cas12a reads TTTV in front of its guide');
});

test('primer pairs come back matched in Tm and inside the asked-for region', () => {
  const seq = SEQ600;
  const { pairs } = G.primers(seq, { from: 1, to: 600 });
  assert.ok(pairs.length > 0, 'some pair should meet the rules on a mixed sequence');
  for (const p of pairs) {
    assert.ok(p.tmDiff <= 3, 'the pair must anneal at the same temperature');
    for (const side of [p.forward, p.reverse]) {
      assert.ok(side.tm >= 55 && side.tm <= 65, `Tm ${side.tm} outside the window`);
      assert.ok(side.gc >= 40 && side.gc <= 60, `GC ${side.gc}% outside the window`);
      assert.ok(/[GC]$/.test(side.seq), 'a primer should end on G or C');
      assert.ok(!/(.)\1\1\1/.test(side.seq), 'no run of four identical bases');
    }
    assert.strictEqual(seq.slice(p.forward.from - 1, p.forward.to), p.forward.seq, 'the forward primer must be the sequence itself');
    assert.strictEqual(G.rc(seq.slice(p.reverse.from - 1, p.reverse.to)), p.reverse.seq, 'the reverse primer must be the other strand');
    assert.strictEqual(p.product, p.reverse.to - p.forward.from + 1);
  }
});

test('primers say so plainly when the region is too short', () => {
  const r = G.primers('ACGT'.repeat(5), { from: 1, to: 20 });
  assert.deepStrictEqual(r.pairs, []);
  assert.match(r.note, /too short/);
});

test('a profile is read from plain lines or CSV, and nonsense is handed back', () => {
  const { loci, bad } = G.parseProfile('Locus Alleles\nD3S1358 15,16\nTH01,6,9.3\nFGA 24\nAmelogenin X,Y\nnot a locus line ???');
  assert.deepStrictEqual(loci.D3S1358, ['15', '16']);
  assert.deepStrictEqual(loci.TH01, ['6', '9.3'], 'microvariants like 9.3 are real alleles');
  assert.deepStrictEqual(loci.FGA, ['24'], 'one allele means a homozygote');
  assert.deepStrictEqual(loci.Amelogenin, ['X', 'Y']);
  assert.strictEqual(bad.length, 1, 'the unreadable line is reported, not dropped silently');
});

test('sex comes from amelogenin only', () => {
  assert.strictEqual(G.sexOf(G.parseProfile('Amelogenin X,Y').loci), '', 'a malformed argument gets no claim, and no crash');
  assert.strictEqual(G.sexOf(G.parseProfile('Amelogenin X,Y')), 'male (X,Y)');
  assert.strictEqual(G.sexOf(G.parseProfile('Amelogenin X')), 'female (X,X)');
  assert.strictEqual(G.sexOf(G.parseProfile('D3S1358 15,16')), '', 'no amelogenin, no claim about sex');
});

test('three or more alleles at a locus is a mixture, with a floor on contributors', () => {
  const one = G.mixture(G.parseProfile('D3S1358 15,16\nTH01 6,9.3'));
  assert.strictEqual(one.isMixture, false);
  const two = G.mixture(G.parseProfile('D3S1358 15,16,17\nTH01 6,7,8,9'));
  assert.strictEqual(two.isMixture, true);
  assert.strictEqual(two.loci.length, 2);
  assert.strictEqual(two.leastContributors, 2, 'four alleles need at least two people');
  const three = G.mixture(G.parseProfile('D3S1358 14,15,16,17,18'));
  assert.strictEqual(three.leastContributors, 3, 'five alleles need at least three');
});

test('one differing locus is an exclusion, whatever the rest of the profile does', () => {
  const nine = (f) => G.CODIS.slice(0, 9).map((l, i) => `${l} ${f(i)}`).join('\n');
  const a = G.parseProfile(nine(() => '15,16'));
  const b = G.parseProfile(nine((i) => (i === 4 ? '17,18' : '15,16')));
  const r = G.compare(a, b);
  assert.strictEqual(r.verdict, 'exclusion');
  assert.strictEqual(r.differing, 1);
  assert.strictEqual(r.shared, 9);
});

test('a comparison with too few shared loci is inconclusive, not a match', () => {
  const a = G.parseProfile('D3S1358 15,16\nTH01 6,9.3');
  assert.strictEqual(G.compare(a, a).verdict, 'inconclusive', 'two loci is not enough to say match');
  assert.strictEqual(G.compare(a, a, { minLoci: 2 }).verdict, 'match');
  const full = G.parseProfile(G.CODIS.map((l) => `${l} 15,16`).join('\n'));
  assert.strictEqual(G.compare(full, full).verdict, 'match');
});

test('a comparison names the loci only one profile has, rather than ignoring them', () => {
  const a = G.parseProfile('D3S1358 15,16\nTH01 6,9.3\nFGA 24,25');
  const b = G.parseProfile('D3S1358 15,16\nvWA 17,18');
  const r = G.compare(a, b);
  assert.deepStrictEqual(r.onlyIn1.sort(), ['FGA', 'TH01']);
  assert.deepStrictEqual(r.onlyIn2, ['VWA']);
});

test('amelogenin is never treated as a comparison locus', () => {
  const a = G.parseProfile('D3S1358 15,16\nAmelogenin X,Y');
  const b = G.parseProfile('D3S1358 15,16\nAmelogenin X');
  const r = G.compare(a, b, { minLoci: 1 });
  assert.strictEqual(r.differing, 0, 'a sex difference is not a locus mismatch');
  assert.strictEqual(r.verdict, 'match');
  assert.strictEqual(r.sex1, 'male (X,Y)');
  assert.strictEqual(r.sex2, 'female (X,X)');
});

test('a match probability is only given for loci whose frequencies were supplied', () => {
  const p = G.parseProfile('D3S1358 15,16\nTH01 6,9.3\nFGA 24,25');
  const r = G.rmp(p, { D3S1358: { 15: 0.25, 16: 0.25 }, TH01: { 6: 0.2, '9.3': 0.3 } });
  assert.deepStrictEqual(r.used.map((u) => u.locus), ['D3S1358', 'TH01']);
  assert.deepStrictEqual(r.skipped, ['FGA'], 'a locus with no frequencies is named, not guessed at');
  assert.ok(r.probability > 0 && r.probability < 1);
  assert.ok(Math.abs(r.oneIn - 1 / r.probability) < 1e-9);
});

test('with no frequencies at all there is no probability, not a made-up one', () => {
  const p = G.parseProfile(G.CODIS.map((l) => `${l} 15,16`).join('\n'));
  const r = G.rmp(p, {});
  assert.strictEqual(r.probability, null);
  assert.strictEqual(r.oneIn, null);
  assert.strictEqual(r.skipped.length, G.CODIS.length);
});

test('a homozygote is rarer than the matching heterozygote at the same frequencies', () => {
  const freqs = { D3S1358: { 15: 0.1, 16: 0.1 } };
  const homo = G.rmp(G.parseProfile('D3S1358 15'), freqs).probability;
  const het = G.rmp(G.parseProfile('D3S1358 15,16'), freqs).probability;
  assert.ok(homo < het, `homozygote ${homo} should be rarer than heterozygote ${het}`);
  // and the structure correction only ever makes a homozygote commoner, never rarer
  const noTheta = G.rmp(G.parseProfile('D3S1358 15'), freqs, { theta: 0 }).probability;
  assert.ok(homo > noTheta, 'theta accounts for shared ancestry, so it raises the homozygote');
  assert.ok(Math.abs(noTheta - 0.01) < 1e-12, 'with no correction a 0.1 allele gives p squared');
});

test('a frequency table is read, and impossible frequencies are rejected', () => {
  const { freqs, bad } = G.parseFreqs('Locus Allele Freq\nD3S1358 15 0.25\nD3S1358,16,0.25\nTH01 6 1.5\nnonsense');
  assert.deepStrictEqual(freqs.D3S1358, { 15: 0.25, 16: 0.25 });
  assert.strictEqual(freqs.TH01, undefined, 'a frequency above 1 is not a frequency');
  assert.strictEqual(bad.length, 2);
});

test('the CODIS list is the 20 core loci, and amelogenin is not one of them', () => {
  assert.strictEqual(G.CODIS.length, 20);
  assert.strictEqual(new Set(G.CODIS).size, 20, 'no duplicates');
  assert.ok(!G.CODIS.includes(G.SEX_LOCUS));
  for (const l of ['CSF1PO', 'TH01', 'TPOX', 'vWA', 'FGA', 'D21S11', 'D2S1338', 'D19S433']) assert.ok(G.CODIS.includes(l), l);
});
