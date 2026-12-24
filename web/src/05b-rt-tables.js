  // ---------- tables in every rich text editor ----------
  // One tool for sticky notes, Life Notes, documents, PDF notes, the Vault, project pages and the
  // description of cards, tasks and events (3.5.0; until then only project pages had it). The text is
  // kept as before: sanitize() leaves the table's elements and none of their attributes.
  // Three listeners on the document serve all editors, so none is added or removed with an editor.
  const RT_TABLE_ROWS = 200, RT_TABLE_COLS = 20; // a table larger than this belongs in a sheet
  const RT_PICK = [8, 8]; // the size picker: columns, rows

  const rtBodyOf = (t) => { const e = t instanceof Element ? t : t && t.parentElement, b = e && e.closest(RT_EDITABLE); return b && b.isContentEditable ? b : null; };
  const rtBlank = (tag) => { const c = document.createElement(tag); c.append(document.createElement('br')); return c; };
  // the caret into a cell; `all` selects what is in it, as Tab does in Word
  function rtInto(cell, all = false) { const r = document.createRange(); r.selectNodeContents(cell); if (!all) r.collapse(true); const s = document.getSelection(); s.removeAllRanges(); s.addRange(r); trackRtSelection(); cell.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  const rtGrid = (rows) => `<table><tbody>${rows.map((r, i) => `<tr>${r.map((c) => `<${i ? 'td' : 'th'}>${c ? escH(c) : '<br>'}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</tbody></table><p><br></p>`;

  function rtTable(body, what, size = [3, 3]) {
    if (what === 'new') {
      const old = new Set(body.querySelectorAll('table'));
      rtApply(body, 'insertHTML', rtGrid(Array.from({ length: size[1] }, () => Array(size[0]).fill(''))));
      const made = [...body.querySelectorAll('table')].find((t) => !old.has(t));
      if (made && made.querySelector('th, td')) rtInto(made.querySelector('th, td'));
      return;
    }
    const cell = pgAt(body, 'td, th');
    if (!cell) return;
    const table = cell.closest('table'), tr = cell.parentElement, rows = [...table.querySelectorAll('tr')], at = [...tr.children].indexOf(cell);
    let to = null;
    if (what === 'row' || what === 'above') {
      if (rows.length >= RT_TABLE_ROWS) return toast(`A table here holds ${RT_TABLE_ROWS} rows. Library › Sheets is better for more.`);
      const n = document.createElement('tr');
      for (let i = 0; i < tr.children.length; i++) n.append(rtBlank('td'));
      if (what === 'row') tr.after(n); else tr.before(n);
      to = n.children[what === 'row' ? 0 : at];
    } else if (what === 'col' || what === 'left') {
      if (tr.children.length >= RT_TABLE_COLS) return toast(`A table here holds ${RT_TABLE_COLS} columns. Library › Sheets is better for more.`);
      for (const r of rows) { const c = r.children[at], n = rtBlank(c ? c.tagName : 'td'); if (!c) r.append(n); else if (what === 'col') c.after(n); else c.before(n); if (r === tr) to = n; }
    } else if (what === 'head') for (const c of [...rows[0].children]) { const n = document.createElement(c.tagName === 'TH' ? 'td' : 'th'); n.append(...c.childNodes); c.replaceWith(n); }
    else if (what === 'up' || what === 'down') { const o = rows[rows.indexOf(tr) + (what === 'up' ? -1 : 1)]; if (!o) return; if (what === 'up') o.before(tr); else o.after(tr); to = cell; }
    else if (what === 'sort' || what === 'sortback') rtSort(table, rows, at, what === 'sort' ? 1 : -1);
    else if (what === 'delrow') { to = (rows[rows.indexOf(tr) + 1] || rows[rows.indexOf(tr) - 1] || tr).children[at]; if (rows.length > 1) tr.remove(); else table.remove(); }
    else if (what === 'delcol') { to = cell.nextElementSibling || cell.previousElementSibling; if (tr.children.length > 1) for (const r of rows) { if (r.children[at]) r.children[at].remove(); } else table.remove(); }
    else if (what === 'del') { const p = document.createElement('p'); p.append(document.createElement('br')); table.replaceWith(p); to = p; }
    if (to && to.isConnected) rtInto(to);
    pgChanged(body);
  }
  // numbers by size, the rest by the alphabet; empty cells last; a row of headings stays on top
  function rtSort(table, rows, at, way) {
    const head = rows[0].querySelector('td') ? 0 : 1, val = (r) => (r.children[at] ? r.children[at].textContent.trim() : ''), num = (t) => (/^[+-]?[\d.,\s]+%?$/.test(t) ? Number(t.replace(/[,\s%]/g, '')) : NaN), body = rows.slice(head), place = body[0] && body[0].parentElement;
    if (!place) return;
    const nums = body.map(val).filter(Boolean).every((t) => Number.isFinite(num(t)));
    body.sort((a, b) => { const x = val(a), y = val(b); if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1); return way * (nums ? num(x) - num(y) : x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' })); });
    place.append(...body);
  }
  const rtRowsOf = (table) => [...table.querySelectorAll('tr')].map((r) => [...r.children].map((c) => c.innerText.replace(/\s+/g, ' ').trim()));
  function rtTableRows(body) {
    const cell = pgAt(body, 'td, th'), act = (what) => () => rtTable(body, what), table = cell && cell.closest('table');
    return [{ label: 'New table…', fn: () => { const r = (cell || body).getBoundingClientRect(); rtSize(body, r.left, Math.max(8, Math.min(window.innerHeight - 260, r.top + 30))); } }, ...(cell ? [null,
      { label: 'Row above', fn: act('above') }, { label: 'Row below', key: 'Tab in the last cell', fn: act('row') }, { label: 'Column to the left', fn: act('left') }, { label: 'Column to the right', fn: act('col') }, null,
      { label: 'Move this row up', fn: act('up') }, { label: 'Move this row down', fn: act('down') }, { label: 'Sort by this column', fn: act('sort') }, { label: 'Sort, highest first', fn: act('sortback') }, { label: 'First row as headings, or not', fn: act('head') }, null,
      { label: 'Copy the table', fn: () => rtCopy(table) }, { label: 'Open as a sheet (graphs, statistics)', fn: () => { const s = newSheet('From a table', Sheet.fromRows(rtRowsOf(table))); if (s) toast('Made a sheet in Library › Sheets. The table here stays as it is.'); } }, null,
      { label: 'Delete this row', danger: true, fn: act('delrow') }, { label: 'Delete this column', danger: true, fn: act('delcol') }, { label: 'Delete the table', danger: true, fn: act('del') }] : [])];
  }
  const rtCopy = (table) => navigator.clipboard.writeText(rtRowsOf(table).map((r) => r.join('\t')).join('\n')).then(() => toast('Copied. It pastes as a table into Word, Excel and Sheets.'), () => toast('Could not copy.'));

  // drag over the size, as in Word. Closes when something is chosen, on Escape and on a press beside it
  function rtSize(body, x, y) {
    document.querySelectorAll('.rt-size').forEach((n) => n.remove());
    const box = el('div', 'rt-size'), grid = el('div', 'rt-size-grid'), say = el('div', 'rt-size-say', 'Choose a size'); let at = [3, 3];
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Size of the table'); grid.tabIndex = 0; grid.setAttribute('role', 'application'); grid.setAttribute('aria-label', 'Arrow keys change the size, Enter makes the table'); say.setAttribute('aria-live', 'polite');
    const dots = Array.from({ length: RT_PICK[0] * RT_PICK[1] }, (_, i) => { const d = el('i'); d.dataset.i = String(i); grid.append(d); return d; });
    const paint = () => { dots.forEach((d, i) => d.classList.toggle('on', i % RT_PICK[0] < at[0] && Math.floor(i / RT_PICK[0]) < at[1])); say.textContent = `${plural(at[0], 'column')}, ${plural(at[1], 'row')}`; };
    const away = (e) => { if (!box.contains(e.target)) close(); };
    const close = () => { box.remove(); document.removeEventListener('pointerdown', away, true); };
    const make = () => { close(); rtTable(body, 'new', at); };
    grid.addEventListener('pointermove', (e) => { const d = e.target.closest('i'); if (!d) return; const i = Number(d.dataset.i); at = [i % RT_PICK[0] + 1, Math.floor(i / RT_PICK[0]) + 1]; paint(); });
    grid.addEventListener('pointerdown', (e) => { e.preventDefault(); const d = e.target.closest('i'); if (d) { const i = Number(d.dataset.i); at = [i % RT_PICK[0] + 1, Math.floor(i / RT_PICK[0]) + 1]; } });
    grid.addEventListener('click', make);
    box.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; e.stopPropagation(); if (d) { e.preventDefault(); at = [Math.max(1, Math.min(RT_PICK[0], at[0] + d[0])), Math.max(1, Math.min(RT_PICK[1], at[1] + d[1]))]; paint(); } else if (e.key === 'Enter') { e.preventDefault(); make(); } else if (e.key === 'Escape') { e.preventDefault(); close(); body.focus(); } });
    box.append(grid, say); document.body.append(box); paint();
    const r = box.getBoundingClientRect(); box.style.left = `${Math.max(8, Math.min(window.innerWidth - r.width - 8, x))}px`; box.style.top = `${Math.max(8, Math.min(window.innerHeight - r.height - 8, y))}px`;
    document.addEventListener('pointerdown', away, true);
    grid.focus();
  }
  // the button in an editor's bar: a size at once when there is no table around the caret
  function rtTableButton(getBody, cls = 'rt-btn') {
    const b = el('button', cls, 'Table ▾'); b.type = 'button'; b.title = 'Add a table, or change the one the caret is in'; b.setAttribute('aria-label', b.title);
    b.onmousedown = (e) => e.preventDefault(); // keep the text selection
    b.onclick = () => { const body = getBody(), r = b.getBoundingClientRect(); if (!body) return; if (pgAt(body, 'td, th')) showMenu(r.left, r.bottom + 4, rtTableRows(body)); else rtSize(body, r.left, r.bottom + 4); };
    return b;
  }

  // a table on the clipboard, from Excel, Word, a web page or a sheet: its cells' text, or null. Only when
  // it is all there is: a table among words is pasted with them, by the editor
  function rtPasted(data) {
    const html = data.getData('text/html'), text = data.getData('text/plain'); let rows = null;
    if (/<table[\s>]/i.test(html)) { const t = document.createElement('template'); t.innerHTML = html; const table = t.content.querySelector('table'), one = t.content.querySelectorAll('table').length === 1; for (const n of t.content.querySelectorAll('style, script, title, meta, link, table')) if (n !== table) n.remove(); const inside = table.textContent.trim(), all = t.content.textContent.trim(); if (!one || all !== inside || [...t.content.querySelectorAll('img')].some((n) => !table.contains(n))) return null; rows = [...table.querySelectorAll('tr')].map((r) => [...r.children].filter((c) => /^T[DH]$/.test(c.tagName)).map((c) => c.textContent.replace(/\s+/g, ' ').trim())); }
    if (!rows && text.includes('\t')) { const l = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n'); if (l.length > 1 && l.every((r) => r.includes('\t'))) rows = l.map((r) => r.split('\t').map((c) => c.trim())); }
    if (!rows || !rows.length || Math.max(...rows.map((r) => r.length)) < 2) return null;
    const w = Math.max(...rows.map((r) => r.length)); return rows.map((r) => Array.from({ length: w }, (_, i) => r[i] || ''));
  }
  document.addEventListener('paste', (e) => {
    const body = rtBodyOf(e.target);
    if (!body || !e.clipboardData) return;
    const rows = rtPasted(e.clipboardData);
    if (!rows || pgAt(body, 'td, th, pre')) return; // inside a cell it is pasted as text, by the editor
    e.preventDefault(); e.stopPropagation();
    if (rows.length > RT_TABLE_ROWS || rows[0].length > RT_TABLE_COLS) { toast(`That table is ${rows.length} rows by ${rows[0].length} columns; one here holds ${RT_TABLE_ROWS} by ${RT_TABLE_COLS}. Paste it in Library › Sheets.`); return; }
    trackRtSelection(); rtApply(body, 'insertHTML', rtGrid(rows));
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
    const body = rtBodyOf(e.target), cell = body && pgAt(body, 'td, th');
    if (!cell) return;
    e.preventDefault(); e.stopPropagation();
    const cells = [...cell.closest('table').querySelectorAll('td, th')], i = cells.indexOf(cell) + (e.shiftKey ? -1 : 1);
    if (i >= cells.length) rtTable(body, 'row'); else if (i >= 0) rtInto(cells[i], true);
  }, true);
  document.addEventListener('contextmenu', (e) => {
    const body = rtBodyOf(e.target), cell = body && e.target instanceof Element && e.target.closest('td, th');
    if (!cell || !body.contains(cell)) return;
    e.preventDefault(); e.stopPropagation(); trackRtSelection();
    if (pgAt(body, 'td, th') !== cell) rtInto(cell);
    showMenu(e.clientX, e.clientY, rtTableRows(body));
  }, true);
