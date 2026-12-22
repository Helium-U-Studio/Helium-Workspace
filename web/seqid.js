// Sequence ID: reading FASTA, the common-ancestry check, and ranking candidates from the
// typing checklist (see docs/SEQUENCE-ID.md). Pure: no page, no clock, no network.
(function (root) {
  'use strict';
  const MAX_RECORDS = 20; // sequences listed from one file
  const MAX_BASES = 10000; // the same limit as seqid.rs
  const NEAR_TOP = 0.98; // hits with a bit score this close to the best take part in the common-ancestry check
  const MAX_CANDIDATES = 30;
  const WEIGHTS = { geno: 0.6, pheno: 0.2, morpho: 0.12, sero: 0.05, resisto: 0.03 };

  // `kind` "rna" turns U into T; a DNA sequence with U in it is reported, not changed
  // gaps (- . ~), stops (*), spaces and position numbers are not bases; lower case (soft-masked
  // repeats) reads as upper case
  function cleanSeq(raw, kind) {
    const s = String(raw || '').replace(/[\s\d*.~-]+/g, '').toUpperCase();
    const hasU = s.includes('U');
    const seq = kind === 'rna' ? s.replace(/U/g, 'T') : s;
    const bad = seq.replace(/[ACGTNRYKMSWBDHV]/g, '');
    // amino-acid letters that are never bases: a protein, which this BLAST (nucleotide) cannot take
    const protein = bad.length > 0 && /[EFILPQ]/.test(bad) && bad.length / Math.max(1, seq.length) > 0.05;
    let error = '';
    if (!seq) error = 'The sequence is empty.';
    else if (protein) error = 'This looks like a protein (amino acids). Sequence ID searches DNA or RNA.';
    else if (hasU && kind !== 'rna') error = 'This looks like RNA (it has U). Choose RNA, and U is read as T.';
    else if (bad) error = `“${bad[0]}” is not a DNA or RNA letter.`;
    else if (seq.length > MAX_BASES) error = `${seq.length} bases: at most ${MAX_BASES} can be searched at once.`;
    return { seq: error ? '' : seq, length: seq.length, hasU, error };
  }

  // ---- 3.0.1 (item 3): quality control on the read, before anything is sent ----
  // cleanSeq only checks the letters. A 200-base read, a read that is a tenth ambiguous, or one
  // with its primers still attached all pass that and then produce confident-looking results.
  const QC_SHORT = 400;        // under this, a 16S read cannot identify reliably
  const QC_FULL = 1200;        // at or over this, a near-full-length read: nothing to say
  const QC_AMBIG_MAX = 0.02;   // over 2% non-ACGT, warn
  const QC_PRIMER_MISMATCH = 2; // how many wrong bases a primer match may have
  const QC_PRIMER_WINDOW = 60;  // how far from an end a primer may start
  /**
   * The common 16S primers, as published. REVIEW: check these against the primers the department
   * actually uses before trusting the trim. IUPAC letters are matched by iupacHit below.
   */
  const PRIMERS_16S = [
    ['27F', 'AGAGTTTGATCMTGGCTCAG'],
    ['341F', 'CCTACGGGNGGCWGCAG'],
    ['515F', 'GTGYCAGCMGCCGCGGTAA'],
    ['805R', 'GACTACHVGGGTATCTAATCC'],
    ['806R', 'GGACTACNVGGGTWTCTAAT'],
    ['1492R', 'TACGGYTACCTTGTTACGACTT'],
  ];
  // which plain bases each IUPAC letter stands for
  const IUPAC = {
    A: 'A', C: 'C', G: 'G', T: 'T', U: 'T',
    R: 'AG', Y: 'CT', S: 'CG', W: 'AT', K: 'GT', M: 'AC',
    B: 'CGT', D: 'AGT', H: 'ACT', V: 'ACG', N: 'ACGT',
  };
  const COMPLEMENT = { A: 'T', C: 'G', G: 'C', T: 'A', U: 'A', R: 'Y', Y: 'R', S: 'S', W: 'W', K: 'M', M: 'K', B: 'V', D: 'H', H: 'D', V: 'B', N: 'N' };
  /** The reverse complement, IUPAC letters included. An unknown letter is left as it is. */
  const revComp = (s) => [...String(s || '').toUpperCase()].reverse().map((c) => COMPLEMENT[c] || c).join('');
  /** How many positions of `pattern` the sequence at `at` does not satisfy (IUPAC-aware). */
  function iupacMismatches(seq, pattern, at) {
    if (at < 0 || at + pattern.length > seq.length) return Infinity;
    let wrong = 0;
    for (let i = 0; i < pattern.length; i++) {
      const allowed = IUPAC[pattern[i]];
      const base = seq[at + i];
      // both sides may be ambiguous: they agree if any base satisfies both
      const mine = IUPAC[base];
      if (!allowed || !mine || ![...mine].some((b) => allowed.includes(b))) wrong++;
    }
    return wrong;
  }
  /**
   * Primers still attached at either end of a read.
   * Searches the first and last QC_PRIMER_WINDOW bases for each primer and its reverse complement,
   * allowing QC_PRIMER_MISMATCH wrong positions, and returns the best match at each end.
   * @param {string} seq cleaned sequence (upper case, IUPAC letters allowed)
   * @returns {Array<{name: string, end: 'start'|'end', at: number, length: number, mismatches: number, reversed: boolean}>}
   */
  function findPrimers(seq) {
    const s = String(seq || '').toUpperCase();
    const found = [];
    for (const end of ['start', 'end']) {
      let best = null;
      for (const [name, primer] of PRIMERS_16S) {
        for (const reversed of [false, true]) {
          const pat = reversed ? revComp(primer) : primer;
          if (pat.length > s.length) continue;
          const from = end === 'start' ? 0 : Math.max(0, s.length - QC_PRIMER_WINDOW - pat.length);
          const to = end === 'start' ? Math.min(QC_PRIMER_WINDOW, s.length - pat.length) : s.length - pat.length;
          for (let at = from; at <= to; at++) {
            const wrong = iupacMismatches(s, pat, at);
            if (wrong > QC_PRIMER_MISMATCH) continue;
            const hit = { name, end, at, length: pat.length, mismatches: wrong, reversed };
            // fewest mismatches wins; then the one nearer the end it was found at
            const nearer = end === 'start' ? at < (best || {}).at : at > (best || {}).at;
            if (!best || wrong < best.mismatches || (wrong === best.mismatches && nearer)) best = hit;
          }
        }
      }
      if (best) found.push(best);
    }
    return found;
  }
  /**
   * What is wrong with a read, before it is sent anywhere. Nothing here blocks a search: these are
   * warnings, and the trim is offered, never applied on its own.
   * @param {string} seq cleaned sequence
   * @returns {{length: number, ambiguous: number, ambiguousFrac: number, warnings: string[], primers: Array, trimmed: string, trimFrom: number, trimTo: number}}
   */
  function qcSequence(seq) {
    const s = String(seq || '').toUpperCase();
    const ambiguous = s.replace(/[ACGT]/g, '').length;
    const frac = s.length ? ambiguous / s.length : 0;
    const warnings = [];
    if (s.length && s.length < QC_SHORT) {
      warnings.push(`${s.length} bases: too short to identify reliably. A 16S read needs about ${QC_SHORT} bases before a genus can be trusted, and ${QC_FULL}+ for a species.`);
    }
    if (frac > QC_AMBIG_MAX) {
      warnings.push(`${ambiguous} of ${s.length} bases (${(frac * 100).toFixed(1)}%) are ambiguous (not A, C, G or T). Over ${QC_AMBIG_MAX * 100}% usually means a poor trace: check the chromatogram or re-sequence.`);
    }
    const primers = findPrimers(s);
    let from = 0, to = s.length;
    for (const p of primers) {
      if (p.end === 'start') from = Math.max(from, p.at + p.length);
      else to = Math.min(to, p.at);
    }
    if (primers.length) {
      const what = primers.map((p) => `${p.name}${p.reversed ? ' (reverse complement)' : ''} at the ${p.end}`).join(' and ');
      warnings.push(`A primer is still attached: ${what}. Trimming removes ${s.length - (to - from)} bases. Primer bases are the primer's own sequence, not the organism's, so they can bias the match.`);
    }
    return { length: s.length, ambiguous, ambiguousFrac: frac, warnings, primers, trimmed: to > from ? s.slice(from, to) : s, trimFrom: from, trimTo: to };
  }

  // the records of a FASTA file (or a bare sequence with no ">" line)
  // 3.0.1 test 4: any sequence format (seqformats.js): FASTA of any kind, FASTQ, GenBank, EMBL,
  // alignments, SAM, traces (AB1, SCF), SnapGene. Records keep their qualities when the format has
  // them, and say which format they came from.
  const Formats = root.SeqFormats || (typeof require === 'function' ? require('./seqformats.js') : null);
  function fromParsed(parsed, kind) {
    const recs = (parsed && parsed.records) || [];
    return recs.slice(0, MAX_RECORDS).map((r, i) => {
      const c = cleanSeq(r.seq, kind);
      const stats = Formats && r.qual ? Formats.qualStats(r.qual) : null;
      return { name: r.name || `Sequence ${i + 1}`, ...c, qual: !c.error && r.qual && r.qual.length === c.length ? r.qual : undefined, meanQ: stats ? Math.round(stats.mean) : null, format: parsed.formatName || '' };
    });
  }
  function parseFasta(text, kind) {
    if (Formats) return fromParsed(Formats.parseText(text), kind);
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const recs = [];
    let cur = null;
    for (const line of lines) {
      if (line.startsWith('>')) { cur = { name: line.slice(1).trim().slice(0, 120) || `Sequence ${recs.length + 1}`, raw: '' }; recs.push(cur); }
      else if (line.trim() && !line.startsWith(';')) { if (!cur) { cur = { name: 'Sequence 1', raw: '' }; recs.push(cur); } cur.raw += line; }
    }
    return recs.slice(0, MAX_RECORDS).map((r) => ({ name: r.name, ...cleanSeq(r.raw, kind) }));
  }

  // ---- 3.0.1 test 4: when to look at NCBI again, and how to say it ----
  // NCBI's RTOE is its own estimate of how long a search takes. When NCBI is busy it can be an hour
  // or more (seqid.rs keeps at most 3600 s), but searches often finish well before it. NCBI's rule is
  // at most one check a minute per search, so the first check waits for the estimate or five
  // minutes, whichever is sooner, and then every minute after that.
  const FIRST_CHECK_MAX_S = 300;
  /** When a waiting search ({ submitted, rtoe, lastPoll }, times in ms) is next due a check. */
  function nextCheckAt(x, pollMs) {
    const rtoe = Math.max(0, Number(x && x.rtoe) || 0);
    return Math.max((Number(x && x.submitted) || 0) + Math.min(rtoe, FIRST_CHECK_MAX_S) * 1000, (Number(x && x.lastPoll) || 0) + pollMs);
  }
  /** A length of time in words: "45 s", "4 min 25 s", "1 h 5 min", "2 d 3 h". */
  function span(ms) {
    let s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    if (d) return h ? `${d} d ${h} h` : `${d} d`;
    if (h) return m ? `${h} h ${m} min` : `${h} h`;
    if (m) return s ? `${m} min ${s} s` : `${m} min`;
    return `${s} s`;
  }

  // the genus of a hit: from its lineage, else the first word of its name
  function genusOf(hit, lineages) {
    const lin = lineages && lineages[String(hit.taxid)];
    const g = Array.isArray(lin) && lin.find((t) => t.rank === 'genus');
    if (g && g.name) return g.name;
    const name = String(hit.sciname || hit.title || '').replace(/^\[|\]/g, '').trim();
    const first = name.split(/\s+/)[0] || '';
    return /^[A-Z][a-z]+$/.test(first) ? first : '';
  }

  // the lowest common ancestor of the near-top hits: { rank, name, members, hits }
  function lca(hits, lineages, frac = NEAR_TOP) {
    if (!hits || !hits.length) return null;
    const top = Math.max(...hits.map((h) => Number(h.bits) || 0));
    const near = hits.filter((h) => (Number(h.bits) || 0) >= top * frac);
    const species = [...new Set(near.map((h) => h.sciname || h.title).filter(Boolean))];
    const lins = near.map((h) => lineages && lineages[String(h.taxid)]).filter((l) => Array.isArray(l) && l.length);
    if (!lins.length) {
      // no taxonomy: fall back to the genus words when they agree
      const genera = [...new Set(near.map((h) => genusOf(h, null)).filter(Boolean))];
      return genera.length === 1 ? { rank: species.length === 1 ? 'species' : 'genus', name: species.length === 1 ? species[0] : genera[0], members: species, hits: near.length } : { rank: '', name: '', members: species, hits: near.length };
    }
    const shared = (t) => lins.every((l) => l.some((x) => x.taxid === t.taxid));
    const first = lins[0];
    for (let i = first.length - 1; i >= 0; i--) {
      if (shared(first[i])) return { rank: first[i].rank || 'no rank', name: first[i].name, members: species, hits: near.length };
    }
    return { rank: '', name: '', members: species, hits: near.length };
  }

  // one method's ticks against one genus: matched, contradicted, no data; score 0..1 or null
  function methodScore(genus, method, ticks, table) {
    const opts = table.OPTIONS[method] || [];
    const g = table.GENERA[genus];
    const out = { matched: [], mismatched: [], nodata: [], score: null };
    let n = 0, sum = 0;
    for (const [key, label, choices, scored] of opts) {
      const v = ticks[key];
      if (!v) continue;
      const text = `${label}: ${(choices.find((c) => c[0] === v) || [v, v])[1]}`;
      const known = g && g[key];
      if (scored === false || !g) { out.nodata.push(text); continue; }
      if (method === 'resisto' && !(table.TOLERANCE_KEYS || []).includes(key)) {
        // only intrinsic resistance tells anything: acquired resistance can turn up in any genus
        const r = (g.r || []).includes(key);
        if (r && v === 'R') { out.matched.push(text); n++; sum += 1; }
        else if (r && v === 'S') { out.mismatched.push(text + ' (normally resistant)'); n++; sum -= 1; }
        else out.nodata.push(text);
        continue;
      }
      // no value or "variable": neutral (0), but still counted, so a genus that matches what was
      // ticked ranks above one the table says little about
      if (known === undefined || known === 'var') { out.nodata.push(text); n++; continue; }
      const ok = Array.isArray(known) ? known.includes(v) : known === v;
      if (ok) out.matched.push(text); else out.mismatched.push(text);
      n++; sum += ok ? 1 : -1;
    }
    if (n) out.score = (sum / n + 1) / 2;
    return out;
  }

  // the checks that make a conflict when the sequence's best genus disagrees with them
  const CONFLICT_KEYS = ['gram', 'shape', 'oxygen'];

  /**
   * The genera apiweb named on an API strip, for narrowing (2.7 test 5). Empty when Biotyping is
   * off, no strip is picked, or apiweb's answer has no usable species name.
   */
  function apiGenera(apiIds) {
    return [...new Set(cleanApiIds(apiIds).map((x) => binomial(x.name).split(' ')[0]).filter(Boolean))];
  }

  // Ranks candidate genera. `search` is { hits } (or null for traits only). With `narrow` and an
  // API strip's `apiIds`, only the genera apiweb named are kept (2.7 test 5).
  function rank({ search, lineages, ticks, methods, weights, table, apiIds, narrow }) {
    const w = { ...WEIGHTS, ...(weights || {}) };
    const on = (m) => !!(methods && methods[m]);
    const hits = (search && search.hits) || [];
    const useSeq = on('geno') && hits.length > 0;
    // the best hit per genus
    const bestBy = new Map();
    for (const h of hits) {
      const g = genusOf(h, lineages);
      if (!g) continue;
      const s = (Number(h.identity) || 0) / 100 * ((Number(h.cover) || 0) / 100);
      if (!bestBy.has(g) || s > bestBy.get(g).seq) bestBy.set(g, { seq: s, hit: h });
    }
    const names = useSeq ? [...bestBy.keys()] : Object.keys(table.GENERA);
    const cands = names.slice(0, useSeq ? MAX_CANDIDATES : names.length).map((genus) => {
      const parts = {}, matched = [], mismatched = [], nodata = [];
      if (useSeq) parts.geno = bestBy.get(genus) ? bestBy.get(genus).seq : 0;
      for (const m of ['pheno', 'morpho', 'sero', 'resisto']) {
        if (!on(m)) continue;
        const r = methodScore(genus, m, ticks || {}, table);
        matched.push(...r.matched); mismatched.push(...r.mismatched); nodata.push(...r.nodata);
        if (r.score !== null) parts[m] = r.score;
      }
      let tw = 0, ts = 0;
      for (const [m, v] of Object.entries(parts)) { tw += w[m] || 0; ts += (w[m] || 0) * v; }
      return { genus, combined: tw ? ts / tw : 0, parts, matched, mismatched, nodata, best: bestBy.get(genus) ? bestBy.get(genus).hit : null, inTable: !!table.GENERA[genus] };
    });
    cands.sort((a, b) => b.combined - a.combined || a.genus.localeCompare(b.genus));
    // narrowing to the API strip: never leaves nothing, so a misread strip cannot hide the answer
    const genera = narrow && !!(methods && methods.bio) ? apiGenera(apiIds) : [];
    let kept = cands;
    if (genera.length) {
      const inStrip = cands.filter((c) => genera.includes(c.genus));
      if (inStrip.length) kept = inStrip;
    }
    const narrowed = { on: genera.length > 0, genera, kept: kept.length, removed: cands.length - kept.length, worked: kept !== cands };
    // conflicts: the sequence's own best genus against the ticked Gram stain, shape and oxygen
    const conflicts = [];
    if (useSeq) {
      const bySeq = [...bestBy.entries()].sort((a, b) => b[1].seq - a[1].seq)[0];
      const g = bySeq && table.GENERA[bySeq[0]];
      if (g) for (const key of CONFLICT_KEYS) {
        const v = ticks && ticks[key];
        const known = g[key];
        if (!v || known === undefined || known === 'var') continue;
        const ok = Array.isArray(known) ? known.includes(v) : known === v;
        if (!ok) {
          const [, label, choices] = table.OPTIONS.pheno.concat(table.OPTIONS.morpho).find((o) => o[0] === key);
          const said = (choices.find((c) => c[0] === v) || [v, v])[1];
          const typical = (Array.isArray(known) ? known : [known]).map((k) => (choices.find((c) => c[0] === k) || [k, k])[1]).join(' or ');
          conflicts.push(`${label}: you ticked ${said}, but the best sequence match (${bySeq[0]}) is typically ${typical}.`);
        }
      }
    }
    if (genera.length && !narrowed.worked) conflicts.push(`None of the genera apiweb named (${genera.join(', ')}) is among the matches, so the results were not narrowed. Check the culture is pure and the strip's reading.`);
    // 3.0.1: genera the sequence found that Helium has no traits for. Their bench ticks contribute
    // nothing (methodScore returns null for every method), so the ranking rests on the sequence
    // alone, and until now nothing said so.
    const common = useSeq ? lca(hits, lineages) : null;
    const missing = [];
    if (useSeq) {
      const seen = new Set();
      const consider = kept.map((c) => c.genus);
      if (common && common.rank === 'genus' && common.name) consider.push(common.name);
      for (const g of consider) {
        if (!g || seen.has(g) || table.GENERA[g]) continue;
        seen.add(g);
        missing.push(g);
      }
    }
    const top = kept[0], next = kept[1];
    if (top) {
      const margin = next ? top.combined - next.combined : 1;
      top.confidence = top.combined >= 0.85 && margin >= 0.05 && !conflicts.length ? 'High' : top.combined >= 0.65 ? 'Medium' : 'Low';
    }
    return { candidates: kept, all: cands, narrowed, conflicts, missing, lca: common };
  }

  // ---- species (2.7 test 2): BLAST, an API strip's apiweb identification, and the genus typing ----
  // 3.0.1 (item 2): groups 16S cannot separate. A near-full-length 16S gene is identical, or nearly
  // identical, across these, so a species ranking built on it cannot choose between them however
  // confident the numbers look. `by` names what can.
  // REVIEW: this list is deliberately short and needs the department's check before release.
  // A wrong entry here is worse than no entry, because it tells the user to doubt a correct answer.
  const UNRESOLVED_16S = [
    {
      name: 'Escherichia and Shigella',
      genera: ['Escherichia', 'Shigella'],
      by: 'biochemical tests (indole, lysine decarboxylase, motility, lactose) or whole-genome comparison',
    },
    {
      name: 'the Bacillus cereus group',
      species: ['Bacillus cereus', 'Bacillus thuringiensis', 'Bacillus anthracis', 'Bacillus mycoides', 'Bacillus pseudomycoides', 'Bacillus weihenstephanensis', 'Bacillus cytotoxicus', 'Bacillus toyonensis'],
      by: 'the plasmid-borne genes (anthracis), crystal toxin (thuringiensis), or whole-genome comparison',
    },
    {
      name: 'the Streptococcus mitis group',
      species: ['Streptococcus mitis', 'Streptococcus pneumoniae', 'Streptococcus oralis', 'Streptococcus pseudopneumoniae', 'Streptococcus infantis'],
      by: 'optochin, bile solubility and a capsule test, or sodA or rpoB sequencing',
    },
    {
      name: 'the Enterobacter cloacae complex',
      species: ['Enterobacter cloacae', 'Enterobacter asburiae', 'Enterobacter hormaechei', 'Enterobacter kobei', 'Enterobacter ludwigii', 'Enterobacter nimipressuralis', 'Enterobacter roggenkampii'],
      by: 'hsp60 or rpoB sequencing',
    },
  ];
  /**
   * The groups above that the species in contention fall inside.
   *
   * "In contention" means `parts.geno > 0`, which rankSpecies gives a species whose best hit is
   * within SEQ_SPECIES_WINDOW (2% of identity × cover) of the best hit of all. That window is
   * already the band 16S cannot resolve, so every species inside it counts, not only the first.
   * At most the top 8, so a long tail cannot drag an unrelated group in.
   * @param {Array<{species: string, parts: {geno?: number}}>} entries species entries, any order
   * @returns {Array<{name: string, members: string[], by: string, note: string}>} one per group
   */
  function unresolved16S(entries) {
    const list = (entries || []).filter((e) => e && e.species && e.parts && Number(e.parts.geno) > 0)
      .sort((a, b) => (Number(b.parts.geno) || 0) - (Number(a.parts.geno) || 0))
      .slice(0, 8);
    if (list.length < 2) return [];
    const near = [...new Set(list.map((e) => e.species))];
    const out = [];
    for (const g of UNRESOLVED_16S) {
      const inside = g.species ? near.filter((n) => g.species.includes(n)) : near.filter((n) => g.genera.includes(n.split(' ')[0]));
      const distinct = new Set(g.species ? inside : inside.map((n) => n.split(' ')[0]));
      if (inside.length >= 2 && distinct.size >= 2) {
        out.push({
          name: g.name,
          members: inside,
          by: g.by,
          note: `16S cannot separate ${inside.join(' and ')} (${g.name}). The sequence alone cannot decide between them: ${g.by} has to.`,
        });
      }
    }
    return out;
  }
  const SPECIES_WEIGHTS = { geno: 0.6, bio: 0.3, typing: 0.1 };
  const SEQ_SPECIES_WINDOW = 0.02; // a species whose best hit is this far (identity × cover) below the best scores 0
  const binomial = (s) => {
    const m = String(s || '').replace(/[[\]]/g, '').match(/^([A-Z][a-z]+)\s+(?:subsp\.\s+)?([a-z][a-z-]+)/);
    return m && !['sp', 'spp', 'bacterium', 'cf', 'aff'].includes(m[2]) ? `${m[1]} ${m[2]}` : '';
  };
  const speciesOfHit = (h) => binomial(h.sciname) || binomial(h.title);
  // the strain named in a BLAST title ("… strain K-12 16S ribosomal RNA …"), or ''
  function strainOf(h) {
    const m = String(h.title || '').match(/\b(?:strain|str\.)\s+(.+?)(?=\s+(?:16S|23S|5S|chromosome|complete|genome|ribosomal|gene|partial)\b|,|$)/i);
    return m ? m[1].trim().slice(0, 60) : '';
  }
  /** apiweb's answer: up to 3 { name, pid (% ID, 0–100), t (T index 0–1, or null) } with a species name */
  function cleanApiIds(list) {
    return (Array.isArray(list) ? list : []).slice(0, 20).map((x) => {
      const name = String((x && x.name) || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      const pid = Number(x && x.pid), t = x && x.t !== '' && x.t != null ? Number(x.t) : null;
      return { name, pid: Number.isFinite(pid) ? Math.min(100, Math.max(0, pid)) : null, t: Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : null };
    }).filter((x) => binomial(x.name)).slice(0, 3);
  }
  /**
   * Ranks species. `genusRank` is rank()'s result (its candidates carry the genus typing score),
   * `apiIds` apiweb's choices. Returns { species: [{ species, genus, combined, parts, best, strains,
   * api }], conflicts, notes }. BLAST alone rarely separates close species or any strains, so a
   * species list from it only is marked as such.
   */
  function rankSpecies({ search, genusRank, apiIds, methods, weights, narrow }) {
    const w = { ...SPECIES_WEIGHTS, ...(weights || {}) };
    const on = (m) => !!(methods && methods[m]);
    const hits = on('geno') && search && Array.isArray(search.hits) ? search.hits : [];
    const ids = on('bio') ? cleanApiIds(apiIds) : [];
    const seqOf = (h) => (Number(h.identity) || 0) / 100 * ((Number(h.cover) || 0) / 100);
    const by = new Map();
    for (const h of hits) {
      const sp = speciesOfHit(h);
      if (!sp) continue;
      const v = seqOf(h);
      const e = by.get(sp) || { seq: -1, hits: [] };
      e.hits.push(h);
      if (v > e.seq) { e.seq = v; e.best = h; }
      by.set(sp, e);
    }
    for (const x of ids) { const sp = binomial(x.name); if (!by.has(sp)) by.set(sp, { seq: hits.length ? 0 : -1, hits: [] }); }
    const maxSeq = Math.max(0, ...[...by.values()].map((e) => e.seq));
    const typingOf = (genus) => {
      const c = genusRank && genusRank.candidates && genusRank.candidates.find((x) => x.genus === genus);
      if (!c) return null;
      const t = Object.entries(c.parts).filter(([m]) => m !== 'geno');
      if (!t.length) return null;
      return t.reduce((s, [, v]) => s + v, 0) / t.length;
    };
    const list = [...by.entries()].map(([species, e]) => {
      const genus = species.split(' ')[0];
      const parts = {};
      if (hits.length) parts.geno = e.seq < 0 ? 0 : Math.max(0, Math.min(1, 1 - (maxSeq - e.seq) / SEQ_SPECIES_WINDOW));
      if (ids.length) {
        const exact = ids.find((x) => binomial(x.name) === species);
        const sameGenus = ids.find((x) => binomial(x.name).split(' ')[0] === genus);
        parts.bio = exact ? (exact.pid == null ? 0.8 : exact.pid / 100) * (exact.t == null ? 1 : 0.5 + 0.5 * exact.t) : sameGenus ? 0.1 : 0;
      }
      const typ = typingOf(genus);
      if (typ != null) parts.typing = typ;
      let tw = 0, ts = 0;
      for (const [m, v] of Object.entries(parts)) { tw += w[m] || 0; ts += (w[m] || 0) * v; }
      // the strains among this species' hits that are as close as its best one
      const strains = [...new Set(e.hits.filter((h) => seqOf(h) >= e.seq - 0.002).map(strainOf).filter(Boolean))].slice(0, 6);
      const api = ids.find((x) => binomial(x.name) === species) || null;
      return { species, genus, combined: tw ? ts / tw : 0, parts, best: e.best || null, strains, api };
    }).filter((x) => x.combined > 0);
    list.sort((a, b) => b.combined - a.combined || a.species.localeCompare(b.species));
    const only = narrow && on('bio') ? apiGenera(apiIds) : [];
    const inStrip = only.length ? list.filter((x) => only.includes(x.genus)) : [];
    const shown = inStrip.length ? inStrip : list;
    const conflicts = [], notes = [];
    const seqTop = [...by.entries()].filter(([, e]) => e.seq >= 0 && hits.length).sort((a, b) => b[1].seq - a[1].seq)[0];
    if (ids.length && seqTop) {
      const apiTop = binomial(ids[0].name), seqSp = seqTop[0];
      if (apiTop.split(' ')[0] !== seqSp.split(' ')[0]) conflicts.push(`The API strip (apiweb: ${ids[0].name}) and the sequence (best match: ${seqSp}) point to different genera. Check the culture is pure, and the strip's reading.`);
      else if (apiTop !== seqSp) notes.push(`The API strip and the sequence agree on ${seqSp.split(' ')[0]} but not the species (apiweb: ${apiTop}; sequence: ${seqSp}). 16S often cannot tell close species apart; the strip may, and the reverse.`);
    }
    if (seqTop && maxSeq < 0.97) notes.push('The best sequence match is under 97% identity × cover: the species may not be in the database, so treat species names with care.');
    if (hits.length && !ids.length && list.length > 1 && list[1].parts.geno > 0.5) notes.push('From the sequence alone these species are close; an API strip (or other tests) can separate them.');
    // 16S cannot decide inside these groups, whatever the identity numbers say
    const unresolved = hits.length ? unresolved16S(list) : [];
    const top = shown[0], next = shown[1];
    if (top) {
      const margin = next ? top.combined - next.combined : 1;
      // inside an unresolvable group, with no strip to separate them, the sequence cannot be certain
      const capped = unresolved.length > 0 && !ids.length;
      const level = top.combined >= 0.85 && margin >= 0.1 && !conflicts.length ? 'High' : top.combined >= 0.6 && !conflicts.length ? 'Medium' : 'Low';
      top.confidence = capped && level === 'High' ? 'Medium' : level;
    }
    return { species: shown.slice(0, 15), narrowed: { on: only.length > 0, genera: only, removed: list.length - shown.length, worked: shown !== list }, conflicts, notes, unresolved };
  }

  // ---- 3.0.1 test 4: what the four BLAST result views draw (Descriptions, Graphic summary,
  // Alignments, Taxonomy), worked out here so they can be tested without a page ----
  /** NCBI's colour bands for an alignment's bit score: [upper bound, label, colour]. */
  const SCORE_BINS = [[40, '< 40', '#1b1b1f'], [50, '40–50', '#2b4bdb'], [80, '50–80', '#4cc94c'], [200, '80–200', '#c23ac4'], [Infinity, '≥ 200', '#e0302e']];
  const scoreBin = (bits) => SCORE_BINS.findIndex(([top]) => (Number(bits) || 0) < top);
  /**
   * An alignment cut into rows of `width` columns, with the position each row starts and ends
   * at in the query and the subject. Gaps (-) take a column but no position; a strand that runs
   * backwards (from > to) counts down.
   */
  function alignBlocks(a, width = 60) {
    const q = String(a.qseq || ''), h = String(a.hseq || ''), m = String(a.midline || '');
    const qStep = Number(a.qf) <= Number(a.qt) ? 1 : -1, hStep = Number(a.hf) <= Number(a.ht) ? 1 : -1;
    let qp = Number(a.qf) || 1, hp = Number(a.hf) || 1;
    const rows = [];
    for (let i = 0; i < q.length; i += width) {
      const qs = q.slice(i, i + width), hs = h.slice(i, i + width);
      const qn = qs.replace(/-/g, '').length, hn = hs.replace(/-/g, '').length;
      rows.push({
        qFrom: qp, qText: qs, qTo: qn ? qp + qStep * (qn - 1) : qp, mid: m.slice(i, i + width).padEnd(qs.length, ' '),
        hFrom: hp, hText: hs, hTo: hn ? hp + hStep * (hn - 1) : hp,
      });
      qp += qStep * qn; hp += hStep * hn;
    }
    return rows;
  }
  /**
   * The Taxonomy view: a lineage tree of the hits (only the ranks where the hits part ways, as
   * NCBI shows it), and a list by organism. lineages: { taxid: [{ rank, name, taxid }…] } from
   * the top down, ending with the taxon itself; a hit without one is placed by its name alone.
   */
  function taxonomyReport(hits, lineages) {
    const root = { name: 'root', rank: '', taxid: 0, kids: new Map(), hits: [], all: [], count: 0 };
    hits.forEach((h, i) => {
      const lin = lineages && Array.isArray(lineages[String(h.taxid)]) ? lineages[String(h.taxid)] : null;
      const path = lin && lin.length ? lin.filter((t) => t && t.name && t.name !== 'cellular organisms') : [{ name: h.sciname || h.title || 'Unknown', rank: '', taxid: h.taxid || 0 }];
      let node = root;
      root.count++; root.all.push(i);
      for (const t of path) {
        const k = String(t.taxid || t.name);
        if (!node.kids.has(k)) node.kids.set(k, { name: String(t.name), rank: String(t.rank || ''), taxid: Number(t.taxid) || 0, kids: new Map(), hits: [], all: [], count: 0 });
        node = node.kids.get(k);
        node.count++; node.all.push(i);
      }
      node.hits.push(i);
    });
    const best = (n) => Math.max(0, ...n.hits.map((i) => Number(hits[i].bits) || 0));
    const lineage = [];
    // a rank is shown when it is the root, holds hits itself, or is where the hits split
    const walk = (n, depth) => {
      // the best-scoring branch first, as NCBI lists them
      const top = (m) => Math.max(0, ...m.all.map((i) => Number(hits[i].bits) || 0));
      const kids = [...n.kids.values()].sort((a, b) => top(b) - top(a) || b.count - a.count || a.name.localeCompare(b.name));
      const shown = n === root || n.hits.length > 0 || kids.length > 1;
      if (shown) lineage.push({ name: n.name, rank: n.rank, taxid: n.taxid, depth, count: n.count, own: n.hits.length, hits: n.all, score: n.hits.length ? best(n) : null });
      for (const k of kids) walk(k, shown ? depth + 1 : depth);
    };
    walk(root, 0);
    const by = new Map();
    hits.forEach((h, i) => {
      const k = String(h.taxid || h.sciname || h.title);
      if (!by.has(k)) by.set(k, { name: h.sciname || h.title || 'Unknown', taxid: h.taxid || 0, hits: [], score: 0 });
      const o = by.get(k);
      o.hits.push(i); o.score = Math.max(o.score, Number(h.bits) || 0);
    });
    return { lineage, organisms: [...by.values()].sort((a, b) => b.score - a.score || b.hits.length - a.hits.length) };
  }

  const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  function hitsCsv(hits) {
    const head = ['Accession', 'Description', 'Species', 'Taxon id', 'Identity %', 'Query cover %', 'E-value', 'Bit score', 'Total score', 'Query cover (all HSPs) %', 'Subject length'];
    return [head, ...hits.map((h) => [h.accession, h.title, h.sciname, h.taxid, h.identity, h.cover, h.evalue, h.bits, h.totalBits ?? '', h.coverAll ?? '', h.hitLen ?? ''])].map((r) => r.map(csvCell).join(',')).join('\r\n');
  }

  const api = { cleanSeq, parseFasta, fromParsed, MAX_RECORDS, genusOf, lca, methodScore, rank, hitsCsv, WEIGHTS, NEAR_TOP, MAX_BASES, rankSpecies, cleanApiIds, apiGenera, strainOf, speciesOfHit, SPECIES_WEIGHTS, UNRESOLVED_16S, unresolved16S, qcSequence, findPrimers, revComp, PRIMERS_16S, QC_SHORT, QC_FULL, QC_AMBIG_MAX, nextCheckAt, span, FIRST_CHECK_MAX_S, SCORE_BINS, scoreBin, alignBlocks, taxonomyReport };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SeqId = api;
})(typeof window !== 'undefined' ? window : globalThis);
