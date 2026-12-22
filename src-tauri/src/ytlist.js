// Runs inside the hidden "ytlist" window on youtube.com's playlist page (ytlist.rs).
// It reads the songs the page already has, then asks YouTube for the next pages from inside the
// page, the way the page itself does when you scroll, so YouTube's own session details go with
// each request. Results leave by "navigating" to helium-ytlist.invalid, which the app catches and
// cancels: this page never gets any access to the app.
(() => {
  'use strict';
  const RESULT = 'https://helium-ytlist.invalid/r';
  const MAX = 5000; // songs
  const PAGES = 80; // follow-up requests
  const PART = 150; // songs per message to the app
  const SPARES = 3; // other links tried when the list's own link is missing or answers with no songs
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ready = (fn) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn());

  // YouTube's cookie question (consent.youtube.com in the UK and EU): answer "Reject all"
  if (/^consent\.(youtube\.com|google\.[a-z.]+)$/.test(location.hostname)) {
    // first, the cookie that says "rejected" (what Reject all sets), then straight on to the playlist
    try {
      if (/(^|\.)youtube\.com$/.test(location.hostname)) document.cookie = 'SOCS=CAI; domain=.youtube.com; path=/; max-age=31536000; Secure; SameSite=Lax';
      const next = new URL(location.href).searchParams.get('continue');
      if (next && /^https:\/\/(www\.|m\.)?youtube\.com\/playlist/.test(next) && document.cookie.includes('SOCS=')) { location.replace(next); return; }
    } catch { /* fall back to pressing the button */ }
    let tries = 0;
    const reject = () => {
      const b = [...document.querySelectorAll('button, input[type=submit]')]
        .find((x) => /reject/i.test(`${x.textContent || ''} ${x.value || ''} ${x.getAttribute('aria-label') || ''}`));
      if (b) b.click(); else if (++tries < 40) setTimeout(reject, 500);
    };
    ready(reject);
    return;
  }
  if (location.pathname !== '/playlist') return;
  // on YouTube itself: the cookie question answered in advance, for any page that follows
  try { if (!document.cookie.includes('SOCS=')) document.cookie = 'SOCS=CAI; domain=.youtube.com; path=/; max-age=31536000; Secure; SameSite=Lax'; } catch { /* not needed for reading */ }

  const out = [], seen = new Set();
  const text = (t) => (!t ? '' : typeof t === 'string' ? t : t.simpleText || t.content || (t.runs || []).map((r) => r.text).join(''));
  const add = (id, title) => {
    if (typeof id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(id) && !seen.has(id) && out.length < MAX) { seen.add(id); out.push([id, text(title).slice(0, 300)]); }
  };
  const isSong = (x) => !!(x && (x.playlistVideoRenderer || (x.lockupViewModel && /VIDEO/.test(String(x.lockupViewModel.contentType || 'VIDEO')))));
  // "continue from here" tokens of one page: `list` are those at the end of a list of songs (the
  // playlist's own), `other` every other one. 2.7 test 3: the newest token of the whole page was
  // used, which on the live site belongs to something else, so page 2 came back with no songs.
  let list = [], other = [];
  function tokenIn(o, depth) {
    if (!o || typeof o !== 'object' || depth > 12) return null;
    if (o.continuationCommand && typeof o.continuationCommand.token === 'string') return o.continuationCommand.token;
    for (const k of Object.keys(o)) { const t = tokenIn(o[k], depth + 1); if (t) return t; }
    return null;
  }
  function walk(o, depth) {
    if (!o || typeof o !== 'object' || depth > 80) return;
    if (Array.isArray(o)) {
      const songs = o.some(isSong);
      for (const x of o) {
        if (songs && x && x.continuationItemRenderer) { const t = tokenIn(x.continuationItemRenderer, 0); if (t) list.push(t); }
        walk(x, depth + 1);
      }
      return;
    }
    const v = o.playlistVideoRenderer;
    if (v) add(v.videoId, v.title);
    const l = o.lockupViewModel;
    if (l && /VIDEO/.test(String(l.contentType || 'VIDEO'))) add(l.contentId, l.metadata && l.metadata.lockupMetadataViewModel && l.metadata.lockupMetadataViewModel.title);
    if (o.continuationCommand && typeof o.continuationCommand.token === 'string') other.push(o.continuationCommand.token);
    for (const k of Object.keys(o)) if (k !== 'playlistVideoRenderer' && k !== 'lockupViewModel') walk(o[k], depth + 1);
  }
  // reads one page; returns the tokens to try next: the list's own first, then (only while no
  // page has worked yet) the others, newest first
  function read(o, anyToken) {
    list = []; other = [];
    walk(o, 0);
    const mine = list.length ? [list[list.length - 1]] : [];
    const spare = anyToken ? other.filter((t) => !mine.includes(t)).reverse().slice(0, SPARES) : [];
    return [...mine, ...spare];
  }
  const keysOf = (o) => (o && typeof o === 'object' ? Object.keys(o).slice(0, 6).join(', ') : typeof o);
  const cfg = (k) => {
    try { const c = window.ytcfg; return c && (typeof c.get === 'function' ? c.get(k) : (c.data_ || {})[k]); } catch { return undefined; }
  };
  const b64 = (s) => { const bytes = new TextEncoder().encode(s); let bin = ''; for (const x of bytes) bin += String.fromCharCode(x); return btoa(bin); };
  async function finish(err, complete) {
    const parts = Math.max(1, Math.ceil(out.length / PART));
    for (let i = 0; i < parts; i++) {
      location.href = `${RESULT}?i=${i}&n=${parts}&c=${complete ? 1 : 0}&e=${encodeURIComponent(String(err || '').slice(0, 200))}#${b64(JSON.stringify(out.slice(i * PART, (i + 1) * PART)))}`;
      await sleep(250);
    }
  }
  // a progress note for Helium (the navigation is cancelled by Helium; nothing is loaded)
  async function ping(msg) { location.href = `${RESULT}?p=${encodeURIComponent(String(msg).slice(0, 150))}`; await sleep(60); }
  async function run() {
    let data = null, err = '';
    await ping(`on ${location.hostname}${location.pathname}: “${(document.title || '').slice(0, 60)}”`);
    // YouTube puts the list in the page itself, so a page that has loaded without it will not get it
    // later: stop 3 s after loading (a cookie question, an error page) rather than after 20 s
    for (let k = 0, after = 0; k < 80 && !(data = window.ytInitialData) && after < 12; k++) { await sleep(250); if (document.readyState === 'complete') after++; }
    if (!data) return finish(document.title ? `YouTube showed “${document.title.slice(0, 80)}” instead of the playlist.` : 'YouTube did not send the playlist.', false);
    let queue = read(data, true);
    if (!out.length) { const alert = text(((data.alerts || [])[0] || {}).alertRenderer && data.alerts[0].alertRenderer.text); return finish(alert ? `YouTube says: ${alert.slice(0, 120)}` : 'The playlist page had no songs in it (it may be private).', false); }
    if (!queue.length && out.length >= 100) err = 'YouTube gave no way to read past the first page.';
    await ping(`first page read: ${out.length} songs${queue.length ? `, more to come (${list.length ? 'the list’s own link' : `${queue.length} other links to try`})` : ''}`);
    let pages = 0, empty = 0, worked = false;
    while (queue.length && out.length < MAX && pages < PAGES) {
      const t = queue.shift();
      pages++;
      try {
        const key = cfg('INNERTUBE_API_KEY'), version = cfg('INNERTUBE_CLIENT_VERSION') || '', visitor = cfg('VISITOR_DATA');
        const headers = { 'Content-Type': 'application/json', 'X-Youtube-Client-Name': String(cfg('INNERTUBE_CONTEXT_CLIENT_NAME') || 1), 'X-Youtube-Client-Version': String(version) };
        if (visitor) headers['X-Goog-Visitor-Id'] = String(visitor);
        const context = cfg('INNERTUBE_CONTEXT') || { client: { clientName: 'WEB', clientVersion: version, hl: 'en' } };
        const r = await fetch(`/youtubei/v1/browse?prettyPrint=false${key ? `&key=${encodeURIComponent(key)}` : ''}`, { method: 'POST', credentials: 'include', headers, body: JSON.stringify({ context, continuation: t }) });
        if (!r.ok) { err = `YouTube answered ${r.status} for page ${pages + 1}.`; if (!queue.length) break; continue; }
        const j = await r.json();
        const before = out.length;
        const next = read(j, !worked);
        if (out.length > before) {
          worked = true; err = '';
          queue = next;
          await ping(`page ${pages + 1} read: ${out.length} songs so far`);
        } else {
          // an answer with no songs: try the next link, and say what the answer held
          empty++;
          err = `YouTube’s answer for page ${pages + 1} had no songs (it held: ${keysOf(j)}).`;
          await ping(`page ${pages + 1}: no songs in the answer (${keysOf(j)}); ${queue.length} other links left`);
          if (empty > SPARES) break;
        }
      } catch (e) { err = `Page ${pages + 1} could not be read (${(e && e.message) || e}).`; break; }
    }
    return finish(err, !queue.length && !err && out.length < MAX);
  }
  ready(() => { run(); });
})();
