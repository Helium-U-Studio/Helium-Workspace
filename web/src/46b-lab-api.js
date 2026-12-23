  // ---------- Lab › API strips (2.7 test 2) ----------
  // Tick each well of an API 20 E, 20 NE, Staph, 20 Strep or 50 CH strip as it reads, and the
  // numerical profile builds as you go (LabCalc.apiProfile). The profile is looked up in
  // bioMérieux's own index: apiweb (needs internet and an account) or the printed book; Helium
  // has no copy of that database and never names an organism from a strip. Strips are kept in
  // lab.api (at most LAB_API_MAX), each with its name, strip type, results and when it was made.
  const LAB_API_MAX = 200;
  const API_ORDER = ['api20e', 'api20ne', 'apistaph', 'api20strep', 'api50ch'];
  const APIWEB_URL = 'https://apiweb.biomerieux.com';
  function cleanLabApi(list) {
    return (Array.isArray(list) ? list : []).slice(0, LAB_API_MAX).filter((s) => s && typeof s.id === 'string' && LabCalc.STRIPS[s.strip]).map((s) => ({
      id: s.id.slice(0, 64), strip: s.strip, name: String(s.name || '').slice(0, 80), results: LabCalc.apiClean(s.strip, s.results),
      created: typeof s.created === 'string' ? s.created.slice(0, 40) : new Date().toISOString(), notes: String(s.notes || '').slice(0, 2000),
      // apiweb's answer for this strip, as typed (checked when used: SeqId.cleanApiIds)
      idents: (Array.isArray(s.idents) ? s.idents : []).slice(0, 3).map((x) => ({ name: String((x && x.name) || '').slice(0, 80), pid: x && x.pid !== '' && Number.isFinite(Number(x.pid)) ? Number(x.pid) : '', t: x && x.t !== '' && Number.isFinite(Number(x.t)) ? Number(x.t) : '' })),
    }));
  }
  const labApi = () => (lab().api = lab().api || []);
  function labApiNew(strip) {
    if (labApi().length >= LAB_API_MAX) { toast(`That is ${LAB_API_MAX} strips. Delete one first.`); return null; }
    const st = LabCalc.STRIPS[strip];
    const s = { id: uid(), strip, name: `${st.name} ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`, results: {}, created: new Date().toISOString(), notes: '', idents: [] };
    labApi().unshift(s);
    labUI.apiId = s.id;
    save();
    return s;
  }
  function labApiPage() {
    const strips = labApi();
    let cur = strips.find((s) => s.id === labUI.apiId) || strips[0] || null;
    // the list and "new strip" buttons
    const pick = el('div', 'lab-row lab-api-new');
    for (const id of API_ORDER) {
      const b = el('button', 'btn', `+ ${LabCalc.STRIPS[id].name}`);
      b.title = LabCalc.STRIPS[id].for;
      b.dataset.apiNew = id;
      b.onclick = () => { labApiNew(id); renderLab(); };
      pick.append(b);
    }
    const list = el('div', 'lab-api-list');
    for (const s of strips.slice(0, 30)) {
      const b = el('button', 'lab-api-item' + (cur && s.id === cur.id ? ' active' : ''));
      const prof = LabCalc.apiProfile(s.strip, s.results);
      b.append(el('span', null, s.name || LabCalc.STRIPS[s.strip].name), el('span', 'set-hint', prof || LabCalc.STRIPS[s.strip].name));
      b.onclick = () => { labUI.apiId = s.id; renderLab(); };
      list.append(b);
    }
    const top = card('API strips', el('p', 'set-hint', 'Tick the wells as you read them. The profile number is looked up in bioMérieux’s index (apiweb, or the printed Analytical Profile Index); Helium does not name the organism from a strip.'), pick, ...(strips.length ? [list] : []));
    if (!cur) return [top];
    return [top, labApiStrip(cur)];
  }
  function labApiStrip(s) {
    const st = LabCalc.STRIPS[s.strip];
    const set = (code, v) => { if (v == null) delete s.results[code]; else s.results[code] = v; save(); renderLab(); };
    const head = el('div', 'lab-row lab-api-head');
    const name = el('input', 'input lab-api-name');
    name.value = s.name; name.maxLength = 80; name.setAttribute('aria-label', 'Strip name');
    name.onchange = () => { s.name = name.value.slice(0, 80); save(); renderLab(); };
    head.append(name, el('span', 'set-hint', `${st.name} · ${st.for} · ${st.hours}`));
    // the wells, in their groups of three
    const wells = el('div', 'lab-api-wells' + (st.noProfile ? ' many' : ''));
    const tests = new Map(st.tests.map((t) => [t[0], t]));
    for (const g of LabCalc.apiGroups(s.strip)) {
      const grp = el('div', 'lab-api-grp');
      for (const { code, value } of g) {
        const t = tests.get(code);
        const v = s.results[code];
        const w = el('button', 'lab-api-well' + (v === true ? ' pos' : v === false ? ' neg' : '') + (code === '0' ? ' ctl' : ''));
        w.type = 'button';
        w.dataset.code = code;
        w.disabled = code === '0';
        w.setAttribute('aria-label', `${code}, ${t[1]}: ${v === true ? 'positive' : v === false ? 'negative' : 'not read'}`);
        w.title = `${t[1]}\nPositive: ${t[2]}\nNegative: ${t[3]}${t[4] ? `\nAdd: ${t[4]}` : ''}`;
        w.append(el('b', null, code), el('span', 'lab-api-v', code === '0' ? 'control' : v === true ? '+' : v === false ? '−' : '?'));
        if (value && !st.noProfile) w.append(el('span', 'lab-api-w', String(value)));
        // a click goes not read → + → − → not read; + and − keys set it directly
        w.onclick = () => set(code, v === undefined ? true : v === true ? false : null);
        w.onkeydown = (e) => { if (e.key === '+' || e.key === '=') { e.preventDefault(); set(code, true); } else if (e.key === '-') { e.preventDefault(); set(code, false); } };
        grp.append(w);
      }
      if (!st.noProfile) {
        const d = el('div', 'lab-api-digit');
        d.textContent = String(g.reduce((n, x) => n + (s.results[x.code] === true ? x.value : 0), 0));
        grp.append(d);
      }
      wells.append(grp);
    }
    const read = st.tests.filter((t) => t[0] !== '0' && typeof s.results[t[0]] === 'boolean').length;
    const total = st.tests.filter((t) => t[0] !== '0').length;
    const prof = LabCalc.apiProfile(s.strip, s.results);
    const out = el('div', 'lab-api-out');
    if (st.noProfile) {
      const pos = st.tests.filter((t) => s.results[t[0]] === true).map((t) => t[0]);
      out.append(el('p', 'lab-l', 'Positive'), el('p', 'lab-api-pos', pos.length ? pos.join(' ') : 'None yet'), el('p', 'set-hint', 'API 50 CH has no numerical profile: enter the + and − results in apiweb.'));
    } else {
      out.append(el('p', 'lab-l', 'Numerical profile'), el('h2', 'lab-api-profile', prof), el('p', 'set-hint', read < total ? `${read} of ${total} read. Wells not read count as negative.` : 'All read.'));
    }
    const acts = el('div', 'lab-row');
    const copy = el('button', 'btn primary', st.noProfile ? 'Copy results' : 'Copy profile');
    copy.onclick = () => labCopy(st.noProfile ? labApiText(s) : prof, 'Copied.');
    const web = el('button', 'btn ghost', 'Look it up on apiweb');
    web.title = 'Opens bioMérieux apiweb in your browser (needs internet and an apiweb account)';
    web.onclick = () => (api ? api.openExternal(APIWEB_URL).catch(() => toast('Could not open the browser.')) : toast('Opening links needs the desktop app.'));
    const note = el('button', 'btn ghost', 'Add to notebook');
    note.onclick = () => labToNotebook(labApiText(s));
    const tick = el('button', 'btn ghost', 'Use in Sequence ID');
    tick.title = 'A Sequence ID run with this strip under Biotyping (its apiweb identification ranks species), the Gram stain it is for, and the oxidase result if it has one. Add a sequence there to combine both';
    tick.onclick = () => {
      if (seqRuns().length >= SEQ_RUNS_MAX) return toast(`That is ${SEQ_RUNS_MAX} runs. Delete one first.`);
      const ticks = st.gram ? { gram: st.gram } : {};
      if (typeof s.results.OX === 'boolean') ticks.oxidase = s.results.OX ? 'pos' : 'neg';
      const r = cleanSeqRuns([{ id: uid(), name: `${s.name}${prof ? ` (${prof})` : ''}`.slice(0, 80), created: new Date().toISOString(), ticks, apiStrip: s.id, methods: { geno: false, pheno: true, morpho: true, sero: false, bio: true, resisto: false } }])[0];
      seqRuns().unshift(r); seqUI.id = r.id; seqUI.records = [];
      save(); goLab('seqid');
    };
    const clear = el('button', 'btn ghost', 'Clear the wells');
    clear.onclick = () => { s.results = {}; save(); renderLab(); };
    const del = el('button', 'btn ghost danger', 'Delete strip');
    del.onclick = () => askConfirm(`Delete “${s.name}”?`, 'Delete', () => { lab().api = labApi().filter((x) => x.id !== s.id); labUI.apiId = null; save(); renderLab(); });
    acts.append(copy, web, note, tick, clear, del);
    const idBox = labApiIdents(s, () => renderLab());
    const notes = el('textarea', 'input lab-api-notes');
    notes.placeholder = 'Notes: the isolate, the plate, the apiweb answer…'; notes.maxLength = 2000; notes.value = s.notes;
    notes.setAttribute('aria-label', 'Strip notes');
    notes.onchange = () => { s.notes = notes.value.slice(0, 2000); save(); };
    const guide = el('details', 'lab-api-guide');
    guide.append(el('summary', null, 'Reading table'));
    const tbl = el('table', 'lab-api-table');
    const hr = el('tr'); for (const h of ['Test', '', 'Positive', 'Negative', 'Add']) hr.append(el('th', null, h));
    tbl.append(hr);
    for (const t of st.tests) { const r = el('tr'); for (const c of [t[0], t[1], t[2], t[3], t[4] || '']) r.append(el('td', null, c)); tbl.append(r); }
    guide.append(tbl, el('p', 'set-hint', 'From bioMérieux’s package insert for the strip. Follow your lab’s method and the insert that came with your kit.'));
    return card(st.name, head, wells, out, acts, idBox, notes, guide);
  }
  const labApiText = (s) => {
    const st = LabCalc.STRIPS[s.strip];
    const pos = st.tests.filter((t) => s.results[t[0]] === true).map((t) => t[0]);
    const neg = st.tests.filter((t) => s.results[t[0]] === false).map((t) => t[0]);
    const prof = LabCalc.apiProfile(s.strip, s.results);
    return `${s.name} (${st.name})${prof ? `: profile ${prof}` : ''}. Positive: ${pos.join(' ') || 'none'}. Negative: ${neg.join(' ') || 'none'}.${s.notes ? ` ${s.notes}` : ''}`;
  };
  window.heliumDiagnostics.labApi = () => labApi().map((s) => ({ ...s, results: { ...s.results }, profile: LabCalc.apiProfile(s.strip, s.results) }));
  // apiweb's identification of a strip: up to three choices (species, % ID, T), typed from apiweb
  function labApiIdents(s, repaint) {
    if (!Array.isArray(s.idents)) s.idents = [];
    const box = el('div', 'lab-api-ids');
    box.append(el('p', 'lab-l', 'apiweb’s identification'), el('p', 'set-hint', 'Type what apiweb (or the printed index) says for this profile: the species, its % ID and T. Sequence ID uses it to rank species.'));
    const rows = [0, 1, 2].map((i) => s.idents[i] || { name: '', pid: '', t: '' });
    rows.forEach((x, i) => {
      const r = el('div', 'lab-api-id');
      const name = el('input', 'input'); name.placeholder = i ? `Choice ${i + 1} (optional)` : 'e.g. Escherichia coli 1'; name.value = x.name; name.maxLength = 80; name.setAttribute('aria-label', `Choice ${i + 1} species`);
      const pid = el('input', 'input lab-num'); pid.type = 'number'; pid.min = '0'; pid.max = '100'; pid.step = 'any'; pid.placeholder = '% ID'; pid.value = x.pid === '' ? '' : String(x.pid); pid.setAttribute('aria-label', `Choice ${i + 1} % ID`);
      const t = el('input', 'input lab-num'); t.type = 'number'; t.min = '0'; t.max = '1'; t.step = 'any'; t.placeholder = 'T'; t.value = x.t === '' ? '' : String(x.t); t.setAttribute('aria-label', `Choice ${i + 1} T index`);
      const set = () => {
        const all = [0, 1, 2].map((k) => s.idents[k] || { name: '', pid: '', t: '' });
        all[i] = { name: name.value.trim().slice(0, 80), pid: pid.value === '' ? '' : Number(pid.value), t: t.value === '' ? '' : Number(t.value) };
        while (all.length && !all[all.length - 1].name) all.pop();
        s.idents = all;
        save();
        if (repaint) repaint();
      };
      name.onchange = set; pid.onchange = set; t.onchange = set;
      r.append(name, pid, t);
      box.append(r);
    });
    const bad = s.idents.filter((x) => x.name && !SeqId.cleanApiIds([x]).length);
    if (bad.length) box.append(el('p', 'set-hint lab-warn', `Not read as a species: ${bad.map((x) => `“${x.name}”`).join(', ')} (it needs a genus and species, like “Escherichia coli”).`));
    return box;
  }

