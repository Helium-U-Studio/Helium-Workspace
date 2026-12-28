  // ---------- undo / redo: Ctrl + Z and Ctrl + Y (or Ctrl + Shift + Z) ----------
  // Every saved change is a step. Changes close together (typing, dragging) become one step, and
  // things that change nothing you'd notice (which note is in front, timestamps) are left out.
  // What is undoable: events, tasks, cards, boards, categories, notes and their links, alarms,
  // reminders, the library list and Life Notes. Settings and which view is open are not: they
  // are one click to change back, and undoing them would be a surprise.
  const UNDO_STEPS = 80;
  // Each step is a copy of the data as text, so big data would make 80 steps heavy. Steps are
  // dropped, oldest first, once they add up to more than this many characters (about 32 MB of
  // memory). At least one step back is always kept.
  const UNDO_MAX_CHARS = 16 * 1024 * 1024;
  let past = [], future = [], present = null, historyTimer = 0, restoring = false, pastChars = 0;
  // fields that change without the user doing anything worth a step: which note is in front,
  // timestamps, and when an alarm or reminder last fired or was snoozed
  const NOT_A_STEP = new Set(['z', 'updated', 'shaped', 'last', 'snoozeUntil']);
  // what a step is compared by, straight from the data
  const historyKeyNow = () => JSON.stringify(snapshotData(), (k, v) => (NOT_A_STEP.has(k) ? undefined : v));
  function pushPast(step) {
    past.push(step);
    pastChars += step.snap.length;
    while (past.length > 1 && (past.length > UNDO_STEPS || pastChars > UNDO_MAX_CHARS)) pastChars -= past.shift().snap.length;
  }
  // read-only numbers for the in-app tests and for checking memory use by hand
  window.heliumDiagnostics = { citations: (kind) => (kind === 'bib' ? window.Refs.toBibtex : window.Refs.toRis)(citeItems()), history: () => ({ steps: past.length, chars: pastChars, redo: future.length, maxSteps: UNDO_STEPS, maxChars: UNDO_MAX_CHARS }) };
  // for the tests and for measuring by hand: what one save costs the page now, in ms
  window.heliumDiagnostics.saveCost = () => { const t = (fn) => { const a = performance.now(); fn(); return Math.round(performance.now() - a); }; return { undoCopy: t(() => { snapshot(); historyKeyNow(); }), oldUndoCopy: t(() => { const sn = snapshot(); JSON.stringify(JSON.parse(sn), (k, v) => (NOT_A_STEP.has(k) ? undefined : v)); }), buildData: t(() => JSON.stringify(dataDoc())), chars: JSON.stringify(dataDoc()).length }; };
  function recordHistory() {
    clearTimeout(historyTimer);
    historyTimer = 0;
    const [snap, key] = slow('undo: copy the data', () => [snapshot(), historyKeyNow()]);
    if (!present) { present = { snap, key }; return; }
    if (key === present.key) { present.snap = snap; return; }
    pushPast(present);
    present = { snap, key };
    future = [];
  }
  const scheduleHistory = () => { if (!restoring) { clearTimeout(historyTimer); historyTimer = setTimeout(recordHistory, 450); } };
  // Starts afresh: nothing before now can be undone (when something is locked or opened, 41c-boxes.js)
  function historyReset() { clearTimeout(historyTimer); historyTimer = 0; past = []; future = []; pastChars = 0; present = null; recordHistory(); }
  function applySnapshot(snap) {
    restoring = true;
    // a reminder that already fired must not fire again because an older copy came back
    const fired = new Map(state.reminders.map((r) => [r.id, r.last || 0]));
    Object.assign(state, JSON.parse(snap));
    for (const r of state.reminders) r.last = Math.max(r.last || 0, fired.get(r.id) || 0);
    if (typeof noteSel !== 'undefined') noteSel.clear();
    save();
    render();
    restoring = false;
  }
  function undo() {
    if (PANE) return paneAsk('undo');
    if (historyTimer) recordHistory();
    if (!past.length) return toast('Nothing to undo.');
    future.push(present);
    present = past.pop();
    pastChars -= present.snap.length;
    applySnapshot(present.snap);
    toast('Undone. Ctrl + Y redoes it.'); nar('undo');
  }
  function redo() {
    if (PANE) return paneAsk('redo');
    if (historyTimer) recordHistory();
    if (!future.length) return toast('Nothing to redo.');
    pushPast(present);
    present = future.pop();
    applySnapshot(present.snap);
    toast('Redone.');
  }

