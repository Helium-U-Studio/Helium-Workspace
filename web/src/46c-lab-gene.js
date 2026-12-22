  // ---------- Gene forensics (3.0.1 test 5) ----------
  // A section of molecular tools over one sequence: a map of its restriction sites and reading
  // frames (linear or as a plasmid), a virtual digest, primer design, CRISPR guides, pairwise
  // alignment, and STR profile comparison for the forensic side.
  //
  // All of the arithmetic is in web/genetools.js, which is pure and tested against Biopython; this
  // file only draws it. Nothing here goes near the network, so the whole section works offline.
  //
  // The sequence being worked on is held in geneUI for the session only. It is deliberately not
  // saved: a sequence is usually a file in the Library or a run in Sequence ID, and keeping a
  // second copy in the settings would be a copy nobody asked for and a schema change to migrate.
  // el() takes text, not children, so a row of controls needs its own little helper
  const geneRow = (...kids) => { const d = el('div', 'lab-row'); d.append(...kids.filter(Boolean)); return d; };
  /** Round ruler marks across a span: at most `want` of them, on a 1/2/5 x 10^n step. */
  function geneTicks(n, want = 6) {
    if (!(n > 0)) return [0];
    const raw = n / Math.max(1, want);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((x) => x >= raw) || mag * 10;
    const out = [];
    for (let t = 0; t <= n; t += step) out.push(t);
    if (out[out.length - 1] !== n) out.push(n);
    return out;
  }
  const GENE_MAX = 500000; // bases: above this the map and the digest are too slow to be useful
  const GENE_DEFAULT_ENZYMES = ['EcoRI', 'BamHI', 'HindIII', 'XhoI', 'SalI', 'NotI', 'XbaI', 'PstI', 'KpnI', 'SacI', 'NcoI', 'NdeI', 'BglII', 'EcoRV', 'SmaI', 'PvuII'];
  const geneUI = {
    seq: '', name: '', circular: false, enzymes: GENE_DEFAULT_ENZYMES.slice(), onlyCutters: 0,
    guide: 'SpCas9', primerFrom: '', primerTo: '', paint: 0,
    alignA: '', alignB: '', alignLocal: false,
    strA: '', strB: '', strFreqs: '', strTheta: 0.01,
  };

  /** The sequence box every tool in this section shares, with its file opener and a tidy summary. */
  function geneSeqCard(onChange) {
    const input = el('textarea', 'input lab-seq-in');
    input.placeholder = 'Paste DNA, or FASTA (>name on the first line), or open a file';
    input.spellcheck = false;
    input.value = geneUI.seq;
    input.setAttribute('aria-label', 'Sequence');
    const file = el('input'); file.type = 'file'; file.hidden = true;
    file.accept = SeqFormats.EXTENSIONS.map((x) => '.' + x).join(',');
    const open = el('button', 'btn', 'Open file…');
    open.title = 'FASTA, FASTQ, GenBank, EMBL, alignments, SAM, AB1/SCF traces, SnapGene, .gz';
    open.onclick = () => file.click();
    const load = async (f) => {
      if (f.size > LAB_FILE_MAX) return toast('That file is over 20 MB.');
      try {
        const p = await seqReadFile(f);
        const first = p.records[0];
        if (!first) return toast(p.note || 'No sequence was found in that file.');
        geneUI.seq = first.seq;
        geneUI.name = first.name || f.name;
        input.value = geneUI.seq;
        if (p.total > 1) toast(`Read the first of ${p.total.toLocaleString('en-GB')} sequences in that ${p.formatName} file.`);
        onChange();
      } catch (e) { toast('Could not read that file: ' + (e.message || e)); }
    };
    file.onchange = async () => { const f = file.files && file.files[0]; file.value = ''; if (f) await load(f); };
    input.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    input.addEventListener('drop', (e) => {
      const f = e.dataTransfer && e.dataTransfer.files[0];
      if (!f) return;
      e.preventDefault();
      load(f);
      dropToLibrary([...e.dataTransfer.files], { quiet: true });
    });
    let timer = 0;
    input.oninput = () => {
      geneUI.seq = input.value;
      clearTimeout(timer);
      timer = setTimeout(() => { timer = 0; if (input.isConnected) onChange(); }, 250);
    };
    const circ = el('input'); circ.type = 'checkbox'; circ.checked = geneUI.circular;
    circ.onchange = () => { geneUI.circular = circ.checked; onChange(); };
    const circLabel = el('label', 'lab-f');
    circLabel.append(circ, el('span', 'lab-l', 'Circular (a plasmid)'));
    circLabel.title = 'A circular sequence is searched across its join, and a digest wraps round it';
    const row = geneRow(open, file, circLabel);
    // whatever is in Sequence ID is usually the sequence you want here too
    const runs = seqRuns();
    if (runs.length) {
      const take = el('button', 'btn ghost', 'Take from Sequence ID');
      take.title = `Use the sequence from "${runs[0].name}"`;
      take.onclick = () => { geneUI.seq = runs[0].seq; geneUI.name = runs[0].seqName || runs[0].name; input.value = geneUI.seq; onChange(); };
      row.append(take);
    }
    return card('Sequence', input, row);
  }

  /** The cleaned sequence, or null with the reason shown in its place. */
  function geneSeq(out) {
    const c = LabCalc.clean(geneUI.seq);
    if (!geneUI.seq.trim()) { out.append(el('p', 'set-hint', 'Paste or open a sequence to start. Everything here runs on this computer; nothing is sent anywhere.')); return null; }
    if (c.error) { out.append(el('p', 'lab-err', c.error)); return null; }
    if (c.seq.length > GENE_MAX) { out.append(el('p', 'lab-err', `That is ${c.seq.length.toLocaleString('en-GB')} bases. These tools take up to ${GENE_MAX.toLocaleString('en-GB')}.`)); return null; }
    if (c.name) geneUI.name = c.name;
    return c;
  }

  /** A row of numbers above a pane: length, GC, topology. */
  function geneStats(c, extra = []) {
    const sum = el('div', 'lab-stats');
    const stat = (k, v) => { const d = el('div', 'lab-stat'); d.append(el('span', 'lab-l', k), el('b', null, v)); sum.append(d); };
    if (geneUI.name) stat('Name', geneUI.name);
    stat('Length', `${c.seq.length.toLocaleString('en-GB')} bp`);
    stat('GC', `${LabCalc.composition(c.seq).gc.toFixed(1)}%`);
    stat('Shape', geneUI.circular ? 'Circular' : 'Linear');
    for (const [k, v] of extra) stat(k, v);
    return sum;
  }

  // ---------- 1. the map ----------
  const GENE_SVG = 'http://www.w3.org/2000/svg';
  const svg = (name, attrs = {}) => { const n = document.createElementNS(GENE_SVG, name); for (const k in attrs) n.setAttribute(k, String(attrs[k])); return n; };

  /**
   * The sequence drawn: a line (or a ring, for a plasmid) with every cut site ticked and labelled,
   * and the open reading frames as arrows underneath. Labels are left out where they would land on
   * top of each other, and the count of the hidden ones is said in the caption, so the picture is
   * never quietly wrong about how many sites there are.
   */
  function geneMapSvg(c, cuts, orfs) {
    const n = c.seq.length;
    const W = 920, labels = [];
    if (geneUI.circular) {
      const H = 520, cx = W / 2, cy = H / 2 + 8, r = 170;
      const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'gene-map', role: 'img' });
      const title = svg('title', {});
      title.textContent = `Map of ${geneUI.name || 'the sequence'}: ${n} bp, circular, ${cuts.length} cut sites`;
      s.append(title);
      const at = (pos, rad) => { const a = (pos / n) * 2 * Math.PI - Math.PI / 2; return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)]; };
      s.append(svg('circle', { cx, cy, r, class: 'gene-ring' }));
      const text = (x, y, cls, str, anchor = 'middle', baseline = null) => {
        const t = svg('text', { x, y, class: cls, 'text-anchor': anchor });
        if (baseline) t.setAttribute('dominant-baseline', baseline);
        t.textContent = str;
        s.append(t);
        return t;
      };
      text(cx, cy - 4, 'gene-ring-name', geneUI.name || 'Sequence');
      text(cx, cy + 18, 'gene-ring-len', `${n.toLocaleString('en-GB')} bp`);
      // ORFs as arcs inside the ring
      for (const o of orfs.slice(0, 40)) {
        const a0 = Math.min(o.start, o.end) - 1, a1 = Math.max(o.start, o.end);
        const [x0, y0] = at(a0, r - 16), [x1, y1] = at(a1, r - 16);
        const big = (a1 - a0) / n > 0.5 ? 1 : 0;
        const sweep = 1;
        s.append(svg('path', { d: `M ${x0} ${y0} A ${r - 16} ${r - 16} 0 ${big} ${sweep} ${x1} ${y1}`, class: 'gene-orf-arc' }));
      }
      // ticks and labels, dropped where they would collide
      let shown = 0, lastDeg = -999;
      for (const cut of cuts) {
        const deg = (cut.at / n) * 360;
        const [x0, y0] = at(cut.at, r), [x1, y1] = at(cut.at, r + 10);
        s.append(svg('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: 'gene-tick' }));
        if (deg - lastDeg < 9 && shown) { labels.push(cut.enzyme); continue; }
        lastDeg = deg;
        shown++;
        const [tx, ty] = at(cut.at, r + 26);
        text(tx, ty, 'gene-label', `${cut.enzyme} ${cut.at}`, tx < cx - 6 ? 'end' : tx > cx + 6 ? 'start' : 'middle', ty < cy ? 'auto' : 'hanging');
      }
      return { node: s, hidden: labels.length };
    }
    // linear
    const H = 190, x0 = 60, x1 = W - 60, y = 92;
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'gene-map', role: 'img' });
    const title = svg('title', {});
    title.textContent = `Map of ${geneUI.name || 'the sequence'}: ${n} bp, linear, ${cuts.length} cut sites`;
    s.append(title);
    const X = (pos) => x0 + ((x1 - x0) * pos) / n;
    const text = (x, y, cls, str) => { const t = svg('text', { x, y, class: cls, 'text-anchor': 'middle' }); t.textContent = str; s.append(t); return t; };
    s.append(svg('line', { x1: x0, y1: y, x2: x1, y2: y, class: 'gene-ring' }));
    // a ruler every round number
    for (const t of geneTicks(n)) {
      s.append(svg('line', { x1: X(t), y1: y + 6, x2: X(t), y2: y + 12, class: 'gene-rule' }));
      text(X(t), y + 26, 'gene-rule-t', t.toLocaleString('en-GB'));
    }
    for (const o of orfs.slice(0, 40)) {
      const a = X(Math.min(o.start, o.end) - 1), b = X(Math.max(o.start, o.end));
      const row = o.strand === '+' ? y + 36 : y + 50;
      s.append(svg('rect', { x: Math.min(a, b), y: row, width: Math.max(2, Math.abs(b - a)), height: 8, rx: 3, class: 'gene-orf' }));
    }
    let lastX = -999, shown = 0;
    for (const cut of cuts) {
      const x = X(cut.at);
      s.append(svg('line', { x1: x, y1: y - 10, x2: x, y2: y, class: 'gene-tick' }));
      if (x - lastX < 56 && shown) { labels.push(cut.enzyme); continue; }
      lastX = x; shown++;
      text(x, y - 16, 'gene-label', cut.enzyme);
      text(x, y - 28, 'gene-label-pos', String(cut.at));
    }
    return { node: s, hidden: labels.length };
  }

  function labGeneMap() {
    const out = el('div', 'lab-seq-out');
    out.setAttribute('aria-live', 'polite');
    const paint = () => {
      out.replaceChildren();
      const c = geneSeq(out);
      if (!c) return;
      const chosen = geneUI.enzymes.filter((e) => GeneTools.ENZYMES[e]);
      const cuts = GeneTools.sites(c.seq, { enzymes: chosen, circular: geneUI.circular });
      const orfs = LabCalc.orfs(c.seq, { minAa: 100, table: 11, limit: 60 });
      out.append(geneStats(c, [['Cut sites', String(cuts.length)], ['ORFs over 100 aa', String(orfs.length)]]));
      // the picture
      const pic = card(geneUI.circular ? 'Plasmid map' : 'Sequence map');
      const drawn = geneMapSvg(c, cuts, orfs);
      pic.append(drawn.node);
      const capt = [];
      if (drawn.hidden) capt.push(`${drawn.hidden} label${drawn.hidden === 1 ? '' : 's'} left off where they would overlap — every site is in the table below.`);
      capt.push(geneUI.circular ? 'Arcs inside the ring are open reading frames over 100 amino acids.' : 'Bars under the line are open reading frames over 100 amino acids: forward above, reverse below.');
      pic.append(el('p', 'set-hint', capt.join(' ')));
      out.append(pic);
      // which enzymes
      const pick = card('Enzymes');
      const grid = el('div', 'gene-enz');
      for (const name of Object.keys(GeneTools.ENZYMES)) {
        const on = geneUI.enzymes.includes(name);
        const b = el('button', 'seq-chip' + (on ? ' on' : ''), name);
        b.type = 'button';
        b.title = `${GeneTools.ENZYMES[name][0]} — ${on ? 'click to leave it out' : 'click to include it'}`;
        b.setAttribute('aria-pressed', String(on));
        b.onclick = () => { geneUI.enzymes = on ? geneUI.enzymes.filter((x) => x !== name) : [...geneUI.enzymes, name]; paint(); };
        grid.append(b);
      }
      const all = el('button', 'btn ghost', 'All'); all.onclick = () => { geneUI.enzymes = Object.keys(GeneTools.ENZYMES); paint(); };
      const none = el('button', 'btn ghost', 'None'); none.onclick = () => { geneUI.enzymes = []; paint(); };
      const common = el('button', 'btn ghost', 'Common ones'); common.onclick = () => { geneUI.enzymes = GENE_DEFAULT_ENZYMES.slice(); paint(); };
      const once = el('button', 'btn ghost', 'Only those that cut once');
      once.title = 'The enzymes with exactly one site: the ones you can clone into';
      once.onclick = () => { geneUI.enzymes = GeneTools.cutters(c.seq, 1, { circular: geneUI.circular }); paint(); if (!geneUI.enzymes.length) toast('No enzyme in the set cuts this sequence exactly once.'); };
      const picks = geneRow(common, all, none, once);
      pick.append(picks, grid);
      out.append(pick);
      // single cutters and non-cutters, the two lists you actually clone with
      const single = GeneTools.cutters(c.seq, 1, { circular: geneUI.circular });
      const nocut = GeneTools.nonCutters(c.seq, { circular: geneUI.circular });
      const choose = card('For cloning');
      const listOf = (title, names, tip) => {
        const d = el('div', 'gene-list');
        d.append(el('h4', 'gene-h4', `${title} (${names.length})`));
        d.append(el('p', 'set-hint', tip));
        d.append(el('p', 'gene-names', names.length ? names.join(', ') : 'None in the whole built-in set.'));
        return d;
      };
      choose.append(listOf('Cuts exactly once', single, 'Linearises the sequence in one place: what you open a plasmid with.'));
      choose.append(listOf('Does not cut at all', nocut, 'Safe to put in a primer tail or a fragment you are inserting.'));
      out.append(choose);
      // every site, in a table
      const tbl = card(`Cut sites (${cuts.length})`);
      if (!cuts.length) tbl.append(el('p', 'set-hint', chosen.length ? 'None of the chosen enzymes cuts this sequence.' : 'No enzymes are chosen.'));
      else {
        const t = el('table', 'lab-table');
        const hr = el('tr'); for (const h of ['Enzyme', 'Site', 'Strand', 'Cuts after', '']) hr.append(el('th', null, h));
        t.append(hr);
        for (const cut of cuts.slice(0, 500)) {
          const tr = el('tr');
          const cp = el('button', 'btn ghost wg-mini', 'Copy around it');
          cp.title = '50 bases either side of the cut';
          cp.onclick = () => {
            const a = Math.max(0, cut.at - 50), b = Math.min(c.seq.length, cut.at + 50);
            labCopy(c.seq.slice(a, b), `Bases ${a + 1}–${b} copied.`);
          };
          const acts = el('td', 'lab-acts'); acts.append(cp);
          tr.append(el('td', null, cut.enzyme), el('td', 'gene-site', cut.site), el('td', null, cut.strand), el('td', null, cut.at.toLocaleString('en-GB')), acts);
          t.append(tr);
        }
        tbl.append(t);
        if (cuts.length > 500) tbl.append(el('p', 'set-hint', `The first 500 of ${cuts.length.toLocaleString('en-GB')} are listed.`));
      }
      out.append(tbl);
      // the digest, as a gel reads it
      const d = GeneTools.digest(c.seq, { enzymes: chosen, circular: geneUI.circular });
      const gel = card(`Digest: ${d.fragments.length} fragment${d.fragments.length === 1 ? '' : 's'}`);
      if (!d.fragments.length) gel.append(el('p', 'set-hint', 'A circular sequence with no cut stays whole, so there is nothing to run.'));
      else {
        const biggest = d.fragments[0].length;
        const bars = el('div', 'gene-gel');
        for (const f of d.fragments.slice(0, 60)) {
          const rowEl = el('div', 'gene-band-row');
          const bar = el('div', 'gene-band');
          bar.style.width = `${Math.max(2, (f.length / biggest) * 100)}%`;
          rowEl.append(el('span', 'gene-bp', `${f.length.toLocaleString('en-GB')} bp`), bar, el('span', 'set-hint', `${f.from.toLocaleString('en-GB')}–${f.to.toLocaleString('en-GB')}`));
          bars.append(rowEl);
        }
        gel.append(bars);
        if (d.fragments.length > 60) gel.append(el('p', 'set-hint', `The 60 largest of ${d.fragments.length} are shown.`));
        const cp = el('button', 'btn ghost', 'Copy the fragment sizes');
        cp.onclick = () => labCopy(d.fragments.map((f) => f.length).join('\n'), 'Sizes copied, largest first.');
        gel.append(geneRow(cp));
      }
      out.append(gel);
    };
    paint();
    return [geneSeqCard(paint), out];
  }

  // ---------- 2. primers ----------
  function labGenePrimers() {
    const out = el('div', 'lab-seq-out');
    out.setAttribute('aria-live', 'polite');
    const paint = () => {
      out.replaceChildren();
      const c = geneSeq(out);
      if (!c) return;
      const from = Math.max(1, Math.round(Number(geneUI.primerFrom) || 1));
      const to = Math.min(c.seq.length, Math.round(Number(geneUI.primerTo) || c.seq.length));
      const fromIn = numIn(from); fromIn.min = '1'; fromIn.max = String(c.seq.length);
      const toIn = numIn(to); toIn.min = '1'; toIn.max = String(c.seq.length);
      fromIn.onchange = () => { geneUI.primerFrom = fromIn.value; paint(); };
      toIn.onchange = () => { geneUI.primerTo = toIn.value; paint(); };
      const whole = el('button', 'btn ghost', 'Whole sequence');
      whole.onclick = () => { geneUI.primerFrom = ''; geneUI.primerTo = ''; paint(); };
      out.append(geneStats(c, [['Region', `${from.toLocaleString('en-GB')}–${to.toLocaleString('en-GB')} (${(to - from + 1).toLocaleString('en-GB')} bp)`]]));
      const ctl = card('What to amplify', geneRow(lf('From', fromIn), lf('To', toIn), whole));
      ctl.append(el('p', 'set-hint', 'Primers are looked for in the first and last third of the region, so the product covers the middle. The rules: 18–25 bases, Tm 55–65 °C and within 3 °C of each other, GC 40–60%, ending on G or C, no run of four identical bases, and no self-complementary stretch over four.'));
      out.append(ctl);
      const { pairs, note } = GeneTools.primers(c.seq, { from, to });
      const res = card(`Primer pairs (${pairs.length})`);
      if (note) res.append(el('p', 'set-hint', note));
      if (pairs.length) {
        const t = el('table', 'lab-table');
        const hr = el('tr'); for (const h of ['', 'Primer (5\u2032→3\u2032)', 'Position', 'Length', 'Tm', 'GC', 'Product', '']) hr.append(el('th', null, h));
        t.append(hr);
        pairs.forEach((p, i) => {
          for (const side of ['forward', 'reverse']) {
            const s = p[side];
            const tr = el('tr', side === 'forward' ? 'gene-pair-top' : '');
            const cp = el('button', 'btn ghost wg-mini', 'Copy');
            cp.onclick = () => labCopy(s.seq, `${side === 'forward' ? 'Forward' : 'Reverse'} primer copied.`);
            const acts = el('td', 'lab-acts'); acts.append(cp);
            tr.append(
              el('td', null, side === 'forward' ? `${i + 1} F` : `${i + 1} R`),
              el('td', 'gene-site', s.seq),
              el('td', null, `${s.from.toLocaleString('en-GB')}–${s.to.toLocaleString('en-GB')}`),
              el('td', null, `${s.length}`),
              el('td', null, `${s.tm.toFixed(1)} °C`),
              el('td', null, `${s.gc.toFixed(0)}%`),
              el('td', null, side === 'forward' ? `${p.product.toLocaleString('en-GB')} bp` : `Δ Tm ${p.tmDiff.toFixed(1)} °C`),
              acts,
            );
            t.append(tr);
          }
        });
        res.append(t);
        const cpAll = el('button', 'btn ghost', 'Copy the best pair');
        cpAll.onclick = () => labCopy(`${geneUI.name || 'Sequence'} F\t${pairs[0].forward.seq}\n${geneUI.name || 'Sequence'} R\t${pairs[0].reverse.seq}`, 'The best pair copied, ready to paste into an order form.');
        res.append(geneRow(cpAll));
        res.append(el('p', 'set-hint', 'Tm is nearest-neighbour at 500 nM primer and 50 mM Na⁺, which matches Biopython. Check any pair against the genome you are working in before ordering: this looks only at the sequence you gave it.'));
      }
      out.append(res);
    };
    paint();
    return [geneSeqCard(paint), out];
  }

  // ---------- 3. CRISPR guides ----------
  function labGeneGuides() {
    const out = el('div', 'lab-seq-out');
    out.setAttribute('aria-live', 'polite');
    const paint = () => {
      out.replaceChildren();
      const c = geneSeq(out);
      if (!c) return;
      const names = Object.keys(GeneTools.PAMS);
      const pick = pickIn(names, geneUI.guide);
      pick.onchange = () => { geneUI.guide = pick.value; paint(); };
      const def = GeneTools.PAMS[geneUI.guide];
      out.append(geneStats(c, [['PAM', def.pam], ['Guide length', `${def.len} bases`]]));
      const ctl = card('Nuclease', geneRow(lf('Enzyme', pick)));
      ctl.append(el('p', 'set-hint', `Guides are the ${def.len} bases ${def.side === 3 ? 'before' : 'after'} a ${def.pam} on either strand. The score marks a guide down for GC outside 40–80%, a run of four Ts (which ends transcription of the guide), a long self-complementary stretch, and any other place in this same sequence where its seed region also matches.`));
      out.append(ctl);
      const gs = GeneTools.guides(c.seq, { enzyme: geneUI.guide });
      const res = card(`Guides (${gs.length})`);
      if (!gs.length) res.append(el('p', 'set-hint', `No ${def.pam} with enough sequence beside it.`));
      else {
        const t = el('table', 'lab-table');
        const hr = el('tr'); for (const h of ['Score', 'Guide (5\u2032→3\u2032)', 'PAM', 'Strand', 'Position', 'GC', 'Elsewhere here', '']) hr.append(el('th', null, h));
        t.append(hr);
        for (const g of gs.slice(0, 200)) {
          const tr = el('tr');
          const cp = el('button', 'btn ghost wg-mini', 'Copy');
          cp.onclick = () => labCopy(g.seq, 'Guide copied.');
          const acts = el('td', 'lab-acts'); acts.append(cp);
          const flag = [];
          if (g.poly) flag.push('TTTT run');
          if (g.gc < 40 || g.gc > 80) flag.push('GC outside 40–80%');
          if (g.self > 6) flag.push('self-complementary');
          const score = el('td', 'gene-score');
          score.append(el('b', null, String(g.score)));
          if (flag.length) score.title = flag.join('; ');
          tr.append(
            score, el('td', 'gene-site', g.seq), el('td', 'gene-site', g.pam), el('td', null, g.strand),
            el('td', null, `${g.from.toLocaleString('en-GB')}–${g.to.toLocaleString('en-GB')}`),
            el('td', null, `${g.gc.toFixed(0)}%`),
            el('td', null, g.offTargets ? `${g.offTargets} other site${g.offTargets === 1 ? '' : 's'}` : '—'),
            acts,
          );
          t.append(tr);
        }
        res.append(t);
        if (gs.length > 200) res.append(el('p', 'set-hint', `The 200 best of ${gs.length} are listed.`));
      }
      res.append(el('p', 'lab-warn', 'This only looks inside the sequence you gave it. A guide that is unique here can still have off-targets in the genome, so check the ones you shortlist against the whole genome — the Galaxy and NCBI sites in Lab › Online can do that (needs internet).'));
      out.append(res);
    };
    paint();
    return [geneSeqCard(paint), out];
  }

  // ---------- 4. alignment ----------
  function labGeneAlign() {
    const mk = (which, label) => {
      const ta = el('textarea', 'input lab-seq-in gene-half');
      ta.placeholder = `${label}: paste DNA or FASTA`;
      ta.spellcheck = false;
      ta.value = geneUI[which];
      ta.setAttribute('aria-label', label);
      return ta;
    };
    const a = mk('alignA', 'First sequence'), b = mk('alignB', 'Second sequence');
    const out = el('div', 'lab-seq-out');
    out.setAttribute('aria-live', 'polite');
    const local = el('input'); local.type = 'checkbox'; local.checked = geneUI.alignLocal;
    const localLabel = el('label', 'lab-f');
    localLabel.append(local, el('span', 'lab-l', 'Best shared stretch only (local)'));
    localLabel.title = 'Off: line the sequences up end to end. On: find the best matching stretch inside them.';
    const paint = () => {
      out.replaceChildren();
      const ca = LabCalc.clean(geneUI.alignA), cb = LabCalc.clean(geneUI.alignB);
      if (!geneUI.alignA.trim() || !geneUI.alignB.trim()) { out.append(el('p', 'set-hint', 'Paste a sequence into each box.')); return; }
      for (const [c, which] of [[ca, 'first'], [cb, 'second']]) if (c.error) { out.append(el('p', 'lab-err', `The ${which} sequence: ${c.error}`)); return; }
      const r = GeneTools.align(ca.seq, cb.seq, { local: geneUI.alignLocal });
      if (!r) { out.append(el('p', 'lab-err', 'Both sequences need some bases in them.')); return; }
      if (r.tooLong) { out.append(el('p', 'lab-err', `Alignment takes up to ${r.max.toLocaleString('en-GB')} bases each side; these are ${ca.seq.length.toLocaleString('en-GB')} and ${cb.seq.length.toLocaleString('en-GB')}. Cut them down to the part you care about, or use BLAST in Sequence ID.`)); return; }
      const sum = el('div', 'lab-stats');
      const stat = (k, v) => { const d = el('div', 'lab-stat'); d.append(el('span', 'lab-l', k), el('b', null, v)); sum.append(d); };
      stat('Identity', `${(r.identity * 100).toFixed(1)}%`);
      stat('Score', String(r.score));
      stat('Gaps', String(r.gaps));
      stat('Aligned length', `${r.a.length.toLocaleString('en-GB')} columns`);
      if (geneUI.alignLocal) { stat('First', `${r.aFrom}–${r.aTo}`); stat('Second', `${r.bFrom}–${r.bTo}`); }
      out.append(sum);
      // the alignment itself, 60 columns a block, the way every alignment viewer shows it
      const k = card('Alignment');
      const pre = el('pre', 'gene-aln');
      const lines = [];
      const w = 60;
      for (let i = 0; i < r.a.length; i += w) {
        const seg = (s) => s.slice(i, i + w);
        lines.push(`      ${String(i + 1).padStart(6)}  ${seg(r.a)}`);
        lines.push(`              ${seg(r.midline)}`);
        lines.push(`      ${String(i + 1).padStart(6)}  ${seg(r.b)}`);
        lines.push('');
      }
      pre.textContent = lines.join('\n');
      const cp = el('button', 'btn ghost', 'Copy');
      cp.onclick = () => labCopy(lines.join('\n'), 'Alignment copied.');
      k.append(geneRow(cp), pre);
      out.append(k);
      out.append(el('p', 'set-hint', 'Needleman–Wunsch end to end, or Smith–Waterman for the best shared stretch: match +2, mismatch −1, gap −2. The scores agree with Biopython\u2019s aligner on the same settings.'));
    };
    local.onchange = () => { geneUI.alignLocal = local.checked; paint(); };
    let timer = 0;
    const typed = () => { geneUI.alignA = a.value; geneUI.alignB = b.value; clearTimeout(timer); timer = setTimeout(() => { timer = 0; if (a.isConnected) paint(); }, 250); };
    a.oninput = typed; b.oninput = typed;
    const swap = el('button', 'btn ghost', 'Swap them');
    swap.onclick = () => { const t = geneUI.alignA; geneUI.alignA = geneUI.alignB; geneUI.alignB = t; a.value = geneUI.alignA; b.value = geneUI.alignB; paint(); };
    const pair = el('div', 'gene-pair');
    pair.append(a, b);
    paint();
    return [card('Two sequences', pair, geneRow(localLabel, swap)), out];
  }

  // ---------- 5. STR profiles ----------
  const STR_EXAMPLE = 'D3S1358 15,16\nvWA 17,18\nFGA 22,24\nD8S1179 13,14\nD21S11 29,31.2\nD18S51 14,17\nD5S818 11,12\nD13S317 11,11\nD7S820 10,12\nCSF1PO 10,11\nTPOX 8,11\nTH01 6,9.3\nAmelogenin X,Y';

  function labGeneStr() {
    const out = el('div', 'lab-seq-out');
    out.setAttribute('aria-live', 'polite');
    const mk = (which, label, ph) => {
      const ta = el('textarea', 'input gene-str-in');
      ta.placeholder = ph;
      ta.spellcheck = false;
      ta.value = geneUI[which];
      ta.setAttribute('aria-label', label);
      return ta;
    };
    const a = mk('strA', 'First profile', 'One locus a line:\nD3S1358 15,16\nTH01 6,9.3\nAmelogenin X,Y');
    const b = mk('strB', 'Second profile', 'The profile to compare it with, in the same form');
    const f = mk('strFreqs', 'Allele frequencies', 'Optional. One line per allele:\nD3S1358 15 0.2456\nD3S1358 16 0.2531\n\nFrom your own population table — Helium has none built in.');
    const paint = () => {
      out.replaceChildren();
      const p1 = GeneTools.parseProfile(geneUI.strA), p2 = GeneTools.parseProfile(geneUI.strB);
      const n1 = Object.keys(p1.loci).length, n2 = Object.keys(p2.loci).length;
      for (const [p, which] of [[p1, 'first'], [p2, 'second']]) {
        if (p.bad.length) out.append(el('p', 'lab-warn', `${p.bad.length} line${p.bad.length === 1 ? '' : 's'} in the ${which} profile could not be read and ${p.bad.length === 1 ? 'was' : 'were'} left out: ${p.bad.slice(0, 3).map((x) => `"${x.slice(0, 40)}"`).join(', ')}${p.bad.length > 3 ? '…' : ''}`));
      }
      if (!n1) { out.append(el('p', 'set-hint', 'Type or paste a profile to start. Everything stays on this computer.')); return; }
      // what each profile is on its own
      const sum = el('div', 'lab-stats');
      const stat = (k, v) => { const d = el('div', 'lab-stat'); d.append(el('span', 'lab-l', k), el('b', null, v)); sum.append(d); };
      stat('First profile', `${n1} loc${n1 === 1 ? 'us' : 'i'}`);
      if (GeneTools.sexOf(p1)) stat('First: sex', GeneTools.sexOf(p1));
      if (n2) { stat('Second profile', `${n2} loc${n2 === 1 ? 'us' : 'i'}`); if (GeneTools.sexOf(p2)) stat('Second: sex', GeneTools.sexOf(p2)); }
      out.append(sum);
      // mixtures: three alleles at a locus means more than one person
      for (const [p, which] of [[p1, 'first'], [p2, 'second']]) {
        const m = GeneTools.mixture(p);
        if (!m.isMixture) continue;
        const k = card(`The ${which} profile looks like a mixture`);
        k.append(el('p', 'lab-warn', `${m.loci.length} loc${m.loci.length === 1 ? 'us has' : 'i have'} more than two alleles, so at least ${m.leastContributors} people contributed. A single-source comparison does not apply to it, and the verdict below is not meaningful for a mixture.`));
        const t = el('table', 'lab-table');
        const hr = el('tr'); for (const h of ['Locus', 'Alleles']) hr.append(el('th', null, h));
        t.append(hr);
        for (const row of m.loci) { const tr = el('tr'); tr.append(el('td', null, row.locus), el('td', null, row.alleles.join(', '))); t.append(tr); }
        k.append(t);
        out.append(k);
      }
      if (n2) {
        const r = GeneTools.compare(p1, p2);
        const verdict = card('Comparison');
        const word = { match: 'The profiles agree at every shared locus', exclusion: 'Excluded', inconclusive: 'Not enough shared loci to say' }[r.verdict];
        const badge = el('p', `gene-verdict gene-${r.verdict}`, word);
        verdict.append(badge);
        if (r.verdict === 'exclusion') verdict.append(el('p', null, `${r.differing} of the ${r.shared} shared loci differ. One locus that differs is an exclusion, however well the rest agree.`));
        else if (r.verdict === 'match') verdict.append(el('p', null, `All ${r.shared} shared loci are the same. That is not the same as proof of identity: how rare the profile is depends on allele frequencies, which you can work out below.`));
        else verdict.append(el('p', null, `Only ${r.shared} loc${r.shared === 1 ? 'us is' : 'i are'} in both profiles. Eight is the fewest this tool will call a match on.`));
        if (r.onlyIn1.length || r.onlyIn2.length) verdict.append(el('p', 'set-hint', `Only in the first: ${r.onlyIn1.join(', ') || 'none'}. Only in the second: ${r.onlyIn2.join(', ') || 'none'}.`));
        if (r.sex1 && r.sex2 && r.sex1 !== r.sex2) verdict.append(el('p', 'lab-warn', `Amelogenin differs: ${r.sex1} against ${r.sex2}. It is not counted as a locus above, but it is worth looking at.`));
        const t = el('table', 'lab-table');
        const hr = el('tr'); for (const h of ['Locus', 'First', 'Second', '']) hr.append(el('th', null, h));
        t.append(hr);
        for (const row of r.rows) {
          const tr = el('tr', row.same ? '' : 'gene-differ');
          tr.append(el('td', null, row.locus), el('td', null, row.a), el('td', null, row.b), el('td', null, row.same ? 'same' : 'differs'));
          t.append(tr);
        }
        verdict.append(t);
        out.append(verdict);
      }
      // how rare, if and only if frequencies were given
      const { freqs, bad } = GeneTools.parseFreqs(geneUI.strFreqs);
      const have = Object.keys(freqs).length;
      const rare = card('How rare is this profile?');
      if (bad.length) rare.append(el('p', 'lab-warn', `${bad.length} frequency line${bad.length === 1 ? '' : 's'} could not be read and ${bad.length === 1 ? 'was' : 'were'} left out.`));
      if (!have) {
        rare.append(el('p', 'set-hint', 'Helium has no allele frequencies built in, and will not invent any: a match probability is only meaningful with the frequency table for the population being considered. Paste one into the box on the left and the figure appears here.'));
      } else {
        const theta = numIn(geneUI.strTheta); theta.step = '0.001'; theta.min = '0'; theta.max = '0.1';
        theta.onchange = () => { geneUI.strTheta = Math.min(0.1, Math.max(0, Number(theta.value) || 0)); paint(); };
        rare.append(geneRow(lf('θ (population structure)', theta)));
        const r = GeneTools.rmp(p1, freqs, { theta: geneUI.strTheta });
        if (!r.probability) rare.append(el('p', 'set-hint', 'None of the loci in the profile has frequencies in the table yet.'));
        else {
          const big = el('p', 'gene-rmp');
          big.append(el('b', null, `1 in ${Math.round(r.oneIn).toLocaleString('en-GB')}`));
          rare.append(big, el('p', null, `Worked from ${r.used.length} loc${r.used.length === 1 ? 'us' : 'i'} (${r.used.map((u) => u.locus).join(', ')}), Hardy–Weinberg with the θ correction of NRC II recommendation 4.1.`));
        }
        if (r.skipped.length) rare.append(el('p', 'lab-warn', `Left out, because the table has no frequencies for them: ${r.skipped.join(', ')}. The figure above covers only the loci it names.`));
      }
      out.append(rare);
    };
    let timer = 0;
    const typed = () => {
      geneUI.strA = a.value; geneUI.strB = b.value; geneUI.strFreqs = f.value;
      clearTimeout(timer); timer = setTimeout(() => { timer = 0; if (a.isConnected) paint(); }, 250);
    };
    for (const ta of [a, b, f]) ta.oninput = typed;
    const example = el('button', 'btn ghost', 'Fill in an example');
    example.title = 'A made-up 13-locus profile, to see how the tool reads one';
    example.onclick = () => {
      geneUI.strA = STR_EXAMPLE;
      geneUI.strB = STR_EXAMPLE.replace('D18S51 14,17', 'D18S51 15,17');
      a.value = geneUI.strA; b.value = geneUI.strB;
      paint();
      toast('Two made-up profiles that differ at one locus.');
    };
    const clear = el('button', 'btn ghost', 'Clear');
    clear.onclick = () => { geneUI.strA = geneUI.strB = geneUI.strFreqs = ''; a.value = b.value = f.value = ''; paint(); };
    const cols = el('div', 'gene-str-cols');
    const colOf = (title, ta, hint) => { const d = el('div', 'gene-str-col'); d.append(el('h4', 'gene-h4', title), ta, el('p', 'set-hint', hint)); return d; };
    cols.append(
      colOf('First profile', a, 'Microvariants like 9.3 are fine. One allele means a homozygote.'),
      colOf('Second profile', b, 'Leave empty to look at the first profile on its own.'),
      colOf('Allele frequencies', f, 'Optional, and yours to supply: locus, allele, frequency.'),
    );
    const head = card('STR profiles', cols, geneRow(example, clear));
    head.append(el('p', 'set-hint', `The ${GeneTools.CODIS.length} CODIS core loci are the usual set: ${GeneTools.CODIS.slice(0, 6).join(', ')} and the rest. Any locus name is accepted, so other kits work too.`));
    paint();
    return [head, out];
  }
