  // ---------- the computer's own switches (3.4): Wi-Fi, Bluetooth, sound, brightness ----------
  // Asked of system.rs while the Control Centre, Widgets or a Desktop card that shows them is on
  // screen, and only then. What this computer cannot do is null and is left out. Works offline.
  //
  // Ownership: `sys` holds the last answer and one timer, which runs only while something shows it.
  const SYS_EVERY_MS = 4000;
  const SYS_SEND_MS = 70; // a slider being dragged sends at most this often
  const sys = { st: null, apps: null, timer: 0, busy: false, held: false, wait: new Map(), hold: 0, shown: new WeakMap() };
  Object.assign(CC_ICONS, {
    wifi: 'M2.500 9a14 14 0 0 1 19 0M5.700 12.500a9 9 0 0 1 12.600 0M8.900 16a4.500 4.500 0 0 1 6.200 0M12 19.500h.01',
    bluetooth: 'M7 7.500l10 9L12 21V3l5 4.500-10 9', airplane: 'M12 3c1 0 1.500 1 1.500 2.500V10l7 4v2l-7-2v4l2 1.500V21l-3.500-1-3.500 1v-1.500l2-1.500v-4l-7 2v-2l7-4V5.500C10.500 4 11 3 12 3z',
    mute: 'M4 9.500v5h3.500L12 19V5L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5', sound: 'M4 9.500v5h3.500L12 19V5L7.500 9.500zM15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
    mic: 'M12 3.500a3 3 0 0 0-3 3V11a3 3 0 0 0 6 0V6.500a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3.500M9 20.500h6', micoff: 'M9 9V6.500a3 3 0 0 1 6 0V11M6 11a6 6 0 0 0 9.500 4.900M18 11a6 6 0 0 1-.4 2.100M12 17v3.500M9 20.500h6M4 4l16 16',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
    moon: 'M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z', cup: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.500h1.500a2.500 2.500 0 0 1 0 5H16M8 3.500v2M12 3.500v2', screen: 'M4 5h16v11H4zM9 20h6M12 16v4', mixer: 'M6 4v6M6 14v6M12 4v2M12 10v10M18 4v9M18 17v3M4 12h4M10 8h4M16 15h4',
  });

  const sysShown = () => !PANE && !document.hidden && (!$('#cc-pop').hidden || !$('#widgets').hidden || !!document.querySelector('#view [data-sys]'));
  async function sysRefresh() {
    if (!api || !api.systemStatus || sys.busy || sys.held) return;
    sys.busy = true;
    try {
      const [st, apps] = await Promise.all([api.systemStatus(), api.systemApps()]);
      if (!sys.held) { sys.st = st; sys.apps = apps; sysPaint(); }
    } catch (e) { console.warn('system', e); } finally { sys.busy = false; }
  }
  // starts asking when something shows it; stops by itself when nothing does
  function sysWatch() {
    if (!api || !api.systemStatus || sys.timer) return;
    sysRefresh();
    sys.timer = setInterval(() => { if (!sysShown()) { clearInterval(sys.timer); sys.timer = 0; return; } sysRefresh(); }, SYS_EVERY_MS);
  }
  // every place that shows it is drawn again where it stands
  function sysPaint() {
    if (sys.held) return;
    // drawn again only when something in it is different: the processor's load changes every time
    const rest = { ...sys.st, usage: null }, same = (n, sig) => { if (sys.shown.get(n) === sig) return true; sys.shown.set(n, sig); return false; };
    const main = JSON.stringify([!!sys.st, rest]), apps = JSON.stringify(sys.apps);
    if (!$('#cc-pop').hidden && !same($('#cc-pop'), main + (ccUI.mixer ? apps : ''))) ccPaint();
    for (const n of document.querySelectorAll('[data-sys]')) {
      if (n.contains(document.activeElement) && document.activeElement.type === 'range') continue;
      if (n.dataset.sys === 'rings' ? sysRingsMove(n) : same(n, main + (n.dataset.sys === 'mixer' ? apps : ''))) continue;
      const key = document.activeElement && n.contains(document.activeElement) ? document.activeElement.dataset.sk : '';
      const fresh = SYS_PARTS[n.dataset.sys]();
      if (!fresh) { n.replaceChildren(el('p', 'set-hint', sysNone())); continue; }
      n.replaceChildren(fresh);
      const back = key && n.querySelector(`[data-sk="${key}"]`);
      if (back) back.focus({ preventScroll: true });
    }
  }
  const sysNone = () => (!api || !api.systemStatus ? 'This needs the desktop app.' : !sys.st ? 'Asking the computer…' : 'This computer does not let apps change these.');
  async function sysSet(what, value) {
    try { await api.systemSet(what, value); return true; } catch (e) { toast(String(e && e.message || e)); return false; } finally { sys.shown = new WeakMap(); if (!sys.held) setTimeout(sysRefresh, 250); }
  }
  // while a slider moves, the newest value goes out and the ones in between are dropped
  function sysSlide(key, what, value) {
    const w = sys.wait.get(key);
    if (w) { w.value = value; return; }
    const job = { value: undefined };
    sys.wait.set(key, job);
    api.systemSet(what, value).catch((e) => { sys.shown = new WeakMap(); toast(String(e && e.message || e)); }).finally(() => setTimeout(() => { sys.wait.delete(key); if (job.value !== undefined) sysSlide(key, what, job.value); }, SYS_SEND_MS));
  }
  function sysHold(on) {
    clearTimeout(sys.hold);
    if (on) { sys.held = true; return; }
    sys.hold = setTimeout(() => { sys.held = false; sysRefresh(); }, 500);
  }

  // ----- the pieces -----
  function sysSwitch(key, ic, label, now, on, fn) {
    const b = el('button', `cc-sw${on ? ' on' : ''}`);
    b.type = 'button'; b.dataset.sk = key; b.dataset.cc = key; b.setAttribute('aria-pressed', String(!!on));
    const dot = el('span', 'cc-dot'); dot.append(ccIcon(ic));
    const t = el('span', 'cc-text'); t.append(el('b', null, label), el('span', null, now));
    b.append(dot, t);
    b.onclick = () => { b.classList.toggle('on', !on); b.disabled = true; fn(); };
    return b;
  }
  // a slider with a sign at its left: `{ key, ic, label, value, off, set(v), press() }`
  function sysRange({ key, ic, label, value, off, set, press }) {
    const row = el('div', `cc-slide sys-slide${off ? ' off' : ''}`);
    const b = el('button', 'icon-btn sys-ic'); b.type = 'button'; b.dataset.sk = `${key}-press`; b.append(ccIcon(ic));
    if (press) { b.onclick = press; b.setAttribute('aria-label', off ? `Sound on: ${label}` : `Mute ${label}`); b.setAttribute('aria-pressed', String(!!off)); b.title = b.getAttribute('aria-label'); } else { b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); b.disabled = true; }
    const r = el('input'); r.type = 'range'; r.min = '0'; r.max = '100'; r.value = String(value); r.dataset.sk = key; r.dataset.cc = key; r.setAttribute('aria-label', label);
    const num = el('span', 'sys-num', String(value));
    r.onpointerdown = () => sysHold(true);
    r.oninput = () => { sysHold(true); num.textContent = r.value; set(Number(r.value)); };
    r.onchange = () => { sysHold(false); r.blur(); };
    r.onpointerup = () => sysHold(false); r.onpointercancel = () => sysHold(false);
    row.append(b, r, num);
    return row;
  }
  // Wi-Fi, Bluetooth and airplane mode together, as switches
  function sysRadios() {
    const s = sys.st, out = [];
    if (!s) return out;
    if (s.wifi) out.push(sysSwitch('wifi', 'wifi', 'Wi-Fi', s.wifi.on ? (s.wifi.name ? pvText(s.wifi.name) : 'On') : 'Off', s.wifi.on, () => sysSet('wifi', !s.wifi.on)));
    if (s.bluetooth) out.push(sysSwitch('bluetooth', 'bluetooth', 'Bluetooth', s.bluetooth.on ? 'On' : 'Off', s.bluetooth.on, () => sysSet('bluetooth', !s.bluetooth.on)));
    if (s.airplane !== null && s.airplane !== undefined) { const b = sysSwitch('airplane', 'airplane', 'Airplane mode', s.airplane ? 'On' : 'Off', s.airplane, () => sysSet('airplane', !s.airplane)); b.title = 'Turns Wi-Fi and Bluetooth off, and brings back those that were on'; out.push(b); }
    return out;
  }
  function sysMore() {
    const s = sys.st, out = [];
    if (!s) return out;
    if (s.mic) out.push(sysSwitch('mic', s.mic.mute ? 'micoff' : 'mic', 'Microphone', s.mic.mute ? 'Muted' : 'On', !s.mic.mute, () => sysSet('mic', !s.mic.mute)));
    if (s.awake !== null && s.awake !== undefined) out.push(sysSwitch('awake', 'cup', 'Keep awake', s.awake ? 'On' : 'Off', s.awake, () => sysSet('awake', !s.awake)));
    if (s.dark !== null && s.dark !== undefined) out.push(sysSwitch('dark', 'moon', 'Windows dark mode', s.dark ? 'On' : 'Off', s.dark, () => sysSet('dark', !s.dark)));
    return out;
  }
  function sysSliders() {
    const s = sys.st, out = [];
    if (!s) return out;
    if (s.brightness !== null && s.brightness !== undefined) out.push(sysRange({ key: 'brightness', ic: 'sun', label: 'Brightness', value: s.brightness, set: (v) => sysSlide('brightness', 'brightness', v) }));
    if (s.sound) out.push(sysRange({ key: 'sound', ic: s.sound.mute ? 'mute' : 'sound', label: 'the sound of this computer', value: s.sound.volume, off: s.sound.mute, set: (v) => sysSlide('sound', 'volume', v), press: () => sysSet('mute', !s.sound.mute) }));
    return out;
  }
  function sysMixer() {
    if (!sys.st || !sys.st.sound) return null;
    const box = el('div', 'sys-mix');
    if (sys.st.sound.device) box.append(el('p', 'set-hint', sys.st.sound.device));
    const all = sysSliders().pop(); // the sound comes last
    all.prepend(el('b', 'sys-name', 'Everything'));
    box.append(all);
    if (sys.apps === null) box.append(el('p', 'set-hint', 'One slider for each program needs Windows.'));
    else if (!sys.apps.length) box.append(el('p', 'set-hint', 'Programs show up here while they play sound.'));
    for (const a of sys.apps || []) {
      const r = sysRange({ key: `app-${a.id}`, ic: a.mute ? 'mute' : 'sound', label: a.name, value: a.volume, off: a.mute, set: (v) => sysSlide(`app-${a.id}`, 'app', { id: a.id, volume: v }), press: () => sysSet('app', { id: a.id, mute: !a.mute }) });
      r.prepend(el('b', 'sys-name', a.name));
      box.append(r);
    }
    return box;
  }
  function sysControls() {
    if (!sys.st) return null;
    const box = el('div', 'sys-ctl'), sw = [...sysRadios(), ...sysMore()], sl = sysSliders();
    if (!sw.length && !sl.length && !sys.st.lock && !sys.st.screenOff) return null;
    const grid = el('div', 'sys-grid'); grid.append(...sw);
    const foot = el('div', 'sys-foot');
    const act = (key, ic, label, fn) => { const b = el('button', 'btn'); b.type = 'button'; b.dataset.sk = key; b.append(ccIcon(ic), el('span', null, label)); b.onclick = fn; foot.append(b); };
    if (sys.st.screenOff) act('screenOff', 'screen', 'Screen off', () => { api.systemSet('screenOff', true).catch((e) => toast(String(e))); });
    if (sys.st.lock) act('lock', 'lock', api && api.platform === 'win32' ? 'Lock the PC' : 'Lock', () => { api.systemSet('lock', true).catch((e) => toast(String(e))); });
    box.append(...[sw.length ? grid : null, ...sl, foot.childElementCount ? foot : null].filter(Boolean));
    return box;
  }
  // rings, as on a Mac: the battery, and how busy the computer is
  function sysRingList() {
    const s = sys.st, list = [];
    if (!s) return list;
    if (s.battery) list.push([s.battery.charging ? 'Charging' : 'Battery', s.battery.percent, s.battery.percent <= 15 && !s.battery.charging ? 'var(--danger)' : '#34c759']);
    if (s.usage) for (const [k, l, c] of [['cpu', 'Processor', '#0a84ff'], ['memory', 'Memory', '#ff9f0a'], ['disk', 'Disk', '#bf5af2']]) if (Number.isFinite(s.usage[k])) list.push([l, s.usage[k], c]);
    return list.slice(0, 4);
  }
  // the rings that are there turn to their new values; false when there are others now
  function sysRingsMove(n) {
    const list = sysRingList(), at = [...n.querySelectorAll('.sys-ring')];
    if (!list.length || at.length !== list.length || at.some((r, i) => r.lastChild.textContent !== list[i][0])) return false;
    at.forEach((r, i) => { const [label, pct, col] = list[i], dial = r.firstChild; r.style.setProperty('--p', String(pct)); r.style.setProperty('--col', col); dial.setAttribute('aria-label', `${label}: ${pct} percent`); dial.firstChild.textContent = String(pct); });
    return true;
  }
  function sysRings() {
    const list = sysRingList();
    if (!list.length) return null;
    const box = el('div', `sys-rings${list.length === 1 ? ' one' : ''}`);
    for (const [label, pct, col] of list) {
      const it = el('div', 'sys-ring'); it.style.setProperty('--p', String(pct)); it.style.setProperty('--col', col);
      const dial = el('span', 'sys-dial'); dial.setAttribute('role', 'img'); dial.setAttribute('aria-label', `${label}: ${pct} percent`); dial.append(el('b', null, String(pct)));
      it.append(dial, el('span', 'set-hint', label));
      box.append(it);
    }
    return box;
  }
  const SYS_PARTS = { controls: sysControls, mixer: sysMixer, rings: sysRings };
  // a box that shows one part and keeps showing it
  function sysBox(part) {
    const n = el('div', 'sys-box'); n.dataset.sys = part;
    n.append(SYS_PARTS[part]() || el('p', 'set-hint', sysNone()));
    setTimeout(sysWatch, 0);
    return n;
  }
  // the Control Centre's tiles, above its own
  function sysTiles(tile) {
    if (!sys.st) return [];
    const out = [], radios = sysRadios(), more = sysMore(), sliders = sysSliders();
    if (radios.length || more.length) out.push(tile('cc-wide cc-sys', ...radios, ...more));
    if (sliders.length) {
      if (ccUI.mixer && sys.st.sound) { const m = sysMixer(), b = sys.st.brightness; out.push(tile('cc-wide', ...(b !== null && b !== undefined ? [sliders[0]] : []), m)); } else out.push(tile('cc-wide', ...sliders));
      if (sys.st.sound) { const b = el('button', 'btn ghost wg-mini cc-mixbtn', ccUI.mixer ? 'Hide the mixer' : 'Sound mixer'); b.type = 'button'; b.dataset.cc = 'mixer'; b.setAttribute('aria-expanded', String(!!ccUI.mixer)); b.onclick = (e) => { e.stopPropagation(); ccUI.mixer = !ccUI.mixer; ccPaint(); }; out[out.length - 1].append(b); }
    }
    return out;
  }
  window.heliumDiagnostics.system = () => ({ st: sys.st, apps: sys.apps, timer: !!sys.timer, held: sys.held });
  // for looking at the pieces without a computer behind them
  window.heliumDiagnostics.systemFeed = (st, apps) => { sys.st = st; sys.apps = apps; sysPaint(); };
