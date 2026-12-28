  // ---------- standalone reminders: "remind me at 5pm to call the dentist" ----------
  // They live in the clock panel beside Alarms. An alarm rings until you stop it; a reminder is
  // a notification and a card with Snooze. Times and repeats are worked out in web/remind.js.
  const REMIND_CHECK_MS = 5000; // how often due reminders are looked for
  const REMIND_LATE_MS = 2 * MIN; // later than this, it is shown as missed (computer off or asleep)
  const REMIND_DONE_KEEP = 100; // finished one-off reminders kept in the list
  const REMIND_TEXT_MAX = 200;
  const REPEAT_LABEL = { none: 'Once', daily: 'Every day', weekdays: 'Every weekday', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' };
  let remindEdit = null; // the reminder being edited in the panel: a copy, or { id: null, … } for a new one

  const remindNext = (r, from = Date.now()) => (r.done ? null : Remind.next(r, Math.max(from, r.last || 0)));
  function remindWhen(d) {
    const day = relDay(d);
    return `${day ? day + ' ' : `${DOW_SHORT_JS[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''} `}${tm(d)}`;
  }
  // for the lists only: while Private is on, a reminder a word rule hits is not shown (it still fires)
  const upcomingReminders = () => state.reminders.filter((r) => !pvGone(r.id, r.text))
    .map((r) => ({ r, at: r.snoozeUntil ? new Date(r.snoozeUntil) : remindNext(r) }))
    .filter((x) => x.at)
    .sort((a, b) => a.at - b.at);

  function addReminder(text, at, repeat) {
    const r = { id: uid(), text: text.slice(0, REMIND_TEXT_MAX), at: Remind.fmtLocal(at), repeat, done: false, last: Date.now(), snoozeUntil: null, created: new Date().toISOString() };
    state.reminders.push(r);
    pruneReminders();
    save();
    return r;
  }
  // keep the list bounded: only the most recent finished one-offs stay
  function pruneReminders() {
    const done = state.reminders.filter((r) => r.done && !r.snoozeUntil).sort((a, b) => (b.last || 0) - (a.last || 0));
    if (done.length > REMIND_DONE_KEEP) {
      const drop = new Set(done.slice(REMIND_DONE_KEEP).map((r) => r.id));
      state.reminders = state.reminders.filter((r) => !drop.has(r.id));
    }
  }
  function deleteReminder(id) {
    const before = snapshot();
    const r = state.reminders.find((x) => x.id === id);
    if (!r) return;
    state.reminders = state.reminders.filter((x) => x.id !== id);
    removeAlert('remind|' + id);
    save();
    repaintReminders();
    undoable(`Deleted reminder “${r.text}”`, before);
  }

  function checkStandaloneReminders() {
    const now = Date.now();
    let changed = false;
    for (const r of state.reminders) {
      if (r.snoozeUntil && r.snoozeUntil <= now) {
        r.snoozeUntil = null;
        changed = true;
        fireReminder(r, new Date(now), false);
        continue;
      }
      if (r.done) continue;
      const occ = Remind.due(r, r.last || 0, now);
      if (!occ) continue;
      r.last = occ.getTime();
      if (r.repeat === 'none' || !Remind.next(r, r.last)) r.done = true;
      changed = true;
      fireReminder(r, occ, now - occ.getTime() > REMIND_LATE_MS);
    }
    if (changed) { save(); repaintReminders(); }
  }

  // scripted tests: a one-off reminder going off now, as if it were due
  window.heliumDiagnostics.fireReminderNow = (text) => fireReminder({ id: 'test', text, repeat: 'none' }, new Date(), false);
  function fireReminder(r, when, missed) {
    petReact(missed ? 'You missed one…' : 'Reminder!');
    // 3.0.1 test 4: always a message, never a bare title
    const body = missed ? `It was due ${remindWhen(when)}.` : r.repeat !== 'none' ? `${REPEAT_LABEL[r.repeat]} · due ${remindWhen(when)}.` : `Due ${remindWhen(when)}.`;
    const title = `${missed ? 'Missed reminder' : 'Reminder'}: ${r.text}`;
    if (state.settings.notify) {
      if (api) api.notify({ title, body }).catch(() => {});
      else if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
    }
    if (!state.settings.inApp) return;
    remindCard(r, missed, when, body);
  }
  function remindCard(r, missed, when, body) {
    if (pvAlert(() => remindCard(r, missed, when, body))) return; // Stream privacy holding: later
    const key = 'remind|' + r.id;
    removeAlert(key);
    const card = el('div', 'alert'); narUI.alert = Date.now();
    card.dataset.key = key;
    card._pvRebuild = PV.on ? () => remindCard(r, missed, when, body) : null;
    const bar = el('span', 'bar');
    bar.style.background = 'var(--accent)';
    const actions = el('div', 'a-actions');
    const ok = el('button', 'btn primary', 'Done');
    ok.onclick = () => card.remove();
    const snooze = el('button', 'btn', 'Snooze');
    snooze.title = `Remind me again in ${state.settings.snooze} minutes`;
    snooze.onclick = () => {
      card.remove();
      const fresh = state.reminders.find((x) => x.id === r.id);
      if (!fresh) return;
      fresh.snoozeUntil = Date.now() + state.settings.snooze * MIN; nar('snooze');
      save();
      repaintReminders();
      toast(`Snoozed until ${tm(new Date(fresh.snoozeUntil))}`);
    };
    actions.append(ok, snooze);
    card.append(bar, el('div', 'a-kind', pvCardKind(missed ? 'Missed reminder' : 'Reminder')), el('div', 'a-title', pvCardText(r.text)), el('div', 'a-when', pvCardText(body || remindWhen(when))), actions);
    const box = $('#alerts');
    box.append(card);
    while (box.children.length > 4) box.firstElementChild.remove();
  }

  function repaintReminders() {
    if (!$('#alarm-pop').hidden && clockTab === 'reminders') renderAlarms();
    paintWidgets();
  }
  // Opens the clock panel on Reminders; with a reminder, straight into editing it.
  function openReminders(r) {
    if (PANE) return paneAsk('openReminders', r);
    openAlarms(true, 'reminders');
    if (r) { remindEdit = { ...r }; renderAlarms(); }
  }

  function renderReminders(pop) {
    const head = el('div', 'mp-head');
    const now = el('div', 'mp-now');
    const up = upcomingReminders();
    now.append(el('div', 'mp-title', 'Reminders'), el('div', 'set-hint', up.length ? `Next: ${up[0].r.text} · ${remindWhen(up[0].at)}` : 'Pop up while Helium Workspace is open or in the tray'));
    head.append(now);
    pop.append(head);
    if (remindEdit) return pop.append(reminderEditor());

    // quick add: type it the way you would say it
    const form = el('form', 'rm-quick');
    const input = el('input', 'plain-input');
    input.id = 'rm-input';
    input.placeholder = 'Remind me… e.g. call mum at 5pm';
    input.maxLength = REMIND_TEXT_MAX + 60;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'New reminder');
    const add = el('button', 'btn primary', 'Add');
    add.type = 'submit';
    const preview = el('div', 'set-hint rm-preview', 'Try “in 20 min”, “tomorrow 9am”, “every weekday at 8:30”, “on 25 Dec”.');
    const read = () => Remind.parse(input.value, new Date());
    input.oninput = () => {
      const p = read();
      preview.textContent = !input.value.trim() ? 'Try “in 20 min”, “tomorrow 9am”, “every weekday at 8:30”, “on 25 Dec”.'
        : !p.text ? 'What should the reminder say?'
        : p.at ? `${remindWhen(Remind.next({ at: Remind.fmtLocal(p.at), repeat: p.repeat }, Date.now()) || p.at)} · ${REPEAT_LABEL[p.repeat]}`
        : 'No time found: press Enter to pick one.';
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      const p = read();
      if (!p.text) return toast('Type what to be reminded about.');
      if (!p.at) {
        // no time understood: open the editor with an hour from now filled in
        const t = new Date(Date.now() + 60 * MIN);
        t.setSeconds(0, 0);
        remindEdit = { id: null, text: p.text, at: Remind.fmtLocal(t), repeat: p.repeat };
        return renderAlarms();
      }
      const r = addReminder(p.text, p.at, p.repeat);
      renderAlarms();
      paintWidgets();
      toast(`Reminder set: ${remindWhen(remindNext(r) || p.at)}.`);
      const again = $('#rm-input');
      if (again) again.focus();
    };
    form.append(input, add);
    pop.append(form, preview);

    if (!up.length) pop.append(el('p', 'set-hint al-empty', 'No reminders yet.'));
    for (const { r, at } of up) {
      const row = el('div', 'al-row' + (r.snoozeUntil ? ' snoozed' : ''));
      const main = el('button', 'al-main rm-main');
      main.title = 'Edit';
      main.append(el('span', 'rm-text', r.text), el('span', 'al-info', `${remindWhen(at)}${r.snoozeUntil ? ' · snoozed' : r.repeat !== 'none' ? ' · ' + REPEAT_LABEL[r.repeat] : ''}`));
      main.onclick = () => { remindEdit = { ...r }; renderAlarms(); };
      const x = el('button', 'icon-btn', '✕');
      x.title = 'Delete this reminder';
      x.setAttribute('aria-label', `Delete reminder ${r.text}`);
      x.onclick = () => deleteReminder(r.id);
      row.append(main, x);
      pop.append(row);
    }
    const done = state.reminders.filter((r) => r.done && !r.snoozeUntil && !pvGone(r.id, r.text)).sort((a, b) => (b.last || 0) - (a.last || 0));
    if (done.length) {
      const fold = el('details', 'rm-done');
      fold.append(el('summary', null, `Done (${done.length})`));
      for (const r of done.slice(0, 20)) {
        const row = el('div', 'al-row off');
        row.append(el('span', 'rm-text al-info', r.text), el('span', 'al-info', r.last ? remindWhen(new Date(r.last)) : ''));
        fold.append(row);
      }
      const clear = el('button', 'btn ghost wg-mini', 'Clear done');
      clear.onclick = () => {
        const before = snapshot();
        state.reminders = state.reminders.filter((r) => !r.done || r.snoozeUntil);
        save();
        renderAlarms();
        undoable('Cleared finished reminders', before);
      };
      fold.append(clear);
      pop.append(fold);
    }
    setTimeout(() => { const i = $('#rm-input'); if (i && !document.activeElement.closest('#alarm-pop')) i.focus(); }, 0);
  }

  function reminderEditor() {
    const a = remindEdit;
    const box = el('div', 'al-edit');
    const text = el('input', 'plain-input');
    text.placeholder = 'Remind me to…';
    text.maxLength = REMIND_TEXT_MAX;
    text.value = a.text || '';
    text.setAttribute('aria-label', 'Reminder text');
    const when = el('input', 'plain-input');
    when.type = 'datetime-local';
    when.value = a.at;
    when.required = true;
    when.setAttribute('aria-label', 'When');
    const repeat = el('select', 'al-snooze');
    for (const k of Remind.REPEATS) repeat.append(new Option(REPEAT_LABEL[k], k));
    repeat.value = a.repeat || 'none';
    repeat.setAttribute('aria-label', 'Repeat');
    const foot = el('div', 'al-foot');
    const cancel = el('button', 'btn ghost', 'Cancel');
    cancel.onclick = () => { remindEdit = null; renderAlarms(); };
    const saveBtn = el('button', 'btn primary', 'Save');
    const commit = () => {
      const t = text.value.trim();
      const at = (when.value || '').slice(0, 16);
      if (!t) return toast('Type what to be reminded about.');
      if (!Remind.parts(at)) return toast('Pick a date and time.');
      const draft = { at, repeat: repeat.value };
      if (!Remind.next(draft, Date.now())) return toast('That time has already passed. Pick a later one.');
      if (a.id) {
        const r = state.reminders.find((x) => x.id === a.id);
        if (r) Object.assign(r, { text: t, at, repeat: repeat.value, done: false, last: Date.now(), snoozeUntil: null });
        save();
      } else addReminder(t, R.parse(at), repeat.value);
      remindEdit = null;
      renderAlarms();
      paintWidgets();
      toast(`Reminder set: ${remindWhen(Remind.next(draft, Date.now()))}.`);
    };
    saveBtn.onclick = commit;
    box.onkeydown = (e) => { if (e.key === 'Enter' && e.target !== repeat) { e.preventDefault(); commit(); } };
    foot.append(el('div', 'spacer'));
    if (a.id) {
      const del = el('button', 'btn danger', 'Delete');
      del.onclick = () => { remindEdit = null; deleteReminder(a.id); renderAlarms(); };
      foot.append(del);
    }
    foot.append(cancel, saveBtn);
    box.append(text, when, repeat, foot);
    setTimeout(() => text.focus(), 0);
    return box;
  }

  function remindersCard() {
    const up = upcomingReminders().slice(0, 4);
    const card = el('section', 'wg');
    const head = el('div', 'wg-head');
    const add = el('button', 'btn ghost wg-mini', '+ Reminder');
    add.onclick = () => { closeWidgets(); openReminders(); };
    head.append(el('h3', null, 'Reminders'), add);
    card.append(head);
    if (!up.length) card.append(el('p', 'set-hint', 'Nothing to remember right now.'));
    for (const { r, at } of up) {
      const row = el('button', 'wg-row wg-link');
      row.append(el('span', 'wg-ev', r.text), el('span', 'set-hint', remindWhen(at)));
      row.onclick = () => { closeWidgets(); openReminders(r); };
      card.append(row);
    }
    return card;
  }

  // First run only: reminders need the app running, so offer to start it with the computer.
  async function askAutostart() {
    if (!api || !api.getLogin || state.settings.autostartAsked) return;
    let on;
    try { on = await api.getLogin(); } catch { return; }
    const answered = () => { state.settings.autostartAsked = true; save(); };
    if (on) return answered();
    const mac = api.platform === 'darwin';
    const card = el('div', 'alert'); narUI.alert = Date.now();
    card.dataset.key = 'autostart';
    const bar = el('span', 'bar');
    bar.style.background = 'var(--accent)';
    const actions = el('div', 'a-actions');
    const yes = el('button', 'btn primary', 'Turn on');
    yes.onclick = async () => {
      card.remove();
      answered();
      try {
        const now = await api.setLogin(true);
        toast(now ? `Helium Workspace will start with ${mac ? 'your Mac' : 'Windows'}. Change it in Settings › App.` : 'Could not turn that on. Try Settings › App.');
      } catch { toast('Could not turn that on. Try Settings › App.'); }
    };
    const no = el('button', 'btn ghost', 'Not now');
    no.onclick = () => { card.remove(); answered(); };
    actions.append(yes, no);
    card.append(bar, el('div', 'a-kind', 'Reminders and alarms'), el('div', 'a-title', mac ? 'Open Helium Workspace at login?' : api && api.platform === 'win32' ? 'Start Helium Workspace with Windows?' : 'Start Helium Workspace when you log in?'),
      el('div', 'a-when', `Reminders and alarms only go off while the app is running (in the ${mac ? 'menu bar' : 'tray'} counts).`), actions);
    $('#alerts').append(card);
  }

  function wireReminders() {
    setInterval(checkStandaloneReminders, REMIND_CHECK_MS);
    checkStandaloneReminders(); // anything that came due while the app was closed
  }
