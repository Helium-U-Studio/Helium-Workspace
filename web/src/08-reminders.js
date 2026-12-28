  // ---------- reminders ----------
  let lastCheck = Date.now() - MIN; // catch anything due in the minute before launch
  const fired = new Map(); // reminder key -> when it fired; pruned so it can't grow forever
  let snoozed = []; // { at, occ }

  function reminderTime(o) {
    const base = o.ev.allDay ? new Date(o.start.getFullYear(), o.start.getMonth(), o.start.getDate(), 9, 0) : o.start;
    return base.getTime() - o.ev.reminder * MIN;
  }

  function checkReminders() {
    const now = Date.now();
    const evs = state.events.filter((e) => e.start && e.reminder != null);
    if (evs.length) {
      const occ = R.allOccurrences(evs, new Date(now - 2 * R.DAY), new Date(now + 8 * R.DAY));
      for (const o of occ) {
        const at = reminderTime(o);
        const key = o.key + '|' + o.ev.reminder;
        // Fire once; skip finished tasks and anything already over (e.g. after the PC slept).
        // Tasks stay "live" until the end of their due day.
        const over = isTask(o.ev) ? R.addDays(R.startOfDay(o.start), 1) <= now : o.end <= now;
        if (at > lastCheck && at <= now && !over && !isDone(o) && !fired.has(key)) {
          fired.set(key, now);
          remind(o);
        }
      }
    }
    // anything fired over 9 days ago can never match the look-back window again
    for (const [k, t] of fired) if (now - t > 9 * R.DAY) fired.delete(k);
    // snoozed reminders
    const due = snoozed.filter((s) => s.at <= now);
    snoozed = snoozed.filter((s) => s.at > now);
    for (const s of due) {
      const fresh = byId(s.occ.ev.id);
      if (!fresh) continue;
      const o = { ...s.occ, ev: fresh };
      if (!isDone(o)) remind(o);
    }
    boxRing(lastCheck, now);
    lastCheck = now;
  }

  function leadText(o) {
    const mins = Math.round((o.start - Date.now()) / MIN);
    if (isTask(o.ev)) {
      if (o.ev.allDay) return 'Due today';
      return mins <= 0 ? 'Due now' : `Due in ${mins < 60 ? mins + ' min' : Math.round(mins / 60) + ' h'}`;
    }
    if (o.ev.allDay) return '';
    if (mins <= 0) return 'Starting now';
    if (mins < 60) return `In ${mins} minute${mins === 1 ? '' : 's'}`;
    if (mins < 24 * 60) { const h = Math.round(mins / 60); return `In ${h} hour${h === 1 ? '' : 's'}`; }
    const d = Math.round(mins / (24 * 60));
    return `In ${d} day${d === 1 ? '' : 's'}`;
  }

  function remind(o) {
    petReact('Reminder!');
    const body = [leadText(o), whenText(o)].filter(Boolean).join(' · ') || (isTask(o.ev) ? 'Due today.' : 'Today.');
    const title = isTask(o.ev) ? `☐ ${o.ev.title}` : o.ev.title;
    if (state.settings.notify) {
      if (api) api.notify({ title, body, date: R.fmtDate(o.start) });
      else if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
    }
    if (state.settings.inApp) showAlert(o, body);
  }

  // in-app reminder cards: stay until dealt with, even if Windows hid the toast
  function removeAlert(key) {
    document.querySelectorAll('.alert').forEach((a) => { if (a.dataset.key === key) a.remove(); });
  }

  function showAlert(o, body) {
    if (pvAlert(() => showAlert(o, body))) return; // Stream privacy holding notifications: later
    removeAlert(o.key);
    const box = $('#alerts');
    const card = el('div', 'alert'); narUI.alert = Date.now();
    card.dataset.key = o.key;
    card._pvRebuild = PV.on ? () => showAlert(o, body) : null; // drawn in full when Private goes off
    const bar = el('span', 'bar');
    bar.style.background = colorOf(o.ev);
    const kind = el('div', 'a-kind', pvCardKind(isTask(o.ev) ? 'Task reminder' : 'Event reminder'));
    const title = el('div', 'a-title', pvCardText(o.ev.title));
    const when = el('div', 'a-when', pvCardText(body));
    const actions = el('div', 'a-actions');

    if (isTask(o.ev)) {
      const done = el('button', 'btn primary', 'Done');
      done.onclick = () => {
        card.remove();
        const fresh = byId(o.ev.id);
        if (fresh && !isDone({ ...o, ev: fresh })) toggleDone({ ...o, ev: fresh });
      };
      actions.append(done);
    }
    const snooze = el('button', 'btn', 'Snooze');
    snooze.title = `Remind me again in ${state.settings.snooze} minutes`;
    snooze.onclick = () => {
      card.remove();
      snoozed.push({ at: Date.now() + state.settings.snooze * MIN, occ: o }); nar('snooze');
      toast(`Snoozed until ${tm(new Date(Date.now() + state.settings.snooze * MIN))}`);
    };
    const open = el('button', 'btn ghost', 'Open');
    open.onclick = () => {
      card.remove();
      const fresh = byId(o.ev.id);
      if (!fresh) return;
      goto(o.start);
      openEditor({ ...o, ev: fresh });
    };
    const dismiss = el('button', 'btn ghost', 'Dismiss');
    dismiss.onclick = () => card.remove();
    actions.append(snooze, open, dismiss);

    card.append(bar, kind, title, when, actions);
    box.append(card);
    while (box.children.length > 4) box.firstElementChild.remove();
  }

  function testNotification() {
    const title = 'Notifications are working';
    const body = 'Reminders for events and tasks will pop up like this.';
    const hint = 'Sent a test. Nothing popped up? Check Windows Settings › System › Notifications › Helium Workspace (it appears there after the first test), and Do not disturb.';
    if (api) api.notify({ title, body, date: R.fmtDate(new Date()) }).then(() => toast(hint)).catch((e) => toast('Windows refused the notification: ' + e));
    else { if ('Notification' in window) Notification.requestPermission().then((p) => p === 'granted' && new Notification(title, { body })); toast(hint); }
  }

