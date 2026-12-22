  // ---------- Sequence ID: the BLAST result in four views (3.0.1 test 4) ----------
  // Descriptions, Graphic summary, Alignments and Taxonomy, as NCBI's own result page has them.
  // The numbers come from the saved result (r.result: hit places, scores, lengths); the alignment
  // text from seqid.rs's cache, fetched a hit at a time and kept here for the session (capped).
  // Nothing here goes to NCBI except the accession links, which open NCBI in your browser.
  const SEQ_VIEWS = [['desc', 'Descriptions'], ['graphic', 'Graphic summary'], ['align', 'Alignments'], ['tax', 'Taxonomy']];
  const SEQ_ALIGN_PAGE = 10; // hits shown at a time in Alignments
  const SEQ_ALIGN_CACHE_MAX = 200; // hits' alignments kept in memory this session
  const SEQ_ALIGN_WIDTH = 60; // letters per row, as NCBI shows them
  const SEQ_ACCESSION_RE = /^[A-Z]{1,6}_?[0-9]{1,12}(\.[0-9]{1,4})?$/;
  const seqAlign = new Map(); // `${rid}#${hit}` -> the hit's HSP alignments (or null: not kept)
  Object.assign(seqUI, { view: 'desc', taxView: 'lineage', alignShown: SEQ_ALIGN_PAGE, alignFocus: -1, taxFilter: null });

  const seqFixed = (n, d = 0) => (Number.isFinite(Number(n)) ? Number(n).toFixed(d) : '');
  const seqEvalue = (v) => { const n = Number(v); return !n ? '0.0' : n < 1e-3 || n >= 1e4 ? n.toExponential(0).replace('e', 'e') : String(Number(n.toPrecision(2))); };
  function seqAccessionLink(acc) {
    if (!SEQ_ACCESSION_RE.test(String(acc || ''))) return el('span', null, String(acc || ''));
    const b = el('button', 'link seq-acc', acc);
    b.type = 'button';
    b.title = `Open ${acc} at NCBI in your browser (needs internet)`;
    b.onclick = (e) => { e.stopPropagation(); if (api) api.openExternal(`https://www.ncbi.nlm.nih.gov/nuccore/${acc}`).catch(() => toast('Could not open the browser.')); };
    return b;
  }
  function seqShowHit(i) { seqUI.view = 'align'; seqUI.alignFocus = i; seqUI.alignShown = Math.max(seqUI.alignShown, i + 1); renderSeqPage(); }

  function seqBlastViews(r, res) {
    const box = el('details', 'seq-hits');
    box.open = !r.lca || seqUI.view !== 'desc';
    box.append(el('summary', null, `BLAST result (${res.hits.length} hit${res.hits.length === 1 ? '' : 's'})`));
    const tabs = el('div', 'seq-views');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'BLAST result views');
    for (const [v, label] of SEQ_VIEWS) {
      const b = el('button', 'seq-view' + (seqUI.view === v ? ' active' : ''), label);
      b.type = 'button'; b.dataset.seqView = v;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(seqUI.view === v));
      b.onclick = () => { seqUI.view = v; if (v !== 'desc') seqUI.taxFilter = null; renderSeqPage(); };
      tabs.append(b);
    }
    tabs.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const i = SEQ_VIEWS.findIndex(([v]) => v === seqUI.view);
      seqUI.view = SEQ_VIEWS[(i + (e.key === 'ArrowRight' ? 1 : SEQ_VIEWS.length - 1)) % SEQ_VIEWS.length][0];
      renderSeqPage();
      const again = $(`.seq-view[data-seq-view="${seqUI.view}"]`); if (again) again.focus();
    });
    box.append(tabs);
    const body = el('div', 'seq-view-body');
    body.setAttribute('role', 'tabpanel');
    // a result saved before 3.0.1 test 4 has no HSP places, lengths or total scores
    const old = res.hits.length && !Array.isArray(res.hits[0].hsps);
    if (seqUI.view === 'graphic') body.append(old ? seqOldNote() : seqGraphic(res));
    else if (seqUI.view === 'align') body.append(seqAlignments(r, res));
    else if (seqUI.view === 'tax') body.append(seqTaxonomyView(res));
    else body.append(seqDescriptions(r, res));
    box.append(body);
    return box;
  }
  const seqOldNote = () => el('p', 'set-hint', 'This search was run before Helium kept each alignment’s place. Run it again to see this view.');

  // ---- Descriptions: NCBI's columns ----
  function seqDescriptions(r, res) {
    const out = el('div');
    const bar = el('div', 'lib-bar');
    const csv = el('button', 'btn ghost', 'Export CSV');
    csv.id = 'seq-csv';
    csv.onclick = async () => { try { if (await api.saveFile({ name: `${r.name.replace(/[\\/:*?"<>|]+/g, ' ')} BLAST hits.csv`, text: SeqId.hitsCsv(res.hits) })) toast('Saved.'); } catch (e) { toast('Could not save: ' + (e && e.message || e)); } };
    bar.append(csv);
    let rows = res.hits.map((h, i) => ({ h, i }));
    if (seqUI.taxFilter) {
      const f = seqUI.taxFilter;
      rows = rows.filter((x) => f.hits.includes(x.i));
      const all = el('button', 'btn ghost', 'Show all hits');
      all.onclick = () => { seqUI.taxFilter = null; renderSeqPage(); };
      bar.append(el('span', 'set-hint', `Only the ${rows.length} hit${rows.length === 1 ? '' : 's'} for ${f.name}`), all);
    }
    out.append(bar);
    const t = el('table', 'seq-table seq-desc');
    const cols = [
      ['title', 'Description', (h) => h.title], ['sciname', 'Scientific name', (h) => h.sciname || ''],
      ['bits', 'Max score', (h) => seqFixed(h.bits)], ['totalBits', 'Total score', (h) => (h.totalBits != null ? seqFixed(h.totalBits) : '')],
      ['coverAll', 'Query cover', (h) => `${seqFixed(h.coverAll != null ? h.coverAll : h.cover)}%`], ['evalue', 'E value', (h) => seqEvalue(h.evalue)],
      ['identity', 'Per. ident', (h) => `${seqFixed(h.identity, 2)}%`], ['hitLen', 'Acc. len', (h) => (h.hitLen ? String(h.hitLen) : '')],
    ];
    const head = el('tr');
    for (const [k, l] of [...cols, ['accession', 'Accession']]) {
      const th = el('th');
      const b = el('button', 'link', l + (seqUI.sort === k ? ' ▾' : ''));
      b.onclick = () => { seqUI.sort = k; renderSeqPage(); };
      th.append(b); head.append(th);
    }
    t.append(head);
    const val = (h, k) => (k === 'coverAll' ? (h.coverAll != null ? h.coverAll : h.cover) : h[k]);
    const text = (k) => ['title', 'sciname', 'accession'].includes(k);
    rows.sort((a, b) => (text(seqUI.sort) ? String(a.h[seqUI.sort] || '').localeCompare(String(b.h[seqUI.sort] || '')) : seqUI.sort === 'evalue' ? a.h.evalue - b.h.evalue : (Number(val(b.h, seqUI.sort)) || 0) - (Number(val(a.h, seqUI.sort)) || 0)));
    for (const { h, i } of rows) {
      const tr = el('tr', 'seq-hit-row');
      tr.tabIndex = 0;
      tr.title = 'Show this hit’s alignments';
      tr.onclick = () => seqShowHit(i);
      tr.onkeydown = (e) => { if (e.key === 'Enter') seqShowHit(i); };
      for (const [, , f] of cols) tr.append(el('td', null, f(h)));
      const acc = el('td'); acc.append(seqAccessionLink(h.accession)); tr.append(acc);
      t.append(tr);
    }
    out.append(t);
    return out;
  }

  // ---- Graphic summary: each hit's HSPs along the query, coloured by score ----
  function seqGraphic(res) {
    const out = el('div', 'seq-graphic');
    const legend = el('div', 'seq-legend');
    legend.append(el('span', 'set-hint', 'Alignment scores:'));
    for (const [, label, colour] of SeqId.SCORE_BINS) {
      const k = el('span', 'seq-key'); const sw = el('i'); sw.style.background = colour; k.append(sw, document.createTextNode(label)); legend.append(k);
    }
    const nHsp = res.hits.reduce((n, h) => n + (h.hsps || []).length, 0);
    out.append(el('h4', null, `Distribution of the top ${nHsp} alignments on ${res.hits.length} subject sequence${res.hits.length === 1 ? '' : 's'}`), legend);
    const W = 640, L = 8, R = 8, ROW = 8, TOP = 34, qlen = Math.max(1, Number(res.queryLen) || 1);
    const x = (p) => L + ((Math.min(qlen, Math.max(1, p)) - 1) / Math.max(1, qlen - 1)) * (W - L - R);
    const H = TOP + res.hits.length * ROW + 6;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'seq-graphic-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Where the ${res.hits.length} hits align along the ${qlen}-base query. The Descriptions view has the same in words.`);
    const add = (name, attrs, text) => { const n = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); if (text != null) n.textContent = text; svg.append(n); return n; };
    add('rect', { x: L, y: 4, width: W - L - R, height: 10, rx: 2, class: 'seq-q-bar' });
    add('text', { x: W / 2, y: 12, 'text-anchor': 'middle', class: 'seq-q-label' }, 'Query');
    // ticks at round steps: about five along the query
    const raw = qlen / 5, mag = 10 ** Math.floor(Math.log10(Math.max(1, raw)));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) || mag * 10;
    for (let p = 1; p <= qlen; p = p === 1 ? step : p + step) {
      add('line', { x1: x(p), x2: x(p), y1: 15, y2: 20, class: 'seq-tick' });
      // the last label ends at the bar's end rather than running past it
      add('text', { x: x(p), y: 29, 'text-anchor': x(p) > W - R - 20 ? 'end' : p === 1 ? 'start' : 'middle', class: 'seq-tick-label' }, String(p));
    }
    res.hits.forEach((h, i) => {
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'seq-hit-g');
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', `${h.title}: max score ${seqFixed(h.bits)}. Show its alignments.`);
      const tip = document.createElementNS(NS, 'title');
      tip.textContent = `${h.title} (${h.accession}) · max score ${seqFixed(h.bits)}, E value ${seqEvalue(h.evalue)}, ${seqFixed(h.identity, 2)}% identity`;
      g.append(tip);
      for (const s of h.hsps || []) {
        const a = Math.min(s.qf, s.qt), b = Math.max(s.qf, s.qt);
        const rect = document.createElementNS(NS, 'rect');
        const at = { x: x(a), y: TOP + i * ROW, width: Math.max(1.5, x(b) - x(a)), height: ROW - 3, fill: SeqId.SCORE_BINS[Math.max(0, SeqId.scoreBin(s.bits))][2] };
        for (const [k, v] of Object.entries(at)) rect.setAttribute(k, String(v));
        g.append(rect);
      }
      g.addEventListener('click', () => seqShowHit(i));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); seqShowHit(i); } });
      svg.append(g);
    });
    out.append(svg, el('p', 'set-hint', 'Hover a line for its hit; click it (or Enter) for the alignments. Lines on one row are separate alignments with the same subject.'));
    return out;
  }

  // ---- Alignments: query, midline and subject, sixty to a row ----
  function seqAlignments(r, res) {
    const out = el('div', 'seq-aligns');
    if (!r.rid) { out.append(el('p', 'set-hint', 'This result has no search id to fetch alignments with.')); return out; }
    const shown = res.hits.slice(0, Math.min(res.hits.length, seqUI.alignShown));
    shown.forEach((h, i) => {
      const card = el('section', 'seq-align');
      card.id = `seq-align-${i}`;
      const head = el('div', 'seq-align-head');
      const acc = seqAccessionLink(h.accession);
      head.append(el('b', null, h.title), el('div', 'set-hint', `${h.sciname || ''}${h.hitLen ? ` · Length ${h.hitLen}` : ''}${h.hsps ? ` · ${h.hsps.length} match${h.hsps.length === 1 ? '' : 'es'}` : ''} · `), acc);
      card.append(head);
      const body = el('div', 'seq-align-body');
      card.append(body);
      out.append(card);
      const key = `${r.rid}#${i}`;
      const draw = (list) => {
        body.replaceChildren();
        if (!Array.isArray(list) || !list.length) {
          body.append(el('p', 'set-hint', list === null ? 'The alignments of this search are not kept (searches from before 3.0.1 test 4, or older than the last 40). Run the search again to see them.' : 'No alignments came back for this hit.'));
          return;
        }
        list.forEach((a, k) => body.append(seqHspBlock(a, k)));
      };
      if (seqAlign.has(key)) draw(seqAlign.get(key));
      else {
        body.append(el('p', 'set-hint', 'Loading the alignment…'));
        api.seqAlignments(r.rid, i).then((list) => {
          seqAlign.set(key, list);
          while (seqAlign.size > SEQ_ALIGN_CACHE_MAX) seqAlign.delete(seqAlign.keys().next().value);
          if (body.isConnected) draw(list);
        }, (e) => { if (body.isConnected) body.replaceChildren(el('p', 'set-hint bad', 'Could not read the alignment: ' + (e && e.message || e))); });
      }
    });
    if (res.hits.length > shown.length) {
      const more = el('button', 'btn ghost', `Show ${Math.min(SEQ_ALIGN_PAGE, res.hits.length - shown.length)} more`);
      more.onclick = () => { seqUI.alignShown += SEQ_ALIGN_PAGE; renderSeqPage(); };
      out.append(more);
    }
    if (seqUI.alignFocus >= 0) {
      const at = seqUI.alignFocus;
      seqUI.alignFocus = -1;
      requestAnimationFrame(() => { const n = document.getElementById(`seq-align-${at}`); if (n) { n.scrollIntoView({ block: 'start' }); n.classList.add('seq-flash'); } });
    }
    return out;
  }
  function seqHspBlock(a, k) {
    const box = el('div', 'seq-hsp');
    const pctOf = (n) => (a.alignLen ? Math.round((n / a.alignLen) * 100) : 0);
    box.append(el('div', 'seq-hsp-head', `Range ${k + 1}: ${a.hf} to ${a.ht}`));
    box.append(el('div', 'seq-hsp-stats',
      `Score ${seqFixed(a.bits, 1)} bits (${seqFixed(a.score)}) · Expect ${seqEvalue(a.evalue)} · Identities ${a.identity}/${a.alignLen} (${pctOf(a.identity)}%) · Gaps ${a.gaps || 0}/${a.alignLen} (${pctOf(a.gaps || 0)}%) · Strand ${a.qs}/${a.hs}`));
    const rows = SeqId.alignBlocks(a, SEQ_ALIGN_WIDTH);
    const w = String(Math.max(...rows.flatMap((x) => [x.qFrom, x.qTo, x.hFrom, x.hTo]))).length;
    const pad = (n) => String(n).padEnd(w, ' ');
    const pre = el('pre', 'seq-pre');
    pre.textContent = rows.map((x) => `Query  ${pad(x.qFrom)}  ${x.qText}  ${x.qTo}\n       ${' '.repeat(w)}  ${x.mid}\nSbjct  ${pad(x.hFrom)}  ${x.hText}  ${x.hTo}`).join('\n\n');
    box.append(pre);
    if (a.cut) box.append(el('p', 'set-hint', 'This alignment is very long; only its first part is kept.'));
    return box;
  }

  // ---- Taxonomy: a lineage tree of the hits, and the hits by organism ----
  function seqTaxonomyView(res) {
    const out = el('div', 'seq-tax');
    const bar = el('div', 'seq-views seq-subviews');
    for (const [v, label] of [['lineage', 'Lineage'], ['organism', 'Organism']]) {
      const b = el('button', 'seq-view' + (seqUI.taxView === v ? ' active' : ''), label);
      b.type = 'button'; b.dataset.taxView = v;
      b.onclick = () => { seqUI.taxView = v; renderSeqPage(); };
      bar.append(b);
    }
    out.append(bar);
    const rep = SeqId.taxonomyReport(res.hits, res.lineages);
    const noLineage = !Object.keys(res.lineages || {}).length;
    if (noLineage) out.append(el('p', 'set-hint', 'NCBI’s taxonomy was not reached for this search, so the hits are placed by their names alone.'));
    const t = el('table', 'seq-table seq-tax-table');
    const showHits = (name, hits) => { seqUI.taxFilter = { name, hits }; seqUI.view = 'desc'; renderSeqPage(); };
    const hitsCell = (name, hits, count) => {
      const td = el('td');
      const b = el('button', 'link', String(count));
      b.title = `Show the hits for ${name}`;
      b.onclick = () => showHits(name, hits);
      td.append(b);
      return td;
    };
    if (seqUI.taxView === 'organism') {
      t.append(seqRow('th', ['Organism', 'Score', 'Hits']));
      for (const o of rep.organisms) { const tr = seqRow('td', [o.name, seqFixed(o.score)]); tr.append(hitsCell(o.name, o.hits, o.hits.length)); t.append(tr); }
    } else {
      t.append(seqRow('th', ['Organism', 'Rank', 'Score', 'Hits']));
      rep.lineage.forEach((row) => {
        const tr = el('tr');
        const name = el('td', 'seq-tax-name');
        name.style.paddingLeft = `${6 + row.depth * 14}px`;
        name.textContent = row.name;
        tr.append(name, el('td', 'set-hint', row.rank === 'no rank' ? '' : row.rank), el('td', null, row.score != null ? seqFixed(row.score) : ''), hitsCell(row.name, row.hits, row.count));
        t.append(tr);
      });
    }
    out.append(t);
    return out;
  }
  function seqRow(cell, values) { const tr = el('tr'); for (const v of values) tr.append(el(cell, null, v)); return tr; }
