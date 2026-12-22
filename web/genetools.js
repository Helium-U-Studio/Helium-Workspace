// Molecular and forensic sequence tools (3.0.1 test 5): restriction mapping and virtual digests,
// primer design, CRISPR guide finding, pairwise alignment, and STR profile comparison.
// Pure: no page, no network, no clock. Everything here is arithmetic on sequences the person
// already has, so it all works offline.
//
// What this is not: a replacement for a validated pipeline. The STR work in particular is a
// teaching and case-organising aid — a match probability is only as good as the frequency table
// it is given, and this module refuses to invent one.
(function (root) {
  'use strict';
  const COMP = { A: 'T', C: 'G', G: 'C', T: 'A', N: 'N', R: 'Y', Y: 'R', K: 'M', M: 'K', S: 'S', W: 'W', B: 'V', V: 'B', D: 'H', H: 'D' };
  const rc = (s) => { let o = ''; for (let i = s.length - 1; i >= 0; i--) o += COMP[s[i]] || 'N'; return o; };
  const upper = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '');

  // IUPAC ambiguity: which plain bases each letter stands for
  const IUPAC = { A: 'A', C: 'C', G: 'G', T: 'T', R: 'AG', Y: 'CT', S: 'CG', W: 'AT', K: 'GT', M: 'AC', B: 'CGT', D: 'AGT', H: 'ACT', V: 'ACG', N: 'ACGT' };
  /** A recognition site as a regular expression body, so N and R match what they stand for. */
  const siteRe = (site) => [...site].map((c) => { const set = IUPAC[c] || c; return set.length > 1 ? `[${set}]` : set; }).join('');

  // ---------- restriction enzymes ----------
  // name: [recognition site (5'->3'), cut position in the top strand counted from the site's start]
  // Blunt cutters cut in the middle; the cut index is where the backbone breaks.
  const ENZYMES = {
    EcoRI: ['GAATTC', 1], BamHI: ['GGATCC', 1], HindIII: ['AAGCTT', 1], XhoI: ['CTCGAG', 1],
    SalI: ['GTCGAC', 1], NotI: ['GCGGCCGC', 2], XbaI: ['TCTAGA', 1], SpeI: ['ACTAGT', 1],
    PstI: ['CTGCAG', 5], SphI: ['GCATGC', 5], KpnI: ['GGTACC', 5], SacI: ['GAGCTC', 5],
    NcoI: ['CCATGG', 1], NdeI: ['CATATG', 2], BglII: ['AGATCT', 1], ClaI: ['ATCGAT', 2],
    EcoRV: ['GATATC', 3], SmaI: ['CCCGGG', 3], PvuII: ['CAGCTG', 3], ScaI: ['AGTACT', 3],
    StuI: ['AGGCCT', 3], AluI: ['AGCT', 2], HaeIII: ['GGCC', 2], RsaI: ['GTAC', 2],
    HhaI: ['GCGC', 3], HinfI: ['GANTC', 1], MboI: ['GATC', 0], TaqI: ['TCGA', 1],
    ApaI: ['GGGCCC', 5], AvrII: ['CCTAGG', 1], NheI: ['GCTAGC', 1], MluI: ['ACGCGT', 1],
    SacII: ['CCGCGG', 4], AgeI: ['ACCGGT', 1], AscI: ['GGCGCGCC', 2], PacI: ['TTAATTAA', 5],
  };
  const PALINDROMIC = (site) => site === rc(site);

  /**
   * Where each enzyme cuts. Returns [{ enzyme, site, at (cut index, 0-based), start (site start),
   * strand }], in order along the sequence. On a circular sequence a site that spans the join is
   * found too.
   */
  function sites(seq, { enzymes = Object.keys(ENZYMES), circular = false } = {}) {
    const s = upper(seq);
    if (!s) return [];
    const long = Math.max(0, ...enzymes.map((e) => (ENZYMES[e] ? ENZYMES[e][0].length : 0)));
    // a circular sequence is searched with its own start stitched on, so sites over the join count
    const hay = circular ? s + s.slice(0, Math.max(0, long - 1)) : s;
    const out = [];
    for (const name of enzymes) {
      const def = ENZYMES[name];
      if (!def) continue;
      const [site, cut] = def;
      const seen = new Set();
      for (const strandSite of PALINDROMIC(site) ? [site] : [site, rc(site)]) {
        const re = new RegExp(siteRe(strandSite), 'g');
        let m;
        while ((m = re.exec(hay))) {
          re.lastIndex = m.index + 1; // overlapping sites count
          if (m.index >= s.length) break;
          const at = (m.index + (strandSite === site ? cut : site.length - cut)) % s.length;
          const key = `${name}:${m.index % s.length}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ enzyme: name, site, start: m.index % s.length, at, strand: strandSite === site ? '+' : '-' });
        }
      }
    }
    return out.sort((a, b) => a.at - b.at || a.enzyme.localeCompare(b.enzyme));
  }

  /**
   * A virtual digest: the fragments an enzyme set leaves, longest first, as a gel would show them.
   * A circular sequence cut once gives one linear fragment of its full length; cut none, none.
   */
  function digest(seq, { enzymes = [], circular = false } = {}) {
    const s = upper(seq);
    const cuts = [...new Set(sites(s, { enzymes, circular }).map((x) => x.at))].sort((a, b) => a - b);
    if (!cuts.length) return { cuts: [], fragments: circular ? [] : [{ from: 1, to: s.length, length: s.length }] };
    const frags = [];
    if (circular) {
      for (let i = 0; i < cuts.length; i++) {
        const from = cuts[i], to = cuts[(i + 1) % cuts.length];
        const length = i === cuts.length - 1 ? s.length - from + to : to - from;
        if (length > 0) frags.push({ from: from + 1, to: to === 0 ? s.length : to, length });
      }
    } else {
      let at = 0;
      for (const c of cuts) { if (c > at) frags.push({ from: at + 1, to: c, length: c - at }); at = c; }
      if (at < s.length) frags.push({ from: at + 1, to: s.length, length: s.length - at });
    }
    return { cuts, fragments: frags.sort((a, b) => b.length - a.length) };
  }
  /** Enzymes that cut the sequence exactly `n` times (1 by default): what you clone with. */
  const cutters = (seq, n = 1, opts = {}) => {
    const by = new Map();
    for (const x of sites(seq, { ...opts, enzymes: Object.keys(ENZYMES) })) by.set(x.enzyme, (by.get(x.enzyme) || 0) + 1);
    return Object.keys(ENZYMES).filter((e) => (by.get(e) || 0) === n).sort();
  };
  /** Enzymes with no site at all: the other half of choosing a cloning site. */
  const nonCutters = (seq, opts = {}) => cutters(seq, 0, opts);

  // ---------- melting temperature and primers ----------
  // Nearest-neighbour ΔH (kcal/mol) and ΔS (cal/mol·K), SantaLucia 1998 unified parameters.
  const NN = {
    AA: [-7.9, -22.2], AT: [-7.2, -20.4], TA: [-7.2, -21.3], CA: [-8.5, -22.7], GT: [-8.4, -22.4],
    CT: [-7.8, -21.0], GA: [-8.2, -22.2], CG: [-10.6, -27.2], GC: [-9.8, -24.4], GG: [-8.0, -19.9],
  };
  const NN_KEY = (a, b) => (NN[a + b] ? a + b : rc(a + b));
  /**
   * Melting temperature by nearest neighbour, in °C.
   * `primer` is the total primer strand concentration (default 500 nM, a usual PCR) and `na` the
   * sodium concentration in mol/L (default 50 mM). The nearest-neighbour values and the initiation
   * terms are SantaLucia's unified set, and salt is corrected on the entropy, as SantaLucia 1998
   * recommends for them; together they are what Biopython's Bio.SeqUtils.MeltingTemp computes with
   * nn_table=DNA_NN3 and saltcorr=5, which test/genetools.test.js checks sequence by sequence.
   * A sequence with an ambiguous base has no defined Tm and returns null rather than a guess.
   */
  function tmNN(seq, { primer = 500e-9, na = 0.05 } = {}) {
    const s = upper(seq);
    if (s.length < 2 || /[^ACGT]/.test(s)) return null;
    let dh = 0, ds = 0;
    for (let i = 0; i < s.length - 1; i++) { const [h, sE] = NN[NN_KEY(s[i], s[i + 1])]; dh += h; ds += sE; }
    // initiation: a G/C end costs less to open than an A/T end
    const end = (c) => (c === 'G' || c === 'C' ? [0.1, -2.8] : [2.3, 4.1]);
    const [h1, s1] = end(s[0]), [h2, s2] = end(s[s.length - 1]);
    dh += h1 + h2; ds += s1 + s2;
    const R = 1.987;
    // k is the free strand term: for two strands that are not the same sequence, the total
    // concentration over four
    const k = primer / 4;
    // salt moves the entropy: ΔS(Na) = ΔS(1M) + 0.368 (N−1) ln[Na+]
    ds += 0.368 * (s.length - 1) * Math.log(na);
    const tm = (dh * 1000) / (ds + R * Math.log(k)) - 273.15;
    return Math.round(tm * 100) / 100;
  }
  const gc = (s) => { const t = upper(s); const n = (t.match(/[GC]/g) || []).length; return t.length ? n / t.length : 0; };
  /** A primer's own worst hairpin/self-dimer: the longest self-complementary stretch. */
  function selfComp(seq) {
    const s = upper(seq), r = rc(s);
    let best = 0;
    for (let i = 0; i < s.length; i++) {
      for (let j = 0; j < r.length; j++) {
        let k = 0;
        while (i + k < s.length && j + k < r.length && s[i + k] === r[j + k]) k++;
        if (k > best) best = k;
      }
    }
    return best;
  }
  /**
   * PCR primers around a region. Returns pairs sorted by how well they match, each with its
   * sequence, position, Tm, GC and the product length.
   */
  function primers(seq, { from = 1, to = 0, minLen = 18, maxLen = 25, tmMin = 55, tmMax = 65, tmDiffMax = 3, limit = 10 } = {}) {
    const s = upper(seq);
    const end = to && to <= s.length ? to : s.length;
    const start = Math.max(1, from);
    if (end - start + 1 < 50) return { pairs: [], note: 'The region is under 50 bases: too short to put primers around.' };
    const made = (text, at, dir) => ({ seq: text, from: at + 1, to: at + text.length, length: text.length, tm: tmNN(text), gc: Math.round(gc(text) * 1000) / 10, self: selfComp(text), dir });
    const good = (p) => p.tm !== null && p.tm >= tmMin && p.tm <= tmMax && p.gc >= 40 && p.gc <= 60 && p.self <= 4 && /[GC]$/.test(p.seq) && !/(.)\1\1\1/.test(p.seq);
    const fwd = [], rev = [];
    const window = Math.min(60, Math.floor((end - start) / 3));
    for (let off = 0; off <= window; off++) {
      for (let len = minLen; len <= maxLen; len++) {
        const f = made(s.slice(start - 1 + off, start - 1 + off + len), start - 1 + off, 'forward');
        if (f.seq.length === len && good(f)) fwd.push(f);
        const rStart = end - off - len;
        if (rStart >= 0) {
          const back = s.slice(rStart, rStart + len);
          const r = { ...made(rc(back), rStart, 'reverse'), from: rStart + 1, to: rStart + len };
          if (back.length === len && good(r)) rev.push(r);
        }
      }
    }
    const pairs = [];
    for (const f of fwd) for (const r of rev) {
      const diff = Math.abs(f.tm - r.tm);
      if (diff > tmDiffMax) continue;
      const product = r.to - f.from + 1;
      if (product < 60) continue;
      pairs.push({ forward: f, reverse: r, tmDiff: Math.round(diff * 10) / 10, product });
    }
    pairs.sort((a, b) => a.tmDiff - b.tmDiff || Math.abs(60 - a.forward.tm) - Math.abs(60 - b.forward.tm));
    return { pairs: pairs.slice(0, limit), note: pairs.length ? '' : 'No pair met the rules. Widen the Tm range or the length.' };
  }

  // ---------- CRISPR guides ----------
  const PAMS = { SpCas9: { pam: 'NGG', len: 20, side: 3 }, SaCas9: { pam: 'NNGRRT', len: 21, side: 3 }, Cas12a: { pam: 'TTTV', len: 23, side: 5 } };
  /**
   * Guide RNAs in a sequence. Each is scored on the things that are simple facts about it: GC in
   * the useful band, no TTTT stop-like run, no long self-complement, and how many other places in
   * this same sequence its seed region (the 12 bases next to the PAM) also matches.
   */
  function guides(seq, { enzyme = 'SpCas9', limit = 200, gcMin = 0.4, gcMax = 0.8 } = {}) {
    const s = upper(seq);
    const def = PAMS[enzyme] || PAMS.SpCas9;
    const re = new RegExp(siteRe(def.pam), 'g');
    const out = [];
    for (const strand of ['+', '-']) {
      const hay = strand === '+' ? s : rc(s);
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(hay)) && out.length < limit * 2) {
        re.lastIndex = m.index + 1;
        const pamAt = m.index;
        const gStart = def.side === 3 ? pamAt - def.len : pamAt + m[0].length;
        if (gStart < 0 || gStart + def.len > hay.length) continue;
        const g = hay.slice(gStart, gStart + def.len);
        if (/[^ACGT]/.test(g)) continue;
        const at = strand === '+' ? gStart : s.length - gStart - def.len;
        out.push({ seq: g, pam: m[0], strand, from: at + 1, to: at + def.len, gc: Math.round(gc(g) * 1000) / 10, self: selfComp(g), poly: /TTTT/.test(g) });
      }
    }
    // how often the seed (the PAM-proximal 12) turns up elsewhere: a quick within-sequence off-target count
    const seedOf = (g) => (def.side === 3 ? g.seq.slice(-12) : g.seq.slice(0, 12));
    const counts = new Map();
    for (const g of out) { const k = seedOf(g); counts.set(k, (counts.get(k) || 0) + 1); }
    for (const g of out) {
      const seed = seedOf(g);
      const others = (counts.get(seed) || 1) - 1;
      let score = 100;
      if (g.gc < gcMin * 100 || g.gc > gcMax * 100) score -= 25;
      if (g.poly) score -= 30; // a run of four Ts ends transcription of the guide
      if (g.self > 6) score -= 20;
      score -= Math.min(40, others * 20);
      g.offTargets = others;
      g.score = Math.max(0, score);
    }
    return out.sort((a, b) => b.score - a.score || a.from - b.from).slice(0, limit);
  }

  // ---------- pairwise alignment ----------
  /**
   * Needleman–Wunsch (global) or Smith–Waterman (local) alignment of two sequences.
   * Returns { a, b, midline, score, identity, gaps, aFrom, aTo, bFrom, bTo }.
   *
   * Capped: over MAX_ALIGN bases either way it refuses rather than filling memory. The cap is
   * there because the matrix is n x m cells of 5 bytes (a score and a direction), so it grows with
   * the product of the two lengths, not their sum: 2,000 each way is about 20 MB, which the app
   * can hold for the moment it takes; 4,000 would be 80 MB, which it should not. Both arrays are
   * released as soon as the traceback is done. Anything longer belongs in BLAST.
   */
  const MAX_ALIGN = 2000;
  function align(seqA, seqB, { match = 2, mismatch = -1, gap = -2, local = false } = {}) {
    const a = upper(seqA), b = upper(seqB);
    if (!a.length || !b.length) return null;
    if (a.length > MAX_ALIGN || b.length > MAX_ALIGN) return { tooLong: true, max: MAX_ALIGN };
    const w = b.length + 1;
    const score = new Int32Array((a.length + 1) * w);
    const from = new Uint8Array((a.length + 1) * w); // 1 diagonal, 2 up (gap in b), 3 left (gap in a)
    if (!local) {
      for (let i = 1; i <= a.length; i++) { score[i * w] = i * gap; from[i * w] = 2; }
      for (let j = 1; j <= b.length; j++) { score[j] = j * gap; from[j] = 3; }
    }
    let best = 0, bestAt = 0;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const d = score[(i - 1) * w + j - 1] + (a[i - 1] === b[j - 1] ? match : mismatch);
        const u = score[(i - 1) * w + j] + gap;
        const l = score[i * w + j - 1] + gap;
        let v = d, dir = 1;
        if (u > v) { v = u; dir = 2; }
        if (l > v) { v = l; dir = 3; }
        if (local && v < 0) { v = 0; dir = 0; }
        score[i * w + j] = v; from[i * w + j] = dir;
        if (v > best) { best = v; bestAt = i * w + j; }
      }
    }
    let i = local ? Math.floor(bestAt / w) : a.length;
    let j = local ? bestAt % w : b.length;
    const aTo = i, bTo = j;
    let ra = '', rb = '', mid = '';
    while (i > 0 || j > 0) {
      const dir = from[i * w + j];
      if (local && (dir === 0 || score[i * w + j] === 0)) break;
      if (dir === 1 || (i > 0 && j > 0 && !dir && !local)) { ra = a[i - 1] + ra; rb = b[j - 1] + rb; mid = (a[i - 1] === b[j - 1] ? '|' : ' ') + mid; i--; j--; } else if (dir === 2 || (j === 0 && i > 0)) { ra = a[i - 1] + ra; rb = '-' + rb; mid = ' ' + mid; i--; } else { ra = '-' + ra; rb = b[j - 1] + rb; mid = ' ' + mid; j--; }
    }
    const same = [...mid].filter((c) => c === '|').length;
    const gaps = [...ra, ...rb].filter((c) => c === '-').length;
    return { a: ra, b: rb, midline: mid, score: local ? best : score[a.length * w + b.length], identity: ra.length ? same / ra.length : 0, gaps, aFrom: i + 1, aTo, bFrom: j + 1, bTo };
  }

  // ---------- forensic STR profiles ----------
  // The CODIS core loci (the 20 the FBI expanded to in 2017) plus amelogenin for sex typing.
  // Names only: no allele frequencies are built in, because a match probability is only meaningful
  // with the frequency table for the population being considered, and that is the user's to supply.
  const CODIS = ['CSF1PO', 'D3S1358', 'D5S818', 'D7S820', 'D8S1179', 'D13S317', 'D16S539', 'D18S51', 'D21S11', 'FGA', 'TH01', 'TPOX', 'vWA', 'D1S1656', 'D2S441', 'D2S1338', 'D10S1248', 'D12S391', 'D19S433', 'D22S1045'];
  const SEX_LOCUS = 'Amelogenin';
  const ALLELE_RE = /^(\d{1,2}(\.\d)?|[XY]|OL)$/;
  /**
   * A profile from text: "D3S1358 15,16" a line, or a CSV of locus,allele1,allele2.
   * Returns { loci: { LOCUS: [alleles] }, bad: [lines it could not read] }.
   */
  function parseProfile(text) {
    const loci = {}, bad = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || /^(locus|marker)\b/i.test(line)) continue;
      const m = /^([A-Za-z0-9._-]+)[\s,;:\t]+(.+)$/.exec(line);
      if (!m) { bad.push(line); continue; }
      const locus = m[1].toUpperCase() === SEX_LOCUS.toUpperCase() ? SEX_LOCUS : m[1].toUpperCase();
      const alleles = m[2].split(/[\s,;/]+/).map((x) => x.trim()).filter(Boolean);
      if (!alleles.length || alleles.some((a) => !ALLELE_RE.test(a))) { bad.push(line); continue; }
      loci[locus] = [...new Set(alleles)].sort((a, b) => (Number(a) || 0) - (Number(b) || 0) || String(a).localeCompare(String(b)));
    }
    return { loci, bad };
  }
  /** Sex from amelogenin, as the kit reports it. '' when the profile does not include it. */
  function sexOf(profile) {
    const a = ((profile && profile.loci) || {})[SEX_LOCUS];
    if (!a) return '';
    if (a.includes('Y')) return 'male (X,Y)';
    if (a.length === 1 && a[0] === 'X') return 'female (X,X)';
    return a.join(',');
  }
  /** More than two alleles at a locus means more than one contributor. */
  function mixture(profile) {
    const over = Object.entries((profile && profile.loci) || {}).filter(([l, a]) => l !== SEX_LOCUS && a.length > 2);
    const most = Math.max(2, ...over.map(([, a]) => a.length));
    return { isMixture: over.length > 0, loci: over.map(([l, a]) => ({ locus: l, alleles: a })), leastContributors: Math.ceil(most / 2) };
  }
  /**
   * Two single-source profiles compared, locus by locus.
   * verdict: 'match' (every shared locus agrees), 'exclusion' (one or more disagree) or
   * 'inconclusive' (too few loci in common). An exclusion at one locus excludes, whatever the rest
   * of the profile does — that is the point of the comparison.
   */
  function compare(a1, a2, { minLoci = 8 } = {}) {
    const p1 = { loci: (a1 && a1.loci) || {} }, p2 = { loci: (a2 && a2.loci) || {} };
    const rows = [];
    const shared = Object.keys(p1.loci).filter((l) => p2.loci[l] && l !== SEX_LOCUS);
    for (const locus of shared) {
      const a = p1.loci[locus].join(','), b = p2.loci[locus].join(',');
      rows.push({ locus, a, b, same: a === b });
    }
    const differing = rows.filter((r) => !r.same);
    const verdict = differing.length ? 'exclusion' : shared.length >= minLoci ? 'match' : 'inconclusive';
    return {
      rows, shared: shared.length, differing: differing.length, verdict,
      onlyIn1: Object.keys(p1.loci).filter((l) => !p2.loci[l] && l !== SEX_LOCUS),
      onlyIn2: Object.keys(p2.loci).filter((l) => !p1.loci[l] && l !== SEX_LOCUS),
      sex1: sexOf(p1), sex2: sexOf(p2),
    };
  }
  /**
   * Random match probability from a frequency table the user supplies:
   * { LOCUS: { allele: frequency } }. Hardy–Weinberg, with NRC II recommendation 4.1's theta
   * correction for population structure (theta 0.01 by default; 0.03 for small isolated groups).
   * Loci with no frequencies are left out and named, never guessed at.
   */
  function rmp(profile, freqs, { theta = 0.01 } = {}) {
    let p = 1;
    const used = [], skipped = [];
    for (const [locus, alleles] of Object.entries((profile && profile.loci) || {})) {
      if (locus === SEX_LOCUS) continue;
      const table = freqs && freqs[locus];
      if (!table || alleles.length > 2 || alleles.some((a) => typeof table[a] !== 'number')) { skipped.push(locus); continue; }
      const [a, b] = alleles.length === 2 ? alleles : [alleles[0], alleles[0]];
      const pa = table[a], pb = table[b];
      // NRC II 4.1: homozygote p² + p(1−p)θ, heterozygote 2pq, each with the structure term
      const g = a === b ? pa * pa + pa * (1 - pa) * theta : 2 * ((pa * pb) * (1 - theta) + ((pa * pa * pb + pa * pb * pb) / 2) * theta);
      if (!(g > 0)) { skipped.push(locus); continue; }
      p *= g;
      used.push({ locus, genotype: alleles.join(','), probability: g });
    }
    return { probability: used.length ? p : null, oneIn: used.length && p > 0 ? 1 / p : null, used, skipped, theta };
  }
  /** A frequency table as text: "LOCUS allele frequency" a line, or CSV. */
  function parseFreqs(text) {
    const out = {}, bad = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || /^(locus|marker)\b/i.test(line)) continue;
      const m = /^([A-Za-z0-9._-]+)[\s,;\t]+([\d.]+)[\s,;\t]+([\d.eE-]+)$/.exec(line);
      if (!m) { bad.push(line); continue; }
      const f = Number(m[3]);
      if (!(f > 0 && f <= 1)) { bad.push(line); continue; }
      const locus = m[1].toUpperCase();
      (out[locus] = out[locus] || {})[m[2]] = f;
    }
    return { freqs: out, bad };
  }

  const api = { ENZYMES, sites, digest, cutters, nonCutters, tmNN, gc, selfComp, primers, PAMS, guides, align, MAX_ALIGN, CODIS, SEX_LOCUS, parseProfile, sexOf, mixture, compare, rmp, parseFreqs, rc };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GeneTools = api;
})(typeof self !== 'undefined' ? self : this);
