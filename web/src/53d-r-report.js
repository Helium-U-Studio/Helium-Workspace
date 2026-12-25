  // ---------- R (3.6): reports ----------
  // An R Markdown file (rtalk.js takes it apart) run from top to bottom in an empty workspace, and
  // shown as a page: text, code, answers, tables and plots. It can become a document in the Library,
  // a web page, or a PDF through the print window. Your own variables are set aside for that time
  // and come back, also when it fails.
  const R_FIG_DPI = 96;
  async function rReport(t) {
    if (rb.report) return toast('A report is being made already.');
    if (rx.state === 'busy' || rx.queue.length) return toast('R is busy. Try again when it has finished.');
    if (!await rStart(true)) return toast(rx.why || 'R did not start.');
    const file = t.path.split('/').pop(), doc = RTalk.report(t.model.getValue()), parts = [], title = doc.title || file.replace(/\.rmd$/i, '');
    rb.report = true; rSay('note', `Making the report “${title}”…`);
    let ok = true, figs = 0;
    try {
      rCall('.hw$aside(TRUE)');
      for (const p of doc.parts) {
        if (p.md != null) { parts.push(await rReportText(p.md)); continue; }
        const o = p.opts, got = [];
        if (!o.eval) { if (o.echo && o.include && p.code.trim()) parts.push(rReportCode(p.code)); continue; }
        rCall(`.hw$size(${Math.round(Math.min(20, Math.max(1, o['fig.width'])) * R_FIG_DPI)}, ${Math.round(Math.min(20, Math.max(1, o['fig.height'])) * R_FIG_DPI)}, 2)`);
        const good = !p.code.trim() || await rRun(p.code, { first: p.line, file, sink: (m) => got.push(m), quiet: true });
        if (o.include) { const h = rReportChunk(got, o); figs += h.figs; parts.push(h.html); }
        const err = got.find((m) => m.t === 'err');
        if (!good && !(o.error && err)) { ok = false; parts.push(`<p><b>The report stops here${err && err.line ? `, at line ${err.line}` : ''}: ${escH(err ? err.m : 'R was stopped.')}</b></p>`); rSay('err', `The report stopped${err && err.line ? ` at line ${err.line}` : ''}: ${err ? err.m : 'R was stopped.'}`); break; }
      }
    } finally {
      rb.report = false;
      if (rAlive()) { rCall('.hw$aside(FALSE)'); rCall(`.hw$size(${rx.size[0]}, ${rx.size[1]}, ${R_SCALE})`); rRefresh(); }
    }
    const by = [doc.author, doc.date === 'today' ? new Date().toLocaleDateString('en-GB') : doc.date].filter(Boolean).map(escH).join(', ');
    const html = sanitize(`${by ? `<p>${by}</p>` : ''}${parts.join('')}`), name = `Report: ${title}`;
    let i = rb.tabs.findIndex((x) => x.kind === 'report' && x.from === t.path); if (i < 0) { if (rb.tabs.length >= R_TABS_MAX) { const old = rb.tabs.findIndex((x) => x.kind !== 'script'); if (old >= 0) rClose(old, true); } rb.tabs.push({ kind: 'report', from: t.path }); i = rb.tabs.length - 1; }
    Object.assign(rb.tabs[i], { name, title, html, node: rReportPage(title, html) });
    if (ok) rSay('note', `The report is ready${figs ? `, with ${figs} ${figs === 1 ? 'plot' : 'plots'}` : ''}.`);
    if (rb.shown) rShow(i);
    return ok;
  }
  // text with `r …` worked out in its place
  async function rReportText(md) {
    const { text, codes } = RTalk.inline(md), said = [];
    for (const c of codes) { const m = await rAsk((n) => `.hw$inline(${RTalk.quote(c)}, ${n})`); said.push(m ? m.s : '[R has ended]'); }
    return mdToHtml(text).split('\u0002').map((x, i) => (i % 2 ? escH(said[Number(x)] || '') : x)).join(''); // every second piece is a number
  }
  const rReportCode = (code) => `<pre data-lang="r">${escH(code.replace(/^\n+|\s+$/g, ''))}</pre>`;
  function rReportChunk(got, o) {
    const out = [], plots = new Map(); let text = '', code = [];
    const flushText = () => { const t = text.replace(/\s+$/, ''); if (t && o.results !== 'hide') out.push(o.results === 'asis' ? mdToHtml(t) : `<pre>${escH(t)}</pre>`); text = ''; }, flushCode = () => { if (code.length && o.echo) out.push(rReportCode(code.join('\n'))); code = []; };
    for (const m of got) {
      if (m.t === 'src') { flushText(); code.push(...m.code); continue; }
      if (m.t === 'text') { flushCode(); text += m.m; continue; }
      flushText(); flushCode();
      if (m.t === 'warn' && o.warning) out.push(`<pre>Warning${m.call ? ` in ${escH(m.call)}` : ''}: ${escH(m.m)}</pre>`);
      else if (m.t === 'msg' && o.message) out.push(`<pre>${escH(m.m)}</pre>`);
      else if (m.t === 'err' && o.error) out.push(`<pre>Error: ${escH(m.m)}</pre>`);
      else if (m.t === 'rtable' && o.results !== 'hide') { const row = (cells, tag) => `<tr>${cells.map((c) => `<${tag}>${escH(String(c))}</${tag}>`).join('')}</tr>`, rn = m.rn; out.push(`<table><tbody>${row([...(rn ? [''] : []), ...m.head], 'th')}${m.data[0].map((_, r) => row([...(rn ? [rn[r]] : []), ...m.data.map((c) => c[r])], 'td')).join('')}</tbody></table>${m.rows > m.data[0].length ? `<p>The first ${m.data[0].length} of ${m.rows} rows.</p>` : ''}`); } else if (m.t === 'plot') { // drawn in steps (plot, then lines): the last picture, in the place of the first
        const bin = []; for (let i = 0; i < m.bytes.length; i += 8192) bin.push(String.fromCharCode(...m.bytes.subarray(i, i + 8192)));
        const h = `<p><img src="data:image/png;base64,${btoa(bin.join(''))}"></p>${o['fig.cap'] ? `<p><i>${escH(o['fig.cap'])}</i></p>` : ''}`;
        if (plots.has(m.id)) out[plots.get(m.id)] = h; else { plots.set(m.id, out.length); out.push(h); }
      }
    }
    flushCode(); flushText();
    return { html: out.join(''), figs: plots.size };
  }
  function rReportPage(title, html) {
    const node = el('div', 'rb-report'), bar = el('div', 'rb-tbar'), page = el('article', 'lib-page rb-page'), file = title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Report';
    page.innerHTML = `<h1>${escH(title)}</h1>${html}`; // html has been through sanitize
    bar.append(rBtn('btn primary', 'Save as a document', 'In the Library, where you can change it', () => { if (html.length > DOC_MAX_CHARS) return toast('This report is too large for a document (over 4 MB). Save it as a web page.'); return newDocument({ title, html }); }),
      rBtn('btn ghost', 'Save as a web page…', 'One .html file, plots included', () => exportText(`${file}.html`, () => `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>${escH(title)}</title>\n<style>${R_PAGE_CSS}</style></head>\n<body>${page.innerHTML}</body></html>\n`)),
      rBtn('btn ghost', 'Print or PDF…', 'Choose “Save as PDF” in the print window', () => printOnly(page)));
    node.append(bar, page); return node;
  }
  /** Prints one element and nothing else of the page; done() afterwards. */
  function printOnly(node, done) {
    const way = []; for (let n = node; n && n !== document.documentElement; n = n.parentElement) { n.classList.add('print-way'); way.push(n); }
    node.classList.add('print-this'); document.documentElement.classList.add('printing'); document.body.classList.add('printing-report');
    try { window.print(); } finally { setTimeout(() => { document.documentElement.classList.remove('printing'); document.body.classList.remove('printing-report'); node.classList.remove('print-this'); for (const n of way) n.classList.remove('print-way'); if (done) done(); }, 500); }
  }
  const R_PAGE_CSS = 'body{max-width:820px;margin:40px auto;padding:0 18px;font:16px/1.6 system-ui,sans-serif;color:#1c1f26}pre{background:#f4f5f8;border-radius:8px;padding:10px 12px;overflow:auto;font:13.5px/1.45 ui-monospace,Consolas,monospace}img{max-width:100%}table{border-collapse:collapse;margin:12px 0}th,td{border:1px solid #d5d8e0;padding:4px 10px;text-align:left}th{background:#f4f5f8}';
  window.heliumDiagnostics.r = () => ({ state: rx.state, why: rx.why, kind: rKind(), version: rx.info && rx.info.version, vars: rx.vars.map((v) => v.n), plots: rx.plots.length, plotAt: rx.plotAt, queue: rx.queue.length, files: rx.files.map((f) => f.n), frames: document.querySelectorAll('.r-frame').length, tabs: rb.tabs.map((t) => t.path || `${t.kind}:${t.name}`), help: rb.help && { t: rb.help.t, topic: rb.help.topic }, pkgs: rx.pkgs, asks: rx.asks.size, runs: rx.runs.size });
  window.heliumDiagnostics.rRun = (code) => rConsoleRun(code);
