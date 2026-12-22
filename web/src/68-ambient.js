  // ---------- ambient sound mixer (2.8c item 17): Widgets › Ambient ----------
  // Rain, wind, waves, fire and three noises, made by web/ambient.js and played through Web Audio:
  // no sound files and no downloads. The mix is remembered; playing is not (it never starts on its
  // own). An alarm pauses it until dismissed; a lab timer pauses it for a few seconds; a timer
  // fades it out over its last 30 seconds.
  // 3.0.1 test 5b: the layers are stereo and their loops are different, co-prime lengths, so the
  // mix as a whole does not come round again for many minutes. One 6-second mono loop was the
  // main reason these sounded wrong: a drip pattern repeating every six seconds is the one thing
  // the ear cannot stop hearing.
  const AMB_BED_S = 13; // the noise beds
  const AMB_SPARSE_S = 17; // drops and crackles: co-prime with the bed, so 13 x 17 = 221 s apart
  const AMB_MOVE_S = 19; // the slow movement layers (swell, whistle)
  // Beds are made at half rate: everything in them is well under 12 kHz, so the top octave would
  // be silence taking up memory. White noise is the exception — it is the top octave.
  const AMB_BED_RATE = 24000;
  const AMB_FADE_S = 30;
  const AMB_LAB_PAUSE_MS = 4000;
  const AMB_TIMERS = [0, 15, 30, 60, 90];
  const amb = { ctx: null, master: null, nodes: {}, playing: false, held: new Set(), endAt: 0, timer: 0, fading: false };

  const ambMix = () => (state.settings.ambient = Ambient.cleanMix(state.settings.ambient));

  /**
   * A looping stereo buffer. `make(seed)` returns one channel; the two channels are made from
   * different seeds, which is what gives the sound width — the same noise in both ears sounds
   * flat and oddly inside your head.
   */
  function ambStereo(ctx, rate, secs, make, seed) {
    const n = Math.round(rate * secs);
    const b = ctx.createBuffer(2, n, rate);
    b.copyToChannel(make(n, seed), 0);
    b.copyToChannel(make(n, seed + 1000), 1);
    return b;
  }

  /**
   * A looping mono buffer, for a control signal played into an AudioParam.
   * A control signal is one number over time, so a second channel would be memory for nothing —
   * about 6 MB of it on Waves, which has two swells.
   */
  function ambControl(ctx, rate, secs, make, seed) {
    const n = Math.round(rate * secs);
    const b = ctx.createBuffer(1, n, rate);
    b.copyToChannel(make(n, seed), 0);
    return b;
  }

  // one sound's nodes, ending in its own gain; returns { gain, stop }
  function ambBuild(ctx, id) {
    const gain = ctx.createGain();
    const sources = [];
    /** A looping source from a stereo buffer, started later by the caller. */
    const layer = (secs, make, seed, rate = AMB_BED_RATE) => {
      const s = ctx.createBufferSource();
      s.buffer = ambStereo(ctx, rate, secs, make, seed);
      s.loop = true;
      sources.push(s);
      return s;
    };
    const filter = (type, f, q) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q) x.Q.value = q; return x; };
    const at = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const lfo = (hz, depth, param) => { const o = ctx.createOscillator(); o.frequency.value = hz; const g = at(depth); o.connect(g).connect(param); sources.push(o); };
    const noiseOf = (kind) => (n, seed) => Ambient.noise(kind, n, seed);

    if (id === 'white') {
      // white is the one that needs the whole band, so it is made at the device's own rate
      layer(AMB_BED_S, noiseOf('white'), 11, ctx.sampleRate).connect(gain);
    } else if (id === 'pink' || id === 'brown') {
      layer(AMB_BED_S, noiseOf(id), 11).connect(gain);
    } else if (id === 'rain') {
      // the hiss of it, the body underneath, and the drops on top
      layer(AMB_BED_S, noiseOf('pink'), 21).connect(filter('highpass', 500)).connect(filter('lowpass', 11000)).connect(at(0.75)).connect(gain);
      layer(AMB_BED_S + 2, noiseOf('brown'), 25).connect(filter('lowpass', 700)).connect(at(0.35)).connect(gain);
      const drops = (n, seed) => Ambient.bursts(n, AMB_BED_RATE, 55, { seed, length: 0.012, ring: 2200, spread: 0.7 });
      layer(AMB_SPARSE_S, drops, 22).connect(filter('highpass', 900)).connect(at(0.5)).connect(gain);
    } else if (id === 'wind') {
      // two modulations at rates that do not divide into each other, so the gusts never fall into
      // step; one moves the colour, the other the loudness
      const bp = filter('bandpass', 420, 0.6);
      lfo(0.037, 260, bp.frequency);
      lfo(0.061, 140, bp.frequency);
      const g = at(0.75);
      lfo(0.043, 0.3, g.gain);
      layer(AMB_BED_S, noiseOf('brown'), 31).connect(bp).connect(g).connect(gain);
      // the thin whistle over the top of a gust
      const hp = filter('bandpass', 1400, 2.5);
      lfo(0.029, 700, hp.frequency);
      const wg = at(0.06);
      lfo(0.053, 0.05, wg.gain);
      layer(AMB_MOVE_S, noiseOf('pink'), 35).connect(hp).connect(wg).connect(gain);
    } else if (id === 'waves') {
      // the swell is a curve played into the gain, not an oscillator: surf gathers slowly and
      // breaks quickly, and a sine does neither
      const body = at(0);
      const swell = ctx.createBufferSource();
      swell.buffer = ambControl(ctx, AMB_BED_RATE, AMB_MOVE_S, (n, seed) => Ambient.swell(n, AMB_BED_RATE, { period: 11, seed }), 61);
      swell.loop = true;
      swell.connect(body.gain);
      sources.push(swell);
      layer(AMB_BED_S, noiseOf('brown'), 41).connect(filter('lowpass', 900)).connect(body).connect(at(0.9)).connect(gain);
      // the foam on the break: brighter, and quieter, on a swell of its own a little behind
      const foam = at(0);
      const foamSwell = ctx.createBufferSource();
      foamSwell.buffer = ambControl(ctx, AMB_BED_RATE, AMB_MOVE_S + 2, (n, seed) => Ambient.swell(n, AMB_BED_RATE, { period: 11, seed, floor: 0 }), 65);
      foamSwell.loop = true;
      foamSwell.connect(foam.gain);
      sources.push(foamSwell);
      layer(AMB_BED_S + 3, noiseOf('pink'), 45).connect(filter('highpass', 1800)).connect(foam).connect(at(0.22)).connect(gain);
    } else if (id === 'fire') {
      layer(AMB_BED_S, noiseOf('brown'), 51).connect(filter('lowpass', 320)).connect(at(0.8)).connect(gain);
      layer(AMB_BED_S + 2, noiseOf('pink'), 55).connect(filter('bandpass', 1100, 0.7)).connect(at(0.1)).connect(gain);
      const crackle = (n, seed) => Ambient.bursts(n, AMB_BED_RATE, 7, { seed, sharp: true, length: 0.003, spread: 0.8, ring: 900 });
      layer(AMB_SPARSE_S, crackle, 52).connect(filter('highpass', 700)).connect(at(0.5)).connect(gain);
    }
    // each layer starts a little way into itself, so two sounds switched on together do not begin
    // from the same point in their loops
    let skew = 0;
    for (const s of sources) {
      try { s.start(0, s.buffer ? (skew % s.buffer.duration) : 0); } catch { s.start(); }
      skew += 1.7;
    }
    return { gain, stop: () => { for (const s of sources) { try { s.stop(); } catch { /* already stopped */ } s.disconnect(); } gain.disconnect(); } };
  }

  /**
   * Brings what is playing into line with the saved mix: builds a sound that has been switched on,
   * fades out and tears down one that has been switched off, and follows the volumes.
   *
   * It reads the mix fresh (see ambientCard) and does nothing when there is no audio context, so
   * it is safe to call from any handler whether or not anything is playing.
   */
  function ambApply() {
    if (!amb.ctx || !amb.master) return;
    const mix = ambMix();
    const now = amb.ctx.currentTime;
    amb.master.gain.setTargetAtTime(amb.held.size ? 0 : mix.master, now, 0.05);
    for (const s of Ambient.SOUNDS) {
      const want = mix.sounds[s.id];
      const node = amb.nodes[s.id];
      if (want.on && !node) {
        const made = amb.nodes[s.id] = ambBuild(amb.ctx, s.id);
        made.gain.gain.value = 0;
        made.gain.connect(amb.master);
        made.gain.gain.setTargetAtTime(want.vol, now, 0.08);
        continue;
      }
      if (!node) continue;
      if (want.on) { node.gain.gain.setTargetAtTime(want.vol, now, 0.08); continue; }
      // switched off: fade, then take the whole layer down. setTargetAtTime approaches zero
      // without reaching it, so the ramp ends on an exact zero — otherwise a switched-off sound
      // stays faintly audible for as long as the app is open.
      delete amb.nodes[s.id];
      node.gain.gain.setTargetAtTime(0, now, 0.08);
      node.gain.gain.setValueAtTime(0, now + 0.35);
      setTimeout(() => node.stop(), 450);
    }
    // the last sound switched off: stop properly rather than sit there holding the sound device
    if (amb.playing && !Ambient.SOUNDS.some((s) => mix.sounds[s.id].on)) setTimeout(() => {
      const still = ambMix();
      if (amb.playing && !Ambient.SOUNDS.some((s) => still.sounds[s.id].on)) ambStop();
    }, 500);
  }

  async function ambPlay() {
    const mix = ambMix();
    if (!Ambient.SOUNDS.some((s) => mix.sounds[s.id].on)) return toast('Switch on a sound first.');
    if (!amb.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return toast('Sound cannot be made here: this web view has no Web Audio.');
      amb.ctx = new AC();
      amb.master = amb.ctx.createGain();
      amb.master.gain.value = 0;
      amb.master.connect(amb.ctx.destination);
    }
    if (amb.ctx.state === 'suspended') await amb.ctx.resume();
    amb.playing = true;
    amb.fading = false;
    ambApply();
    ambSetTimer(mix.timer);
    ambPaint();
  }
  // everything stopped and let go, so nothing keeps the sound device busy
  function ambStop() {
    clearTimeout(amb.timer); amb.timer = 0; amb.endAt = 0; amb.fading = false;
    for (const id of Object.keys(amb.nodes)) { amb.nodes[id].stop(); delete amb.nodes[id]; }
    if (amb.ctx) { const c = amb.ctx; amb.ctx = null; amb.master = null; c.close().catch(() => {}); }
    amb.playing = false;
    ambPaint();
  }
  function ambSetTimer(min) {
    clearTimeout(amb.timer); amb.timer = 0; amb.endAt = 0;
    if (!min || !amb.playing) return;
    amb.endAt = Date.now() + min * MIN;
    amb.timer = setTimeout(() => {
      if (!amb.ctx) return;
      amb.fading = true;
      amb.master.gain.setTargetAtTime(0, amb.ctx.currentTime, AMB_FADE_S / 4);
      amb.timer = setTimeout(ambStop, AMB_FADE_S * 1000);
    }, Math.max(0, min * MIN - AMB_FADE_S * 1000));
  }
  // an alarm (until dismissed) or a lab timer (a moment) holds the mix silent
  function ambHold(why, on) {
    if (on) amb.held.add(why); else amb.held.delete(why);
    if (amb.playing && !amb.fading) ambApply();
    ambPaint();
  }

  let ambCardEl = null;
  // 3.0.1 test 5b: nothing here may hold on to the mix object. ambMix() cleans the saved settings
  // and puts a NEW object in their place every time it is called, so a mix captured when the card
  // was drawn stops being the one the player reads the moment anything else calls ambMix() —
  // pressing Play does. Unticking a sound then set `on` to false on an object nobody was looking
  // at any more, and the sound carried on. Every handler below asks for the mix when it runs.
  function ambientCard() {
    const card = el('section', 'wg amb');
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Ambient'), el('span', 'set-hint', 'made in Helium, offline'));
    const list = el('div', 'amb-list');
    for (const s of Ambient.SOUNDS) {
      const row = el('div', 'amb-row');
      const now = ambMix().sounds[s.id];
      const on = el('input'); on.type = 'checkbox'; on.checked = now.on; on.id = `amb-${s.id}`;
      const lab = el('label', null, s.name); lab.htmlFor = on.id;
      const vol = el('input', 'amb-vol'); vol.type = 'range'; vol.min = '0'; vol.max = '1'; vol.step = '0.05'; vol.value = String(now.vol);
      vol.setAttribute('aria-label', `${s.name} volume`);
      on.onchange = () => { ambMix().sounds[s.id].on = on.checked; save(); ambApply(); ambPaint(); };
      vol.oninput = () => { ambMix().sounds[s.id].vol = Number(vol.value); ambApply(); };
      vol.onchange = () => save();
      row.append(on, lab, vol);
      list.append(row);
    }
    const foot = el('div', 'amb-foot');
    const play = el('button', 'btn primary amb-play', amb.playing ? 'Stop' : 'Play'); play.type = 'button';
    play.onclick = () => (amb.playing ? ambStop() : ambPlay());
    const master = el('input', 'amb-vol'); master.type = 'range'; master.min = '0'; master.max = '1'; master.step = '0.05'; master.value = String(ambMix().master);
    master.setAttribute('aria-label', 'Main volume');
    master.oninput = () => { ambMix().master = Number(master.value); if (!amb.fading) ambApply(); };
    master.onchange = () => save();
    const timer = el('select', 'al-snooze'); timer.setAttribute('aria-label', 'Stop after');
    for (const m of AMB_TIMERS) timer.append(new Option(m ? `Stop after ${m} min` : 'No timer', String(m)));
    timer.value = String(ambMix().timer);
    timer.onchange = () => { ambMix().timer = Number(timer.value); save(); ambSetTimer(ambMix().timer); ambPaint(); };
    const status = el('span', 'set-hint amb-status');
    status.setAttribute('aria-live', 'polite');
    foot.append(play, el('span', 'set-hint', 'Volume'), master, timer, status);
    card.append(head, list, foot);
    ambCardEl = card;
    ambPaint();
    return card;
  }
  function ambPaint() {
    if (!ambCardEl || !ambCardEl.isConnected) return;
    const play = ambCardEl.querySelector('.amb-play');
    play.textContent = amb.playing ? 'Stop' : 'Play';
    play.setAttribute('aria-pressed', String(amb.playing));
    const st = ambCardEl.querySelector('.amb-status');
    st.textContent = !amb.playing ? '' : amb.held.size ? 'Paused for an alarm' : amb.fading ? 'Fading out' : amb.endAt ? `Stops at ${tm(new Date(amb.endAt))}` : 'Playing';
  }
  window.heliumDiagnostics.ambient = () => ({ playing: amb.playing, ctx: amb.ctx ? amb.ctx.state : null, sounds: Object.keys(amb.nodes), held: [...amb.held], master: amb.master ? amb.master.gain.value : null, endAt: amb.endAt });
  window.heliumDiagnostics.ambientHold = (why, on) => ambHold(why, on);
