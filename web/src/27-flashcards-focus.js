  // ---------- flashcards with spaced repetition (Library › Flashcards) ----------
  // Scheduling is in web/srs.js (SM-2). A card: { id, deck, front, back, ease, interval, reps,
  // lapses, due 'YYYY-MM-DD', created }. Cards are plain text on purpose: quick to make, and
  // they export to a two-column CSV that other flashcard programs read.
  const FLASH_MAX_CARDS = 10000;
  const FLASH_MAX_DECKS = 100;
  const FLASH_TEXT_MAX = 2000;
  const FLASH = () => state.flash;
  const flashUI = { deck: 'all', study: null, editing: null }; // study: { queue: [card ids], shown, done, total }
  const today = () => Srs.dayKey(new Date());
  // what is drawn and studied: while Private is on, not the cards of a deck on the streaming
  // hide-list, nor a card a word rule hits
  const flashGoneCard = (c) => PV.on && (pvGone(c.id, c.front, c.back) || pvGoneDeck(FLASH().decks.find((d) => d.id === c.deck)));
  const deckCards = (deckId) => FLASH().cards.filter((c) => (deckId === 'all' || c.deck === deckId) && !flashGoneCard(c));
  const dueCards = (deckId) => deckCards(deckId).filter((c) => Srs.isDue(c, today()));
  const validCard = (c) => c && typeof c.id === 'string' && typeof c.deck === 'string' && typeof c.front === 'string' && typeof c.back === 'string';
  // a card's pictures (2.7 test 2): frontImg / backImg name a file in the media folder, copied
  // there by media_save, so they are local and go with backups; anything else is dropped
  const FLASH_IMG_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  const FLASH_IMG_MAX = 15 * 1024 * 1024;
  const flashImgOk = (f) => typeof f === 'string' && /^[\w .()-]{1,240}$/.test(f) && !f.includes('..');
  function cleanCardImages(c) {
    for (const k of ['frontImg', 'backImg']) if (k in c && !flashImgOk(c[k])) delete c[k];
    return c;
  }
  function flashPic(file, cls, alt) {
    const url = file && api && api.mediaUrl ? api.mediaUrl(file) : '';
    if (!url) return null;
    const img = el('img', cls);
    img.src = url; img.alt = alt; img.loading = 'lazy'; img.decoding = 'async';
    img.onerror = () => img.replaceWith(el('span', 'set-hint', '(picture missing)'));
    return img;
  }
  async function flashSaveImage(f) {
    if (!f || !FLASH_IMG_TYPES.includes(f.type)) { toast('That is not a PNG, JPEG, WebP or GIF picture.'); return ''; }
    if (f.size > FLASH_IMG_MAX) { toast('That picture is over 15 MB. Pick a smaller one.'); return ''; }
    if (!api || !api.mediaSave) { toast('Pictures need the desktop app.'); return ''; }
    try { const r = await api.mediaSave(f); if (r && r.kind === 'image' && flashImgOk(r.file)) return r.file; } catch (e) { console.warn('flashcard picture', e); }
    toast('Could not copy the picture.');
    return '';
  }

  function addFlashCard(deck, front, back) {
    if (FLASH().cards.length >= FLASH_MAX_CARDS) { toast(`You can keep ${FLASH_MAX_CARDS} cards. Delete some to add more.`); return null; }
    const c = { id: uid(), deck, front: front.slice(0, FLASH_TEXT_MAX), back: back.slice(0, FLASH_TEXT_MAX), ...Srs.fresh(today()), created: new Date().toISOString() };
    FLASH().cards.push(c);
    return c;
  }
  function newDeck() {
    if (FLASH().decks.length >= FLASH_MAX_DECKS) return toast(`You can have ${FLASH_MAX_DECKS} decks at most.`);
    askName({ heading: 'New deck', name: '', placeholder: 'e.g. Microbiology, Spanish verbs', onSave: (n) => {
      const d = { id: uid(), name: n };
      FLASH().decks.push(d);
      flashUI.deck = d.id;
    } });
  }
  function flashMenu(t) {
    const node = t.closest('.lib-shelf[data-deck]');
    if (!node || node.dataset.deck === 'all') return null;
    const d = FLASH().decks.find((x) => x.id === node.dataset.deck);
    if (!d) return null;
    const count = deckCards(d.id).length;
    return [
      { label: 'Rename…', fn: () => askName({ heading: 'Rename deck', name: d.name, onSave: (n) => { d.name = n; } }) },
      { label: 'Share as a file…', fn: () => shareAsFile('deck', d) },
      pvHideRow(d.id, () => { if (PV.on && flashUI.deck === d.id) { flashUI.deck = 'all'; flashUI.study = null; } renderLibrary(); }, 'this deck and its cards'), boxRow(d.id),
      { label: 'Delete deck…', danger: true, fn: () => askConfirm(`Delete the deck “${d.name}” and its ${plural(count, 'card')}?`, 'Delete deck', () => {
        const before = snapshot();
        FLASH().cards = FLASH().cards.filter((c) => c.deck !== d.id);
        FLASH().decks = FLASH().decks.filter((x) => x !== d);
        flashUI.deck = 'all';
        flashUI.study = null;
        save(); renderLibrary(); undoable('Deleted deck', before);
      }) },
    ];
  }
  function flashSide(side) {
    const row = (label, id, due, total) => {
      const b = el('button', 'lib-shelf' + (flashUI.deck === id ? ' active' : ''));
      b.dataset.deck = id;
      b.append(el('span', 'name', label), el('span', 'count', due ? `${due} due` : total || ''));
      b.onclick = () => { flashUI.deck = id; flashUI.study = null; flashUI.editing = null; renderLibrary(); };
      return b;
    };
    side.append(el('h3', 'lib-h', 'Decks'));
    side.append(row('All cards', 'all', dueCards('all').length, deckCards('all').length));
    for (const d of vDecks()) side.append(row(d.name, d.id, dueCards(d.id).length, deckCards(d.id).length));
    const add = el('button', 'add-task', '+ New deck');
    add.onclick = newDeck;
    side.append(add, el('p', 'set-hint lib-side-note', 'Cards you find hard come back sooner; easy ones are spaced further apart.'));
  }

  function startStudy() {
    const queue = dueCards(flashUI.deck).sort((a, b) => (a.due || '').localeCompare(b.due || '')).map((c) => c.id);
    if (!queue.length) return toast('Nothing is due. Come back tomorrow, or add cards.');
    flashUI.study = { queue, shown: false, done: 0, total: queue.length };
    renderLibrary();
  }
  function answerStudy(button) {
    const st = flashUI.study;
    const card = st && FLASH().cards.find((c) => c.id === st.queue[0]);
    if (!card || !st.shown) return;
    Object.assign(card, Srs.review(card, button, today()));
    st.queue.shift();
    if (button === 'again') st.queue.push(card.id); // see it again before the session ends
    else st.done += 1;
    st.shown = false;
    save();
    renderLibrary();
  }
  function studyView() {
    const st = flashUI.study;
    const wrap = el('div', 'flash-study');
    wrap.tabIndex = 0;
    wrap.setAttribute('aria-label', 'Study session');
    const stop = el('button', 'btn ghost', '← Stop');
    stop.onclick = () => { flashUI.study = null; renderLibrary(); };
    const card = FLASH().cards.find((c) => c.id === st.queue[0]);
    if (!card) {
      const done = el('div', 'flash-done');
      done.append(el('h2', null, 'Done for now'), el('p', 'set-hint', `${plural(st.done, 'card')} reviewed.`), stop);
      stop.textContent = 'Back to the deck';
      wrap.append(done);
      return wrap;
    }
    const top = el('div', 'flash-top');
    top.append(stop, el('span', 'set-hint', `${st.done} of ${st.total} done · ${st.queue.length} to go`));
    const face = el('div', 'flash-card');
    face.append(...[flashPic(card.frontImg, 'flash-pic', 'Picture on the front'), el('div', 'flash-front', card.front)].filter(Boolean));
    const actions = el('div', 'flash-actions');
    if (!st.shown) {
      const show = el('button', 'btn primary big', 'Show answer');
      show.title = 'Space or Enter';
      show.onclick = () => { st.shown = true; renderLibrary(); };
      actions.append(show);
    } else {
      face.append(...[el('hr'), flashPic(card.backImg, 'flash-pic', 'Picture on the back'), el('div', 'flash-back', card.back)].filter(Boolean));
      Srs.BUTTONS.forEach((b, i) => {
        const next = Srs.review(card, b, today());
        const btn = el('button', 'btn flash-' + b);
        btn.title = `Press ${i + 1}`;
        btn.append(el('b', null, b[0].toUpperCase() + b.slice(1)), el('span', 'set-hint', b === 'again' ? 'soon' : Srs.intervalText(next.interval)));
        btn.onclick = () => answerStudy(b);
        actions.append(btn);
      });
    }
    wrap.append(top, face, actions);
    wrap.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!st.shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); e.stopPropagation(); st.shown = true; renderLibrary(); }
      else if (st.shown && /^[1-4]$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); answerStudy(Srs.BUTTONS[Number(e.key) - 1]); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); flashUI.study = null; renderLibrary(); }
    });
    setTimeout(() => { if (wrap.isConnected) wrap.focus(); }, 0);
    return wrap;
  }

  function importFlashCsv(file, deckId) {
    const fr = new FileReader();
    fr.onerror = () => toast('Could not read that file.');
    fr.onload = () => {
      const text = String(fr.result || '');
      const first = text.split(/\r?\n/, 1)[0] || '';
      const rows = parseCsv(text, first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ',').filter((r) => r.length >= 2 && String(r[0]).trim() && String(r[1]).trim());
      // a first line that names the columns is not a card
      if (rows.length && /^(front|question|term)$/i.test(String(rows[0][0]).trim())) rows.shift();
      if (!rows.length) return toast('No cards found. The file needs two columns: front, back.');
      const before = snapshot();
      let added = 0;
      for (const r of rows) { if (!addFlashCard(deckId, String(r[0]).trim(), String(r[1]).trim())) break; added++; }
      save(); renderLibrary();
      undoable(`Added ${plural(added, 'card')}`, before);
    };
    fr.readAsText(file);
  }
  function renderFlash() {
    if (flashUI.deck !== 'all' && !vDecks().some((d) => d.id === flashUI.deck)) flashUI.deck = 'all';
    if (flashUI.study) return studyView();
    const main = el('div', 'lib-main flash-main');
    const deck = FLASH().decks.find((d) => d.id === flashUI.deck) || null;
    const bar = el('div', 'lib-bar');
    const due = dueCards(flashUI.deck).length;
    const study = el('button', 'btn primary', due ? `Study ${plural(due, 'card')}` : 'Nothing due');
    study.disabled = !due;
    study.onclick = startStudy;
    const exp = el('button', 'btn ghost', 'Export .csv');
    exp.title = 'Two columns, front and back: other flashcard programs can read it';
    exp.onclick = () => exportText(`${(deck ? deck.name : 'All flashcards').replace(/[\\/:*?"<>|]+/g, ' ')}.csv`, () => Exporter.BOM + Exporter.csv([['Front', 'Back'], ...deckCards(flashUI.deck).map((c) => [c.front, c.back])]));
    bar.append(el('div', 'lib-reader-title', deck ? deck.name : 'All cards'), el('span', 'set-hint', `${plural(deckCards(flashUI.deck).length, 'card')}`), study, exp);
    main.append(bar);
    if (!FLASH().decks.length) {
      const empty = el('div', 'lib-empty');
      const b = el('button', 'btn primary', '+ New deck');
      b.onclick = newDeck;
      empty.append(el('p', null, 'No flashcards yet.'), el('p', 'set-hint', 'Make a deck, add cards with a question on the front and the answer on the back, and study the ones that are due each day.'), b);
      main.append(empty);
      return main;
    }
    if (deck) {
      const editing = flashUI.editing && FLASH().cards.find((c) => c.id === flashUI.editing);
      const form = el('form', 'flash-form');
      const front = el('textarea', 'plain-input');
      front.placeholder = 'Front: the question or term';
      front.maxLength = FLASH_TEXT_MAX;
      front.rows = 2;
      front.setAttribute('aria-label', 'Front of the card');
      const back = el('textarea', 'plain-input');
      back.placeholder = 'Back: the answer';
      back.maxLength = FLASH_TEXT_MAX;
      back.rows = 2;
      back.setAttribute('aria-label', 'Back of the card');
      if (editing) { front.value = editing.front; back.value = editing.back; }
      // the pictures being chosen for this card (kept while the form is open, across re-renders)
      if (!flashUI.pics || flashUI.pics.card !== (editing ? editing.id : 'new')) flashUI.pics = { card: editing ? editing.id : 'new', frontImg: editing ? editing.frontImg || '' : '', backImg: editing ? editing.backImg || '' : '' };
      const pics = flashUI.pics;
      const picRow = el('div', 'flash-pics');
      const picFor = (key, label) => {
        const box = el('div', 'flash-picbox');
        box.dataset.side = key;
        const inp = el('input'); inp.type = 'file'; inp.accept = FLASH_IMG_TYPES.join(','); inp.hidden = true;
        const set = async (f) => { const name = await flashSaveImage(f); if (name) { pics[key] = name; keepText(); renderLibrary(); } };
        inp.onchange = () => { const f = inp.files[0]; inp.value = ''; set(f); };
        if (pics[key]) {
          const img = flashPic(pics[key], 'flash-thumb', `${label} picture`);
          const x = el('button', 'icon-btn flash-picx', '✕'); x.type = 'button'; x.setAttribute('aria-label', `Remove the ${label.toLowerCase()} picture`);
          x.onclick = () => { pics[key] = ''; keepText(); renderLibrary(); };
          if (img) box.append(img);
          box.append(x);
        } else {
          const b = el('button', 'btn ghost wg-mini', `+ ${label} picture`); b.type = 'button';
          b.title = 'Pick a picture, or paste or drop one on this side of the card';
          b.onclick = () => inp.click();
          box.append(b);
        }
        box.append(inp);
        // drop a picture on the box or on that side's text
        const target = key === 'frontImg' ? front : back;
        for (const n of [box, target]) {
          n.addEventListener('dragover', (e) => { if ([...e.dataTransfer.items].some((i) => i.kind === 'file')) e.preventDefault(); });
          n.addEventListener('drop', (e) => { const f = [...e.dataTransfer.files].find((x) => FLASH_IMG_TYPES.includes(x.type)); if (f) { e.preventDefault(); set(f); } });
        }
        target.addEventListener('paste', (e) => { const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => FLASH_IMG_TYPES.includes(x.type)); if (f) { e.preventDefault(); set(f); } });
        return box;
      };
      // typing survives the re-render a picture causes
      const keepText = () => { pics.front = front.value; pics.back = back.value; };
      if (pics.front != null) { front.value = pics.front; back.value = pics.back; delete pics.front; delete pics.back; }
      picRow.append(picFor('frontImg', 'Front'), picFor('backImg', 'Back'));
      const add = el('button', 'btn primary', editing ? 'Save card' : 'Add card');
      add.type = 'submit';
      add.title = 'Ctrl + Enter';
      const pick = el('input');
      pick.type = 'file';
      pick.accept = '.csv,.tsv,.txt,text/csv';
      pick.hidden = true;
      pick.onchange = () => { if (pick.files[0]) importFlashCsv(pick.files[0], deck.id); pick.value = ''; };
      const imp = el('button', 'btn ghost', 'Import .csv');
      imp.type = 'button';
      imp.title = 'A file with two columns: front, back';
      imp.onclick = () => pick.click();
      const side = el('div', 'flash-form-side');
      side.append(add, imp);
      if (editing) { const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button'; cancel.onclick = () => { flashUI.editing = null; flashUI.pics = null; renderLibrary(); }; side.append(cancel); }
      form.onsubmit = (e) => {
        e.preventDefault();
        const f1 = front.value.trim(), b1 = back.value.trim();
        // a picture can stand in for the words on its side
        if ((!f1 && !pics.frontImg) || (!b1 && !pics.backImg)) return toast('A card needs a front and a back (words or a picture).');
        let c = editing;
        if (editing) { editing.front = f1.slice(0, FLASH_TEXT_MAX); editing.back = b1.slice(0, FLASH_TEXT_MAX); flashUI.editing = null; }
        else if (!(c = addFlashCard(deck.id, f1, b1))) return;
        for (const k of ['frontImg', 'backImg']) { if (pics[k]) c[k] = pics[k]; else delete c[k]; }
        flashUI.pics = null;
        save(); renderLibrary();
        const again = $('#view .flash-form textarea'); if (again) again.focus();
      };
      form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
      form.append(front, back, side, pick, picRow);
      main.append(form);
    }
    const list = el('div', 'flash-list');
    const cards = deckCards(flashUI.deck);
    if (!cards.length) list.append(el('p', 'set-hint', deck ? 'No cards in this deck yet.' : 'No cards yet. Pick a deck on the left to add some.'));
    const t = today();
    for (const c of cards.slice(0, 500)) { // a deck's first 500 are listed; all of them are studied
      const row = el('div', 'flash-row');
      row.dataset.flash = c.id;
      const text = el('button', 'flash-text');
      text.type = 'button';
      text.title = 'Edit this card';
      text.append(el('b', null, c.front || (c.frontImg ? '(picture)' : '')), el('span', null, c.back || (c.backImg ? '(picture)' : '')));
      const thumb = c.frontImg || c.backImg ? flashPic(c.frontImg || c.backImg, 'flash-rowpic', '') : null;
      if (thumb) text.prepend(thumb);
      text.onclick = () => { flashUI.deck = c.deck; flashUI.editing = c.id; flashUI.pics = null; renderLibrary(); };
      const when = el('span', 'set-hint flash-when', Srs.isDue(c, t) ? 'due' : `in ${Srs.intervalText(Math.round((new Date(c.due) - new Date(t)) / 86400000))}`.replace('in tomorrow', 'tomorrow'));
      const x = el('button', 'icon-btn', '✕');
      x.setAttribute('aria-label', `Delete the card ${c.front.slice(0, 40)}`);
      x.onclick = () => { const before = snapshot(); FLASH().cards = FLASH().cards.filter((y) => y !== c); if (flashUI.editing === c.id) flashUI.editing = null; save(); renderLibrary(); undoable('Deleted card', before); };
      row.append(text, when, x);
      list.append(row);
    }
    if (cards.length > 500) list.append(el('p', 'set-hint', `…and ${cards.length - 500} more.`));
    main.append(list);
    return main;
  }

  // ---------- focus timer (clock panel › Focus) ----------
  // Work for a set time, then a short break. Finished work time is added to the chosen task and
  // to a daily log. The timer runs on end times, not a counter, so it keeps time in the tray.
  const FOCUS_LOG_MAX = 2000; // sessions kept in the log
  const FOCUS_WORK = [15, 20, 25, 30, 45, 50, 60, 90];
  const FOCUS_BREAK = [3, 5, 10, 15, 20];
  const FOCUS = () => state.focus;
  const focusLeft = () => (FOCUS().running ? Math.max(0, FOCUS().endsAt - Date.now()) : FOCUS().left || 0);
  const focusLength = (phase) => (phase === 'break' ? state.settings.focusBreak : state.settings.focusWork) * MIN;
  const focusTasks = () => vEvents().filter((e) => isTask(e) && !isRepeating(e) && !(e.done || []).length).slice(0, 200);
  const focusToday = () => { const d = today(); const mine = state.focusLog.filter((x) => x.day === d); return { minutes: mine.reduce((s, x) => s + x.minutes, 0), sessions: mine.length }; };

  function focusStart(phase) {
    Object.assign(FOCUS(), { phase, running: true, endsAt: Date.now() + focusLength(phase), left: 0 });
    save(); repaintFocus();
  }
  function focusToggle() {
    const f = FOCUS();
    if (f.phase === 'idle') return focusStart('work');
    if (f.running) { f.left = focusLeft(); f.running = false; } else { f.endsAt = Date.now() + (f.left || 0); f.running = true; }
    save(); repaintFocus();
  }
  function focusReset() {
    Object.assign(FOCUS(), { phase: 'idle', running: false, endsAt: 0, left: 0 });
    save(); repaintFocus();
  }
  function checkFocus() {
    const f = FOCUS();
    if (!f.running) return;
    if (Date.now() < f.endsAt) { paintFocusTime(); return; }
    if (f.phase === 'work') {
      const minutes = state.settings.focusWork;
      const task = f.task && byId(f.task);
      if (task) task.focusMin = (task.focusMin || 0) + minutes;
      const project = (task && task.project) || f.project || null; // 2.8b: so “3 h on SkyArena this week” can be counted
      state.focusLog.push({ day: today(), minutes, task: task ? task.id : null, ...(project ? { project } : {}) });
      if (state.focusLog.length > FOCUS_LOG_MAX) state.focusLog.splice(0, state.focusLog.length - FOCUS_LOG_MAX);
      if (state.mode === 'desktop') renderDesktop(); // its Focus card's chart
      if (state.settings.notify && api) api.notify({ title: 'Focus session done', body: `${minutes} minutes${task ? ` on “${task.title}”` : ''}. Time for a ${state.settings.focusBreak} minute break.` }).catch(() => {});
      petReact('Break time!');
      toast(`Focus session done: ${minutes} minutes${task ? ` on “${task.title}”` : ''}.`);
      Object.assign(f, { phase: 'break', running: true, endsAt: Date.now() + focusLength('break'), left: 0 });
      nar('focus');
    } else {
      if (state.settings.notify && api) api.notify({ title: 'Break over', body: 'Ready for another focus session?' }).catch(() => {});
      toast('Break over.');
      Object.assign(f, { phase: 'idle', running: false, endsAt: 0, left: 0 });
    }
    save(); repaintFocus();
  }
  function paintFocusTime() {
    const t = $('#focus-time');
    if (t) t.textContent = fmtSw(FOCUS().phase === 'idle' ? focusLength('work') : focusLeft(), false);
  }
  function repaintFocus() {
    if (!$('#alarm-pop').hidden && clockTab === 'focus') renderAlarms();
    paintWidgets();
  }
  function renderFocus(pop) {
    const f = FOCUS();
    const box = el('div', 'sw focus');
    const label = el('div', 'set-hint focus-phase', f.phase === 'work' ? (f.running ? 'Focusing' : 'Paused') : f.phase === 'break' ? (f.running ? 'Break' : 'Break paused') : 'Ready');
    const time = el('div', 'sw-time');
    time.id = 'focus-time';
    const task = el('select', 'al-snooze focus-task');
    task.setAttribute('aria-label', 'Task to focus on');
    task.append(new Option('No task: just focus', ''));
    for (const ev of focusTasks()) task.append(new Option(`${ev.title}${ev.focusMin ? ` · ${ev.focusMin} min so far` : ''}`.slice(0, 80), ev.id));
    task.value = f.task && byId(f.task) ? f.task : '';
    const proj = el('select', 'al-snooze focus-project');
    proj.setAttribute('aria-label', 'Project this focus time counts towards');
    pjFillSelect(proj, f.project || '', 'No project');
    proj.hidden = proj.options.length < 2;
    proj.onchange = () => { f.project = proj.value || null; save(); };
    // a task that belongs to a project brings its project with it
    task.onchange = () => {
      f.task = task.value || null;
      const t = f.task && byId(f.task);
      if (t && t.project) { f.project = t.project; pjFillSelect(proj, t.project, 'No project'); }
      save();
    };
    const row = el('div', 'sw-actions');
    const go = el('button', 'btn primary big', f.phase === 'idle' ? 'Start focus' : f.running ? 'Pause' : 'Resume');
    go.id = 'focus-go';
    go.onclick = focusToggle;
    row.append(go);
    if (f.phase !== 'idle') {
      const skip = el('button', 'btn big', f.phase === 'work' ? 'Skip to break' : 'Skip break');
      skip.title = 'Skipped focus time is not counted';
      skip.onclick = () => (f.phase === 'work' ? focusStart('break') : focusReset());
      const reset = el('button', 'btn ghost big', 'Reset');
      reset.onclick = focusReset;
      row.append(skip, reset);
    }
    const lens = el('div', 'focus-lens');
    const len = (key, options, word) => {
      const s = el('select', 'al-snooze');
      s.setAttribute('aria-label', `${word} length`);
      for (const m of options) s.append(new Option(`${word} ${m} min`, String(m)));
      s.value = String(state.settings[key]);
      s.disabled = f.phase !== 'idle';
      s.onchange = () => { state.settings[key] = Number(s.value); save(); renderAlarms(); };
      lens.append(s);
    };
    len('focusWork', FOCUS_WORK, 'Focus');
    len('focusBreak', FOCUS_BREAK, 'Break');
    const td = focusToday();
    box.append(label, time, task, proj, row, lens, el('div', 'set-hint focus-today', td.sessions ? `Today: ${td.minutes} minutes in ${plural(td.sessions, 'session')}` : 'No focus sessions yet today'), focusChart({ onChange: () => renderAlarms() }));
    pop.append(box);
    paintFocusTime();
  }
  function wireFocus() {
    setInterval(checkFocus, 1000);
    checkFocus(); // a session that ran out while the app was closed
  }
