  // ---------- the screen of an iPhone or iPad in Helium (3.8, decision 078; phone.rs, web/phone.js) ----------
  // Needs Wi-Fi, no internet: the phone sends its screen by AirPlay (Screen Mirroring) to a free program on this
  // computer, that one hands it to phone.rs on 127.0.0.1, and here it is decoded (WebCodecs) and drawn. Only shown:
  // AirPlay has no way to press anything on the phone. Nothing is recorded, unless you press Save a picture.
  // Ownership: phUI.run is one session with its decoder; phStop ends both, and the program. The panel is phUI.box.
  const PH_PROGRAM = 'https://github.com/leapbtw/uxplay-windows/releases/latest', PH_WAIT_MS = 5000, PH_W = 300, PH_MIN = 180, PH_BUSY = 40;
  const phUI = { box: null, run: null, st: null, tick: 0 };
  const phPrefs = () => (state.settings.phone && typeof state.settings.phone === 'object' ? state.settings.phone : {});

  async function phOpen() {
    if (PANE) return paneAsk('phOpen');
    if (!api || !api.phoneStatus) return toast('This needs the desktop app.');
    if (phUI.box) { phUI.box.querySelector('button').focus(); return undefined; }
    const box = el('section', 'ph-win'), head = el('div', 'ph-head'), body = el('div', 'ph-body'), grip = el('span', 'ph-grip'); box.setAttribute('aria-label', 'iPhone screen');
    const b = (label, tip, fn, id) => { const x = el('button', 'icon-btn', label); x.type = 'button'; x.title = tip; x.setAttribute('aria-label', tip); x.onclick = fn; x.dataset.ph = id; return x; };
    head.append(el('b', 'ph-title', 'iPhone'), b('📷', 'Save or copy a picture of it', phShot, 'shot'), b('⤢', 'As large as Helium, or small again', () => phBig(), 'big'), b('✕', 'Stop and close', phClose, 'close'));
    box.append(head, body, grip); document.body.append(box); phUI.box = box; phMove(head, grip);
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (box.classList.contains('big')) phBig(false); else phClose(); } });
    phPlace(); await phLook(); return undefined;
  }
  /** What to show: the steps that are left, or the picture. */
  async function phLook() {
    if (!phUI.box) return;
    try { phUI.st = await api.phoneStatus(); } catch (e) { phUI.st = { os: '', program: false, err: ofSay(e) }; }
    if (!phUI.box) return;
    if (typeof VideoDecoder === 'undefined') return phSay('This computer’s web view cannot show it', 'It has no video decoder for pages (WebCodecs). On Windows, updating Microsoft Edge WebView2 brings it.');
    if (phUI.st.os === 'macos' && !phUI.st.program) return phSay('Your Mac can do this by itself', 'System Settings › General › AirDrop & Handoff › AirPlay Receiver: on. Then choose the Mac in Control Centre › Screen Mirroring on the iPhone.');
    if (phUI.st.program) return phStart();
    const body = phUI.box.querySelector('.ph-body'), steps = el('ol', 'ph-steps'), step = (t, ...more) => { const l = el('li', null, t); l.append(...more); steps.append(l); }, btn = (label, fn, cls = 'btn') => { const x = el('button', cls, label); x.type = 'button'; x.onclick = fn; return x; };
    step('An iPhone only gives its screen away by AirPlay. A free program, uxplay-windows, receives it; its licence does not let Helium bring it along. ', btn('Its page (needs internet)', () => api.openExternal(PH_PROGRAM).catch(() => toast('Could not open the page.')), 'btn primary'));
    step('Install it. Windows warns that it is not signed; it is made by volunteers, not by Helium U Studios, so whether you trust it is your choice. Let it through the firewall on private networks. It asks once for permission to add a small service that lets the phone find this computer.');
    step('Then press ', btn('Look again', () => phLook()), document.createTextNode(' or '), btn('I put it somewhere else…', async () => { try { if (await api.phoneChoose()) phLook(); } catch (e) { toast(ofSay(e)); } }, 'btn ghost'));
    body.replaceChildren(el('h3', null, 'Once, to set it up'), steps, el('p', 'set-hint', 'Both need the same Wi-Fi. No internet, no cable. Bluetooth is too slow for a moving picture; it only helps the phone find the computer.'));
    return undefined;
  }
  function phSay(title, text, ...more) {
    if (!phUI.box) return; const body = phUI.box.querySelector('.ph-body'); body.replaceChildren(el('h3', null, title), el('p', null, text), ...more); body.setAttribute('role', 'status');
  }

  // ----- a session -----
  async function phStart() {
    phEnd(); if (!phUI.box) return;
    const canvas = el('canvas', 'ph-canvas'), run = phUI.run = { canvas, g: canvas.getContext('2d', { alpha: false }), dec: null, sets: null, codec: '', at: Phone.clock(), last: null, raf: 0, shown: 0, lost: 0, since: 0, waits: true, over: false };
    phSay('On your iPhone', 'Open the Control Centre (swipe down from the top right), press Screen Mirroring (the two rectangles), and choose “Helium”.', el('p', 'set-hint', 'It is not in the list? Both need the same Wi-Fi, and Windows has to let uxplay-windows through the firewall. Turning the phone’s Wi-Fi off and on makes it look again.'));
    try { await api.phoneStart((bytes) => { if (!run.over) phTake(run, bytes); }); } catch (e) { if (!run.over) { phEnd(); phSay('It could not start', ofSay(e), phAgain()); } return; }
    if (run.over) { api.phoneStop().catch(() => {}); return; }
    clearInterval(phUI.tick); phUI.tick = setInterval(() => phCheck(run), 1000);
  }
  const phAgain = () => { const b = el('button', 'btn primary', 'Try again'); b.type = 'button'; b.onclick = () => phLook(); return b; };
  function phTake(run, bytes) {
    const m = Phone.read(bytes); if (!m) return;
    if (m.words) {
      phEnd();
      if (m.words === 'soon') phSay('uxplay-windows is running already', 'It has to be started by Helium. Right-click its icon beside the Windows clock, choose Quit, and press Try again.', phAgain());
      else phSay('uxplay-windows was closed', 'So nothing can come from the phone any more.', phAgain());
      return;
    }
    if (m.lost) run.lost++;
    if (m.key) {
      const s = Phone.start(m.data);
      if (s && (!Phone.same(s.sets, run.sets) || !run.dec)) { run.sets = s.sets; run.codec = s.codec; phDecoder(run); }
      if (run.dec && !s) { const whole = new Uint8Array(run.sets.length + m.data.length); whole.set(run.sets); whole.set(m.data, run.sets.length); m.data = whole; }
      if (run.dec) run.waits = false;
    }
    if (!run.dec || run.waits) { if (!run.since) run.since = Date.now(); return; }
    try { run.dec.decode(new EncodedVideoChunk({ type: m.key ? 'key' : 'delta', timestamp: run.at(m.time), data: m.data })); } catch (e) { phLostIt(run, e); }
  }
  function phDecoder(run) {
    if (run.dec && run.dec.state !== 'closed') run.dec.close();
    run.dec = null;
    const dec = new VideoDecoder({ output: (f) => { if (run.over || run.dec !== dec) { f.close(); return; } if (run.last) run.last.close(); run.last = f; if (!run.raf) run.raf = requestAnimationFrame(() => phDraw(run)); }, error: (e) => { if (run.dec === dec) phLostIt(run, e); } });
    try { dec.configure({ codec: run.codec, optimizeForLatency: true }); run.dec = dec; } catch (e) { console.warn('phone', e); phSay('This picture cannot be shown', `The web view does not know ${run.codec}.`, phAgain()); }
  }
  // the decoder gave up: it can only go on with a picture that needs none before it
  function phLostIt(run, e) { console.warn('phone', e); if (run.dec && run.dec.state !== 'closed') { try { run.dec.close(); } catch { /* closed */ } } run.dec = null; run.waits = true; run.since = Date.now(); }
  function phDraw(run) {
    run.raf = 0; const f = run.last; run.last = null; if (!f) return;
    if (run.over || !phUI.box) { f.close(); return; }
    const w = f.displayWidth, h = f.displayHeight, turned = run.canvas.width !== w || run.canvas.height !== h; if (turned) { run.canvas.width = w; run.canvas.height = h; }
    run.g.drawImage(f, 0, 0, w, h); f.close(); run.since = 0;
    if (!run.shown++) { const body = phUI.box.querySelector('.ph-body'); body.removeAttribute('role'); body.replaceChildren(run.canvas); phUI.box.classList.add('live'); }
    if (turned) phPlace();
  }
  /** Once a second: a picture that does not come back by itself is said in words, not left standing. */
  function phCheck(run) {
    if (run.over || !phUI.box) return;
    phUI.box.classList.toggle('hid', PV.on);
    const lost = run.since && Date.now() - run.since > PH_WAIT_MS && (!run.dec || run.waits || run.dec.decodeQueueSize > PH_BUSY); let note = phUI.box.querySelector('.ph-note');
    if (lost && !note) { note = el('p', 'ph-note', 'A part went missing on the way. On the iPhone: Screen Mirroring › Stop, then choose “Helium” again.'); note.setAttribute('role', 'alert'); phUI.box.append(note); } else if (!lost && note) note.remove();
  }
  function phEnd() {
    clearInterval(phUI.tick); phUI.tick = 0; const run = phUI.run; phUI.run = null; if (phUI.box) { phUI.box.classList.remove('live', 'hid'); const n = phUI.box.querySelector('.ph-note'); if (n) n.remove(); }
    if (!run) return; run.over = true; cancelAnimationFrame(run.raf); if (run.last) { run.last.close(); run.last = null; }
    if (run.dec && run.dec.state !== 'closed') { try { run.dec.close(); } catch { /* closed by itself */ } } run.dec = null; run.canvas.width = run.canvas.height = 0;
    if (api && api.phoneStop) api.phoneStop().catch((e) => console.warn('phone stop', e));
  }
  function phClose() { phEnd(); if (phUI.box) { phUI.box.remove(); phUI.box = null; } }

  // ----- the panel -----
  /** Its place and size, inside the window; the picture keeps its shape. */
  function phPlace() {
    const box = phUI.box; if (!box) return; const p = phPrefs(), c = phUI.run && phUI.run.shown ? phUI.run.canvas : null;
    const big = box.classList.contains('big'), head = 34, top = big ? 0 : 60, W = innerWidth - (big ? 0 : 24), H = innerHeight - top - head - (big ? 0 : 16);
    const long = Math.max(PH_MIN, p.size || PH_W * 2), want = c ? Phone.fit(c.width, c.height, big ? W : Math.min(W, long), big ? H : Math.min(H, long)) : { w: Math.min(W, 380), h: 0 };
    box.style.width = big ? '' : `${want.w}px`; box.querySelector('.ph-body').style.height = c ? `${big ? H : want.h}px` : '';
    if (c) { c.style.width = `${want.w}px`; c.style.height = `${want.h}px`; }
    if (big) { box.style.left = box.style.top = ''; return; }
    const w = box.offsetWidth, h = box.offsetHeight, x = Number.isFinite(p.x) ? p.x : innerWidth - w - 28, y = Number.isFinite(p.y) ? p.y : 70;
    box.style.left = `${Math.max(6, Math.min(innerWidth - w - 6, x))}px`; box.style.top = `${Math.max(top - 6, Math.min(Math.max(top - 6, innerHeight - h - 6), y))}px`;
  }
  function phKeep(patch) { state.settings.phone = { ...phPrefs(), ...patch }; save({ quiet: true }); }
  function phMove(head, grip) {
    const drag = (node, begin, move, end) => {
      node.addEventListener('pointerdown', (e) => {
        if (e.button || e.target.closest('button') || phUI.box.classList.contains('big')) return; e.preventDefault(); node.setPointerCapture(e.pointerId); const at = begin(e);
        const go = (m) => move(m, at), done = () => { node.removeEventListener('pointermove', go); for (const t of ['pointerup', 'pointercancel']) node.removeEventListener(t, done); if (phUI.box) end(); };
        node.addEventListener('pointermove', go); for (const t of ['pointerup', 'pointercancel']) node.addEventListener(t, done);
      });
    };
    let now = {};
    drag(head, (e) => ({ dx: e.clientX - phUI.box.offsetLeft, dy: e.clientY - phUI.box.offsetTop }), (m, at) => { now = { x: m.clientX - at.dx, y: m.clientY - at.dy }; state.settings.phone = { ...phPrefs(), ...now }; phPlace(); }, () => phKeep(now));
    drag(grip, (e) => ({ x: e.clientX, y: e.clientY, s: Math.max(phUI.box.offsetWidth, phUI.box.querySelector('.ph-body').offsetHeight) }), (m, at) => { now = { size: Math.round(Math.max(PH_MIN, at.s + Math.max(m.clientX - at.x, m.clientY - at.y))) }; state.settings.phone = { ...phPrefs(), ...now }; phPlace(); }, () => phKeep(now));
  }
  function phBig(on = !phUI.box.classList.contains('big')) { phUI.box.classList.toggle('big', on); phPlace(); }
  function phShot(e) {
    const run = phUI.run; if (!run || !run.shown) return void toast('There is no picture yet.');
    if (PV.on) return void toast('That is hidden while Private is on.', undefined, { safe: true });
    const url = run.canvas.toDataURL('image/png'), r = e.currentTarget.getBoundingClientRect(); // as it is at this moment, not when the menu is pressed
    showMenu(r.left, r.bottom + 4, [{ label: 'Save this picture…', fn: () => api.saveFile({ name: `iPhone ${stampName()}.png`, dataUrl: url }).then((ok) => ok && toast('Saved.')).catch((x) => toast(ofSay(x))) }, { label: 'Copy this picture', fn: () => api.copyImage(url.split(',')[1]).then(() => toast('Copied.')).catch((x) => toast(ofSay(x))) }]);
  }
  function wirePhone() {
    if (!api || !api.phoneStop || PANE) return;
    api.phoneStop().catch(() => {}); // one left over from before this page was loaded again (a lock, a restore)
    window.addEventListener('resize', phPlace);
  }
  window.heliumDiagnostics.phone = () => ({ open: !!phUI.box, decoder: typeof VideoDecoder !== 'undefined', st: phUI.st, shown: phUI.run ? phUI.run.shown : 0, lost: phUI.run ? phUI.run.lost : 0, codec: phUI.run ? phUI.run.codec : '', size: phUI.run ? [phUI.run.canvas.width, phUI.run.canvas.height] : [] });
