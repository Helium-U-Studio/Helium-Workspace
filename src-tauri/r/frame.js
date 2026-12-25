// The sealed frame that holds the built-in R (3.6.0). It has its own address (heliumr:, rbox.rs) and
// its own policy: it can load only from there, so nothing R does can reach Helium's page, its
// commands, its files or the internet. It speaks with Helium's page by messages only:
//   in:  { k: 'start', mounts, keep, pkgs }  { k: 'call', line }  { k: 'put', files: [{ path, bytes }] }
//        { k: 'read', ask, path }  { k: 'end' }
//   out: { k: 'state', state: 'loading' | 'ready' | 'failed', why }  { k: 'out', text }
//        { k: 'file', ask, bytes }
// Ownership: one webR worker at a time. `end` stops it at once, whatever it is doing; the page then
// starts another and hands back the variables it kept.
import { WebR, ChannelType } from '/webr/webr.js';

const OUT_MS = 40; // what R prints is sent on this often, in one piece
const RUN_CHARS_MAX = 4e6; // plain text one run may print; messages for Helium always pass
// what R prints comes as it is printed. webR's own way is to hold it back until the call is over
const LIVE = { captureStreams: false, captureConditions: false, captureGraphics: false, withAutoprint: false };
let webR = null, turn = 0, text = [], timer = 0;

// only the page this frame is in is listened to, and it is the only one written to
const say = (m, move) => window.parent.postMessage(m, '*', move || []);
function flush() { clearTimeout(timer); timer = 0; if (text.length) { say({ k: 'out', text: text.join('') }); text = []; } }
function print(line) { text.push(line, '\n'); if (!timer) timer = setTimeout(flush, OUT_MS); }

// Runs inside R's worker: a loop that prints for ever would fill the memory of both sides before
// Stop could be pressed. After RUN_CHARS_MAX the rest is dropped where it is made.
// It also asks, four times a second while R works, whether Stop was pressed (rbox.rs, /app/stop):
// webR's own way needs shared memory, which a frame like this one is not given. R is then
// interrupted as by Ctrl+C, and keeps what it had made. "Asked" costs one small request.
const LIMIT = (n) => `(() => { const rt = globalThis.Module.webr, ask = ${JSON.stringify(new URL('/app/stop/', location.href).href)} + ${Number(n)}; let next = 0;
  rt.handleEvents = () => {
    const now = performance.now(); if (now < next) return; next = now + 250;
    let on = false; try { const x = new XMLHttpRequest(); x.open('GET', ask, false); x.send(); on = x.responseText === '1'; } catch { /* asked again soon */ }
    if (on) globalThis.Module._Rf_onintr();
  };
  return 0; })() + (() => { const send = globalThis.postMessage.bind(globalThis); let n = 0;
  globalThis.postMessage = (m, t) => {
    if (m && (m.type === 'stdout' || m.type === 'stderr') && typeof m.data === 'string') {
      if (m.data.includes('\\u0001{"t":"start"')) n = 0;
      else if (!m.data.includes('\\u0001')) { n += m.data.length; if (n > ${RUN_CHARS_MAX}) { if (n - m.data.length <= ${RUN_CHARS_MAX}) send({ type: 'stdout', data: '\\u0001{"t":"toomuch"}\\u0002' }); return; } }
    }
    send(m, t); };
  return 0; })()`;

async function start({ n, mounts, keep, pkgs }) {
  end();
  const mine = ++turn;
  say({ k: 'state', state: 'loading' });
  try {
    const r = new WebR({ baseUrl: new URL('/webr/', location.href).href, repoUrl: new URL('/repo', location.href).href, channelType: ChannelType.PostMessage, interactive: false });
    webR = r;
    let greeting = true; // R's own welcome is not repeated in Helium's console
    (async () => {
      for await (const m of r.stream()) {
        if (mine !== turn) return;
        if (greeting) continue;
        if (m.type === 'stdout' || m.type === 'stderr') print(String(m.data));
      }
    })();
    await r.init();
    if (mine !== turn) return;
    await r.FS.writeFile('/tmp/helium.R', new Uint8Array(await (await fetch('/app/helium.R')).arrayBuffer()));
    if (keep) await r.FS.writeFile('/tmp/keep.RData', keep);
    await r.evalRVoid(`webr::eval_js(${JSON.stringify(LIMIT(n))})`);
    greeting = false;
    await r.evalRVoid('source("/tmp/helium.R", local = new.env(), encoding = "UTF-8")', LIVE);
    if (mounts && mounts.length) await call(`.hw$mount(c(${mounts.map((n) => JSON.stringify(n)).join(',')}))`);
    if (keep || (pkgs && pkgs.length)) await call(`.hw$restore("/tmp/keep.RData", c(${(pkgs || []).map((n) => JSON.stringify(n)).join(',')}))`);
    if (mine !== turn) return;
    flush();
    say({ k: 'state', state: 'ready' });
  } catch (e) { if (mine === turn) { flush(); say({ k: 'state', state: 'failed', why: String(e && e.message || e) }); } }
}
async function call(line) {
  const r = webR, mine = turn;
  if (!r) return;
  try { await r.evalRVoid(line, LIVE); } catch (e) { if (mine === turn) print(`\u0001${JSON.stringify({ t: 'broke', m: String(e && e.message || e) })}\u0002`); }
}
function end() { turn++; flush(); if (webR) { try { webR.close(); } catch { /* it had not started yet */ } webR = null; } }

window.addEventListener('message', async (e) => {
  if (e.source !== window.parent || !e.data) return;
  const m = e.data, r = webR;
  if (m.k === 'start') start(m);
  else if (m.k === 'end') end();
  else if (!r) return;
  else if (m.k === 'call') call(String(m.line));
  else if (m.k === 'put') for (const f of m.files) { try { await r.FS.writeFile(f.path, f.bytes); } catch (x) { print(`\u0001${JSON.stringify({ t: 'broke', m: `${f.path}: ${x && x.message || x}` })}\u0002`); } }
  else if (m.k === 'read') { let bytes = null; try { bytes = await r.FS.readFile(m.path); } catch { /* it is gone: null says so */ } say({ k: 'file', ask: m.ask, bytes }, bytes ? [bytes.buffer] : []); }
});
say({ k: 'state', state: 'here' });
