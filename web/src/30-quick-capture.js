  // ---------- quick capture ----------
  // Ctrl + Alt + H from any program (while the app is running) brings up one box. Text with a
  // time in it ("tomorrow 9am call the lab") becomes a reminder; anything else becomes a task
  // with no date. Saving puts the window back where it was: hidden in the tray, or minimised.
  const QUICK_HINT = 'Enter saves. A time in the text makes it a reminder; otherwise it becomes a task.';
  let quickRestore = ''; // how the window was before the hotkey: 'hide', 'minimize' or ''
  let quickHotkeyNote = ''; // why the hotkey is not working, shown in Settings

  const quickRead = () => Remind.parse($('#qc-input').value, new Date());
  function openQuick(restore) {
    if (PANE) return paneAsk('openQuick', restore);
    quickRestore = restore === 'hide' || restore === 'minimize' ? restore : '';
    $('#qc-input').value = '';
    $('#qc-hint').textContent = QUICK_HINT;
    $('#qc-overlay').hidden = false;
    $('#qc-input').focus();
  }
  function closeQuick() {
    if ($('#qc-overlay').hidden) return;
    $('#qc-overlay').hidden = true;
    if (api && quickRestore) api.quickCaptureDone(quickRestore).catch(() => { /* the window simply stays up */ });
    quickRestore = '';
  }
  function saveQuick() {
    const raw = $('#qc-input').value.trim();
    if (!raw) return closeQuick();
    const p = quickRead();
    if (p.at && p.text) {
      const r = addReminder(p.text, p.at, p.repeat);
      toast(`Reminder set: ${remindWhen(Remind.next({ at: r.at, repeat: r.repeat }, Date.now()) || p.at)}.`);
    } else {
      const now = new Date().toISOString();
      state.events.push({ id: uid(), type: 'task', title: raw.slice(0, 200), start: null, end: null, allDay: true, color: null, category: null,
        repeat: { freq: 'none' }, reminder: null, notes: '', exceptions: [], checklist: [], done: [], created: now, updated: now });
      save();
      undoable('Added to your tasks.');
    }
    render();
    closeQuick();
  }
  async function applyQuickHotkey() {
    if (!api || !api.quickCaptureSet) return;
    try { await api.quickCaptureSet(!!state.settings.quickCapture); quickHotkeyNote = ''; }
    catch (e) { quickHotkeyNote = `Not working: ${String(e && e.message || e)} Close that program, then switch this off and on.`; }
  }
  function wireQuick() {
    $('#qc-form').addEventListener('submit', (e) => { e.preventDefault(); saveQuick(); });
    $('#qc-cancel').onclick = closeQuick;
    $('#qc-overlay').addEventListener('mousedown', (e) => { if (e.target === $('#qc-overlay')) closeQuick(); });
    $('#qc-input').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeQuick(); } });
    $('#qc-input').addEventListener('input', () => {
      const p = quickRead();
      $('#qc-hint').textContent = !$('#qc-input').value.trim() ? QUICK_HINT
        : p.at && p.text ? `Reminder: ${remindWhen(Remind.next({ at: Remind.fmtLocal(p.at), repeat: p.repeat }, Date.now()) || p.at)} · ${REPEAT_LABEL[p.repeat]}`
        : 'Task with no date';
    });
    if (api && api.onQuickCapture) api.onQuickCapture((restore) => openQuick(restore));
    applyQuickHotkey();
  }
