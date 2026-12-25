  // ---------- portfolios (3.6) ----------
  // A section with as many portfolios as you like. Each looks as it will when it is shown: a head,
  // some words, and parts with entries (pictures, videos, files, links, dates, hours, skills). It can
  // be shown full screen, and saved as one web page, as a PDF or as a document. What one may hold and
  // the web page are in web/folio.js (pure, tested); pictures are in the media folder with the rest.
  // Ownership: `pfUI` only holds what is chosen. A dialog's players end with the dialog.
  const PF_PIC_PX = 1600, PF_PIC_KEEP = 600 * 1024, PF_CLIP_MAX = 20 * 1024 * 1024, PF_PAGE_MAX = 80 * 1024 * 1024, PF_FILE_MAX = 46 * 1024 * 1024;
  const pfUI = { id: null, words: '', skill: '', drag: null, show: null };
  const vFolios = () => (PV.on ? state.folios.filter((p) => !p.hide) : state.folios);
  const pfNow = () => vFolios().find((p) => p.id === pfUI.id) || vFolios()[0] || null;
  const pfBtn = (cls, label, tip, fn) => { const b = el('button', cls, label); b.type = 'button'; if (tip) { b.title = tip; if (label.length < 3) b.setAttribute('aria-label', tip); } if (fn) b.onclick = fn; return b; };
  const pfCount = (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`;
  const pfUrl = (m) => (api && api.mediaUrl ? api.mediaUrl(m.file) : '');
  function pfTouch(p, msg, before) { p.updated = new Date().toISOString(); save(); if (msg) undoable(msg, before); }
  // the same portfolio after an undo is another object: looked up again whenever something is done to it
  const pfGet = (id) => state.folios.find((p) => p.id === id) || null;

  function pfNew(kind) {
    if (state.folios.length >= Folio.MAX.folios) return toast(`There is room for ${Folio.MAX.folios} portfolios.`);
    const k = Folio.KINDS.find(([id]) => id === kind) || Folio.KINDS[2], now = new Date().toISOString(), names = new Set(state.folios.map((p) => p.name));
    let name = `${k[1] === 'Blank' ? 'My' : k[1]} portfolio`; for (let n = 2; names.has(name); n++) name = `${k[1] === 'Blank' ? 'My' : k[1]} portfolio ${n}`;
    const p = Folio.clean([{ id: uid(), name, kind: k[0], colour: Folio.COLOURS[state.folios.length % Folio.COLOURS.length], layout: kind === 'evidence' ? 'time' : 'grid', parts: k[3].map((x) => ({ id: uid(), name: x })), items: [], made: now, updated: now }])[0];
    state.folios.push(p); pfUI.id = p.id; pfUI.words = pfUI.skill = ''; save(); render();
    const t = $('#view .pf-name'); if (t) { t.focus(); t.select(); }
    return undefined;
  }
  const pfKindMenu = (x, y) => showMenu(x, y, [...Folio.KINDS.map(([id, name, tip]) => ({ label: `${name}: ${tip.toLowerCase()}`, fn: () => pfNew(id) })), null, { label: 'Open one that was sent to you…', fn: () => importShare() }]);
  function pfCopy(p) { const before = snapshot(), c = Folio.clean([{ ...structuredClone(p), id: uid(), name: `${p.name} (copy)` }])[0]; c.items.forEach((x) => { x.id = uid(); }); state.folios.splice(state.folios.indexOf(p) + 1, 0, c); pfUI.id = c.id; pfTouch(c, `Copied “${p.name}”`, before); render(); }
  function pfDelete(p) { const before = snapshot(); state.folios = state.folios.filter((x) => x.id !== p.id); pfUI.id = null; save(); undoable(`Deleted the portfolio “${p.name}”`, before); render(); }
  function pfShift(p, by) { const i = state.folios.indexOf(p), j = i + by; if (j < 0 || j >= state.folios.length) return; [state.folios[i], state.folios[j]] = [state.folios[j], state.folios[i]]; save(); render(); }

  // ----- the page -----
  function renderPortfolio() { return keepPlace(renderPortfolioNow, $('#view')); }
  function renderPortfolioNow() {
    const p = pfNow(), view = $('#view'); document.title = `${p ? `${p.name} — ` : ''}Portfolio — Helium Workspace`;
    pfSide(p);
    if (!p) { view.replaceChildren(pfWelcome()); return; }
    pfUI.id = p.id;
    const wrap = el('div', 'pf'); wrap.style.setProperty('--pf', p.colour); wrap.style.setProperty('--pf-ink', Folio.ink(p.colour));
    const page = el('article', 'pf-page'); page.append(pfHead(p), pfAbout(p), pfSkills(p)); for (const s of p.parts) page.append(pfPart(p, s));
    page.append(pfBtn('pf-addpart', '+ Add a part', '', () => askName({ heading: 'Name of the part', name: '', maxLength: 80, onSave: (v) => { const q = pfGet(p.id); q.parts.push({ id: uid(), name: v }); pfTouch(q); } })));
    wrap.append(pfBar(p), page); view.replaceChildren(wrap);
  }
  function pfWelcome() {
    const w = el('div', 'pf-none'); w.append(el('h2', null, 'Portfolios'), el('p', 'set-hint', 'Collect what you have made and done, and show it as a page of its own. Make as many as you need: one for each job, course or client.'));
    const row = el('div', 'pf-kinds'); for (const [id, name, tip] of Folio.KINDS) { const b = pfBtn('pf-kind', '', '', () => pfNew(id)); b.dataset.kind = id; b.append(el('b', null, name), el('span', null, tip)); row.append(b); }
    w.append(row, pfBtn('btn ghost pf-got', 'Open one that was sent to you…', 'A .helium or .helium-enc file', () => importShare())); return w;
  }
  function pfSide(now) {
    const side = $('#side-portfolio'); if (!side) return;
    side.replaceChildren(el('h3', 'lib-h', 'Portfolios'), pfBtn('btn ghost lib-side-add', '+ New portfolio', '', (e) => { const r = e.currentTarget.getBoundingClientRect(); pfKindMenu(r.left, r.bottom + 4); }));
    for (const p of vFolios()) {
      const b = pfBtn('pf-row' + (now && now.id === p.id ? ' on' : ''), '', '', () => { pfUI.id = p.id; pfUI.words = pfUI.skill = ''; render({ resetScroll: true }); }), dot = el('i'); dot.style.background = p.colour; b.dataset.folio = p.id;
      if (now && now.id === p.id) b.setAttribute('aria-current', 'true'); b.append(dot, el('span', null, p.name), el('small', null, String(p.items.length)));
      b.oncontextmenu = (e) => { e.preventDefault(); pfMenu(p, e.clientX, e.clientY); }; side.append(b);
    }
  }
  function pfMenu(p, x, y) {
    showMenu(x, y, [{ label: 'Share…', fn: () => pfShare(p) }, { label: 'Make a copy', fn: () => pfCopy(p) }, { label: 'Move up', fn: () => pfShift(p, -1) }, { label: 'Move down', fn: () => pfShift(p, 1) }, { label: `${p.hide ? '✓ ' : ''}Hide while Private is on`, fn: () => { if (p.hide) delete p.hide; else p.hide = true; save(); render(); } }, null, { label: 'Delete', fn: () => (p.items.length ? askConfirm(`Delete “${p.name}” with its ${pfCount(p.items.length)}?`, 'Delete', () => pfDelete(pfGet(p.id))) : pfDelete(p)) }]);
  }
  function pfBar(p) {
    const bar = el('div', 'pf-bar'), find = el('input', 'plain-input'); find.type = 'search'; find.placeholder = 'Find an entry'; find.setAttribute('aria-label', 'Find an entry'); find.value = pfUI.words; find.dataset.key = 'pf-find'; find.oninput = () => { pfUI.words = find.value; pfPaintParts(p); }; find.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape' && find.value) { e.preventDefault(); find.value = ''; find.oninput(); } };
    const seg = el('div', 'views pf-layout'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Layout'); for (const [id, name] of Folio.LAYOUTS) { const b = pfBtn(p.layout === id ? 'active' : '', name, '', () => { p.layout = id; pfTouch(p); renderPortfolio(); }); b.setAttribute('aria-pressed', String(p.layout === id)); seg.append(b); }
    const at = (e) => { const r = e.currentTarget.getBoundingClientRect(); return [r.left, r.bottom + 4]; }, share = pfBtn('btn', 'Share…', 'As a picture, text, a Helium file, a web page or a PDF', () => pfShare(p));
    bar.append(pfBtn('btn primary', '+ Entry', 'Something you made or did', () => pfEdit(p, null)), find, el('div', 'spacer'), seg, pfBtn('btn ghost', 'Look…', 'Colour and picture', () => pfLook(p)), pfBtn('btn ghost', 'Show', 'Full window, one entry at a time', () => pfShow(p, 0)), share, pfBtn('btn ghost wg-mini', '⋯', 'More', (e) => pfMenu(p, ...at(e))));
    return bar;
  }
  function pfHead(p) {
    const h = el('header', 'pf-head' + (p.cover ? ' pic' : '')); if (p.cover && pfUrl({ file: p.cover })) h.style.backgroundImage = `url("${pfUrl({ file: p.cover }).replace(/["\\\n]/g, '')}")`;
    const field = (cls, value, ph, max, put) => { const i = el('input', cls); i.value = value; i.placeholder = ph; i.maxLength = max; i.setAttribute('aria-label', ph); i.oninput = () => { put(i.value); pfTouch(p); }; i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') i.blur(); }; return i; };
    h.append(field('pf-name', p.name, 'Name of the portfolio', 120, (v) => { p.name = v.trim() || 'Portfolio'; pfSide(p); }), field('pf-line', p.line, 'One line about it', 300, (v) => { p.line = v; }));
    const go = el('div', 'pf-go'); for (const l of p.links) go.append(pfLink(l)); go.append(pfBtn('pf-edit1', p.links.length ? '✎' : '+ Links', 'Your e-mail, web site, code or profile', () => pfLinks(p))); h.append(go); return h;
  }
  function pfLink(l) { const a = el('a', 'pf-link', l.label || l.url.replace(/^(https?:\/\/|mailto:)/, '').replace(/\/$/, '')); a.href = l.url; a.title = l.url; a.rel = 'noopener noreferrer'; a.onclick = (e) => { e.preventDefault(); e.stopPropagation(); if (api) api.openExternal(l.url).catch(() => toast('Could not open the link.')); }; return a; }
  function pfAbout(p) {
    const box = el('div', 'pf-about'); if (p.html) { const t = el('div', 'pf-text'); t.innerHTML = sanitize(p.html); box.append(t); }
    box.append(pfBtn('pf-edit1', p.html ? '✎ Change the text' : '+ A few words about it', '', () => pfWords(p))); return box;
  }
  function pfSkills(p) {
    const all = Folio.skills(p), box = el('div', 'pf-skills'); if (!all.length) return box;
    if (pfUI.skill && !all.some(([t]) => t === pfUI.skill)) pfUI.skill = '';
    for (const [t, n] of all.slice(0, 30)) { const b = pfBtn('pf-tag' + (pfUI.skill === t ? ' on' : ''), t, `${pfCount(n)}. Click to see only these`, () => { pfUI.skill = pfUI.skill === t ? '' : t; renderPortfolio(); }); b.setAttribute('aria-pressed', String(pfUI.skill === t)); b.append(el('small', null, String(n))); box.append(b); }
    return box;
  }
  function pfPaintParts(p) { for (const s of p.parts) { const old = document.querySelector(`#view .pf-part[data-part="${CSS.escape(s.id)}"]`); if (old) old.replaceWith(pfPart(p, s)); } }
  function pfPart(p, s) {
    const box = el('section', 'pf-part'); box.dataset.part = s.id; const items = Folio.shown(p, s.id, pfUI.words, pfUI.skill), h = Folio.hours(items), head = el('div', 'pf-parth'), i = p.parts.indexOf(s);
    head.append(el('h2', null, s.name), el('small', null, [pfCount(items.length), h ? `${h} hours` : ''].filter(Boolean).join(' · ')), el('div', 'spacer'), pfBtn('btn ghost wg-mini', '+', `Add an entry to ${s.name}`, () => pfEdit(p, null, s.id)), pfBtn('btn ghost wg-mini', '⋯', `More for ${s.name}`, (e) => {
      const r = e.currentTarget.getBoundingClientRect(), swap = (j) => () => { [p.parts[i], p.parts[j]] = [p.parts[j], p.parts[i]]; pfTouch(p); renderPortfolio(); };
      showMenu(r.left, r.bottom + 4, [{ label: 'Rename…', fn: () => askName({ heading: 'Name of the part', name: s.name, maxLength: 80, onSave: (v) => { s.name = v; pfTouch(p); } }) }, i > 0 && { label: 'Move up', fn: swap(i - 1) }, i < p.parts.length - 1 && { label: 'Move down', fn: swap(i + 1) }, p.parts.length > 1 && null, p.parts.length > 1 && { label: 'Delete', fn: () => { const all = p.items.filter((x) => x.part === s.id).length, go = () => { const before = snapshot(), q = pfGet(p.id); q.parts = q.parts.filter((x) => x.id !== s.id); q.items = q.items.filter((x) => x.part !== s.id); pfTouch(q, `Deleted the part “${s.name}”`, before); render(); }; if (all) askConfirm(`Delete “${s.name}” with its ${pfCount(all)}?`, 'Delete', go); else go(); } }].filter((x) => x !== false));
    }));
    const list = el('div', `pf-items ${p.layout}`), show = p.layout === 'time' ? Folio.byTime(items) : items; let year = '';
    for (const x of show) { if (p.layout === 'time' && Folio.year(x) !== year) { year = Folio.year(x); list.append(el('h3', 'pf-year', year)); } list.append(pfCard(p, x)); }
    if (!items.length) list.append(pfBtn('pf-empty', pfUI.words || pfUI.skill ? 'Nothing here fits.' : '+ Add the first entry', '', () => { if (!pfUI.words && !pfUI.skill) pfEdit(p, null, s.id); }));
    pfDrop(list, p, s.id); box.append(head, list); return box;
  }
  function pfCard(p, x) {
    const c = el('div', 'pf-card'); c.tabIndex = 0; c.setAttribute('role', 'button'); c.setAttribute('aria-label', x.title || 'Untitled'); c.dataset.item = x.id; c.dataset.key = `pf-${x.id}`;
    const pic = x.media.find((m) => m.kind === 'image'), film = !pic && x.media.find((m) => m.kind === 'video');
    if (pic) { const i = el('img', 'pf-pic'); i.src = pfUrl(pic); i.alt = ''; i.loading = 'lazy'; i.draggable = false; c.append(i); } else if (film) { const v = el('video', 'pf-pic'); v.src = `${pfUrl(film)}#t=0.5`; v.muted = true; v.preload = 'metadata'; v.tabIndex = -1; c.append(v); }
    const t = el('div', 'pf-in'), h = el('h3', null, x.title || 'Untitled'); if (x.star) h.prepend(el('span', 'pf-star', '★ ')); t.append(h); const sub = [x.sub, Folio.dates(x), x.hours ? `${x.hours} hours` : ''].filter(Boolean).join(' · '); if (sub) t.append(el('div', 'pf-sub', sub));
    const words_ = htmlLines(sanitize(x.html)).replace(/\s+/g, ' ').trim(); if (words_) t.append(el('p', 'pf-some', words_.slice(0, 220)));
    if (x.tags.length || x.own) { const g = el('div', 'pf-tags'); if (x.own) g.append(el('span', 'pf-own', 'Only for you')); for (const k of x.tags.slice(0, 5)) g.append(el('span', null, k)); if (x.tags.length > 5) g.append(el('span', null, `+${x.tags.length - 5}`)); t.append(g); }
    c.append(t); c.onclick = () => pfOpen(p, x.id); c.onkeydown = (e) => { if (e.target !== c) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pfOpen(p, x.id); } };
    c.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); pfItemMenu(p, x, e.clientX, e.clientY); };
    c.draggable = true; c.ondragstart = (e) => { pfUI.drag = x.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', x.title || 'entry'); c.classList.add('dragging'); }; c.ondragend = () => { pfUI.drag = null; c.classList.remove('dragging'); document.querySelectorAll('.pf-items .drop, .pf-items.drop').forEach((n) => n.classList.remove('drop')); };
    return c;
  }
  // where a dragged entry would land: before the card under the pointer, or at the end of the part
  function pfDrop(list, p, part) {
    const at = (e) => { const n = e.target.closest && e.target.closest('.pf-card'); return n && list.contains(n) && n.dataset.item !== pfUI.drag ? n : null; };
    list.ondragover = (e) => { if (!pfUI.drag) return; e.preventDefault(); const n = at(e); document.querySelectorAll('.pf-items .drop, .pf-items.drop').forEach((x) => x !== n && x.classList.remove('drop')); (n || list).classList.add('drop'); };
    list.ondragleave = (e) => { if (!list.contains(e.relatedTarget)) { list.classList.remove('drop'); list.querySelectorAll('.drop').forEach((n) => n.classList.remove('drop')); } };
    list.ondrop = (e) => { const id = pfUI.drag; if (!id) return; e.preventDefault(); e.stopPropagation(); const n = at(e); pfUI.drag = null; const before = snapshot(); p.items = Folio.move(p.items, id, part, n ? n.dataset.item : null); pfTouch(p, 'Moved an entry', before); renderPortfolio(); };
  }
  function pfItemMenu(p, x, x0, y0) {
    const same = p.items.filter((i) => i.part === x.part), i = same.indexOf(x), change = (fn, msg) => () => { const before = snapshot(); fn(); pfTouch(p, msg, before); renderPortfolio(); };
    const go = (part, to) => change(() => { p.items = Folio.move(p.items, x.id, part, to); }, 'Moved an entry');
    showMenu(x0, y0, [{ label: 'Open', fn: () => pfOpen(p, x.id) }, { label: 'Change…', fn: () => pfEdit(p, x) }, !x.own && { label: 'Share…', fn: () => pfShare(p, x) }, { label: x.star ? 'Take the star off' : 'Star it', fn: change(() => { if (x.star) delete x.star; else x.star = true; }) }, { label: `${x.own ? '✓ ' : ''}Only for you (not on the shared page)`, fn: change(() => { if (x.own) delete x.own; else x.own = true; }) }, null,
      i > 0 && { label: 'Move before', fn: go(x.part, same[i - 1].id) }, i < same.length - 1 && { label: 'Move after', fn: go(x.part, same[i + 2] ? same[i + 2].id : null) }, ...p.parts.filter((s) => s.id !== x.part).slice(0, 8).map((s) => ({ label: `Move to ${s.name}`, fn: go(s.id, null) })), null,
      { label: 'Make a copy', fn: change(() => { p.items.splice(p.items.indexOf(x) + 1, 0, { ...structuredClone(x), id: uid(), title: `${x.title} (copy)`.slice(0, 200) }); }, 'Copied an entry') }, { label: 'Delete', fn: change(() => { p.items = p.items.filter((q) => q !== x); }, `Deleted “${x.title || 'Untitled'}”`) }].filter((q) => q !== false));
  }

  // ----- windows: one entry, changing it, words, links, look -----
  function pfWindow(title, cls, back) {
    const { box } = shWindow(title, `pf-win ${cls}`), over = box.closest('.overlay'), pf = pfNow(); if (pf) { over.style.setProperty('--pf', pf.colour); over.style.setProperty('--pf-ink', Folio.ink(pf.colour)); }
    const gone = new MutationObserver(() => { if (over.isConnected) return; gone.disconnect(); over.querySelectorAll('video, audio').forEach((m) => { m.pause(); m.removeAttribute('src'); m.load(); }); if (back) back(); }); gone.observe(document.body, { childList: true });
    return { over, box, close: () => over.remove() };
  }
  function pfMedia(x, big) {
    const g = el('div', 'pf-media' + (big ? ' big' : ''));
    for (const m of x.media) { const f = el('figure'), url = pfUrl(m); let n; if (m.kind === 'image') { n = el('img'); n.alt = m.note || m.name || ''; n.src = url; n.onclick = (e) => { e.stopPropagation(); pfBig(url, n.alt); }; } else { n = el(m.kind); n.controls = true; n.preload = 'metadata'; n.src = url; } f.append(n); if (m.note) f.append(el('figcaption', null, m.note)); g.append(f); }
    return g;
  }
  function pfBig(url, alt) { const { box } = shWindow(alt || 'Picture', 'rb-big'), i = el('img'); i.src = url; i.alt = alt || ''; box.append(i); }
  function pfInside(p, x) {
    const t = el('div', 'pf-inside'); const sub = [x.sub, Folio.dates(x), x.hours ? `${x.hours} hours` : ''].filter(Boolean).join(' · '); if (sub) t.append(el('div', 'pf-sub', sub));
    if (x.html) { const w = el('div', 'pf-text'); w.innerHTML = sanitize(x.html); codeUpgrade(w); t.append(w); }
    if (x.tags.length) { const g = el('div', 'pf-tags'); for (const k of x.tags) g.append(el('span', null, k)); t.append(g); }
    if (x.links.length || x.files.length) { const g = el('div', 'pf-links'); for (const l of x.links) g.append(pfLink(l)); for (const f of x.files) { const it = LIB().items.find((q) => q.id === f.id); const b = pfBtn('pf-link', `📄 ${it ? it.title : f.name}`, it ? 'Opens it in the Library' : 'It is no longer in the Library', () => { if (!it) return toast('That file is no longer in the Library.'); document.querySelectorAll('.pf-win').forEach((n) => n.closest('.overlay').remove()); return openResult('library', it.id); }); b.disabled = !it; g.append(b); } t.append(g); }
    return t;
  }
  function pfOpen(p, id) {
    const x = p.items.find((i) => i.id === id); if (!x) return; const order = p.parts.flatMap((s) => Folio.shown(p, s.id, pfUI.words, pfUI.skill)), i = order.indexOf(x), w = pfWindow(x.title || 'Untitled', 'pf-open'), go = (d) => { const n = order[i + d]; if (n) { w.close(); pfOpen(p, n.id); } };
    const body = el('div', 'pf-openb'); if (x.media.length) body.append(pfMedia(x)); body.append(pfInside(p, x)); const foot = el('div', 'modal-foot'), a = pfBtn('btn ghost', '← Before', '', () => go(-1)), b = pfBtn('btn ghost', 'Next →', '', () => go(1)); a.disabled = i <= 0; b.disabled = i >= order.length - 1; foot.append(a, b, el('div', 'spacer'), ...(x.own ? [] : [pfBtn('btn ghost', 'Share…', '', () => { w.close(); pfShare(p, x); })]), pfBtn('btn primary', 'Change…', '', () => { w.close(); pfEdit(p, x); }));
    w.box.append(body, foot); w.over.addEventListener('keydown', (e) => { if (e.target.closest('video, audio, input')) return; if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }); w.box.tabIndex = -1; w.box.focus();
  }
  function pfRows(links, max) { // web addresses, one below the other
    const box = el('div', 'pf-rows'), rows = [], add = (l = { label: '', url: '' }) => { if (rows.length >= max) return; const r = el('div', 'pf-lrow'), a = el('input', 'plain-input'), b = el('input', 'plain-input'); a.placeholder = 'Name, e.g. Code'; a.value = l.label; a.maxLength = 80; a.setAttribute('aria-label', 'Name of the link'); b.placeholder = 'example.com or an e-mail address'; b.value = l.url.replace(/^mailto:/, ''); b.setAttribute('aria-label', 'Address'); const one = { a, b }; rows.push(one); r.append(a, b, pfBtn('icon-btn', '✕', 'Remove', () => { rows.splice(rows.indexOf(one), 1); r.remove(); })); box.insertBefore(r, more); };
    const more = pfBtn('btn ghost wg-mini', '+ Link', '', () => add()); box.append(more); links.forEach(add); if (!links.length) add();
    return { box, read: () => { const out = []; for (const { a, b } of rows) { if (!b.value.trim()) continue; const url = Folio.href(b.value); if (!url) { b.focus(); toast(`“${b.value.trim().slice(0, 60)}” is not an address of a web page or an e-mail.`); return null; } out.push({ label: a.value.trim(), url }); } return out; } };
  }
  function pfFoot(w, label, fn) { const f = el('div', 'modal-foot'); f.append(el('div', 'spacer'), pfBtn('btn ghost', 'Cancel', '', w.close), pfBtn('btn primary', label, 'Ctrl + Enter', fn)); w.over.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); fn(); } }); w.box.append(f); }
  function pfRich(html, ph) { const tools = el('div', 'rt-bar doc-tools'), body = el('div', 'pf-body doc-body'); tools.append(...rtControls(() => body)); body.contentEditable = 'true'; body.dataset.placeholder = ph; body.setAttribute('role', 'textbox'); body.setAttribute('aria-multiline', 'true'); body.setAttribute('aria-label', ph); body.innerHTML = sanitize(html); codeUpgrade(body); body.addEventListener('paste', (e) => { e.preventDefault(); const t = rtPasted(e.clipboardData); if (t) document.execCommand('insertHTML', false, t); else document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }); return { tools, body }; }
  function pfWords(p) { const w = pfWindow('A few words about it', 'pf-edit'), r = pfRich(p.html, 'Who you are, what this shows, what you are looking for'); w.box.append(r.tools, r.body); pfFoot(w, 'Save', () => { p.html = sanitize(r.body.innerHTML); if (!r.body.textContent.trim()) p.html = ''; pfTouch(p); w.close(); renderPortfolio(); }); r.body.focus(); }
  function pfLinks(p) { const w = pfWindow('Links at the top', 'pf-edit small'), r = pfRows(p.links, Folio.MAX.links); w.box.append(r.box); pfFoot(w, 'Save', () => { const l = r.read(); if (!l) return; p.links = l; pfTouch(p); w.close(); renderPortfolio(); }); }
  function pfLook(p) {
    const w = pfWindow('Look of this portfolio', 'pf-edit small'), row = el('div', 'pf-cols'), own = el('input'); let c = p.colour, cover = p.cover; const pic = el('div', 'pf-cover');
    const paint = () => { row.querySelectorAll('button').forEach((b) => { const on = b.dataset.c === c; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }); own.value = c; w.over.style.setProperty('--pf', c); pic.style.backgroundImage = cover ? `url("${pfUrl({ file: cover }).replace(/["\\\n]/g, '')}")` : ''; pic.textContent = cover ? '' : 'No picture: the colour is used'; };
    row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'Colour'); for (const k of Folio.COLOURS) { const b = pfBtn('pf-col', '', `Colour ${k}`, () => { c = k; paint(); }); b.setAttribute('aria-label', `Colour ${k}`); b.setAttribute('role', 'radio'); b.dataset.c = k; b.style.background = k; row.append(b); } own.type = 'color'; own.setAttribute('aria-label', 'Your own colour'); own.oninput = () => { c = own.value; paint(); }; row.append(own);
    const tools = el('div', 'lib-bar'); tools.append(pfBtn('btn', 'Choose a picture…', '', async () => { const got = await pfPick(); const m = got.find((g) => g.kind === 'image'); if (m) { cover = m.file; paint(); } }), pfBtn('btn ghost', 'No picture', '', () => { cover = ''; paint(); }));
    w.box.append(el('h3', 'dcu-h', 'Colour'), row, el('h3', 'dcu-h', 'Picture at the top'), pic, tools); paint(); pfFoot(w, 'Save', () => { p.colour = c; p.cover = cover; pfTouch(p); w.close(); renderPortfolio(); });
  }
  async function pfPick() { if (!api) { toast('Pictures and videos need the desktop app.'); return []; } try { const r = await api.mediaAdd(); if (r.skipped) toast(`${plural(r.skipped, 'file')} skipped (only pictures, videos and sound, up to 1 GB).`); return r.items || []; } catch (e) { toast(`Could not add that: ${e && e.message || e}`); return []; } }

  function pfEdit(p, was, part) {
    const x = was ? structuredClone(was) : Folio.cleanItem({ id: uid(), part: part || p.parts[0].id }, p.parts), w = pfWindow(was ? 'Change the entry' : 'New entry', 'pf-edit'), form = el('div', 'pf-form'); let ended = false;
    const field = (label, node, cls) => { const l = el('label', `pf-f ${cls || ''}`); l.append(el('span', null, label), node); form.append(l); return node; }, input = (v, ph, max) => { const i = el('input', 'plain-input'); i.value = v; i.placeholder = ph; i.maxLength = max; return i; };
    const title = field('Title', input(x.title, 'What it is', 200), 'wide'), sub = field('Where, or your role', input(x.sub, p.kind === 'evidence' ? 'Ward, school, company…' : 'Lead programmer, client, team…', 200)), sec = field('Part', el('select')); for (const s of p.parts) sec.append(new Option(s.name, s.id)); sec.value = x.part;
    const from = field('From', input(x.from, '2026-01', 7)), to = field('To', input(x.to === 'now' ? '' : x.to, '2026-06', 7)); from.type = to.type = 'month'; const now = el('input'); now.type = 'checkbox'; now.checked = x.to === 'now'; const nl = el('label', 'pf-now'); nl.append(now, document.createTextNode('still going on')); const sync = () => { to.disabled = now.checked; }; now.onchange = sync; sync(); to.after(nl);
    const hours = field('Hours', input(x.hours ? String(x.hours) : '', 'if you count them', 8)); hours.inputMode = 'decimal'; const tags = field('Skills and tools, with commas between', input(x.tags.join(', '), 'Luau, teamwork, PCR', 600), 'wide');
    const known = el('div', 'pf-tags pick'); for (const [t] of Folio.skills(p).slice(0, 14)) known.append(pfBtn('', t, 'Add this skill', () => { const all = Folio.tags(tags.value); tags.value = (all.includes(t) ? all.filter((k) => k !== t) : [...all, t]).join(', '); })); if (known.childElementCount) form.append(known);
    const r = pfRich(x.html, p.kind === 'evidence' ? 'What happened, what you did, what you learned, what you will do next' : 'What it is, what you did, what came of it');
    const shelf = el('div', 'pf-shelf'), paint = () => { if (ended) return; shelf.querySelectorAll('video, audio').forEach((m) => { m.pause(); m.removeAttribute('src'); m.load(); }); shelf.replaceChildren(...x.media.map((m, i) => { const f = el('figure'), url = pfUrl(m), n = el(m.kind === 'image' ? 'img' : m.kind); if (m.kind === 'image') n.alt = m.name; else { n.controls = true; n.preload = 'metadata'; } n.src = url; const note = input(m.note || '', i ? 'Caption' : 'Caption (this one is the cover)', 300); note.setAttribute('aria-label', `Caption of ${m.name || m.kind}`); note.oninput = () => { if (note.value) m.note = note.value; else delete m.note; }; const acts = el('div', 'pf-macts'); if (i) acts.append(pfBtn('icon-btn', '←', 'Earlier', () => { [x.media[i - 1], x.media[i]] = [x.media[i], x.media[i - 1]]; paint(); })); acts.append(pfBtn('icon-btn', '✕', 'Remove', () => { x.media.splice(i, 1); paint(); })); f.append(n, note, acts); return f; })); };
    const put = (items) => { for (const m of items) if (x.media.length < Folio.MAX.media) x.media.push({ file: m.file, kind: m.kind, name: m.name || '' }); else { toast(`An entry holds ${Folio.MAX.media} files.`); break; } paint(); };
    const files = el('div', 'pf-tags pick'), paintFiles = () => files.replaceChildren(...x.files.map((f, i) => pfBtn('', `📄 ${f.name} ✕`, 'Take it off', () => { x.files.splice(i, 1); paintFiles(); })));
    const acts = el('div', 'lib-bar'); acts.append(pfBtn('btn', '+ Pictures, videos, sound…', 'Or drop them here', async () => put(await pfPick())), pfBtn('btn ghost', '+ File from the Library ▾', 'A certificate, a report, a paper', (e) => { const b = e.currentTarget.getBoundingClientRect(), all = vLibItems().filter((q) => !x.files.some((f) => f.id === q.id)).slice(-40).reverse(); if (!all.length) return toast('There is nothing in the Library yet.'); return showMenu(b.left, b.bottom + 4, all.map((q) => ({ label: String(q.title || q.file).slice(0, 60), fn: () => { if (x.files.length < Folio.MAX.files) x.files.push({ id: q.id, name: String(q.title || q.file).slice(0, 200) }); paintFiles(); } }))); }));
    const links = pfRows(x.links, Folio.MAX.links), own = el('input'); own.type = 'checkbox'; own.checked = !!x.own; const ol = el('label', 'pf-now'); ol.append(own, document.createTextNode('Only for me: leave it out of the shared page'));
    w.box.append(form, r.tools, r.body, el('h3', 'dcu-h', 'Pictures, videos and files'), shelf, files, acts, el('h3', 'dcu-h', 'Links'), links.box, ol); paint(); paintFiles();
    w.box.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); e.stopPropagation(); w.box.classList.add('drop'); } }); w.box.addEventListener('dragleave', (e) => { if (!w.box.contains(e.relatedTarget)) w.box.classList.remove('drop'); });
    w.box.addEventListener('drop', async (e) => { w.box.classList.remove('drop'); if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); if (!api) return; const got = []; let no = 0; for (const f of [...e.dataTransfer.files]) { try { const m = await api.mediaSave(f); if (m && ['image', 'video', 'audio'].includes(m.kind)) got.push(m); else no++; } catch { no++; } } put(got); if (no) toast(`${plural(no, 'file')} skipped. Only pictures, videos and sound go here; put other files in the Library first.`); });
    pfFoot(w, was ? 'Save' : 'Add', () => {
      const l = links.read(); if (!l) return; const q = pfGet(p.id); if (!q) { w.close(); return; }
      const h = Number(String(hours.value).replace(',', '.')), y = Folio.cleanItem({ ...x, title: title.value.trim(), sub: sub.value.trim(), part: sec.value, from: from.value, to: now.checked ? 'now' : to.value, hours: h, tags: tags.value, html: r.body.textContent.trim() || r.body.querySelector('img, table') ? sanitize(r.body.innerHTML) : '', links: l, own: own.checked }, q.parts);
      if (y.from && y.to && y.to !== 'now' && y.to < y.from) { toast('It ends before it begins. Check the two dates.'); to.focus(); return; }
      if (!y.title) { toast('Give it a title.'); title.focus(); return; }
      if (!was && q.items.length >= Folio.MAX.items) { toast(`A portfolio holds ${Folio.MAX.items} entries.`); return; }
      const before = snapshot(), i = q.items.findIndex((k) => k.id === y.id); if (i >= 0) q.items[i] = y; else q.items.push(y); ended = true; pfTouch(q, was ? `Changed “${y.title}”` : '', before); w.close(); renderPortfolio();
    });
    title.focus();
  }

  // ----- showing it: the full window, one entry at a time -----
  function pfShow(p, at) {
    const items = p.parts.flatMap((s) => p.items.filter((x) => x.part === s.id && !x.own)); if (pfUI.show) pfUI.show.remove(); const over = el('div', 'pf-show'); over.tabIndex = -1; over.setAttribute('role', 'dialog'); over.setAttribute('aria-modal', 'true'); over.setAttribute('aria-label', p.name); over.style.setProperty('--pf', p.colour); over.style.setProperty('--pf-ink', Folio.ink(p.colour)); pfUI.show = over; const last = document.activeElement;
    const stop = () => over.querySelectorAll('video, audio').forEach((m) => { m.pause(); m.removeAttribute('src'); m.load(); }), close = () => { stop(); over.remove(); if (pfUI.show === over) pfUI.show = null; if (last && last.isConnected) last.focus(); };
    const paint = () => { stop(); const x = items[at - 1], stage = el('div', 'pf-stage' + (x ? '' : ' first')); if (!x) { if (p.cover) stage.style.backgroundImage = `linear-gradient(#0004, #000b), url("${pfUrl({ file: p.cover }).replace(/["\\\n]/g, '')}")`; stage.append(el('h1', null, p.name)); if (p.line) stage.append(el('p', null, p.line)); if (p.html) { const t = el('div', 'pf-text'); t.innerHTML = sanitize(p.html); stage.append(t); } } else { const s = p.parts.find((q) => q.id === x.part), t = el('div', 'pf-side'); t.append(el('small', null, s ? s.name : ''), el('h1', null, x.title || 'Untitled'), pfInside(p, x)); if (x.media.length) stage.append(pfMedia(x, true)); else stage.classList.add('words'); stage.append(t); }
      const nav = el('div', 'pf-nav'), a = pfBtn('btn ghost', '←', 'Before (←)', () => go(-1)), b = pfBtn('btn ghost', '→', 'Next (→)', () => go(1)); a.disabled = !at; b.disabled = at >= items.length; nav.append(a, el('span', null, `${at + 1} / ${items.length + 1}`), b, pfBtn('btn ghost', '✕', 'Close (Esc)', close)); over.replaceChildren(stage, nav); over.focus(); };
    const go = (d) => { const n = at + d; if (n < 0 || n > items.length) return; at = n; paint(); };
    over.addEventListener('keydown', (e) => { if (e.key === 'F11') return; e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.target.closest('video, audio')) return; else if (['ArrowRight', 'PageDown', ' '].includes(e.key) && !(e.key === ' ' && e.target.closest('button'))) { e.preventDefault(); go(1); } else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(-1); } else if (e.key === 'Home') { at = 0; paint(); } });
    document.body.append(over); paint();
  }

  // ----- sharing it -----
  // The same window an event has: a picture to paste into a chat, text, and files. `x`: only that entry
  function pfShare(p, x = null) {
    const what = x ? Folio.only(p, x) : p, w = pfWindow(x ? 'Share this entry' : 'Share this portfolio', 'pf-share'), cv = el('canvas'); cv.width = 1200; cv.height = 630; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `Picture of ${what.name}`);
    const ready = pfCardDraw(cv, what, x), acts = el('div', 'share-actions'), left = p.items.filter((i) => i.own).length;
    const act = (id, label, cls, tip, fn) => { const b = pfBtn(`btn ${cls}`, label, tip, async () => { if (id !== 'text' && !api) { toast('This needs the desktop app.'); return; } b.disabled = true; try { await ready; await fn(); } catch (e) { toast(`Could not share: ${e && e.message || e}`); } b.disabled = false; }); b.dataset.pfshare = id; acts.append(b); };
    act('img', 'Copy image', 'primary', '', async () => { await api.copyImage(cv.toDataURL('image/png')); toast('Image copied. Paste it into iMessage, Discord or any chat.'); });
    act('text', 'Copy text', '', '', async () => { const t = Folio.plain(what); if (api) await api.copyText(t); else await navigator.clipboard.writeText(t); toast('Copied as text. Paste it into any chat.'); });
    act('helium', 'Helium file…', '', 'A file a friend opens in Helium, with or without a password. It lands in their Portfolio section.', async () => { w.close(); shareAsFile('folio', what); });
    act('web', 'Web page…', '', 'One file for any browser', async () => { w.close(); await pfSaveWeb(what); });
    act('pdf', 'Print or PDF…', '', '', async () => { w.close(); await pfPrint(what); });
    act('png', 'Save image', 'ghost', '', async () => { if (await api.saveFile({ name: `${pfFile(what)}.png`, dataUrl: cv.toDataURL('image/png') })) toast('Image saved.'); });
    act('doc', 'Document', 'ghost', 'A copy you can edit in the Library', async () => { w.close(); await pfDocument(what); });
    w.box.append(cv, el('p', 'series-note', `Paste the image or text into iMessage, Discord or any chat. A Helium file opens in a friend’s Helium with its pictures; a web page opens for anyone.${!x && left ? ` ${left === 1 ? 'One entry is' : `${left} entries are`} marked “Only for you” and stay${left === 1 ? 's' : ''} out.` : ''}`), acts); acts.firstChild.focus();
  }
  // the picture: name and words on the left, up to four of its pictures on the right
  async function pfCardDraw(cv, p, x) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height, font = '"Segoe UI", system-ui, -apple-system, sans-serif', dark = '#12141b', items = p.items.filter((i) => !i.own);
    const files = [...new Set([...(x || !p.cover ? [] : [p.cover]), ...items.flatMap((i) => i.media.filter((m) => m.kind === 'image').map((m) => m.file))])].slice(0, 4), pics = [];
    for (const file of files) { try { const i = new Image(); i.src = await pfInline({ file, kind: 'image' }, 1200); await i.decode(); if (i.naturalWidth) pics.push(i); } catch (e) { console.warn('portfolio picture', e); } }
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, p.colour); g.addColorStop(1, dark); c.fillStyle = dark; c.fillRect(0, 0, W, H); c.globalAlpha = 0.62; c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
    const box = (l, t, w, h, i) => { c.save(); c.beginPath(); c.roundRect(l, t, w, h, 20); c.clip(); const k = Math.max(w / i.naturalWidth, h / i.naturalHeight); c.drawImage(i, l + (w - i.naturalWidth * k) / 2, t + (h - i.naturalHeight * k) / 2, i.naturalWidth * k, i.naturalHeight * k); c.restore(); };
    const L = 640, S = 510, gap = 14, half = (S - gap) / 2; // the pictures' place: a square at the right
    if (pics.length === 1) box(L, 60, S, S, pics[0]); else if (pics.length === 2) { box(L, 60, S, half, pics[0]); box(L, 60 + half + gap, S, half, pics[1]); } else if (pics.length > 2) { box(L, 60, S, half, pics[0]); const n = pics.length - 1, w = (S - gap * (n - 1)) / n; pics.slice(1).forEach((i, k) => box(L + k * (w + gap), 60 + half + gap, w, half, i)); }
    const wide = pics.length ? L - 60 - 44 : W - 120, wrap = (t, n) => { const out = []; let line = ''; for (const word of String(t).split(/\s+/)) { const next = line ? `${line} ${word}` : word; if (c.measureText(next).width <= wide || !line) line = next; else { out.push(line); line = word; } } if (line) out.push(line); const cut = out.length > n; return out.slice(0, n).map((l, i) => { let s = cut && i === n - 1 ? `${l}…` : l; while (c.measureText(s).width > wide && s.length > 2) s = `${s.slice(0, -2)}…`; return s; }); };
    let y = 104; c.fillStyle = 'rgba(255, 255, 255, .78)'; c.font = `600 24px ${font}`; c.fillText(x ? (p.parts[0] ? p.parts[0].name : 'Entry').toUpperCase().slice(0, 34) : 'PORTFOLIO', 60, y);
    c.fillStyle = '#fff'; c.font = `700 ${p.name.length > 26 ? 50 : 60}px ${font}`; for (const l of wrap(p.name, 3)) { y += p.name.length > 26 ? 60 : 70; c.fillText(l, 60, y); }
    const sub = x ? [x.sub, Folio.dates(x), x.hours ? `${x.hours} hours` : ''].filter(Boolean).join(' · ') : p.line; c.font = `500 29px ${font}`; c.fillStyle = 'rgba(255, 255, 255, .92)'; if (sub) { y += 16; for (const l of wrap(sub, 2)) { y += 38; c.fillText(l, 60, y); } }
    c.font = `400 25px ${font}`; c.fillStyle = 'rgba(255, 255, 255, .78)'; const more = x ? htmlLines(sanitize(x.html)).replace(/\s+/g, ' ').trim() : items.slice(0, 6).map((i) => i.title).filter(Boolean).join(' · '); if (more && y < H - 210) { y += 14; for (const l of wrap(more, Math.max(1, Math.min(4, Math.floor((H - 190 - y) / 34))))) { y += 34; c.fillText(l, 60, y); } }
    let at = 60; c.font = `600 22px ${font}`; for (const [t] of Folio.skills({ items }).slice(0, 6)) { const w = c.measureText(t).width + 32; if (at + w > 60 + wide) break; c.fillStyle = 'rgba(255, 255, 255, .17)'; c.beginPath(); c.roundRect(at, H - 146, w, 40, 20); c.fill(); c.fillStyle = '#fff'; c.fillText(t, at + 16, H - 118); at += w + 10; }
    c.fillStyle = 'rgba(255, 255, 255, .66)'; c.font = `600 22px ${font}`; const mark = logo.complete && logo.naturalWidth; if (mark) c.drawImage(logo, 60, H - 76, 34, 34); c.fillText(['Helium Workspace', x ? '' : pfCount(items.length)].filter(Boolean).join('  ·  '), mark ? 106 : 60, H - 51);
  }
  // The pictures a share file had no room for (30 MB), made smaller. Puts them into packed.files; gives back the names still left out
  async function pfPackSmall(p, packed) {
    const skipped = packed.skipped || [], left = []; if (!skipped.length) return left; const kinds = new Map([[p.cover, 'image'], ...p.items.flatMap((x) => x.media.map((m) => [m.file, m.kind]))]); let sum = Object.values(packed.files || {}).reduce((n, f) => n + f.data.length, 0);
    for (const file of skipped) { let d = ''; if (kinds.get(file) === 'image') { try { d = await pfInline({ file, kind: 'image' }, PF_PIC_PX - 1); } catch (e) { console.warn('portfolio picture', e); } } const data = d.slice(d.indexOf(',') + 1); if (!data || sum + data.length > PF_FILE_MAX) { left.push(file); continue; } sum += data.length; packed.files[file] = { data, size: Math.floor(data.length * 0.75) }; }
    return left;
  }
  // a picture as text for a page of its own: small ones as they are, large ones made smaller
  async function pfInline(m, px_) {
    const r = await fetch(pfUrl(m)); if (!r.ok) throw new Error('missing'); const blob = await r.blob();
    if (m.kind !== 'image') return blob.size > PF_CLIP_MAX ? '' : rDataUrl(blob);
    if (blob.size <= PF_PIC_KEEP && px_ >= PF_PIC_PX) return rDataUrl(blob); if (/gif|svg/.test(blob.type)) return blob.size > PF_CLIP_MAX ? '' : rDataUrl(blob);
    const url = URL.createObjectURL(blob); try { const i = new Image(); i.src = url; await i.decode(); const k = Math.min(1, px_ / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86); } finally { URL.revokeObjectURL(url); }
  }
  async function pfInlineAll(p, px_) {
    const at = new Map(); let left = 0, sum = 0; const want = [...(p.cover ? [{ file: p.cover, kind: 'image' }] : []), ...p.items.filter((x) => !x.own).flatMap((x) => x.media)];
    for (const m of want) { if (at.has(m.file)) continue; let d = ''; try { d = await pfInline(m, px_); } catch (e) { console.warn('portfolio', e); } if (d && sum + d.length > PF_PAGE_MAX) d = ''; if (!d) left++; sum += d.length; at.set(m.file, d); }
    return { src: (m) => at.get(m.file) || '', left };
  }
  const pfFile = (p) => p.name.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Portfolio';
  async function pfSaveWeb(p) {
    if (!api) return toast('Saving files needs the desktop app.'); toast('Making the web page…', null, { safe: true });
    const { src, left } = await pfInlineAll(p, PF_PIC_PX), text = Folio.page(p, { html: sanitize, src });
    try { if (await api.saveFile({ name: `${pfFile(p)}.html`, text })) toast(left ? `Saved. ${plural(left, 'file')} left out: videos and sound over 20 MB, or more than 80 MB together. Put those on the web and add a link.` : 'Saved. It is one file: open it in a browser, send it, or put it on a web site.'); } catch (e) { toast(`Could not save: ${e && e.message || e}`); }
    return undefined;
  }
  async function pfPrint(p) {
    const doc = new DOMParser().parseFromString(Folio.page({ ...p, layout: 'grid' }, { html: sanitize, src: (m) => (m.kind === 'image' ? pfUrl(m) : '') }), 'text/html'), node = el('div', 'pf-print'); node.style.setProperty('--pf', p.colour); node.style.setProperty('--pf-ink', Folio.ink(p.colour));
    node.append(...[...doc.body.childNodes].map((n) => document.adoptNode(n))); document.body.append(node);
    await Promise.all([...node.querySelectorAll('img')].map((i) => { i.loading = 'eager'; return i.decode().catch(() => { /* a picture that is gone leaves its place empty */ }); }));
    printOnly(node, () => node.remove());
  }
  async function pfDocument(p) {
    const { src } = await pfInlineAll({ ...p, cover: '' }, 900), h = (x) => `<h3>${escH(x.title || 'Untitled')}</h3>${[x.sub, Folio.dates(x), x.hours ? `${x.hours} hours` : ''].filter(Boolean).length ? `<p><i>${escH([x.sub, Folio.dates(x), x.hours ? `${x.hours} hours` : ''].filter(Boolean).join(' · '))}</i></p>` : ''}${sanitize(x.html)}${x.media.filter((m) => m.kind === 'image' && src(m)).map((m) => `<p><img src="${src(m)}"></p>${m.note ? `<p><i>${escH(m.note)}</i></p>` : ''}`).join('')}${x.tags.length ? `<p>${escH(x.tags.join(', '))}</p>` : ''}${x.links.length ? `<p>${x.links.map((l) => `<a href="${escH(l.url)}">${escH(l.label || l.url)}</a>`).join(', ')}</p>` : ''}`;
    const html = `${p.line ? `<p>${escH(p.line)}</p>` : ''}${sanitize(p.html)}${p.parts.map((s) => { const items = p.items.filter((x) => x.part === s.id && !x.own); return items.length ? `<h2>${escH(s.name)}</h2>${items.map(h).join('')}` : ''; }).join('')}`;
    if (html.length > DOC_MAX_CHARS) return toast('With its pictures this is too large for a document (over 4 MB). Save it as a web page.'); return newDocument({ title: p.name, html });
  }
  window.heliumDiagnostics.folio = () => ({ now: pfNow() && pfNow().id, n: state.folios.length, drag: pfUI.drag, show: !!pfUI.show });
  window.heliumDiagnostics.folioPage = async (id) => { const p = pfGet(id), { src, left } = await pfInlineAll(p, PF_PIC_PX); return { html: Folio.page(p, { html: sanitize, src }), left }; };
