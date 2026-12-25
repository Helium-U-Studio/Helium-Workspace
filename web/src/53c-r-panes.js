  // ---------- R (3.6): what is beside the scripts ----------
  // Variables, Files and Packages above; Plots and Help below. Everything shown comes from R as text;
  // help pages pass the same cleaner as every other piece of HTML.
  const R_PANES = { top: [['vars', 'Variables'], ['files', 'Files'], ['packages', 'Packages']], low: [['plots', 'Plots'], ['help', 'Help']] };
  const R_KNOWN = ['ggplot2', 'dplyr', 'tidyr', 'patchwork', 'survival', 'lme4', 'emmeans', 'drc']; // offered while none is installed
  function rShowPane(where, id) { if (rb.side[where] === id) return; rb.side[where] = id; if (rb.shown) rPaintPanes(); }
  function rPaintPanes() {
    for (const where of ['top', 'low']) {
      const bar = $(`#view .rb-${where} .rb-ptabs`); if (!bar) continue;
      bar.setAttribute('role', 'tablist');
      bar.replaceChildren(...R_PANES[where].map(([id, name]) => { const b = rBtn(rb.side[where] === id ? 'on' : '', name, '', () => { rb.side[where] = id; rPaintPanes(); if (id === 'packages') rPackagesAsk(); }); b.dataset.pane = id; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(rb.side[where] === id)); return b; }));
    }
    rPaintVars(); rPaintFiles(); rPaintPackages(); rPaintPlots(); rPaintHelp();
  }
  const rPane = (where, id) => (rb.shown && rb.side[where] === id ? $(`#view .rb-${where} .rb-pane`) : null);
  const rHint = (text) => el('p', 'set-hint', text);
  // a pane drawn again keeps its place
  function rFill(pane, id, ...kids) { const top = pane.dataset.id === id ? pane.scrollTop : 0; pane.dataset.id = id; pane.replaceChildren(...kids); pane.scrollTop = top; }

  // ----- variables -----
  function rPaintVars() {
    const pane = rPane('top', 'vars'); if (!pane) return;
    if (!rx.vars.length) return rFill(pane, 'vars', rHint(rAlive() ? 'No variables yet. Run something like x <- c(4.1, 3.9, 4.4).' : 'What you make in R is listed here.'));
    const out = [], q = rb.vq.toLowerCase();
    if (rx.vars.length > 8) { const f = el('input', 'plain-input'); f.type = 'search'; f.placeholder = 'Find a variable'; f.setAttribute('aria-label', f.placeholder); f.value = rb.vq; f.dataset.keep = 'rv'; f.oninput = () => { rb.vq = f.value; const at = f.selectionStart; rPaintVars(); const n = pane.querySelector('[data-keep=rv]'); if (n) { n.focus(); n.setSelectionRange(at, at); } }; f.onkeydown = (e) => e.stopPropagation(); out.push(f); }
    for (const [k, name] of [['table', 'Tables'], ['value', 'Values'], ['function', 'Functions']]) {
      const list = rx.vars.filter((v) => v.k === k && (!q || v.n.toLowerCase().includes(q))); if (!list.length) continue;
      out.push(el('h4', 'rb-h', name));
      for (const v of list) {
        const b = rBtn('rb-var', '', `${v.n}: ${v.c}, ${rSize(v.b)}${k === 'table' ? '. Click to see it' : ''}`, () => (k === 'function' ? rConsoleRun(rName(v.n)) : k === 'table' || v.l > 8 ? rTableOpen(rName(v.n)) : rConsoleRun(rName(v.n))));
        b.dataset.v = v.n; b.append(el('b', null, v.n), el('span', null, v.s), el('i', null, v.c));
        b.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [k !== 'function' && { label: 'Show as a table', fn: () => rTableOpen(rName(v.n)) }, { label: 'Print in the console', fn: () => rConsoleRun(rName(v.n)) }, { label: 'What is in it (str)', fn: () => rConsoleRun(`str(${rName(v.n)})`) }, k === 'table' && { label: 'Make a sheet of it', fn: () => rConsoleRun(`write_sheet(${rName(v.n)}, ${RTalk.quote(v.n)})`) }, null, { label: 'Remove', fn: () => rConsoleRun(`rm(${rName(v.n)})`) }].filter((x) => x !== false)); };
        out.push(b);
      }
    }
    if (rx.many > rx.vars.length) out.push(rHint(`Only the first ${rx.vars.length} of ${rx.many} are listed.`));
    return rFill(pane, 'vars', ...out);
  }
  const rName = (n) => (/^[A-Za-z.\u00c0-\uffff][\w.\u00c0-\uffff]*$/.test(n) && !/^\.\d/.test(n) ? n : `\`${n.replace(/[\\`]/g, '\\$&')}\``);

  // ----- a table, in a tab beside the scripts -----
  function rTableOpen(name) {
    let i = rb.tabs.findIndex((t) => t.kind === 'table' && t.name === name);
    if (i < 0) { if (rb.tabs.length >= R_TABS_MAX) { const old = rb.tabs.findIndex((t, k) => t.kind !== 'script' && k !== rb.at); if (old < 0) return toast('Close a tab first.'); rClose(old, true); } rb.tabs.push({ kind: 'table', name, from: 1, by: 0, down: false, data: null }); i = rb.tabs.length - 1; }
    rShow(i); return rTableAsk(rb.tabs[i]);
  }
  function rTableAgain() { for (const t of rb.tabs) if (t.kind === 'table' && t === rTab()) rTableAsk(t); }
  async function rTableAsk(t) {
    if (rx.state === 'busy' || rx.queue.length) { t.wait = true; return; } // asked again when the run is over (rRefresh)
    const m = await rAsk((n) => `.hw$table(${RTalk.quote(t.name)}, ${t.from}, ${R_ROWS}, ${t.by}, ${t.down ? 'TRUE' : 'FALSE'}, ${n})`);
    if (!m) return;
    if (m.t === 'tablebad') { t.data = null; t.bad = m.m; } else { t.data = m; t.bad = ''; if (t.from > m.rows && t.from > 1) { t.from = 1; rTableAsk(t); return; } }
    if (t === rTab() && rb.shown) rTablePaint(t, $('#view .rb-body'));
  }
  function rTablePaint(t, body) {
    const d = t.data, bar = el('div', 'rb-tbar'), old = body.querySelector('.rb-table'), at = old && old.dataset.name === t.name ? [old.scrollLeft, old.scrollTop] : [0, 0];
    if (!d) { body.replaceChildren(rHint(t.bad || (rAlive() ? 'Reading…' : 'R is not running.'))); return; }
    const to = Math.min(d.rows, t.from + d.rn.length - 1), go = (n) => { t.from = Math.max(1, n); rTableAsk(t); };
    bar.append(el('b', null, t.name), el('span', 'set-hint', `${d.rows.toLocaleString('en-GB')} rows, ${d.cols.toLocaleString('en-GB')} columns${d.cols > d.head.length ? ` (the first ${d.head.length} are shown)` : ''}`), el('div', 'spacer'));
    if (d.rows > R_ROWS) { const a = rBtn('btn ghost wg-mini', '‹', 'Rows before', () => go(t.from - R_ROWS)), b = rBtn('btn ghost wg-mini', '›', 'Next rows', () => go(t.from + R_ROWS)); a.disabled = t.from <= 1; b.disabled = to >= d.rows; bar.append(a, el('span', 'set-hint', `${t.from.toLocaleString('en-GB')}–${to.toLocaleString('en-GB')}`), b); }
    bar.append(rBtn('btn ghost', 'Make a sheet of it', 'A copy in Library › Sheets, for graphs and statistics', () => rConsoleRun(`write_sheet(${t.name}, ${RTalk.quote(t.name.replace(/^`|`$/g, ''))})`)));
    const box = el('div', 'rb-table'), tab = el('table'), head = el('tr'); box.tabIndex = 0; box.dataset.name = t.name;
    head.append(el('th', 'rn', ''));
    d.head.forEach((h, i) => { const th = el('th', d.num[i] ? 'num' : ''), b = rBtn('', `${h}${t.by === i + 1 ? (t.down ? ' ▾' : ' ▴') : ''}`, `${d.kind[i]}. Click to sort`, () => { if (t.by !== i + 1) { t.by = i + 1; t.down = false; } else if (!t.down) t.down = true; else { t.by = 0; t.down = false; } t.from = 1; rTableAsk(t); }); th.append(b); th.setAttribute('aria-sort', t.by === i + 1 ? (t.down ? 'descending' : 'ascending') : 'none'); head.append(th); });
    const th = el('thead'), tb = el('tbody'); th.append(head);
    d.rn.forEach((n, r) => { const tr = el('tr'); tr.append(el('th', 'rn', n)); d.data.forEach((c, i) => { const v = c[r]; tr.append(el('td', (d.num[i] ? 'num' : '') + (v === null ? ' na' : ''), v === null ? 'NA' : v)); }); tb.append(tr); });
    tab.append(th, tb); box.append(tab); body.replaceChildren(bar, box); [box.scrollLeft, box.scrollTop] = at;
  }

  // ----- files and sheets -----
  function rPaintFiles() {
    const pane = rPane('top', 'files'); if (!pane) return;
    const out = [], pc = rKind() === 'pc', s = rx.pcStatus, pick = el('input'); pick.type = 'file'; pick.multiple = true; pick.hidden = true; pick.onchange = () => { rFileAdd([...pick.files]); pick.value = ''; };
    const bar = el('div', 'lib-bar');
    if (pc) { out.push(rHint(`R works in ${s && s.folder ? s.folder : 'its folder'}.`)); bar.append(rBtn('btn ghost', 'Another folder…', '', async () => { await rPcPick('folder'); if (rAlive()) askConfirm('R works in the new folder after a restart. Restart it now?', 'Restart', () => rRestart()); })); if (s && s.chosen) bar.append(rBtn('btn ghost', 'The usual one', '', () => rPcPick('usual'))); } else { bar.append(rBtn('btn ghost', '+ Add files…', 'Copies them to where the built-in R can read them', () => pick.click()), pick); }
    out.push(bar, el('h4', 'rb-h', 'Files'));
    const list = rx.files;
    if (!list.length) out.push(rHint(pc ? 'Nothing in this folder.' : 'Add a .csv or another data file, or drop it here. Files that R writes are kept here too.'));
    for (const f of list) {
      const b = rBtn('rb-var', '', 'Click to read it into R', () => { const ext = (f.n.split('.').pop() || '').toLowerCase(), v = RTalk.varName(f.n.replace(/\.[^.]+$/, '')), read = { csv: 'read.csv', tsv: 'read.delim', txt: 'read.table', rds: 'readRDS' }[ext]; if (ext === 'r') rConsoleRun(`source(${RTalk.quote(f.n)})`); else if (['rdata', 'rda'].includes(ext)) rConsoleRun(`load(${RTalk.quote(f.n)})`); else if (read) rConsoleRun(`${v} <- ${read}(${RTalk.quote(f.n)}${ext === 'txt' ? ', header = TRUE' : ''})`); else rConsoleRun(`file.info(${RTalk.quote(f.n)})["size"]`); });
      b.append(el('b', null, f.n), el('span'), el('i', null, rSize(f.b)));
      b.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, pc ? [{ label: 'Copy its name', fn: () => labCopy(f.n) }] : [{ label: 'Save a copy…', fn: async () => { try { const x = await api.rFileRead(f.n); if (await api.saveFile({ name: f.n, dataUrl: await rDataUrl(new Blob([x])) })) toast('Saved.'); } catch (er) { toast(String(er && er.message || er)); } } }, { label: 'Copy its name', fn: () => labCopy(f.n) }, null, { label: 'Delete', fn: () => askConfirm(`Delete “${f.n}”? R's copy goes too. This cannot be undone.`, 'Delete', async () => { try { await api.rFileDelete(f.n); rx.seen.delete(f.n); if (rx.state === 'ready') await rRun(`invisible(file.remove(${RTalk.quote(f.n)}))`, { echo: false }); else { rx.files = rx.files.filter((x) => x.n !== f.n); rPaintFiles(); } } catch (er) { toast(String(er && er.message || er)); } }) }]); };
      out.push(b);
    }
    const sh = vSheets();
    out.push(el('h4', 'rb-h', 'Sheets')); if (!sh.length) out.push(rHint('No sheets yet.'));
    for (const x of sh.slice(-40).reverse()) { const b = rBtn('rb-var', '', `Reads “${x.name}” into R`, () => rUseSheet(x)); b.append(el('b', null, pvText(x.name)), el('span'), el('i', null, 'sheet')); b.dataset.sheet = x.id; out.push(b); }
    pane.ondragover = (e) => { if (!pc && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.stopPropagation(); pane.classList.add('drop'); } };
    pane.ondragleave = () => pane.classList.remove('drop');
    pane.ondrop = (e) => { pane.classList.remove('drop'); if (pc || !e.dataTransfer.files.length || rb.side.top !== 'files') return; e.preventDefault(); e.stopPropagation(); rFileAdd([...e.dataTransfer.files]); };
    rFill(pane, 'files', ...out);
  }

  // ----- packages -----
  async function rPackagesAsk() { const m = await rAsk((n) => `.hw$packages(${n})`); if (m) { rb.pkgs = m.list; rPaintPackages(); } }
  function rPaintPackages() {
    const pane = rPane('top', 'packages'); if (!pane) return;
    const pc = rKind() === 'pc', out = [], row = el('div', 'lib-bar'), inp = el('input', 'plain-input'), list = rb.pkgs || [];
    if (!pc && !rOnlineOk()) {
      const p = el('div', 'rb-note'); p.append(rHint('Packages come from the internet, from repo.r-wasm.org. Once installed they work offline. This is off until you turn it on.'), rBtn('btn primary', 'Allow installing (needs internet)', '', () => { state.settings.rOnline = true; save(); api.rOnline(true); rPaintPackages(); })); out.push(p);
    } else {
      inp.placeholder = 'Install a package, e.g. ggplot2'; inp.setAttribute('aria-label', 'Name of a package'); inp.value = rb.pq; inp.oninput = () => { rb.pq = inp.value; };
      const go = () => { const names = inp.value.split(/[\s,]+/).filter((n) => /^[A-Za-z][A-Za-z0-9.]*$/.test(n)); if (names.length) { rb.pq = ''; inp.value = ''; rInstall(names); } };
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); }; row.append(inp, rBtn('btn', 'Install', 'Needs internet', go)); out.push(row);
    }
    const mine = list.filter((p) => !p.base), base = list.filter((p) => p.base);
    if (!list.length) out.push(rHint(rx.state === 'ready' ? 'Reading…' : 'R is not ready.'));
    if (list.length && !mine.length && (pc || rOnlineOk())) { out.push(rHint('Used by many:')); const w = el('div', 'wg-adds'); for (const n of R_KNOWN) w.append(rBtn('btn ghost wg-mini', n, `Install ${n}`, () => rInstall([n]))); out.push(w); }
    for (const [name, ps] of [['Installed', mine], ['Part of R', base]]) {
      if (!ps.length) continue; out.push(el('h4', 'rb-h', name));
      for (const p of ps) {
        const l = el('label', 'rb-pkg'), c = el('input'); c.type = 'checkbox'; c.checked = p.on; c.title = 'Switched on: its functions can be used by name'; c.setAttribute('aria-label', `Use ${p.n}`); c.disabled = p.n === 'base';
        c.onchange = () => { rConsoleRun(c.checked ? `library(${p.n})` : `detach("package:${p.n}")`).then(rPackagesAsk); };
        const h = rBtn('link', p.n, 'Its help', () => rHelpIndex(p.n)); l.append(c, h, el('span', null, p.s || ''), el('i', null, p.v)); out.push(l);
      }
    }
    if (!pc && mine.length) out.push(rBtn('btn ghost', 'Remove all installed packages', 'Frees their place on the disk', () => askConfirm('Remove every package you installed in the built-in R? R restarts, and its variables go.', 'Remove', async () => { await api.rPackages(false, true); state.settings.rPackages = []; save(); rb.pkgs = null; await rRestart(); rPackagesAsk(); })));
    rFill(pane, 'packages', ...out);
  }
  async function rInstall(names) {
    if (rKind() === 'box') {
      if (!rOnlineOk()) { askConfirm(`Installing ${names.join(', ')} needs internet: packages come from repo.r-wasm.org. Allow it?`, 'Allow and install', () => { state.settings.rOnline = true; save(); api.rOnline(true); rInstall(names); }); return; }
      await api.rOnline(true); await api.rPackages(true, false); // the newest lists
    }
    rSay('note', `Installing ${names.join(', ')}…`);
    rRun(`install.packages(${rVector(names)})`, { echo: false });
  }

  // ----- plots -----
  function rPaintPlots() {
    const pane = rPane('low', 'plots'); if (!pane) return;
    const p = rx.plots[rx.plotAt];
    if (!p) return rFill(pane, 'plots', rHint('Plots you draw show here. Try plot(1:10).'));
    const bar = el('div', 'rb-tbar'), n = rx.plots.length, a = rBtn('btn ghost wg-mini', '‹', 'The plot before', () => { rx.plotAt--; rPaintPlots(); }), b = rBtn('btn ghost wg-mini', '›', 'The next plot', () => { rx.plotAt++; rPaintPlots(); }); a.disabled = !rx.plotAt; b.disabled = rx.plotAt === n - 1;
    const save_ = rBtn('btn ghost', 'Save ▾', '', (e) => { const r = e.currentTarget.getBoundingClientRect(), row = (label, how) => ({ label, fn: () => rPlotAct(how, r.left, r.bottom + 4) }); showMenu(r.left, r.bottom + 4, [row('Copy picture', 'copy'), row('Save as PNG (300 to the inch)…', 'png'), row('Save as SVG (sharp at any size)…', 'svg'), row('Save as PDF…', 'pdf'), null, row('Put on notes', 'notes'), row('Put on a card…', 'card')]); }); save_.setAttribute('aria-haspopup', 'menu');
    bar.append(a, el('span', 'set-hint', `${rx.plotAt + 1} of ${n}`), b, el('div', 'spacer'), save_, rBtn('btn ghost wg-mini', '✕', 'Remove this plot', () => rPlotDrop(false)), rBtn('btn ghost', 'Clear', 'Removes all plots', () => rPlotDrop(true)));
    const img = el('img', 'rb-plot'); img.src = p.url; img.alt = `Plot ${rx.plotAt + 1}`; img.onclick = () => rPlotBig(p); img.title = 'Click to see it large';
    const box = el('div', 'rb-pbox'); box.append(img); return rFill(pane, 'plots', bar, box);
  }
  // the pane has another size: R draws the shown plot again to fit it
  function rPlotSize() {
    const low = $('#view .rb-low .rb-pane'); if (!low) return;
    const w = Math.round(low.clientWidth - 12), h = Math.round(low.clientHeight - 54); if (w < 120 || h < 90) return;
    if (Math.abs(w - rx.size[0]) < 4 && Math.abs(h - rx.size[1]) < 4) return;
    rx.size = [w, h]; if (rx.state !== 'ready') return;
    rCall(`.hw$size(${w}, ${h}, ${R_SCALE})`); const p = rx.plots[rx.plotAt]; if (p && p.turn === rx.turn) rCall(`.hw$plot(${p.id})`);
  }
  async function rPlotBig(p) {
    const { box } = shWindow('Plot', 'rb-big'), img = el('img'); img.src = p.url; img.alt = 'Plot'; box.append(img);
    const b = await rPlotFile(p, 'png', Math.min(1400, window.innerWidth * 0.8), Math.min(900, window.innerHeight * 0.72), 1.5);
    if (b && img.isConnected && b !== p.bytes) { const u = URL.createObjectURL(new Blob([b], { type: 'image/png' })); img.onload = img.onerror = () => URL.revokeObjectURL(u); img.src = u; }
  }

  // ----- help -----
  function rHelpAsk(topic) { rShowPane('low', 'help'); if (!rAlive()) return rStart().then((ok) => ok && rHelpAsk(topic)); const [p, t] = topic.includes('::') ? topic.split(/:{2,3}/) : [null, topic]; return rCall(`.hw$help(${RTalk.quote(t)}${p ? `, ${RTalk.quote(p)}` : ''})`); }
  function rHelpIndex(p) { rConsoleRun(`help.search("", package = ${RTalk.quote(p)}, fields = "alias")`); }
  function rHelpCame(m) { if (rb.help && m.t !== 'nohelp') { rb.helps.push(rb.help); if (rb.helps.length > 30) rb.helps.shift(); } rb.help = m; rShowPane('low', 'help'); rPaintHelp(true); }
  function rPaintHelp(top) {
    const pane = rPane('low', 'help'); if (!pane) return;
    const bar = el('div', 'rb-tbar'), inp = el('input', 'plain-input'), h = rb.help, back = rBtn('btn ghost wg-mini', '‹', 'Back', () => { rb.help = rb.helps.pop() || null; rPaintHelp(true); }), page = el('div', 'rb-help'); back.disabled = !rb.helps.length;
    inp.type = 'search'; inp.placeholder = 'Help on a function, e.g. t.test'; inp.setAttribute('aria-label', 'Help on'); inp.value = h ? h.topic : ''; inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && inp.value.trim()) rHelpAsk(inp.value.trim()); };
    bar.append(back, inp);
    if (!h) page.append(rHint(`Type the name of a function, or press F1 on one in a script. ?mean in the console works too.`));
    else if (h.t === 'nohelp') { page.append(rHint(`There is no help page called “${h.topic}”.${h.m ? ` ${h.m}` : ''}`), rBtn('btn', 'Search all help pages', '', () => rConsoleRun(`help.search(${RTalk.quote(h.topic)})`))); } else if (h.t === 'search') { page.append(rHint(`${h.list.length} pages`)); for (const x of h.list) { const b = rBtn('rb-var', '', '', () => rHelpAsk(`${x.p}::${x.n}`)); b.append(el('b', null, x.n), el('span', null, x.s), el('i', null, x.p)); page.append(b); } } else {
      const doc = new DOMParser().parseFromString(h.html, 'text/html'); doc.querySelectorAll('script, style, link, head, table[width]').forEach((n) => n.remove()); doc.querySelectorAll('a').forEach((a) => a.replaceWith(...a.childNodes));
      const ex = [...doc.querySelectorAll('h3')].find((x) => /^Examples/.test(x.textContent)); page.innerHTML = sanitize(doc.body.innerHTML);
      if (ex) page.prepend(rBtn('btn ghost rb-ex', 'Run its examples', '', () => rConsoleRun(`example(${RTalk.quote(h.topic)}, package = ${RTalk.quote(h.pkg)}, ask = FALSE)`)));
      page.prepend(el('p', 'set-hint', `${h.topic} in ${h.pkg}`));
    }
    rFill(pane, 'help', bar, page); if (top) pane.scrollTop = 0;
  }
