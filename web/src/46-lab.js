  // ---------- the Lab (2.7): Sequence ID and the bench tools ----------
  // Tabs: Sequence ID (39-seqid.js), Sequences, Colonies, Timers, Dilutions, Notebook, ID key, API
  // strips (46b-lab-api.js). The sums are in lab.js. Kept in the data file under "lab":
  // { timers, plates, notebook, api }.
  // A sequence or plate photo you open is only held while you work on it, never saved.
  // Lab timers run one timeout to the next one due, wherever you are in the app, and ring with a
  // notification and a sound; none runs when no timer is going.
  // 3.0.1: the Lab has sections (the strip in the title bar), each with its own tools (the list in
  // the side panel). A tool belongs to exactly one section, so goLab('api') still works from
  // anywhere: labSectionOf finds the section. Tools are added to a section as they are built.
  const LAB_SECTIONS = [
    ['micro', 'Forensic Microbiology', 'Identify an isolate: sequence, colonies, bench tests, API strips'],
    ['gene', 'Gene forensics', 'Map a sequence, design primers and guides, align two sequences, compare STR profiles'],
    ['r', 'R', 'Write and run R: scripts, console, plots, tables, packages and reports'],
    ['bench', 'Bench', 'The notebook and the work at the bench'],
    ['online', 'Online', 'Lab websites in their own tabs, inside Helium (needs internet)'],
  ];
  const LAB_TABS = [
    ['seqid', 'Sequence ID', 'Identify bacteria from a sequence and a typing checklist', 'micro'],
    ['seq', 'Sequences', 'Reverse complement, translate, GC content and ORFs', 'micro'],
    ['colony', 'Colonies', 'Count a plate and work out CFU/mL', 'micro'],
    ['idkey', 'ID key', 'Gram stain and bench tests to a genus, ticked into Sequence ID', 'micro'],
    ['api', 'API strips', 'API 20 E, 20 NE, Staph, 20 Strep and 50 CH: tick the wells, get the numerical profile', 'micro'],
    ['dilute', 'Dilutions', 'C1V1, serial dilutions and molarity', 'micro'],
    ['traits', 'Trait table', 'What Helium knows about each genus: add your own and change the built-in ones', 'micro'],
    ['timers', 'Timers', 'Several named lab timers at once', 'micro'],
    ['map', 'Sequence map', 'Restriction sites, reading frames and a virtual digest, drawn as a map', 'gene'],
    ['primers', 'Primers', 'PCR primer pairs for a region, with nearest-neighbour Tm', 'gene'],
    ['guides', 'CRISPR guides', 'Guide RNAs beside every PAM, scored and ranked', 'gene'],
    ['align', 'Align', 'Line two sequences up and see how much of them is the same', 'gene'],
    ['str', 'STR profiles', 'Compare two STR profiles locus by locus, and work out how rare one is', 'gene'],
    ['r', 'R', 'Write and run R code, offline', 'r'],
    ['notebook', 'Notebook', 'Dated lab notebook entries', 'bench'],
    ['online', 'Lab sites', 'GeneCards, EzBioCloud, PathBank, NCBI and any site you add, in tabs inside Helium', 'online'],
  ];
  const labTab = (id) => LAB_TABS.find((t) => t[0] === id);
  const labSectionOf = (id) => (labTab(id) || LAB_TABS[0])[3];
  const labTabsIn = (sec) => LAB_TABS.filter((t) => t[3] === sec);
  const LAB_TIMERS_MAX = 20;
  const LAB_TIMER_MAX_MS = 7 * 24 * 3600 * 1000;
  const LAB_PLATES_MAX = 40;
  const LAB_NOTES_MAX = 2000;
  const LAB_NOTE_CHARS = 200000;
  const LAB_FILE_MAX = 20 * 1024 * 1024; // sequence files and plate photos
  const LAB_MARKS_MAX = 3000;
  const labUI = { apiId: null, tab: 'seqid', section: 'micro', seqText: '', seqTable: 11, seqMin: 100, seqFrame: 1, seqTimer: 0, photo: '', marks: [], note: null, noteQ: '', key: [], dil: { want: 'v1', mwant: 'mass' }, tick: 0, ring: 0 };

  function cleanLab(d) {
    const o = d && typeof d === 'object' ? d : {};
    const num = (v, lo, hi, def) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
    const timers = (Array.isArray(o.timers) ? o.timers : []).slice(0, LAB_TIMERS_MAX).filter((t) => t && typeof t.id === 'string').map((t) => ({
      id: t.id.slice(0, 64), name: String(t.name || 'Timer').slice(0, 60), ms: num(t.ms, 1000, LAB_TIMER_MAX_MS, 60000),
      endsAt: Number.isFinite(t.endsAt) ? t.endsAt : null, left: num(t.left, 0, LAB_TIMER_MAX_MS, null), done: !!t.done, doneAt: Number(t.doneAt) || 0,
    }));
    const plates = (Array.isArray(o.plates) ? o.plates : []).slice(0, LAB_PLATES_MAX).filter((p) => p && typeof p.id === 'string').map((p) => ({
      id: p.id.slice(0, 64), label: String(p.label || '').slice(0, 40), colonies: Number.isInteger(p.colonies) && p.colonies >= 0 ? Math.min(p.colonies, 1e7) : null,
      exp: Number.isInteger(p.exp) ? Math.min(12, Math.max(0, p.exp)) : 6, volUl: num(p.volUl, 0.1, 10000, 100),
    }));
    const notebook = (Array.isArray(o.notebook) ? o.notebook : []).slice(0, LAB_NOTES_MAX).filter((n) => n && typeof n.id === 'string').map((n) => ({
      id: n.id.slice(0, 64), title: String(n.title || '').slice(0, 200), date: /^\d{4}-\d{2}-\d{2}$/.test(n.date) ? n.date : labDay(new Date()),
      tags: String(n.tags || '').slice(0, 200), body: n.locked ? '' : String(n.body || '').slice(0, LAB_NOTE_CHARS), updated: Number(n.updated) || 0, locked: !!n.locked && typeof n.enc === 'string',
      ...(n.locked && typeof n.enc === 'string' ? { enc: n.enc.slice(0, LAB_NOTE_CHARS * 2) } : {}),
    }));
    return { timers, plates, notebook, api: cleanLabApi(o.api) };
  }
  const lab = () => state.lab;
  const labDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function goLab(tab) {
    if (tab) labUI.tab = labTab(tab) ? tab : 'seqid';
    labUI.section = labSectionOf(labUI.tab);
    if (state.mode !== 'lab') setMode('lab'); else renderLab();
  }
  // a section opens on the tool you last had there, or its first
  function goLabSection(sec) {
    if (!labTabsIn(sec).length) return;
    labUI.lastTool = { ...(labUI.lastTool || {}), [labUI.section]: labUI.tab };
    labUI.section = sec;
    const back = (labUI.lastTool || {})[sec];
    goLab(labTabsIn(sec).some(([id]) => id === back) ? back : labTabsIn(sec)[0][0]);
  }
  const labCopy = (text, what = 'Copied.') => (api ? api.copyText(text) : navigator.clipboard.writeText(text)).then(() => toast(what)).catch(() => toast('Could not copy.'));
  // a labelled field: [label, control]
  const lf = (label, ...kids) => { const l = el('label', 'lab-f'); l.append(el('span', 'lab-l', label), ...kids); return l; };
  const numIn = (value, cls = '') => { const i = el('input', 'input lab-num ' + cls); i.type = 'number'; i.step = 'any'; i.min = '0'; if (value != null && value !== '') i.value = String(value); return i; };
  const pickIn = (opts, value) => { const s = el('select', 'input lab-unit'); for (const o of opts) { const x = el('option', null, o); x.value = o; s.append(x); } s.value = value; return s; };
  const card = (title, ...kids) => { const c = el('section', 'lab-card'); c.append(el('h3', 'lab-h', title), ...kids); return c; };

  // a redraw keeps the page where it was and the control you pressed in focus (00-core.js)
  function renderLab() {
    return keepPlace(() => renderLabNow(), $('#view'));
  }
  function renderLabNow() {
    // the tool and its section are always in step, whichever was picked
    if (!labTab(labUI.tab)) labUI.tab = 'seqid';
    if (!labTabsIn(labUI.section).length) labUI.section = labSectionOf(labUI.tab);
    if (labSectionOf(labUI.tab) !== labUI.section) labUI.tab = labTabsIn(labUI.section)[0][0];
    const tab = labUI.tab;
    document.querySelectorAll('#lab-sections button').forEach((b) => { const on = b.dataset.labSection === labUI.section; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); if (on) stripReveal(b); });
    libTabsEdges('#lab-sections');
    const name = labTab(tab)[1], sec = LAB_SECTIONS.find(([id]) => id === labUI.section);
    document.title = `${name} — ${sec ? sec[1] : 'Lab'} — Helium Workspace`;
    if (tab !== 'colony') labPhotoRelease();
    const side = $('#side-lab');
    side.replaceChildren();
    // Online's one tool needs no list: the title bar names it, and the browser's own panel (as in
    // Watch) takes the side. Every other section keeps its list, even of one tool (Bench › Notebook).
    if (tab !== 'r') rLeave();
    if (!((tab === 'online' || tab === 'r') && labTabsIn(labUI.section).length === 1)) side.append(labToolList());
    // the browser (3.0.1): the Lab's own collections of sites, drawn by the Watch engine
    if (tab === 'online') return renderWatch('lab');
    if (watchUI.surface === 'lab') watchLeave(); // its tabs are hidden, not closed
    if (tab === 'r') return renderR(side); // 53-r.js: its side panel holds the scripts
    if (tab === 'seqid') seqSide(side); else labSide(side);
    const view = $('#view');
    if (tab === 'seqid') return view.replaceChildren(renderSeqId());
    if (tab === 'traits') return view.replaceChildren(renderTraitTable());
    const wrap = el('div', 'lab-wrap');
    wrap.dataset.tab = tab;
    if (tab === 'seq') wrap.append(...labSeq());
    else if (tab === 'colony') wrap.append(...labColonies());
    else if (tab === 'timers') wrap.append(...labTimersPage());
    else if (tab === 'dilute') wrap.append(...labDilutions());
    else if (tab === 'notebook') wrap.append(...labNotebook());
    else if (tab === 'idkey') wrap.append(...labKey());
    else if (tab === 'api') wrap.append(...labApiPage());
    else if (tab === 'map') wrap.append(...labGeneMap());
    else if (tab === 'primers') wrap.append(...labGenePrimers());
    else if (tab === 'guides') wrap.append(...labGeneGuides());
    else if (tab === 'align') wrap.append(...labGeneAlign());
    else if (tab === 'str') wrap.append(...labGeneStr());
    view.replaceChildren(wrap);
  }
  // the current section's tools, as a list in the side panel (3.0.1): there is room here for many
  // of them, and the title bar keeps only the sections. ↑ ↓ move along the list.
  function labToolList() {
    const box = el('nav', 'views lab-tools');
    box.id = 'lab-tabs'; // the tools kept their name, so links and tests still find them
    box.setAttribute('role', 'tablist');
    box.setAttribute('aria-label', 'Tools in this section');
    for (const [id, label, tip] of labTabsIn(labUI.section)) {
      const b = el('button', id === labUI.tab ? 'active' : '', label);
      b.type = 'button';
      b.dataset.labTab = id;
      b.title = tip;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(id === labUI.tab));
      b.onclick = () => goLab(id);
      box.append(b);
    }
    box.onkeydown = (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const rows = [...box.querySelectorAll('button')], i = rows.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      rows[(i + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length].focus();
    };
    return box;
  }

  // the side panel beside the bench tools: running timers and recent notebook entries
  function labSide(side) {
    side.append(el('h3', 'lib-h', 'Timers'));
    const live = lab().timers;
    if (!live.length) side.append(el('p', 'set-hint', 'No lab timers.'));
    for (const t of live) {
      const b = el('button', 'lab-side-row' + (t.done ? ' done' : ''));
      b.dataset.timer = t.id;
      b.append(el('span', 'lab-side-name', t.name), el('span', 'lab-side-time', labTimeText(t)));
      b.onclick = () => goLab('timers');
      side.append(b);
    }
    side.append(el('h3', 'lib-h', 'Notebook'));
    const add = el('button', 'btn ghost lib-side-add', '+ New entry');
    add.onclick = () => { labNoteNew(); goLab('notebook'); };
    side.append(add);
    for (const n of [...lab().notebook].filter((x) => !labGoneNote(x)).sort((a, b) => b.date.localeCompare(a.date) || b.updated - a.updated).slice(0, 8)) {
      const b = el('button', 'lab-side-row');
      b.append(el('span', 'lab-side-name', n.locked ? `🔒 ${n.title || 'Untitled'}` : n.title || 'Untitled'), el('span', 'lab-side-time', n.date));
      b.onclick = () => { labUI.note = n.id; goLab('notebook'); };
      side.append(b);
    }
  }

  // ---------- Sequences ----------
  function labSeq() {
    const input = el('textarea', 'input lab-seq-in');
    input.placeholder = 'Paste a DNA or RNA sequence, or FASTA (>name on the first line)';
    input.spellcheck = false;
    input.value = labUI.seqText;
    input.setAttribute('aria-label', 'Sequence');
    const file = el('input'); file.type = 'file'; file.accept = SeqFormats.EXTENSIONS.map((x) => '.' + x).join(','); file.hidden = true;
    const open = el('button', 'btn', 'Open file…'); open.onclick = () => file.click();
    open.title = 'FASTA, FASTQ, GenBank, EMBL, alignments, SAM, AB1/SCF traces, SnapGene, .gz';
    // 3.0.1 test 4: any sequence format; what is shown is its first sequence, as FASTA
    const loadFile = async (f) => {
      if (f.size > LAB_FILE_MAX) return toast('That file is over 20 MB.');
      try {
        const p = await seqReadFile(f);
        const first = p.records[0];
        if (!first) return toast(p.note || 'No sequence was found in that file.');
        input.value = labUI.seqText = `>${first.name}\n${first.seq}`;
        if (p.format !== 'fasta' || p.total > 1) toast(`Read as ${p.formatName}${p.total > 1 ? `: the first of ${p.total.toLocaleString('en-GB')} sequences` : ''}.${p.note ? ' ' + p.note : ''}`);
        paint();
      } catch (e) { toast('Could not read that file: ' + (e.message || e)); }
    };
    file.onchange = async () => {
      const f = file.files && file.files[0]; file.value = '';
      if (f) await loadFile(f);
    };
    // a sequence file dropped on the box: read here, and kept in the Library too (dropAnywhere)
    input.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    input.addEventListener('drop', (e) => {
      const f = e.dataTransfer && e.dataTransfer.files[0];
      if (!f) return;
      e.preventDefault();
      loadFile(f);
      dropToLibrary([...e.dataTransfer.files], { quiet: true });
    });
    const table = pickIn(['Bacterial (11)', 'Standard (1)'], labUI.seqTable === 1 ? 'Standard (1)' : 'Bacterial (11)');
    table.onchange = () => { labUI.seqTable = table.value.startsWith('Standard') ? 1 : 11; paint(); };
    const min = numIn(labUI.seqMin); min.min = '10'; min.max = '5000'; min.step = '10';
    min.onchange = () => { labUI.seqMin = Math.min(5000, Math.max(10, Math.round(Number(min.value)) || 100)); min.value = String(labUI.seqMin); paint(); };
    const send = el('button', 'btn', 'New Sequence ID run with it');
    send.onclick = () => {
      const c = LabCalc.clean(labUI.seqText);
      if (!c.seq) return toast(c.error || 'Paste a sequence first.');
      if (c.seq.length > SeqId.MAX_BASES) return toast(`Sequence ID takes at most ${SeqId.MAX_BASES} bases.`);
      if (seqRuns().length >= SEQ_RUNS_MAX) return toast(`That is ${SEQ_RUNS_MAX} runs. Delete one first.`);
      const r = cleanSeqRuns([{ id: uid(), name: c.name || `Run ${seqRuns().length + 1}`, created: new Date().toISOString(), seq: c.seq, seqName: c.name, fastaName: 'Lab › Sequences' }])[0];
      seqRuns().unshift(r); seqUI.id = r.id; seqUI.records = [];
      save(); goLab('seqid');
    };
    const tools = el('div', 'lab-row');
    tools.append(open, file, lf('Genetic code', table), lf('Shortest ORF (amino acids)', min), send);
    const out = el('div', 'lab-seq-out');
    out.setAttribute('aria-live', 'polite');
    const paint = () => {
      const c = LabCalc.clean(labUI.seqText);
      out.replaceChildren();
      if (!labUI.seqText.trim()) { out.append(el('p', 'set-hint', 'Everything here runs on this computer; nothing is sent anywhere.')); return; }
      if (c.error) { out.append(el('p', 'lab-err', c.error)); return; }
      const comp = LabCalc.composition(c.seq);
      const sum = el('div', 'lab-stats');
      const stat = (k, v) => { const d = el('div', 'lab-stat'); d.append(el('span', 'lab-l', k), el('b', null, v)); sum.append(d); };
      if (c.name) stat('Name', c.name);
      stat('Length', `${c.seq.length.toLocaleString('en-GB')} ${c.rna ? 'nt (RNA, U read as T)' : 'bp'}`);
      stat('GC', `${comp.gc.toFixed(1)}%`);
      stat('A · C · G · T', `${comp.A} · ${comp.C} · ${comp.G} · ${comp.T}${comp.other ? ` · ${comp.other} other` : ''}`);
      if (c.seq.length <= 60) stat('Tm (basic)', `${LabCalc.tm(c.seq).toFixed(1)} °C`);
      out.append(sum);
      const LONG = 200000; // longer sequences are shown cut short (copying gives all of it)
      const box = (title, text, extra) => {
        const k = card(title);
        const ta = el('textarea', 'input lab-seq-box'); ta.readOnly = true; ta.spellcheck = false;
        ta.value = text.length > LONG ? text.slice(0, LONG) + `\n… (${(text.length - LONG).toLocaleString('en-GB')} more; Copy takes all)` : text;
        const cp = el('button', 'btn ghost wg-mini', 'Copy'); cp.onclick = () => labCopy(text);
        const head = el('div', 'lab-row'); if (extra) head.append(extra); head.append(cp);
        k.append(head, ta);
        return k;
      };
      out.append(box('Reverse complement', LabCalc.revcomp(c.seq)));
      const frame = pickIn(['+1', '+2', '+3', '−1', '−2', '−3'], ['+1', '+2', '+3', '−1', '−2', '−3'][[1, 2, 3, -1, -2, -3].indexOf(labUI.seqFrame)]);
      frame.setAttribute('aria-label', 'Reading frame');
      frame.onchange = () => { labUI.seqFrame = [1, 2, 3, -1, -2, -3][frame.selectedIndex]; paint(); };
      const fs = labUI.seqFrame > 0 ? c.seq : LabCalc.revcomp(c.seq);
      out.append(box('Translation', LabCalc.translate(fs, Math.abs(labUI.seqFrame) - 1), frame));
      const list = LabCalc.orfs(c.seq, { minAa: labUI.seqMin, table: labUI.seqTable, limit: 200 });
      const ok = card(`Open reading frames (${list.length}${list.length === 200 ? '+' : ''})`);
      if (!list.length) ok.append(el('p', 'set-hint', `None of ${labUI.seqMin} amino acids or more. Lower the shortest ORF to see smaller ones.`));
      else {
        const tbl = el('table', 'lab-table');
        const hr = el('tr'); for (const h of ['Strand', 'Frame', 'Start', 'End', 'Length (aa)', '']) hr.append(el('th', null, h));
        tbl.append(hr);
        list.forEach((o) => {
          const tr = el('tr');
          const cp = el('button', 'btn ghost wg-mini', 'Copy protein'); cp.onclick = () => labCopy(o.protein, 'Protein copied.');
          const nt = el('button', 'btn ghost wg-mini', 'Copy DNA');
          nt.onclick = () => { const a = Math.min(o.start, o.end) - 1, b = Math.max(o.start, o.end); const piece = c.seq.slice(a, b); labCopy(o.strand === '+' ? piece : LabCalc.revcomp(piece), 'DNA copied.'); };
          const acts = el('td', 'lab-acts'); acts.append(cp, nt);
          tr.append(el('td', null, o.strand), el('td', null, o.frame > 0 ? `+${o.frame}` : `−${-o.frame}`), el('td', null, String(o.start)), el('td', null, String(o.end)), el('td', null, String(o.aa)), acts);
          tbl.append(tr);
        });
        ok.append(tbl);
      }
      out.append(ok);
    };
    input.oninput = () => { labUI.seqText = input.value; clearTimeout(labUI.seqTimer); labUI.seqTimer = setTimeout(() => { labUI.seqTimer = 0; if (out.isConnected) paint(); }, 250); };
    paint();
    return [card('Sequence', input, tools), out];
  }

  // ---------- Colonies ----------
  function labPhotoRelease() {
    if (labUI.photo) { URL.revokeObjectURL(labUI.photo); labUI.photo = ''; labUI.marks = []; }
  }
  function labColonies() {
    // a plate photo to count on: click adds a mark, clicking a mark (or right-click) takes it away
    const count = el('b', 'lab-count', String(labUI.marks.length));
    count.setAttribute('aria-live', 'polite');
    const stage = el('div', 'lab-plate');
    stage.tabIndex = 0;
    stage.setAttribute('aria-label', 'Plate photo. Click each colony to count it; + and − also count');
    const img = el('img'); img.alt = 'Plate photo'; img.draggable = false;
    const layer = el('div', 'lab-marks');
    const drawMarks = () => {
      layer.replaceChildren(...labUI.marks.map((m, i) => { const d = el('span', 'lab-mark'); d.style.left = `${m.x * 100}%`; d.style.top = `${m.y * 100}%`; d.dataset.i = String(i); return d; }));
      count.textContent = String(labUI.marks.length);
    };
    const addAt = (e) => {
      const r = img.getBoundingClientRect();
      if (!r.width) return;
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      if (x < 0 || y < 0 || x > 1 || y > 1) return;
      if (labUI.marks.length >= LAB_MARKS_MAX) return toast(`That is ${LAB_MARKS_MAX} marks.`);
      labUI.marks.push({ x, y });
      sfx('click', 0.25);
      drawMarks();
    };
    stage.onclick = (e) => {
      const m = e.target.closest('.lab-mark');
      if (m) { labUI.marks.splice(Number(m.dataset.i), 1); drawMarks(); return; }
      if (labUI.photo) addAt(e);
    };
    stage.oncontextmenu = (e) => { const m = e.target.closest('.lab-mark'); if (m) { e.preventDefault(); labUI.marks.splice(Number(m.dataset.i), 1); drawMarks(); } };
    stage.onkeydown = (e) => {
      if (e.key === '+' || e.key === '=') { e.preventDefault(); labUI.marks.push({ x: -1, y: -1 }); drawMarks(); }
      else if (e.key === '-' && labUI.marks.length) { e.preventDefault(); labUI.marks.pop(); drawMarks(); }
    };
    const file = el('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp,image/bmp'; file.hidden = true;
    const open = el('button', 'btn', labUI.photo ? 'Another photo…' : 'Open a plate photo…');
    open.onclick = () => file.click();
    file.onchange = () => {
      const f = file.files && file.files[0]; file.value = '';
      if (!f) return;
      if (!/^image\//.test(f.type) || f.size > LAB_FILE_MAX) return toast('Pick a picture under 20 MB.');
      labPhotoRelease();
      labUI.photo = URL.createObjectURL(f);
      renderLab();
    };
    const minus = el('button', 'btn ghost', '−1'); minus.onclick = () => { if (labUI.marks.length) { labUI.marks.pop(); drawMarks(); } };
    const plus = el('button', 'btn ghost', '+1'); plus.onclick = () => { labUI.marks.push({ x: -1, y: -1 }); drawMarks(); };
    const clear = el('button', 'btn ghost', 'Clear'); clear.onclick = () => { labUI.marks = []; drawMarks(); };
    const row = el('div', 'lab-row');
    row.append(open, file, el('span', 'lab-l', 'Count'), count, minus, plus, clear);
    if (labUI.photo) { img.src = labUI.photo; stage.append(img, layer); } else stage.append(el('p', 'set-hint', 'Open a photo of the plate and click each colony, or count with +1. The photo stays on this computer and is not kept.'));
    drawMarks();

    // the plates and CFU/mL
    const plates = card('Plates and CFU/mL');
    const tbl = el('table', 'lab-table');
    const result = el('p', 'lab-result');
    result.setAttribute('aria-live', 'polite');
    const paint = () => {
      tbl.replaceChildren();
      const hr = el('tr'); for (const h of ['Plate', 'Colonies', 'Dilution', 'Plated (µL)', 'CFU/mL', '']) hr.append(el('th', null, h));
      tbl.append(hr);
      for (const p of lab().plates) {
        const tr = el('tr');
        const label = el('input', 'input lab-txt'); label.value = p.label; label.maxLength = 40; label.setAttribute('aria-label', 'Plate name');
        label.onchange = () => { p.label = label.value.slice(0, 40); save(); };
        const col = numIn(p.colonies, 'lab-int'); col.step = '1'; col.setAttribute('aria-label', 'Colonies');
        col.onchange = () => { const v = Math.round(Number(col.value)); p.colonies = col.value === '' || !(v >= 0) ? null : Math.min(v, 1e7); save(); paint(); };
        const exp = el('select', 'input lab-unit'); exp.setAttribute('aria-label', 'Dilution plated');
        for (let k = 0; k <= 12; k++) { const o = el('option', null, k ? `10⁻${String(k).replace(/\d/g, (dg) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[dg])}` : 'Neat'); o.value = String(k); exp.append(o); }
        exp.value = String(p.exp); exp.onchange = () => { p.exp = Number(exp.value); save(); paint(); };
        const vol = numIn(p.volUl); vol.setAttribute('aria-label', 'Volume plated in µL');
        vol.onchange = () => { const v = Number(vol.value); if (v > 0 && v <= 10000) p.volUl = v; save(); paint(); };
        const r = p.colonies == null ? null : LabCalc.cfu({ colonies: p.colonies, dilution: 10 ** -p.exp, volUl: p.volUl });
        const cfuCell = el('td', 'lab-cfu' + (r && !r.error && !r.inRange ? ' out' : ''), r && !r.error ? LabCalc.nice(r.value) : '—');
        if (r && r.note) cfuCell.title = r.note;
        const use = el('button', 'btn ghost wg-mini', 'Use count'); use.title = 'Put the count above into this plate';
        use.onclick = () => { p.colonies = labUI.marks.length; save(); paint(); };
        const del = el('button', 'icon-btn', '×'); del.setAttribute('aria-label', 'Remove plate');
        del.onclick = () => { state.lab.plates = lab().plates.filter((x) => x !== p); save(); paint(); };
        const acts = el('td', 'lab-acts'); acts.append(use, del);
        const cell = (n) => { const td = el('td'); td.append(n); return td; };
        tr.append(cell(label), cell(col), cell(exp), cell(vol), cfuCell, acts);
        tbl.append(tr);
      }
      const m = LabCalc.cfuMean(lab().plates.filter((p) => p.colonies != null).map((p) => ({ colonies: p.colonies, dilution: 10 ** -p.exp, volUl: p.volUl })));
      result.textContent = m.error ? 'Add plates and their counts. Plates with 30 to 300 colonies are used when there are any.' : `${LabCalc.nice(m.value)} CFU/mL, the mean of ${m.plates} plate${m.plates === 1 ? '' : 's'}${m.allInRange ? ' in the 30–300 range' : ' (none in the 30–300 range: treat as an estimate)'}.`;
    };
    const add = el('button', 'btn ghost', '+ Plate');
    add.onclick = () => { if (lab().plates.length >= LAB_PLATES_MAX) return toast(`That is ${LAB_PLATES_MAX} plates.`); lab().plates.push({ id: uid(), label: `Plate ${lab().plates.length + 1}`, colonies: labUI.marks.length || null, exp: 6, volUl: 100 }); save(); paint(); };
    const note = el('button', 'btn ghost', 'Add to notebook');
    note.onclick = () => labToNotebook(`Colony count: ${result.textContent}\n${lab().plates.map((p) => `- ${p.label}: ${p.colonies ?? '—'} colonies, 10^-${p.exp}, ${p.volUl} µL`).join('\n')}`);
    const clearAll = el('button', 'btn ghost', 'Clear plates');
    clearAll.onclick = () => { const before = snapshot(); state.lab.plates = []; save(); paint(); undoable('Plates cleared.', before); };
    const prow = el('div', 'lab-row'); prow.append(add, note, clearAll);
    plates.append(tbl, prow, result, el('p', 'set-hint', 'CFU/mL = colonies ÷ (volume plated in mL × dilution). Counts under 30 or over 300 are shown in grey and left out of the mean when other plates are in range.'));
    paint();
    return [card('Count a plate', row, stage), plates];
  }

  // ---------- Timers ----------
  const fmtLeft = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
  const labLeft = (t) => (t.done ? 0 : t.endsAt ? t.endsAt - Date.now() : t.left != null ? t.left : t.ms);
  const labTimeText = (t) => (t.done ? 'Done' : `${fmtLeft(labLeft(t))}${t.endsAt ? '' : ' ⏸'}`);
  // one timeout to the next timer due; plus a one-second repaint while timers can be seen
  function labSchedule() {
    clearTimeout(labUI.tick); labUI.tick = 0;
    const now = Date.now();
    if (!PANE) for (const t of lab().timers) if (t.endsAt && !t.done && t.endsAt <= now) labRing(t, false); // only the window rings
    const running = lab().timers.filter((t) => t.endsAt && !t.done);
    if (!running.length) return;
    const visible = state.mode === 'lab' && !document.hidden;
    const next = Math.min(...running.map((t) => t.endsAt)) - now;
    labUI.tick = setTimeout(() => { labUI.tick = 0; labPaintTimes(); labSchedule(); }, visible ? Math.min(1000, Math.max(50, next)) : Math.max(50, Math.min(next, 60000)));
  }
  function labPaintTimes() {
    document.querySelectorAll('[data-timer]').forEach((n) => {
      const t = lab().timers.find((x) => x.id === n.dataset.timer);
      if (!t) return;
      const tt = n.querySelector('.lab-side-time, .lab-timer-left');
      if (tt) tt.textContent = n.classList.contains('lab-timer') ? (t.done ? 'Done' : fmtLeft(labLeft(t))) : labTimeText(t);
      n.classList.toggle('done', t.done);
    });
  }
  function labRing(t, missed) {
    t.done = true; t.doneAt = t.endsAt || Date.now(); t.endsAt = null; t.left = 0;
    save();
    const body = missed ? `It finished at ${new Date(t.doneAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, while Helium was closed.` : 'Your lab timer is done.';
    if (api) api.notify({ title: `${t.name} done`, body }).catch(() => {});
    toast(`⏰ “${t.name}” done`);
    if (!missed) { sfx('win'); clearTimeout(labUI.ring); labUI.ring = setTimeout(() => { labUI.ring = 0; sfx('win'); }, 900); }
    if (!missed) { ambHold('lab', true); setTimeout(() => ambHold('lab', false), AMB_LAB_PAUSE_MS); }
    labRingCount++;
    if (state.mode === 'lab') renderLab();
  }
  let labRingCount = 0;
  // started with the app: timers that ended while it was closed are marked done
  function labTimersStart() {
    if (PANE) return paneAsk('labTimersStart');
    for (const t of lab().timers) if (t.endsAt && t.endsAt <= Date.now() && !t.done) labRing(t, true);
    labSchedule();
  }
  function labTimerAdd(name, ms) {
    if (lab().timers.length >= LAB_TIMERS_MAX) return toast(`That is ${LAB_TIMERS_MAX} timers. Remove one first.`);
    if (!(ms >= 1000 && ms <= LAB_TIMER_MAX_MS)) return toast('A timer runs from 1 second to 7 days.');
    lab().timers.push({ id: uid(), name: (name || '').trim().slice(0, 60) || `Timer ${lab().timers.length + 1}`, ms, endsAt: Date.now() + ms, left: null, done: false, doneAt: 0 });
    save(); labSchedule(); renderLab();
  }
  function labTimerAct(t, act) {
    if (act === 'toggle') {
      if (t.done) { t.done = false; t.endsAt = Date.now() + t.ms; }
      else if (t.endsAt) { t.left = Math.max(0, t.endsAt - Date.now()); t.endsAt = null; }
      else { t.endsAt = Date.now() + (t.left != null ? t.left : t.ms); t.left = null; }
    } else if (act === 'reset') { t.done = false; t.endsAt = null; t.left = null; }
    else if (act === 'more') { if (t.done) { t.done = false; t.endsAt = Date.now() + 60000; } else if (t.endsAt) t.endsAt += 60000; else t.left = (t.left != null ? t.left : t.ms) + 60000; }
    else if (act === 'remove') state.lab.timers = lab().timers.filter((x) => x !== t);
    save(); labSchedule(); renderLab();
  }
  function labTimersPage() {
    const name = el('input', 'input lab-txt'); name.placeholder = 'What is it for? e.g. Incubation'; name.maxLength = 60; name.setAttribute('aria-label', 'Timer name');
    const h = numIn(0); h.max = '168'; h.setAttribute('aria-label', 'Hours');
    const m = numIn(5); m.max = '59'; m.setAttribute('aria-label', 'Minutes');
    const s = numIn(0); s.max = '59'; s.setAttribute('aria-label', 'Seconds');
    const go = el('button', 'btn primary', 'Start');
    const total = () => ((Number(h.value) || 0) * 3600 + (Number(m.value) || 0) * 60 + (Number(s.value) || 0)) * 1000;
    go.onclick = () => labTimerAdd(name.value, total());
    const form = el('form', 'lab-row');
    form.onsubmit = (e) => { e.preventDefault(); go.click(); };
    form.append(lf('Name', name), lf('h', h), lf('min', m), lf('s', s), go);
    const presets = el('div', 'lab-row');
    for (const [label, ms] of [['30 s', 30e3], ['1 min', 60e3], ['5 min', 300e3], ['10 min', 600e3], ['15 min', 900e3], ['30 min', 1800e3], ['1 h', 3600e3], ['Overnight 16 h', 16 * 3600e3]]) {
      const b = el('button', 'btn ghost wg-mini', label); b.type = 'button'; b.onclick = () => labTimerAdd(name.value || label, ms); presets.append(b);
    }
    const grid = el('div', 'lab-timers');
    for (const t of lab().timers) {
      const c = el('div', 'lab-timer' + (t.done ? ' done' : ''));
      c.dataset.timer = t.id;
      const left = el('div', 'lab-timer-left', t.done ? 'Done' : fmtLeft(labLeft(t)));
      left.setAttribute('role', 'timer');
      const acts = el('div', 'lab-row');
      const btn = (label, act, cls = 'btn ghost wg-mini') => { const b = el('button', cls, label); b.type = 'button'; b.onclick = () => labTimerAct(t, act); acts.append(b); return b; };
      btn(t.done ? 'Again' : t.endsAt ? 'Pause' : 'Start', 'toggle', 'btn wg-mini');
      btn('+1 min', 'more'); btn('Reset', 'reset'); btn('Remove', 'remove');
      c.append(el('div', 'lab-timer-name', t.name), left, el('div', 'set-hint', t.done ? (t.doneAt ? `Finished ${new Date(t.doneAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Finished') : `${fmtLeft(t.ms)} timer`), acts);
      grid.append(c);
    }
    if (!lab().timers.length) grid.append(el('p', 'set-hint', 'No timers yet. They keep running while you use the rest of Helium, and ring with a notification.'));
    return [card('New timer', form, presets), card('Timers', grid)];
  }

  // ---------- Dilutions ----------
  function labDilutions() {
    const CU = Object.keys(LabCalc.CONC), VU = Object.keys(LabCalc.VOL), MU = Object.keys(LabCalc.MASS);
    const dl = labUI.dil;
    // C1V1 = C2V2
    const f = {
      c1: [numIn(dl.c1 ?? 10), pickIn(CU, dl.c1u || 'mM')], v1: [numIn(dl.v1), pickIn(VU, dl.v1u || 'µL')],
      c2: [numIn(dl.c2 ?? 100), pickIn(CU, dl.c2u || 'µM')], v2: [numIn(dl.v2 ?? 1), pickIn(VU, dl.v2u || 'mL')],
    };
    const out = el('p', 'lab-result'); out.setAttribute('aria-live', 'polite');
    const solve = el('div', 'lab-row');
    const radios = {};
    for (const k of ['c1', 'v1', 'c2', 'v2']) {
      const r = el('input'); r.type = 'radio'; r.name = 'lab-want'; r.value = k; r.checked = dl.want === k; radios[k] = r;
      r.onchange = () => { dl.want = k; calc(); };
      const l = el('label', 'lab-radio'); l.append(r, document.createTextNode(` ${k.toUpperCase()}`)); solve.append(l);
    }
    const calc = () => {
      const q = {};
      for (const k of ['c1', 'v1', 'c2', 'v2']) {
        const [n, u] = f[k];
        q[k] = { value: n.value === '' ? NaN : Number(n.value), unit: u.value };
        n.disabled = dl.want === k;
        dl[k] = n.value === '' ? null : Number(n.value); dl[`${k}u`] = u.value;
      }
      const r = LabCalc.c1v1(q, dl.want);
      if (r.error) { out.textContent = r.error; out.classList.add('lab-err'); return; }
      out.classList.remove('lab-err');
      f[dl.want][0].value = String(Number(r.value.toPrecision(6)));
      out.textContent = `${dl.want.toUpperCase()} = ${LabCalc.nice(r.value)} ${r.unit}` + (r.diluent ? `. Make up to V2 with ${LabCalc.nice(r.diluent.value)} ${r.diluent.unit} of diluent.` : '.') + (r.warning ? ` ${r.warning}` : '');
    };
    const grid = el('div', 'lab-grid4');
    for (const [k, label] of [['c1', 'C1 (stock)'], ['v1', 'V1 (stock to take)'], ['c2', 'C2 (final)'], ['v2', 'V2 (final volume)']]) { f[k][0].oninput = calc; f[k][1].onchange = calc; grid.append(lf(label, ...f[k])); }
    const c1v1 = card('C1V1 = C2V2', el('p', 'set-hint', 'Solve for:'), solve, grid, out);
    // serial dilution
    const sStart = [numIn(dl.ss ?? 1), pickIn(CU, dl.ssu || 'M')], sFac = numIn(dl.sf ?? 10), sSteps = numIn(dl.sn ?? 6), sVol = [numIn(dl.sv ?? 1), pickIn(VU, dl.svu || 'mL')];
    sSteps.step = '1'; sSteps.max = '24';
    const sOut = el('div');
    const scalc = () => {
      dl.ss = Number(sStart[0].value); dl.ssu = sStart[1].value; dl.sf = Number(sFac.value); dl.sn = Number(sSteps.value); dl.sv = Number(sVol[0].value); dl.svu = sVol[1].value;
      const r = LabCalc.serial({ start: { value: dl.ss, unit: dl.ssu }, factor: dl.sf, steps: dl.sn, vol: { value: dl.sv, unit: dl.svu } });
      sOut.replaceChildren();
      if (r.error) return sOut.append(el('p', 'lab-err', r.error));
      sOut.append(el('p', 'lab-result', `Each tube: ${LabCalc.nice(r.diluent)} ${dl.svu} of diluent, then ${LabCalc.nice(r.transfer)} ${dl.svu} from the tube before. Mix before each transfer.`));
      const t = el('table', 'lab-table');
      const hr = el('tr'); for (const h of ['Tube', 'Dilution', 'Concentration']) hr.append(el('th', null, h)); t.append(hr);
      for (const row of r.rows) { const tr = el('tr'); tr.append(el('td', null, String(row.tube)), el('td', null, `1 : ${LabCalc.nice(row.dilution)}`), el('td', null, `${LabCalc.nice(row.conc)} ${row.unit}`)); t.append(tr); }
      sOut.append(t);
    };
    for (const n of [sStart[0], sFac, sSteps, sVol[0]]) n.oninput = scalc;
    sStart[1].onchange = scalc; sVol[1].onchange = scalc;
    const sgrid = el('div', 'lab-grid4');
    sgrid.append(lf('Start', ...sStart), lf('Fold each step', sFac), lf('Tubes', sSteps), lf('Volume per tube', ...sVol));
    const serial = card('Serial dilution', sgrid, sOut);
    // molarity
    const mm = { mass: [numIn(dl.mm), pickIn(MU, dl.mmu || 'g')], conc: [numIn(dl.mc ?? 0.5), pickIn(['M', 'mM', 'µM', 'nM'], dl.mcu || 'M')], vol: [numIn(dl.mv ?? 500), pickIn(VU, dl.mvu || 'mL')], mw: [numIn(dl.mw ?? 58.44), el('span', 'lab-l', 'g/mol')] };
    const mOut = el('p', 'lab-result'); mOut.setAttribute('aria-live', 'polite');
    const msolve = el('div', 'lab-row');
    for (const [k, label] of [['mass', 'Mass'], ['conc', 'Molarity'], ['vol', 'Volume'], ['mw', 'Molar mass']]) {
      const r = el('input'); r.type = 'radio'; r.name = 'lab-mwant'; r.value = k; r.checked = dl.mwant === k;
      r.onchange = () => { dl.mwant = k; mcalc(); };
      const l = el('label', 'lab-radio'); l.append(r, document.createTextNode(` ${label}`)); msolve.append(l);
    }
    const mcalc = () => {
      const val = (k) => (mm[k][0].value === '' ? NaN : Number(mm[k][0].value));
      const q = { mass: { value: val('mass'), unit: mm.mass[1].value }, conc: { value: val('conc'), unit: mm.conc[1].value }, vol: { value: val('vol'), unit: mm.vol[1].value }, mw: val('mw') };
      for (const k of Object.keys(mm)) mm[k][0].disabled = dl.mwant === k;
      Object.assign(dl, { mm: val('mass'), mmu: q.mass.unit, mc: val('conc'), mcu: q.conc.unit, mv: val('vol'), mvu: q.vol.unit, mw: val('mw') });
      const r = LabCalc.molar(q, dl.mwant);
      if (r.error) { mOut.textContent = r.error; mOut.classList.add('lab-err'); return; }
      mOut.classList.remove('lab-err');
      mOut.textContent = `${{ mass: 'Weigh out', conc: 'Molarity', vol: 'Make up to', mw: 'Molar mass' }[dl.mwant]}: ${LabCalc.nice(r.value)} ${r.unit}`;
      if (dl.mwant !== 'mw' && mm[dl.mwant][1].tagName === 'SELECT' && [...mm[dl.mwant][1].options].some((o) => o.value === r.unit)) { mm[dl.mwant][1].value = r.unit; mm[dl.mwant][0].value = String(Number(r.value.toPrecision(6))); }
      else if (dl.mwant === 'mw') mm.mw[0].value = String(Number(r.value.toPrecision(6)));
    };
    const mgrid = el('div', 'lab-grid4');
    for (const [k, label] of [['mass', 'Mass'], ['conc', 'Molarity'], ['vol', 'Volume'], ['mw', 'Molar mass']]) { mm[k][0].oninput = mcalc; if (mm[k][1].tagName === 'SELECT') mm[k][1].onchange = mcalc; mgrid.append(lf(label, ...mm[k])); }
    const molar = card('Molarity', el('p', 'set-hint', 'Solve for:'), msolve, mgrid, mOut);
    calc(); scalc(); mcalc();
    return [c1v1, serial, molar];
  }

  // ---------- Notebook ----------
  const LAB_TEMPLATE = 'Aim:\n\nMethod:\n\nResults:\n\nConclusion:\n';
  function labNoteNew(body = '') {
    if (lab().notebook.length >= LAB_NOTES_MAX) { toast(`That is ${LAB_NOTES_MAX} entries.`); return null; }
    const n = { id: uid(), title: '', date: labDay(new Date()), tags: '', body: body || LAB_TEMPLATE, updated: Date.now(), locked: false };
    lab().notebook.unshift(n);
    labUI.note = n.id;
    save();
    return n;
  }
  // a result from another tool, added to today's entry (or a new one)
  function labToNotebook(text) {
    const today = labDay(new Date());
    let n = lab().notebook.find((x) => x.date === today && !x.locked);
    if (!n) { n = labNoteNew(`${LAB_TEMPLATE}\n`); if (!n) return; n.title = 'Lab work'; }
    n.body = `${n.body.replace(/\s+$/, '')}\n\n${text}\n`.slice(0, LAB_NOTE_CHARS);
    n.updated = Date.now();
    labUI.note = n.id;
    save();
    toast(`Added to “${n.title || 'Untitled'}” in the notebook.`, { label: 'Open', fn: () => goLab('notebook') });
  }
  const labNoteMd = (n) => `# ${n.title || 'Untitled'}\n\n${n.date}${n.tags ? ` · ${n.tags}` : ''}\n\n${n.body}`;
  function labNotebook() {
    const q = labUI.noteQ.trim().toLowerCase();
    const list = el('div', 'lab-note-list');
    const search = el('input', 'input lab-txt'); search.type = 'search'; search.placeholder = 'Search the notebook'; search.value = labUI.noteQ;
    search.oninput = () => { labUI.noteQ = search.value; paintList(); };
    const add = el('button', 'btn primary', '+ New entry'); add.onclick = () => { labNoteNew(); renderLab(); };
    const head = el('div', 'lab-row'); head.append(search, add);
    const rows = el('div', 'lab-note-rows');
    const paintList = () => {
      const qq = labUI.noteQ.trim().toLowerCase();
      rows.replaceChildren();
      const found = [...lab().notebook].filter((x) => !labGoneNote(x)).sort((a, b) => b.date.localeCompare(a.date) || b.updated - a.updated)
        .filter((n) => !qq || (!n.locked && `${n.title}\n${n.tags}\n${n.body}`.toLowerCase().includes(qq)) || (n.locked && `${n.title}`.toLowerCase().includes(qq)));
      for (const n of found) {
        const b = el('button', 'lab-note-row' + (n.id === labUI.note ? ' on' : ''));
        b.append(el('b', null, (n.locked ? '🔒 ' : '') + (n.title || 'Untitled')), el('span', 'set-hint', `${n.date}${n.tags ? ` · ${n.tags}` : ''}`));
        b.onclick = () => { labUI.note = n.id; renderLab(); };
        b.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [pvHideRow(n.id, () => { if (PV.on && labUI.note === n.id) labUI.note = null; renderLab(); }, 'this entry'), boxRow(n.id)]); };
        rows.append(b);
      }
      if (!found.length) rows.append(el('p', 'set-hint', lab().notebook.length ? 'Nothing matches.' : 'No entries yet.'));
    };
    paintList();
    list.append(head, rows);
    const shownNotes = lab().notebook.filter((x) => !labGoneNote(x));
    const n = shownNotes.find((x) => x.id === labUI.note) || (q ? null : shownNotes[0]);
    const ed = el('div', 'lab-note-ed');
    if (!n) ed.append(el('p', 'set-hint', 'Pick an entry, or start a new one. Results from Colonies and the ID key can be added here with “Add to notebook”.'));
    else if (n.locked && !lockedOpen(n.id)) ed.append(...lockedNotice(n, () => renderLab()));
    else {
      labUI.note = n.id;
      const title = el('input', 'input lab-note-title'); title.value = n.title; title.placeholder = 'Title'; title.maxLength = 200; title.setAttribute('aria-label', 'Title');
      const date = el('input', 'input'); date.type = 'date'; date.value = n.date; date.setAttribute('aria-label', 'Date');
      const tags = el('input', 'input lab-txt'); tags.value = n.tags; tags.placeholder = 'Project, tags'; tags.maxLength = 200; tags.setAttribute('aria-label', 'Tags');
      const body = el('textarea', 'input lab-note-body'); body.value = n.locked ? lockedText(n.id) : n.body; body.maxLength = LAB_NOTE_CHARS; body.setAttribute('aria-label', 'Entry'); body.spellcheck = true;
      const touch = () => {
        n.title = title.value.slice(0, 200); n.tags = tags.value.slice(0, 200);
        if (n.locked) lockedEdit(n, body.value.slice(0, LAB_NOTE_CHARS)); else n.body = body.value.slice(0, LAB_NOTE_CHARS); // a locked entry's text is sealed again, never kept plain
        if (/^\d{4}-\d{2}-\d{2}$/.test(date.value)) n.date = date.value;
        n.updated = Date.now(); save();
      };
      title.oninput = () => { touch(); paintList(); }; tags.oninput = touch; body.oninput = touch;
      date.onchange = () => { touch(); paintList(); };
      const tools = el('div', 'lab-row');
      const stamp = el('button', 'btn ghost wg-mini', 'Insert time'); stamp.onclick = () => { body.setRangeText(`[${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}] `, body.selectionStart, body.selectionEnd, 'end'); body.focus(); touch(); };
      const copy = el('button', 'btn ghost wg-mini', 'Copy as Markdown'); copy.onclick = () => labCopy(labNoteMd(n.locked ? { ...n, body: lockedText(n.id) } : n));
      const lock = el('button', 'btn ghost wg-mini', n.locked ? 'Unlock entry' : 'Lock entry…'); lock.title = 'A locked entry needs your workspace password to open and is left out of search';
      lock.onclick = () => toggleLocked(n, () => renderLab());
      const del = el('button', 'btn ghost wg-mini danger', 'Delete');
      del.onclick = () => askConfirm(`Delete “${n.title || 'Untitled'}”?`, 'Delete', () => { const before = snapshot(); state.lab.notebook = lab().notebook.filter((x) => x !== n); labUI.note = null; save(); renderLab(); undoable('Entry deleted.', before); });
      const share = el('button', 'btn ghost wg-mini', 'Share…'); share.onclick = () => shareAsFile('notebook', n);
      tools.append(stamp, copy, share, lock, del);
      const meta = el('div', 'lab-row'); meta.append(title, date, tags);
      ed.append(meta, tools, body);
    }
    const both = el('div', 'lab-note');
    both.append(list, ed);
    return [card('Lab notebook', both)];
  }

  // ---------- Identification key ----------
  function labKey() {
    const w = LabCalc.walk(labUI.key);
    const path = el('ol', 'lab-key-path');
    w.path.forEach((p, i) => {
      const li = el('li');
      const b = el('button', 'link', `${p.q}: ${p.label}`);
      b.title = 'Go back to this question';
      b.onclick = () => { labUI.key = labUI.key.slice(0, i); renderLab(); };
      li.append(b); path.append(li);
    });
    const box = el('div', 'lab-key-box');
    if (w.result) {
      box.append(el('p', 'lab-l', 'Most likely'), el('h2', 'lab-key-genus', w.result.genus));
      if (w.result.note) box.append(el('p', null, w.result.note));
      const ticks = LabCalc.ticks(w.path);
      const send = el('button', 'btn primary', 'Tick these in Sequence ID');
      send.title = 'Make a Sequence ID run with these answers ticked, to score them (and a sequence, if you add one)';
      send.onclick = () => {
        if (seqRuns().length >= SEQ_RUNS_MAX) return toast(`That is ${SEQ_RUNS_MAX} runs. Delete one first.`);
        const r = cleanSeqRuns([{ id: uid(), name: `ID key: ${w.result.genus}`.slice(0, 80), created: new Date().toISOString(), ticks, methods: { geno: false, pheno: true, morpho: true, sero: 'lancefield' in ticks, bio: false, resisto: false } }])[0];
        seqRuns().unshift(r); seqUI.id = r.id; seqUI.records = [];
        save(); goLab('seqid');
      };
      const note = el('button', 'btn ghost', 'Add to notebook');
      note.onclick = () => labToNotebook(`ID key: ${w.path.map((p) => `${p.q}: ${p.label}`).join('; ')} → ${w.result.genus}${w.result.note ? ` (${w.result.note})` : ''}`);
      const again = el('button', 'btn ghost', 'Start again'); again.onclick = () => { labUI.key = []; renderLab(); };
      const row = el('div', 'lab-row'); row.append(send, note, again);
      box.append(row);
    } else if (w.question) {
      box.append(el('h2', 'lab-key-q', w.question.q));
      const opts = el('div', 'lab-key-opts');
      for (const [v, label] of w.question.a) { const b = el('button', 'btn lab-key-opt', label); b.onclick = () => { labUI.key = [...labUI.key, v]; renderLab(); }; opts.append(b); }
      box.append(opts);
      if (labUI.key.length) { const back = el('button', 'btn ghost', '‹ Back'); back.onclick = () => { labUI.key = labUI.key.slice(0, -1); renderLab(); }; box.append(back); }
    }
    return [card('Identification key', el('p', 'set-hint', 'A genus-level teaching key from the Gram stain and common bench tests. Confirm with your lab’s standard methods.'), path, box)];
  }

  // the streaming hide-list (2.9.0-alpha.5): a notebook entry by id, or a word in its title or tags
  const labGoneNote = (n) => PV.on && !!n && pvGone(n.id, n.title, n.tags);
  function wireLab() {
    const tabs = $('#lab-sections');
    tabs.replaceChildren(...LAB_SECTIONS.map(([id, label, tip]) => { const b = el('button', null, label); b.type = 'button'; b.dataset.labSection = id; b.title = tip; b.setAttribute('role', 'tab'); b.onclick = () => goLabSection(id); return b; }));
    tabs.addEventListener('wheel', wheelStepper((dir) => { const i = LAB_SECTIONS.findIndex((t) => t[0] === labUI.section); goLabSection(LAB_SECTIONS[(i + dir + LAB_SECTIONS.length) % LAB_SECTIONS.length][0]); }), { passive: false });
    document.addEventListener('visibilitychange', () => labSchedule());
    // the sections may not all fit beside the section bar: the strip scrolls, with faded edges
    const edges = () => libTabsEdges('#lab-sections');
    tabs.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges); // both live as long as the page
  }
  window.heliumDiagnostics.lab = () => ({ tab: labUI.tab, timers: lab().timers.map((t) => ({ ...t })), plates: lab().plates.map((p) => ({ ...p })), notes: lab().notebook.length, marks: labUI.marks.length, photo: !!labUI.photo, key: [...labUI.key], tick: !!labUI.tick, rings: labRingCount });
