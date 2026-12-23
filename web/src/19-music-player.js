  // ---------- cozy music ----------
  const Music = window.CozyMusic;
  let myTracks = [];
  const loadTrack = (id) => api.musicRead(id);
  async function refreshTracks() {
    myTracks = api ? await api.musicList() : [];
    Music.updateTracks(myTracks);
    if (!$('#music-pop').hidden) renderMusic();
  }
  function musicToggle() {
    if (PANE) return paneAsk('musicToggle');
    if (onlineNow && toggleOnline()) return;
    Music.toggle().catch(() => toast('Could not play that.'));
  }
  // small drawn icons: some symbol characters are missing from Windows fonts and show as empty boxes
  const ICONS = {
    play: 'M8 5.5v13l11-6.5z',
    pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
    prev: 'M6 6h2v12H6zM9.5 12L18 18V6z',
    next: 'M16 6h2v12h-2zM6 18l8.5-6L6 6z',
    vol: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15 9a4 4 0 0 1 0 6',
  };
  function icon(name, size = 16) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', ICONS[name]);
    if (name === 'vol') { p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '1.8'); p.setAttribute('stroke-linejoin', 'round'); }
    else p.setAttribute('fill', 'currentColor');
    svg.append(p);
    return svg;
  }
  function renderMusic() {
    const st = Music.state();
    const pop = $('#music-pop');
    pop.replaceChildren();

    const head = el('div', 'mp-head');
    const big = el('button', 'mp-play' + (st.playing ? ' on' : ''));
    big.append(icon(st.playing ? 'pause' : 'play', 20));
    big.title = st.playing ? 'Pause' : 'Play';
    big.onclick = musicToggle;
    const now = el('div', 'mp-now');
    now.append(el('div', 'mp-title', st.playing ? st.name : 'Cozy music'), el('div', 'set-hint', st.playing ? 'Playing · keeps going in the tray' : 'Made on your computer, works offline'));
    head.append(big, now);
    if (st.kind === 'file' && st.id && myTracks.length > 1) {
      const prev = el('button', 'icon-btn');
      prev.append(icon('prev'));
      prev.title = 'Previous';
      prev.onclick = () => Music.prev();
      const next = el('button', 'icon-btn');
      next.append(icon('next'));
      next.title = 'Next';
      next.onclick = () => Music.next();
      head.append(prev, next);
    }
    pop.append(head);

    const vol = el('label', 'mp-vol');
    vol.append(icon('vol'));
    const range = el('input');
    range.type = 'range';
    range.min = 0;
    range.max = 100;
    range.value = Math.round(state.settings.musicVolume * 100);
    range.oninput = () => { Music.setVolume(range.value / 100); };
    range.onchange = () => { state.settings.musicVolume = range.value / 100; save(); };
    vol.append(range);
    pop.append(vol);

    pop.append(el('h3', null, 'Stations'));
    for (const s of Music.STATIONS) {
      const b = el('button', 'mp-item' + (st.playing && st.kind === 'station' && st.id === s.id ? ' active' : ''));
      b.append(el('span', 'mp-name', s.name), el('span', 'set-hint', s.blurb));
      b.onclick = () => {
        state.settings.musicLast = s.id;
        save();
        Music.play(s.id).catch(() => toast('Could not start audio.'));
      };
      pop.append(b);
    }

    const mineHead = el('h3', null, 'Your music');
    pop.append(mineHead);
    if (!api) pop.append(el('div', 'set-hint', 'Needs the desktop app.'));
    myTracks.forEach((t, i) => {
      const row = el('div', 'mp-item mp-track' + (st.playing && st.kind === 'file' && st.id === t.id ? ' active' : ''));
      const name = el('span', 'mp-name', t.name);
      const del = el('button', 'row-edit', '✕');
      del.title = 'Remove from the app (your original file is untouched)';
      del.onclick = async (e) => {
        e.stopPropagation();
        if (st.playing && st.kind === 'file' && st.id === t.id) Music.stop();
        await api.musicRemove(t.id);
        refreshTracks();
      };
      row.append(name, del);
      row.onclick = () => Music.playTracks(myTracks, i, loadTrack).catch(() => toast('Could not play that file.'));
      pop.append(row);
    });
    if (api) {
      const add = el('button', 'add-task', '+ Add music files');
      add.title = 'MP3, M4A, OGG, WAV or FLAC. A copy is kept in the app’s data folder.';
      add.onclick = async () => {
        try {
          const r = await api.musicAdd();
          if (r && r.skipped) toast(`Skipped ${plural(r.skipped, 'file')} over 60 MB.`);
          refreshTracks();
        } catch (e) {
          toast('Could not add: ' + e.message);
        }
      };
      pop.append(add);
    }
    onlineSection(pop);
  }
  function openMusic(show) {
    if (PANE) return paneAsk('openMusic', show);
    const pop = $('#music-pop');
    pop.hidden = show === undefined ? !pop.hidden : !show;
    if (!pop.hidden) {
      $('#alarm-pop').hidden = true;
      // sit just under the ♫ button, kept inside the window
      const r = $('#btn-music').getBoundingClientRect();
      pop.style.top = `${r.bottom + 8}px`;
      pop.style.left = `${Math.max(8, Math.min(window.innerWidth - 330, r.right - 320))}px`;
      renderMusic();
      refreshTracks();
    }
  }
  function wireMusic() {
    Music.setVolume(state.settings.musicVolume);
    Music.setLast(state.settings.musicLast);
    Music.onError((msg) => toast(typeof msg === 'string' && msg ? msg : 'Could not play that file. It may be damaged or in a format that isn’t supported.'));
    Music.onChange((st) => {
      $('#btn-music').classList.toggle('playing', st.playing || !!onlineNow);
      if (!onlineNow) $('#btn-music').title = st.playing ? `Playing: ${st.name} (P to pause)` : 'Cozy music (P)';
      if (!$('#music-pop').hidden) renderMusic();
    });
    $('#btn-music').onclick = (e) => { e.stopPropagation(); openMusic(); };
    document.addEventListener('mousedown', (e) => {
      if (!$('#music-pop').hidden && !e.target.closest('#music-pop, #btn-music')) openMusic(false);
    });
    if (api) api.onMusicToggle(musicToggle);
    if (state.settings.musicResume) Music.play(state.settings.musicLast || 'lofi').catch(() => {});
  }

