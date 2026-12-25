  // ---------- habit tracker (2.7): a Desktop card and a Widgets card (rules in habits.js) ----------
  // Kept in the data file as "habits": [{ id, name, emoji, days, created, log }].
  const HABITS_MAX = 50;
  const HABIT_WEEK = 7; // days shown as dots
  const HABIT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function cleanHabits(list) {
    return (Array.isArray(list) ? list : []).slice(0, HABITS_MAX).filter((h) => h && typeof h.id === 'string').map((h) => ({
      id: h.id.slice(0, 64), name: String(h.name || 'Habit').slice(0, 60), emoji: typeof h.emoji === 'string' ? [...h.emoji].slice(0, 2).join('') : '',
      days: Array.isArray(h.days) ? [...new Set(h.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [],
      created: Habits.valid(h.created) ? h.created : Habits.key(new Date()),
      log: (Array.isArray(h.log) ? h.log : []).filter(Habits.valid).sort().slice(-3700),
    }));
  }
  const habitToday = () => Habits.key(new Date());
  function habitTick(h, k) {
    const i = state.habits.indexOf(h);
    if (i < 0) return;
    const before = h.log.length;
    state.habits[i] = Habits.toggle(h, k, habitToday());
    if (state.habits[i].log.length > before) { sfx('pop'); if (k === habitToday()) petReact(`${h.emoji || '✓'} ${Habits.streak(state.habits[i], k)} in a row!`); }
    save();
    repaintHabits();
  }
  function repaintHabits() {
    const desk = document.querySelector('.hd-card.hd-habits');
    // its "2 of 3 today" line too; the card itself stays, with its place and its handles
    if (desk) desk.querySelector('.hd-body').replaceChildren(...hdHabits().querySelector('.hd-body').childNodes);
    document.querySelectorAll('.hb-list.hb-compact').forEach((n) => n.replaceWith(habitList(true)));
  }
  function habitList(compact) {
    const box = el('div', 'hb-list' + (compact ? ' hb-compact' : ''));
    const today = habitToday();
    if (!state.habits.length) box.append(el('p', 'set-hint', 'No habits yet. Add one, like “Read 20 pages” or “Lab notebook”.'));
    for (const h of state.habits) {
      if (pvGone(h.id, h.name)) continue; // a word rule on the streaming hide-list, while Private is on
      const row = el('div', 'hb-row');
      row.dataset.habit = h.id;
      const name = el('button', 'hb-name', `${h.emoji ? h.emoji + ' ' : ''}${h.name}`);
      name.title = 'Edit or remove';
      name.onclick = () => habitEdit(h);
      const dots = el('div', 'hb-dots');
      for (let i = HABIT_WEEK - 1; i >= 0; i--) {
        const k = Habits.addDays(today, -i);
        const isDue = Habits.due(h, k), isDone = h.log.includes(k);
        const d = el('button', 'hb-dot' + (isDone ? ' on' : '') + (isDue ? '' : ' off') + (k === today ? ' today' : ''));
        d.type = 'button';
        const label = `${HABIT_DAY_NAMES[new Date(`${k}T12:00`).getDay()]} ${k.slice(8)}`;
        d.title = `${label}: ${isDone ? 'done' : isDue ? 'not done' : 'not due'}`;
        d.setAttribute('aria-label', `${h.name}, ${d.title}`);
        d.setAttribute('aria-pressed', String(isDone));
        d.disabled = k < h.created;
        d.textContent = k === today ? '' : label[0];
        d.onclick = () => habitTick(h, k);
        dots.append(d);
      }
      const s = Habits.streak(h, today), r = Habits.rate(h, today);
      const stat = el('span', 'hb-stat', s ? `🔥 ${s}` : '—');
      stat.title = `Streak ${s} · best ${Habits.best(h)}${r == null ? '' : ` · ${Math.round(r * 100)}% of the last 30 days`}`;
      row.append(name, dots, stat);
      box.append(row);
    }
    const add = el('button', 'btn ghost wg-mini', '+ Habit');
    add.onclick = () => habitEdit(null);
    box.append(add);
    return box;
  }
  function habitEdit(h) {
    lockDialog(h ? 'Edit habit' : 'New habit', (box, close) => {
      const name = el('input', 'input'); name.maxLength = 60; name.placeholder = 'e.g. Read 20 pages'; name.value = h ? h.name : ''; name.setAttribute('aria-label', 'Habit');
      const emoji = el('input', 'input hb-emoji'); emoji.maxLength = 4; emoji.placeholder = '📚'; emoji.value = h ? h.emoji : ''; emoji.setAttribute('aria-label', 'Emoji (optional)');
      const days = el('div', 'hb-days');
      const on = new Set(h ? h.days : []);
      HABIT_DAY_NAMES.forEach((label, i) => {
        const b = el('button', 'fg-tab' + (on.has(i) ? ' on' : ''), label); b.type = 'button'; b.setAttribute('aria-pressed', String(on.has(i)));
        b.onclick = () => { if (on.has(i)) on.delete(i); else on.add(i); b.classList.toggle('on', on.has(i)); b.setAttribute('aria-pressed', String(on.has(i))); };
        days.append(b);
      });
      const foot = el('div', 'modal-foot');
      if (h) { const del = el('button', 'btn ghost danger-text', 'Remove'); del.type = 'button'; del.onclick = () => { const before = snapshot(); state.habits = state.habits.filter((x) => x !== h); save(); close(); repaintHabits(); undoable(`Removed “${h.name}”.`, before); }; foot.append(del); }
      const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button'; cancel.onclick = close;
      const ok = el('button', 'btn primary', h ? 'Save' : 'Add'); ok.type = 'submit';
      foot.append(el('div', 'spacer'), cancel, ok);
      const row = el('div', 'lab-row'); row.append(emoji, name);
      box.append(row, el('p', 'set-hint', 'Which days? None picked means every day.'), days, foot);
      box.onsubmit = (e) => {
        e.preventDefault();
        const n = name.value.trim();
        if (!n) return name.focus();
        if (h) Object.assign(h, { name: n.slice(0, 60), emoji: [...emoji.value.trim()].slice(0, 2).join(''), days: [...on].sort() });
        else {
          if (state.habits.length >= HABITS_MAX) return toast(`That is ${HABITS_MAX} habits.`);
          state.habits.push(cleanHabits([{ id: uid(), name: n, emoji: emoji.value.trim(), days: [...on], created: habitToday(), log: [] }])[0]);
        }
        save(); close(); repaintHabits();
      };
    });
  }
  // Habits made from a note (2.7 test 2): each line of a sticky note or Life Note becomes a habit,
  // after you tick which ones in a list (Habits.fromText takes off list marks and tick boxes)
  function habitsFromNote(text, where = 'note') {
    const names = Habits.fromText(text).filter((n) => !state.habits.some((h) => h.name.toLowerCase() === n.toLowerCase()));
    if (!names.length) return toast(Habits.fromText(text).length ? 'You already have a habit for every line of this note.' : 'This note has no lines that could be habits. Put one habit on each line, like “Read 20 pages”.');
    const room = HABITS_MAX - state.habits.length;
    if (room <= 0) return toast(`That is ${HABITS_MAX} habits. Remove some first.`);
    lockDialog(`Habits from this ${where}`, (box, close) => {
      box.classList.add('hb-from');
      const list = el('div', 'hb-from-list');
      const picks = names.map((n, i) => {
        const lab = el('label', 'hb-from-row');
        const c = el('input'); c.type = 'checkbox'; c.checked = i < room;
        const name = el('input', 'input'); name.value = n; name.maxLength = 60; name.setAttribute('aria-label', `Habit ${i + 1}`);
        lab.append(c, name);
        list.append(lab);
        return { c, name };
      });
      const days = el('div', 'hb-days');
      const on = new Set();
      HABIT_DAY_NAMES.forEach((label, i) => {
        const b = el('button', 'fg-tab', label); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
        b.onclick = () => { if (on.has(i)) on.delete(i); else on.add(i); b.classList.toggle('on', on.has(i)); b.setAttribute('aria-pressed', String(on.has(i))); };
        days.append(b);
      });
      const foot = el('div', 'modal-foot');
      const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button'; cancel.onclick = close;
      const ok = el('button', 'btn primary', 'Add habits'); ok.type = 'submit';
      foot.append(el('div', 'spacer'), cancel, ok);
      box.append(el('p', 'set-hint', 'One habit for each line you tick. You can change the words.'), list, el('p', 'set-hint', 'Which days? None picked means every day.'), days, foot);
      box.onsubmit = (e) => {
        e.preventDefault();
        const chosen = picks.filter((p) => p.c.checked && p.name.value.trim()).map((p) => p.name.value.trim());
        if (!chosen.length) return toast('Tick at least one line.');
        const before = snapshot();
        const add = chosen.slice(0, HABITS_MAX - state.habits.length);
        for (const n of add) state.habits.push(cleanHabits([{ id: uid(), name: n, days: [...on], created: habitToday(), log: [] }])[0]);
        save(); close(); repaintHabits();
        undoable(`Added ${plural(add.length, 'habit')}${add.length < chosen.length ? ` (${HABITS_MAX} is the most)` : ''}.`, before);
      };
    });
  }
  // the Widgets card and the Desktop card
  function habitsCard() {
    const card = el('section', 'wg hb');
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Habits'));
    card.append(head, habitList(true));
    return card;
  }
  function hdHabits() {
    const today = habitToday();
    const dueNow = state.habits.filter((h) => Habits.due(h, today));
    const doneNow = dueNow.filter((h) => h.log.includes(today)).length;
    return hdCard('habits', 'Habits', '✓', null, el('div', 'hd-big', dueNow.length ? `${doneNow} of ${dueNow.length} today` : 'Habits'), habitList(false));
  }
  window.heliumDiagnostics.habitsClear = () => { state.habits = []; save(); repaintHabits(); };
  window.heliumDiagnostics.habits = () => state.habits.map((h) => ({ ...h, streak: Habits.streak(h, habitToday()) }));
  // a note's text with its lines kept (block elements and <br> end a line)
  function htmlLines(html) {
    const d = document.createElement('div');
    d.innerHTML = sanitize(html || '');
    for (const b of d.querySelectorAll('br')) b.replaceWith('\n');
    for (const b of d.querySelectorAll('p, div, li, h1, h2, h3, h4, pre, blockquote')) b.append('\n');
    // a checked checklist item is still a habit to keep doing
    return d.textContent;
  }
  const noteLines = (n) => htmlLines(n.html); // the title names the list; it is not a habit
