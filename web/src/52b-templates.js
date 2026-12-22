  // ---------- templates (2.7 test 2): events, board cards and Life Notes ----------
  // A template is a filled-in item to start from: "Save as a template…" in the editor or a Life
  // Note, then "Templates" there (or "From a template" beside + New note) to use it. Kept in the
  // data file as "templates": [{ id, kind: 'event' | 'card' | 'life', name, data }], at most
  // TPL_MAX. A few built-in ones come with the app and cannot be removed. Using a template
  // copies it: nothing links the new item to it afterwards.
  const TPL_MAX = 100;
  const TPL_KINDS = ['event', 'card', 'life'];
  const TPL_BUILTIN = [
    { id: 'b-lab', kind: 'event', name: 'Lab session (3 hours)', data: { title: 'Lab session', type: 'event', allDay: false, minutes: 180, reminder: 30, desc: '<p>Aim:</p><p>Bring: lab coat, notebook, gloves</p>', checklist: [] } },
    { id: 'b-study', kind: 'event', name: 'Study block (50 minutes)', data: { title: 'Study', type: 'event', allDay: false, minutes: 50, reminder: 0, desc: '<p>Topic:</p><p>Goal for this block:</p>', checklist: [] } },
    { id: 'b-task', kind: 'event', name: 'Assignment (task with steps)', data: { title: 'Assignment', type: 'task', allDay: true, reminder: 1440, desc: '', checklist: ['Read the brief', 'Plan', 'First draft', 'Check references', 'Hand in'] } },
    { id: 'b-bug', kind: 'card', name: 'Bug to fix', data: { title: 'Bug: ', type: 'task', allDay: true, priority: 2, desc: '<p>What happens:</p><p>What should happen:</p><p>Steps:</p>', checklist: ['Reproduce it', 'Find the cause', 'Fix', 'Test', 'Note it in the changelog'] } },
    { id: 'b-feature', kind: 'card', name: 'Feature', data: { title: '', type: 'task', allDay: true, priority: 1, desc: '<p>Why:</p><p>Done when:</p>', checklist: ['Design', 'Build', 'Test', 'Docs'] } },
    { id: 'b-labday', kind: 'life', name: 'Lab day', data: { title: 'Lab day', html: '<h2>Aim</h2><p></p><h2>Method</h2><p></p><h2>Results</h2><p></p><h2>Next time</h2><p></p>', tags: ['lab'] } },
    { id: 'b-week', kind: 'life', name: 'Weekly review', data: { title: 'Weekly review', html: '<h2>What went well</h2><ul><li></li></ul><h2>What was hard</h2><ul><li></li></ul><h2>Next week</h2><ul><li></li></ul>', tags: ['review'] } },
    { id: 'b-read', kind: 'life', name: 'Reading notes', data: { title: 'Notes on ', html: '<h2>Main idea</h2><p></p><h2>Quotes and pages</h2><ul><li></li></ul><h2>What I think</h2><p></p>', tags: ['reading'] } },
  ];
  // what a template's data may hold; anything else is dropped
  function cleanTplData(kind, d) {
    const o = d && typeof d === 'object' ? d : {};
    const s = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
    if (kind === 'life') return { title: s(o.title, 140), html: sanitize(s(o.html, 200000)), tags: (Array.isArray(o.tags) ? o.tags : []).filter((t) => typeof t === 'string').map((t) => t.slice(0, 40).toLowerCase()).slice(0, 12) };
    const out = { title: s(o.title, 200), type: o.type === 'task' ? 'task' : 'event', allDay: !!o.allDay, desc: sanitize(s(o.desc, 20000)),
      checklist: (Array.isArray(o.checklist) ? o.checklist : []).filter((x) => typeof x === 'string' && x.trim()).map((x) => x.slice(0, 200)).slice(0, 50) };
    if (Number.isFinite(o.minutes) && o.minutes >= 1 && o.minutes <= 60 * 24 * 14) out.minutes = Math.round(o.minutes);
    if (o.reminder === null || (Number.isFinite(o.reminder) && o.reminder >= 0 && o.reminder <= 40320)) out.reminder = o.reminder;
    if (Number.isInteger(o.priority) && o.priority >= 0 && o.priority <= 3) out.priority = o.priority;
    if (typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color)) out.color = o.color;
    if (typeof o.category === 'string' && o.category.length <= 64) out.category = o.category;
    if (o.repeat && typeof o.repeat === 'object' && ['daily', 'weekly', 'monthly', 'yearly'].includes(o.repeat.freq)) out.repeat = { freq: o.repeat.freq, interval: Math.min(99, Math.max(1, Number(o.repeat.interval) || 1)) };
    return out;
  }
  function cleanTemplates(list) {
    return (Array.isArray(list) ? list : []).slice(0, TPL_MAX).filter((t) => t && typeof t.id === 'string' && TPL_KINDS.includes(t.kind)).map((t) => ({
      id: t.id.slice(0, 64), kind: t.kind, name: String(t.name || 'Template').slice(0, 80), data: cleanTplData(t.kind, t.data),
    }));
  }
  const tplAll = (kind) => [...TPL_BUILTIN.filter((t) => t.kind === kind), ...(state.templates || []).filter((t) => t.kind === kind)];
  function tplSave(kind, data, suggested) {
    if ((state.templates || []).length >= TPL_MAX) return toast(`That is ${TPL_MAX} templates. Remove some first.`);
    askName({ heading: 'Save as a template', name: (suggested || '').slice(0, 80), maxLength: 80, placeholder: 'Template name', onSave: (name) => {
      const n = String(name || '').trim();
      if (!n) return;
      state.templates = [...(state.templates || []), ...cleanTemplates([{ id: uid(), kind, name: n, data }])];
      save();
      toast(`Saved the template “${n}”.`);
    } });
  }
  function tplRemove(t) {
    const before = snapshot();
    state.templates = (state.templates || []).filter((x) => x.id !== t.id);
    save();
    undoable(`Removed the template “${t.name}”.`, before);
  }
  // the menu: use one, save the current item, remove one of your own
  function tplMenu(x, y, kind, use, saveCurrent) {
    const mine = (state.templates || []).filter((t) => t.kind === kind);
    showMenu(x, y, [
      ...tplAll(kind).map((t) => ({ label: `${t.id.startsWith('b-') ? '' : '★ '}${t.name}`, fn: () => use(t) })),
      null,
      saveCurrent && { label: 'Save this as a template…', fn: saveCurrent },
      ...(mine.length ? [null, ...mine.map((t) => ({ label: `Remove “${t.name}”`, danger: true, fn: () => tplRemove(t) }))] : []),
    ].filter((r) => r !== false && r !== undefined));
  }

  // ----- the event and card editor -----
  const editorKind = () => (state.editing && state.editing.type === 'task' && f('board').value ? 'card' : 'event');
  function editorTplData() {
    const ed = state.editing;
    const task = ed.type === 'task';
    const allDay = f('allday').checked;
    const d = { title: f('title').value.trim(), type: ed.type, allDay, desc: sanitize(f('desc').innerHTML), checklist: ed.checklist.map((i) => i.text),
      reminder: f('reminder').value === '' ? null : Number(f('reminder').value), priority: Number(f('priority').value) || 0, color: ed.color || undefined, category: ed.category || undefined };
    if (!task && !allDay) { const m = Math.round((readEnd() - readStart()) / MIN); if (m > 0) d.minutes = m; }
    if (f('freq').value !== 'none') d.repeat = { freq: f('freq').value, interval: Number(f('interval').value) || 1 };
    return d;
  }
  function editorUseTemplate(t) {
    const d = cleanTplData(t.kind, t.data), ed = state.editing;
    if (!ed) return;
    setType(d.type);
    f('title').value = d.title;
    f('desc').innerHTML = d.desc;
    codeUpgrade(f('desc'));
    f('allday').checked = d.allDay;
    if (d.minutes && !d.allDay && d.type === 'event') {
      const s = readStart(), e = new Date(s.getTime() + d.minutes * MIN);
      f('edate').value = R.fmtDate(e); f('etime').value = R.fmtTime(e);
    }
    if ('reminder' in d) { f('reminder').value = d.reminder == null ? '' : String(d.reminder); ed.reminderTouched = true; }
    if (d.priority != null) f('priority').value = String(d.priority);
    if (d.color) ed.color = d.color;
    if (d.category && state.categories.some((c) => c.id === d.category)) { ed.category = d.category; f('category').value = d.category; }
    if (d.repeat) { f('freq').value = d.repeat.freq; f('interval').value = d.repeat.interval; }
    ed.checklist = [...ed.checklist, ...d.checklist.map((text) => ({ text, done: false }))];
    applyType(); syncForm(); paintChecklist();
    f('title').focus();
    toast(`Filled in from “${t.name}”.`);
  }
  function wireTemplates() {
    const b = $('#f-tpl');
    if (!b) return;
    b.onclick = () => {
      const r = b.getBoundingClientRect();
      tplMenu(r.left, r.top - 8 - Math.min(360, 30 * (tplAll(editorKind()).length + 3)), editorKind(), editorUseTemplate,
        () => { const d = editorTplData(); if (!d.title && !d.desc && !d.checklist.length) return toast('Fill something in first: a template of nothing is not much help.'); tplSave(editorKind(), d, d.title); });
    };
  }

  // ----- Life Notes -----
  function lifeFromTemplate(t) {
    const d = cleanTplData('life', t.data);
    const topic = lifeUI.topic !== 'all' ? lifeUI.topic : (LIFE().topics[0] || {}).id;
    if (!topic) return toast('Make a topic first.');
    const now = new Date().toISOString();
    const p = { id: uid(), topic, title: d.title, html: d.html, tags: d.tags, pinned: false, created: now, updated: now };
    LIFE().posts.push(p);
    lifeUI.post = p.id;
    save(); renderLibrary();
    const ti = $('#view .life-title'); if (ti) { ti.focus(); ti.setSelectionRange(ti.value.length, ti.value.length); }
  }
  function lifeTplButton(p) {
    const b = el('button', 'rt-btn', 'Templates');
    b.type = 'button';
    b.title = 'Save this note as a template, or start a new note from one';
    b.onclick = () => { const r = b.getBoundingClientRect(); tplMenu(r.left, r.bottom + 4, 'life', lifeFromTemplate, p ? () => tplSave('life', { title: p.title, html: p.html, tags: p.tags }, p.title) : null); };
    return b;
  }
  window.heliumDiagnostics.templates = () => ({ mine: (state.templates || []).map((t) => ({ ...t })), builtin: TPL_BUILTIN.map((t) => `${t.kind}:${t.name}`) });
