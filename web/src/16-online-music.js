  // ---------- YouTube and Spotify in the music player (online) ----------
  // Saved links play in a small dock in the corner, which stays while you work. YouTube plays in full;
  // Spotify's player plays 30-second previews unless you sign in to Spotify inside it (or use
  // "Open in Spotify" for the Spotify app).
  let onlineNow = null;
  function parseOnline(text) {
    const s = String(text || '').trim();
    const sp = s.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(playlist|album|track|artist|episode|show)\/([A-Za-z0-9]{10,40})/) || s.match(/^spotify:(playlist|album|track|artist|episode|show):([A-Za-z0-9]{10,40})$/);
    if (sp) return { kind: 'spotify', ref: `${sp[1]}/${sp[2]}`, name: `Spotify ${sp[1]}` };
    if (/youtu\.?be/.test(s)) {
      const list = (s.match(/[?&]list=([A-Za-z0-9_-]{10,60})/) || [])[1];
      const vid = youTubeId(s);
      if (list) return { kind: 'youtube', ref: list, video: vid || null, name: 'YouTube playlist' };
      if (vid) return { kind: 'youtube', ref: null, video: vid, name: 'YouTube video' };
    }
    return null;
  }
  // `from` (YouTube playlists only): the song to start at, counted from 0. YouTube hands an
  // embedded player at most 200 songs of a playlist at a time, so later songs are reached by
  // opening the player again further along.
  function onlineSrc(it, from = 0) {
    if (it.kind === 'spotify') return `https://open.spotify.com/embed/${it.ref}?utm_source=generator&theme=0`;
    const q = `autoplay=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}${from > 0 ? `&index=${from}` : ''}`;
    if (it.ref && it.video) return `https://www.youtube-nocookie.com/embed/${it.video}?list=${it.ref}&listType=playlist&${q}`;
    if (it.ref) return `https://www.youtube-nocookie.com/embed/videoseries?list=${it.ref}&listType=playlist&${q}`;
    return `https://www.youtube-nocookie.com/embed/${it.video}?${q}`;
  }
  // `here`: play inside this window even when the separate player is on (its fallback)
  function playOnline(it, from = 0, here = false) {
    if (Music.state().playing) Music.stop();
    $('#view').querySelectorAll('.note-media audio, .note-media video').forEach((a) => a.pause());
    onlineNow = it;
    const dock = $('#online-dock');
    dock.classList.remove('mini', 'tucked');
    dock.classList.toggle('spotify', it.kind === 'spotify');
    dock.classList.toggle('tall', it.kind === 'spotify' && !it.ref.startsWith('track/') && !it.ref.startsWith('episode/'));
    $('#od-name').textContent = it.name;
    $('#od-app').hidden = it.kind !== 'spotify';
    $('#od-spot').hidden = it.kind !== 'spotify';
    if (it.kind === 'youtube' && !here && privatePlayerOn()) playRemote(it, from);
    else {
      if (yt.frame && yt.frame.remote && api) api.playerSend({ kind: 'stop' }).catch(() => {});
      const f = el('iframe');
      f.src = onlineSrc(it, from);
      f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      f.allowFullscreen = true;
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.title = it.name;
      $('#od-frame').replaceChildren(f);
      ytAttach(it, f, from);
    }
    dock.hidden = false;
    placeDock();
    $('#btn-music').classList.add('playing');
    $('#btn-music').title = `Playing: ${it.name} (online)`;
    if (!$('#music-pop').hidden) renderMusic();
  }
  function stopOnline() {
    if (!onlineNow) return;
    if (yt.frame && yt.frame.remote && api) api.playerSend({ kind: 'stop' }).catch(() => {});
    onlineNow = null;
    ytDetach();
    $('#od-frame').replaceChildren();
    $('#online-dock').hidden = true;
    const st = Music.state();
    $('#btn-music').classList.toggle('playing', st.playing);
    $('#btn-music').title = st.playing ? `Playing: ${st.name} (P to pause)` : 'Cozy music (P)';
    if (!$('#music-pop').hidden) renderMusic();
  }
  // ----- the separate player (src-tauri/src/player.rs) -----
  // Discord and other apps that share one window also send that program's sound, which includes
  // anything its web view plays. So YouTube plays in a second program, the Helium Player window,
  // and this window drives it with the same messages it would send a frame of its own.
  const PLAYER_WAIT_MS = 15000; // how long the player may take to start before playing here instead
  const player = { ready: false, waiters: [], pong: 0 };
  const privatePlayerOn = () => !!(api && api.playerStart && state.settings.privatePlayer === true);
  // stands in for an iframe: what is "posted" to it goes to the player process
  const remoteFrame = () => ({ remote: true, contentWindow: { postMessage: (data) => { api.playerSend({ kind: 'post', data }).catch(() => { /* the player has gone; "gone" arrives too */ }); } }, addEventListener() {} });
  function playerReady() {
    if (player.ready) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const done = () => { clearTimeout(timer); resolve(); };
      const drop = (e) => { clearTimeout(timer); player.waiters = player.waiters.filter((w) => w !== done); reject(e); };
      const timer = setTimeout(() => drop(new Error('The separate player did not start in time.')), PLAYER_WAIT_MS);
      player.waiters.push(done);
      api.playerStart().catch(drop);
    });
  }
  async function playRemote(it, from) {
    const frame = remoteFrame();
    const note = el('div', 'od-remote', 'Kept out of screen shares: playing in a hidden window (Settings › Music). ');
    const show = el('button', 'btn ghost wg-mini', 'Show the video');
    show.type = 'button';
    show.onclick = () => api.playerSend({ kind: 'show' }).catch(() => toast('The player window has closed.'));
    note.append(show);
    $('#od-frame').replaceChildren(note);
    ytAttach(it, frame, from);
    try {
      await playerReady();
      if (onlineNow !== it || yt.frame !== frame) return;
      await api.playerSend({ kind: 'load', src: onlineSrc(it, from) });
      await api.playerSend({ kind: 'show' });
    } catch (e) {
      if (onlineNow !== it || yt.frame !== frame) return;
      console.error(e);
      toast('The separate player did not start, so YouTube plays in this window instead (it can then be heard in window shares).');
      playOnline(it, from, true);
    }
  }
  function onPlayerMsg(m) {
    if (!m || typeof m !== 'object') return;
    const remote = !!(yt.frame && yt.frame.remote);
    if (m.kind === 'ready') { player.ready = true; const w = player.waiters; player.waiters = []; w.forEach((f) => f()); }
    else if (m.kind === 'gone') { player.ready = false; if (remote && onlineNow) { stopOnline(); toast('The Helium Player window closed.'); } }
    else if (m.kind === 'closed') { if (remote) stopOnline(); }
    else if (m.kind === 'msg' && remote) ytOnMessage({ source: yt.frame.contentWindow, origin: m.origin, data: m.data });
    else if (m.kind === 'pong') player.pong = Date.now();
  }
  // ----- driving a YouTube playlist from outside its player -----
  // YouTube's embedded player takes commands and reports its state as messages between
  // windows (the same messages its own "IFrame API" script sends, so no script of theirs is
  // loaded here). That gives the whole playlist: which song is on, jump to any song, next and
  // previous, shuffle, and repeat. Repeating one song and stopping after each song are done
  // here, by watching the position near the end.
  // Spotify's embedded player offers none of this to the app that hosts it (its API has play,
  // pause and seek only), so Spotify playlists are driven from inside the Spotify player.
  const YT_ORIGINS = ['https://www.youtube-nocookie.com', 'https://www.youtube.com'];
  const YT_NEAR_END = 0.8; // seconds before the end at which "repeat one" and "stop after each" act
  const YT_TITLES_MAX = 400; // song titles remembered per saved playlist
  const YT_LOG_MAX = 40; // commands kept for diagnostics and tests
  const YT_HELLO_MS = 500; // how often the player is asked to start reporting, until it answers
  const YT_LOOPS = ['off', 'all', 'one'];
  const YT_PAGE = 200; // songs YouTube hands an embedded player at a time
  const YT_VOLUME_DEFAULT = 80;
  // 2.9 test 4: a song picked just after a playlist loads could lose to the player's own start at
  // song 1 (YouTube drops or overrides playVideoAt while it is still starting). A pick is kept for
  // this long and sent again, at most YT_PICK_TRIES times, until the player reports that song.
  const YT_PICK_MS = 8000;
  const YT_PICK_TRIES = 3;
  const DOCK_EDGE = 8; // the dragged player keeps this far inside the window
  const YT_LOOP_LABEL = { off: 'Repeat off', all: 'Repeat playlist', one: 'Repeat this song' };
  const yt = { want: null, item: null, frame: null, hello: 0, ready: false, base: 0, prevFirst: '', list: [], index: -1, state: -1, time: 0, duration: 0, title: '', acted: 0, log: [],
    full: null, order: null, fullNote: '', view: 0 };
  // The whole playlist, read through Rust from YouTube's playlist page (it can be longer than the
  // 200 songs the player hands over). Kept for this run of the app only, one entry per saved link.
  const ytFullCache = new Map();
  const YT_FULL_MAX = 5000;
  const ytFullOn = () => !!(yt.full && yt.order && yt.full.ids.length > 0);
  // full mode: the app keeps its own order of the whole list and loads the player with 200 at a time
  const ytFullPending = new Map(); // item id -> the read in progress
  async function ytLoadFull(it) {
    if (!api || !api.youtubePlaylist || !it.ref) return;
    let got = ytFullCache.get(it.id);
    if (!got) {
      // callers at the same moment share one read (a second would only repeat the work)
      let pending = ytFullPending.get(it.id);
      if (!pending) {
        pending = api.youtubePlaylist(it.ref).finally(() => ytFullPending.delete(it.id));
        ytFullPending.set(it.id, pending);
      }
      ytReadingStart(it);
      try {
        const r = await pending;
        const ids = (Array.isArray(r && r.ids) ? r.ids : []).filter((v) => typeof v === 'string' && /^[A-Za-z0-9_-]{11}$/.test(v)).slice(0, YT_FULL_MAX);
        const titles = {};
        for (const [id, t] of Object.entries((r && r.titles) || {})) if (typeof t === 'string') titles[id] = t.slice(0, 160);
        got = { ids, titles, complete: !!(r && r.complete), note: String((r && r.note) || '').slice(0, 300), trail: String((r && r.trail) || '').slice(0, 600) };
        ytFullCache.set(it.id, got);
        ytReadingStop();
        yt.fullTrail = got.trail;
      } catch (e) {
        const why = String(e && e.message || e);
        yt.fullTrail = why;
        ytReadingStop();
        if (yt.item === it) { yt.fullFailed = true; yt.fullNote = why === 'offline' ? 'No internet connection: only the songs YouTube’s player gives (up to 200) are listed.' : `Helium could not read the whole playlist: ${why}`; paintYtPanel(); }
        return;
      }
    }
    if (yt.item !== it) return;
    // only worth it when YouTube's own player would cut the list short
    if (!got.ids.length || (got.ids.length <= yt.list.length && got.ids.length < YT_PAGE)) {
      // a short answer for a long list: say why, instead of quietly staying at 200 (2.7 test 2).
      // Fewer songs than YouTube's own player has is never "complete", whatever the reader said
      // (2.7 test 3: it stopped at 100 and the "Reading…" line stayed up)
      if (yt.list.length >= YT_PAGE) { yt.fullFailed = true; yt.fullNote = `Helium read only ${got.ids.length} songs of this playlist${got.note ? `: ${got.note}` : '.'}`; }
      else yt.fullNote = '';
      paintYtPanel();
      return;
    }
    yt.fullFailed = false;
    yt.full = got;
    yt.order = ytMakeOrder(got.ids.length, ytOpts(it).shuffle, ytCurrentFullIndex());
    yt.fullNote = got.complete ? '' : `Listed the first ${got.ids.length} songs.`;
    // the player stays on what it is playing; the next window it loads comes from the full list
    const cur = yt.list[yt.index];
    const at = cur ? yt.order.findIndex((k) => got.ids[k] === cur) : -1;
    yt.base = at >= 0 ? at - Math.max(0, yt.index) : 0;
    yt.view = Math.floor(Math.max(0, at) / YT_PAGE) * YT_PAGE;
    ytApplyOpts();
    paintYtPanel();
  }
  // positions 0..n-1, straight or shuffled; when shuffled, `first` (a position in the list) plays first
  function ytMakeOrder(n, shuffle, first = -1) {
    const order = Array.from({ length: n }, (_, i) => i);
    if (!shuffle) return order;
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    if (first >= 0) { const at = order.indexOf(first); if (at > 0) [order[0], order[at]] = [order[at], order[0]]; }
    return order;
  }
  // where the song now playing sits in the full list (-1 if unknown)
  function ytCurrentFullIndex() {
    const cur = yt.list[yt.index];
    return cur && yt.full ? yt.full.ids.indexOf(cur) : -1;
  }
  // load the player with up to 200 songs starting at position `pos` of the app's order
  function ytLoadWindow(pos) {
    if (!ytFullOn()) return;
    const n = yt.order.length;
    if (pos >= n) { if (ytOpts(yt.item).loop !== 'all') return; pos = 0; }
    if (pos < 0) pos = 0;
    const ids = yt.order.slice(pos, pos + YT_PAGE).map((k) => yt.full.ids[k]);
    yt.base = pos;
    yt.view = Math.floor(pos / YT_PAGE) * YT_PAGE;
    yt.acted = 0;
    ytSend('loadPlaylist', [ids, 0, 0]);
    paintYtPanel();
  }
  // a song picked from the full list: play it in the loaded 200 if it is there, else load from it
  function ytPlayPos(pos) {
    const w = pos - yt.base;
    if (w >= 0 && w < yt.list.length && yt.list[w] === yt.full.ids[yt.order[pos]]) ytPick(w);
    else { yt.want = null; ytLoadWindow(pos); }
  }
  // play song `w` of the loaded list, and hold on to the pick until the player is really on it
  function ytPick(w, now = performance.now()) {
    yt.want = { w, id: yt.list[w] || '', until: now + YT_PICK_MS, tries: 1 };
    ytSend('playVideoAt', [w]);
  }
  // called with every report from the player: the pick is done, sent again, or given up
  function ytCheckPick(now = performance.now()) {
    const p = yt.want;
    if (!p) return;
    if (now > p.until || (p.id && yt.list[p.w] !== p.id)) { yt.want = null; return; } // too late, or another list came
    if (yt.index === p.w) { yt.want = null; return; }
    if (!yt.ready || yt.index < 0 || p.tries >= YT_PICK_TRIES) return;
    p.tries++;
    ytSend('playVideoAt', [p.w]);
  }
  function ytNext() {
    yt.want = null; // skipping on wins over an earlier pick
    if (ytFullOn() && yt.index === yt.list.length - 1) return ytLoadWindow(yt.base + yt.list.length);
    ytSend('nextVideo');
  }
  function ytPrev() {
    yt.want = null;
    if (ytFullOn() && yt.index === 0 && yt.base > 0) return ytLoadWindow(yt.base - 1);
    ytSend('previousVideo');
  }
  const ytIsPlaylist = () => !!(yt.item && yt.item.ref);
  const ytOpts = (it) => (it.play || (it.play = { loop: 'off', shuffle: false, auto: true }));
  function ytSend(func, args = []) {
    yt.log.push(`${func}(${args.join(',')})`);
    if (yt.log.length > YT_LOG_MAX) yt.log.shift();
    try { if (yt.frame && yt.frame.contentWindow) yt.frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*'); } catch { /* the frame went away */ }
  }
  function ytAttach(it, frame, from = 0) {
    const prevFirst = from > 0 && yt.item === it ? yt.list[0] || '' : '';
    ytDetach();
    if (it.kind !== 'youtube') return paintYtPanel();
    Object.assign(yt, { item: it, frame, ready: false, base: from, prevFirst, list: [], index: -1, state: -1, time: 0, duration: 0, title: '', acted: 0, full: null, order: null, fullNote: '', fullFailed: false, fullTrail: '', view: 0, log: [], want: null });
    if (it.ref) ytLoadFull(it);
    // ask the player to start reporting; it ignores this until it has loaded, so keep asking
    const hello = () => { try { frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); } catch { /* not loaded yet */ } };
    yt.hello = setInterval(() => { if (yt.ready) { clearInterval(yt.hello); yt.hello = 0; } else hello(); }, YT_HELLO_MS);
    frame.addEventListener('load', hello);
    paintYtPanel();
  }
  function ytDetach() {
    clearInterval(yt.hello);
    ytReadingStop();
    Object.assign(yt, { item: null, frame: null, hello: 0, ready: false, base: 0, prevFirst: '', list: [], index: -1, full: null, order: null, fullNote: '', fullFailed: false, fullTrail: '', view: 0, want: null });
    paintYtPanel();
  }
  // every message from the player lands here; anything not from our own player frame is ignored
  function ytOnMessage(e) {
    if (!yt.frame || e.source !== yt.frame.contentWindow || !YT_ORIGINS.includes(e.origin)) return;
    let msg;
    try { msg = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    const info = msg && msg.info;
    if (!info || typeof info !== 'object') return;
    const first = !yt.ready;
    yt.ready = true;
    let repaint = first;
    if (Array.isArray(info.playlist)) {
      const list = info.playlist.filter((v) => typeof v === 'string' && /^[A-Za-z0-9_-]{11}$/.test(v)).slice(0, YT_TITLES_MAX);
      if (list.join() !== yt.list.join()) {
        yt.list = list; repaint = true; ytFetchTitles();
        // asked for later songs but got the same list back: YouTube did not move on
        if (!ytFullOn() && yt.base > 0 && yt.prevFirst && list[0] === yt.prevFirst) { yt.base = 0; ytNoLater.add(yt.item.id); toast('YouTube handed over the same 200 songs again, so later ones can’t be reached from here.'); }
        yt.prevFirst = '';
      }
    }
    if (Number.isInteger(info.playlistIndex) && info.playlistIndex !== yt.index) { yt.index = info.playlistIndex; yt.acted = 0; repaint = true; }
    if (Number.isInteger(info.playerState) && info.playerState !== yt.state) { yt.state = info.playerState; repaint = true; }
    if (Number.isFinite(info.currentTime)) yt.time = info.currentTime;
    if (Number.isFinite(info.duration) && info.duration > 0) yt.duration = info.duration;
    const vd = info.videoData;
    if (vd && typeof vd.title === 'string' && vd.title && typeof vd.video_id === 'string') {
      ytRemember(vd.video_id, vd.title);
      if (vd.title !== yt.title) { yt.title = vd.title; repaint = true; }
    }
    if (first) { ytApplyOpts(); ytSend('setVolume', [ytVolume()]); if (yt.item && yt.item.ref && !yt.full) ytLoadFull(yt.item); }
    if (Number.isInteger(info.playlistIndex) || first) ytCheckPick();
    ytNearEnd();
    if (repaint) paintYtPanel();
  }
  function ytRemember(id, title) {
    const it = yt.item;
    if (!it || !/^[A-Za-z0-9_-]{11}$/.test(id)) return;
    const titles = it.titles || (it.titles = {});
    if (titles[id] === title) return;
    if (!(id in titles) && Object.keys(titles).length >= YT_TITLES_MAX) return;
    titles[id] = String(title).slice(0, 160);
    save();
  }
  // the player's own repeat and shuffle cover "repeat playlist" and "shuffle"
  function ytApplyOpts() {
    if (!ytIsPlaylist()) return;
    const o = ytOpts(yt.item);
    if (ytFullOn()) { ytSend('setLoop', [false]); ytSend('setShuffle', [false]); return; }
    ytSend('setLoop', [o.loop === 'all']);
    ytSend('setShuffle', [!!o.shuffle]);
  }
  // "repeat this song" and "stop after each song": act once, just before a song ends
  function ytNearEnd() {
    if (!yt.item || yt.state !== 1 || !(yt.duration > 0) || yt.duration - yt.time > YT_NEAR_END) return;
    const o = ytOpts(yt.item);
    const stamp = yt.index * 100000 + Math.floor(yt.duration);
    if (yt.acted === stamp) return;
    if (o.loop === 'one') { yt.acted = stamp; ytSend('seekTo', [0, true]); setTimeout(() => { if (yt.acted === stamp) yt.acted = 0; }, 3000); }
    else if (!o.auto && ytIsPlaylist()) { yt.acted = stamp; ytSend('pauseVideo'); }
    // the last of the 200 loaded: carry on with the next ones from the full list (or wrap with repeat)
    else if (ytFullOn() && yt.index === yt.list.length - 1) { yt.acted = stamp; if (yt.base + yt.list.length < yt.order.length || o.loop === 'all') setTimeout(() => ytLoadWindow(yt.base + yt.list.length), YT_NEAR_END * 1000); }
    // the last song YouTube handed over: carry on with the next 200 instead of wrapping round
    else if (ytIsPlaylist() && !o.shuffle && yt.index === yt.list.length - 1 && ytCanAutoNext()) { yt.acted = stamp; ytPage(1); }
  }
  // titles for the whole list, fetched once per song through Rust (YouTube's public oEmbed)
  async function ytFetchTitles() {
    const it = yt.item;
    if (!api || !api.youtubeTitles || !it) return;
    const missing = yt.list.filter((id) => !(it.titles && it.titles[id]) && !(yt.full && yt.full.titles[id])).slice(0, 60);
    if (!missing.length) return;
    try {
      const got = await api.youtubeTitles(missing);
      if (yt.item !== it) return;
      for (const [id, title] of Object.entries(got || {})) if (typeof title === 'string' && title && !(it.titles && it.titles[id])) ytRemember(id, title); // what the player itself reported wins
      paintYtPanel();
    } catch { /* offline or refused: the list fills in as songs play */ }
  }
  const ytNoLater = new Set(); // playlists YouTube would not page through, for this run of the app only (at most one entry per saved link)
  const ytVolume = () => { const v = Number(state.settings.ytVolume); return Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : YT_VOLUME_DEFAULT; };
  function ytSetVolume(v) {
    state.settings.ytVolume = Math.max(0, Math.min(100, Math.round(v)));
    ytSend('setVolume', [ytVolume()]);
    save();
  }
  // YouTube's own paging past 200 reloaded the start of the owner's lists (2.7 tests 1 and 2), so it
  // is no longer offered as a button: the whole-list read pages through them instead, and when it
  // fails "Read the whole list again" is shown. (The player still asks for the next 200 itself
  // when the last song ends, and says so if YouTube hands over the same songs.)
  const ytCanGoLater = () => false;
  const ytCanAutoNext = () => !!yt.item && !ytNoLater.has(yt.item.id) && yt.list.length >= YT_PAGE && !yt.fullFailed;
  // while the whole-list read runs: a line saying what it is doing, once a second
  let ytReadTimer = 0;
  function ytReadingStart(it) {
    clearInterval(ytReadTimer);
    yt.fullReading = true;
    const tick = async () => {
      if (yt.item !== it || !yt.fullReading) return ytReadingStop();
      let p = null;
      try { p = api.youtubePlaylistProgress ? await api.youtubePlaylistProgress() : null; } catch { /* the line keeps its last words */ }
      if (yt.item !== it || !yt.fullReading) return;
      yt.fullNote = `Reading the whole playlist… ${p && p.secs != null ? `${p.secs} s` : ''}${p && p.stage ? ` · ${p.stage}` : ''}`;
      yt.fullTrail = p ? `${p.trail || ''}${p.refused && p.refused.length ? ` · refused: ${p.refused.join(', ')}` : ''}` : yt.fullTrail;
      const line = document.querySelector('.od-pages .yt-reading');
      if (line) line.textContent = yt.fullNote; else paintYtPanel();
    };
    tick();
    ytReadTimer = setInterval(tick, 1000);
  }
  function ytReadingStop() { clearInterval(ytReadTimer); ytReadTimer = 0; yt.fullReading = false; }
  function ytRetryFull() {
    if (!yt.item) return;
    ytFullCache.delete(yt.item.id);
    yt.fullFailed = false;
    yt.fullNote = 'Reading the whole playlist… (this can take up to a minute)';
    paintYtPanel();
    ytLoadFull(yt.item);
  }
  // open the player again 200 songs further on (dir 1) or back (dir -1)
  function ytPage(dir) {
    const it = yt.item;
    if (!it || !ytIsPlaylist()) return;
    const from = Math.max(0, yt.base + dir * YT_PAGE);
    if (from === yt.base) return;
    playOnline(it, from);
  }
  // ----- the dock itself: drag it by its title bar, or hide it while the sound carries on -----
  function placeDock() {
    const dock = $('#online-dock'), p = state.settings.dockPos;
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) { dock.style.left = dock.style.top = dock.style.right = dock.style.bottom = ''; return; }
    const r = dock.getBoundingClientRect();
    const x = Math.max(DOCK_EDGE, Math.min(innerWidth - r.width - DOCK_EDGE, p.x)), y = Math.max(DOCK_EDGE, Math.min(innerHeight - Math.min(r.height, 60) - DOCK_EDGE, p.y));
    Object.assign(dock.style, { left: `${x}px`, top: `${y}px`, right: 'auto', bottom: 'auto' });
  }
  function wireDockDrag() {
    const dock = $('#online-dock'), head = dock.querySelector('.od-head');
    let grab = null;
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      const r = dock.getBoundingClientRect();
      grab = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { head.setPointerCapture(e.pointerId); } catch { /* without capture the drag still works while the pointer stays on the bar */ }
      dock.classList.add('dragging'); // lets the pointer pass over the player without it swallowing the drag
    });
    head.addEventListener('pointermove', (e) => { if (grab) { state.settings.dockPos = { x: e.clientX - grab.dx, y: e.clientY - grab.dy }; placeDock(); } });
    const drop = () => { if (!grab) return; grab = null; dock.classList.remove('dragging'); save(); };
    head.addEventListener('pointerup', drop);
    head.addEventListener('pointercancel', drop);
    head.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) { state.settings.dockPos = null; placeDock(); save(); } });
  }
  const dockTucked = () => !!onlineNow && $('#online-dock').classList.contains('tucked');
  function tuckDock(on) {
    if (!onlineNow) return;
    $('#online-dock').classList.toggle('tucked', on);
    if (on) toast('Player hidden; it keeps playing.', { label: 'Show', fn: () => tuckDock(false) });
    if (!$('#music-pop').hidden) renderMusic();
  }
  // a playlist goes off -> whole playlist -> this song -> off; a single video goes off <-> this song
  const ytNextLoop = (now) => (ytIsPlaylist() ? YT_LOOPS[(YT_LOOPS.indexOf(now) + 1) % YT_LOOPS.length] : now === 'one' ? 'off' : 'one');
  function ytSetOpt(key, value) {
    if (!yt.item) return;
    ytOpts(yt.item)[key] = value;
    save();
    // full mode: a new order of the whole list, starting from the song now playing
    if (key === 'shuffle' && ytFullOn()) {
      const cur = ytCurrentFullIndex();
      yt.order = ytMakeOrder(yt.full.ids.length, value, cur);
      const at = cur >= 0 ? yt.order.indexOf(cur) : 0;
      ytApplyOpts();
      if (value) ytLoadWindow(at); else { yt.base = at - Math.max(0, yt.index); yt.view = Math.floor(at / YT_PAGE) * YT_PAGE; }
    } else ytApplyOpts();
    paintYtPanel();
  }
  // ----- Find in this playlist (2.8) -----
  // The panel is rebuilt whenever the player reports a change, and every second while the whole
  // list is being read, so the box is made once and put back each time with its focus and caret.
  // While an input method is composing (Japanese, Chinese, accents on some keyboards) the panel
  // waits, because taking the box out of the page would throw the half-typed word away.
  const ytFind = { input: null, q: '', item: null, composing: false };
  function ytFindBox() {
    if (ytFind.input) return ytFind.input;
    const inp = el('input', 'plain-input od-find');
    inp.type = 'search';
    inp.id = 'od-find';
    inp.placeholder = 'Find in this playlist';
    inp.setAttribute('aria-label', 'Find in this playlist');
    inp.setAttribute('aria-controls', 'od-tracks');
    inp.maxLength = PlFind.MAX_QUERY;
    inp.autocomplete = 'off';
    inp.spellcheck = false;
    inp.addEventListener('input', () => { ytFind.q = inp.value; if (!ytFind.composing) paintYtPanel(); });
    inp.addEventListener('compositionstart', () => { ytFind.composing = true; });
    inp.addEventListener('compositionend', () => { ytFind.composing = false; ytFind.q = inp.value; paintYtPanel(); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && inp.value) { e.preventDefault(); e.stopPropagation(); ytFindClear(true); }
      else if (e.key === 'ArrowDown') { const first = $('#od-tracks .od-track'); if (first) { e.preventDefault(); first.focus(); } }
    });
    ytFind.input = inp;
    return inp;
  }
  function ytFindClear(focus) {
    ytFind.q = '';
    if (ytFind.input) ytFind.input.value = '';
    paintYtPanel();
    if (focus && ytFind.input && ytFind.input.isConnected) ytFind.input.focus({ preventScroll: true });
  }
  const ytFinding = () => !!PlFind.clean(ytFind.q);
  // every song Helium holds for the open playlist, with the position it is shown at
  function ytFindRows(it) {
    const titles = it.titles || {};
    if (ytFullOn()) return yt.order.map((k, pos) => { const id = yt.full.ids[k]; return { pos: pos + 1, title: yt.full.titles[id] || titles[id] || '', ref: pos }; });
    return yt.list.map((id, i) => ({ pos: yt.base + i + 1, title: titles[id] || '', ref: i }));
  }
  function ytPaintFind(box, list, it) {
    const full = ytFullOn();
    const all = ytFindRows(it);
    const r = PlFind.search(all, ytFind.q);
    const playing = yt.list[yt.index];
    for (const h of r.hits) {
      const on = full ? h.ref - yt.base === yt.index && yt.full.ids[yt.order[h.ref]] === playing : h.ref === yt.index;
      const row = el('button', 'od-track' + (on ? ' on' : ''));
      row.type = 'button';
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', on ? 'true' : 'false');
      row.append(el('span', 'od-n', String(h.pos)), el('span', 'od-t', h.title));
      row.onclick = () => {
        if (full) { yt.view = Math.floor(h.ref / YT_PAGE) * YT_PAGE; ytPlayPos(h.ref); } else ytPick(h.ref);
        ytFindClear(false);
      };
      list.append(row);
    }
    const typed = ytFind.q.trim().slice(0, 60);
    const clearBtn = () => { const b = el('button', 'btn ghost wg-mini', 'Clear'); b.type = 'button'; b.title = 'Show the whole playlist again (Esc)'; b.onclick = () => ytFindClear(true); return b; };
    if (!r.total) {
      const none = el('div', 'od-none');
      none.append(el('span', 'set-hint', `No song matches “${typed}”`), clearBtn());
      list.append(none);
    }
    const foot = el('div', 'od-pages od-find-foot');
    const count = el('span', 'set-hint od-count', !r.total ? '' : r.capped ? `Showing the first ${r.hits.length} of ${r.total} matches` : `${r.total} of ${all.length} songs ${r.total === 1 ? 'matches' : 'match'}`);
    count.setAttribute('role', 'status');
    count.setAttribute('aria-live', 'polite');
    foot.append(count);
    if (r.total) foot.append(clearBtn());
    const notes = [];
    if (!full && yt.fullReading) notes.push(`Still reading the whole playlist: searching the ${all.length} songs read so far.`);
    else if (!full && yt.fullFailed) notes.push(`Searching only the ${all.length} songs YouTube’s player gave.`);
    else if (full && !yt.full.complete) notes.push(`Searching the first ${all.length} songs Helium read.`);
    if (r.untitled) notes.push(`${r.untitled} ${r.untitled === 1 ? 'song has' : 'songs have'} no title yet and ${r.untitled === 1 ? 'is' : 'are'} not searched.`);
    box.append(list, foot);
    for (const n of notes) box.append(el('div', 'set-hint od-count od-find-note', n));
  }
  function paintYtPanel() {
    if (ytFind.composing) return; // compositionend repaints
    const inp = ytFind.input;
    const had = !!inp && document.activeElement === inp;
    const sel = had ? [inp.selectionStart, inp.selectionEnd] : null;
    paintYtPanelInner();
    if (had && inp.isConnected) {
      inp.focus({ preventScroll: true });
      try { inp.setSelectionRange(sel[0], sel[1]); } catch { /* the caret simply goes to the end */ }
    }
  }
  function paintYtPanelInner() {
    const box = $('#od-list');
    if (!box) return;
    const it = yt.item;
    if (ytFind.item !== it) { ytFind.item = it; ytFind.q = ''; if (ytFind.input) ytFind.input.value = ''; }
    box.hidden = !it;
    box.replaceChildren();
    if (!it) return;
    const o = ytOpts(it);
    const bar = el('div', 'od-ctl');
    const btn = (label, tip, fn, on) => {
      const b = el('button', 'btn ghost wg-mini' + (on ? ' on' : ''), label);
      b.type = 'button';
      b.title = tip;
      if (on !== undefined) b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.onclick = fn;
      bar.append(b);
      return b;
    };
    const playing = yt.state === 1 || yt.state === 3;
    if (ytIsPlaylist()) btn('⏮', 'Previous song', ytPrev).setAttribute('aria-label', 'Previous song');
    btn(playing ? '⏸' : '▶', playing ? 'Pause' : 'Play', () => ytSend(playing ? 'pauseVideo' : 'playVideo')).setAttribute('aria-label', playing ? 'Pause' : 'Play');
    if (ytIsPlaylist()) btn('⏭', 'Next song', ytNext).setAttribute('aria-label', 'Next song');
    btn(YT_LOOP_LABEL[o.loop], 'Click to change: off, whole playlist, this song', () => ytSetOpt('loop', ytNextLoop(o.loop)), o.loop !== 'off').id = 'od-loop';
    if (ytIsPlaylist()) {
      btn(o.shuffle ? 'Shuffle on' : 'Shuffle off', 'Play the playlist in a random order', () => ytSetOpt('shuffle', !o.shuffle), !!o.shuffle).id = 'od-shuffle';
      btn(o.auto ? 'Auto next on' : 'Auto next off', 'When off, playback stops at the end of each song', () => ytSetOpt('auto', !o.auto), !!o.auto).id = 'od-auto';
    }
    const vol = el('label', 'od-vol');
    const slider = el('input');
    slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.step = '1'; slider.value = String(ytVolume());
    slider.id = 'od-volume';
    slider.setAttribute('aria-label', 'Volume');
    const pct = el('span', 'od-vol-n', `${ytVolume()}%`);
    slider.oninput = () => { ytSetVolume(Number(slider.value)); pct.textContent = `${ytVolume()}%`; };
    vol.append(el('span', null, 'Volume'), slider, pct);
    box.append(bar, vol);
    if (!yt.ready) return box.append(el('div', 'set-hint od-wait', 'Waiting for YouTube… (needs internet)'));
    if (!ytIsPlaylist()) { if (yt.title) box.append(el('div', 'set-hint od-wait', yt.title)); return; }
    const list = el('div', 'od-tracks');
    list.id = 'od-tracks';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Songs in this playlist');
    box.append(ytFindBox());
    if (ytFinding()) return ytPaintFind(box, list, it);
    if (ytFullOn()) return ytPaintFull(box, list, it);
    yt.list.forEach((id, i) => {
      const row = el('button', 'od-track' + (i === yt.index ? ' on' : ''));
      row.type = 'button';
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', i === yt.index ? 'true' : 'false');
      row.append(el('span', 'od-n', String(yt.base + i + 1)), el('span', 'od-t', (it.titles && it.titles[id]) || `Song ${yt.base + i + 1}`));
      row.onclick = () => ytPick(i);
      list.append(row);
    });
    const foot = el('div', 'od-pages');
    const page = (label, tip, dir) => { const b = el('button', 'btn ghost wg-mini', label); b.type = 'button'; b.title = tip; b.onclick = () => ytPage(dir); foot.append(b); };
    if (yt.base > 0) page('‹ Earlier songs', 'Open the 200 songs before these', -1);
    foot.append(el('span', 'set-hint od-count', yt.base > 0 || yt.list.length >= YT_PAGE ? `Songs ${yt.base + 1} to ${yt.base + yt.list.length} (YouTube gives 200 at a time)` : `${yt.list.length} songs`));
    if (ytCanGoLater()) page('Later songs ›', 'Open the next 200 songs', 1);
    if (yt.fullNote) foot.append(el('span', 'set-hint od-count' + (yt.fullReading ? ' yt-reading' : ''), yt.fullNote));
    if (yt.fullReading) {
      const copy = el('button', 'btn ghost wg-mini', 'Copy details'); copy.type = 'button'; copy.title = 'Copies what the reader has done so far';
      copy.onclick = () => (api ? api.copyText(`Helium 2.7 playlist read (still running)\n${yt.fullNote}\n${yt.fullTrail || ''}`) : Promise.reject()).then(() => toast('Copied.')).catch(() => toast('Could not copy.'));
      foot.append(copy);
    }
    if (yt.fullFailed) {
      const again = el('button', 'btn ghost wg-mini', 'Read the whole list again'); again.type = 'button'; again.onclick = ytRetryFull;
      const copy = el('button', 'btn ghost wg-mini', 'Copy details'); copy.type = 'button'; copy.title = 'Copies what the reader saw, to send to Helium U Studios';
      copy.onclick = () => (api ? api.copyText(`Helium 2.7 playlist read\n${yt.fullNote}\n${yt.fullTrail || ''}`) : Promise.reject()).then(() => toast('Copied.')).catch(() => toast('Could not copy.'));
      foot.append(again, copy);
    }
    box.append(list, foot);
    const cur = list.querySelector('.od-track.on');
    if (cur) cur.scrollIntoView({ block: 'nearest' });
  }
  // the whole playlist, 200 rows at a time; any song can be picked, wherever it is
  function ytPaintFull(box, list, it) {
    const n = yt.order.length;
    const playing = yt.list[yt.index];
    const from = Math.min(yt.view, Math.max(0, n - 1));
    for (let pos = from; pos < Math.min(n, from + YT_PAGE); pos++) {
      const id = yt.full.ids[yt.order[pos]];
      const on = id === playing && pos - yt.base === yt.index;
      const row = el('button', 'od-track' + (on ? ' on' : ''));
      row.type = 'button';
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', on ? 'true' : 'false');
      row.append(el('span', 'od-n', String(pos + 1)), el('span', 'od-t', yt.full.titles[id] || (it.titles && it.titles[id]) || `Song ${pos + 1}`));
      row.onclick = () => ytPlayPos(pos);
      list.append(row);
    }
    const foot = el('div', 'od-pages');
    const page = (label, tip, to) => { const b = el('button', 'btn ghost wg-mini', label); b.type = 'button'; b.title = tip; b.onclick = () => { yt.view = to; paintYtPanel(); }; foot.append(b); };
    if (from > 0) page('‹ Earlier', 'Show the songs before these', Math.max(0, from - YT_PAGE));
    foot.append(el('span', 'set-hint od-count', n > YT_PAGE ? `Songs ${from + 1} to ${Math.min(n, from + YT_PAGE)} of ${n}` : `${n} songs`));
    if (from + YT_PAGE < n) page('Later ›', 'Show the songs after these', from + YT_PAGE);
    if (yt.fullNote) foot.append(el('span', 'set-hint od-count', yt.fullNote));
    box.append(list, foot);
    const cur = list.querySelector('.od-track.on');
    if (cur) cur.scrollIntoView({ block: 'nearest' });
  }
  // P / tray play-pause reaches YouTube through its player messages; Spotify's own button does the rest
  function toggleOnline() {
    if (!onlineNow) return false;
    if (onlineNow.kind === 'youtube') {
      const playing = yt.state === 1 || yt.state === 3;
      ytSend(playing ? 'pauseVideo' : 'playVideo');
      toast(playing ? 'Paused.' : 'Playing.');
    } else toast('Use the play button in the Spotify player.');
    return true;
  }
  function onlineSection(pop) {
    pop.append(el('h3', null, 'YouTube & Spotify'), el('div', 'set-hint', 'These play online. Paste a playlist, album, track or video link.'));
    if (dockTucked()) {
      const show = el('button', 'btn', 'Show the player');
      show.id = 'od-show';
      show.onclick = () => tuckDock(false);
      pop.append(show);
    }
    for (const it of state.online) {
      if (pvGone(it.id, it.name)) continue; // a word rule on the streaming hide-list, while Private is on
      const row = el('div', 'mp-track mp-online' + (onlineNow && onlineNow.id === it.id ? ' on' : ''));
      const badge = el('span', 'mp-badge ' + it.kind, it.kind === 'spotify' ? 'Spotify' : 'YouTube');
      const name = el('span', 'mp-name', it.name);
      name.title = 'Double-click to rename';
      name.ondblclick = (e) => {
        e.stopPropagation();
        askName({ heading: 'Rename', name: it.name, maxLength: 80, onSave: (n) => { it.name = n; save(); renderMusic(); } });
      };
      const x = el('button', 'icon-btn', '✕');
      x.title = 'Remove';
      x.onclick = (e) => {
        e.stopPropagation();
        state.online = state.online.filter((y) => y !== it);
        if (onlineNow && onlineNow.id === it.id) stopOnline();
        save(); renderMusic();
      };
      row.append(badge, name, x);
      row.onclick = () => playOnline(it);
      pop.append(row);
    }
    const add = el('div', 'mp-add-online');
    const inp = el('input', 'plain-input');
    inp.placeholder = 'Paste a YouTube or Spotify link';
    const btn = el('button', 'btn', 'Add');
    const go = () => {
      const it = parseOnline(inp.value);
      if (!it) return toast('That isn’t a YouTube or Spotify link I can play.');
      it.id = uid();
      state.online.push(it);
      save();
      renderMusic();
      playOnline(it);
    };
    btn.onclick = go;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    add.append(inp, btn);
    pop.append(add);
  }
  function wireOnline() {
    $('#od-close').onclick = () => { stopOnline(); stageCheck(); };
    $('#od-min').onclick = () => $('#online-dock').classList.toggle('mini');
    $('#od-stage').onclick = () => stageYoutube(); // 2.8, 61-stage.js
    $('#od-hide').onclick = () => tuckDock(true);
    wireDockDrag();
    window.addEventListener('resize', placeDock);
    window.addEventListener('message', ytOnMessage);
    if (api && api.onPlayerMsg) api.onPlayerMsg(onPlayerMsg);
    window.heliumDiagnostics.player = () => ({ ready: player.ready, remote: !!(yt.frame && yt.frame.remote), pong: player.pong });
    window.heliumDiagnostics.youtubePage = (dir) => ytPage(dir);
    window.heliumDiagnostics.youtube = () => ({ base: yt.base, ready: yt.ready, list: yt.list.length, index: yt.index, state: yt.state, log: [...yt.log], full: yt.full ? yt.full.ids.length : 0, first: yt.full ? yt.full.ids[0] : '', view: yt.view, note: yt.fullNote, failed: !!yt.fullFailed, trail: yt.fullTrail || '' });
    $('#od-app').onclick = () => {
      if (!onlineNow || onlineNow.kind !== 'spotify' || !api) return;
      const [type, id] = onlineNow.ref.split('/');
      api.openExternal(`spotify:${type}:${id}`).catch(() => api.openExternal(`https://open.spotify.com/${onlineNow.ref}`));
    };
    // a local station starting takes over from the online player
    Music.onChange((st) => { if (st.playing && onlineNow) stopOnline(); });
  }

