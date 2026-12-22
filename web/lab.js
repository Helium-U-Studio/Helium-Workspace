// Lab section (2.7): sequence tools, dilutions and molarity, CFU/mL, and the identification key.
// Pure: no page, no timers, so Node can test it all. Units are spelled as shown in the app.
(function (root) {
  'use strict';
  const MAX_BASES = 2000000; // the sequence toolbox reads at most this many bases

  // ---------- sequences ----------
  const IUPAC = 'ACGTNRYKMSWBDHV';
  const COMP = { A: 'T', T: 'A', G: 'C', C: 'G', N: 'N', R: 'Y', Y: 'R', K: 'M', M: 'K', S: 'S', W: 'W', B: 'V', V: 'B', D: 'H', H: 'D' };
  // 3.0.1 test 4: FASTQ, GenBank, EMBL, alignments, SAM and the rest are read by seqformats.js;
  // the toolbox works on the first sequence of them
  const Formats = root.SeqFormats || (typeof require === 'function' ? require('./seqformats.js') : null);
  // A sequence from text or FASTA: header lines dropped, spaces and numbers ignored, U read as T.
  function clean(raw) {
    let text = String(raw || ''), other = '';
    if (Formats) {
      const p = Formats.parseText(text);
      if (!['fasta', 'pir', 'plain'].includes(p.format) && p.records.length) { text = p.records[0].seq; other = p.records[0].name; }
    }
    const lines = text.split(/\r?\n/);
    const name = other || (lines.find((l) => l.startsWith('>')) || '').slice(1).trim().slice(0, 120);
    const body = lines.filter((l) => !l.startsWith('>') && !l.startsWith(';')).join('').replace(/[\s\d*.~-]+/g, '').toUpperCase();
    const rna = body.includes('U');
    const seq = body.replace(/U/g, 'T');
    const bad = seq.replace(new RegExp(`[${IUPAC}]`, 'g'), '');
    let error = '';
    if (bad) error = `“${bad[0]}” is not a DNA or RNA letter.`;
    else if (seq.length > MAX_BASES) error = `${seq.length.toLocaleString('en-GB')} bases: the toolbox reads at most ${MAX_BASES.toLocaleString('en-GB')}.`;
    return { seq: error ? '' : seq, name, rna, error, length: seq.length };
  }
  const revcomp = (s) => { let o = ''; for (let i = s.length - 1; i >= 0; i--) o += COMP[s[i]] || 'N'; return o; };
  function composition(s) {
    const n = { A: 0, C: 0, G: 0, T: 0, other: 0 };
    for (const ch of s) { if (ch in n && ch !== 'other') n[ch]++; else n.other++; }
    const known = n.A + n.C + n.G + n.T;
    return { ...n, length: s.length, gc: known ? ((n.G + n.C) / known) * 100 : 0 };
  }
  // the standard code (table 1); table 11 (bacteria) has the same codons and more start codons
  const BASES = 'TCAG';
  const AA = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
  const CODE = {};
  for (let i = 0; i < 64; i++) CODE[BASES[i >> 4] + BASES[(i >> 2) & 3] + BASES[i & 3]] = AA[i];
  const STARTS = { 1: ['ATG'], 11: ['ATG', 'GTG', 'TTG', 'CTG', 'ATT', 'ATC', 'ATA'] };
  const codon = (c) => CODE[c] || 'X'; // anything with an ambiguous base reads as X
  function translate(s, frame = 0) {
    let o = '';
    for (let i = frame; i + 3 <= s.length; i += 3) o += codon(s.slice(i, i + 3));
    return o;
  }
  // Open reading frames on both strands: a start codon to the next stop, at least minAa amino
  // acids (the stop not counted). Positions are 1-based on the sequence as given; on the minus
  // strand start > end. Nested starts inside an ORF are not listed again.
  function orfs(s, { minAa = 100, table = 11, limit = 500 } = {}) {
    const starts = new Set(STARTS[table] || STARTS[1]);
    const out = [];
    const scan = (str, strand) => {
      for (let f = 0; f < 3; f++) {
        let open = -1;
        for (let i = f; i + 3 <= str.length; i += 3) {
          const c = str.slice(i, i + 3), aa = codon(c);
          if (open < 0 && starts.has(c)) open = i;
          else if (open >= 0 && aa === '*') {
            const len = (i - open) / 3;
            if (len >= minAa) {
              const prot = 'M' + translate(str.slice(open + 3, i), 0);
              const a = open + 1, b = i + 3;
              out.push(strand === '+' ? { strand, frame: f + 1, start: a, end: b, aa: len, protein: prot } : { strand, frame: -(f + 1), start: str.length - a + 1, end: str.length - b + 1, aa: len, protein: prot });
            }
            open = -1;
          }
        }
      }
    };
    scan(s, '+');
    scan(revcomp(s), '-');
    return out.sort((x, y) => y.aa - x.aa).slice(0, limit);
  }
  // a primer's melting temperature, basic formulas: Wallace below 14 bases, else the GC formula
  function tm(s) {
    const c = composition(s), n = c.A + c.C + c.G + c.T;
    if (!n) return 0;
    return n < 14 ? 2 * (c.A + c.T) + 4 * (c.G + c.C) : 64.9 + (41 * (c.G + c.C - 16.4)) / n;
  }

  // ---------- units ----------
  // concentration: molar family (to mol/L) and mass family (to g/L); volume to L; mass to g
  const CONC = { M: ['mol', 1], mM: ['mol', 1e-3], 'µM': ['mol', 1e-6], nM: ['mol', 1e-9], pM: ['mol', 1e-12], 'g/L': ['mass', 1], 'mg/mL': ['mass', 1], 'µg/mL': ['mass', 1e-3], 'ng/µL': ['mass', 1e-3], 'µg/µL': ['mass', 1], '% (w/v)': ['mass', 10], X: ['x', 1] };
  const VOL = { L: 1, mL: 1e-3, 'µL': 1e-6, nL: 1e-9 };
  const MASS = { kg: 1e3, g: 1, mg: 1e-3, 'µg': 1e-6, ng: 1e-9 };
  const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  // a number for people: up to 4 significant figures, no trailing zeros
  function nice(v) {
    if (!Number.isFinite(v)) return '—';
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e6 || a < 1e-3) {
      // scientific notation the way it is written in the lab: 1.5 × 10⁹
      const [m, e] = v.toExponential(3).split('e');
      const sup = (s) => s.replace(/[-+\d]/g, (ch) => ({ '-': '⁻', '+': '' }[ch] ?? '⁰¹²³⁴⁵⁶⁷⁸⁹'[ch]));
      return `${m.replace(/\.?0+$/, '')} × 10${sup(String(Number(e)))}`;
    }
    return String(Number(v.toPrecision(4)));
  }
  // the best unit to show a value in (value in base units), from a list of [name, factor]
  function bestUnit(base, table, names) {
    const opts = names.map((n) => [n, table[n]]).sort((a, b) => b[1] - a[1]);
    for (const [n, f] of opts) if (Math.abs(base) / f >= 1) return { value: base / f, unit: n };
    const last = opts[opts.length - 1];
    return { value: base / last[1], unit: last[0] };
  }

  // C1V1 = C2V2: give three of { c1, v1, c2, v2 } as { value, unit }; the fourth is solved in its unit.
  function c1v1(q, want) {
    const fam = (x) => (x && CONC[x.unit] ? CONC[x.unit][0] : null);
    const c = (x) => x.value * CONC[x.unit][1], v = (x) => x.value * VOL[x.unit];
    const known = ['c1', 'v1', 'c2', 'v2'].filter((k) => k !== want);
    for (const k of known) if (!q[k] || !ok(q[k].value)) return { error: 'Fill in the other three, as numbers above zero.' };
    for (const k of ['c1', 'c2']) if (q[k] && !CONC[q[k].unit]) return { error: 'Unknown concentration unit.' };
    for (const k of ['v1', 'v2']) if (q[k] && !VOL[q[k].unit]) return { error: 'Unknown volume unit.' };
    if (fam(q.c1) && fam(q.c2) && fam(q.c1) !== fam(q.c2)) return { error: 'Both concentrations must be molar, or both by mass (use Molarity to convert).' };
    const unit = q[want] && q[want].unit;
    let base;
    if (want === 'c1') base = (c(q.c2) * v(q.v2)) / v(q.v1);
    else if (want === 'v1') base = (c(q.c2) * v(q.v2)) / c(q.c1);
    else if (want === 'c2') base = (c(q.c1) * v(q.v1)) / v(q.v2);
    else base = (c(q.c1) * v(q.v1)) / c(q.c2);
    const value = want[0] === 'c' ? base / CONC[unit][1] : base / VOL[unit];
    const res = { value, unit };
    if (want === 'v1' && v(q.v2) < base) res.warning = 'That needs more stock than the final volume: the stock is weaker than the target.';
    if (want === 'v1') res.diluent = { value: (v(q.v2) - base) / VOL[q.v2.unit], unit: q.v2.unit };
    return res;
  }
  // a serial dilution: `steps` tubes, each `factor` times weaker; each tube ends with `vol` before
  // its own transfer out. Transfer = vol / factor into vol − transfer of diluent.
  function serial({ start, factor, steps, vol }) {
    if (!start || !ok(start.value) || !CONC[start.unit]) return { error: 'Give the starting concentration.' };
    if (!ok(factor) || factor <= 1) return { error: 'The dilution factor must be more than 1 (10 for tenfold).' };
    const n = Math.floor(steps);
    if (!(n >= 1 && n <= 24)) return { error: 'Between 1 and 24 tubes.' };
    if (!vol || !ok(vol.value) || !VOL[vol.unit]) return { error: 'Give the volume in each tube.' };
    const transfer = vol.value / factor, diluent = vol.value - transfer;
    const rows = [];
    for (let i = 1; i <= n; i++) rows.push({ tube: i, conc: start.value / factor ** i, unit: start.unit, dilution: factor ** i, transfer, diluent, volUnit: vol.unit });
    return { rows, transfer, diluent };
  }
  // mass = concentration × volume × molar mass. Give three of mass, conc (molar), vol and mw (g/mol).
  function molar(q, want) {
    const need = ['mass', 'conc', 'vol', 'mw'].filter((k) => k !== want);
    for (const k of need) {
      const x = q[k];
      if (k === 'mw' ? !ok(x) : !x || !ok(x.value)) return { error: 'Fill in the other three, as numbers above zero.' };
    }
    const m = (x) => x.value * MASS[x.unit], c = (x) => x.value * CONC[x.unit][1], v = (x) => x.value * VOL[x.unit];
    if (q.conc && CONC[q.conc.unit] && CONC[q.conc.unit][0] !== 'mol') return { error: 'Molarity needs a molar unit (M, mM, µM, nM).' };
    if (want === 'mass') return { ...bestUnit(c(q.conc) * v(q.vol) * q.mw, MASS, ['kg', 'g', 'mg', 'µg', 'ng']) };
    if (want === 'conc') return { ...bestUnit(m(q.mass) / (v(q.vol) * q.mw), Object.fromEntries(['M', 'mM', 'µM', 'nM', 'pM'].map((u) => [u, CONC[u][1]])), ['M', 'mM', 'µM', 'nM', 'pM']) };
    if (want === 'vol') return { ...bestUnit(m(q.mass) / (c(q.conc) * q.mw), VOL, ['L', 'mL', 'µL', 'nL']) };
    return { value: m(q.mass) / (c(q.conc) * v(q.vol)), unit: 'g/mol' };
  }

  // ---------- colonies ----------
  const COUNTABLE = [30, 300]; // the usual countable range on one plate
  // CFU per mL of the original sample, from one plate: colonies ÷ (volume plated in mL × dilution).
  // `dilution` is the plated tube's dilution as a fraction (1e-6 for 10⁻⁶).
  function cfu({ colonies, dilution, volUl }) {
    if (!(Number.isInteger(colonies) && colonies >= 0)) return { error: 'Colonies must be a whole number.' };
    if (!ok(dilution) || dilution > 1) return { error: 'The dilution is a fraction, such as 10⁻⁶.' };
    if (!ok(volUl)) return { error: 'Give the volume plated.' };
    const value = colonies / ((volUl / 1000) * dilution);
    const inRange = colonies >= COUNTABLE[0] && colonies <= COUNTABLE[1];
    return { value, inRange, note: colonies < COUNTABLE[0] ? 'Under 30 colonies: too few to count reliably.' : colonies > COUNTABLE[1] ? 'Over 300 colonies: too many to count reliably.' : '' };
  }
  // the mean CFU/mL over plates, using only plates in the countable range when there are any
  function cfuMean(plates) {
    const rows = plates.map((p) => ({ ...p, r: cfu(p) })).filter((p) => !p.r.error);
    if (!rows.length) return { error: 'No plate has a count yet.' };
    const good = rows.filter((p) => p.r.inRange), use = good.length ? good : rows;
    const value = use.reduce((a, p) => a + p.r.value, 0) / use.length;
    return { value, plates: use.length, allInRange: !!good.length };
  }

  // ---------- identification key ----------
  // A genus-level teaching key from the Gram stain and common bench tests. Each question's `key`
  // and answer values are Sequence ID checklist traits (traits.js), so the answers can be ticked
  // in a Sequence ID run. `next` is a question id or a result.
  const KEY = {
    start: { q: 'Gram stain', key: 'gram', a: [['pos', 'Gram-positive (purple)', 'gpShape'], ['neg', 'Gram-negative (pink)', 'gnShape']] },
    gpShape: { q: 'Cell shape', key: 'shape', a: [['cocci', 'Cocci', 'gpcCat'], ['rods', 'Rods', 'gprSpores']] },
    gpcCat: { q: 'Catalase (bubbles in hydrogen peroxide)', key: 'catalase', a: [['pos', 'Positive', 'gpcCoag'], ['neg', 'Negative', 'gpcLance']] },
    gpcCoag: { q: 'Coagulase', key: 'coagulase', a: [['pos', 'Positive', { genus: 'Staphylococcus', note: 'Coagulase-positive: most likely S. aureus.' }], ['neg', 'Negative', { genus: 'Staphylococcus (coagulase-negative) or Micrococcus', note: 'Micrococcus is a strict aerobe, often yellow, in tetrads.' }]] },
    gpcLance: { q: 'Lancefield group', key: 'lancefield', a: [['A', 'Group A', { genus: 'Streptococcus', note: 'Group A: S. pyogenes (β-haemolytic).' }], ['B', 'Group B', { genus: 'Streptococcus', note: 'Group B: S. agalactiae.' }], ['D', 'Group D', { genus: 'Enterococcus', note: 'Group D: Enterococcus, or the S. bovis group.' }], ['C', 'Group C or G', { genus: 'Streptococcus', note: 'Groups C and G: other β-haemolytic streptococci.' }], ['', 'Not grouped', { genus: 'Streptococcus', note: 'Not groupable: viridans streptococci or S. pneumoniae (α-haemolytic; optochin tells them apart).' }]] },
    gprSpores: { q: 'Spores', key: 'spores', a: [['yes', 'Forms spores', 'gprSporeO2'], ['no', 'No spores', 'gprAcid']] },
    gprSporeO2: { q: 'Oxygen', key: 'oxygen', a: [['aerobe', 'Grows in air', { genus: 'Bacillus' }], ['anaerobe', 'Only without oxygen', { genus: 'Clostridium', note: 'Including Clostridioides.' }]] },
    gprAcid: { q: 'Acid-fast (Ziehl–Neelsen)', key: 'acidfast', a: [['yes', 'Acid-fast', { genus: 'Mycobacterium' }], ['no', 'Not acid-fast', 'gprCat']] },
    gprCat: { q: 'Catalase', key: 'catalase', a: [['pos', 'Positive', 'gprMotile'], ['neg', 'Negative', { genus: 'Lactobacillus', note: 'Or other lactic acid bacteria.' }]] },
    gprMotile: { q: 'Motility', key: 'motile', a: [['yes', 'Motile (tumbling)', { genus: 'Listeria' }], ['no', 'Non-motile', { genus: 'Corynebacterium', note: 'Club-shaped rods in palisades.' }]] },
    gnShape: { q: 'Cell shape', key: 'shape', a: [['rods', 'Rods', 'gnrOx'], ['cocci', 'Cocci (often in pairs)', { genus: 'Neisseria or Moraxella', note: 'Oxidase-positive diplococci.' }], ['coccobacilli', 'Coccobacilli', 'gncbOx'], ['curved', 'Curved rods', 'gncO2'], ['spiral', 'Spiral', { genus: 'Helicobacter or a spirochaete', note: 'Helicobacter is urease-positive.' }]] },
    gnrOx: { q: 'Oxidase', key: 'oxidase', a: [['neg', 'Negative', 'gnrLac'], ['pos', 'Positive', 'gnrPig']] },
    gnrLac: { q: 'Lactose on MacConkey', key: 'lactose', a: [['pos', 'Pink colonies (ferments)', 'gnrLacMot'], ['neg', 'Pale colonies (does not)', 'gnrNlfMot']] },
    gnrLacMot: { q: 'Motility', key: 'motile', a: [['no', 'Non-motile', { genus: 'Klebsiella', note: 'Often mucoid colonies.' }], ['yes', 'Motile', { genus: 'Escherichia, Enterobacter or Citrobacter', note: 'Indole-positive points to E. coli.' }]] },
    gnrNlfMot: { q: 'Motility', key: 'motile', a: [['no', 'Non-motile', { genus: 'Shigella' }], ['yes', 'Motile', { genus: 'Salmonella or Proteus', note: 'Proteus swarms on blood agar and is urease-positive.' }]] },
    gnrPig: { q: 'Colony colour', key: 'pigment', a: [['green', 'Green pigment in the agar', { genus: 'Pseudomonas', note: 'P. aeruginosa: grape-like smell.' }], ['none', 'No pigment', { genus: 'Pseudomonas, Aeromonas or Vibrio', note: 'Vibrio grows on TCBS agar.' }]] },
    gncbOx: { q: 'Oxidase', key: 'oxidase', a: [['neg', 'Negative', { genus: 'Acinetobacter' }], ['pos', 'Positive', { genus: 'Haemophilus, Bordetella or Brucella', note: 'Haemophilus needs X and V factors (chocolate agar).' }]] },
    gncO2: { q: 'Oxygen', key: 'oxygen', a: [['microaerophile', 'Microaerophile', { genus: 'Campylobacter' }], ['facultative', 'Facultative anaerobe', { genus: 'Vibrio' }]] },
  };
  // the path of answers so far: [{ node, value }] -> the next question or the result
  function walk(answers) {
    let node = 'start';
    const path = [];
    for (const ans of answers) {
      const n = KEY[node];
      if (!n) break;
      const opt = n.a.find((o) => o[0] === ans);
      if (!opt) break;
      path.push({ node, key: n.key, value: ans, label: opt[1], q: n.q });
      if (typeof opt[2] === 'string') node = opt[2];
      else return { path, result: opt[2] };
    }
    return { path, next: node, question: KEY[node] };
  }
  // the Sequence ID ticks from the answers (an empty value, such as "Not grouped", ticks nothing)
  const ticks = (path) => Object.fromEntries(path.filter((p) => p.value).map((p) => [p.key, p.value]));

  // ---- API identification strips (2.7 test 2) ----
  // Each strip's tests in strip order as [code, name, positive, negative, reagent]. `profile` lists
  // the scored positions in order; groups of three are worth 1, 2 and 4 and each group's sum is one
  // digit of the numerical profile, which is looked up in bioMérieux's index (apiweb, or the
  // printed Analytical Profile Index): Helium has no copy of that database and does not guess an
  // organism. `null` in `profile` is a position that is never positive (API Staph's 0 control).
  // Sources: the bioMérieux package inserts for API 20 E (07584), API 20 NE, API Staph (07468)
  // and API 20 Strep (07625), and the API 50 CH insert (07945) for its tube list. API Staph's
  // triplets are not printed in its insert; they were worked out from its order with the 0
  // control first, which gives the published S. aureus profile 6736153, and are drawn on screen
  // so they can be checked against the paper result sheet.
  const SUGAR = (code, name) => [code, name, 'yellow', 'blue or blue-green'];
  const T = (code, name, pos, neg, reagent) => (reagent ? [code, name, pos, neg, reagent] : [code, name, pos, neg]);
  const SUGARS_20E = [['GLU', 'D-glucose'], ['MAN', 'D-mannitol'], ['INO', 'Inositol'], ['SOR', 'D-sorbitol'], ['RHA', 'L-rhamnose'], ['SAC', 'D-sucrose'], ['MEL', 'D-melibiose'], ['AMY', 'Amygdalin'], ['ARA', 'L-arabinose']].map(([c, n]) => SUGAR(c, n));
  const STRIPS = {
    api20e: {
      name: 'API 20 E', for: 'Enterobacteriaceae and other Gram-negative rods', gram: 'neg', hours: '18–24 h at 36 °C',
      tests: [
        T('ONPG', 'β-galactosidase (ONPG)', 'yellow', 'colourless'), T('ADH', 'Arginine dihydrolase', 'red / orange', 'yellow'), T('LDC', 'Lysine decarboxylase', 'red / orange', 'yellow'),
        T('ODC', 'Ornithine decarboxylase', 'red / orange', 'yellow'), T('CIT', 'Citrate utilisation', 'blue-green / blue', 'pale green / yellow'), T('H2S', 'H₂S production', 'black deposit', 'colourless / grey'),
        T('URE', 'Urease', 'red / orange', 'yellow'), T('TDA', 'Tryptophan deaminase', 'reddish brown', 'yellow', 'TDA, read at once'), T('IND', 'Indole', 'pink', 'colourless / pale green / yellow', 'JAMES, read at once'),
        T('VP', 'Acetoin (Voges–Proskauer)', 'pink / red', 'colourless', 'VP 1 + VP 2, wait 10 min'), T('GEL', 'Gelatinase', 'black pigment spreads', 'no spread'),
        ...SUGARS_20E.map((x) => (x[0] === 'GLU' ? [...x.slice(0, 3), 'blue / blue-green'] : x)),
        T('OX', 'Oxidase (on a colony, the 21st test)', 'violet', 'colourless'),
      ],
    },
    api20ne: {
      name: 'API 20 NE', for: 'Non-enteric Gram-negative rods (Pseudomonas, Acinetobacter, Aeromonas…)', gram: 'neg', hours: '24 h (and 48 h) at 29 °C',
      tests: [
        T('NO3', 'Nitrate reduction', 'pink / red (or colourless after Zn)', 'colourless (pink after Zn)', 'NIT 1 + NIT 2, 5 min; if negative, Zn, 5 min'), T('TRP', 'Indole', 'pink', 'colourless / pale green / yellow', 'JAMES, read at once'),
        T('GLU', 'Glucose fermentation', 'yellow', 'blue to green'), T('ADH', 'Arginine dihydrolase', 'orange / pink / red', 'yellow'), T('URE', 'Urease', 'orange / pink / red', 'yellow'),
        T('ESC', 'Aesculin hydrolysis', 'grey / brown / black', 'yellow'), T('GEL', 'Gelatin hydrolysis', 'black pigment spreads', 'no spread'), T('PNPG', 'β-galactosidase (PNPG)', 'yellow', 'colourless'),
        ...[['GLUa', 'Assimilation: glucose'], ['ARA', 'Assimilation: arabinose'], ['MNE', 'Assimilation: mannose'], ['MAN', 'Assimilation: mannitol'], ['NAG', 'Assimilation: N-acetylglucosamine'], ['MAL', 'Assimilation: maltose'],
          ['GNT', 'Assimilation: gluconate'], ['CAP', 'Assimilation: caprate'], ['ADI', 'Assimilation: adipate'], ['MLT', 'Assimilation: malate'], ['CIT', 'Assimilation: citrate'], ['PAC', 'Assimilation: phenylacetate']].map(([c, n]) => T(c, n, 'opaque (growth)', 'transparent')),
        T('OX', 'Oxidase (on a colony, the 21st test)', 'violet', 'colourless'),
      ],
    },
    apistaph: {
      name: 'API Staph', for: 'Staphylococcus, Micrococcus and Kocuria', gram: 'pos', hours: '18–24 h at 36 °C',
      tests: [
        T('0', 'Negative control', '(never positive)', 'red'),
        ...[['GLU', 'D-glucose'], ['FRU', 'D-fructose'], ['MNE', 'D-mannose'], ['MAL', 'D-maltose'], ['LAC', 'D-lactose'], ['TRE', 'D-trehalose'], ['MAN', 'D-mannitol'], ['XLT', 'Xylitol'], ['MEL', 'D-melibiose']].map(([c, n]) => T(c, n, 'yellow', 'red (orange next to positives: negative)')),
        T('NIT', 'Nitrate reduction', 'red', 'colourless / light pink', 'NIT 1 + NIT 2, wait 10 min'), T('PAL', 'Alkaline phosphatase', 'violet', 'yellow', 'ZYM A + ZYM B, wait 10 min'), T('VP', 'Acetoin (Voges–Proskauer)', 'violet-pink', 'colourless / light pink', 'VP 1 + VP 2, wait 10 min'),
        ...[['RAF', 'D-raffinose'], ['XYL', 'D-xylose'], ['SAC', 'D-sucrose'], ['MDG', 'Methyl-αD-glucopyranoside'], ['NAG', 'N-acetylglucosamine']].map(([c, n]) => T(c, n, 'yellow', 'red')),
        T('ADH', 'Arginine dihydrolase', 'orange-red', 'yellow'), T('URE', 'Urease', 'red-violet', 'yellow'),
        T('LSTR', 'Lysostaphin resistance (on P agar, the 21st test)', 'no lysis (resistant)', 'lysis (susceptible)'),
      ],
    },
    api20strep: {
      name: 'API 20 Strep', for: 'Streptococci, enterococci and related genera', gram: 'pos', hours: '4 h, then 24 h, at 36 °C',
      tests: [
        T('VP', 'Acetoin (Voges–Proskauer)', 'pink / red', 'colourless (pale pink)', 'VP 1 + VP 2, wait 10 min'), T('HIP', 'Hippurate hydrolysis', 'dark blue / violet', 'colourless / pale blue', 'NIN, wait 10 min'),
        T('ESC', 'Aesculin hydrolysis', 'black / grey-black', 'colourless / pale yellow'),
        ...[['PYRA', 'Pyrrolidonyl arylamidase', 'orange'], ['αGAL', 'α-galactosidase', 'violet'], ['βGUR', 'β-glucuronidase', 'blue'], ['βGAL', 'β-galactosidase', 'violet'], ['PAL', 'Alkaline phosphatase', 'violet'], ['LAP', 'Leucine aminopeptidase', 'orange']]
          .map(([c, n, pos]) => T(c, n, pos, 'colourless', 'ZYM A + ZYM B, wait 10 min')),
        T('ADH', 'Arginine dihydrolase', 'red', 'yellow'),
        ...[['RIB', 'D-ribose'], ['ARA', 'L-arabinose'], ['MAN', 'D-mannitol'], ['SOR', 'D-sorbitol'], ['LAC', 'D-lactose'], ['TRE', 'D-trehalose'], ['INU', 'Inulin'], ['RAF', 'D-raffinose'], ['AMD', 'Starch']].map(([c, n]) => T(c, n, 'orange / yellow (4 h), yellow (24 h)', 'red')),
        T('GLYG', 'Glycogen', 'bright yellow', 'red / orange'),
        T('βHEM', 'β-haemolysis on blood agar (the 21st test)', 'β-haemolytic (clear zone)', 'α or none'),
      ],
    },
    api50ch: {
      name: 'API 50 CH', for: 'Lactobacillus (50 CHL), Bacillus and some Gram-negative rods (50 CHB/E)', gram: '', hours: '24 and 48 h',
      noProfile: true,
      tests: [T('0', 'Control', '(never positive)', 'red / purple'), ...[
        ['GLY', 'Glycerol'], ['ERY', 'Erythritol'], ['DARA', 'D-arabinose'], ['LARA', 'L-arabinose'], ['RIB', 'D-ribose'], ['DXYL', 'D-xylose'], ['LXYL', 'L-xylose'], ['ADO', 'D-adonitol'], ['MDX', 'Methyl-βD-xylopyranoside'],
        ['GAL', 'D-galactose'], ['GLU', 'D-glucose'], ['FRU', 'D-fructose'], ['MNE', 'D-mannose'], ['SBE', 'L-sorbose'], ['RHA', 'L-rhamnose'], ['DUL', 'Dulcitol'], ['INO', 'Inositol'], ['MAN', 'D-mannitol'], ['SOR', 'D-sorbitol'],
        ['MDM', 'Methyl-αD-mannopyranoside'], ['MDG', 'Methyl-αD-glucopyranoside'], ['NAG', 'N-acetylglucosamine'], ['AMY', 'Amygdalin'], ['ARB', 'Arbutin'], ['ESC', 'Aesculin (black)'], ['SAL', 'Salicin'], ['CEL', 'D-cellobiose'], ['MAL', 'D-maltose'],
        ['LAC', 'D-lactose'], ['MEL', 'D-melibiose'], ['SAC', 'D-sucrose'], ['TRE', 'D-trehalose'], ['INU', 'Inulin'], ['MLZ', 'D-melezitose'], ['RAF', 'D-raffinose'], ['AMD', 'Starch'], ['GLYG', 'Glycogen'], ['XLT', 'Xylitol'],
        ['GEN', 'Gentiobiose'], ['TUR', 'D-turanose'], ['LYX', 'D-lyxose'], ['TAG', 'D-tagatose'], ['DFUC', 'D-fucose'], ['LFUC', 'L-fucose'], ['DARL', 'D-arabitol'], ['LARL', 'L-arabitol'], ['GNT', 'Potassium gluconate'], ['2KG', 'Potassium 2-ketogluconate'], ['5KG', 'Potassium 5-ketogluconate'],
      ].map(([c, n]) => T(c, n, c === 'ESC' ? 'black' : 'yellow', c === 'ESC' ? 'no change' : 'red / purple'))],
    },
  };
  // the scored positions in order: every test, the API Staph and 50 CH controls included (they are
  // position 1, always negative; 50 CH has no profile)
  for (const st of Object.values(STRIPS)) st.profile = st.tests.map((t) => (t[0] === '0' ? null : t[0]));
  /** The numerical profile for a strip and its results ({ code: true } for positive), e.g. "5144572". */
  function apiProfile(strip, results) {
    const st = STRIPS[strip];
    if (!st || st.noProfile) return '';
    const r = results && typeof results === 'object' ? results : {};
    let out = '';
    for (let i = 0; i < st.profile.length; i += 3) {
      let d = 0;
      for (let k = 0; k < 3 && i + k < st.profile.length; k++) { const c = st.profile[i + k]; if (c && r[c] === true) d += 1 << k; }
      out += d;
    }
    return out;
  }
  /** The groups of three as drawn on the result sheet: [[{ code, value }]] */
  function apiGroups(strip) {
    const st = STRIPS[strip];
    if (!st) return [];
    const g = [];
    st.tests.forEach((t, i) => { if (i % 3 === 0) g.push([]); g[g.length - 1].push({ code: t[0], value: st.noProfile ? 0 : 1 << (i % 3) }); });
    return g;
  }
  /** Only known codes of that strip, true or false; the never-positive controls are dropped */
  function apiClean(strip, results) {
    const st = STRIPS[strip];
    const out = {};
    if (!st || !results || typeof results !== 'object') return out;
    for (const t of st.tests) if (t[0] !== '0' && typeof results[t[0]] === 'boolean') out[t[0]] = results[t[0]];
    return out;
  }

  const api = { clean, revcomp, composition, translate, orfs, tm, c1v1, serial, molar, cfu, cfuMean, KEY, walk, ticks, nice, CONC, VOL, MASS, COUNTABLE, MAX_BASES, STARTS, STRIPS, apiProfile, apiGroups, apiClean };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LabCalc = api;
})(typeof self !== 'undefined' ? self : this);
