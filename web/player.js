// The page of the separate YouTube player window (see src-tauri/src/player.rs).
// It holds YouTube's embedded player and passes messages both ways: commands from Helium
// Workspace go into the player; what YouTube's player says goes back. It takes commands only
// from its own Rust side, loads only YouTube's embed address, and passes on only messages
// from its own YouTube frame.
(() => {
  'use strict';
  const T = window.__TAURI__;
  if (!T) return;
  const ORIGINS = ['https://www.youtube-nocookie.com', 'https://www.youtube.com'];
  const EMBED = 'https://www.youtube-nocookie.com/embed/';
  const frameBox = document.getElementById('frame');
  const note = document.getElementById('note');
  let frame = null;
  const reply = (msg) => T.core.invoke('player_reply', { msg }).catch(() => { /* Helium has gone; this window closes with it */ });
  function load(src) {
    if (typeof src !== 'string' || !src.startsWith(EMBED)) return;
    const f = document.createElement('iframe');
    f.src = src;
    f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.title = 'YouTube';
    frameBox.replaceChildren(f);
    frame = f;
    note.hidden = true;
    reply({ kind: 'loaded' });
  }
  function stop() {
    frameBox.replaceChildren();
    frame = null;
    note.hidden = false;
  }
  // "ready" only once the listener is in place, so no command is missed
  T.event.listen('player-cmd', (e) => {
    const m = e.payload || {};
    if (m.kind === 'load') load(m.src);
    else if (m.kind === 'post' && frame && frame.contentWindow && typeof m.data === 'string') frame.contentWindow.postMessage(m.data, '*');
    else if (m.kind === 'stop') stop();
    else if (m.kind === 'ping') reply({ kind: 'pong' });
  }).then(() => reply({ kind: 'ready' }));
  window.addEventListener('message', (e) => {
    if (!frame || e.source !== frame.contentWindow || !ORIGINS.includes(e.origin)) return;
    reply({ kind: 'msg', origin: e.origin, data: typeof e.data === 'string' ? e.data : JSON.stringify(e.data) });
  });
})();
