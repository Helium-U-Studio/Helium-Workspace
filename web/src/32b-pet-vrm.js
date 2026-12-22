  // ---------- Character v2 (2.7 test 2): your own VRM character ----------
  // A .vrm file you pick is copied into the media folder (settings.pet.vrm names it) and drawn by
  // web/vendor/vrm/helium-vrm.js (three.js and three-vrm, MIT, bundled: nothing is fetched). The
  // script is only loaded the first time a VRM character is shown. One WebGL canvas, drawn at
  // most 30 times a second, standing still with "less motion" and while the window is hidden;
  // dropped (canvas, textures and GPU memory) when the character changes or is turned off.
  // The character's mood picks the pose: walking, held, a wave when it is happy, or idle.
  const PET_VRM_MAX = 100 * 1024 * 1024;
  let petVrmP = null;
  function loadPetVrm() {
    if (window.HeliumVRM) return Promise.resolve(window.HeliumVRM);
    if (petVrmP) return petVrmP;
    petVrmP = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/vrm/helium-vrm.js';
      s.onload = () => (window.HeliumVRM ? resolve(window.HeliumVRM) : reject(new Error('The 3D viewer did not start.')));
      s.onerror = () => reject(new Error('The 3D viewer could not load.'));
      document.head.append(s);
    }).catch((e) => { petVrmP = null; throw e; });
    return petVrmP;
  }
  const petVrmOk = (f) => typeof f === 'string' && /^[\w .()-]{1,240}\.vrm$/i.test(f) && !f.includes('..');
  // puts the 3D character into the character's face; falls back to Mika if it cannot be shown
  async function petVrmMount(face) {
    const p = petPrefs();
    const canvas = el('canvas', 'pet-vrm');
    canvas.setAttribute('aria-hidden', 'true');
    face.append(canvas);
    try {
      const [V, buf] = await Promise.all([loadPetVrm(), fetch(api.mediaUrl(p.vrm)).then((r) => { if (!r.ok) throw new Error('The character file is missing. Choose it again.'); return r.arrayBuffer(); })]);
      if (!canvas.isConnected) return;
      const ctl = await V.mount(canvas, buf, { still: petCalm() || document.hidden });
      if (!canvas.isConnected) { ctl.dispose(); return; } // turned off or changed while it loaded
      pet.vrm = ctl;
      petVrmFrame();
      petVrmPose();
    } catch (e) {
      console.warn('VRM character', e);
      canvas.remove();
      face.innerHTML = petSvg('girl');
      toast(String(e && e.message || e));
    }
  }
  // the user's own framing (Widgets › Character): zoom and up/down, kept with the character
  const petVrmZoom = () => { const z = Number(petPrefs().vrmZoom); return Number.isFinite(z) ? Math.min(1.6, Math.max(0.6, z)) : 1; };
  const petVrmShift = () => { const y = Number(petPrefs().vrmY); return Number.isFinite(y) ? Math.min(0.3, Math.max(-0.3, y)) : 0; };
  function petVrmFrame() { if (pet.vrm) pet.vrm.frame(petVrmZoom(), petVrmShift()); }
  function petVrmSliders() {
    const box = el('div', 'pet-vrm-fit');
    const slider = (label, min, max, step, value, set) => {
      const l = el('label', 'pet-vrm-row');
      const r = el('input'); r.type = 'range'; r.min = String(min); r.max = String(max); r.step = String(step); r.value = String(value);
      r.setAttribute('aria-label', label);
      r.oninput = () => { set(Number(r.value)); petVrmFrame(); };
      r.onchange = () => save();
      l.append(el('span', 'set-hint', label), r);
      return l;
    };
    const reset = el('button', 'link', 'Fit the whole body'); reset.type = 'button';
    reset.onclick = () => { const p = petPrefs(); delete p.vrmZoom; delete p.vrmY; save(); petVrmFrame(); paintWidgets(); };
    box.append(slider('Zoom', 0.6, 1.6, 0.05, petVrmZoom(), (v) => { petPrefs().vrmZoom = v; }), slider('Up / down', -0.3, 0.3, 0.02, petVrmShift(), (v) => { petPrefs().vrmY = v; }), reset);
    return box;
  }
  function petVrmDrop() {
    if (pet.vrm) { pet.vrm.dispose(); pet.vrm = null; }
  }
  function petVrmPose() {
    if (!pet.vrm || !pet.el) return;
    const m = pet.el.dataset.mood;
    pet.vrm.pose(m === 'walking' ? 'walk' : m === 'held' || m === 'flying' ? 'held' : m === 'happy' ? 'wave' : 'idle');
  }
  // hidden window, or less motion: it stands still and draws nothing
  document.addEventListener('visibilitychange', () => { if (pet.vrm) pet.vrm.still(document.hidden || petCalm()); }); // lives as long as the page
  async function petVrmPick(file) {
    if (!file) return;
    if (!/\.vrm$/i.test(file.name)) return toast('That is not a .vrm file.');
    if (file.size > PET_VRM_MAX) return toast('That character is over 100 MB. Pick a smaller one.');
    if (!api || !api.mediaSave) return toast('This needs the desktop app.');
    try {
      const r = await api.mediaSave(file);
      if (!r || r.kind !== 'model' || !petVrmOk(r.file)) return toast('Helium could not use that file.');
      const p = petPrefs();
      p.vrm = r.file; p.kind = 'vrm'; p.on = true;
      save(); petApply(); paintWidgets();
      petSay('Hi!');
    } catch (e) { toast(`Could not copy the character: ${String(e && e.message || e)}`); }
  }
  window.heliumDiagnostics.petVrm = () => ({ shown: !!pet.vrm, info: pet.vrm ? pet.vrm.info : null, framing: pet.vrm && pet.vrm.framing ? pet.vrm.framing() : null, frames: pet.vrm ? pet.vrm.frames() : 0, canvas: !!document.querySelector('#pet canvas.pet-vrm'), pick: (f) => petVrmPick(f) });
