'use strict';
// Sequence ID: FASTA reading, the common-ancestry check, and ranking from the typing checklist
const test = require('node:test');
const assert = require('node:assert');
const S = require('../web/seqid.js');
const T = require('../web/traits.js');

test('FASTA: names, lengths, RNA, bad letters, a bare sequence', () => {
  const r = S.parseFasta('>isolate A\nACGT ACGU\n>isolate B\nACGTX\n', 'dna');
  assert.equal(r.length, 2);
  assert.equal(r[0].name, 'isolate A');
  assert.match(r[0].error, /looks like RNA/);
  assert.match(r[1].error, /“X”/);
  const rna = S.parseFasta('>r\nacgu\n', 'rna')[0];
  assert.equal(rna.seq, 'ACGT');
  assert.equal(S.parseFasta('ACGTNN\n', 'dna')[0].seq, 'ACGTNN');
  assert.equal(S.parseFasta('', 'dna').length, 0);
  assert.match(S.cleanSeq('A'.repeat(S.MAX_BASES + 1), 'dna').error, /at most/);
});

const lin = (genus, gid, species, sid) => [{ taxid: 2, name: 'Bacteria', rank: 'domain' }, { taxid: gid, name: genus, rank: 'genus' }, { taxid: sid, name: species, rank: 'species' }];
const lineages = {
  1280: lin('Staphylococcus', 1279, 'Staphylococcus aureus', 1280),
  1281: lin('Staphylococcus', 1279, 'Staphylococcus argenteus', 1281),
  562: [{ taxid: 2, name: 'Bacteria', rank: 'domain' }, { taxid: 561, name: 'Escherichia', rank: 'genus' }, { taxid: 562, name: 'Escherichia coli', rank: 'species' }],
};
const hits = [
  { accession: 'NR_1', sciname: 'Staphylococcus aureus', taxid: 1280, identity: 99.9, cover: 100, bits: 2000 },
  { accession: 'NR_2', sciname: 'Staphylococcus argenteus', taxid: 1281, identity: 99.7, cover: 100, bits: 1990 },
  { accession: 'NR_3', sciname: 'Escherichia coli', taxid: 562, identity: 80, cover: 60, bits: 400 },
];

test('common ancestry: the deepest rank all near-top hits share, and the species it could not separate', () => {
  const a = S.lca(hits, lineages);
  assert.deepEqual([a.rank, a.name, a.hits], ['genus', 'Staphylococcus', 2]);
  assert.deepEqual(a.members, ['Staphylococcus aureus', 'Staphylococcus argenteus']);
  const one = S.lca([hits[0], hits[2]], lineages);
  assert.deepEqual([one.rank, one.name], ['species', 'Staphylococcus aureus']);
  // no taxonomy: the genus words still agree
  assert.equal(S.lca(hits.slice(0, 2), {}).name, 'Staphylococcus');
  assert.equal(S.lca([], {}), null);
});

test('ranking: the sequence leads, ticks re-rank, conflicts are flagged, unticked methods are ignored', () => {
  const r = S.rank({ search: { hits }, lineages, ticks: { gram: 'pos', shape: 'cocci', catalase: 'pos' }, methods: { geno: true, pheno: true, morpho: true }, table: T });
  assert.equal(r.candidates[0].genus, 'Staphylococcus');
  assert.equal(r.candidates[0].confidence, 'High');
  assert.ok(r.candidates[0].matched.includes('Gram stain: Gram-positive'));
  assert.equal(r.conflicts.length, 0);
  assert.equal(r.lca.name, 'Staphylococcus');
  // Gram-negative ticked against a Staphylococcus sequence: said, not hidden
  const c = S.rank({ search: { hits }, lineages, ticks: { gram: 'neg' }, methods: { geno: true, pheno: true }, table: T });
  assert.equal(c.conflicts.length, 1);
  assert.match(c.conflicts[0], /you ticked Gram-negative, but the best sequence match \(Staphylococcus\) is typically Gram-positive/);
  assert.notEqual(c.candidates[0].confidence, 'High');
  // phenotyping unticked: its ticks count for nothing
  const off = S.rank({ search: { hits }, lineages, ticks: { gram: 'neg' }, methods: { geno: true }, table: T });
  assert.deepEqual(Object.keys(off.candidates[0].parts), ['geno']);
});

test('traits only: candidates from the table, ranked by the ticks', () => {
  const r = S.rank({ search: null, lineages: {}, ticks: { gram: 'neg', shape: 'rods', oxidase: 'pos', oxygen: 'aerobe', pigment: 'green', motile: 'yes' }, methods: { pheno: true, morpho: true }, table: T });
  assert.equal(r.candidates[0].genus, 'Pseudomonas');
  assert.equal(r.lca, null);
  // Lancefield D points to Enterococcus over Streptococcus
  const d = S.rank({ search: null, lineages: {}, ticks: { gram: 'pos', shape: 'cocci', catalase: 'neg', lancefield: 'D' }, methods: { pheno: true, morpho: true, sero: true }, table: T });
  assert.equal(d.candidates[0].genus, 'Enterococcus');
});

test('resistotyping counts intrinsic resistance only', () => {
  const s = S.methodScore('Klebsiella', 'resisto', { ampicillin: 'S', vancomycin: 'R', colistin: 'R' }, T);
  assert.deepEqual(s.matched, ['Vancomycin: Resistant']);
  assert.deepEqual(s.mismatched, ['Ampicillin: Susceptible (normally resistant)']);
  assert.deepEqual(s.nodata, ['Colistin / polymyxin B: Resistant']);
});

test('resistotyping: more antibiotics and identification discs, by group and by genus', () => {
  // Staphylococcus vs Micrococcus, the classic disc pair
  const staph = S.methodScore('Staphylococcus', 'resisto', { bacitracin: 'R', furazolidone: 'S', colistin: 'R' }, T);
  assert.deepEqual(staph.matched, ['Colistin / polymyxin B: Resistant', 'Bacitracin (0.04 U disc): Resistant']);
  const micro = S.methodScore('Micrococcus', 'resisto', { bacitracin: 'R', furazolidone: 'S' }, T);
  assert.deepEqual(micro.mismatched, ['Furazolidone (100 µg disc): Susceptible (normally resistant)']);
  // anaerobes and aerobes on metronidazole and aminoglycosides
  assert.ok(T.GENERA.Bacteroides.r.includes('gentamicin') && !T.GENERA.Bacteroides.r.includes('metronidazole'));
  assert.ok(T.GENERA.Escherichia.r.includes('metronidazole') && T.GENERA.Escherichia.r.includes('clindamycin'));
  assert.ok(!T.GENERA.Neisseria.r.includes('clindamycin') && T.GENERA.Neisseria.r.includes('colistin'));
  // a species-level disc is kept as a note
  assert.deepEqual(S.methodScore('Streptococcus', 'resisto', { optochin: 'S' }, T).nodata, ['Optochin: Susceptible']);
});

test('resistotyping: detergents and dyes are scored against usual growth, both ways', () => {
  const ps = S.methodScore('Pseudomonas', 'resisto', { cetrimide: 'grows', macconkey: 'grows' }, T);
  assert.equal(ps.matched.length, 2);
  const ec = S.methodScore('Escherichia', 'resisto', { cetrimide: 'grows' }, T);
  assert.deepEqual(ec.mismatched, ['Cetrimide: Grows (tolerant)']);
  const st = S.methodScore('Staphylococcus', 'resisto', { macconkey: 'inhibited', lysozyme: 'grows' }, T);
  assert.equal(st.score, 1);
  // ranked: a Gram-negative non-fermenter that grows on cetrimide and MacConkey comes out Pseudomonas
  const d = S.rank({ search: null, lineages: {}, ticks: { gram: 'neg', shape: 'rods', oxidase: 'pos', cetrimide: 'grows', macconkey: 'grows' }, methods: { pheno: true, morpho: true, resisto: true }, table: T });
  assert.equal(d.candidates[0].genus, 'Pseudomonas');
});

test('an API strip narrows the genera and the species, and never leaves nothing', () => {
  const hits = [
    { sciname: 'Escherichia coli', title: 'Escherichia coli strain K-12 16S ribosomal RNA', identity: 99.8, cover: 100, taxid: 1 },
    { sciname: 'Shigella flexneri', title: 'Shigella flexneri 16S ribosomal RNA', identity: 99.7, cover: 100, taxid: 2 },
  ];
  const lineages = { 1: [{ rank: 'genus', name: 'Escherichia' }], 2: [{ rank: 'genus', name: 'Shigella' }] };
  const ids = [{ name: 'Escherichia coli', pid: 99.9, t: 0.82 }];
  const methods = { geno: true, bio: true };
  const wide = S.rank({ search: { hits }, lineages, ticks: {}, methods, table: T });
  assert.deepEqual(wide.candidates.map((c) => c.genus), ['Escherichia', 'Shigella']);
  const narrow = S.rank({ search: { hits }, lineages, ticks: {}, methods, table: T, apiIds: ids, narrow: true });
  assert.deepEqual(narrow.candidates.map((c) => c.genus), ['Escherichia']);
  assert.equal(narrow.narrowed.removed, 1);
  assert.deepEqual(narrow.all.map((c) => c.genus), ['Escherichia', 'Shigella']);
  // the species list is narrowed the same way
  const sp = S.rankSpecies({ search: { hits }, genusRank: narrow, apiIds: ids, methods, narrow: true });
  assert.deepEqual(sp.species.map((x) => x.species), ['Escherichia coli']);
  // a strip naming a genus that is not there changes nothing, and says so
  const off = S.rank({ search: { hits }, lineages, ticks: {}, methods, table: T, apiIds: [{ name: 'Staphylococcus aureus', pid: 99, t: 0.8 }], narrow: true });
  assert.deepEqual(off.candidates.map((c) => c.genus), ['Escherichia', 'Shigella']);
  assert.match(off.conflicts[0], /not narrowed/);
  // with Biotyping off the strip is ignored
  const noBio = S.rank({ search: { hits }, lineages, ticks: {}, methods: { geno: true }, table: T, apiIds: ids, narrow: true });
  assert.equal(noBio.narrowed.on, false);
  assert.equal(noBio.candidates.length, 2);
});

test('morphotyping: colony form, elevation and margin are offered and kept, not scored', () => {
  const by = Object.fromEntries(T.OPTIONS.morpho.map((o) => [o[0], o]));
  assert.deepEqual(by.colonyForm[2].map((c) => c[0]), ['punctiform', 'circular', 'filamentous', 'irregular', 'rhizoid', 'spindle']);
  assert.deepEqual(by.colonyElevation[2].map((c) => c[0]), ['flat', 'raised', 'convex', 'pulvinate', 'umbonate']);
  assert.deepEqual(by.colonyEdge[2].map((c) => c[0]), ['entire', 'undulate', 'lobate', 'erose', 'filamentous', 'curled']);
  for (const k of ['colonyForm', 'colonyElevation', 'colonyEdge']) assert.equal(by[k][3], false, `${k} must not be scored`);
  // they are kept as notes and never change the ranking
  const ticks = { gram: 'neg', shape: 'rods', colonyForm: 'rhizoid', colonyElevation: 'umbonate', colonyEdge: 'curled' };
  const m = S.methodScore('Escherichia', 'morpho', ticks, T);
  assert.deepEqual(m.nodata, ['Colony form: Rhizoid', 'Colony elevation: Umbonate', 'Colony margin: Curled']);
  const withThem = S.rank({ search: null, lineages: {}, ticks, methods: { pheno: true, morpho: true }, table: T });
  const without = S.rank({ search: null, lineages: {}, ticks: { gram: 'neg', shape: 'rods' }, methods: { pheno: true, morpho: true }, table: T });
  assert.equal(withThem.candidates[0].genus, without.candidates[0].genus);
});

test('the BLAST list exports as CSV with quoting', () => {
  const csv = S.hitsCsv([{ accession: 'NR_1', title: 'A, "quoted" title', sciname: 'X y', taxid: 1, identity: 99, cover: 100, evalue: 0, bits: 10 }]);
  // 3.0.1 test 4: three more columns; a result saved before them leaves them empty
  assert.equal(csv.split('\r\n')[1], 'NR_1,"A, ""quoted"" title",X y,1,99,100,0,10,,,');
  const now = S.hitsCsv([{ accession: 'NR_2', title: 't', sciname: 's', taxid: 2, identity: 98, cover: 50, evalue: 0, bits: 900, totalBits: 950, coverAll: 69, hitLen: 1500 }]);
  assert.equal(now.split('\r\n')[1], 'NR_2,t,s,2,98,50,0,900,950,69,1500');
});

test('species: BLAST, the API strip (apiweb) and typing are combined; strains; conflicts', () => {
  const S = require('../web/seqid.js');
  const hits = [
    { title: 'Escherichia coli strain U 5/41 16S ribosomal RNA, partial sequence', sciname: 'Escherichia coli', identity: 99.8, cover: 100, bits: 2700, taxid: 562 },
    { title: 'Escherichia coli strain K-12 16S ribosomal RNA, complete sequence', sciname: 'Escherichia coli', identity: 99.7, cover: 100, bits: 2690, taxid: 562 },
    { title: 'Shigella flexneri strain ATCC 29903 16S ribosomal RNA, partial sequence', sciname: 'Shigella flexneri', identity: 99.6, cover: 100, bits: 2680, taxid: 623 },
    { title: 'Salmonella enterica subsp. enterica serovar Typhi strain Ty2 16S', sciname: 'Salmonella enterica', identity: 97.0, cover: 100, bits: 2500, taxid: 28901 },
  ];
  assert.strictEqual(S.strainOf(hits[0]), 'U 5/41');
  assert.strictEqual(S.strainOf(hits[1]), 'K-12');
  assert.strictEqual(S.speciesOfHit(hits[3]), 'Salmonella enterica');
  const methods = { geno: true, bio: true, pheno: true };
  const genusRank = { candidates: [{ genus: 'Escherichia', parts: { geno: 1, pheno: 1 } }, { genus: 'Shigella', parts: { geno: 1, pheno: 0.5 } }] };
  // sequence only: E. coli and S. flexneri are close; a note asks for the strip
  const seqOnly = S.rankSpecies({ search: { hits }, genusRank, apiIds: [], methods: { geno: true } });
  assert.deepStrictEqual(seqOnly.species.slice(0, 2).map((x) => x.species), ['Escherichia coli', 'Shigella flexneri']);
  assert.ok(seqOnly.notes.some((n) => /close/.test(n)));
  assert.ok(!seqOnly.species.some((x) => x.species === 'Salmonella enterica'), 'far below the best: not listed');
  assert.deepStrictEqual(seqOnly.species[0].strains, ['U 5/41', 'K-12']);
  // apiweb says E. coli 1 at 99.9 % with T 0.82: E. coli wins clearly, with high confidence
  const both = S.rankSpecies({ search: { hits }, genusRank, apiIds: [{ name: 'Escherichia coli 1', pid: 99.9, t: 0.82 }], methods });
  assert.strictEqual(both.species[0].species, 'Escherichia coli');
  assert.strictEqual(both.species[0].confidence, 'High');
  assert.ok(both.species[0].combined - both.species[1].combined > 0.25);
  assert.strictEqual(both.species[0].api.name, 'Escherichia coli 1');
  assert.deepStrictEqual(both.conflicts, []);
  // apiweb names a genus the sequence does not: a conflict, low confidence
  const clash = S.rankSpecies({ search: { hits }, genusRank, apiIds: [{ name: 'Klebsiella pneumoniae ssp pneumoniae', pid: 95, t: 0.5 }], methods });
  assert.ok(clash.conflicts.length === 1 && /different genera/.test(clash.conflicts[0]));
  assert.strictEqual(clash.species[0].confidence, 'Low');
  // same genus, other species: a note, not a conflict
  const near = S.rankSpecies({ search: { hits: hits.slice(0, 2) }, genusRank, apiIds: [{ name: 'Escherichia fergusonii', pid: 90, t: 0.4 }], methods });
  assert.ok(near.notes.some((n) => /agree on Escherichia but not the species/.test(n)) && !near.conflicts.length);
  // no sequence: the strip's choices and typing rank on their own
  const stripOnly = S.rankSpecies({ search: null, genusRank, apiIds: [{ name: 'Escherichia coli 1', pid: 97.4, t: 0.66 }, { name: 'Shigella sonnei', pid: 2.1, t: 0.3 }], methods: { bio: true, pheno: true } });
  assert.deepStrictEqual(stripOnly.species.map((x) => x.species), ['Escherichia coli', 'Shigella sonnei']);
  // cleaning: names must be binomials; %ID and T are clamped; at most three
  assert.deepStrictEqual(S.cleanApiIds([{ name: 'unknown', pid: 50 }, { name: 'Proteus mirabilis', pid: '120', t: '2' }, { name: 'A b' }, { name: 'Vibrio cholerae', pid: 'x' }, { name: 'Bacillus cereus' }]),
    [{ name: 'Proteus mirabilis', pid: 100, t: 1 }, { name: 'Vibrio cholerae', pid: null, t: null }, { name: 'Bacillus cereus', pid: null, t: null }]);
  assert.strictEqual(S.rankSpecies({ search: null, genusRank: null, apiIds: [], methods: {} }).species.length, 0);
});

// 3.0.1 item 1: a genus the sequence found that the trait table has no entry for
test('rank: names the genera missing from the trait table', () => {
  const lineage = (genus, gid) => [
    { taxid: 2, name: 'Bacteria', rank: 'domain' },
    { taxid: gid, name: genus, rank: 'genus' },
  ];
  const hit = (sciname, taxid, bits) => ({ sciname, title: `${sciname} strain X 16S ribosomal RNA, partial sequence`, taxid, identity: 99, cover: 99, bits, evalue: 0 });
  // Chryseobacterium is absent from traits.js (41 genera, a teaching subset); Escherichia is present
  const absent = { hits: [hit('Chryseobacterium indologenes', 253, 1800)] };
  const lineages = { 253: lineage('Chryseobacterium', 59732), 562: lineage('Escherichia', 561), 254: lineage('Chryseobacterium', 59732) };
  const ticks = { gram: 'neg', shape: 'rod' };
  const withBench = S.rank({ search: absent, lineages, ticks, methods: { geno: true, morpho: true }, table: T });
  assert.deepStrictEqual(withBench.missing, ['Chryseobacterium']);
  // its ticks score nothing, so the genus is ranked on the sequence alone
  const only = withBench.candidates.find((c) => c.genus === 'Chryseobacterium');
  assert.ok(only && only.inTable === false);
  assert.deepStrictEqual(Object.keys(only.parts), ['geno']);
  // a genus the table holds is never listed
  const present = { hits: [hit('Escherichia coli', 562, 1800)] };
  assert.deepStrictEqual(S.rank({ search: present, lineages, ticks, methods: { geno: true, morpho: true }, table: T }).missing, []);
  // both: only the absent one, once, however many hits name it
  const mixed = { hits: [hit('Chryseobacterium indologenes', 253, 1800), hit('Chryseobacterium gleum', 254, 1795), hit('Escherichia coli', 562, 1790)] };
  assert.deepStrictEqual(S.rank({ search: mixed, lineages, ticks, methods: { geno: true, morpho: true }, table: T }).missing, ['Chryseobacterium']);
  // with no sequence there is nothing to be missing: the table itself is the candidate list
  assert.deepStrictEqual(S.rank({ search: null, lineages, ticks, methods: { morpho: true }, table: T }).missing, []);
  // the line shows even with no bench method ticked, because it explains a sequence-only ranking
  assert.deepStrictEqual(S.rank({ search: absent, lineages, ticks: {}, methods: { geno: true }, table: T }).missing, ['Chryseobacterium']);
});

// 3.0.1 item 2: groups a 16S sequence cannot separate
test('rankSpecies: says when 16S cannot separate the top species', () => {
  const sp = (species, bits, taxid) => ({ sciname: species, title: `${species} strain X 16S ribosomal RNA, partial sequence`, taxid, identity: 99.8, cover: 99, bits, evalue: 0 });
  const genusRank = { candidates: [{ genus: 'Escherichia', parts: { geno: 1 } }, { genus: 'Shigella', parts: { geno: 1 } }] };
  // E. coli and S. flexneri at the same identity: 16S cannot choose, and the strip has said nothing
  const ec = { hits: [sp('Escherichia coli', 1800, 562), sp('Shigella flexneri', 1799, 623)] };
  const out = S.rankSpecies({ search: ec, genusRank, apiIds: [], methods: { geno: true } });
  assert.strictEqual(out.unresolved.length, 1);
  assert.strictEqual(out.unresolved[0].name, 'Escherichia and Shigella');
  assert.deepStrictEqual(out.unresolved[0].members.sort(), ['Escherichia coli', 'Shigella flexneri']);
  assert.match(out.unresolved[0].note, /^16S cannot separate Escherichia coli and Shigella flexneri \(Escherichia and Shigella\)\./);
  assert.match(out.unresolved[0].note, /biochemical tests/);
  assert.notStrictEqual(out.species[0].confidence, 'High', 'nothing separates them: not High');
  // the API strip does separate them, so the cap does not apply
  const withStrip = S.rankSpecies({ search: ec, genusRank, apiIds: [{ name: 'Escherichia coli 1', pid: 99.9, t: 0.82 }], methods: { geno: true, bio: true } });
  assert.strictEqual(withStrip.species[0].species, 'Escherichia coli');
  assert.strictEqual(withStrip.species[0].confidence, 'High');
  // one member alone is not a group: no note
  const alone = S.rankSpecies({ search: { hits: [sp('Escherichia coli', 1800, 562)] }, genusRank, apiIds: [], methods: { geno: true } });
  assert.deepStrictEqual(alone.unresolved, []);
  // the Bacillus cereus group, matched on species names
  const bc = { hits: [sp('Bacillus cereus', 1800, 1396), sp('Bacillus thuringiensis', 1798, 1428)] };
  const bcOut = S.rankSpecies({ search: bc, genusRank: { candidates: [{ genus: 'Bacillus', parts: { geno: 1 } }] }, apiIds: [], methods: { geno: true } });
  assert.strictEqual(bcOut.unresolved.length, 1);
  assert.strictEqual(bcOut.unresolved[0].name, 'the Bacillus cereus group');
  // two species of the same genus that are not in any group: nothing said
  const free = { hits: [sp('Pseudomonas aeruginosa', 1800, 287), sp('Pseudomonas putida', 1798, 303)] };
  assert.deepStrictEqual(S.rankSpecies({ search: free, genusRank: { candidates: [{ genus: 'Pseudomonas', parts: { geno: 1 } }] }, apiIds: [], methods: { geno: true } }).unresolved, []);
  // a species outside the 2% identity × cover window scores 0 and is not in contention
  const weak = { sciname: 'Shigella flexneri', title: 'Shigella flexneri strain X 16S ribosomal RNA, partial sequence', taxid: 623, identity: 86, cover: 90, bits: 900, evalue: 0 };
  const far = S.rankSpecies({ search: { hits: [sp('Escherichia coli', 1800, 562), weak] }, genusRank, apiIds: [], methods: { geno: true } });
  const weakEntry = far.species.find((x) => x.species === 'Shigella flexneri');
  assert.ok(!weakEntry || weakEntry.parts.geno === 0, 'outside the window: scores 0, or is not listed');
  assert.deepStrictEqual(far.unresolved, []);
  // but one just inside it still counts: 16S cannot separate them at that resolution
  const edge = { sciname: 'Shigella flexneri', title: 'Shigella flexneri strain X 16S ribosomal RNA, partial sequence', taxid: 623, identity: 99.4, cover: 99, bits: 1790, evalue: 0 };
  const inside = S.rankSpecies({ search: { hits: [sp('Escherichia coli', 1800, 562), edge] }, genusRank, apiIds: [], methods: { geno: true } });
  const edgeEntry = inside.species.find((x) => x.species === 'Shigella flexneri');
  assert.ok(edgeEntry && edgeEntry.parts.geno > 0 && edgeEntry.parts.geno < 1);
  assert.strictEqual(inside.unresolved.length, 1);
});

// 3.0.1 item 3: quality control on the read
test('qcSequence: length, ambiguous bases, and primers still attached', () => {
  const body = 'ACGTTGCAAGCT'.repeat(110); // 1,320 bases, nothing ambiguous
  // a near-full-length clean read: nothing to say
  const clean = S.qcSequence(body);
  assert.deepStrictEqual(clean.warnings, []);
  assert.strictEqual(clean.ambiguous, 0);
  assert.strictEqual(clean.trimmed, body);
  // under 400 bases: too short
  const short = S.qcSequence(body.slice(0, 399));
  assert.strictEqual(short.warnings.length, 1);
  assert.match(short.warnings[0], /399 bases: too short to identify reliably/);
  // the boundary itself is fine
  assert.deepStrictEqual(S.qcSequence(body.slice(0, 400)).warnings, []);
  // between 400 and 1,200: still nothing said
  assert.deepStrictEqual(S.qcSequence(body.slice(0, 800)).warnings, []);
  // ambiguous bases: 2% is fine, over it is not
  const two = 'N'.repeat(20) + body.slice(0, 980); // 20 of 1,000 = 2.0%
  assert.strictEqual(S.qcSequence(two).warnings.filter((x) => /ambiguous/.test(x)).length, 0);
  const over = 'N'.repeat(21) + body.slice(0, 979); // 21 of 1,000 = 2.1%
  const overWarn = S.qcSequence(over).warnings.filter((x) => /ambiguous/.test(x));
  assert.strictEqual(overWarn.length, 1);
  assert.match(overWarn[0], /21 of 1000 bases \(2\.1%\) are ambiguous/);
  // every IUPAC letter counts as ambiguous, not only N
  assert.strictEqual(S.qcSequence('ACGT' + 'RYKMSWBDHVN').ambiguous, 11);
});

test('findPrimers: 27F at the start, 1492R reverse-complemented at the end, mismatches, trimming', () => {
  const body = 'ACGTTGCAAGCT'.repeat(100); // 1,200 bases
  const f27 = 'AGAGTTTGATCCTGGCTCAG'; // 27F with M read as C
  const r1492 = S.revComp('TACGGCTACCTTGTTACGACTT'); // 1492R as it appears at the far end, Y as C
  // both ends
  const both = S.qcSequence(f27 + body + r1492);
  assert.deepStrictEqual(both.primers.map((p) => [p.name, p.end, p.reversed, p.mismatches]),
    [['27F', 'start', false, 0], ['1492R', 'end', true, 0]]);
  assert.strictEqual(both.trimmed, body);
  assert.match(both.warnings.find((x) => /primer/.test(x)), /27F at the start and 1492R \(reverse complement\) at the end/);
  // one end only, and the trim keeps the rest
  const startOnly = S.qcSequence(f27 + body);
  assert.strictEqual(startOnly.primers.length, 1);
  assert.strictEqual(startOnly.trimmed, body);
  // two wrong bases are allowed, three are not
  const two = 'AAAGTTTGATCCTGGCTCAC';
  assert.strictEqual(S.qcSequence(two + body).primers.length, 1);
  assert.strictEqual(S.qcSequence('AAAGTTTGATCCTGGCTAAC' + body).primers.length, 0);
  // IUPAC in the read itself matches the primer's own ambiguity
  assert.strictEqual(S.qcSequence('AGAGTTTGATCMTGGCTCAG' + body).primers.length, 1);
  // a clean read has none, and nothing is trimmed
  assert.deepStrictEqual(S.qcSequence(body).primers, []);
  assert.strictEqual(S.qcSequence(body).trimmed, body);
  // a primer-like run in the middle of a read is left alone (only the ends are searched)
  const middle = body.slice(0, 600) + f27 + body.slice(600);
  assert.deepStrictEqual(S.qcSequence(middle).primers, []);
  // the reverse complement is its own inverse
  assert.strictEqual(S.revComp(S.revComp('ACGTRYKMSWBDHVN')), 'ACGTRYKMSWBDHVN');
  assert.strictEqual(S.revComp('AGAGTTTGATCMTGGCTCAG'), 'CTGAGCCAKGATCAAACTCT');
});

// 3.0.1 item 7: the trait table is extended and shared by hand
test('trait table: cleaning, merging, origin, and a user genus scoring like a built-in one', () => {
  // cleaning: unknown keys, unknown values and bad names are dropped, never guessed
  const dirty = {
    genera: {
      Chryseobacterium: { gram: 'neg', shape: ['rods', 'spaceship'], oxidase: 'pos', nonsense: 'x', pigment: 'yellow', r: ['vancomycin', 'notadrug'], note: '  from the department sheet  ' },
      lowercase: { gram: 'neg' },
      X: { gram: 'neg' },
      Empty: { onlyjunk: 1 },
      Kocuria: { gram: 'pos', macconkey: 'inhibited', vancomycin: 'R' },
    },
  };
  const clean = T.cleanTable(dirty, { dropEmpty: true });
  assert.deepStrictEqual(Object.keys(clean.genera).sort(), ['Chryseobacterium', 'Kocuria']);
  // without dropEmpty a named genus with no usable traits is kept: the editor adds one, then fills it
  assert.deepStrictEqual(T.cleanTable(dirty).genera.Empty, {});
  assert.deepStrictEqual(Object.keys(T.cleanTable(dirty).genera).sort(), ['Chryseobacterium', 'Empty', 'Kocuria']);
  assert.deepStrictEqual(clean.genera.Chryseobacterium, {
    gram: 'neg', oxidase: 'pos', shape: ['rods'], pigment: 'yellow', r: ['vancomycin'], note: 'from the department sheet',
  });
  // an antibiotic as a key of its own does nothing (intrinsic resistance is the r list), so it goes
  assert.deepStrictEqual(clean.genera.Kocuria, { gram: 'pos', macconkey: 'inhibited' });
  assert.strictEqual(clean.version, T.TABLE_VERSION);
  // a table with nothing usable is still a valid empty table
  assert.deepStrictEqual(T.cleanTable(null), { version: T.TABLE_VERSION, genera: {} });
  assert.deepStrictEqual(T.cleanTable({ genera: 'nope' }), { version: T.TABLE_VERSION, genera: {} });
  // merging: built-ins stay, a user entry replaces one whole, and the count grows by what is new
  // (Empty counts: a genus the user added is in the table even before it has traits)
  const merged = T.mergedGenera(dirty);
  assert.strictEqual(Object.keys(merged).length, Object.keys(T.BUILT_IN).length + 3);
  assert.strictEqual(merged.Escherichia, T.BUILT_IN.Escherichia);
  // overriding a built-in replaces it, and does not leave the old values behind
  const over = T.mergedGenera({ genera: { Escherichia: { gram: 'neg', shape: ['cocci'] } } });
  assert.deepStrictEqual(over.Escherichia, { gram: 'neg', shape: ['cocci'] });
  assert.notStrictEqual(over.Escherichia.lactose, 'pos');
  // where each genus came from
  assert.strictEqual(T.originOf('Chryseobacterium', dirty), 'added');
  assert.strictEqual(T.originOf('Escherichia', dirty), 'built-in');
  assert.strictEqual(T.originOf('Escherichia', { genera: { Escherichia: { gram: 'neg' } } }), 'overridden');
  assert.strictEqual(T.originOf('Nothing', dirty), 'unknown');
  // a user genus is scored exactly like a built-in one with the same traits
  const traits = { gram: 'neg', shape: ['rods'], oxygen: ['facultative'], motile: 'yes', catalase: 'pos', oxidase: 'neg', spores: 'no', acidfast: 'no', lactose: 'pos', r: ['vancomycin'] };
  const table = T.tableWith({ genera: { Mycroft: traits, Escherichia: traits } });
  const ticks = { gram: 'neg', shape: 'rods', oxidase: 'neg', catalase: 'pos', motile: 'yes', lactose: 'pos' };
  const ranked = S.rank({ search: null, lineages: {}, ticks, methods: { pheno: true, morpho: true }, table });
  const added = ranked.candidates.find((c) => c.genus === 'Mycroft');
  const builtin = ranked.candidates.find((c) => c.genus === 'Escherichia');
  assert.ok(added && builtin);
  assert.strictEqual(added.combined, builtin.combined);
  assert.strictEqual(added.inTable, true);
  assert.deepStrictEqual(added.matched, builtin.matched);
  // and it is no longer reported as missing from the table
  const hit = { sciname: 'Mycroft holmesii', title: 'Mycroft holmesii strain X 16S ribosomal RNA', taxid: 9001, identity: 99, cover: 99, bits: 1800, evalue: 0 };
  const lineages = { 9001: [{ taxid: 2, name: 'Bacteria', rank: 'domain' }, { taxid: 9000, name: 'Mycroft', rank: 'genus' }] };
  assert.deepStrictEqual(S.rank({ search: { hits: [hit] }, lineages, ticks, methods: { geno: true, pheno: true }, table }).missing, []);
  assert.deepStrictEqual(S.rank({ search: { hits: [hit] }, lineages, ticks, methods: { geno: true, pheno: true }, table: T }).missing, ['Mycroft']);
  // the export/import round trip: what goes out comes back the same
  const roundTrip = T.cleanTable(JSON.parse(JSON.stringify({ helium: 'trait-table', version: T.TABLE_VERSION, genera: clean.genera })));
  assert.deepStrictEqual(roundTrip, clean);
  // the cap holds
  const many = { genera: {} };
  for (let i = 0; i < T.MAX_USER_GENERA + 20; i++) many.genera[`Aa${String.fromCharCode(97 + (i % 26))}${i}`.replace(/[^A-Za-z]/g, 'x')] = { gram: 'neg' };
  assert.ok(Object.keys(T.cleanTable(many).genera).length <= T.MAX_USER_GENERA);
});

// ---- 3.0.1 test 4 ----
test('the next NCBI check: the estimate or five minutes, whichever is sooner, then each minute', () => {
  const S = require('../web/seqid.js');
  const min = 60000;
  assert.equal(S.nextCheckAt({ submitted: 0, rtoe: 3600, lastPoll: 0 }, min), 300000, 'an hour estimate is checked at 5 min');
  assert.equal(S.nextCheckAt({ submitted: 0, rtoe: 21, lastPoll: 0 }, min), 60000, 'never sooner than a minute after the last check (0)');
  assert.equal(S.nextCheckAt({ submitted: 1000, rtoe: 120, lastPoll: 0 }, min), 121000);
  assert.equal(S.nextCheckAt({ submitted: 0, rtoe: 3600, lastPoll: 400000 }, min), 460000, 'after a check: a minute later');
  assert.equal(S.nextCheckAt({ submitted: 0, rtoe: 'bad', lastPoll: 0 }, min), 60000);
});

test('lengths of time read as hours, minutes and seconds', () => {
  const S = require('../web/seqid.js');
  assert.equal(S.span(3565000), '59 min 25 s');
  assert.equal(S.span(45000), '45 s');
  assert.equal(S.span(120000), '2 min');
  assert.equal(S.span(3600000), '1 h');
  assert.equal(S.span(3900000), '1 h 5 min');
  assert.equal(S.span(90061000), '1 d 1 h');
  assert.equal(S.span(-5), '0 s');
});

test('score colours follow NCBI’s bands', () => {
  const S = require('../web/seqid.js');
  assert.deepEqual([0, 39.9, 40, 49.9, 50, 79, 80, 199, 200, 2700].map(S.scoreBin), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
});

test('alignments: rows of sixty with positions, gaps and a reverse strand', () => {
  const S = require('../web/seqid.js');
  const q = 'A'.repeat(60) + 'CC-G', h = 'A'.repeat(60) + 'CCTG';
  const rows = S.alignBlocks({ qseq: q, hseq: h, midline: '|'.repeat(60) + '|| |', qf: 1, qt: 63, hf: 500, ht: 437 });
  assert.equal(rows.length, 2);
  assert.deepEqual([rows[0].qFrom, rows[0].qTo, rows[0].hFrom, rows[0].hTo], [1, 60, 500, 441]);
  assert.deepEqual([rows[1].qFrom, rows[1].qTo, rows[1].hFrom, rows[1].hTo], [61, 63, 440, 437], 'a gap takes a column, not a position');
  assert.equal(rows[1].mid, '|| |');
});

test('taxonomy: a lineage tree showing where the hits part, and hits by organism', () => {
  const S = require('../web/seqid.js');
  const lin = (sp, tax) => [{ rank: 'no rank', name: 'cellular organisms', taxid: 131567 }, { rank: 'domain', name: 'Bacteria', taxid: 2 }, { rank: 'genus', name: 'Staphylococcus', taxid: 1279 }, { rank: 'species', name: sp, taxid: tax }];
  const hits = [{ taxid: 1280, sciname: 'S. aureus', bits: 2700 }, { taxid: 1280, sciname: 'S. aureus', bits: 2600 }, { taxid: 1282, sciname: 'S. epidermidis', bits: 2400 }, { taxid: 99, sciname: 'Unplaced thing', bits: 10 }];
  const rep = S.taxonomyReport(hits, { 1280: lin('S. aureus', 1280), 1282: lin('S. epidermidis', 1282) });
  assert.deepEqual(rep.lineage.map((r) => [r.name, r.depth, r.count, r.score]), [
    ['root', 0, 4, null], ['Staphylococcus', 1, 3, null], ['S. aureus', 2, 2, 2700], ['S. epidermidis', 2, 1, 2400], ['Unplaced thing', 1, 1, 10],
  ]);
  assert.deepEqual(rep.lineage[1].hits, [0, 1, 2], 'a rank lists every hit under it');
  assert.deepEqual(rep.organisms.map((o) => [o.name, o.hits.length, o.score]), [['S. aureus', 2, 2700], ['S. epidermidis', 1, 2400], ['Unplaced thing', 1, 10]]);
});
