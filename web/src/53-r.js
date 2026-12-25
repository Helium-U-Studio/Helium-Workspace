  // ---------- R (3.6): running it ----------
  // Two kinds of R behind one set of functions. The built-in one (webR) lives in a sealed frame with
  // its own address (src-tauri/r/frame.js, rbox.rs); the one on this computer is a program Rust starts
  // after asking (rproc.rs). Both hold the same helper (src-tauri/r/helium.R), are given calls to it
  // as lines, and answer with text and messages, which rtalk.js takes apart.
  //
  // Ownership: `rx` is the one R there is. It lives until Helium closes, `rEnd` or a change of kind,
  // also while you are elsewhere in the app. `rx.turn` goes up with every start, and whatever an R
  // before that still sends is dropped. Plots are blob: URLs, let go when they leave the list.
  const R_URL = (path) => (api && api.platform === 'win32' ? `http://heliumr.localhost${path}` : `heliumr://localhost${path}`);
  const R_PLOTS_MAX = 40, R_START_MS = 60000, R_LISTEN_MS = 3000, R_SCALE = 2;
  const rx = { state: 'off', why: '', turn: 0, id: 0, frame: null, reader: new RTalk.Reader(), info: null, run: 0, runs: new Map(), queue: [], asks: new Map(), ask: 0, plots: [], plotAt: -1, vars: [], many: 0, keep: null, pkgs: [], kept: null, size: [640, 460], seen: new Map(), files: [], pcStatus: null, waiting: null, off: null };
  const rKind = () => (state.settings.rKind === 'pc' ? 'pc' : 'box');
  const rOnlineOk = () => !!state.settings.rOnline;
  const rMounts = () => (Array.isArray(state.settings.rPackages) ? state.settings.rPackages : []).filter((n) => /^[A-Za-z][\w.]*_[\w.-]+$/.test(n)).slice(0, 400);
  const rAlive = () => rx.state === 'ready' || rx.state === 'busy';

  function rSet(st, why = '') { rx.state = st; rx.why = why; rPaintState(); }

  /** Starts R (or gives the start that is under way). keep: with the variables of the last one. */
  function rStart(keep = false) {
    if (rx.waiting) return rx.waiting;
    if (rAlive()) return Promise.resolve(true);
    const turn = ++rx.turn;
    rx.reader = new RTalk.Reader(); rx.info = null; rx.asks.clear(); rx.runs.clear();
    rSet('starting');
    rx.waiting = (async () => {
      try {
        if (rKind() === 'pc') await rStartPc(keep, turn); else await rStartBox(keep, turn);
        if (turn !== rx.turn) return false;
        rCall(`.hw$size(${rx.size[0]}, ${rx.size[1]}, ${R_SCALE})`);
        rSet('ready'); rRefresh();
        return true;
      } catch (e) {
        if (turn === rx.turn) { rStopNow(); rSet('failed', String(e && e.message || e)); }
        return false;
      } finally { if (turn === rx.turn) { rx.waiting = null; rNext(); } }
    })();
    return rx.waiting;
  }
  // resolves with the helper's greeting, or fails with what R said instead
  function rGreeting(turn, fail) {
    return new Promise((ok, bad) => {
      const t = setTimeout(() => bad(new Error('R did not answer within a minute.')), R_START_MS);
      rx.off = (why) => { clearTimeout(t); bad(new Error(why)); };
      rx.onReady = () => { clearTimeout(t); rx.off = null; rx.onReady = null; ok(); };
      if (fail) fail(rx.off);
    });
  }
  async function rStartBox(keep, turn) {
    if (!api) throw new Error('This needs the desktop app.');
    await api.rOnline(rOnlineOk());
    const files = await rFilesRead();
    if (!rx.frame) {
      const f = el('iframe', 'r-frame'); f.title = 'R'; f.setAttribute('sandbox', 'allow-scripts allow-same-origin'); /* its own origin, and no way to the window it is in */ f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      const here = new Promise((ok, bad) => { rx.onHere = ok; setTimeout(() => bad(new Error('The built-in R could not be loaded.')), 15000); });
      f.src = R_URL('/app/frame.html'); document.body.append(f); rx.frame = f;
      await here;
    }
    if (turn !== rx.turn) return;
    const greeted = rGreeting(turn);
    rx.box = Math.max(Date.now(), (rx.box || 0) + 1); // the worker's number, also across a page that loads again
    rFrame({ k: 'start', n: rx.box, mounts: rMounts(), keep: keep ? rx.keep : null, pkgs: keep ? rx.pkgs : [] });
    await Promise.all([greeted, new Promise((ok, bad) => { rx.onState = (m) => { if (m.state === 'ready') ok(); else if (m.state === 'failed') bad(new Error(m.why)); }; })]);
    if (files.length) rFrame({ k: 'put', files: files.map((f) => ({ path: `${rx.info.wd}/${f.n}`, bytes: f.bytes })) });
  }
  async function rStartPc(keep, turn) {
    if (!api) throw new Error('This needs the desktop app.');
    const greeted = rGreeting(turn);
    greeted.catch(() => { /* said by whoever waits for it below */ });
    const s = await api.rStart(keep);
    if (s.refused) { rx.off = rx.onReady = null; throw new Error('R on this PC was not allowed to run. Press Start to be asked again, or use the built-in R.'); }
    if (turn !== rx.turn) return;
    rx.id = s.id; for (const t of rx.early || []) if (t.id === s.id) rHear(t.text); rx.early = [];
    await greeted;
    api.rStatus().then((x) => { rx.pcStatus = x; rPaintFiles(); }).catch(() => { /* the menu shows what it knew */ });
    if (s.kept || (keep && rx.pkgs.length)) rCall(`.hw$restore(${RTalk.quote(s.kept || '')}, ${rVector(keep ? rx.pkgs : [])})`);
  }
  const rVector = (list) => `c(${list.map((x) => RTalk.quote(x)).join(', ')})`;
  const rFrame = (m) => { if (rx.frame && rx.frame.contentWindow) rx.frame.contentWindow.postMessage(m, new URL(R_URL('/')).origin === 'null' ? '*' : new URL(R_URL('/')).origin); };

  /** Ends R at once. Its variables stay in `rx.keep` (or with Rust) for a start with keep. */
  function rStopNow() {
    rx.turn++; rx.waiting = null; rx.onReady = null; if (rx.off) { const f = rx.off; rx.off = null; f('R was stopped.'); }
    if (rx.frame) { rFrame({ k: 'end' }); if (rx.box) api.rBoxStop(rx.box, true); }
    if (rx.id && api) { api.rStop(rx.id).catch(() => { /* it had ended by itself */ }); rx.id = 0; }
    for (const a of rx.asks.values()) a(null); rx.asks.clear();
    for (const r of rx.runs.values()) r.end(false); rx.runs.clear();
    rx.info = null;
  }
  /** Stop: ends what runs and brings R back with the variables from before it. */
  async function rStop() {
    if (rx.state !== 'busy' && rx.state !== 'starting') return;
    const had = rx.kept; rx.queue = [];
    if (rKind() === 'box' && rx.state === 'busy') { // R is asked first, as by Ctrl+C: nothing is lost. A restart is for one that does not listen
      const turn = rx.turn; api.rBoxStop(rx.box, false);
      for (let i = 0; i < R_LISTEN_MS / 50 && turn === rx.turn && rx.state === 'busy'; i++) await new Promise((ok) => { setTimeout(ok, 50); });
      if (turn !== rx.turn || rx.state !== 'busy') { rSay('note', 'Stopped.'); return; }
    }
    // the program is asked to stop inside rStart(true) itself: Rust keeps its variables only then
    if (rKind() === 'pc') { rx.turn++; rx.waiting = null; for (const r of rx.runs.values()) r.end(false); rx.runs.clear(); rx.asks.clear(); rx.id = 0; rx.state = 'off'; } else rStopNow();
    rSay('note', 'Stopped.');
    if (await rStart(true)) rSay('note', had && had.ok === false ? `R has started again. Your variables were too large to keep (${rSize(had.size)}).` : had && had.n ? 'R has started again, with the variables from before that run.' : 'R has started again.');
  }
  /** A clean R: no variables, no packages switched on. */
  async function rRestart() { rx.queue = []; rx.keep = null; rx.pkgs = []; rx.kept = null; rStopNow(); rSet('off'); rx.vars = []; rPaintVars(); rSay('note', 'R has started again, empty.'); return rStart(); }
  function rEnd() { rx.queue = []; rStopNow(); if (rx.frame) { rx.frame.remove(); rx.frame = null; } rSet('off'); }

  // one call to the helper; it does not wait
  function rCall(line) {
    if (rKind() === 'pc') { const id = rx.id; if (id) api.rSend(id, line).catch((e) => { if (id === rx.id) rGone(String(e && e.message || e)); }); } else rFrame({ k: 'call', line });
  }
  /** Asks the helper something and resolves with its answer, or null when R ends first. line(n): the call, with the number of the question */
  function rAsk(line) { if (!rAlive()) return Promise.resolve(null); const n = ++rx.ask; return new Promise((ok) => { rx.asks.set(n, ok); rCall(line(n)); }); }
  function rGone(why) { if (!rAlive() && rx.state !== 'starting') return; const f = rx.off; rStopNow(); rx.queue = []; if (!f) { rSet('failed', why); rSay('err', why); } }

  /**
   * Runs code. opts: first (the line it starts on), file (its name in messages), echo, sink (hears
   * everything instead of the console; reports use it). Resolves true when it ran to the end.
   */
  function rRun(code, opts = {}) { return new Promise((ok) => { rx.queue.push({ code, opts, ok }); rNext(); }); }
  async function rNext() {
    if (rx.waiting || rx.state === 'busy' || !rx.queue.length) return;
    if (rx.state !== 'ready') { if (!await rStart(true)) { for (const q of rx.queue.splice(0)) q.ok(false); rSay('err', rx.why); } return; }
    const { code, opts, ok } = rx.queue.shift(), id = ++rx.run;
    rSet('busy');
    rx.runs.set(id, { ...opts, end: (r) => ok(r) });
    try { await rGiveSheets(code); } catch (e) { rSay('err', `A sheet could not be handed to R: ${e && e.message || e}`); }
    rCall(`.hw$run(${RTalk.quote(code)}, ${id}, ${opts.first || 1}, ${opts.echo === false ? 'FALSE' : 'TRUE'}, ${RTalk.quote(opts.file || 'console')})`);
  }
  // the sheets that code reads, as they are now
  async function rGiveSheets(code) {
    for (const name of RTalk.sheetsIn(code)) {
      const s = vSheets().find((x) => x.name === name) || vSheets().find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (!s) continue; // R says that there is none
      const text = RTalk.csv(rSheetRows(s)), file = RTalk.sheetFile(name);
      if (rKind() === 'pc') await api.rSheet(rx.id, file, text); else rFrame({ k: 'put', files: [{ path: `${rx.info.sheets}/${file}`, bytes: new TextEncoder().encode(text) }] });
    }
  }
  // what the cells show, without the empty rows and columns around them
  function rSheetRows(s) {
    const values = Sheet.evaluate(s.cells), size = Sheet.used(s.cells), exact = (v) => (typeof v === 'number' ? String(v) : Sheet.show(v)); // the whole number, not the few digits a cell shows
    const rows = Array.from({ length: size.rows }, (_, r) => Array.from({ length: size.cols }, (_, c) => exact(values[Sheet.refName(c, r)])));
    const full = (r) => r.some((v) => String(v).trim() !== '');
    while (rows.length && !full(rows[rows.length - 1])) rows.pop();
    while (rows.length && !full(rows[0])) rows.shift();
    const wide = Math.max(0, ...rows.map((r) => { let n = r.length; while (n && String(r[n - 1]).trim() === '') n--; return n; })), from = rows.length ? Math.min(...rows.map((r) => { const i = r.findIndex((v) => String(v).trim() !== ''); return i < 0 ? wide : i; })) : 0;
    return rows.map((r) => Array.from({ length: wide - from }, (_, i) => r[i + from] ?? ''));
  }

  // ----- what R says -----
  window.addEventListener('message', (e) => {
    if (!rx.frame || e.source !== rx.frame.contentWindow || !e.data) return;
    const m = e.data;
    if (m.k === 'out') rHear(String(m.text));
    else if (m.k === 'state') { if (m.state === 'here') { if (rx.onHere) rx.onHere(); } else if (m.state === 'failed' && !rx.onState) rGone(m.why); else if (rx.onState && m.state !== 'loading') { const f = rx.onState; rx.onState = null; f(m); if (m.state === 'failed' && rx.off) rx.off(m.why); } }
    else if (m.k === 'file') { const f = rx.asks.get(m.ask); rx.asks.delete(m.ask); if (f) f(m.bytes); }
  });
  if (api && api.onR) {
    api.rStop().catch(() => { /* none was running */ }); // the page has loaded again: an R from before is nobody's
    api.onR((m) => {
      if (m.id !== rx.id) { if (rx.state === 'starting' && m.id > (rx.lastId || 0)) (rx.early = rx.early || []).push(m); return; } // it spoke before Rust's answer came
      rx.lastId = m.id;
      if (m.text == null) { const said = rx.first || ''; rx.id = 0; if (rx.off) rx.off(said.trim().slice(-400) || 'R ended as soon as it started.'); else rGone('R has ended. Press Start to begin again; the variables from before the last run come back.'); return; }
      rHear(m.text);
    });
  }
  function rHear(text) {
    if (rx.state === 'starting' && !rx.info) rx.first = ((rx.first || '') + text).slice(-2000);
    for (const p of rx.reader.feed(text)) { if (p.msg) rMessage(p.msg); else if (rx.info) rOut({ t: 'text', m: p.text }); }
  }
  const rRunOf = (m) => rx.runs.get(m.id) || [...rx.runs.values()][0];
  function rOut(m) { const r = rRunOf(m); if (r && r.sink) r.sink(m); else rConsoleHear(m); }
  function rMessage(m) {
    if (m.ask) { const f = rx.asks.get(m.ask); rx.asks.delete(m.ask); if (f) f(m); return; }
    switch (m.t) {
      case 'ready': rx.info = m; rx.first = ''; if (rx.onReady) rx.onReady(); break;
      case 'plot': { const bytes = RTalk.bytes(m.hex); const r = [...rx.runs.values()][0]; if (r && r.sink) r.sink({ ...m, bytes }); else rPlotCame(m, bytes); break; }
      case 'plotbad': rSay('err', `The plot could not be drawn: ${m.m}`); break;
      case 'kept': rx.kept = m; rx.pkgs = (m.pkgs || []).filter((p) => !['base', 'methods', 'datasets', 'utils', 'grDevices', 'graphics', 'stats'].includes(p)); if (m.ok && rKind() === 'box') rFrameFile(m.file).then((b) => { if (b) rx.keep = b; }); else if (!m.ok) rx.keep = null; break;
      case 'done': {
        const r = rx.runs.get(m.id); rx.runs.delete(m.id);
        if (rx.state === 'busy') rSet('ready');
        if (r) r.end(!!m.ok);
        if (!r || !r.quiet) rRefresh();
        rNext(); break;
      }
      case 'sheet': rSheetCame(m); break;
      case 'view': rTableOpen(m.name); break;
      case 'help': case 'nohelp': case 'search': rHelpCame(m); break;
      case 'installed': if (m.all) { state.settings.rPackages = m.all; save(); } rSay(m.ok ? 'note' : 'err', m.ok ? `Installed: ${m.pkgs.join(', ')}.` : m.m); rPackagesAsk(); break;
      case 'mounted': if (m.bad && m.bad.length) rSay('note', `Not ready, because they are not on this PC and could not be fetched: ${m.bad.map((n) => n.split('_')[0]).join(', ')}.`); break;
      case 'browse': rSay('note', `R wants to open ${String(m.url).slice(0, 300)}. Copy the address to open it yourself.`); break;
      case 'broke': rSay('err', `Helium’s helper in R had a problem: ${m.m}`); break;
      default: rOut(m);
    }
  }
  function rFrameFile(path) { const n = ++rx.ask; return new Promise((ok) => { rx.asks.set(n, ok); rFrame({ k: 'read', ask: n, path }); }); }

  // after a run: the variables, and (built-in R) the files it made or changed
  let rRefreshT = 0;
  function rRefresh() {
    clearTimeout(rRefreshT);
    rRefreshT = setTimeout(async () => {
      if (rx.state !== 'ready') return;
      const [v, f] = await Promise.all([rAsk((n) => `.hw$vars(${n})`), rAsk((n) => `.hw$files(${n})`)]);
      if (v) { rx.vars = v.list; rx.many = v.many; rPaintVars(); rTableAgain(); }
      if (f) { rx.files = f.list; rx.wd = f.wd; if (rKind() === 'box') await rFilesKeep(); rPaintFiles(); }
    }, 60);
  }
  // ----- the built-in R's files: kept by Helium, given to R at its start -----
  async function rFilesRead() {
    const out = [];
    rx.seen.clear(); rx.given = true;
    for (const f of await api.rFiles()) { try { const bytes = await api.rFileRead(f.n); out.push({ n: f.n, bytes }); } catch (e) { rSay('err', `${f.n}: ${e && e.message || e}`); } }
    return out;
  }
  async function rFilesKeep() {
    const first = rx.given; rx.given = false; // the first look after a start: what is there was given to it
    for (const f of rx.files) {
      const was = rx.seen.get(f.n), now = `${f.b}|${f.m}`;
      rx.seen.set(f.n, now);
      if (was === now || (first && !was)) continue; // as it was given to R
      const b = await rFrameFile(`${rx.wd}/${f.n}`);
      if (b) await api.rFileWrite(f.n, b).catch((e) => rSay('err', `“${f.n}” is not kept: ${e && e.message || e}`));
    }
  }
  async function rFileAdd(list) {
    for (const file of list) {
      const n = file.name, bytes = new Uint8Array(await file.arrayBuffer());
      try {
        await api.rFileWrite(n, bytes);
        if (rAlive() && rKind() === 'box') rFrame({ k: 'put', files: [{ path: `${rx.wd || rx.info.wd}/${n}`, bytes }] });
      } catch (e) { toast(`“${n}”: ${e && e.message || e}`); }
    }
    if (rx.state === 'ready') rRefresh(); else { rx.files = await api.rFiles(); rPaintFiles(); }
  }
  const rSize = (b) => (b < 1000 ? `${Math.round(b)} B` : b < 1e6 ? `${(b / 1e3).toFixed(b < 1e4 ? 1 : 0)} KB` : b < 1e9 ? `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB` : `${(b / 1e9).toFixed(1)} GB`);

  // ----- plots -----
  function rPlotCame(m, bytes) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' })), old = rx.plots.find((p) => p.id === m.id && p.turn === rx.turn);
    if (old) { URL.revokeObjectURL(old.url); Object.assign(old, { url, bytes, w: m.w, h: m.h }); if (!m.new) { rPaintPlots(); return; } } else {
      rx.plots.push({ id: m.id, turn: rx.turn, url, bytes, w: m.w, h: m.h });
      while (rx.plots.length > R_PLOTS_MAX) URL.revokeObjectURL(rx.plots.shift().url);
      rx.plotAt = rx.plots.length - 1;
    }
    rShowPane('low', 'plots'); rPaintPlots();
  }
  function rPlotDrop(all) {
    const gone = all ? rx.plots.splice(0) : rx.plots.splice(rx.plotAt, 1);
    for (const p of gone) { URL.revokeObjectURL(p.url); if (p.turn === rx.turn && rAlive()) rCall(`.hw$forget(${p.id})`); }
    rx.plotAt = Math.min(rx.plotAt, rx.plots.length - 1); rPaintPlots();
  }
  // PNG, SVG or PDF made by R itself; a plot of an R that has ended is only there as the picture shown
  async function rPlotFile(p, fmt, w = p.w, h = p.h, scale = 3) {
    if (p.turn !== rx.turn || rx.state !== 'ready') { if (fmt === 'png') return p.bytes; toast(rx.state === 'busy' ? 'R is busy. Try again when it has finished.' : 'That plot is from an R that has ended. Run its code again, or save it as PNG.'); return null; }
    const got = new Promise((ok) => { rx.asks.set(`x${p.id}`, ok); });
    rCall(`.hw$export(${p.id}, "${fmt}", ${Math.round(w)}, ${Math.round(h)}, ${scale}, "x${p.id}")`);
    const m = await got;
    if (!m) return null;
    if (m.t === 'exportbad') { toast(m.m); return null; }
    return RTalk.bytes(m.hex);
  }
  async function rPlotAct(how, x, y) {
    const p = rx.plots[rx.plotAt];
    if (!p) return undefined;
    const fmt = how === 'svg' || how === 'pdf' ? how : 'png', b = await rPlotFile(p, fmt);
    if (!b) return undefined;
    const name = `R plot ${p.id}.${fmt}`, blob = new Blob([b], { type: { png: 'image/png', svg: 'image/svg+xml', pdf: 'application/pdf' }[fmt] });
    try {
      if (how === 'copy') { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); return toast('Copied. Paste it anywhere.'); }
      if (['png', 'svg', 'pdf'].includes(how)) { if (await api.saveFile({ name, dataUrl: await rDataUrl(blob) })) toast('Saved.'); return undefined; }
      const put = async (card) => {
        const saved = await api.mediaSave(new File([blob], name, { type: 'image/png' })); if (!saved) return;
        if (!card) { addMedia([{ kind: 'image', file: saved.file, name }]); toast('The plot is on your notes space.'); return; }
        if ((card.attach || []).length >= ATTACH_MAX) { toast(`That card already has ${ATTACH_MAX} attachments.`); return; }
        card.attach = [...(card.attach || []), { file: saved.file, kind: 'image', name }]; save(); toast(`The plot is on the card “${card.title}”.`);
      };
      if (how === 'notes') return put(null);
      const cards = state.events.filter((e) => e.board && e.list).slice(-CHART_CARD_MENU_MAX).reverse();
      if (!cards.length) return toast('There are no board cards yet. Make one in Projects first.');
      return showMenu(x, y, cards.map((c) => ({ label: String(c.title || 'Untitled card').slice(0, 60), fn: () => put(c) })));
    } catch (e) { return toast(`Could not do that: ${e && e.message || e}`); }
  }
  const rDataUrl = (blob) => new Promise((ok, bad) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => bad(f.error); f.readAsDataURL(blob); });

  // ----- sheets -----
  // write_sheet: a sheet made by R before is written over (undo brings it back), any other is left alone
  function rSheetCame(m) {
    const rows = Sheet.parseCsv(m.csv), cells = Sheet.fromRows(rows), old = sheets().find((s) => s.name === m.name && s.fromR), before = snapshot();
    if (old) { old.cells = cells; sheetTouch(old); undoable(`R wrote the sheet “${m.name}”`, before); } else {
      let name = m.name; for (let n = 2; sheets().some((s) => s.name === name); n++) name = `${m.name} (${n})`;
      const was = sheetUI.id, s = newSheet(name, cells); if (!s) return;
      s.fromR = true; sheetUI.id = was; save(); undoable(`R made the sheet “${name}”`, before);
    }
    rSay('note', `“${m.name}” is in Library › Sheets: ${rows.length - 1} rows.`); rPaintFiles();
  }
