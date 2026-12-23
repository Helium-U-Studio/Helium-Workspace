  // ---------- Lab › Sequence ID: BLAST plus a typing checklist (docs/SEQUENCE-ID.md) ----------
  // A run keeps its inputs, its BLAST request id and its results in the data file, so a search
  // carries on after a restart (NCBI keeps a search for about a day) and finished runs open
  // offline. Scoring is in seqid.js and the trait table in traits.js.
  const SEQ_RUNS_MAX = 50;
  const SEQ_POLL_MS = 60 * 1000; // NCBI: check one search at most once a minute (seqid.rs enforces it too)
  let seqPollMs = SEQ_POLL_MS; // shorter only in the scripted tests (heliumDiagnostics.seqTest)
  const SEQ_TICK_MS = 5000; // how often waiting runs are looked at
  const SEQ_LIST_MAX = 100;
  const SEQ_DATABASES = [['rRNA_typestrains/16S_ribosomal_RNA', '16S rRNA, bacteria and archaea (type strains)'], ['core_nt', 'Nucleotide collection (core_nt)']];
  const SEQ_STATUS = { draft: 'Not run', submitting: 'Sending to NCBI…', waiting: 'Searching at NCBI…', fetching: 'Reading the results…', done: 'Done', failed: 'Stopped' };
  const seqUI = { id: null, records: [], parsed: null, sort: 'bits', timer: 0, busy: new Set(), check: null };
  // 3.0.1 test 4: sequence files of any format (seqformats.js), gzipped or not
  const SEQ_FILE_MAX = 64 * 1024 * 1024; // a file read for one search; FASTQ runs can be much bigger
  const SEQ_UNZIP_MAX = 64 * 1024 * 1024; // of a .gz, only this much is unpacked
  const SEQ_TRIM_Q = 20; // Phred 20: 1 base in 100 wrong
  const SEQ_TRIM_WINDOW = 4;
  const SEQ_GENERIC_NAME = /^(Trace|SnapGene sequence|Sequence 1)$/;
  async function seqGunzip(bytes, max) {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const parts = [];
    let total = 0, cutShort = false;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      parts.push(value); total += value.length;
      if (total >= max) { cutShort = true; await reader.cancel(); break; }
    }
    const out = new Uint8Array(Math.min(total, max));
    let at = 0;
    for (const p of parts) { const n = Math.min(p.length, out.length - at); out.set(p.subarray(0, n), at); at += n; if (at >= out.length) break; }
    return { bytes: out, cutShort };
  }
  /** Reads a sequence file (a File, or { name, bytes: Uint8Array }) in any format; a generic record name becomes the file's. */
  async function seqReadFile(file) {
    // a File (Blob.bytes() is a method on new web views, so test for Blob, not for .bytes)
    let bytes = typeof Blob !== 'undefined' && file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : file.bytes;
    let name = String(file.name || 'file'), cutShort = false;
    if (SeqFormats.isGzip(bytes)) {
      ({ bytes, cutShort } = await seqGunzip(bytes, SEQ_UNZIP_MAX));
      name = name.replace(/\.gz$/i, '');
    }
    const parsed = SeqFormats.parseBytes(bytes, name);
    const stem = name.replace(/\.[^.]+$/, '');
    for (const rec of parsed.records) if (SEQ_GENERIC_NAME.test(rec.name) && parsed.records.length === 1) rec.name = stem;
    if (cutShort) parsed.note = `${parsed.note ? parsed.note + ' ' : ''}Only the first ${Math.round(SEQ_UNZIP_MAX / 1048576)} MB of the unpacked file were read.`;
    return parsed;
  }
  // takes a read file or pasted text into the run: what was found, in what format, and any note
  function seqUseParsed(r, parsed, from) {
    seqUI.parsed = parsed;
    seqUI.records = SeqId.fromParsed(parsed, r.kind);
    if (!seqUI.records.length) { toast(parsed.note || `No sequence was found in ${from === 'pasted' ? 'that text' : 'that file'}.`); return false; }
    r.fastaName = from;
    delete r.untrimmed; delete r.trimmedBy;
    seqPick(r, 0); save(); renderSeqPage();
    const many = parsed.total > seqUI.records.length ? ` It holds ${parsed.total.toLocaleString('en-GB')}${parsed.truncated ? '+' : ''}; the first ${seqUI.records.length} are listed.` : '';
    if (parsed.format !== 'fasta' || many || parsed.note) toast(`Read as ${parsed.formatName}.${many}${parsed.note ? ' ' + parsed.note : ''}`);
    return true;
  }
  const SEQ_METHODS_ON = { geno: true, pheno: false, morpho: false, sero: false, bio: false, resisto: false };

  // runs saved before 2.7 test 5 kept the colony elevation (convex, flat, raised, umbonate) under
  // "Colony shape" (colonyForm); it moves to colonyElevation, so colonyForm can hold the form
  const SEQ_ELEVATIONS = ['convex', 'flat', 'raised', 'umbonate'];
  function seqTicksMoved(ticks) {
    const t = ticks && typeof ticks === 'object' ? { ...ticks } : {};
    if (SEQ_ELEVATIONS.includes(t.colonyForm) && !t.colonyElevation) { t.colonyElevation = t.colonyForm; delete t.colonyForm; }
    return t;
  }
  function cleanSeqRuns(list) {
    const okStatus = Object.keys(SEQ_STATUS);
    return (Array.isArray(list) ? list : []).slice(0, SEQ_RUNS_MAX).filter((r) => r && typeof r.id === 'string').map((r) => ({
      id: r.id, name: String(r.name || 'Run').slice(0, 80), created: String(r.created || ''),
      kind: r.kind === 'rna' ? 'rna' : 'dna', fastaName: String(r.fastaName || '').slice(0, 120), seqName: String(r.seqName || '').slice(0, 120),
      seq: /^[ACGTNRYKMSWBDHV]*$/.test(String(r.seq || '')) ? String(r.seq || '').slice(0, SeqId.MAX_BASES) : '',
      database: SEQ_DATABASES.some((d) => d[0] === r.database) || r.database === 'rRNA_typestrains/prokaryotic_16S_ribosomal_RNA' ? r.database : SEQ_DATABASES[0][0],
      lca: r.lca !== false,
      methods: Object.fromEntries(Object.keys(SEQ_METHODS_ON).map((m) => [m, r.methods && typeof r.methods === 'object' ? !!r.methods[m] : SEQ_METHODS_ON[m]])),
      ticks: Object.fromEntries(Object.entries(seqTicksMoved(r.ticks)).filter(([k, v]) => /^[a-zA-Z]{1,20}$/.test(k) && typeof v === 'string').map(([k, v]) => [k, v.slice(0, 60)])),
      notes: String(r.notes || '').slice(0, 2000),
      apiStrip: typeof r.apiStrip === 'string' && r.apiStrip.length <= 64 ? r.apiStrip : '', // a Lab › API strip used for Biotyping (2.7 test 2)
      apiNarrow: r.apiNarrow === true, // keep only the genera apiweb named (2.7 test 5)
      status: okStatus.includes(r.status) ? r.status : 'draft', rid: /^[A-Za-z0-9-]{1,40}$/.test(r.rid || '') ? r.rid : '', rtoe: Number(r.rtoe) || 0,
      submitted: Number(r.submitted) || 0, lastPoll: Number(r.lastPoll) || 0, error: String(r.error || '').slice(0, 300),
      result: r.result && typeof r.result === 'object' && Array.isArray(r.result.hits) ? { queryLen: Number(r.result.queryLen) || 0, hits: r.result.hits.slice(0, SEQ_LIST_MAX).filter((h) => h && typeof h === 'object').map((h) => (Array.isArray(h.hsps) ? { ...h, hsps: h.hsps.slice(0, 10).filter((s) => s && typeof s === 'object') } : h)), lineages: r.result.lineages && typeof r.result.lineages === 'object' ? r.result.lineages : {}, at: Number(r.result.at) || 0 } : null,
    }));
  }
  const seqRuns = () => state.seqRuns;
  const seqRun = () => seqRuns().find((r) => r.id === seqUI.id) || seqRuns()[0] || null;
  function seqNew() {
    if (seqRuns().length >= SEQ_RUNS_MAX) return toast(`That is ${SEQ_RUNS_MAX} runs. Delete one first.`);
    const r = cleanSeqRuns([{ id: uid(), name: `Run ${seqRuns().length + 1}`, created: new Date().toISOString() }])[0];
    seqRuns().unshift(r);
    seqUI.id = r.id; seqUI.records = []; seqUI.parsed = null;
    save(); renderSeqPage();
  }
  // repaint the Sequence ID page if it is the one shown (it lives in the Lab since 2.7)
  function renderSeqPage() { if (state.mode === 'lab' && labUI.tab === 'seqid') renderLab(); }
  const seqEmail = () => String(state.settings.onlineEmail || '');

  // ----- the search, step by step -----
  async function seqStart(r) {
    if (!api || !api.seqBlastPut) return toast('This needs the desktop app.');
    if (!r.methods.geno) return seqScore(r);
    if (!r.seq) return toast('Attach or paste a sequence first, or untick Genotyping to score the checklist alone.');
    if (!state.settings.seqConsent) {
      return askConfirm('The sequence is sent to NCBI (the US National Center for Biotechnology Information) for a BLAST search, with the app’s name and, if you set one in Settings › Online, your email address. Nothing else is sent. Continue?', 'Send to NCBI', () => { state.settings.seqConsent = true; save(); seqStart(r); });
    }
    Object.assign(r, { status: 'submitting', error: '', rid: '', result: null });
    save(); renderSeqPage();
    try {
      const got = await api.seqBlastPut(r.seq, r.database, seqEmail());
      Object.assign(r, { status: 'waiting', rid: got.rid, rtoe: got.rtoe, database: got.database, submitted: Date.now(), lastPoll: 0 });
    } catch (e) {
      Object.assign(r, { status: 'failed', error: seqError(e) });
    }
    save(); seqSchedule(); renderSeqIfShown();
  }
  const seqError = (e) => { const m = String(e && e.message || e); return m === 'offline' ? 'No internet connection. Try again when you are online.' : m; };
  // looks at every waiting run; each one asks NCBI only when its time has come
  function seqSchedule() {
    if (PANE) return paneAsk('seqSchedule');
    clearTimeout(seqUI.timer);
    seqUI.timer = 0;
    if (!seqRuns().some((r) => r.status === 'waiting' || (r.chim && r.chim.status === 'running') || (r.marker && r.marker.status === 'waiting'))) return;
    seqUI.timer = setTimeout(seqTick, SEQ_TICK_MS);
  }
  async function seqTick() {
    seqUI.timer = 0;
    const now = Date.now();
    for (const r of seqRuns().filter((x) => x.status === 'waiting')) {
      const due = SeqId.nextCheckAt(r, seqPollMs);
      if (now < due || seqUI.busy.has(r.id)) continue;
      seqUI.busy.add(r.id);
      try {
        r.lastPoll = Date.now();
        const st = await api.seqBlastStatus(r.rid);
        if (st.status === 'READY') await seqFetch(r);
        else if (st.status === 'NOHITS') Object.assign(r, { status: 'done', result: { queryLen: r.seq.length, hits: [], lineages: {}, at: Date.now() } });
        else if (st.status === 'FAILED') Object.assign(r, { status: 'failed', error: 'NCBI could not finish this search. Try again.' });
        else if (st.status === 'UNKNOWN') Object.assign(r, { status: 'failed', error: 'NCBI no longer has this search (searches expire after about a day). Run it again.' });
      } catch (e) {
        // offline for a while: keep waiting; NCBI keeps the search
        if (seqError(e) !== 'No internet connection. Try again when you are online.') Object.assign(r, { status: 'failed', error: seqError(e) });
      } finally {
        seqUI.busy.delete(r.id);
      }
      save();
    }
    // 3.0.1 (item 6): the second marker gene's own search
    for (const r of seqRuns().filter((x) => x.marker && x.marker.status === 'waiting')) {
      const m = r.marker;
      const due = SeqId.nextCheckAt(m, seqPollMs);
      const key = `${r.id}:marker`;
      if (Date.now() < due || seqUI.busy.has(key)) continue;
      seqUI.busy.add(key);
      try {
        m.lastPoll = Date.now();
        await markerPoll(r);
      } catch (e) {
        if (seqError(e) !== 'No internet connection. Try again when you are online.') Object.assign(m, { status: 'failed', error: seqError(e) });
      } finally {
        seqUI.busy.delete(key);
      }
      save();
    }
    // 3.0.1 (item 4): the chimera check's two halves, under the same rules
    for (const r of seqRuns().filter((x) => x.chim && x.chim.status === 'running')) {
      for (const half of r.chim.halves.filter((h) => h.status === 'waiting')) {
        const due = SeqId.nextCheckAt(half, seqPollMs);
        const key = `${r.id}:${half.rid}`;
        if (Date.now() < due || seqUI.busy.has(key)) continue;
        seqUI.busy.add(key);
        try {
          half.lastPoll = Date.now();
          await chimPoll(r, half);
        } catch (e) {
          if (seqError(e) !== 'No internet connection. Try again when you are online.') Object.assign(half, { status: 'failed', error: seqError(e) });
        } finally {
          seqUI.busy.delete(key);
        }
      }
      chimFinish(r);
      save();
    }
    seqSchedule();
    renderSeqIfShown();
  }
  async function seqFetch(r) {
    r.status = 'fetching'; renderSeqIfShown();
    const res = await api.seqBlastResult(r.rid);
    const hits = (res.hits || []).slice(0, SEQ_LIST_MAX);
    let lineages = {};
    try { lineages = await api.seqTaxonomy([...new Set(hits.map((h) => h.taxid).filter(Boolean))], seqEmail()); } catch { /* names alone still give the genus */ }
    Object.assign(r, { status: 'done', result: { queryLen: res.queryLen, hits, lineages, at: Date.now() } });
  }
  function seqScore(r) {
    if (r.methods.geno && !r.result) return seqStart(r);
    r.status = 'done';
    if (!r.result) r.result = { queryLen: 0, hits: [], lineages: {}, at: Date.now() };
    save(); renderSeqPage();
  }
  function renderSeqIfShown() { if (state.mode === 'lab' && labUI.tab === 'seqid') renderLab(); }

  // ----- the page -----
  function seqSide(side) {
    side.append(el('h3', 'lib-h', 'Runs'));
    const add = el('button', 'btn ghost lib-side-add', '+ New run');
    add.id = 'seq-new';
    add.onclick = seqNew;
    side.append(add);
    for (const r of seqRuns()) {
      const b = el('button', 'lib-shelf' + (r.id === seqUI.id ? ' active' : ''));
      b.dataset.seq = r.id;
      b.append(el('span', 'name', r.name), el('span', 'count', r.status === 'done' ? '✓' : r.status === 'waiting' || r.status === 'submitting' || r.status === 'fetching' ? '…' : r.status === 'failed' ? '!' : ''));
      b.onclick = () => { seqUI.id = r.id; seqUI.records = []; seqUI.parsed = null; renderSeqPage(); };
      side.append(b);
    }
    // 3.0.1 test 5: whether BLAST can be reached cannot be told from inside the app's own code --
    // it depends on this computer's DNS, TLS, firewall and proxy, and on NCBI. So the check is a
    // real one, run on demand, and it reports each step with the time it took.
    const check = el('button', 'btn ghost lib-side-add', 'Check the NCBI connection');
    check.title = 'Tries the whole BLAST chain for real: reach NCBI, submit a short test query, ask how it is getting on, and fetch a taxonomy. Needs internet; takes about half a minute.';
    check.onclick = () => seqCheckNcbi(check);
    side.append(check);
    side.append(el('p', 'set-hint lib-side-note', 'A research and teaching aid, not a clinical diagnostic. The BLAST search needs internet; everything else works offline.'));
  }

  /** The check's report drawn as a card: one row a step, with a tick, what happened and how long. */
  function seqCheckCard(r) {
    const k = el('section', 'lab-card seq-check-card');
    const head = el('div', 'lab-row');
    head.append(el('h3', 'lab-h', 'NCBI connection'));
    const hide = el('button', 'btn ghost wg-mini', 'Put away');
    hide.onclick = () => { seqUI.check = null; renderSeqPage(); };
    head.append(hide);
    k.append(head);
    k.append(el('p', r.ok ? 'seq-check-ok' : 'lab-warn', r.ok
      ? 'Every step worked. BLAST is connected.'
      : 'Some steps did not work. What each one did is below.'));
    const t = el('table', 'lab-table');
    const hr = el('tr');
    for (const h of ['', 'Step', 'What happened', 'Took']) hr.append(el('th', null, h));
    t.append(hr);
    for (const st of r.steps || []) {
      const tr = el('tr', st.ok ? '' : 'gene-differ');
      tr.append(el('td', null, st.ok ? '\u2713' : '\u2717'), el('td', null, st.step), el('td', null, st.detail), el('td', null, `${(st.ms / 1000).toFixed(1)} s`));
      t.append(tr);
    }
    k.append(t);
    if (r.rid) k.append(el('p', 'set-hint', `The test search was given the identifier ${r.rid} at NCBI. It is left to finish on its own and nothing in Helium waits for it.`));
    k.append(el('p', 'set-hint', 'Most of the time above is NCBI\u2019s own rule of ten seconds between requests, which Helium keeps to.'));
    return k;
  }

  /**
   * Runs the real end-to-end BLAST check and shows what each step did.
   * Deliberately not a yes/no: a half-working connection (BLAST fine, taxonomy blocked) is a real
   * state of affairs and worth seeing, and so is how long each step took. Only the report is kept
   * in seqUI, never its nodes, so a redraw does not leave a detached card behind.
   */
  async function seqCheckNcbi(btn) {
    if (!api) return toast('The connection check needs the desktop app.');
    const was = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Checking NCBI…';
    try {
      seqUI.check = await api.seqBlastCheck(seqEmail().trim());
      renderSeqPage();
    } catch (e) {
      toast('The check could not run: ' + (e && e.message || e));
    } finally {
      btn.disabled = false;
      btn.textContent = was;
    }
  }
  // one group of tick-options: buttons that act like radio buttons, clicked again to clear
  function seqChoices(r, key, label, choices, scored) {
    const row = el('div', 'seq-opt');
    row.append(el('span', 'seq-opt-l', label + (scored === false ? ' (kept, not scored)' : '')));
    const box = el('div', 'seq-chips');
    box.setAttribute('role', 'radiogroup');
    box.setAttribute('aria-label', label);
    for (const [v, text] of choices) {
      const b = el('button', 'seq-chip' + (r.ticks[key] === v ? ' on' : ''), text);
      b.type = 'button';
      b.dataset.key = key; b.dataset.value = v;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', r.ticks[key] === v ? 'true' : 'false');
      b.onclick = () => { if (r.ticks[key] === v) delete r.ticks[key]; else r.ticks[key] = v; save(); renderSeqPage(); };
      box.append(b);
    }
    row.append(box);
    return row;
  }
  function seqInputs(r, wrap) {
    // 1. the sequence
    const s1 = el('section', 'seq-sec');
    s1.append(el('h3', null, '1. Sequence'));
    const bar = el('div', 'lib-bar');
    const kind = el('select', 'lib-sort');
    kind.id = 'seq-kind';
    kind.setAttribute('aria-label', 'Sequence type');
    kind.append(new Option('DNA', 'dna'), new Option('RNA (U is read as T)', 'rna'));
    kind.value = r.kind;
    kind.onchange = () => { r.kind = kind.value; if (seqUI.records.length && seqUI.parsed) seqUI.records = SeqId.fromParsed(seqUI.parsed, r.kind); seqPick(r, 0); save(); renderSeqPage(); };
    const file = el('input');
    file.type = 'file'; file.accept = SeqFormats.EXTENSIONS.map((x) => '.' + x).join(','); file.hidden = true;
    file.onchange = async () => {
      const f = file.files[0]; file.value = '';
      if (f) await seqLoadFile(r, f);
    };
    const attach = el('button', 'btn', 'Attach a sequence file');
    attach.title = 'FASTA, FASTQ, GenBank, EMBL, Clustal, Stockholm, NEXUS, PHYLIP, GFF3, SAM, AB1 and SCF traces, SnapGene; .gz too. Or drop the file here.';
    attach.id = 'seq-attach';
    attach.onclick = () => file.click();
    bar.append(kind, attach, file);
    s1.append(bar);
    // 3.0.1 test 4: a sequence file dropped on this section is read here, and kept in the Library
    s1.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; s1.classList.add('drop-here'); } });
    s1.addEventListener('dragleave', (e) => { if (!s1.contains(e.relatedTarget)) s1.classList.remove('drop-here'); });
    s1.addEventListener('drop', (e) => {
      s1.classList.remove('drop-here');
      const files = e.dataTransfer ? [...e.dataTransfer.files] : [];
      if (!files.length) return;
      e.preventDefault();
      seqLoadFile(r, files[0]);
      dropToLibrary(files, { quiet: true });
    });
    // or paste: FASTA (lines starting with >) or bare letters
    const pasteBox = el('details', 'seq-paste');
    pasteBox.append(el('summary', null, 'Or paste a sequence'));
    const ta = el('textarea', 'input seq-notes');
    ta.id = 'seq-paste'; ta.placeholder = '>isolate 1\nAGAGTTTGATCCTGGCTCAG…\n\nFASTA, FASTQ, GenBank, EMBL, an alignment, or bare letters'; ta.maxLength = 2000000; ta.spellcheck = false;
    const use = el('button', 'btn', 'Use it');
    use.id = 'seq-use';
    use.onclick = () => { seqUseParsed(r, SeqFormats.parseText(ta.value), 'pasted'); };
    pasteBox.append(ta, use);
    s1.append(pasteBox);
    if (seqUI.records.length > 1) {
      const pick = el('select', 'lib-sort');
      pick.id = 'seq-record';
      pick.setAttribute('aria-label', 'Which sequence');
      seqUI.records.forEach((x, i) => pick.append(new Option(`${x.name} (${x.length} bases${x.meanQ != null ? `, mean Q${x.meanQ}` : ''}${x.error ? ', cannot be used' : ''})`, String(i))));
      pick.value = String(Math.max(0, seqUI.records.findIndex((x) => x.name === r.seqName)));
      pick.onchange = () => { seqPick(r, Number(pick.value)); save(); renderSeqPage(); };
      s1.append(pick);
    }
    const now = seqUI.records.find((x) => x.name === r.seqName);
    s1.append(el('div', 'set-hint seq-seqline', now && now.error ? now.error : r.seq ? `${r.seqName || 'Sequence'}: ${r.seq.length} bases${r.fastaName ? ` from ${r.fastaName}` : ''}` : 'No sequence yet. Without one, untick Genotyping and the checklist is scored on its own.'));
    // 3.0.1 (item 3): what is wrong with the read, before anything is sent. Warnings only; the trim
    // is offered and never applied on its own, so the user always sees what would be removed.
    // 3.0.1 test 4: a FASTQ read or a trace has a quality for each base. Low-quality ends are
    // offered for trimming (Phred 20, a window of four), never cut on their own.
    if (r.seq && now && now.qual && !r.untrimmed && now.seq === r.seq) {
      const tq = SeqFormats.qualityTrim(now.seq, now.qual, SEQ_TRIM_Q, SEQ_TRIM_WINDOW);
      const bar = el('div', 'lib-bar seq-qc-bar');
      bar.append(el('span', 'set-hint', `Mean quality Q${now.meanQ}${now.meanQ < SEQ_TRIM_Q ? ' (low: under Q20, about 1 base in 100 may be wrong)' : ''}.`));
      if (tq.seq.length && tq.seq.length < now.seq.length && tq.seq.length >= 50) {
        const cut = el('button', 'btn', `Trim low-quality ends (${now.seq.length} → ${tq.seq.length} bases)`);
        cut.id = 'seq-qtrim';
        cut.type = 'button';
        cut.title = `Cuts from each end while four bases in a row average under Q${SEQ_TRIM_Q}: ${tq.cut5} from the start, ${tq.cut3} from the end.`;
        cut.onclick = () => {
          if (r.status === 'running' || r.status === 'waiting') return toast('The search is running. Stop it first.');
          r.untrimmed = r.seq; r.seq = tq.seq; r.trimmedBy = `low-quality ends (under Q${SEQ_TRIM_Q})`;
          save(); renderSeqPage();
        };
        bar.append(cut);
      }
      s1.append(bar);
    }
    if (r.seq) {
      const qc = SeqId.qcSequence(r.seq);
      for (const warning of qc.warnings) s1.append(el('div', 'wx-offline seq-qc', '⚠ ' + warning));
      if (qc.primers.length && qc.trimmed !== r.seq && qc.trimmed.length >= 50) {
        const bar = el('div', 'lib-bar seq-qc-bar');
        const cut = el('button', 'btn', `Trim the primer${qc.primers.length === 1 ? '' : 's'} (${r.seq.length} → ${qc.trimmed.length} bases)`);
        cut.id = 'seq-trim';
        cut.type = 'button';
        cut.onclick = () => {
          if (r.status === 'running' || r.status === 'waiting') return toast('The search is running. Stop it first.');
          r.untrimmed = r.seq; // keep what was pasted, so the trim can be undone
          r.seq = qc.trimmed;
          r.trimmedBy = qc.primers.map((p) => p.name).join(', ');
          save();
          renderSeqPage();
          toast(`Trimmed ${qc.primers.map((p) => p.name).join(' and ')}.`, { label: 'Undo', fn: () => { r.seq = r.untrimmed; delete r.untrimmed; delete r.trimmedBy; save(); renderSeqPage(); } });
        };
        bar.append(cut, el('span', 'set-hint', 'Primer bases are the primer\u2019s own sequence, not the organism\u2019s.'));
        s1.append(bar);
      }
      if (r.untrimmed) {
        const back = el('button', 'btn ghost', `Put ${r.trimmedBy || 'the primers'} back (${r.untrimmed.length} bases)`);
        back.id = 'seq-untrim';
        back.type = 'button';
        back.onclick = () => { r.seq = r.untrimmed; delete r.untrimmed; delete r.trimmedBy; save(); renderSeqPage(); };
        s1.append(el('div', 'set-hint seq-trimmed', `Trimmed: ${r.trimmedBy || 'primers'} removed.`), back);
      }
    }
    // 2. where to search, and how to answer
    const s2 = el('section', 'seq-sec');
    s2.append(el('h3', null, '2. Search'));
    const bar2 = el('div', 'lib-bar');
    const db = el('select', 'lib-sort');
    db.id = 'seq-db';
    db.setAttribute('aria-label', 'Database');
    for (const [v, l] of SEQ_DATABASES) db.append(new Option(l, v));
    db.value = SEQ_DATABASES.some((d) => d[0] === r.database) ? r.database : SEQ_DATABASES[0][0];
    db.onchange = () => { r.database = db.value; save(); };
    const lcaBox = el('label', 'seq-lca');
    const lc = el('input'); lc.type = 'checkbox'; lc.checked = r.lca; lc.id = 'seq-lca';
    lc.onchange = () => { r.lca = lc.checked; save(); renderSeqPage(); };
    lcaBox.append(lc, el('span', null, 'Common-ancestry check (one best answer)'));
    bar2.append(db, lcaBox);
    s2.append(bar2);
    // 3. the typing checklist
    const s3 = el('section', 'seq-sec');
    s3.append(el('h3', null, '3. Typing checklist'));
    for (const [m, label, what] of SeqTraits.METHODS) {
      const head = el('label', 'seq-method');
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!r.methods[m]; cb.dataset.method = m;
      cb.onchange = () => { r.methods[m] = cb.checked; save(); renderSeqPage(); };
      head.append(cb, el('b', null, label), el('span', 'set-hint', what));
      s3.append(head);
      if (!r.methods[m] || m === 'geno') continue;
      const box = el('div', 'seq-opts');
      let group = '';
      for (const [key, olabel, choices, scored, inGroup] of SeqTraits.OPTIONS[m] || []) {
        if (inGroup && inGroup !== group) { group = inGroup; box.append(el('h4', 'seq-group', inGroup)); }
        box.append(seqChoices(r, key, olabel, choices, scored));
      }
      if (m === 'bio') box.append(seqApiBox(r));
      if (m === 'sero' || m === 'bio') {
        const t = el('textarea', 'input seq-notes');
        t.placeholder = m === 'sero' ? 'Other antigens (e.g. O157:H7)' : 'Biovar reactions'; t.maxLength = 2000; t.value = r.notes;
        t.onchange = () => { r.notes = t.value; save(); };
        box.append(t);
      }
      s3.append(box);
    }
    const go = el('div', 'lib-bar seq-go');
    const run = el('button', 'btn primary', r.methods.geno ? (r.result ? 'Search again' : 'Search and score') : 'Score the checklist');
    run.id = 'seq-run';
    run.disabled = ['submitting', 'waiting', 'fetching'].includes(r.status);
    run.onclick = () => (r.methods.geno ? seqStart(r) : seqScore(r));
    go.append(run);
    if (r.methods.geno && r.result) {
      const again = el('button', 'btn ghost', 'Score again (no new search)');
      again.id = 'seq-rescore';
      again.onclick = () => { r.status = 'done'; save(); renderSeqPage(); };
      go.append(again);
    }
    go.append(el('span', 'set-hint', r.methods.geno ? 'The sequence goes to NCBI; the checklist stays here.' : 'Nothing leaves this computer.'));
    wrap.append(s1, s2, s3, go);
  }
  // Biotyping: which API strip, its profile, and apiweb's identification (kept on the strip)
  function seqApiBox(r) {
    const box = el('div', 'seq-api');
    const strips = lab().api || [];
    const pick = el('select', 'input');
    pick.setAttribute('aria-label', 'API strip');
    pick.append(new Option('No API strip', ''));
    for (const s of strips.slice(0, 200)) { const prof = LabCalc.apiProfile(s.strip, s.results); pick.append(new Option(`${s.name}${prof ? ` · ${prof}` : ''}`, s.id)); }
    pick.value = strips.some((s) => s.id === r.apiStrip) ? r.apiStrip : '';
    pick.onchange = () => { r.apiStrip = pick.value; save(); renderSeqPage(); };
    const row = el('div', 'lab-row');
    const make = el('button', 'btn ghost wg-mini', strips.length ? 'API strips…' : 'Read a strip in Lab › API strips');
    make.onclick = () => { labUI.apiId = r.apiStrip || null; goLab('api'); };
    row.append(el('span', 'set-hint', 'API strip'), pick, make);
    box.append(row);
    const s = strips.find((x) => x.id === r.apiStrip);
    if (s) {
      box.append(labApiIdents(s, () => renderSeqPage()));
      // narrowing: only the genera apiweb named are kept in the result (2.7 test 5)
      const named = SeqId.apiGenera(s.idents);
      const l = el('label', 'seq-method');
      const cb = el('input'); cb.type = 'checkbox'; cb.id = 'seq-api-narrow';
      cb.checked = !!r.apiNarrow; cb.disabled = !named.length;
      cb.onchange = () => { r.apiNarrow = cb.checked; save(); renderSeqPage(); };
      l.append(cb, el('b', null, 'Narrow the results to this strip'), el('span', 'set-hint', named.length ? `Only ${named.join(', ')} is kept, in the list and in the species. Nothing is dropped if none of them matches.` : 'Type apiweb’s identification above first.'));
      box.append(l);
    }
    return box;
  }
  const seqApiIds = (r) => { const s = r.apiStrip && (lab().api || []).find((x) => x.id === r.apiStrip); return s ? SeqId.cleanApiIds(s.idents) : []; };
  function seqPick(r, i) {
    const x = seqUI.records[i];
    if (!x) return;
    r.seqName = x.name;
    r.seq = x.error ? '' : x.seq;
  }
  /** A new Sequence ID run with one sequence ({ name, seq, from }), opened. */
  function seqNewRun({ name, seq, from }) {
    const c = SeqId.cleanSeq(seq, 'dna');
    if (!c.seq) return toast(c.error || 'That sequence cannot be searched.');
    if (seqRuns().length >= SEQ_RUNS_MAX) return toast(`That is ${SEQ_RUNS_MAX} runs. Delete one first.`);
    const r = cleanSeqRuns([{ id: uid(), name: String(name || '').slice(0, 80) || `Run ${seqRuns().length + 1}`, created: new Date().toISOString(), seq: c.seq, seqName: String(name || '').slice(0, 120), fastaName: from }])[0];
    seqRuns().unshift(r); seqUI.id = r.id; seqUI.records = []; seqUI.parsed = null;
    save(); goLab('seqid');
  }
  async function seqLoadFile(r, f) {
    if (f.size > SEQ_FILE_MAX) return toast(`That file is over ${Math.round(SEQ_FILE_MAX / 1048576)} MB. For one search, take the reads you want into a smaller file.`);
    try { seqUseParsed(r, await seqReadFile(f), f.name); } catch (e) { toast('Could not read that file: ' + (e.message || e)); }
  }
  const pct = (v) => `${Math.round(v * 100)}%`;
  // a moment as a clock time, with the day when it is not today: "05:31" or "05:31 on Mon 21 Dec"
  function seqWhen(ms, now) {
    const d = new Date(ms), t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === new Date(now).toDateString() ? t : `${t} on ${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;
  }
  // 3.0.1 test 4: the next check and NCBI's own estimate, each in h/min/s and as a clock time
  function seqWaitText(r, now) {
    const next = Math.max(now + 5000, SeqId.nextCheckAt(r, seqPollMs));
    const ready = (Number(r.submitted) || now) + (Number(r.rtoe) || 0) * 1000;
    const est = ready > now + 5000 ? ` NCBI estimates it will be ready in about ${SeqId.span(ready - now)}, at ${seqWhen(ready, now)}.` : ' NCBI expected it to be ready by now.';
    return `Next check in ${SeqId.span(next - now)}, at ${seqWhen(next, now)}.${est} NCBI asks for at most one check a minute; it may well finish sooner. You can leave this page.`;
  }
  function seqResults(r, wrap) {
    const sec = el('section', 'seq-sec seq-results');
    sec.append(el('h3', null, 'Result'));
    const st = el('div', 'seq-status');
    st.id = 'seq-status';
    if (['submitting', 'waiting', 'fetching'].includes(r.status)) {
      st.textContent = SEQ_STATUS[r.status] + (r.status === 'waiting' ? ` ${seqWaitText(r, Date.now())}` : '');
      sec.append(st); wrap.append(sec); return;
    }
    if (r.status === 'failed') { st.textContent = r.error || 'Stopped.'; st.classList.add('bad'); sec.append(st); wrap.append(sec); return; }
    if (r.status !== 'done' || !r.result) { st.textContent = 'Not run yet.'; sec.append(st); wrap.append(sec); return; }
    const res = r.result;
    const out = SeqId.rank({ search: r.methods.geno ? res : null, lineages: res.lineages, ticks: r.ticks, methods: r.methods, table: seqTable(), apiIds: seqApiIds(r), narrow: !!r.apiNarrow });
    // what the tests read back (heliumDiagnostics.seqOut). Only the few fields they need, so a run
    // that is deleted afterwards is not kept alive by its result hanging here.
    seqUI.lastOut = { missing: [...out.missing], conflicts: [...out.conflicts], top: (out.candidates[0] || {}).genus || '' };
    if (out.narrowed && out.narrowed.worked) sec.append(el('div', 'set-hint seq-narrowed', `Narrowed to the API strip: ${out.narrowed.genera.join(', ')} only (${out.narrowed.removed} other ${out.narrowed.removed === 1 ? 'genus was' : 'genera were'} left out). Untick “Narrow the results to this strip” to see them.`));
    if (r.methods.geno && !res.hits.length) sec.append(el('div', 'wx-offline', 'BLAST found no matches for this sequence in that database. Try the other database, or check the sequence.'));
    // 3.0.1 (item 1): a genus the sequence found that Helium holds no traits for. Its bench ticks
    // cannot be scored, so say it rather than let the ranking look as if they counted.
    if (out.missing && out.missing.length) {
      const bench = ['pheno', 'morpho', 'sero', 'resisto'].filter((m) => r.methods[m]);
      const names = out.missing.slice(0, 6).join(', ') + (out.missing.length > 6 ? `, and ${out.missing.length - 6} more` : '');
      const which = out.missing.length === 1 ? 'is not in' : 'are not in';
      const ticks = bench.length
        ? ` Your ${bench.map((m) => (SeqTraits.METHODS.find((x) => x[0] === m) || [m, m])[1]).join(', ')} ticks could not be used for ${out.missing.length === 1 ? 'it' : 'them'}, so `
        : ' So ';
      sec.append(el('div', 'wx-offline seq-missing', `⚠ ${names} ${which} Helium's trait table.${ticks}${out.missing.length === 1 ? 'its' : 'their'} place in the ranking rests on the sequence alone. You can add ${out.missing.length === 1 ? 'it' : 'them'} in Lab › Trait table.`));
    }
    for (const c of out.conflicts) sec.append(el('div', 'wx-offline seq-conflict', '⚠ ' + c));
    if (r.methods.geno && res.hits.length && r.lca && out.lca) {
      const a = out.lca;
      const line = el('div', 'seq-lca-line');
      line.id = 'seq-lca-result';
      line.append(el('b', null, a.name ? `Common ancestry: ${a.rank} ${a.name}` : 'The top hits share no named rank.'),
        el('span', 'set-hint', ` from the ${a.hits} top hit${a.hits === 1 ? '' : 's'} (bit score within 2% of the best).${a.members.length > 1 ? ` Could not separate: ${a.members.slice(0, 8).join(', ')}${a.members.length > 8 ? '…' : ''}.` : ''}`));
      sec.append(line);
    }
    // 3.0.1 (item 4): each half of the read on its own, to catch a chimera or a mixed culture
    if (r.methods.geno && res.hits.length && r.seq) sec.append(renderChimera(r));
    // 3.0.1 (item 6): a housekeeping gene beside the 16S result, never folded into its score
    if (r.methods.geno) sec.append(renderMarker(r));
    // most likely species (2.7 test 2): BLAST, the API strip and the genus typing together
    const sp = SeqId.rankSpecies({ search: r.methods.geno ? res : null, genusRank: out, apiIds: seqApiIds(r), methods: r.methods, narrow: !!r.apiNarrow });
    if (sp.species.length) {
      const box = el('div', 'seq-species');
      box.id = 'seq-species';
      box.append(el('h4', null, 'Most likely species'));
      for (const c of sp.conflicts) box.append(el('div', 'wx-offline seq-conflict', '⚠ ' + c));
      // 3.0.1 (item 2): 16S cannot decide inside these groups, whatever the identity numbers say
      for (const g of sp.unresolved) box.append(el('div', 'wx-offline seq-unresolved', '⚠ ' + g.note));
      for (const n of sp.notes) box.append(el('p', 'set-hint seq-note', n));
      const names = { geno: 'Sequence', bio: 'API strip', typing: 'Typing' };
      sp.species.slice(0, 6).forEach((c, i) => {
        const row = el('details', 'seq-cand seq-sp' + (i === 0 ? ' top' : ''));
        row.open = i === 0;
        const sum = el('summary');
        sum.append(el('span', 'seq-n', String(i + 1)), el('b', 'seq-genus', c.species), el('span', 'seq-score', pct(c.combined)));
        if (c.confidence) sum.append(el('span', `seq-conf seq-${c.confidence.toLowerCase()}`, `${c.confidence} confidence`));
        row.append(sum);
        row.append(el('div', 'set-hint', Object.entries(c.parts).map(([m, v]) => `${names[m] || m} ${pct(v)}`).join(' · ')));
        if (c.best) row.append(el('div', 'set-hint', `Best hit: ${c.best.title} (${c.best.identity}% identity over ${c.best.cover}%)`));
        if (c.api) row.append(el('div', 'seq-ok', `apiweb: ${c.api.name}${c.api.pid != null ? `, ${c.api.pid}% ID` : ''}${c.api.t != null ? `, T ${c.api.t}` : ''}`));
        if (c.strains.length) row.append(el('div', 'set-hint', `Closest strains in BLAST: ${c.strains.join(', ')}. 16S rarely tells strains apart; typing a strain needs more (MLST, whole genome).`));
        box.append(row);
      });
      sec.append(box);
    }
    // the ranked "possibly" list
    const list = el('div', 'seq-rank');
    list.id = 'seq-rank';
    const shown = out.candidates.filter((c) => c.combined > 0).slice(0, 10);
    if (!shown.length) list.append(el('p', 'set-hint', 'Nothing to rank yet: tick some observations, or run the search.'));
    shown.forEach((c, i) => {
      const row = el('details', 'seq-cand' + (i === 0 ? ' top' : ''));
      const sum = el('summary');
      sum.append(el('span', 'seq-n', String(i + 1)), el('b', 'seq-genus', c.genus), el('span', 'seq-score', pct(c.combined)));
      if (c.confidence) sum.append(el('span', `seq-conf seq-${c.confidence.toLowerCase()}`, `${c.confidence} confidence`));
      if (!c.inTable && Object.keys(c.parts).length > (c.parts.geno !== undefined ? 1 : 0)) sum.append(el('span', 'set-hint', ' (no trait data for this genus)'));
      row.append(sum);
      const parts = Object.entries(c.parts).map(([m, v]) => `${(SeqTraits.METHODS.find((x) => x[0] === m) || [m, m])[1]} ${pct(v)}`).join(' · ');
      row.append(el('div', 'set-hint', `Possibly ${c.genus}${c.best ? ` (best hit: ${c.best.sciname || c.best.title}, ${c.best.identity}% identity over ${c.best.cover}% of the sequence)` : ''}. ${parts}`));
      if (c.matched.length) row.append(el('div', 'seq-ok', 'Matched: ' + c.matched.join('; ')));
      if (c.mismatched.length) row.append(el('div', 'seq-no', 'Did not match: ' + c.mismatched.join('; ')));
      if (c.nodata.length) row.append(el('div', 'set-hint', 'No data: ' + c.nodata.join('; ')));
      list.append(row);
    });
    if (sp.species.length) list.prepend(el('h4', null, 'By genus'));
    sec.append(list, el('p', 'set-hint', 'Typical traits by genus; exceptions exist. Species come from the sequence and from apiweb’s identification of an API strip; Helium has no species reaction table of its own. A research and teaching aid, not a clinical diagnostic.'));
    // the BLAST result (always there with a search; open when the common-ancestry check is off):
    // Descriptions, Graphic summary, Alignments and Taxonomy, as on NCBI's page (39b-seqid-views.js)
    if (r.methods.geno && res.hits.length) sec.append(seqBlastViews(r, res));
    wrap.append(sec);
  }
  // ---- 3.0.1 (item 4): a cheap chimera check ----
  // A chimeric read (two organisms' DNA joined by PCR, usually from a mixed culture) gives
  // confident, wrong hits and nothing flags it. Proper tools need a reference database and local
  // compute; this does not: BLAST each half on its own and see whether the two halves name the same
  // genus. Two more searches, so it costs a few minutes under NCBI's rate rules.
  const CHIM_MIN_BASES = 600; // under this each half is too short for its genus call to mean anything
  const CHIM_HALF_MIN = 250;

  /** The genus of the best hit of a result, by bit score. '' when there is nothing to go on. */
  function chimTopGenus(hits, lineages) {
    const best = [...(hits || [])].sort((a, b) => (Number(b.bits) || 0) - (Number(a.bits) || 0))[0];
    return best ? { genus: SeqId.genusOf(best, lineages) || '', hit: best } : { genus: '', hit: null };
  }
  function chimStart(r) {
    if (!api || !api.seqBlastPut) return toast('This needs the desktop app.');
    if (!r.seq || r.seq.length < CHIM_MIN_BASES) return toast(`A chimera check needs at least ${CHIM_MIN_BASES} bases, so each half is worth searching.`);
    const mid = Math.floor(r.seq.length / 2);
    const halves = [r.seq.slice(0, mid), r.seq.slice(mid)];
    if (halves.some((h) => h.length < CHIM_HALF_MIN)) return toast('The halves would be too short to search.');
    // the run's database as it was chosen: seqStart overwrites r.database with whatever NCBI fell
    // back to, and blast_put refuses that spelling when it is sent back in
    const db = SEQ_DATABASES.some((d) => d[0] === r.database) ? r.database : SEQ_DATABASES[0][0];
    askConfirm(`Both halves of this read are sent to NCBI as two more searches, against ${((SEQ_DATABASES.find((d) => d[0] === db) || [])[1] || db)}. NCBI allows one request every 10 seconds and one check a minute, so this takes a few minutes.`, 'Check for a chimera', async () => {
      r.chim = {
        status: 'running',
        at: Date.now(),
        halves: halves.map((seq, i) => ({ seq, part: i === 0 ? 'first' : 'second', status: 'draft', rid: '', rtoe: 0, submitted: 0, lastPoll: 0, genus: '', identity: null, error: '' })),
      };
      save(); renderSeqIfShown();
      for (const half of r.chim.halves) {
        try {
          const got = await api.seqBlastPut(half.seq, db, seqEmail());
          Object.assign(half, { status: 'waiting', rid: got.rid, rtoe: got.rtoe, submitted: Date.now(), lastPoll: 0 });
        } catch (e) {
          Object.assign(half, { status: 'failed', error: seqError(e) });
        }
        save(); renderSeqIfShown();
      }
      chimFinish(r);
      seqSchedule();
    });
  }
  /** One waiting half, when its time has come. Called from seqTick, under the same rate rules. */
  async function chimPoll(r, half) {
    const st = await api.seqBlastStatus(half.rid);
    if (st.status === 'READY') {
      const res = await api.seqBlastResult(half.rid);
      const hits = (res.hits || []).slice(0, SEQ_LIST_MAX);
      let lineages = {};
      try { lineages = await api.seqTaxonomy([...new Set(hits.map((h) => h.taxid).filter(Boolean))], seqEmail()); } catch { /* the names alone still give a genus */ }
      const top = chimTopGenus(hits, lineages);
      Object.assign(half, { status: 'done', genus: top.genus, identity: top.hit ? Number(top.hit.identity) : null, title: top.hit ? top.hit.title : '' });
    } else if (st.status === 'NOHITS') {
      Object.assign(half, { status: 'done', genus: '', identity: null });
    } else if (st.status === 'FAILED' || st.status === 'UNKNOWN') {
      Object.assign(half, { status: 'failed', error: st.status === 'UNKNOWN' ? 'NCBI no longer has that search.' : 'NCBI could not finish that search.' });
    }
  }
  /** Once both halves are in, what they say about the read. */
  function chimFinish(r) {
    const c = r.chim;
    if (!c || c.status !== 'running') return;
    if (c.halves.some((h) => h.status === 'waiting' || h.status === 'draft')) return;
    const failed = c.halves.filter((h) => h.status === 'failed');
    if (failed.length) {
      c.status = 'failed';
      c.verdict = `The check could not finish: ${failed.map((h) => `${h.part} half — ${h.error}`).join('; ')}`;
      save();
      return;
    }
    const [a, b] = c.halves;
    c.status = 'done';
    if (!a.genus || !b.genus) {
      c.agree = null;
      c.verdict = `One half matched nothing, so the halves cannot be compared (first half: ${a.genus || 'no match'}, second half: ${b.genus || 'no match'}).`;
    } else if (a.genus === b.genus) {
      c.agree = true;
      c.verdict = `Both halves match ${a.genus}, so nothing here suggests a chimera. This does not rule one out: two strains of one genus would look the same.`;
    } else {
      c.agree = false;
      c.verdict = `The halves disagree: the first matches ${a.genus} and the second ${b.genus}. The read may be chimeric, or the culture mixed. Re-streak for single colonies and sequence again before trusting this identification.`;
    }
    save();
  }
  function renderChimera(r) {
    const box = el('div', 'seq-chim');
    box.id = 'seq-chim';
    const c = r.chim;
    if (!c) {
      const b = el('button', 'btn', 'Check for a chimera');
      b.id = 'seq-chim-run';
      b.type = 'button';
      b.onclick = () => chimStart(r);
      box.append(b, el('span', 'set-hint', ` Searches each half of the read on its own and compares the genus each one names. Two more searches at NCBI, a few minutes. Needs ${CHIM_MIN_BASES}+ bases.`));
      return box;
    }
    const line = el('div', c.status === 'done' && c.agree === false ? 'wx-offline seq-chim-bad' : 'set-hint');
    line.id = 'seq-chim-result';
    if (c.status === 'running') {
      const waiting = c.halves.filter((h) => h.status === 'waiting' || h.status === 'draft').length;
      line.textContent = `Chimera check: ${2 - waiting} of 2 halves done. NCBI is checked once a minute, so this takes a few minutes. You can leave this page.`;
    } else {
      line.textContent = `${c.status === 'done' && c.agree === false ? '⚠ ' : ''}${c.verdict}`;
    }
    box.append(line);
    if (c.status !== 'running') {
      for (const h of c.halves) {
        box.append(el('div', 'set-hint', `The ${h.part} half (${h.seq.length} bases): ${h.status === 'failed' ? h.error : h.genus ? `${h.genus}${h.identity != null ? `, ${h.identity}% identity` : ''}` : 'no match'}`));
      }
      const again = el('button', 'btn ghost', 'Check again');
      again.id = 'seq-chim-again';
      again.type = 'button';
      again.onclick = () => { delete r.chim; save(); renderSeqIfShown(); };
      box.append(again);
    }
    return box;
  }

  // ---- 3.0.1 (item 6): a second marker gene ----
  // When 16S stops at the genus, the usual next step is a housekeeping gene. NCBI has no database
  // for rpoB, gyrB or tuf: they are searched against the general database. Combining two markers
  // into one score needs weights nobody has calibrated, so both are shown and the user judges.
  const MARKER_GENES = [
    ['rpoB', 'rpoB (RNA polymerase β)'],
    ['gyrB', 'gyrB (DNA gyrase β)'],
    ['tuf', 'tuf (elongation factor Tu)'],
    ['ITS', 'ITS (internal transcribed spacer)'],
    ['other', 'Another gene'],
  ];
  const MARKER_DB = 'core_nt'; // the general database: there is none for these genes

  function markerStart(r, label, raw) {
    if (!api || !api.seqBlastPut) return toast('This needs the desktop app.');
    const cleaned = SeqId.cleanSeq(raw, 'dna');
    if (cleaned.error) return toast(cleaned.error);
    if (cleaned.seq.length < 200) return toast('A marker gene read under 200 bases is not worth searching.');
    if (!state.settings.seqConsent) return toast('Run the 16S search first: that is where Helium asks about sending sequences to NCBI.');
    r.marker = { label, seq: cleaned.seq, status: 'submitting', rid: '', rtoe: 0, submitted: 0, lastPoll: 0, result: null, error: '', at: Date.now() };
    save(); renderSeqIfShown();
    (async () => {
      try {
        const got = await api.seqBlastPut(cleaned.seq, MARKER_DB, seqEmail());
        Object.assign(r.marker, { status: 'waiting', rid: got.rid, rtoe: got.rtoe, submitted: Date.now(), lastPoll: 0 });
      } catch (e) {
        Object.assign(r.marker, { status: 'failed', error: seqError(e) });
      }
      save(); seqSchedule(); renderSeqIfShown();
    })();
  }
  /** One waiting marker search, when its time has come. Called from seqTick. */
  async function markerPoll(r) {
    const m = r.marker;
    const st = await api.seqBlastStatus(m.rid);
    if (st.status === 'READY') {
      const res = await api.seqBlastResult(m.rid);
      const hits = (res.hits || []).slice(0, SEQ_LIST_MAX);
      let lineages = {};
      try { lineages = await api.seqTaxonomy([...new Set(hits.map((h) => h.taxid).filter(Boolean))], seqEmail()); } catch { /* names alone still give a genus */ }
      Object.assign(m, { status: 'done', result: { hits, lineages, queryLen: res.queryLen, at: Date.now() } });
    } else if (st.status === 'NOHITS') {
      Object.assign(m, { status: 'done', result: { hits: [], lineages: {}, queryLen: m.seq.length, at: Date.now() } });
    } else if (st.status === 'FAILED' || st.status === 'UNKNOWN') {
      Object.assign(m, { status: 'failed', error: st.status === 'UNKNOWN' ? 'NCBI no longer has that search.' : 'NCBI could not finish that search.' });
    }
  }
  /** What the marker says, and whether it agrees with the 16S genus. */
  function markerVerdict(r) {
    const m = r.marker;
    if (!m || m.status !== 'done' || !m.result) return null;
    const top = chimTopGenus(m.result.hits, m.result.lineages);
    const species = top.hit ? SeqId.speciesOfHit(top.hit) : '';
    const sixteen = r.result && r.result.hits && r.result.hits.length ? chimTopGenus(r.result.hits, r.result.lineages) : { genus: '' };
    const agree = top.genus && sixteen.genus ? top.genus === sixteen.genus : null;
    return {
      genus: top.genus,
      species,
      identity: top.hit ? Number(top.hit.identity) : null,
      cover: top.hit ? Number(top.hit.cover) : null,
      title: top.hit ? top.hit.title : '',
      sixteen: sixteen.genus,
      agree,
    };
  }
  function renderMarker(r) {
    const box = el('details', 'seq-marker');
    box.id = 'seq-marker';
    box.open = !!r.marker;
    box.append(el('summary', null, `Second marker gene${r.marker ? `: ${r.marker.label}` : ''}`));
    const m = r.marker;
    if (!m) {
      box.append(el('p', 'set-hint', 'When 16S reaches the genus but not the species, a housekeeping gene usually decides. NCBI has no database for these genes, so the read is searched against the general nucleotide database. The two results are shown side by side and are not combined into one score: the weights for that have not been calibrated.'));
      const form = el('form', 'seq-marker-form');
      const pick = el('select', 'lib-sort');
      pick.id = 'seq-marker-gene';
      pick.setAttribute('aria-label', 'Which gene');
      for (const [v, label] of MARKER_GENES) pick.append(new Option(label, v));
      const text = el('textarea', 'plain-input seq-marker-seq');
      text.id = 'seq-marker-seq';
      text.rows = 3;
      text.placeholder = 'Paste the marker sequence (DNA)';
      text.setAttribute('aria-label', 'Marker sequence');
      const go = el('button', 'btn primary', 'Search this gene');
      go.id = 'seq-marker-run';
      go.type = 'submit';
      form.append(pick, text, go);
      form.onsubmit = (e) => { e.preventDefault(); markerStart(r, pick.value === 'other' ? 'Other gene' : pick.value, text.value); };
      box.append(form);
      return box;
    }
    const line = el('div', 'set-hint');
    line.id = 'seq-marker-result';
    if (m.status === 'submitting' || m.status === 'waiting') {
      line.textContent = `${m.label}: ${m.seq.length} bases, searching at NCBI… (checked once a minute).`;
      box.append(line);
    } else if (m.status === 'failed') {
      line.textContent = `${m.label}: ${m.error}`;
      line.className = 'wx-offline';
      box.append(line);
    } else {
      const v = markerVerdict(r);
      if (!v || !v.genus) {
        line.textContent = `${m.label}: no match in the general database.`;
      } else {
        line.textContent = `${m.label}: ${v.species || v.genus}${v.identity != null ? `, ${v.identity}% identity over ${v.cover}%` : ''}.`;
        const say = v.agree === null
          ? 'The 16S search named no genus, so there is nothing to compare it with.'
          : v.agree
            ? `This agrees with the 16S result (${v.sixteen}). Where 16S stopped at the genus, this gene's species is usually the better answer.`
            : `⚠ This does not agree with the 16S result (${v.sixteen} from 16S, ${v.genus} from ${m.label}). Check the culture is pure and that both reads came from the same isolate.`;
        box.append(line, el('div', v.agree === false ? 'wx-offline seq-marker-clash' : 'set-hint', say));
      }
      if (!box.contains(line)) box.append(line);
      box.append(el('div', 'set-hint', 'The two markers are not combined into one score; weights for that need calibrating against isolates with a known answer first.'));
      const again = el('button', 'btn ghost', 'Search another gene');
      again.id = 'seq-marker-again';
      again.type = 'button';
      again.onclick = () => { delete r.marker; save(); renderSeqIfShown(); };
      box.append(again);
    }
    return box;
  }

  // ---- 3.0.1 (item 7): the trait table, extended by hand and shared ----
  // Built-in genera live in traits.js; the user's live in settings.prefs.traitTable (state.settings
  // .traitTable in the page) and are merged over
  // them when anything is ranked. A built-in can be overridden but never deleted, and a reset
  // brings it back.
  // 3.0.1 test 5: the table is read-only until Enable editing is pressed, so a stray click can
  // never change a reference value. The switch is for this session only: it is off again next time.
  const traitUI = { open: '', adding: false, filter: '', error: '', editing: false };
  /** What the user has added or overridden, cleaned. */
  const traitUser = () => SeqTraits.cleanTable(state.settings.traitTable);
  /** The table the ranking reads: built-ins with the user's merged over them. */
  const seqTable = () => SeqTraits.tableWith(state.settings.traitTable);
  function traitCommit(table) {
    state.settings.traitTable = SeqTraits.cleanTable(table);
    save();
  }
  /** Every genus in the merged table, sorted, with where it came from. */
  function traitList() {
    const user = state.settings.traitTable;
    const names = [...new Set([...Object.keys(SeqTraits.BUILT_IN), ...Object.keys(traitUser().genera)])].sort();
    const f = traitUI.filter.trim().toLowerCase();
    return names.filter((n) => !f || n.toLowerCase().includes(f)).map((name) => ({ name, origin: SeqTraits.originOf(name, user) }));
  }
  /** The entry shown in the editor: the user's if there is one, else the built-in, else empty. */
  function traitEntry(name) {
    const mine = traitUser().genera[name];
    if (mine) return JSON.parse(JSON.stringify(mine));
    const built = SeqTraits.BUILT_IN[name];
    return built ? JSON.parse(JSON.stringify(built)) : {};
  }
  /** Saves an entry under `name`, overriding a built-in if that is what it is. */
  function traitSave(name, entry) {
    const t = traitUser();
    t.genera[name] = entry;
    traitCommit(t);
  }
  /** Removes the user's entry: a built-in comes back, an added genus goes. */
  function traitReset(name) {
    const t = traitUser();
    delete t.genera[name];
    traitCommit(t);
    if (!SeqTraits.BUILT_IN[name] && traitUI.open === name) traitUI.open = '';
  }
  // the label and the choices of a trait key, from OPTIONS
  function traitKeyInfo(key) {
    for (const [method, opts] of Object.entries(SeqTraits.OPTIONS)) {
      const hit = opts.find((o) => o[0] === key);
      if (hit) return { method, label: hit[1], choices: hit[2] };
    }
    return { method: '', label: key, choices: [] };
  }
  const TOLERANCE_CHOICES = [['grows', 'Grows (tolerant)'], ['inhibited', 'Inhibited']];

  /** One trait row: not set / one value / several / variable, as buttons. */
  function traitRow(entry, key, onChange, locked) {
    const info = traitKeyInfo(key);
    const isTol = (SeqTraits.TOLERANCE_KEYS || []).includes(key);
    const choices = isTol ? TOLERANCE_CHOICES : info.choices;
    const row = el('div', 'tt-row');
    row.append(el('div', 'tt-key', info.label));
    const vals = el('div', 'tt-vals');
    const now = entry[key];
    const has = (v) => (Array.isArray(now) ? now.includes(v) : now === v);
    for (const [v, label] of choices) {
      const b = el('button', 'seq-chip' + (has(v) ? ' on' : ''), label);
      b.type = 'button';
      b.dataset.ttKey = key;
      b.dataset.ttValue = v;
      b.title = locked ? 'Press Enable editing to change this' : 'Click to add, click again to remove. Several values mean any of them is typical.';
      b.disabled = locked;
      b.onclick = () => {
        const cur = entry[key];
        let next;
        if (cur === 'var') next = [v];
        else if (Array.isArray(cur)) next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
        else if (cur === v) next = [];
        else if (cur) next = [cur, v];
        else next = [v];
        if (!next.length) delete entry[key];
        else entry[key] = next.length === 1 ? next[0] : next;
        onChange();
      };
      vals.append(b);
    }
    const varb = el('button', 'seq-chip' + (now === 'var' ? ' on' : ''), 'Variable');
    varb.type = 'button';
    varb.dataset.ttKey = key;
    varb.dataset.ttValue = 'var';
    varb.title = 'Species or strains differ: this trait is counted but neither matches nor mismatches.';
    varb.disabled = locked;
    varb.onclick = () => { if (entry[key] === 'var') delete entry[key]; else entry[key] = 'var'; onChange(); };
    vals.append(varb);
    if (now !== undefined && !locked) {
      const clear = el('button', 'btn ghost tt-clear', 'Not known');
      clear.type = 'button';
      clear.onclick = () => { delete entry[key]; onChange(); };
      vals.append(clear);
    }
    row.append(vals);
    return row;
  }

  function renderTraitEditor(name) {
    const box = el('div', 'tt-editor');
    box.id = 'tt-editor';
    const origin = SeqTraits.originOf(name, state.settings.traitTable);
    const entry = traitEntry(name);
    const head = el('div', 'lib-bar');
    head.append(el('h3', 'lab-h', name), el('span', `tt-origin tt-${origin.replace(/[^a-z]/g, '')}`, origin === 'built-in' ? 'Built in' : origin === 'overridden' ? 'Built in, changed by you' : 'Added by you'));
    box.append(head);
    const locked = !traitUI.editing;
    box.classList.toggle('locked', locked);
    const redraw = () => { traitSave(name, SeqTraits.cleanEntry(entry)); renderLab(); };
    for (const key of SeqTraits.TRAIT_KEYS.keys()) box.append(traitRow(entry, key, redraw, locked));
    // intrinsic resistance: only what a genus is normally resistant to counts
    const res = el('div', 'tt-row');
    res.append(el('div', 'tt-key', 'Intrinsically resistant to'));
    const rvals = el('div', 'tt-vals');
    for (const key of SeqTraits.RESISTANCE_KEYS) {
      const on = (entry.r || []).includes(key);
      const b = el('button', 'seq-chip' + (on ? ' on' : ''), traitKeyInfo(key).label);
      b.type = 'button';
      b.dataset.ttR = key;
      b.disabled = locked;
      b.title = locked ? 'Press Enable editing to change this' : '';
      b.onclick = () => {
        const r = new Set(entry.r || []);
        if (r.has(key)) r.delete(key); else r.add(key);
        if (r.size) entry.r = [...r]; else delete entry.r;
        redraw();
      };
      rvals.append(b);
    }
    res.append(rvals);
    box.append(res, el('p', 'set-hint', 'Only resistance the genus always has (intrinsic) tells you anything. Resistance a strain picked up can turn up in any genus, so it is not scored.'));
    const note = el('input', 'plain-input');
    note.id = 'tt-note';
    note.placeholder = 'Note (where these values came from)';
    note.maxLength = 200;
    note.value = entry.note || '';
    note.readOnly = locked;
    note.setAttribute('aria-label', 'Note');
    note.onchange = () => { if (note.value.trim()) entry.note = note.value.trim(); else delete entry.note; redraw(); };
    box.append(note);
    const bar = el('div', 'lib-bar');
    const close = el('button', 'btn ghost', 'Close');
    close.type = 'button';
    close.onclick = () => { traitUI.open = ''; renderLab(); };
    bar.append(close);
    if (origin !== 'built-in' && !locked) {
      const reset = el('button', 'btn ghost', SeqTraits.BUILT_IN[name] ? 'Undo my changes (back to built in)' : 'Remove this genus');
      reset.id = 'tt-reset';
      reset.type = 'button';
      reset.onclick = () => {
        const built = !!SeqTraits.BUILT_IN[name];
        askConfirm(built ? `Put ${name} back to its built-in values?` : `Remove ${name} from the table?`, built ? 'Put back' : 'Remove', () => { traitReset(name); renderLab(); });
      };
      bar.append(reset);
    }
    box.append(bar);
    return box;
  }

  /** Everything the user added or changed goes; the 41 built-in genera come back. */
  function traitResetAll() {
    const mine = traitUser().genera;
    const added = Object.keys(mine).filter((n) => !SeqTraits.BUILT_IN[n]).length;
    const changed = Object.keys(mine).filter((n) => SeqTraits.BUILT_IN[n]).length;
    if (!added && !changed) return toast('The table is already at its built-in values.');
    const genera = (n) => `${n} ${n === 1 ? 'genus' : 'genera'}`;
    askConfirm(`Put the whole trait table back to its built-in values? ${changed ? `Your changes to ${genera(changed)} go back` : ''}${changed && added ? ', and ' : ''}${added ? `${genera(added)} you added ${added === 1 ? 'is' : 'are'} removed` : ''}.`,
      'Put everything back', () => {
        // the table lives in settings, which the app's own undo does not cover, so it keeps its own
        const before = JSON.parse(JSON.stringify(traitUser()));
        traitCommit({ version: SeqTraits.TABLE_VERSION, genera: {} });
        traitUI.open = '';
        renderLab();
        toast('The trait table is back to its built-in values.', { label: 'Undo', fn: () => { traitCommit(before); renderLab(); toast('Your trait table is back.'); } });
      });
  }
  function renderTraitTable() {
    const wrap = el('div', 'tt-wrap');
    wrap.oncontextmenu = (e) => {
      if (e.target.closest('input, textarea')) return; // the usual text menu there
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        { label: traitUI.editing ? 'Stop editing (read-only)' : 'Enable editing', fn: () => { traitUI.editing = !traitUI.editing; renderLab(); } },
        { label: 'Reset everything to the built-in values', fn: traitResetAll },
        { label: 'Export my changes…', fn: traitExport },
      ]);
    };
    const user = traitUser();
    const added = Object.keys(user.genera).filter((n) => !SeqTraits.BUILT_IN[n]).length;
    const changed = Object.keys(user.genera).filter((n) => SeqTraits.BUILT_IN[n]).length;
    wrap.append(el('h2', 'lab-h', 'Trait table'),
      el('p', 'set-hint', `What Helium knows about each genus, and what Sequence ID scores your ticks against. ${Object.keys(SeqTraits.BUILT_IN).length} genera are built in; you have added ${added} and changed ${changed}. A built-in genus can be changed but not removed, and your changes can be undone.`));
    const bar = el('div', 'lib-bar');
    const find = el('input', 'plain-input tt-find');
    find.id = 'tt-find';
    find.placeholder = 'Find a genus';
    find.value = traitUI.filter;
    find.setAttribute('aria-label', 'Find a genus');
    find.oninput = () => { traitUI.filter = find.value; renderLab(); setTimeout(() => { const f = $('#tt-find'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }, 0); };
    // 3.0.1 test 5: read-only until you say otherwise, so a stray click cannot change a value
    const lock = el('button', 'btn' + (traitUI.editing ? ' primary' : ''), traitUI.editing ? 'Editing on — press to stop' : 'Enable editing');
    lock.id = 'tt-edit';
    lock.type = 'button';
    lock.setAttribute('aria-pressed', String(traitUI.editing));
    lock.title = traitUI.editing ? 'Make the table read-only again' : 'The table is read-only. Press to change values; it locks again next time you open Helium.';
    lock.onclick = () => { traitUI.editing = !traitUI.editing; traitUI.adding = false; traitUI.error = ''; renderLab(); };
    const out = el('button', 'btn', 'Export');
    out.id = 'tt-export';
    out.type = 'button';
    out.onclick = traitExport;
    bar.append(find, lock);
    if (traitUI.editing) {
      const add = el('button', 'btn primary', '+ Genus');
      add.id = 'tt-add';
      add.type = 'button';
      add.onclick = () => { traitUI.adding = !traitUI.adding; traitUI.error = ''; renderLab(); };
      const inp = el('button', 'btn', 'Import');
      inp.id = 'tt-import';
      inp.type = 'button';
      inp.onclick = traitImport;
      bar.append(add, inp);
    }
    bar.append(out);
    wrap.append(bar);
    if (!traitUI.editing) wrap.append(el('p', 'set-hint tt-ro', 'Read-only. Press Enable editing to change a value; right-click anywhere here for Reset everything to the built-in values.'));
    if (traitUI.adding) {
      const form = el('form', 'tt-add-form');
      const name = el('input', 'plain-input');
      name.id = 'tt-name';
      name.placeholder = 'Genus (e.g. Chryseobacterium)';
      name.maxLength = 30;
      name.required = true;
      name.setAttribute('aria-label', 'Genus name');
      const go = el('button', 'btn primary', 'Add');
      go.type = 'submit';
      const err = el('div', 'set-hint watch-err');
      err.id = 'tt-error';
      err.setAttribute('role', 'alert');
      err.textContent = traitUI.error;
      form.append(name, go, err);
      form.onsubmit = (e) => {
        e.preventDefault();
        const n = name.value.trim();
        if (!SeqTraits.GENUS_NAME_RE.test(n)) { traitUI.error = 'A genus is one capitalised word, three letters or more (Chryseobacterium).'; renderLab(); return; }
        if (traitUser().genera[n] || SeqTraits.BUILT_IN[n]) { traitUI.error = `${n} is already in the table. Find it below to change it.`; renderLab(); return; }
        if (Object.keys(traitUser().genera).length >= SeqTraits.MAX_USER_GENERA) { traitUI.error = `The table holds ${SeqTraits.MAX_USER_GENERA} genera of your own.`; renderLab(); return; }
        traitSave(n, {});
        traitUI.adding = false;
        traitUI.error = '';
        traitUI.open = n;
        renderLab();
      };
      wrap.append(form);
      setTimeout(() => { const f = $('#tt-name'); if (f) f.focus(); }, 0);
    }
    const list = el('div', 'tt-list');
    list.id = 'tt-list';
    for (const { name, origin } of traitList()) {
      const row = el('div', 'tt-item' + (traitUI.open === name ? ' open' : ''));
      const b = el('button', 'tt-pick', name);
      b.type = 'button';
      b.dataset.genus = name;
      b.onclick = () => { traitUI.open = traitUI.open === name ? '' : name; renderLab(); };
      row.append(b);
      if (origin !== 'built-in') row.append(el('span', `tt-origin tt-${origin.replace(/[^a-z]/g, '')}`, origin === 'overridden' ? 'changed' : 'added'));
      list.append(row);
      if (traitUI.open === name) list.append(renderTraitEditor(name));
    }
    if (!traitList().length) list.append(el('p', 'set-hint', `No genus matches “${traitUI.filter}”.`));
    wrap.append(list);
    return wrap;
  }

  /** The user's table as a file: built-ins are not exported, only what was added or changed. */
  function traitFile() {
    const t = traitUser();
    return JSON.stringify({
      helium: 'trait-table',
      version: SeqTraits.TABLE_VERSION,
      exported: new Date().toISOString(),
      genera: t.genera,
    }, null, 2);
  }
  async function traitExport() {
    const t = traitUser();
    if (!Object.keys(t.genera).length) { toast('Nothing to export yet: add or change a genus first.'); return; }
    if (await api.saveFile({ name: 'helium-trait-table.json', text: traitFile() })) toast(`Exported ${Object.keys(t.genera).length} genera.`);
  }
  /**
   * Reads a table from a file and merges it in. Imported files are untrusted: cleanTable drops any
   * name or value it does not recognise, and the user is told what came in before it is kept.
   */
  function traitImport() {
    const picker = el('input');
    picker.type = 'file';
    picker.accept = 'application/json,.json';
    picker.hidden = true;
    let gone = 0;
    picker.onchange = async () => {
      const file = picker.files && picker.files[0];
      picker.value = '';
      clearTimeout(gone);
      picker.remove(); // answered: it has no further use, and nothing else holds it
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) { toast('That file is larger than 2 MB. A trait table is far smaller than that.'); return; }
      let parsed;
      try { parsed = JSON.parse(await file.text()); } catch { toast('That is not a JSON file Helium can read.'); return; }
      const clean = SeqTraits.cleanTable(parsed, { dropEmpty: true });
      const names = Object.keys(clean.genera);
      if (!names.length) { toast('No usable genera in that file.'); return; }
      const mine = traitUser();
      const over = names.filter((n) => mine.genera[n]);
      const builtIn = names.filter((n) => SeqTraits.BUILT_IN[n]);
      const lines = [`${names.length} genera: ${names.slice(0, 8).join(', ')}${names.length > 8 ? `, and ${names.length - 8} more` : ''}.`];
      if (over.length) lines.push(`${over.length} would replace your own entries.`);
      if (builtIn.length) lines.push(`${builtIn.length} would change a built-in genus (you can undo that later).`);
      askConfirm(lines.join(' '), 'Import', () => {
        traitCommit({ version: SeqTraits.TABLE_VERSION, genera: { ...mine.genera, ...clean.genera } });
        renderLab();
        toast(`Imported ${names.length} genera.`);
      });
    };
    document.body.append(picker);
    picker.click();
    // if the dialog is cancelled, onchange never fires, so this is the only way it goes
    gone = setTimeout(() => picker.remove(), 60000);
  }

  function renderSeqId() {
    const wrap = el('div', 'seq-wrap');
    if (seqUI.check) wrap.append(seqCheckCard(seqUI.check));
    const r = seqRun() || null;
    if (!r) {
      const empty = el('div', 'lib-empty');
      const b = el('button', 'btn primary', '+ New run');
      b.onclick = seqNew;
      empty.append(el('h2', null, 'Sequence ID'), el('p', null, 'Identify a bacterium from a DNA or RNA sequence (a BLAST search at NCBI), from what you see and test (Gram stain, shape, colonies, catalase…), or both. Ticked observations re-rank what the sequence suggests, and disagreements are pointed out.'), b);
      wrap.append(empty);
      return wrap;
    }
    if (seqUI.id !== r.id) seqUI.id = r.id;
    const top = el('div', 'lib-bar');
    const name = el('h2', 'seq-name', r.name);
    const ren = el('button', 'btn ghost', 'Rename');
    ren.onclick = () => askName({ heading: 'Rename the run', name: r.name, maxLength: 80, onSave: (t) => { r.name = t.trim() || r.name; save(); renderSeqPage(); } });
    const del = el('button', 'btn ghost', 'Delete');
    del.onclick = () => askConfirm(`Delete “${r.name}”? Its results are deleted too.`, 'Delete', () => { state.seqRuns = seqRuns().filter((x) => x !== r); seqUI.id = null; save(); renderSeqPage(); });
    top.append(name, el('span', 'set-hint', SEQ_STATUS[r.status]), ren, del);
    wrap.append(top);
    // once a run has started, its result comes first; the inputs follow, ready to change
    if (r.status === 'draft') { seqInputs(r, wrap); seqResults(r, wrap); } else { seqResults(r, wrap); seqInputs(r, wrap); }
    return wrap;
  }
