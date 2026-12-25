  // ---------- Projects › Documentation: sending a page (3.7.0) ----------
  // "Share…" on a page: its picture for a chat, its text, a Helium file a friend opens in their own Helium
  // (with the pages inside it if you like), a web page, paper or PDF. What goes into the file is decided by
  // web/pages.js (toShare, fromShare); 48-share.js writes and reads it.
  const PG_PACK_MAX = 30 * 1024 * 1024; // as every share file: 30 MB of pictures

  // pictures of pages are in doc-media, which the page reads by address: name -> { data, size }
  async function pgPack(names) {
    const files = {}, skipped = [];
    let sum = 0;
    for (const name of names) {
      try {
        const r = await fetch(api.docMediaUrl(name));
        if (!r.ok) throw new Error('missing');
        const blob = await r.blob();
        if (sum + blob.size > PG_PACK_MAX) { skipped.push(name); continue; }
        const url = await rDataUrl(blob);
        files[name] = { data: url.slice(url.indexOf(',') + 1), size: blob.size };
        sum += blob.size;
      } catch (e) { console.warn('page picture', name, e); skipped.push(name); }
    }
    return { files, skipped };
  }
  // the other way: each is looked at by docmedia.rs, which keeps only real pictures, under a new name
  async function pgUnpack(names, files) {
    const map = new Map();
    if (!api || !api.docMediaSave) return map;
    for (const name of names) {
      const f = files[name];
      if (!PG.fileOk(name) || !f || typeof f.data !== 'string' || f.data.length > PG_PACK_MAX * 1.4) continue;
      try {
        const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
        map.set(name, { file: await api.docMediaSave(new Blob([bytes])), kind: 'image' });
      } catch (e) { console.warn('share file', name, e); }
    }
    return map;
  }

  function pgShare(p) {
    if (pvItemHidden(p) || pvItemHidden(p, 'body')) return toast('That is hidden while Private is on.', undefined, { safe: true });
    const { box } = shWindow('Share this page', 'pf-win pf-share'), over = box.closest('.overlay'), close = () => over.remove();
    const cv = el('canvas'); cv.width = 1200; cv.height = 630; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `Picture of ${p.title || 'the page'}`);
    const ready = pgCardDraw(cv, p), acts = el('div', 'share-actions'), kids = PG.withChildren(vPages(), p.id).size - 1;
    const tick = el('input'); tick.type = 'checkbox'; tick.id = 'pg-inside'; tick.checked = kids > 0;
    const lab = el('label', 'lock-tick'); lab.htmlFor = 'pg-inside'; lab.append(tick, document.createTextNode(` The Helium file also has the ${plural(kids, 'page')} inside this one`)); lab.hidden = !kids;
    const act = (id, label, cls, tip, fn) => { const b = el('button', `btn ${cls}`, label); b.type = 'button'; b.title = tip; b.dataset.pgshare = id; b.onclick = async () => { if (id !== 'text' && !api) return toast('This needs the desktop app.'); b.disabled = true; try { await ready; await fn(); } catch (e) { toast(`Could not share: ${e && e.message || e}`); } b.disabled = false; return undefined; }; acts.append(b); };
    act('img', 'Copy image', 'primary', '', async () => { await api.copyImage(cv.toDataURL('image/png')); toast('Image copied. Paste it into iMessage, Discord or any chat.'); });
    act('text', 'Copy text', '', 'As Markdown', async () => { const t = pgMd(p); if (api) await api.copyText(t); else await navigator.clipboard.writeText(t); toast('Copied as text. Paste it into any chat.'); });
    act('helium', 'Helium file…', '', 'A file a friend opens in Helium, with or without a password. It lands in the project they have open.', async () => { close(); shareAsFile('page', { ...p, title: p.title || 'Untitled page', inside: kids > 0 && tick.checked }); });
    act('web', 'Web page…', '', 'One file for any browser, pictures included', async () => { close(); await pgExportHtml(p); });
    act('pdf', 'Print or PDF…', '', '', async () => { close(); await pgPrint(p); });
    act('png', 'Save image', 'ghost', '', async () => { if (await api.saveFile({ name: `${pgFileName(p.title)}.png`, dataUrl: cv.toDataURL('image/png') })) toast('Image saved.'); });
    box.append(cv, lab, el('p', 'series-note', 'Paste the image or text into iMessage, Discord or any chat. A Helium file opens in a friend’s Helium with its pictures; a web page opens for anyone. The cards it is linked to stay here.'), acts);
  }

  // the picture: the cover above, icon, title and the first words below
  async function pgCardDraw(cv, p) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height, font = '"Segoe UI", system-ui, -apple-system, sans-serif', top = 250;
    c.fillStyle = '#171b27'; c.fillRect(0, 0, W, H);
    try {
      const i = new Image();
      if (p.banner && api) { const r = await fetch(api.docMediaUrl(p.banner)); if (!r.ok) throw new Error('missing'); i.src = await rDataUrl(await r.blob()); } else if (Painted.IDS.has(p.cover)) i.src = paintUrl(p.cover, p.id, ...COVER_PX); else { const svg = Paper.coverSvg(Paper.coverOf(p) || 'ink', p.id); i.src = `data:image/svg+xml,${encodeURIComponent(svg.replace('<svg ', '<svg width="1200" height="320" '))}`; }
      await i.decode();
      const k = Math.max(W / i.naturalWidth, top / i.naturalHeight), w = i.naturalWidth * k, h = i.naturalHeight * k;
      c.save(); c.beginPath(); c.rect(0, 0, W, top); c.clip(); c.drawImage(i, (W - w) / 2, (top - h) / 2, w, h); c.restore();
    } catch (e) { console.warn('page cover', e); }
    const wrap = (t, n) => { const out = []; let line = ''; for (const word of String(t).split(/\s+/)) { const next = line ? `${line} ${word}` : word; if (c.measureText(next).width <= W - 128 || !line) line = next; else { out.push(line); line = word; } } if (line) out.push(line); const cut = out.slice(0, n); if (out.length > n) cut[n - 1] = `${cut[n - 1].replace(/[\s.,;:]+$/, '')}…`; return cut; };
    c.font = '84px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; c.fillStyle = '#fff'; c.fillText(Paper.cleanIcon(p.icon) || DOC_ICON, 60, top + 34);
    let y = top + 62;
    const title = p.title || 'Untitled page', big = title.length > 34 ? 46 : 56;
    c.font = `700 ${big}px ${font}`; for (const l of wrap(title, 2)) { y += big + 8; c.fillText(l, 64, y); }
    const words = p.summary || pvPlain(p).replace(/\s+/g, ' ').trim();
    c.font = `400 27px ${font}`; c.fillStyle = 'rgba(255, 255, 255, .76)'; y += 12;
    if (words) for (const l of wrap(words.slice(0, 500), Math.max(1, Math.min(3, Math.floor((H - 92 - y) / 38))))) { y += 38; c.fillText(l, 64, y); }
    c.fillStyle = 'rgba(255, 255, 255, .6)'; c.font = `600 21px ${font}`;
    const mark = logo.complete && logo.naturalWidth; if (mark) c.drawImage(logo, 64, H - 66, 32, 32);
    c.fillText(['Helium Workspace', paperTime(PG.countWords(pvPlain(p)))].join('  ·  '), mark ? 108 : 64, H - 42);
  }

  // on paper: the words, black on white, with the pictures
  async function pgPrint(p) {
    const node = el('div', 'pg-print'), body = el('div', 'pg-body');
    body.innerHTML = sanitize(p.html, { pages: true });
    pgHydrate(body);
    const face = Paper.cleanIcon(p.icon);
    node.append(el('h1', null, `${face ? `${face} ` : ''}${p.title || 'Untitled page'}`), ...(p.summary ? [el('p', 'line', p.summary)] : []), body);
    document.body.append(node);
    await Promise.all([...node.querySelectorAll('img')].map((i) => { i.loading = 'eager'; return i.decode().catch(() => { /* a picture that is gone leaves its place empty */ }); }));
    printOnly(node, () => node.remove());
  }
  window.heliumDiagnostics.sharePack = (names) => pgPack(names);
