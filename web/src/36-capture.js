  // ---------- built-in screen capture (Widgets → Tools) ----------
  // A picture of the screen, or a recording with the computer's sound if you tick "share
  // audio" in the system's picker. The system asks which screen or window first, every time;
  // the app cannot capture anything without that. Results go into the Library.
  const CAPTURE_MAX_MS = 30 * 60 * 1000; // recordings stop by themselves after 30 minutes
  const CAPTURE_WAIT_MS = 4000; // how long a screenshot waits for the first frame
  const cap = { stream: null, rec: null, chunks: [], started: 0, timer: 0 };
  const capStamp = () => { const d = new Date(); return `${R.fmtDate(d)} ${R.pad(d.getHours())}.${R.pad(d.getMinutes())}.${R.pad(d.getSeconds())}`; };
  function capStop() {
    if (cap.stream) for (const t of cap.stream.getTracks()) t.stop();
    clearInterval(cap.timer);
    Object.assign(cap, { stream: null, timer: 0 });
    $('#cap-pill').hidden = true;
  }
  async function capKeep(blob, name) {
    try {
      const saved = await api.librarySave(new File([blob], name, { type: blob.type }));
      addLibraryFiles([saved]);
      toast(`Saved to your Library: “${name}”`, { label: 'Open', fn: () => { setMode('library'); libUI.tab = 'shelves'; renderLibrary(); } });
      return true;
    } catch (e) { toast('Could not save it: ' + (e && e.message || e)); return false; }
  }
  async function capAsk(audio) {
    if (!api) { toast('Screen capture needs the desktop app.'); return null; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) { toast('This computer’s web view can’t capture the screen. Use the Snipping Tool button instead.'); return null; }
    try { return await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio }); }
    catch (e) { if (e && e.name !== 'NotAllowedError' && e.name !== 'AbortError') toast(`Could not capture the screen (${e && e.name || 'refused'}).`); return null; }
  }
  async function captureShot() {
    if (cap.stream) return toast('A screen recording is already running.');
    const stream = await capAsk(false);
    if (!stream) return;
    cap.stream = stream;
    try {
      const v = el('video');
      v.muted = true;
      v.srcObject = stream;
      // wait for the first real frame, but never for ever (a stream can stay blank)
      const frame = new Promise((r) => { if (v.readyState >= 2) r(); else v.addEventListener('loadeddata', r, { once: true }); });
      await Promise.race([v.play().then(() => frame), new Promise((r) => setTimeout(r, CAPTURE_WAIT_MS))]);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (!v.videoWidth) { v.srcObject = null; capStop(); return toast('The screen picture came out empty. Try again, or use the Snipping Tool button.'); }
      const c = el('canvas');
      c.width = v.videoWidth || 1; c.height = v.videoHeight || 1;
      c.getContext('2d').drawImage(v, 0, 0);
      v.srcObject = null;
      capStop();
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      if (!blob) return toast('The picture came out empty.');
      await capKeep(blob, `Screenshot ${capStamp()}.png`);
    } catch (e) { capStop(); toast('Could not take the picture: ' + (e && e.message || e)); }
  }
  async function captureRecord() {
    if (cap.stream) return toast('A screen recording is already running.');
    if (typeof MediaRecorder === 'undefined') return toast('This computer’s web view can’t record the screen. Use the Snipping Tool button instead.');
    const stream = await capAsk(true);
    if (!stream) return;
    const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
    let rec;
    try { rec = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream); } catch (e) { for (const t of stream.getTracks()) t.stop(); return toast('Could not start recording: ' + (e && e.message || e)); }
    Object.assign(cap, { stream, rec, chunks: [], started: Date.now() });
    const sound = stream.getAudioTracks().length > 0;
    rec.ondataavailable = (e) => { if (e.data && e.data.size) cap.chunks.push(e.data); };
    rec.onstop = async () => {
      const chunks = cap.chunks, mime = rec.mimeType || type || 'video/webm';
      cap.rec = null; cap.chunks = [];
      capStop();
      if (chunks.length) await capKeep(new Blob(chunks, { type: mime }), `Screen recording ${capStamp()}.${/mp4/.test(mime) ? 'mp4' : 'webm'}`);
    };
    // pressing "Stop sharing" in the system's own bar ends it too
    for (const t of stream.getVideoTracks()) t.addEventListener('ended', () => { if (cap.rec && cap.rec.state !== 'inactive') cap.rec.stop(); });
    rec.start(1000);
    $('#cap-sound').textContent = sound ? 'with sound' : 'no sound';
    $('#cap-pill').hidden = false;
    const tick = () => { const ms = Date.now() - cap.started; $('#cap-time').textContent = fmtSw(ms, false); if (ms >= CAPTURE_MAX_MS && cap.rec) { toast('Recording stopped at 30 minutes.'); cap.rec.stop(); } };
    cap.timer = setInterval(tick, 500);
    tick();
  }
  function wireCapture() {
    $('#cap-stop').onclick = () => { if (cap.rec && cap.rec.state !== 'inactive') cap.rec.stop(); else capStop(); };
    window.heliumDiagnostics.capture = () => ({ recording: !!cap.rec, stream: !!cap.stream, timer: !!cap.timer });
  }
