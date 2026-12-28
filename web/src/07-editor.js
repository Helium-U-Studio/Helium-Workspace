  // ---------- small name dialog ----------
  let nameCtx = null;
  function paintNameColors() {
    const sw = $('#name-colors');
    sw.replaceChildren();
    if (!nameCtx || nameCtx.color == null) return;
    paintSwatches(sw, nameCtx.color, (c) => { nameCtx.color = c; paintNameColors(); });
  }
  function askName({ heading, name, color, limit, onSave, onDelete, maxLength, placeholder, allowEmpty, stay }) {
    nameCtx = { color: color || null, onSave, onDelete, allowEmpty: !!allowEmpty, stay: !!stay }; // stay: no redraw afterwards, for a dialog that writes into text being edited (a redraw would replace that text's element and lose the caret); // allowEmpty: a list that may be cleared
    $('#name-input').maxLength = maxLength || 60;
    $('#name-input').placeholder = placeholder || 'Name';
    $('#name-limit-wrap').hidden = limit === undefined;
    $('#name-limit').value = limit || '';
    $('#name-heading').textContent = heading;
    $('#name-input').value = name || '';
    $('#name-colors').hidden = !color;
    $('#name-delete').hidden = !onDelete;
    paintNameColors();
    $('#name-overlay').hidden = false;
    $('#name-input').focus();
    $('#name-input').select();
  }
  function closeName() {
    $('#name-overlay').hidden = true;
    nameCtx = null;
  }

  // ---------- editor ----------
  function defaultSlot(day, type) {
    const now = new Date();
    if (type === 'task') {
      const start = R.startOfDay(day);
      return { start, end: start, allDay: true, type };
    }
    const start = R.sameDay(day, now)
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1, 0)
      : new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0);
    return { start, end: new Date(start.getTime() + evLen()), allDay: false, type: 'event' };
  }

  const f = (id) => document.getElementById('f-' + id);
  let lastStart = null; // to keep duration when the start changes

  function openEditor(occ, preset = {}) {
    const ev = occ ? occ.ev : null;
    // Stream privacy: a hidden item is not opened while Private is on (its fields would show it)
    if (ev && pvEvHidden(ev)) return toast('That is hidden while Private is on.', undefined, { safe: true });
    const type = ev ? (isTask(ev) ? 'task' : 'event') : preset.type || 'event';
    const repeat = (ev && ev.repeat) || { freq: 'none', interval: 1 };
    const fallback = defaultSlot(state.cursor, type);
    const dated = ev ? !!ev.start : !preset.nodate;
    const s = ev && ev.start ? R.parse(ev.start) : preset.start || fallback.start;
    let e = ev && ev.end ? R.parse(ev.end) : preset.end || fallback.end;
    const allDay = ev ? (dated ? !!ev.allDay : true) : preset.allDay != null ? !!preset.allDay : fallback.allDay;
    if (!ev && type === 'task' && !allDay) e = new Date(s.getTime() + 60 * MIN); // handy if switched to event

    state.editing = {
      ev,
      occ,
      type,
      color: ev ? ev.color || null : preset.color || null, // null = follow the category's colour
      category: ev ? (catOf(ev) ? ev.category : null) : preset.category || null,
      board: ev ? ev.board || null : preset.board || null,
      list: ev ? ev.list || null : preset.list || null,
      roadmap: ev ? ev.roadmap || null : preset.roadmap || null, // the project this is a milestone of
      checklist: ev && ev.checklist ? ev.checklist.map((i) => ({ ...i })) : [],
      attach: ev && Array.isArray(ev.attach) ? ev.attach.filter((a) => a && a.file).map((a) => ({ ...a })) : [],
      byDay: repeat.byDay && repeat.byDay.length ? [...repeat.byDay] : [s.getDay()],
      reminderTouched: !!ev || preset.reminder !== undefined,
    };

    f('title').value = ev ? ev.title : typeof preset.title === 'string' ? preset.title : '';
    f('nodate').checked = !dated;
    f('allday').checked = allDay;
    f('sdate').value = R.fmtDate(s);
    f('stime').value = allDay ? '09:00' : R.fmtTime(s);
    f('edate').value = R.fmtDate(e);
    f('etime').value = allDay ? '10:00' : R.fmtTime(e);
    f('freq').value = repeat.freq || 'none';
    f('interval').value = repeat.interval || 1;
    f('until-mode').value = repeat.until ? 'on' : 'never';
    f('until').value = repeat.until || '';
    f('reminder').value = ev && dated ? (ev.reminder != null ? String(ev.reminder) : '')
      : preset.reminder !== undefined ? (preset.reminder != null ? String(preset.reminder) : '') : String(defRem(type));
    fillZones(ev && ev.tz);
    f('desc').innerHTML = ev ? descHtml(ev) : '';
    if (!ev && typeof preset.notes === 'string') {
      // plain text, never markup: one text node per line with a real line break between
      preset.notes.split('\n').forEach((line, i) => { if (i) f('desc').append(document.createElement('br')); f('desc').append(document.createTextNode(line)); });
    }
    codeUpgrade(f('desc'));
    f('check-add').value = '';
    f('error').hidden = true;

    const cat = f('category');
    cat.replaceChildren(new Option('No category', ''));
    vCats().forEach((c) => cat.append(new Option(c.name, c.id))); // a category on the streaming hide-list is not offered while Private is on
    cat.value = state.editing.category || '';

    const brd = f('board');
    brd.replaceChildren(new Option('Not on a board', ''));
    allBoards().forEach(({ w, b }) => brd.append(new Option(`${w.name} / ${b.name}`, b.id)));
    brd.value = findBoard(state.editing.board) ? state.editing.board : '';
    fillLists();

    const recurring = !!(ev && isRepeating(ev));
    f('series-note').hidden = !recurring;
    f('del-group').hidden = !ev;
    f('share').hidden = !ev;
    f('dup').hidden = !ev;
    f('priority').value = String((ev && ev.priority) || preset.priority || 0);
    f('sensitive').checked = !!(ev && ev.sensitive);
    f('streamhide').checked = !!(ev && pvHideList().ids.includes(ev.id));
    prFillMilestones((ev && ev.milestone) || preset.milestone || '');
    pgFillLinks(ev);
    pjFillSelect(f('project'), (ev && ev.project) || preset.project || '');
    f('delete').hidden = recurring;
    f('delete-one').hidden = !recurring;
    f('delete-all').hidden = !recurring;

    lastStart = readStart();
    applyType();
    syncForm();
    syncZone();
    paintChecklist();
    paintAttach();
    $('#overlay').hidden = false;
    f('title').focus();
    if (ev) f('title').select();
  }

  function fillLists() {
    const b = findBoard(f('board').value);
    const sel = f('list');
    sel.replaceChildren();
    sel.hidden = !b;
    prFillMilestones(f('milestone').value);
    if (!b) return;
    b.lists.forEach((l) => sel.append(new Option(l.name, l.id)));
    const cur = state.editing.list;
    sel.value = b.lists.some((l) => l.id === cur) ? cur : (b.lists[0] || {}).id || '';
  }

  function paintChecklist() {
    const box = f('checklist');
    box.replaceChildren();
    state.editing.checklist.forEach((it, i) => {
      const row = el('div', 'ck-row' + (it.done ? ' done' : ''));
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = !!it.done;
      cb.onchange = () => { it.done = cb.checked; paintChecklist(); };
      const del = el('button', 'icon-btn', '✕');
      del.type = 'button';
      del.title = 'Remove';
      del.onclick = () => { state.editing.checklist.splice(i, 1); paintChecklist(); };
      row.append(cb, el('span', 'n', it.text), del);
      box.append(row);
    });
  }

  // show/hide the bits that differ between events and tasks
  function applyType() {
    const ed = state.editing;
    const task = ed.type === 'task';
    document.querySelectorAll('#f-type button').forEach((b) => b.classList.toggle('active', b.dataset.type === ed.type));
    f('end-field').hidden = task;
    f('nodate-wrap').hidden = !task;
    f('board-field').hidden = !task || !allBoards().length;
    f('check-field').hidden = !task;
    f('priority-field').hidden = !task;
    f('project-field').hidden = !task || f('project').options.length < 2;
    f('start-label').textContent = task ? 'Due' : 'Starts';
    f('allday-label').textContent = task ? 'No specific time' : 'All day';
    f('title').placeholder = task ? 'Add a task' : 'Add title';
    f('desc').dataset.placeholder = task ? 'Add a description. Paste or drop images in.' : 'Location, links, details…';
    f('reminder').options[1].textContent = task ? 'When due' : 'At start time';

    const showDone = task && ed.ev && ed.occ && isTask(ed.ev);
    f('done').hidden = !showDone;
    if (showDone) f('done').textContent = isDone(ed.occ) ? 'Mark not done' : 'Mark complete';
  }

  function setType(t) {
    const ed = state.editing;
    if (ed.type === t) return;
    ed.type = t;
    if (!ed.reminderTouched) f('reminder').value = String(defRem(t));
    if (t === 'event' && !f('allday').checked) {
      const s = readStart();
      if (readEnd() <= s) {
        const e = new Date(s.getTime() + evLen());
        f('edate').value = R.fmtDate(e);
        f('etime').value = R.fmtTime(e);
      }
    }
    applyType();
    syncForm();
  }

  function closeEditor() {
    $('#overlay').hidden = true;
    state.editing = null;
    releaseAttachPlayers();
  }

  // ----- pictures, videos and sound attached to an event, task or card -----
  // The files live in the media folder (the same one the notes space uses); the item keeps
  // { file, kind, name } for each. The first picture becomes the card's cover.
  const ATTACH_MAX = 20; // per item
  // stop and unload any players in the editor, so a closed editor holds no decoders
  function releaseAttachPlayers() {
    f('attach').querySelectorAll('video, audio').forEach((m) => { m.pause(); m.removeAttribute('src'); m.load(); });
    f('attach').replaceChildren();
  }
  function paintAttach() {
    releaseAttachPlayers();
    const box = f('attach');
    state.editing.attach.forEach((a, i) => {
      const tile = el('div', 'att att-' + a.kind);
      const url = api ? api.mediaUrl(a.file) : '';
      let body;
      if (a.kind === 'image') { body = el('img'); body.alt = a.name || 'Picture'; body.src = url; body.draggable = false; }
      else { body = el(a.kind === 'video' ? 'video' : 'audio'); body.controls = true; body.preload = 'metadata'; body.src = url; body.setAttribute('aria-label', a.name || a.kind); }
      const x = el('button', 'icon-btn att-x', '✕');
      x.type = 'button';
      x.title = 'Remove';
      x.setAttribute('aria-label', `Remove ${a.name || a.kind}`);
      x.onclick = () => { state.editing.attach.splice(i, 1); paintAttach(); };
      tile.append(body, el('div', 'att-name', a.name || a.file), x);
      box.append(tile);
    });
  }
  function addAttachments(items) {
    if (!state.editing || !items || !items.length) return;
    const room = ATTACH_MAX - state.editing.attach.length;
    if (items.length > room) toast(`An item holds ${ATTACH_MAX} files at most.`);
    state.editing.attach.push(...items.slice(0, Math.max(0, room)).map((a) => ({ file: a.file, kind: a.kind, name: a.name || '' })));
    paintAttach();
  }
  async function pickAttachments() {
    if (!api) return toast('Pictures and videos need the desktop app.');
    try {
      const r = await api.mediaAdd();
      addAttachments(r.items);
      if (r.skipped) toast(`${r.skipped} file${r.skipped === 1 ? ' was' : 's were'} skipped (not a picture, video or sound file, or over 1 GB).`);
    } catch (e) { toast('Could not add that: ' + (e && e.message || e)); }
  }
  async function dropAttachments(files) {
    if (!api) return toast('Pictures and videos need the desktop app.');
    const out = [];
    let skipped = 0;
    for (const file of files) {
      try { const r = await api.mediaSave(file); if (r && ['image', 'video', 'audio'].includes(r.kind)) out.push(r); else skipped++; } catch { skipped++; }
    }
    addAttachments(out);
    if (skipped) toast(`${skipped} file${skipped === 1 ? ' was' : 's were'} skipped (only pictures, videos and sound, up to 1 GB).`);
  }

  function readStart() {
    return R.parse(`${f('sdate').value}T${f('allday').checked ? '00:00' : f('stime').value || '00:00'}`);
  }
  function readEnd() {
    return R.parse(`${f('edate').value}T${f('allday').checked ? '23:59' : f('etime').value || '00:00'}`);
  }

  function syncForm() {
    const ed = state.editing;
    syncZone();
    const nodate = ed.type === 'task' && f('nodate').checked;
    const allDay = f('allday').checked;
    f('allday-wrap').hidden = nodate;
    f('when-row').hidden = nodate;
    f('repeat-row').hidden = nodate;
    f('reminder-field').hidden = nodate;
    f('stime').hidden = allDay;
    f('etime').hidden = allDay;
    const freq = f('freq').value;
    const repeating = freq !== 'none' && !nodate;
    f('interval-wrap').hidden = !repeating;
    f('until-wrap').hidden = !repeating;
    f('days-wrap').hidden = !repeating || freq !== 'weekly';
    const n = parseInt(f('interval').value, 10) || 1;
    f('interval-unit').textContent = repeating ? UNIT[freq] + (n > 1 ? 's' : '') : '';
    f('until').hidden = f('until-mode').value !== 'on';
    if (f('until-mode').value === 'on' && !f('until').value) {
      f('until').value = R.fmtDate(R.addDays(readStart(), 30));
    }

    const days = f('days');
    days.replaceChildren();
    [1, 2, 3, 4, 5, 6, 0].forEach((jd, i) => {
      const b = el('button', ed.byDay.includes(jd) ? 'on' : '', DOW[i].slice(0, 2));
      b.type = 'button';
      b.onclick = () => {
        const set = ed.byDay;
        const idx = set.indexOf(jd);
        if (idx >= 0) { if (set.length > 1) set.splice(idx, 1); } else set.push(jd);
        syncForm();
      };
      days.append(b);
    });

    const catColor = (state.categories.find((c) => c.id === ed.category) || {}).color;
    const effective = ed.color || catColor || COLORS[0];
    paintSwatches(f('colors'), effective, (c) => { ed.color = c; syncForm(); }, catColor);
  }

  function onStartChanged() {
    const ns = readStart();
    if (lastStart && !isNaN(ns) && !isNaN(lastStart)) {
      const ne = new Date(readEnd().getTime() + (ns - lastStart));
      f('edate').value = R.fmtDate(ne);
      if (!f('allday').checked) f('etime').value = R.fmtTime(ne);
    }
    lastStart = ns;
  }

  // ---- time zone of an event ----
  // '' means the time floats (09:00 wherever the computer is). Otherwise the boxes hold the
  // clock time in the chosen zone and the hint says when that is here.
  let zoneWired = false;
  function fillZones(current) {
    const sel = f('tz');
    if (!zoneWired) {
      zoneWired = true; // the form lives as long as the app, so these are added once and never removed
      for (const id of ['tz', 'sdate', 'stime']) f(id).addEventListener('input', syncZone);
    }
    sel.replaceChildren(new Option('My time, wherever I am', ''));
    const seen = new Set();
    for (const c of [...CITIES].sort((a, b) => a[0].localeCompare(b[0]))) {
      if (seen.has(c[2]) || !R.validZone(c[2])) continue;
      seen.add(c[2]);
      sel.append(new Option(`${c[0]} time (${c[2].replace(/_/g, ' ')})`, c[2]));
    }
    if (current && !seen.has(current) && R.validZone(current)) sel.append(new Option(current.replace(/_/g, ' '), current));
    sel.value = current && R.validZone(current) ? current : '';
  }
  function syncZone() {
    const off = f('allday').checked || (state.editing && state.editing.type === 'task' && f('nodate').checked);
    f('tz-row').hidden = off;
    const tz = f('tz').value, hint = f('tz-hint');
    hint.textContent = '';
    if (off || !tz || !f('sdate').value || !f('stime').value) return;
    const here = R.startOf({ tz, start: `${f('sdate').value}T${f('stime').value}` });
    if (isNaN(here)) return;
    hint.textContent = `That is ${DOW_SHORT_JS[here.getDay()]} ${here.getDate()} ${MON[here.getMonth()]}, ${tm(here)} on this computer.`;
  }

  function showError(msg) {
    f('error').textContent = msg;
    f('error').hidden = false;
  }

  function submit(e) {
    e.preventDefault();
    const ed = state.editing;
    const task = ed.type === 'task';
    const nodate = task && f('nodate').checked;
    const allDay = nodate || f('allday').checked;
    const s = readStart();
    let en = readEnd();
    if (task) en = allDay ? R.parse(`${f('sdate').value}T23:59`) : new Date(s.getTime() + TASK_MINUTES * MIN);
    if (!nodate) {
      if (isNaN(s) || isNaN(en)) return showError('Please enter a valid date and time.');
      if (!task && (allDay ? en < s : en <= s)) return showError('The event has to end after it starts.');
    }

    const freq = nodate ? 'none' : f('freq').value;
    const repeat = freq === 'none' ? { freq: 'none' } : {
      freq,
      interval: Math.min(99, Math.max(1, parseInt(f('interval').value, 10) || 1)),
      ...(freq === 'weekly' ? { byDay: [...ed.byDay].sort() } : {}),
      ...(f('until-mode').value === 'on' && f('until').value ? { until: f('until').value } : {}),
    };
    if (repeat.until && R.parse(repeat.until) < R.startOfDay(s)) return showError('The repeat end date is before the start.');

    // a last checklist line typed but not entered still counts
    const pending = f('check-add').value.trim();
    if (task && pending) ed.checklist.push({ id: uid(), text: pending, done: false });

    const old = ed.ev;
    let descOut = sanitize(f('desc').innerHTML);
    if (!f('desc').innerText.trim() && !/<img/.test(descOut)) descOut = '';
    const category = f('category').value || null;
    const catColor = (state.categories.find((c) => c.id === category) || {}).color;
    const board = task ? findBoard(f('board').value) : null;
    const listId = board && board.lists.length ? f('list').value || board.lists[0].id : null;
    const onBoard = !!(board && listId);
    const moved = onBoard && (!old || old.board !== board.id || old.list !== listId);
    const wasRepeating = old && isRepeating(old);

    const tz = !nodate && !allDay && R.validZone(f('tz').value) && f('stime').value && (task || f('etime').value) ? f('tz').value : '';

    const item = {
      id: old ? old.id : uid(),
      type: task ? 'task' : 'event',
      title: f('title').value.trim() || (task ? '(Untitled task)' : '(No title)'),
      // with a time zone the boxes already hold that zone's clock time, so they are stored as typed
      start: nodate ? null : tz ? `${f('sdate').value}T${f('stime').value}` : R.fmt(s),
      end: nodate ? null : tz && !task ? `${f('edate').value}T${f('etime').value}` : R.fmt(en),
      allDay,
      ...(tz ? { tz } : {}),
      color: ed.color && ed.color !== catColor ? ed.color : catColor ? null : ed.color,
      category,
      repeat,
      reminder: nodate || f('reminder').value === '' ? null : Number(f('reminder').value),
      notes: f('desc').innerText.replace(/\n{3,}/g, '\n\n').trim(),
      desc: descOut,
      attach: ed.attach,
      exceptions: old && old.exceptions && freq !== 'none' ? old.exceptions : [],
      ...(task
        ? {
            done: old && old.done && wasRepeating === (freq !== 'none') ? old.done : [],
            checklist: ed.checklist,
            priority: Number(f('priority').value) || 0,
            project: f('project').value || null,
            ...(onBoard && f('milestone').value ? { milestone: f('milestone').value } : {}),
            board: onBoard ? board.id : null,
            list: onBoard ? listId : null,
            order: onBoard ? (moved ? cardsIn(board.id, listId).reduce((m, c) => Math.max(m, (c.order || 0) + 1), 0) : old.order || 0) : 0,
          }
        : ed.roadmap ? { roadmap: ed.roadmap, ...(old && old.reached ? { reached: true } : {}) } : {}), // a project milestone stays one
      created: old ? old.created : new Date().toISOString(),
      updated: new Date().toISOString(),
      ...(f('sensitive').checked ? { sensitive: true } : {}),
    };

    if (old) state.events = state.events.map((x) => (x.id === old.id ? item : x));
    else state.events.push(item);
    if (!old) nar(item.type === 'task' ? 'add' : 'event'); else if (item.type === 'task' && old.start && item.start && item.start.slice(0, 10) > old.start.slice(0, 10)) nar('later', item.id);
    // the streaming hide-list holds ids, not a field on the item (00b-privacy.js)
    const hl = pvHideList(), listed = hl.ids.includes(item.id);
    if (f('streamhide').checked !== listed) { hl.ids = listed ? hl.ids.filter((x) => x !== item.id) : [...hl.ids, item.id].slice(-PV_HIDE_IDS_MAX); pvHideVer++; }

    save();
    closeEditor();
    if (!old && state.mode === 'calendar') {
      if (!nodate) state.cursor = R.startOfDay(s);
      if (task && state.tab === 'upcoming') state.tab = 'tasks';
    }
    render();
  }

  function deleteAll() {
    const { ev } = state.editing;
    const before = snapshot();
    state.events = state.events.filter((x) => x.id !== ev.id);
    save();
    closeEditor();
    render();
    undoable(`Deleted “${ev.title}”`, before);
  }

  function deleteOne() {
    const { ev, occ } = state.editing;
    const before = snapshot();
    const key = occ.day || R.fmtDate(occ.start); // an event pinned to a time zone is skipped by its own zone's date
    state.events = state.events.map((x) => (x.id === ev.id ? { ...x, exceptions: [...(x.exceptions || []), key] } : x));
    save();
    closeEditor();
    render();
    undoable(`Deleted “${ev.title}” on ${dayLabel(occ.start)}`, before);
  }

