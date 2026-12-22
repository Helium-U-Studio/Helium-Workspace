'use strict';
// Sequence ID calibration (3.0.1, work-order item 9).
//
// WEIGHTS and SPECIES_WEIGHTS in web/seqid.js are judgement, not measurement: nobody has run the
// ranking against isolates with a known answer. Until that is done, no claim about how often the
// right genus comes first is founded. This harness is the measuring end, built now so the cases can
// be dropped in the day they arrive: put them in test/fixtures/calibration.json and run
//
//   node test/calibration.test.js
//
// It reports top-1 and top-3 accuracy for the genus and, where a case names a species, for the
// species. With no cases it passes and says so, so it never blocks the suite.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../web/seqid.js');
const T = require('../web/traits.js');

const FIXTURE = path.join(__dirname, 'fixtures', 'calibration.json');

/** One case: { known: { genus, species? }, hits, lineages?, ticks?, methods?, apiIds? } */
function runCase(c) {
  const methods = c.methods || { geno: true, pheno: true, morpho: true };
  const table = c.traitTable ? T.tableWith(c.traitTable) : T;
  const genus = S.rank({
    search: c.hits ? { hits: c.hits } : null,
    lineages: c.lineages || {},
    ticks: c.ticks || {},
    methods,
    table,
    apiIds: c.apiIds || [],
  });
  const species = S.rankSpecies({
    search: c.hits ? { hits: c.hits } : null,
    genusRank: genus,
    apiIds: c.apiIds || [],
    methods,
  });
  const ranked = genus.candidates.map((x) => x.genus);
  const spRanked = species.species.map((x) => x.species);
  return {
    name: c.name || c.known.genus,
    genusTop1: ranked[0] === c.known.genus,
    genusTop3: ranked.slice(0, 3).includes(c.known.genus),
    genusPlace: ranked.indexOf(c.known.genus) + 1 || null,
    speciesTop1: c.known.species ? spRanked[0] === c.known.species : null,
    speciesTop3: c.known.species ? spRanked.slice(0, 3).includes(c.known.species) : null,
    ranked,
    spRanked,
  };
}

/** The report, as a table of lines. Exported so a future panel in the app can show the same. */
function report(cases) {
  const results = cases.map(runCase);
  const pct = (n, d) => (d ? `${((n / d) * 100).toFixed(0)}% (${n}/${d})` : 'n/a');
  const withSpecies = results.filter((r) => r.speciesTop1 !== null);
  return {
    results,
    lines: [
      `cases: ${results.length}`,
      `genus top-1:   ${pct(results.filter((r) => r.genusTop1).length, results.length)}`,
      `genus top-3:   ${pct(results.filter((r) => r.genusTop3).length, results.length)}`,
      `species top-1: ${pct(withSpecies.filter((r) => r.speciesTop1).length, withSpecies.length)}`,
      `species top-3: ${pct(withSpecies.filter((r) => r.speciesTop3).length, withSpecies.length)}`,
      ...results.filter((r) => !r.genusTop1).map((r) => `  missed: ${r.name} — ranked ${r.genusPlace || 'not at all'} (first: ${r.ranked[0] || 'nothing'})`),
    ],
  };
}

test('calibration: the harness runs, and reports top-1 and top-3 when there are cases', () => {
  const raw = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  assert.strictEqual(raw.helium, 'seqid-calibration');
  const cases = Array.isArray(raw.cases) ? raw.cases : [];
  if (!cases.length) {
    console.log('calibration: no cases yet. Add them to test/fixtures/calibration.json; until then no claim about accuracy is founded.');
    return;
  }
  for (const c of cases) {
    assert.ok(c.known && c.known.genus, 'every case names the genus it should find');
    assert.ok(c.hits || c.ticks, 'every case has a sequence result, bench ticks, or both');
  }
  const out = report(cases);
  for (const line of out.lines) console.log(line);
  // the harness itself is what is asserted here, not a threshold: a threshold before the data exists
  // would be a number invented to pass
  assert.strictEqual(out.results.length, cases.length);
});

// the harness works on a made-up case, so it is known to measure something before real data arrives
test('calibration: a worked example measures what it claims to', () => {
  const hit = (sciname, taxid, bits, identity) => ({ sciname, title: `${sciname} strain X 16S ribosomal RNA`, taxid, identity, cover: 99, bits, evalue: 0 });
  const lineage = (genus, gid) => [{ taxid: 2, name: 'Bacteria', rank: 'domain' }, { taxid: gid, name: genus, rank: 'genus' }];
  const out = report([
    {
      name: 'right answer first',
      known: { genus: 'Escherichia', species: 'Escherichia coli' },
      hits: [hit('Escherichia coli', 562, 1800, 99.8), hit('Salmonella enterica', 28901, 1500, 95)],
      lineages: { 562: lineage('Escherichia', 561), 28901: lineage('Salmonella', 590) },
      ticks: { gram: 'neg', shape: 'rods', lactose: 'pos' },
    },
    {
      name: 'right answer second',
      known: { genus: 'Salmonella' },
      hits: [hit('Escherichia coli', 562, 1800, 99.8), hit('Salmonella enterica', 28901, 1790, 99.5)],
      lineages: { 562: lineage('Escherichia', 561), 28901: lineage('Salmonella', 590) },
      ticks: { gram: 'neg', shape: 'rods', lactose: 'pos' },
    },
  ]);
  assert.strictEqual(out.results.length, 2);
  assert.strictEqual(out.results[0].genusTop1, true);
  assert.strictEqual(out.results[0].speciesTop1, true);
  assert.strictEqual(out.results[1].genusTop1, false);
  assert.strictEqual(out.results[1].genusTop3, true);
  assert.strictEqual(out.results[1].speciesTop1, null, 'no species named: not counted either way');
  assert.ok(out.lines.some((l) => /genus top-1:\s+50%/.test(l)));
  assert.ok(out.lines.some((l) => /missed: right answer second/.test(l)));
});
