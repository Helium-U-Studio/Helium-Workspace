  // ---------- Office: what only Helium can do (3.7.3) ----------
  // The “Helium” tab of the ribbon: citations from the Library with a list of references that keeps
  // itself right (web/cite.js), graphs from Sheets and R that can be drawn again when the numbers
  // change, equations in LaTeX, a document as slides and slides as a handout (web/ooxml.js).
  // A citation carries everything about its sources in the document itself (a field Word leaves alone),
  // so the file stays whole on another computer. A graph is a picture whose title says where it is from:
  // helium-graph:sheet:<sheet>:<graph> or helium-graph:r:<script>#<which plot>.
  const OF_GRAPH = 'helium-graph:', OF_CITE_MAX = 30, OF_LIST_SHOWN = 200, OF_GRAPH_WIDE = 560;
  const ofSvgIcon = (d) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#5b82e8" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`)}`;
  const OF_ART = {
    cite: ofSvgIcon('<path d="M9 7H5v5h4l-2 5M19 7h-4v5h4l-2 5"/>'), list: ofSvgIcon('<path d="M4 6h16M8 10h12M4 14h16M8 18h12"/>'), style: ofSvgIcon('<path d="M4 19 10 5l6 14M6.200 14h7.600M18 9v10M15 12h6"/>'),
    graph: ofSvgIcon('<path d="M4 4v16h16"/><path d="m7 15 4-5 3 3 5-7"/>'), again: ofSvgIcon('<path d="M20 11a8 8 0 1 0-2.300 6.300M20 5v6h-6"/>'), tex: ofSvgIcon('<path d="M17 5H7l6 7-6 7h10"/>'),
    slides: ofSvgIcon('<rect x="3" y="4" width="18" height="12" rx="1.500"/><path d="M12 16v4M8 20h8"/>'), paper: ofSvgIcon('<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>'), art: ofSvgIcon('<rect x="3" y="4" width="18" height="16" rx="1.500"/><path d="m4 17 5-6 4 4 3-3 4 5"/><circle cx="16" cy="8.500" r="1.500"/>'), who: ofSvgIcon('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>'),
  };
  /** The ribbon takes only PNG pictures: the drawings above, made once, when the first file is opened. */
  let ofPng = null;
  function ofIconsReady() {
    ofPng = ofPng || Promise.all(Object.keys(OF_ART).map(async (k) => {
      const im = new Image(); im.width = im.height = 64; im.src = OF_ART[k]; try { await im.decode(); } catch { OF_ART[k] = ''; return; } const c = el('canvas'); c.width = c.height = 64; c.getContext('2d').drawImage(im, 0, 0, 64, 64); OF_ART[k] = c.toDataURL('image/png');
    }));
    return ofPng;
  }
  function ofRibbon(s) {
    const c = (id, label, art, title, fn, size = 'large') => ({ id, label, ...(OF_ART[art] ? { iconImage: OF_ART[art] } : {}), size, title, run: () => { Promise.resolve(fn(s)).catch((e) => toast(ofSay(e))); } });
    const graphs = { label: 'Graphs', commands: [c('graph', 'Graph', 'graph', 'Put a graph from Sheets or R here', ofGraph), c('graphs-again', 'Update graphs', 'again', 'Draw the graphs of this file again, with the numbers as they are now', (x) => ofGraphsAgain(x))] };
    const me = { label: 'You', commands: [c('name', 'Your name', 'who', 'The name on comments and changes', () => askName({ heading: 'Your name on comments and changes', name: state.settings.officeName || '', maxLength: 80, allowEmpty: true, onSave: (n) => { state.settings.officeName = n; save(); toast('Used from the next file you open.'); } }))] };
    if (s.kind === 'slides') return [{ id: 'helium', label: 'Helium', groups: [graphs, { label: 'Pictures', commands: [c('painting', 'Painting', 'art', 'One of Helium’s paintings as the background of this slide', ofPainting)] }, { label: 'Turn into', commands: [c('handout', 'Handout', 'paper', 'A document with the words of the slides and the notes', (x) => ofToHandout(libItem(x.id)))] }, me] }];
    if (s.kind === 'cells') return [{ id: 'helium', label: 'Helium', groups: [{ label: 'Sheets', commands: [c('to-sheets', 'To Sheets', 'graph', 'Put this sheet in Helium’s Sheets: graphs with error bars, statistics and R', (x) => ofToSheets(libItem(x.id)))] }, me] }];
    return [{ id: 'helium', label: 'Helium', groups: [
      { label: 'References', commands: [c('cite', 'Cite', 'cite', 'Cite something from your Library (Ctrl+Alt+C)', ofCite), c('references', 'Reference list', 'list', 'Put the list of references at the end; it follows the citations by itself', ofList), c('style', 'Style', 'style', 'Harvard, APA or Vancouver, for the whole document', ofStyle)] },
      graphs, { label: 'Maths', commands: [c('latex', 'LaTeX', 'tex', 'An equation written in LaTeX', ofLatex)] }, { label: 'Turn into', commands: [c('slides', 'Slides', 'slides', 'A presentation made from the headings, with the text in the notes', (x) => ofToSlides(libItem(x.id)))] }, me] }];
  }

  // ----- workbooks and Helium's Sheets -----
  /** The sheet in front of a workbook as one of Helium's Sheets. A formula Sheets does not know becomes its value. */
  async function ofToSheets(it) {
    const s = await ofOpen(it.id); if (!s) return;
    const got = s.ed.sheet(SHEET_CELLS_MAX), cells = {}; let left = got.left;
    for (const [ref, x] of Object.entries(got.cells)) { if (Sheet.parseRef(ref)) cells[ref] = x.formula || x.value; else left++; }
    if (!Object.keys(cells).length) { toast('This sheet is empty.'); return; }
    const said = Sheet.evaluate(cells); let turned = 0;
    for (const [ref, x] of Object.entries(got.cells)) if (cells[ref] !== undefined && x.formula) { const v = said[ref]; if (String(v).startsWith('#') || (Number.isFinite(Number(x.value)) && x.value !== '' && !(Math.abs(Number(v) - Number(x.value)) <= 1e-9 * Math.max(1, Math.abs(Number(x.value)))))) { cells[ref] = x.value; turned++; } }
    const made = newSheet(`${it.title}: ${got.name}`.slice(0, 80), cells); if (!made) return;
    libUI.tab = 'sheets'; setMode('library');
    toast(`It is in Sheets now.${turned ? ` ${plural(turned, 'formula')} Sheets does not know ${turned === 1 ? 'is' : 'are'} there as ${turned === 1 ? 'its value' : 'their values'}.` : ''}${left ? ` ${plural(left, 'cell')} did not fit.` : ''}`);
  }
  /** One of Helium's Sheets as an Excel file: what was typed, formulas too. */
  async function ofFromSheet(sheet) {
    const u = Sheet.used(sheet.cells), rows = [], title = ofFree(sheet.name);
    for (let r = 0; r < u.rows; r++) { const row = []; for (let c = 0; c < u.cols; c++) row.push(sheet.cells[Sheet.refName(c, r)] ?? ''); rows.push(row); }
    return ofAdd(title, 'xlsx', await Ooxml.xlsx([{ name: sheet.name, rows, plain: true }], { title, author: state.settings.officeName || '', when: new Date().toISOString().slice(0, 19) + 'Z' }));
  }

  // ----- citations -----
  const ofStyleNow = (s) => s.ed.style() || state.settings.officeStyle || 'harvard';
  /** Library items that can be cited: everything but R scripts, pictures, sound and the like. */
  const ofCitable = () => LIB().items.filter((it) => !(ofKind(it) && it.made) && !['image', 'audio', 'video', 'code', 'table', 'seq'].includes(kindOf(it)) && !pvItemHidden(it) && !(PV.on && it.hide));
  const ofSource = (it) => Cite.fromEntry(Refs.entryOf(it), it.ref);
  function ofCite(s) {
    if (!s.ed) return;
    const here = s.ed.citationHere(), chosen = here ? here.items.map((x) => Cite.source(x)) : [], style = ofStyleNow(s);
    const { box, close } = shWindow(here ? 'Change this citation' : 'Cite', 'of-cite');
    const q = el('input', 'plain-input'); q.type = 'search'; q.placeholder = 'Title, author, year or words of the reference'; q.setAttribute('aria-label', 'Find in your Library');
    const picked = el('div', 'of-picked'), list = el('div', 'of-found'), opt = el('div', 'of-copt'), pages = el('input', 'plain-input'), bare = el('input'), foot = el('div', 'modal-foot'), look = el('p', 'of-preview');
    pages.placeholder = 'Page, e.g. 12 or 12-14'; pages.setAttribute('aria-label', 'Page'); pages.maxLength = 40; pages.value = here ? here.pages || '' : ''; bare.type = 'checkbox'; bare.checked = !!(here && here.bare);
    const lb = el('label', 'sh-orow flag'); lb.append(bare, el('span', null, 'Only the year (the name is in my sentence)')); opt.append(pages); if (!['vancouver', 'raised'].includes(style)) opt.append(lb);
    const data = () => ({ v: 1, style, items: chosen, ...(pages.value.trim() ? { pages: pages.value.trim() } : {}), ...(bare.checked ? { bare: true } : {}) });
    const put = ofBtn('btn primary', here ? 'Change' : 'Put it in', '', async () => {
      if (!chosen.length) return;
      close(); s.ed.cite(data(), here ? here.at : null); ofRefresh(s); s.ed.focus();
    });
    const paint = () => {
      picked.replaceChildren(...chosen.map((x, i) => {
        const chip = el('span', 'of-chip'), lacks = Cite.missing(x), b = ofBtn('of-chipname', x.title.length > 60 ? `${x.title.slice(0, 58)}…` : x.title, 'Its details', () => ofDetails(x, (n) => { chosen[i] = n; const it = libItem(n.id); if (it) { it.ref = { type: n.type, title: n.title, authors: n.authors, ...Object.fromEntries(Cite.FIELDS.filter((k) => k !== 'title' && n[k]).map((k) => [k, n[k]])) }; save(); } paint(); }));
        chip.append(b); if (lacks.length) chip.append(el('em', null, `add ${lacks.join(', ')}`)); chip.append(ofBtn('of-tabx', '✕', 'Take it out', () => { chosen.splice(i, 1); paint(); })); return chip;
      }));
      put.disabled = !chosen.length; const r = chosen.length ? Cite.render([data()], style) : null;
      look.replaceChildren(); if (r) { look.append(el(r.texts[0].raised ? 'sup' : 'b', null, r.texts[0].text), el('br')); for (const run of r.list[0].runs) look.append(el(run.i ? 'i' : 'span', null, run.text)); }
      find();
    };
    const find = () => {
      const w = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean), have = new Set(chosen.map((x) => x.id)), out = [];
      const old = new Map(); for (const c of s.ed.citations()) for (const x of c.items || []) if (x.id && !libItem(x.id)) old.set(x.id, Cite.source(x)); // cited here, but not in this Library
      for (const x of [...old.values(), ...ofCitable().map(ofSource)]) { if (have.has(x.id)) continue; const t = `${x.title} ${Cite.peopleText(x.authors)} ${x.year || ''} ${x.venue || ''}`.toLowerCase(); if (w.every((k) => t.includes(k))) out.push(x); }
      list.replaceChildren(...out.slice(0, OF_LIST_SHOWN).map((x) => { const b = ofBtn('of-src', '', '', () => { if (chosen.length >= OF_CITE_MAX) return toast(`A citation holds up to ${OF_CITE_MAX} sources.`); chosen.push(x); q.value = ''; paint(); q.focus(); return undefined; }); b.append(el('b', null, x.title), el('small', null, [Cite.peopleText(x.authors.slice(0, 3)) + (x.authors.length > 3 ? ' et al.' : ''), x.year, x.venue || x.publisher].filter(Boolean).join(' · ') || 'No details yet')); return b; }));
      if (!out.length) list.append(el('p', 'set-hint', ofCitable().length ? 'Nothing in your Library with those words.' : 'Your Library has nothing to cite yet. Save papers in Library › Online, or write a source by hand.'));
    };
    q.oninput = find; q.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); const f = list.querySelector('.of-src'); if (q.value.trim() && f) f.click(); else if (chosen.length) put.click(); } };
    pages.oninput = bare.onchange = paint;
    foot.append(ofBtn('btn ghost', 'A source by hand…', 'Something that is not in your Library', () => ofDetails(Cite.source({ id: `hand-${uid()}`, title: '' }), (n) => { chosen.push(n); paint(); })));
    if (here) foot.append(ofBtn('btn ghost', 'Take it out', 'Remove this citation', () => { close(); s.ed.removeCitation(here.at); ofRefresh(s); }));
    foot.append(put); box.append(q, picked, list, opt, look, foot); paint(); setTimeout(() => q.focus(), 0);
  }
  /** The details of a source, to fill in what the Library does not know. */
  function ofDetails(src, onSave) {
    const { box, close } = shWindow('Details of the source', 'of-src-form'), form = el('div', 'of-form'), x = { ...src }, inputs = {};
    const kind = el('select', 'lib-sort'); kind.setAttribute('aria-label', 'Kind'); for (const [k, l] of Object.entries(Cite.TYPES)) kind.append(new Option(l, k, false, k === x.type));
    const field = (k, label, value, tip, tag = 'input') => { const l = el('label', 'of-field'), i = el(tag, 'plain-input'); i.value = value || ''; i.maxLength = 600; if (tip) i.placeholder = tip; l.append(el('span', null, label), i); inputs[k] = i; return l; };
    const kl = el('label', 'of-field'); kl.append(el('span', null, 'Kind'), kind);
    const rows = { title: field('title', 'Title', x.title === 'Untitled' ? '' : x.title), authors: field('authors', 'Authors', Cite.peopleText(x.authors), 'Fleming, Alexander; Chain, Ernst'), year: field('year', 'Year', x.year), venue: field('venue', 'Journal or book', x.venue), volume: field('volume', 'Volume', x.volume), issue: field('issue', 'Issue', x.issue), pages: field('pages', 'Pages', x.pages, '226-236'), publisher: field('publisher', 'Publisher', x.publisher), edition: field('edition', 'Edition', x.edition), doi: field('doi', 'DOI', x.doi, '10.1038/171737a0'), url: field('url', 'Address', x.url, 'https://…'), accessed: field('accessed', 'Looked at on', x.accessed, new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })) };
    const uses = { article: ['venue', 'volume', 'issue', 'pages', 'doi', 'url'], book: ['publisher', 'edition', 'doi', 'url'], chapter: ['venue', 'publisher', 'pages', 'doi'], web: ['publisher', 'url', 'accessed'], report: ['publisher', 'doi', 'url'], thesis: ['publisher', 'url'] };
    const show = () => { for (const k of Object.keys(rows)) if (!['title', 'authors', 'year'].includes(k)) rows[k].hidden = !uses[kind.value].includes(k); }; kind.onchange = show; show();
    form.append(kl, ...Object.values(rows)); const foot = el('div', 'modal-foot');
    foot.append(ofBtn('btn primary', 'Keep', '', () => { const v = { id: x.id, type: kind.value }; for (const k of Object.keys(rows)) v[k] = rows[k].hidden ? '' : inputs[k].value; if (!v.title.trim()) { inputs.title.focus(); return; } close(); onSave(Cite.source(v)); })); box.append(form, foot);
  }
  function ofRefresh(s, style) { try { return s.ed.refresh(Cite.render, style); } catch (e) { toast(`The citations could not be brought up to date: ${ofSay(e)}`); return 0; } }
  function ofList(s) {
    if (!s.ed.citations().length) { toast('Cite something first (Helium › Cite). The list is made from the citations.'); return; }
    if (s.ed.hasList()) { ofRefresh(s); toast('The list is up to date. It follows the citations by itself.'); return; }
    const style = ofStyleNow(s); s.ed.addList(style, Cite.STYLES[style].heading); ofRefresh(s, style); toast('The list is at the end of the document.');
  }
  function ofStyle(s) {
    const now = ofStyleNow(s), { box, close } = shWindow('Style of the references', 'of-ask'), row = el('div', 'of-styles');
    for (const [k, st] of Object.entries(Cite.STYLES)) { const b = ofBtn(`of-style${k === now ? ' on' : ''}`, '', '', () => { close(); state.settings.officeStyle = k; save(); if (s.ed.citations().length || s.ed.hasList()) ofRefresh(s, k); toast('The style of the references has changed.'); }); b.append(el('b', null, st.label), el('small', null, st.hint)); if (k === now) b.setAttribute('aria-current', 'true'); row.append(b); }
    box.append(row, el('p', 'set-hint', 'Every citation and the list change at once. Check them against your own university’s guide before you hand something in: guides differ in small things.'));
  }

  // ----- equations -----
  function ofLatex(s) {
    const { box, close } = shWindow('An equation in LaTeX', 'of-ask'), t = el('textarea', 'plain-input of-tex'), foot = el('div', 'modal-foot'), own = el('input'), l = el('label', 'sh-orow flag'), bad = el('p', 'set-hint');
    t.placeholder = String.raw`\frac{dN}{dt} = \mu N`; t.setAttribute('aria-label', 'LaTeX'); own.type = 'checkbox'; own.checked = true; l.append(own, el('span', null, 'On a line of its own')); bad.setAttribute('role', 'alert');
    const put = ofBtn('btn primary', 'Put it in', '', () => { try { s.ed.equation(t.value.trim(), own.checked); close(); s.ed.focus(); } catch (e) { bad.textContent = ofSay(e); } });
    t.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); put.click(); } }; foot.append(put); box.append(t, l, bad, foot); setTimeout(() => t.focus(), 0);
  }

  // ----- graphs that can be drawn again -----
  const ofBlobBytes = async (b) => new Uint8Array(await b.arrayBuffer());
  async function ofSheetGraph(sheet, chart) { const d = Plot.draw(chart, Sheet.evaluate(sheet.cells)); if (!d.ok) return null; const b = await chartPng(d.svg, Plot.PIC); return { data: await ofBlobBytes(b), type: 'image/png', name: 'graph.png' }; }
  const OF_R_WAIT_MS = 120000;
  /** Runs a script of Lab › R and gives the plots it makes, without touching the console or your variables. */
  async function ofRPlots(path) {
    if (rb.report || rx.state === 'busy' || rx.queue.length) throw new Error('R is busy. Try again when it has finished.');
    await rSaveAll(); const code = await api.rScriptRead(path);
    if (!await rStart(true)) throw new Error(rx.why || 'R did not start.');
    const plots = new Map(); let bad = ''; rb.report = true;
    try {
      rCall('.hw$aside(TRUE)'); rCall(`.hw$size(${7 * R_FIG_DPI}, ${Math.round(4.6 * R_FIG_DPI)}, 2)`);
      const parts = /\.rmd$/i.test(path) ? RTalk.report(code).parts.filter((p) => p.code != null && p.opts.eval).map((p) => p.code) : [code];
      for (const c of parts) {
        const run = rRun(c, { file: path.split('/').pop(), quiet: true, sink: (m) => { if (m.bytes) plots.set(m.id, m.bytes); if (m.t === 'err') bad = m.m; } });
        let t = 0; const ok = await Promise.race([run, new Promise((r) => { t = setTimeout(() => r('late'), OF_R_WAIT_MS); })]); clearTimeout(t); if (ok === 'late') throw new Error('The script takes more than two minutes. Run it in Lab › R instead.'); if (!ok) throw new Error(`The script stopped: ${bad || 'see Lab › R'}`);
      }
    } finally { rb.report = false; if (rAlive()) { rCall('.hw$aside(FALSE)'); rCall(`.hw$size(${rx.size[0]}, ${rx.size[1]}, ${R_SCALE})`); rRefresh(); } }
    return [...plots.values()].map((b) => ({ data: new Uint8Array(b), type: 'image/png', name: 'plot.png' }));
  }
  async function ofGraph(s) {
    const { box, close } = shWindow('Put a graph in', 'of-graphs'), grid = el('div', 'of-ggrid'), wide = s.kind === 'word' ? { width: OF_GRAPH_WIDE } : {};
    const add = async (pic, mark, alt) => { close(); await s.ed.picture(pic, { mark, alt, ...wide }); toast('The graph is in. “Update graphs” draws it again when the numbers have changed.'); };
    let n = 0;
    for (const sh of vSheets()) for (const c of sh.charts || []) {
      const d = Plot.draw(c, Sheet.evaluate(sh.cells)); if (!d.ok) continue; n++;
      const title = c.title || sh.name, b = ofBtn('of-gpick', '', `“${title}”, from the sheet “${sh.name}”`, async () => { if (!c.id) { c.id = uid(); save({ quiet: true }); } await add(await ofSheetGraph(sh, c), `${OF_GRAPH}sheet:${sh.id}:${c.id}`, title); });
      const im = el('img'); im.alt = ''; im.src = `data:image/svg+xml,${encodeURIComponent(d.svg)}`; b.append(im, el('span', null, title), el('small', null, sh.name)); grid.append(b);
    }
    box.append(el('h3', 'lib-h', 'From Sheets')); box.append(n ? grid : el('p', 'set-hint', 'No graphs in your sheets yet. Make one in Library › Sheets, also from a plate reader’s file.'));
    const rbox = el('div', 'of-rlist'); box.append(el('h3', 'lib-h', 'From R'), rbox);
    try {
      const list = (await api.rScripts()).entries.filter((e) => !e.dir && /\.(r|rmd)$/i.test(e.path)); if (!list.length) rbox.append(el('p', 'set-hint', 'No scripts yet. Write one in Lab › R; its plots can stand here.'));
      for (const f of list) rbox.append(ofBtn('btn ghost', f.path.split('/').pop(), 'Run it, and choose one of its plots', async (e) => {
        const b = e.currentTarget; b.disabled = true; b.textContent = 'Running…';
        try {
          const got = await ofRPlots(f.path); if (!got.length) { toast('That script makes no plots.'); return; }
          const row = el('div', 'of-ggrid'); got.forEach((p, i) => { const k = ofBtn('of-gpick', '', `Plot ${i + 1}`, () => { URL.revokeObjectURL(im.src); return add(p, `${OF_GRAPH}r:${f.path}#${i + 1}`, `${f.path.split('/').pop()}, plot ${i + 1}`); }), im = el('img'); im.alt = ''; im.src = URL.createObjectURL(new Blob([p.data], { type: p.type })); im.onload = () => URL.revokeObjectURL(im.src); k.append(im, el('span', null, `Plot ${i + 1}`)); row.append(k); }); b.after(row);
        } catch (x) { toast(ofSay(x)); } finally { b.disabled = false; b.textContent = f.path.split('/').pop(); }
      }));
    } catch (e) { rbox.append(el('p', 'set-hint', `The scripts could not be listed: ${ofSay(e)}`)); }
  }
  async function ofGraphsAgain(s) {
    const marks = [...new Set(s.ed.pictures(OF_GRAPH).map((p) => p.mark))]; if (!marks.length) { toast('This file has no graphs from Sheets or R yet (Helium › Graph).'); return; }
    let done = 0; const lost = [], r = new Map(); toast('Drawing the graphs again…');
    for (const m of marks) {
      const [kind, ...rest] = m.slice(OF_GRAPH.length).split(':'), key = rest.join(':'); let pic = null;
      try {
        if (kind === 'sheet') { const [sid, cid] = key.split(':'), sh = vSheets().find((x) => x.id === sid), c = sh && (sh.charts || []).find((x) => x.id === cid); if (c) pic = await ofSheetGraph(sh, c); }
        if (kind === 'r') { const at = key.lastIndexOf('#'), path = key.slice(0, at); if (!r.has(path)) r.set(path, await ofRPlots(path)); pic = r.get(path)[Number(key.slice(at + 1)) - 1] || null; }
      } catch (e) { lost.push(ofSay(e)); continue; }
      if (pic) done += await s.ed.redraw(m, pic); else lost.push(kind === 'sheet' ? 'a sheet or its graph is gone' : 'a script no longer makes that plot');
    }
    toast(`${done ? `${plural(done, 'graph')} drawn again.` : ''}${lost.length ? ` ${lost.length} left as ${lost.length === 1 ? 'it was' : 'they were'}: ${[...new Set(lost)].slice(0, 2).join('; ')}.` : ''}`.trim());
  }

  // ----- a painting behind a slide -----
  const OF_ART_W = 1920, OF_ART_H = 1080;
  async function ofPainting(s) {
    const { box, close } = shWindow('A painting for this slide', 'of-graphs'), grid = el('div', 'of-ggrid'); box.append(el('p', 'set-hint', 'A still picture of one of Helium’s living backgrounds, behind everything else on the slide.'), grid);
    const imgs = new Map(); for (const [id, name] of Wall.LIVE) {
      const b = ofBtn('of-gpick', '', name, async () => { b.disabled = true; try { const pic = await wallStill(id, OF_ART_W, OF_ART_H); close(); await s.ed.picture(pic, { mark: `helium-painting:${id}`, alt: name, back: true }); } catch (e) { b.disabled = false; toast(ofSay(e)); } });
      const im = el('img'); im.alt = ''; const had = wallThumb(id); if (had) im.src = had; else im.hidden = true; imgs.set(id, im); b.append(im, el('span', null, name)); grid.append(b);
    }
    wallThumbsDraw((id, url) => { const im = imgs.get(id); if (im) { im.src = url; im.hidden = false; } }, () => box.isConnected);
  }

  // ----- one thing into another -----
  const ofPicOk = (t) => /^image\/(png|jpeg|gif)$/.test(t);
  async function ofToSlides(it) {
    const s = await ofOpen(it.id); if (!s) return;
    const blocks = s.ed.content(), { box, close } = shWindow('Make slides of this document', 'of-ask'), row = el('div', 'of-row'), n = Ooxml.toSlides(blocks, { title: it.title }).length;
    box.append(el('p', null, `${plural(n, 'slide')}: one for each heading. Long paragraphs become their first sentence, and the whole of them goes in the speaker notes. Pictures, tables and equations get slides of their own. The document stays as it is.`));
    for (const [id, t] of Object.entries(Ooxml.THEMES)) { const b = ofBtn('of-pick slides', '', `In the look “${t.label}”`, async () => { close(); const title = ofFree(`${it.title} (slides)`); await ofAdd(title, 'pptx', await Ooxml.pptx(Ooxml.toSlides(blocks, { title: it.title, author: state.settings.officeName || '' }), { theme: id, title, author: state.settings.officeName || '', when: new Date().toISOString().slice(0, 19) + 'Z' })); }), p = el('span', 'of-sheet'); p.style.background = `#${t.lt1}`; p.style.color = `#${t.dk1}`; p.style.setProperty('--a', `#${t.accents[0]}`); p.append(el('b', null, 'Aa')); b.append(p, el('span', null, t.label)); row.append(b); }
    box.append(row);
  }
  async function ofToHandout(it) {
    const s = await ofOpen(it.id); if (!s) return;
    const title = ofFree(`${it.title} (handout)`); await ofAdd(title, 'docx', await Ooxml.docx(Ooxml.toHandout(await s.ed.content(), { title: it.title }), { look: 'clean', title, author: state.settings.officeName || '', when: new Date().toISOString().slice(0, 19) + 'Z' }));
  }
  /** Helium's own rich text (a written document, a page of a project) as blocks for a Word document. */
  async function ofBlocks(html, { pages = false } = {}) {
    const t = document.createElement('template'); t.innerHTML = sanitize(html, { pages }); const out = [];
    const INLINE = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', STRIKE: 's', DEL: 's', SUP: 'sup', SUB: 'sub', CODE: 'code' };
    const picture = async (im) => {
      try {
        const src = pages ? api.docMediaUrl(im.dataset.file) : im.getAttribute('src'); let b = src.startsWith('data:') ? new Blob([Uint8Array.from(atob(src.split(',')[1]), (c) => c.charCodeAt(0))], { type: src.slice(5).split(';')[0] }) : await (await fetch(src)).blob();
        const bm = await createImageBitmap(b), w = bm.width, h = bm.height; if (!ofPicOk(b.type)) { const c = el('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(bm, 0, 0); b = await new Promise((r) => c.toBlob(r, 'image/png')); } bm.close();
        out.push({ t: 'img', data: await ofBlobBytes(b), type: b.type, w, h, alt: im.alt || '' });
      } catch { /* a picture that is gone */ }
    };
    async function inline(node, mark, runs) {
      for (const c of node.childNodes) {
        if (c.nodeType === 3) { if (c.data) runs.push({ ...mark, text: c.data.replace(/\s*\n\s*/g, ' ') }); continue; } if (c.nodeType !== 1) continue;
        if (c.tagName === 'BR') runs.push({ text: '\n' }); else if (c.tagName === 'IMG') await picture(c);
        else if (['UL', 'OL', 'TABLE', 'P', 'DIV', 'PRE', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'HR', 'DETAILS'].includes(c.tagName)) { /* a block in a line: walked by whoever holds it */ } else await inline(c, { ...mark, ...(INLINE[c.tagName] ? { [INLINE[c.tagName]]: true } : {}), ...(c.tagName === 'A' && /^(https?|mailto):/i.test(c.getAttribute('href') || '') ? { link: c.getAttribute('href') } : {}) }, runs);
      }
      return runs;
    }
    const full = (r) => r.some((x) => x.text && x.text.trim());
    async function walk(node, ctx = {}) {
      let loose = []; const flush = () => { if (full(loose)) out.push({ t: 'p', runs: loose, ...ctx }); loose = []; };
      for (const c of node.childNodes) {
        const tag = c.nodeType === 1 ? c.tagName : '';
        if (!/^(P|DIV|H[1-6]|UL|OL|TABLE|BLOCKQUOTE|PRE|HR|DETAILS|SUMMARY|IMG)$/.test(tag)) { const shell = document.createElement('span'); shell.append(c.cloneNode(true)); await inline(shell, {}, loose); continue; }
        flush();
        if (/^H/.test(tag) && tag !== 'HR') out.push({ t: 'h', l: Math.min(4, Number(tag[1])), runs: await inline(c, {}, []) });
        else if (tag === 'UL' || tag === 'OL') await items(c, 0);
        else if (tag === 'TABLE') { const rows = []; for (const tr of c.querySelectorAll('tr')) { const cells = []; for (const td of tr.children) cells.push(await inline(td, {}, [])); if (cells.length) rows.push(cells); } if (rows.length) out.push({ t: 'table', rows, head: !!c.querySelector('th') }); } else if (tag === 'PRE') for (const line of (c.textContent || '').split('\n')) out.push({ t: 'p', style: 'code', runs: [{ text: line }] });
        else if (tag === 'HR') out.push({ t: 'p', runs: [] }); else if (tag === 'IMG') await picture(c);
        else if (tag === 'BLOCKQUOTE') await walk(c, { style: 'quote' }); else if (tag === 'SUMMARY') out.push({ t: 'p', runs: await inline(c, { b: true }, []) }); else await walk(c, ctx);
      }
      flush();
    }
    async function items(list, l) {
      for (const li of list.children) {
        if (li.tagName === 'UL' || li.tagName === 'OL') { await items(li, l + 1); continue; } const check = li.getAttribute('data-check'), runs = await inline(li, {}, []);
        out.push({ t: 'li', l, o: list.tagName === 'OL', runs: check === null ? runs : [{ text: check === '1' ? '☑ ' : '☐ ' }, ...runs] }); for (const sub of li.children) if (sub.tagName === 'UL' || sub.tagName === 'OL') await items(sub, l + 1); else if (sub.tagName === 'P' || sub.tagName === 'DIV') await inline(sub, {}, runs);
      }
    }
    await walk(t.content); return out;
  }
  /** A written document or a project page as a Word document in Office. What it is made from stays. */
  async function ofFromHtml(title, html, opts) {
    const name = ofFree(title || 'Untitled'), blocks = [{ t: 'h', l: 0, runs: [{ text: title || 'Untitled' }] }, ...await ofBlocks(html, opts)];
    return ofAdd(name, 'docx', await Ooxml.docx(blocks, { look: 'clean', title: name, author: state.settings.officeName || '', when: new Date().toISOString().slice(0, 19) + 'Z' }));
  }
