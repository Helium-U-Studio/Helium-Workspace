// Typical traits of common bacterial genera, for the Sequence ID typing checklist.
// Genus-level textbook values: exceptions exist, and "var" means species or strains differ.
// Written for this app (17 Dec 2026) from standard microbiology references.
//
// Sources. Morphology and biochemistry: Bergey's Manual of Systematics of Archaea and Bacteria
// and the Manual of Clinical Microbiology (ASM), which are what the teaching tables repeat.
// Intrinsic resistance: EUCAST's Intrinsic Resistance and Unusual Phenotypes tables and Expected
// Resistant Phenotypes, with CLSI M100 appendix B. Checked again on 20 Dec 2026 (3.0.1 test 5)
// against EUCAST's tables; the corrections made then are listed in CHANGELOG under that version.
// A value is only given where it holds for the genus (about nine species in ten); anything that
// splits the genus is "var" or a note, never a scored value.
// Keys and option values are those of SeqTraits.OPTIONS below.
// Pure data, no page dependencies (loaded by the page and by the Node tests).
(function (root) {
  'use strict';
  // methods and their tick-options; `scored: false` options are kept with the run but no genus
  // data exists for them yet
  const SR = [['S', 'Susceptible'], ['R', 'Resistant']];
  const GI = [['grows', 'Grows (tolerant)'], ['inhibited', 'Inhibited']];
  const OPTIONS = {
    pheno: [
      ['gram', 'Gram stain', [['pos', 'Gram-positive'], ['neg', 'Gram-negative']]],
      ['oxygen', 'Oxygen', [['aerobe', 'Aerobe'], ['facultative', 'Facultative anaerobe'], ['anaerobe', 'Anaerobe'], ['microaerophile', 'Microaerophile']]],
      ['motile', 'Motility', [['yes', 'Motile'], ['no', 'Non-motile']]],
      ['catalase', 'Catalase', [['pos', 'Positive'], ['neg', 'Negative']]],
      ['oxidase', 'Oxidase', [['pos', 'Positive'], ['neg', 'Negative']]],
      ['spores', 'Spores', [['yes', 'Forms spores'], ['no', 'No spores']]],
      ['acidfast', 'Acid-fast', [['yes', 'Acid-fast'], ['no', 'Not acid-fast']]],
      ['lactose', 'Lactose (MacConkey)', [['pos', 'Ferments (pink)'], ['neg', 'Does not ferment']]],
      ['coagulase', 'Coagulase', [['pos', 'Positive'], ['neg', 'Negative']]],
    ],
    morpho: [
      ['shape', 'Cell shape', [['cocci', 'Cocci'], ['rods', 'Rods'], ['coccobacilli', 'Coccobacilli'], ['curved', 'Curved rods'], ['spiral', 'Spiral'], ['filamentous', 'Filamentous / branching']]],
      ['arrangement', 'Arrangement', [['single', 'Single'], ['pairs', 'Pairs'], ['chains', 'Chains'], ['clusters', 'Clusters'], ['tetrads', 'Tetrads'], ['palisades', 'Palisades']]],
      ['pigment', 'Colony colour', [['none', 'White / cream'], ['yellow', 'Yellow'], ['golden', 'Golden'], ['red', 'Red'], ['pink', 'Pink / salmon'], ['green', 'Green (pigment in agar)']]],
      // colony form, elevation and margin, the standard descriptors (2.7 test 5); kept, not scored
      ['colonyForm', 'Colony form', [['punctiform', 'Punctiform'], ['circular', 'Circular'], ['filamentous', 'Filamentous'], ['irregular', 'Irregular'], ['rhizoid', 'Rhizoid'], ['spindle', 'Spindle']], false],
      ['colonyElevation', 'Colony elevation', [['flat', 'Flat'], ['raised', 'Raised'], ['convex', 'Convex'], ['pulvinate', 'Pulvinate'], ['umbonate', 'Umbonate']], false],
      ['colonyEdge', 'Colony margin', [['entire', 'Entire'], ['undulate', 'Undulate'], ['lobate', 'Lobate'], ['erose', 'Erose'], ['filamentous', 'Filamentous'], ['curled', 'Curled']], false],
      ['colonies', 'Colonies', [['single', 'Single colonies'], ['many', 'Many small colonies']], false],
    ],
    sero: [
      ['lancefield', 'Lancefield group', [['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D'], ['F', 'F'], ['G', 'G']]],
    ],
    resisto: [
      // antibiotics: only intrinsic (expected) resistance is scored; see `r` on each genus below
      ['vancomycin', 'Vancomycin', SR, undefined, 'Antibiotics'],
      ['ampicillin', 'Ampicillin', SR, undefined, 'Antibiotics'],
      ['cephalosporins', 'Cephalosporins', SR, undefined, 'Antibiotics'],
      ['carbapenems', 'Carbapenems', SR, undefined, 'Antibiotics'],
      ['aztreonam', 'Aztreonam', SR, undefined, 'Antibiotics'],
      ['colistin', 'Colistin / polymyxin B', SR, undefined, 'Antibiotics'],
      ['gentamicin', 'Gentamicin (aminoglycosides)', SR, undefined, 'Antibiotics'],
      ['kanamycin', 'Kanamycin', SR, undefined, 'Antibiotics'],
      ['clindamycin', 'Clindamycin', SR, undefined, 'Antibiotics'],
      ['linezolid', 'Linezolid', SR, undefined, 'Antibiotics'],
      ['daptomycin', 'Daptomycin', SR, undefined, 'Antibiotics'],
      ['fusidic', 'Fusidic acid', SR, undefined, 'Antibiotics'],
      ['metronidazole', 'Metronidazole', SR, undefined, 'Antibiotics'],
      ['tetracycline', 'Tetracycline', SR, undefined, 'Antibiotics'],
      ['nitrofurantoin', 'Nitrofurantoin', SR, undefined, 'Antibiotics'],
      ['trimethoprim', 'Trimethoprim', SR, undefined, 'Antibiotics'],
      ['fosfomycin', 'Fosfomycin', SR, undefined, 'Antibiotics'],
      // identification discs
      ['bacitracin', 'Bacitracin (0.04 U disc)', SR, undefined, 'Identification discs'],
      ['furazolidone', 'Furazolidone (100 µg disc)', SR, undefined, 'Identification discs'],
      ['lysostaphin', 'Lysostaphin', SR, undefined, 'Identification discs'],
      ['optochin', 'Optochin', SR, false, 'Identification discs'], // species level (S. pneumoniae), kept as a note
      ['novobiocin', 'Novobiocin', SR, false, 'Identification discs'], // species level (S. saprophyticus), kept as a note
      // detergents, dyes and other agents: scored against each genus's usual growth (TOLERANCE)
      ['macconkey', 'Bile salts and crystal violet (MacConkey)', GI, undefined, 'Detergents, bile and dyes'],
      ['bile40', 'Bile 40% (bile aesculin)', GI, undefined, 'Detergents, bile and dyes'],
      ['cetrimide', 'Cetrimide', GI, undefined, 'Detergents, bile and dyes'],
      ['lysozyme', 'Lysozyme', GI, undefined, 'Detergents, bile and dyes'],
      ['sds', 'SDS (sodium dodecyl sulfate)', GI, false, 'Detergents, bile and dyes'],
      ['chlorhexidine', 'Chlorhexidine', GI, false, 'Detergents, bile and dyes'],
      ['triclosan', 'Triclosan', GI, false, 'Detergents, bile and dyes'],
      ['benzalkonium', 'Benzalkonium chloride', GI, false, 'Detergents, bile and dyes'],
    ],
  };
  const METHODS = [
    ['geno', 'Genotyping', 'The sequence: a BLAST search at NCBI (needs internet)'],
    ['pheno', 'Phenotyping', 'Gram stain, oxygen, motility and test results'],
    ['morpho', 'Morphotyping', 'Cell shape and arrangement, colonies'],
    ['sero', 'Serotyping', 'Antigen groups (Lancefield group is scored; other antigens are kept as notes)'],
    ['bio', 'Biotyping', 'An API strip and apiweb’s identification of it (scored, for species), and other biovar notes'],
    ['resisto', 'Resistotyping', 'Susceptibility: only intrinsic resistance counts, and only a little'],
  ];
  // r: intrinsically resistant to these (expected-resistant phenotypes)
  const G = (gram, shape, arrangement, oxygen, motile, catalase, oxidase, more = {}) => ({ gram, shape, arrangement, oxygen, motile, catalase, oxidase, spores: 'no', acidfast: 'no', ...more });
  const GN = { r: ['vancomycin'] }; // Gram-negative outer membrane: vancomycin cannot reach its target
  const GENERA = {
    Staphylococcus: G('pos', ['cocci'], ['clusters'], ['facultative'], 'no', 'pos', 'neg', { coagulase: 'var', pigment: ['none', 'golden'] }),
    Micrococcus: G('pos', ['cocci'], ['tetrads', 'clusters'], ['aerobe'], 'no', 'pos', 'pos', { pigment: ['yellow'], coagulase: 'neg' }),
    Streptococcus: G('pos', ['cocci'], ['chains', 'pairs'], ['facultative'], 'no', 'neg', 'neg', { lancefield: ['A', 'B', 'C', 'D', 'F', 'G'], coagulase: 'neg' }),
    Enterococcus: G('pos', ['cocci'], ['pairs', 'chains'], ['facultative'], 'var', 'neg', 'neg', { lancefield: ['D'], r: ['cephalosporins'] }),
    Bacillus: G('pos', ['rods'], ['chains', 'single'], ['aerobe', 'facultative'], 'var', 'pos', 'var', { spores: 'yes' }),
    Clostridium: G('pos', ['rods'], ['single', 'pairs'], ['anaerobe'], 'var', 'neg', 'neg', { spores: 'yes' }),
    Clostridioides: G('pos', ['rods'], ['single', 'pairs'], ['anaerobe'], 'yes', 'neg', 'neg', { spores: 'yes' }),
    Listeria: G('pos', ['rods', 'coccobacilli'], ['single', 'chains'], ['facultative'], 'yes', 'pos', 'neg', { r: ['cephalosporins'] }),
    Corynebacterium: G('pos', ['rods'], ['palisades', 'pairs'], ['facultative', 'aerobe'], 'no', 'pos', 'neg'),
    Lactobacillus: G('pos', ['rods'], ['chains', 'single'], ['facultative', 'microaerophile'], 'no', 'neg', 'neg', { note: 'Most species are intrinsically vancomycin-resistant (D-Ala-D-Lac cell wall); L. acidophilus and L. delbrueckii are susceptible, so it is not scored for the genus.' }),
    Bifidobacterium: G('pos', ['rods'], ['single', 'pairs'], ['anaerobe'], 'no', 'neg', 'neg'),
    Cutibacterium: G('pos', ['rods'], ['single', 'pairs'], ['anaerobe'], 'no', 'pos', 'neg'),
    Mycobacterium: G('pos', ['rods'], ['single'], ['aerobe'], 'no', 'pos', 'neg', { acidfast: 'yes', pigment: ['none', 'yellow'] }),
    Nocardia: G('pos', ['filamentous'], ['single'], ['aerobe'], 'no', 'pos', 'neg', { acidfast: 'var' }),
    Streptomyces: G('pos', ['filamentous'], ['single'], ['aerobe'], 'no', 'pos', 'var', { spores: 'yes' }),
    Rhodococcus: G('pos', ['coccobacilli', 'rods'], ['single'], ['aerobe'], 'no', 'pos', 'neg', { pigment: ['pink'], acidfast: 'var' }),
    Deinococcus: G('pos', ['cocci'], ['pairs', 'tetrads'], ['aerobe'], 'no', 'pos', 'var', { pigment: ['red', 'pink'] }),
    Escherichia: G('neg', ['rods'], ['single'], ['facultative'], 'yes', 'pos', 'neg', { lactose: 'pos', ...GN }),
    Salmonella: G('neg', ['rods'], ['single'], ['facultative'], 'yes', 'pos', 'neg', { lactose: 'neg', ...GN }),
    Shigella: G('neg', ['rods'], ['single'], ['facultative'], 'no', 'pos', 'neg', { lactose: 'neg', ...GN }),
    Klebsiella: G('neg', ['rods'], ['single'], ['facultative'], 'no', 'pos', 'neg', { lactose: 'pos', r: ['vancomycin', 'ampicillin'] }),
    Enterobacter: G('neg', ['rods'], ['single'], ['facultative'], 'yes', 'pos', 'neg', { lactose: 'pos', r: ['vancomycin', 'ampicillin'] }),
    Citrobacter: G('neg', ['rods'], ['single'], ['facultative'], 'yes', 'pos', 'neg', { lactose: 'var', r: ['vancomycin', 'ampicillin'] }), // AmpC: C. freundii and C. koseri
    Proteus: G('neg', ['rods'], ['single'], ['facultative'], 'yes', 'pos', 'neg', { lactose: 'neg', r: ['vancomycin', 'colistin'] }),
    Serratia: G('neg', ['rods'], ['single'], ['facultative'], 'yes', 'pos', 'neg', { lactose: 'neg', pigment: ['none', 'red'], r: ['vancomycin', 'ampicillin', 'colistin'] }),
    Yersinia: G('neg', ['rods', 'coccobacilli'], ['single'], ['facultative'], 'var', 'pos', 'neg', { lactose: 'neg', ...GN }),
    Pseudomonas: G('neg', ['rods'], ['single'], ['aerobe'], 'yes', 'pos', 'pos', { lactose: 'neg', pigment: ['none', 'green'], r: ['vancomycin', 'ampicillin'] }),
    Acinetobacter: G('neg', ['coccobacilli'], ['pairs', 'single'], ['aerobe'], 'no', 'pos', 'neg', { lactose: 'neg', r: ['vancomycin', 'ampicillin'] }),
    Stenotrophomonas: G('neg', ['rods'], ['single'], ['aerobe'], 'yes', 'pos', 'neg', { lactose: 'neg', pigment: ['none', 'yellow'], r: ['vancomycin', 'ampicillin', 'carbapenems'] }),
    Burkholderia: G('neg', ['rods'], ['single'], ['aerobe'], 'var', 'pos', 'var', { r: ['vancomycin', 'colistin'] }),
    Vibrio: G('neg', ['curved'], ['single'], ['facultative'], 'yes', 'pos', 'pos', GN),
    Aeromonas: G('neg', ['rods'], ['single'], ['facultative'], 'yes', 'pos', 'pos', { r: ['vancomycin', 'ampicillin'] }),
    Campylobacter: G('neg', ['curved', 'spiral'], ['single'], ['microaerophile'], 'yes', 'pos', 'pos', GN),
    Helicobacter: G('neg', ['curved', 'spiral'], ['single'], ['microaerophile'], 'yes', 'pos', 'pos', GN),
    Haemophilus: G('neg', ['coccobacilli'], ['single'], ['facultative'], 'no', 'var', 'var', GN),
    Neisseria: G('neg', ['cocci'], ['pairs'], ['aerobe'], 'no', 'pos', 'pos', GN),
    Moraxella: G('neg', ['coccobacilli', 'cocci'], ['pairs'], ['aerobe'], 'no', 'pos', 'pos', GN),
    Bordetella: G('neg', ['coccobacilli'], ['single'], ['aerobe'], 'var', 'pos', 'var', GN),
    Legionella: G('neg', ['rods'], ['single'], ['aerobe'], 'yes', 'pos', 'var', GN),
    Brucella: G('neg', ['coccobacilli'], ['single'], ['aerobe'], 'no', 'pos', 'pos', GN),
    Bacteroides: G('neg', ['rods'], ['single'], ['anaerobe'], 'no', 'var', 'neg', GN),
  };
  // Intrinsic (expected) resistance, from EUCAST's Expected Resistant Phenotypes and CLSI M100
  // appendix B, added by rule so every genus of a group gets the same: Gram-positives to
  // polymyxins and aztreonam; Gram-negatives to vancomycin and daptomycin; Enterobacterales and the
  // non-fermenters to clindamycin, linezolid and fusidic acid; aerobes and facultative anaerobes to
  // metronidazole; anaerobes to aminoglycosides. Genus-specific ones are in EXTRA.
  const ENTERO = ['Escherichia', 'Salmonella', 'Shigella', 'Klebsiella', 'Enterobacter', 'Citrobacter', 'Proteus', 'Serratia', 'Yersinia'];
  const NONFERM = ['Pseudomonas', 'Acinetobacter', 'Stenotrophomonas', 'Burkholderia'];
  const EXTRA = {
    Staphylococcus: ['bacitracin'], // 0.04 U disc: staphylococci resistant, micrococci susceptible
    Micrococcus: ['furazolidone', 'lysostaphin'],
    Streptococcus: ['gentamicin', 'fusidic'], // low-level aminoglycoside resistance; fusidic acid (EUCAST)
    Enterococcus: ['gentamicin', 'clindamycin', 'fusidic'], // EUCAST: cephalosporins, low-level aminoglycosides, clindamycin, fusidic acid
    Cutibacterium: ['metronidazole'],
    Neisseria: ['colistin'],
    Brucella: ['colistin'],
    Bacteroides: ['kanamycin', 'colistin'],
    Proteus: ['tetracycline', 'nitrofurantoin'],
    Serratia: ['nitrofurantoin'],
    Pseudomonas: ['kanamycin', 'nitrofurantoin', 'trimethoprim'],
    Acinetobacter: ['aztreonam', 'trimethoprim', 'fosfomycin'],
    Stenotrophomonas: ['gentamicin', 'kanamycin'],
    Burkholderia: ['gentamicin', 'kanamycin'],
  };
  for (const [name, g] of Object.entries(GENERA)) {
    const r = new Set(g.r || []);
    if (g.gram === 'pos') { r.add('colistin'); r.add('aztreonam'); }
    if (g.gram === 'neg') { r.add('vancomycin'); r.add('daptomycin'); }
    if (ENTERO.includes(name) || NONFERM.includes(name)) { r.add('clindamycin'); r.add('linezolid'); r.add('fusidic'); }
    if (g.oxygen.every((o) => o === 'aerobe' || o === 'facultative')) r.add('metronidazole');
    if (g.oxygen.every((o) => o === 'anaerobe')) { r.add('gentamicin'); r.add('kanamycin'); }
    for (const k of EXTRA[name] || []) r.add(k);
    g.r = [...r];
  }
  // detergents and other agents: the genus's usual growth. Genera left out have no value (neutral).
  const TOLERANCE = {
    macconkey: { grows: [...ENTERO, ...NONFERM, 'Vibrio', 'Aeromonas'], inhibited: ['Staphylococcus', 'Micrococcus', 'Streptococcus', 'Neisseria', 'Haemophilus', 'Campylobacter', 'Helicobacter', 'Legionella', 'Brucella'], var: ['Enterococcus', 'Bordetella', 'Moraxella'] },
    bile40: { grows: ['Enterococcus', 'Listeria', ...ENTERO], var: ['Streptococcus'] },
    cetrimide: { grows: ['Pseudomonas'], inhibited: ENTERO },
    lysozyme: { grows: ['Nocardia', 'Staphylococcus'], inhibited: ['Streptomyces', 'Micrococcus'] },
  };
  for (const [key, by] of Object.entries(TOLERANCE)) {
    for (const [v, list] of Object.entries(by)) for (const name of list) if (GENERA[name]) GENERA[name][key] = v;
  }
  const TOLERANCE_KEYS = Object.keys(TOLERANCE);

  // ---- 3.0.1 (item 7): the table can be extended and shared ----
  // The 41 genera above are a teaching-lab subset. Rather than grow them from published reaction
  // tables, whose licensing is unresolved, the user adds what they are entitled to use. Their entries
  // live in settings.prefs.traitTable and are merged over these at read time; a built-in genus can
  // be overridden but never deleted, and a reset brings it back.
  const BUILT_IN = GENERA;
  const TABLE_VERSION = 1;
  const MAX_USER_GENERA = 500;
  /**
   * The antibiotic keys `r` may name (the resisto options that are not tolerances). An entry never
   * holds these as keys of its own: intrinsic resistance is the list in `r`, which is what
   * methodScore reads, so `vancomycin: 'R'` on an entry would do nothing and is dropped.
   */
  const RESISTANCE_KEYS = (OPTIONS.resisto || []).filter(([key, , , scored]) => scored !== false && !TOLERANCE_KEYS.includes(key)).map(([key]) => key);
  /** Keys an entry may hold, each with the values allowed for it: the scored ticks and tolerances. */
  const TRAIT_KEYS = (() => {
    const keys = new Map();
    for (const opts of Object.values(OPTIONS)) {
      for (const [key, , choices, scored] of opts) {
        if (scored === false || TOLERANCE_KEYS.includes(key) || RESISTANCE_KEYS.includes(key)) continue;
        keys.set(key, choices.map((c) => c[0]));
      }
    }
    for (const key of TOLERANCE_KEYS) keys.set(key, ['grows', 'inhibited']);
    return keys;
  })();
  const GENUS_NAME_RE = /^[A-Z][a-z]{2,29}$/; // a genus name as BLAST reports it

  /**
   * One genus entry, cleaned. Unknown keys and values are dropped, never guessed: imported files
   * are untrusted. A key may hold one allowed value, an array of them, or the string 'var'.
   * @param {object} raw
   * @returns {object} the entry; `{}` when nothing in it was usable
   */
  function cleanEntry(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [key, allowed] of TRAIT_KEYS) {
      const v = raw[key];
      if (v === undefined || v === null) continue;
      if (v === 'var') { out[key] = 'var'; continue; }
      if (Array.isArray(v)) {
        const kept = [...new Set(v.filter((x) => allowed.includes(x)))];
        if (kept.length) out[key] = kept;
        continue;
      }
      if (allowed.includes(v)) out[key] = v;
    }
    if (Array.isArray(raw.r)) {
      const r = [...new Set(raw.r.filter((x) => RESISTANCE_KEYS.includes(x)))];
      if (r.length) out.r = r;
    }
    if (typeof raw.note === 'string' && raw.note.trim()) out.note = raw.note.trim().slice(0, 200);
    return out;
  }
  /**
   * The user's table, cleaned. Keeps only well-formed genus names.
   *
   * A genus with no traits yet is kept, because the editor adds a genus first and fills it in
   * afterwards, and a genus the user put in the table is in the table. Import passes dropEmpty, so
   * an entry whose every value was unusable does not arrive from a file as an empty one.
   * @param {object} raw what settings.traitTable holds, or an imported file
   * @param {{dropEmpty?: boolean}} [opts]
   * @returns {{version: number, genera: Object<string, object>}}
   */
  function cleanTable(raw, opts) {
    const genera = {};
    const src = raw && typeof raw === 'object' && raw.genera && typeof raw.genera === 'object' ? raw.genera : {};
    for (const name of Object.keys(src)) {
      if (Object.keys(genera).length >= MAX_USER_GENERA) break;
      if (!GENUS_NAME_RE.test(name)) continue;
      const entry = cleanEntry(src[name]);
      if (opts && opts.dropEmpty && !Object.keys(entry).length) continue;
      genera[name] = entry;
    }
    return { version: TABLE_VERSION, genera };
  }
  /** The built-in genera with the user's merged over them. A user entry replaces a built-in whole. */
  function mergedGenera(user) {
    const t = cleanTable(user);
    return { ...BUILT_IN, ...t.genera };
  }
  /**
   * The table rank() and methodScore() read, with the user's entries merged in.
   * @param {object} [user] settings.prefs.traitTable
   */
  function tableWith(user) {
    return { OPTIONS, METHODS, GENERA: mergedGenera(user), TOLERANCE_KEYS, BUILT_IN, TRAIT_KEYS, RESISTANCE_KEYS };
  }
  /** Where a genus in the merged table came from. */
  function originOf(name, user) {
    const mine = cleanTable(user).genera[name];
    if (mine && BUILT_IN[name]) return 'overridden';
    if (mine) return 'added';
    return BUILT_IN[name] ? 'built-in' : 'unknown';
  }

  const api = { OPTIONS, METHODS, GENERA, TOLERANCE_KEYS,
    BUILT_IN, TABLE_VERSION, MAX_USER_GENERA, TRAIT_KEYS, RESISTANCE_KEYS, GENUS_NAME_RE,
    cleanEntry, cleanTable, mergedGenera, tableWith, originOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SeqTraits = api;
})(typeof window !== 'undefined' ? window : globalThis);
