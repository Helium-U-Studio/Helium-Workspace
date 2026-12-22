// Sequence files in every format (web/seqformats.js, 3.0.1 test 4).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const F = require('../web/seqformats.js');
const S = require('../web/seqid.js');

const DIR = path.join(__dirname, 'fixtures', 'seqformats');
const bytes = (name) => new Uint8Array(fs.readFileSync(path.join(DIR, name)));
const bare = (s) => String(s).replace(/[-.*~]/g, '').toUpperCase();

test('every sample reads exactly as Biopython reads it, qualities included', () => {
  const expect = JSON.parse(fs.readFileSync(path.join(DIR, 'expect.json'), 'utf8'));
  const formats = {};
  for (const [file, want] of Object.entries(expect)) {
    const got = F.parseBytes(bytes(file), file);
    formats[file] = got.format;
    assert.equal(got.records.length, want.length, `${file}: how many records`);
    got.records.forEach((r, i) => {
      assert.equal(bare(r.seq), want[i].seq, `${file} record ${i + 1}: the sequence`);
      if (want[i].qual) assert.deepEqual(r.qual, want[i].qual, `${file} record ${i + 1}: the qualities`);
    });
  }
  assert.deepEqual(formats, {
    'sample.fasta': 'fasta', 'sample.fastq': 'fastq', 'sample.gb': 'genbank', 'sample.embl': 'embl', 'sample.aln': 'clustal',
    'sample.sto': 'stockholm', 'sample.nex': 'nexus', 'sample.phy': 'phylip', 'sample.phyr': 'phylip', 'sample.phys': 'phylip',
    'sample.pir': 'pir', 'sample.tab': 'tab', '3730.ab1': 'abi', 'no_smpl1.ab1': 'abi', 'pFA-KanMX4.dna': 'snapgene',
  });
});

test('names: from the header, the definition line, or the trace sample', () => {
  assert.equal(F.parseBytes(bytes('sample.gb')).records[0].name, 'iso1 isolate 1 16S');
  assert.equal(F.parseBytes(bytes('sample.embl')).records[0].name, 'iso1 isolate 1 16S');
  assert.equal(F.parseBytes(bytes('3730.ab1')).records[0].name, '226032_C-ME-18_pCAGseqF');
  assert.match(F.parseBytes(bytes('pFA-KanMX4.dna')).note, /circular/);
});

test('pasted FASTQ reads, Illumina style, with Ns', () => {
  const text = '@ERR1755090.1 1/1\nGCCTGNGGGTCCTGTCAGGCCGTGTTTGCTGATGGCACAGCTC\n+\nAAA6A#EEEEEEEEEE/EEEEEEE/EEEEEEEEEEEEEAE</E\n'
    + '@ERR1755090.2 2/1\nATGGCNTTTCCAAACAGAGTTACAGTAAGAGGGGGGATAGCT\n+\nAAAAA#EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE<EEEE\n';
  const p = F.parseText(text);
  assert.equal(p.format, 'fastq');
  assert.equal(p.records.length, 2);
  assert.equal(p.records[0].name, 'ERR1755090.1 1/1');
  assert.equal(p.records[0].qual[5], 2, '# is Phred 2');
  assert.equal(p.records[0].qual[0], 32, 'A is Phred 32');
  // and Sequence ID takes them, N and all, with the mean quality
  const recs = S.fromParsed(p, 'dna');
  assert.equal(recs[0].error, '');
  assert.equal(recs[0].length, 43);
  assert.ok(recs[0].meanQ > 30);
  assert.equal(recs[0].format, 'FASTQ');
  assert.equal(recs[0].qual.length, 43);
  assert.deepEqual(S.parseFasta(text, 'dna').map((r) => r.name), ['ERR1755090.1 1/1', 'ERR1755090.2 2/1'], 'parseFasta reads it too');
});

test('FASTQ: wrapped sequences and qualities, and a damaged read left out with a note', () => {
  const p = F.parseText('@r1\nACGT\nACGT\n+\nIIII\nIIII\n@r2\nACGTAC\n+\nIII\n@r3\nAC\n+r3\nII\n');
  assert.deepEqual(p.records.map((r) => [r.name, r.seq.length]), [['r1', 8], ['r3', 2]]);
  assert.equal(p.total, 3);
  assert.match(p.note, /1 damaged read/);
  // a quality line may start with @: it is read as quality, not a new read
  const q = F.parseText('@a\nACGT\n+\n@III\n@b\nGG\n+\nII\n');
  assert.deepEqual(q.records.map((r) => r.name), ['a', 'b']);
});

test('SAM: reads, without secondary or supplementary lines, with a note on reverse-strand reads', () => {
  const sam = '@HD\tVN:1.6\n@SQ\tSN:chr1\tLN:1000\n'
    + 'r1\t0\tchr1\t1\t60\t4M\t*\t0\t0\tACGT\tIIII\n'
    + 'r2\t16\tchr1\t9\t60\t4M\t*\t0\t0\tTTGA\t*\n'
    + 'r1\t256\tchr1\t50\t0\t4M\t*\t0\t0\tACGT\tIIII\n'
    + 'r3\t2048\tchr1\t80\t0\t4M\t*\t0\t0\tACGT\tIIII\n';
  const p = F.parseText(sam);
  assert.equal(p.format, 'sam');
  assert.deepEqual(p.records.map((r) => r.name), ['r1', 'r2']);
  assert.equal(p.records[0].qual.length, 4);
  assert.equal(p.records[1].qual, undefined);
  assert.match(p.note, /1 read is on the reverse strand/);
  assert.equal(F.parseText(sam.split('\n').slice(2).join('\n')).format, 'sam', 'without the header lines too');
});

test('bare letters, GenBank-style numbers, GFF3, and FASTA with no header', () => {
  assert.deepEqual(F.parseText('        1 acgtacgtac gtacgtacgt\n       21 aaaa\n').records.map((r) => r.seq), ['acgtacgtacgtacgtacgtaaaa']);
  assert.equal(F.parseText('ACGT\nACGT').format, 'plain');
  const gff = '##gff-version 3\nchr1\t.\tgene\t1\t8\t.\t+\t.\tID=g1\n##FASTA\n>chr1\nACGTACGT\n';
  assert.deepEqual(F.parseText(gff).records.map((r) => [r.name, r.seq]), [['chr1', 'ACGTACGT']]);
  assert.match(F.parseText('##gff-version 3\nchr1\t.\tgene\t1\t8\t.\t+\t.\tID=g1\n').note, /no sequence/);
  const g = F.parseText('LOCUS       X 4 bp DNA\nDEFINITION  none.\nFEATURES\n//\n');
  assert.match(g.note, /no sequence/);
});

test('SCF traces, version 3 and version 2, read their bases and qualities', () => {
  const scf = (version, bases, probs) => {
    const n = bases.length, head = new Uint8Array(128), v = new DataView(head.buffer);
    head.set([0x2e, 0x73, 0x63, 0x66]);
    v.setUint32(12, n); v.setUint32(24, 128);
    head.set([...version].map((c) => c.charCodeAt(0)), 36);
    const body = new Uint8Array(n * 12);
    if (version.startsWith('3')) {
      bases.split('').forEach((b, i) => {
        const p = probs[i];
        body[4 * n + i] = p.A; body[5 * n + i] = p.C; body[6 * n + i] = p.G; body[7 * n + i] = p.T; body[8 * n + i] = b.charCodeAt(0);
      });
    } else {
      bases.split('').forEach((b, i) => { const p = probs[i]; body.set([0, 0, 0, i, p.A, p.C, p.G, p.T, b.charCodeAt(0), 0, 0, 0], i * 12); });
    }
    const out = new Uint8Array(128 + body.length); out.set(head); out.set(body, 128);
    return out;
  };
  const probs = [{ A: 40, C: 1, G: 1, T: 1 }, { A: 1, C: 35, G: 1, T: 1 }, { A: 1, C: 1, G: 20, T: 1 }, { A: 9, C: 9, G: 9, T: 9 }];
  for (const v of ['3.00', '2.00']) {
    const p = F.parseBytes(scf(v, 'ACGN', probs), 'x.scf');
    assert.equal(p.format, 'scf', v);
    assert.equal(p.records[0].seq, 'ACGN', v);
    assert.deepEqual(p.records[0].qual, [40, 35, 20, 9], v);
  }
  assert.match(F.parseBytes(new Uint8Array([0x2e, 0x73, 0x63, 0x66, 0, 0]), 'cut.scf').note, /cut short/);
});

test('gzip is recognised for the caller to unpack; other binary is refused plainly', () => {
  const gz = new Uint8Array(zlib.gzipSync(Buffer.from('>a\nACGT\n')));
  assert.equal(F.isGzip(gz), true);
  assert.equal(F.parseBytes(gz, 'a.fasta.gz').needsGunzip, true);
  const back = F.parseBytes(new Uint8Array(zlib.gunzipSync(Buffer.from(gz))), 'a.fasta');
  assert.equal(back.records[0].seq, 'ACGT');
  const junk = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]);
  assert.match(F.parseBytes(junk, 'x.png').note, /not a sequence file/);
});

test('quality trimming cuts poor ends only, and never without qualities', () => {
  const seq = 'AAAACCCCGGGGTTTT';
  const qual = [2, 2, 2, 2, 30, 30, 30, 30, 30, 30, 30, 30, 5, 5, 5, 5];
  const t = F.qualityTrim(seq, qual, 20, 4);
  assert.equal(t.seq, 'CCCCGGGG');
  assert.equal(t.cut5, 4);
  assert.equal(t.cut3, 4);
  assert.equal(F.qualityTrim(seq, undefined).seq, seq);
  assert.equal(F.qualityTrim('ACGT', [1, 1, 1, 1]).seq, '', 'all poor: nothing left');
  assert.deepEqual(F.qualStats([10, 20, 30]), { mean: 20, min: 10 });
});

test('many records: the first are kept and the rest counted', () => {
  const text = Array.from({ length: F.RECORDS_KEPT + 50 }, (_, i) => `>s${i}\nACGT`).join('\n');
  const p = F.parseText(text);
  assert.equal(p.records.length, F.RECORDS_KEPT);
  assert.equal(p.total, F.RECORDS_KEPT + 50);
  assert.equal(p.truncated, true);
  assert.equal(S.fromParsed(p, 'dna').length, S.MAX_RECORDS, 'Sequence ID lists its usual number');
});

test('Sequence ID says plainly when a sequence is protein, and reads gaps and lower case', () => {
  assert.match(S.cleanSeq('MKVLAAGIVGLLLAQPEFSTRWQ', 'dna').error, /protein/);
  assert.equal(S.cleanSeq('acg-t..a~c', 'dna').seq, 'ACGTAC');
  assert.match(S.cleanSeq('ACGTX', 'dna').error, /“X” is not a DNA or RNA letter/, 'one odd letter is not called a protein');
});

test('fuzz: no input makes a reader throw', () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  const pieces = ['>', '@', '+', '\n', '\t', ' ', 'ACGT', 'LOCUS', 'ORIGIN', '//', 'ID   ', 'SQ   ', 'CLUSTAL', '# STOCKHOLM 1.0', '#NEXUS', 'matrix', ';', '3 10', '##FASTA', 'II', '#', '1', '\r', 'é'];
  for (let i = 0; i < 3000; i++) {
    let text = '';
    const n = 1 + Math.floor(rnd() * 30);
    for (let k = 0; k < n; k++) text += pieces[Math.floor(rnd() * pieces.length)];
    const p = F.parseText(text);
    assert.ok(Array.isArray(p.records));
    const b = new Uint8Array(Math.floor(rnd() * 200)).map(() => Math.floor(rnd() * 256));
    if (i % 3 === 0) b.set([0x41, 0x42, 0x49, 0x46].slice(0, b.length));
    if (i % 5 === 0) b.set([0x09, 0, 0, 0, 14, 0x53, 0x6e, 0x61, 0x70, 0x47, 0x65, 0x6e, 0x65].slice(0, b.length));
    const q = F.parseBytes(b, 'x');
    assert.ok(Array.isArray(q.records));
  }
});
