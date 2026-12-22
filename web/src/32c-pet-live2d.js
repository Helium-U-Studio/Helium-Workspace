  // ---------- Live2D characters (2.7 test 2; decision 019) ----------
  // Needs Live2D Cubism Core for Web, Live2D Inc.'s own script, which the user adds (Settings ›
  // Privacy shows it and removes it). It and imported models are served by the heliumlive2d:
  // scheme (live2d.rs) and drawn by web/vendor/live2d/helium-live2d.js (pixi.js and
  // pixi-live2d-display, MIT). The drawn model takes pet.vrm's place, with the same controls, so
  // poses, looking, framing, stillness and letting go work as for a VRM character.
  const l2dUrl = (path) => (api && api.platform === 'win32' ? `http://${'heliumlive2d'}.localhost${path}` : `heliumlive2d://localhost${path}`);
  const petL2dOk = (f) => typeof f === 'string' && /^[^/\\]{1,60}\/[^/\\]{1,120}\.model3\.json$/i.test(f) && !f.includes('..');
  let l2dP = null;
  const l2dScript = (src) => new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = src; s.onload = resolve; s.onerror = () => reject(new Error(`${src.split('/').pop()} could not load.`)); document.head.append(s); });
  // the core, then the viewer; once loaded they stay for this run of Helium (a script cannot be unloaded)
  function loadL2d() {
    if (window.HeliumLive2D) return Promise.resolve(window.HeliumLive2D);
    if (l2dP) return l2dP;
    l2dP = (async () => {
      if (!window.Live2DCubismCore) await l2dScript(l2dUrl('/core.js'));
      if (!window.Live2DCubismCore) throw new Error('The file you added did not start Live2D Cubism Core. Add the one from Live2D’s Cubism SDK for Web.');
      await l2dScript('vendor/live2d/helium-live2d.js');
      if (!window.HeliumLive2D) throw new Error('The Live2D viewer did not start.');
      return window.HeliumLive2D;
    })().catch((e) => { l2dP = null; throw e; });
    return l2dP;
  }
  async function petL2dMount(face) {
    const p = petPrefs();
    const canvas = el('canvas', 'pet-vrm');
    canvas.setAttribute('aria-hidden', 'true');
    face.append(canvas);
    try {
      const L = await loadL2d();
      if (!canvas.isConnected) return;
      const url = l2dUrl(`/models/${p.l2d.split('/').map(encodeURIComponent).join('/')}`);
      const ctl = await L.mount(canvas, url, { still: petCalm() || document.hidden });
      if (!canvas.isConnected) { ctl.dispose(); return; }
      pet.vrm = ctl;
      petVrmFrame();
      petVrmPose();
    } catch (e) {
      console.warn('Live2D character', e);
      canvas.remove();
      face.innerHTML = petSvg('girl');
      toast(String(e && e.message || e));
    }
  }
  let l2dStatus = null;
  async function l2dRefresh() { if (api && api.live2dStatus) { try { l2dStatus = await api.live2dStatus(); } catch { l2dStatus = null; } } return l2dStatus; }
  // asks before the core is added: what it is, where it comes from, what it may do
  function l2dAddCore() {
    return new Promise((resolve) => {
      lockDialog('Add Live2D Cubism Core', (box, close) => {
        box.append(
          el('p', null, 'Live2D characters need Live2D Cubism Core for Web, a script made by Live2D Inc. Helium cannot include it, so you add your own copy.'),
          el('p', 'set-hint', 'Get it from Live2D’s own website (Cubism SDK for Web, the file live2dcubismcore.min.js), under Live2D’s licence. It runs inside Helium with the same rights as Helium itself, so only add the file from Live2D. You can remove it in Settings › Privacy.'));
        const msg = el('p', 'lock-msg'); msg.setAttribute('aria-live', 'polite');
        const foot = el('div', 'modal-foot');
        const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button'; cancel.onclick = () => { close(); resolve(false); };
        const go = el('button', 'btn primary', 'Choose the file…'); go.type = 'submit';
        foot.append(el('div', 'spacer'), cancel, go);
        box.append(msg, foot);
        box.onsubmit = async (e) => {
          e.preventDefault();
          try {
            const sha = await api.live2dAddCore();
            if (!sha) return;
            await l2dRefresh();
            close(); toast(`Live2D Cubism Core added (SHA-256 ${sha.slice(0, 12)}…).`); resolve(true);
          } catch (err) { msg.textContent = String(err && err.message || err); }
        };
      });
    });
  }
  async function petL2dPick() {
    if (!api || !api.live2dImportModel) return toast('This needs the desktop app.');
    const st = await l2dRefresh();
    if (!st || !st.present) { if (!(await l2dAddCore())) return; }
    try {
      const r = await api.live2dImportModel();
      if (!r) return;
      if (!petL2dOk(r)) return toast('Helium could not use that model.');
      const p = petPrefs();
      p.l2d = r; p.kind = 'l2d'; p.on = true;
      save(); petApply(); paintWidgets();
    } catch (e) { toast(String(e && e.message || e)); }
  }
  // Settings › Privacy: the core's state, and removing it
  function l2dSettingsRow() {
    const st = l2dStatus;
    return { label: 'Live2D Cubism Core', hint: st && st.present ? `Added by you (SHA-256 ${st.sha256.slice(0, 16)}…). It runs inside Helium with Helium’s rights; remove it if you no longer use Live2D characters (a restart lets go of it fully)` : 'Not added. Live2D characters need it (Widgets › Character)',
      button: st && st.present ? 'Remove' : 'Add…', action: async () => { if (st && st.present) { await api.live2dRemoveCore(); if (petPrefs().kind === 'l2d') { petPrefs().kind = 'girl'; save(); petApply(); } await l2dRefresh(); toast('Removed. Restart Helium to let go of it completely.'); } else await l2dAddCore(); render(); } };
  }
  window.heliumDiagnostics.live2d = () => ({ status: l2dStatus, url: l2dUrl('/core.js'), shown: !!pet.vrm && petPrefs().kind === 'l2d', pick: () => petL2dPick(), refresh: () => l2dRefresh() });
