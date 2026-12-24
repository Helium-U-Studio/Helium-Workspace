  // ---------- Library → Sheets: plate reader files ----------
  // plate.js reads the file; here its wells are marked as groups (drag over them, name them) and made
  // into a sheet with a column for each replicate. The last marks are kept (settings.plateMap), since
  // the next plate is often laid out the same.
  const PLATE_FILE_MAX = 20 * 1024 * 1024, PLATE_NAME_MAX = 40, PLATE_GROUPS_MAX = 96;
  const PLATE_BLANK = 'Blank';

  function openPlate() {
    const { box, close } = shWindow('From a plate reader', 'sh-plate');
    const body = el('div', 'sh-plbody'); box.append(body);
    const ask = (why = '') => {
      const file = el('input'); file.type = 'file'; file.accept = '.csv,.tsv,.txt,.asc,text/csv'; file.hidden = true;
      const choose = el('button', 'btn primary', 'Choose a file…'); choose.type = 'button'; choose.onclick = () => file.click();
      const area = el('textarea', 'plain-input'); area.rows = 7; area.placeholder = '…or paste here, straight from Excel'; area.setAttribute('aria-label', 'Paste the plate reader’s table');
      const use = (text, name) => { const p = Plate.read(text); if (p.error) return ask(p.error); return mark(p, name); };
      file.onchange = async () => { const f = file.files[0]; if (!f) return; if (/\.xlsx?$/i.test(f.name)) return ask('That is an Excel file. Open it, select the table and paste it here, or save it as CSV.'); if (f.size > PLATE_FILE_MAX) return ask('That file is over 20 MB.'); use(await f.text(), f.name.replace(/\.[^.]+$/, '')); };
      area.addEventListener('paste', (e) => { const t = e.clipboardData.getData('text/plain'); if (t.length > 40) { e.preventDefault(); use(t, 'Plate'); } });
      area.onchange = () => { if (area.value.trim()) use(area.value, 'Plate'); };
      body.replaceChildren(el('p', 'set-hint', 'The table your plate reader exported, as CSV or text. One reading or many over time, 6 to 384 wells.'), ...(why ? [el('p', 'sh-lead', why)] : []), choose, file, area);
    };
    const mark = (p, title) => {
      const last = state.settings.plateMap && typeof state.settings.plateMap === 'object' ? state.settings.plateMap : {}, map = {}; for (const w of p.wells) if (typeof last[w] === 'string') map[w] = last[w].slice(0, PLATE_NAME_MAX);
      const known = Object.keys(map).length, big = p.wells.some((w) => { const [r, c] = Plate.at(w); return r > 7 || c > 11; }), R = big ? 16 : 8, C = big ? 24 : 12, have = new Set(p.wells);
      let sel = new Set(), from = null; const pal = Plot.PALETTES.science[1], groups = () => [...new Set(p.wells.map((w) => map[w]).filter(Boolean))], colour = (g) => (g === PLATE_BLANK ? 'var(--muted)' : pal[groups().filter((x) => x !== PLATE_BLANK).indexOf(g) % pal.length]);
      const grid = el('table', 'sh-plate-grid' + (big ? ' big' : '')), cells = new Map(), hr = el('tr'); hr.append(el('th')); for (let c = 0; c < C; c++) { const th = el('th', null, String(c + 1)); th.dataset.c = String(c); hr.append(th); } grid.append(hr);
      for (let r = 0; r < R; r++) { const tr = el('tr'), th = el('th', null, String.fromCharCode(65 + r)); th.dataset.r = String(r); tr.append(th); for (let c = 0; c < C; c++) { const w = `${String.fromCharCode(65 + r)}${c + 1}`, td = el('td'), b = el('button', 'sh-well'); b.type = 'button'; b.dataset.well = w; b.disabled = !have.has(w); td.append(b); tr.append(td); cells.set(w, b); } grid.append(tr); }
      const name1 = el('input', 'plain-input'); name1.placeholder = 'Name, such as Wild Type'; name1.maxLength = PLATE_NAME_MAX; name1.setAttribute('aria-label', 'Name of the selected wells');
      const put = el('button', 'btn', 'Name them'), blank = el('button', 'btn ghost', 'Blank'), none = el('button', 'btn ghost', 'Clear'), chips = el('div', 'sh-plchips'), info = el('p', 'set-hint');
      const subRow = el('label', 'sh-orow flag'), sub = el('input'); sub.type = 'checkbox'; sub.checked = true; subRow.append(sub, el('span', null, 'Take the blank off every reading'));
      const go = el('button', 'btn primary', 'Make the sheet');
      const paint = () => {
        for (const [w, b] of cells) { const g = map[w]; b.classList.toggle('sel', sel.has(w)); b.style.setProperty('--w', g ? colour(g) : 'transparent'); b.classList.toggle('has', !!g); b.title = !have.has(w) ? `${w}: no reading` : g ? `${w}: ${g}` : w; b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', sel.has(w) ? 'true' : 'false'); }
        const gs = groups(); chips.replaceChildren(...gs.map((g) => { const b = el('button', 'sh-plchip', `${g} (${p.wells.filter((w) => map[w] === g).length})`); b.type = 'button'; b.style.setProperty('--w', colour(g)); b.title = 'Select these wells'; b.onclick = () => { sel = new Set(p.wells.filter((w) => map[w] === g)); name1.value = g; paint(); }; return b; }));
        const left = p.wells.filter((w) => !map[w]).length; info.textContent = `${plural(p.wells.length, 'well')}${p.times ? `, ${plural(p.times.length, 'reading')} from ${Plot.show(Number(p.times[0].toPrecision(3)))} to ${Plot.show(Number(p.times[p.times.length - 1].toPrecision(4)))} hours` : ', one reading each'}. ${gs.length ? (left ? `${left} without a name will be left out.` : 'Every well has a name.') : 'Drag over the wells that belong together and name them.'}${p.guessed ? ` ${p.guessed}` : ''}${p.cut ? ` Only the first ${p.times.length} of ${p.cut} readings fit in a sheet.` : ''}`;
        subRow.hidden = !gs.includes(PLATE_BLANK) || gs.length < 2; put.disabled = blank.disabled = none.disabled = !sel.size; go.disabled = !gs.length;
      };
      const name = (g) => { if (!sel.size) return; if (g && !groups().includes(g) && groups().length >= PLATE_GROUPS_MAX) { toast(`That is ${PLATE_GROUPS_MAX} groups.`); return; } for (const w of sel) { if (g) map[w] = g; else delete map[w]; } sel = new Set(); name1.value = ''; paint(); };
      put.onclick = () => { const g = name1.value.trim(); if (!g) { name1.focus(); return toast('Write a name for these wells first.'); } name(g); return undefined; };
      name1.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); put.onclick(); } };
      blank.onclick = () => name(PLATE_BLANK); none.onclick = () => name('');
      const rect = (a, b) => { const [r0, c0] = Plate.at(a), [r1, c1] = Plate.at(b); return p.wells.filter((w) => { const [r, c] = Plate.at(w); return r >= Math.min(r0, r1) && r <= Math.max(r0, r1) && c >= Math.min(c0, c1) && c <= Math.max(c0, c1); }); };
      let kept = new Set();
      const wellAt = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY), b = t && t.closest('.sh-well'); return b && grid.contains(b) ? b.dataset.well : null; };
      grid.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return; const more = e.ctrlKey || e.metaKey || e.shiftKey, th = e.target.closest('th');
        if (th && (th.dataset.r || th.dataset.c)) { const l = p.wells.filter((w) => { const [r, c] = Plate.at(w); return th.dataset.r ? r === Number(th.dataset.r) : c === Number(th.dataset.c); }); sel = new Set([...(more ? sel : []), ...l]); return paint(); }
        const w = wellAt(e); if (!w) return undefined; e.preventDefault(); from = w; kept = more ? new Set(sel) : new Set(); sel = new Set([...kept, ...rect(w, w)]); grid.setPointerCapture(e.pointerId); return paint();
      });
      grid.addEventListener('pointermove', (e) => { if (!from) return; const w = wellAt(e); if (w) { sel = new Set([...kept, ...rect(from, w)]); paint(); } });
      const end = () => { if (from) { from = null; name1.focus(); } }; grid.addEventListener('pointerup', end); grid.addEventListener('pointercancel', end);
      grid.addEventListener('keydown', (e) => { const b = e.target.closest('.sh-well'), d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; if (!b) return; if (d) { e.preventDefault(); let [r, c] = Plate.at(b.dataset.well); for (;;) { r += d[0]; c += d[1]; const n = cells.get(`${String.fromCharCode(65 + r)}${c + 1}`); if (!n) break; if (!n.disabled) { n.focus(); break; } } } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); const w = b.dataset.well; if (sel.has(w)) sel.delete(w); else sel.add(w); paint(); } });
      go.onclick = () => {
        const subtract = sub.checked && !subRow.hidden, rows = Plate.toRows(p, map, { blank: PLATE_BLANK, subtract }); if (!rows.length) return toast('Name some wells first.');
        if (rows[0].length > Sheet.MAX_COLS) return toast(`That is ${rows[0].length} columns; a sheet holds ${Sheet.MAX_COLS}. Name fewer wells, or import the plate in two parts.`);
        if (rows.length * rows[0].length > SHEET_CELLS_MAX) return toast(`That is more than the ${SHEET_CELLS_MAX.toLocaleString('en-GB')} cells a sheet holds. Name fewer wells.`);
        const t = newSheet((title || 'Plate').slice(0, 80), Sheet.fromRows(rows)); if (!t) return undefined;
        t.chart = t.charts[0] = Plot.clean(p.times ? { type: 'line', yName: 'OD600', pal: 'science' } : { type: 'means', yName: 'OD600', pal: 'science' }); t.stat = { test: p.times ? 'growth' : 'auto' };
        state.settings.plateMap = { ...map }; sheetUI.panel = 'graph'; save(); close(); renderLibrary(); return toast(`Made from ${plural(p.wells.filter((w) => map[w]).length, 'well')}.${subtract ? ' The blank is taken off.' : ''}`);
      };
      const naming = el('div', 'lib-bar sh-plname'), foot = el('div', 'modal-foot'), back = el('button', 'btn ghost', 'Another file'); back.type = 'button'; back.onclick = () => ask(); for (const b of [put, blank, none, go]) b.type = 'button';
      naming.append(name1, put, blank, none); foot.append(back, go);
      const wrap = el('div', 'sh-plscroll'); wrap.append(grid); body.replaceChildren(info, wrap, naming, chips, subRow, foot); paint(); if (known) toast('Marked as on the last plate. Change what is different.');
    };
    ask();
  }
