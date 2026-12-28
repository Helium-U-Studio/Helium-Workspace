  // ---------- clock ----------
  function tickClock() {
    const n = new Date();
    const sec = state.settings.clockSeconds ? `:${R.pad(n.getSeconds())}` : '';
    const hh = n.getHours();
    const time = state.settings.h12 ? `${hh % 12 || 12}:${R.pad(n.getMinutes())}${sec} ${hh < 12 ? 'am' : 'pm'}` : `${R.fmtTime(n)}${sec}`;
    const date = `${DOW_SHORT_JS[n.getDay()]} ${n.getDate()} ${MON[n.getMonth()]} ${n.getFullYear()}`;
    const t = $('#clock-time'), d = $('#clock-date');
    if (t.textContent !== time) t.textContent = time;
    if (d.textContent !== date) d.textContent = date;
  }

  // What only the window itself does, never a part of a split view: everything that rings, polls,
  // plays, updates or listens to the rest of the computer, and the bar at the top.
  function wireWindow() {
    wireSplit();
    wireControlCentre();
    wireMission();
    wireDockEdge();
    deskIconsFresh();
    wireMusic();
    wireAlarms();
    wireWidgets();
    wireOnline();
    wirePalette();
    wireReminders();
    wirePrivacy();
    wireLsp();
    wireAssistants();
    wireCalc();
    wireQuick();
    wireFidget();
    wirePlay();
    gmailSchedule();
    if (api && api.onReaderSaved) api.onReaderSaved(readerSaved);
    seqSchedule(); // searches still waiting at NCBI carry on
    adsRefresh();
    if (typeof l2dRefresh === 'function') l2dRefresh(); // Settings › Privacy shows whether a Live2D core was added
    if (!['off', 'mute', 'keep'].includes(state.settings.ytReroute)) state.settings.ytReroute = 'off';
    if (state.settings.ytReroute !== 'off') setTimeout(() => rerouteAutoStart(), 1500); // after WebView2 has started its audio; not after a crash
    wireLock();
    wireBoxes();
    wirePhone();
    wireNarrator();
    wireOffice();
    appFullscreenInit(); // the window can already be full screen before the page draws
    labTimersStart(); // lab timers carry on; any that ended while Helium was closed are marked done
    wireFocus();
    wireOnline2();
    if (api) api.onOpenSettings(() => setMode('settings'));
    if (api) api.onGotoDate((d) => goto(R.parse(d), 'day'));
    setInterval(checkReminders, 15000);
    setInterval(() => { if (!document.hidden) tickClock(); }, 1000);
    tickClock();
  }

  // ---------- wiring ----------
  function wire() {
    $('#btn-today').onclick = () => goto(new Date());
    $('#btn-prev').onclick = () => shift(-1);
    $('#btn-next').onclick = () => shift(1);
    $('#btn-new').onclick = () => openEditor(null, defaultSlot(state.cursor, 'event'));
    $('#btn-new-task').onclick = () => openEditor(null, defaultSlot(state.cursor, 'task'));
    nlWire();
    wireWheel();
    wirePicking();
    wireMenus();
    wireLibrary();
    wireVault();
    wireSpeech();
    lockWireFiles();
    wireVoice();
    wireBackups();
    wireNews();
    wireCapture();
    window.heliumDiagnostics.stt = () => ({ st: sttUI.st, job: sttUI.job, last: sttUI.last, err: sttUI.err, got: sttUI.got });
    window.heliumDiagnostics.sttWords = (blob) => sttWords(blob);
    window.heliumDiagnostics.lifeWithClip = (clip) => { const now = new Date().toISOString(); const p = { id: uid(), topic: (LIFE().topics[0] || {}).id || '', title: 'Clip note', html: '<p>Start.</p>', tags: [], attach: [clip], created: now, updated: now }; LIFE().posts.unshift(p); save(); state.mode = 'library'; libUI.tab = 'life'; lifeUI.topic = 'all'; lifeUI.post = p.id; render(); return p.id; };
    window.heliumDiagnostics.lifeHtml = (id) => (LIFE().posts.find((x) => x.id === id) || {}).html || '';
    window.heliumDiagnostics.vault = () => ({ st: vaultUI.st && { exists: vaultUI.st.exists, open: vaultUI.st.open, files: vaultUI.st.files ? vaultUI.st.files.length : null }, view: vaultUI.view && { kind: vaultUI.view.kind, hasUrl: !!vaultUI.view.url }, busy: vaultUI.busy, err: vaultUI.err });
    window.heliumDiagnostics.pdfClosedTask = () => (pdfLastTask ? { destroyed: !!pdfLastTask.destroyed } : null);
    window.heliumDiagnostics.pdf = () => (pdfNow ? { id: pdfNow.id, pages: pdfNow.pages.length, drawn: pdfNow.pages.filter((x) => x.drawn).length, spans: pdfNow.wrap.querySelectorAll('.textLayer span').length, highlights: pdfHl(pdfNow.it).length, textAt: pdfNow.it.textAt || 0 } : null);
    window.heliumDiagnostics.libAdd = async (file) => { const saved = await api.librarySave(file); addLibraryFiles([saved]); return LIB().items[LIB().items.length - 1].id; };
    window.heliumDiagnostics.libOpen = (id) => openLibrary(id);
    wireLab();
    wireTemplates();
    wireFeel(); wireFaces();
    wireLooks();
    wireQuickLook();
    if (PANE) paneReady(); // a part of a split view: everything below is the host's to do
    else wireWindow();
    // the tests rewrite the stand-in server's organism, to reach genera the trait table does not hold
    // the tests rewrite the stand-in server's organisms, to reach genera and species the real
    // stand-in does not return. names: one "Genus species" for every hit, or one per hit in order.
    window.heliumDiagnostics.seqRename = (...names) => {
      const r = seqRun();
      if (!r || !r.result || !names.length) return null;
      const flat = names.length === 2 && !String(names[1]).includes(' ') ? [`${names[0]} ${names[1]}`] : names.map(String);
      r.result.lineages = {};
      r.result.hits.forEach((h, i) => {
        const full = flat[Math.min(i, flat.length - 1)];
        const genus = full.split(' ')[0];
        h.sciname = full;
        h.title = `${full} strain T 16S ribosomal RNA, partial sequence`;
        // the hit keeps its own taxid, so what is saved still looks like a real run
        r.result.lineages[String(h.taxid)] = [{ taxid: 2, name: 'Bacteria', rank: 'domain' }, { taxid: 900000 + i, name: genus, rank: 'genus' }];
      });
      renderLabNow(); // renderSeqId only builds the tree; the Lab puts it in the view
      return r.result.hits.length;
    };
    window.heliumDiagnostics.seqTest = (o) => { if (o && o.pollMs) seqPollMs = o.pollMs; if (o && o.tick) return seqTick(); return null; };
    window.heliumDiagnostics.seqOut = () => (seqUI.lastOut ? { ...seqUI.lastOut } : null);
    window.heliumDiagnostics.seqid = () => ({ runs: state.seqRuns.length, timer: !!seqUI.timer, cur: seqRun() && { status: seqRun().status, rid: seqRun().rid, hits: seqRun().result ? seqRun().result.hits.length : null, error: seqRun().error } });
    window.heliumDiagnostics.gmail = () => ({ on: gmailOn(), timer: !!gmail.timer, unread: gmail.summary ? gmail.summary.unread : null, items: gmail.summary ? gmail.summary.items.length : 0, error: gmail.error, last: state.settings.gmailLast });
    document.addEventListener('selectionchange', trackRtSelection);
    f('attach-add').onclick = pickAttachments;
    f('attach-field').addEventListener('dragover', (e) => e.preventDefault());
    f('attach-field').addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); dropAttachments([...e.dataTransfer.files]); });
    $('#btn-new-ws').onclick = newWorkspace;
    $('#btn-new-note').onclick = () => newNote();
    $('#btn-add-media').onclick = pickMedia;
    $('#btn-add-yt').onclick = askYouTube;
    $('#notes-zoom-out').onclick = () => zoomBy(1 / 1.25);
    $('#notes-zoom-in').onclick = () => zoomBy(1.25);
    $('#notes-zoom').onclick = () => { const r = wallEl() && wallEl().getBoundingClientRect(); if (r) zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1); };
    $('#notes-fit').onclick = fitNotes;
    darkMQ.addEventListener('change', () => state.settings.theme === 'system' && applySettings());
    $('#btn-new-card').onclick = () => {
      const b = currentBoard();
      if (!b || !b.lists.length) return toast('Add a list to this board first.');
      openEditor(null, { type: 'task', nodate: true, board: b.id, list: b.lists[0].id });
    };
    document.execCommand('styleWithCSS', false, false);
    document.querySelectorAll('#f-rt-bar button').forEach((b) => {
      b.addEventListener('mousedown', (e) => e.preventDefault()); // keep the text selection
      b.onclick = () => rtCommand(b.dataset.cmd);
    });
    f('img-file').addEventListener('change', () => { addImages([...f('img-file').files]); f('img-file').value = ''; });
    f('desc').addEventListener('paste', (e) => {
      e.preventDefault(); // never take outside HTML: pictures come in as images, the rest as plain text
      const files = [...e.clipboardData.files];
      if (files.length) return addImages(files);
      document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    });
    f('desc').addEventListener('dragover', (e) => e.preventDefault());
    f('desc').addEventListener('drop', (e) => { e.preventDefault(); addImages([...e.dataTransfer.files]); });
    $('#btn-data').onclick = () => (api ? api.openDataFolder() : toast('Data is stored in this browser.'));
    $('#btn-test').onclick = testNotification;
    document.querySelectorAll('#mode button').forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
    document.querySelectorAll('#views button').forEach((b) => (b.onclick = () => setView(b.dataset.view)));
    document.querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
    document.querySelectorAll('#f-type button').forEach((b) => (b.onclick = () => setType(b.dataset.type)));
    $('#board-filter').addEventListener('input', (e) => { state.boardFilter = e.target.value; if (state.mode === 'boards') renderBoards(); });
    $('#board-hide-done').addEventListener('change', (e) => { state.boardHideDone = e.target.checked; if (state.mode === 'boards') renderBoards(); });

    $('#form').addEventListener('submit', submit);
    f('close').onclick = closeEditor;
    f('cancel').onclick = closeEditor;
    f('delete').onclick = deleteAll;
    f('delete-all').onclick = deleteAll;
    f('delete-one').onclick = deleteOne;
    f('done').onclick = () => {
      const { occ } = state.editing;
      closeEditor();
      toggleDone(occ);
    };
    f('dup').onclick = () => {
      const { ev } = state.editing;
      closeEditor();
      const before = snapshot();
      const copy = JSON.parse(JSON.stringify(ev));
      delete copy.uid;
      copy.id = uid();
      copy.title = `${ev.title} (copy)`;
      copy.created = copy.updated = new Date().toISOString();
      if (isTask(copy)) {
        copy.done = [];
        if (copy.board) copy.order = cardsIn(copy.board, copy.list).reduce((m, c) => Math.max(m, (c.order || 0) + 1), 0);
      }
      state.events.push(copy);
      save();
      render();
      undoable(`Duplicated “${ev.title}”`, before);
    };
    $('#board-sort').addEventListener('change', (e) => { state.boardSort = e.target.value; if (state.mode === 'boards') renderBoards(); });
    f('share').onclick = () => {
      const { ev, occ } = state.editing;
      closeEditor();
      openShare(ev, occ);
    };
    document.querySelectorAll('#share-overlay [data-share]').forEach((b) => (b.onclick = () => shareAction(b.dataset.share)));
    $('#share-close').onclick = closeShare;
    $('#share-overlay').addEventListener('mousedown', (e) => { if (e.target.id === 'share-overlay') closeShare(); });
    // Import: a calendar file, or a Helium share file (2.7)
    $('#btn-import').onclick = (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      showMenu(r.left, r.top - 4, [{ label: 'Calendar files (.ics)…', fn: importIcsFiles }, { label: 'Helium share file (.helium)…', fn: importShare }, { label: 'Trello board (.json)…', fn: importTrello }, { label: 'Markdown or Obsidian folder…', fn: importMarkdown }]);
    };
    f('reminder').addEventListener('input', () => { if (state.editing) state.editing.reminderTouched = true; });
    f('category').addEventListener('input', () => {
      state.editing.category = f('category').value || null;
      state.editing.color = null; // take the category's colour
      syncForm();
    });
    f('board').addEventListener('input', fillLists);
    f('list').addEventListener('input', () => { state.editing.list = f('list').value; });
    f('check-add').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); // don't submit the form
      const text = f('check-add').value.trim();
      if (!text) return;
      state.editing.checklist.push({ id: uid(), text, done: false });
      f('check-add').value = '';
      paintChecklist();
    });
    $('#overlay').addEventListener('mousedown', (e) => { if (e.target.id === 'overlay') closeEditor(); });
    ['nodate', 'allday', 'freq', 'interval', 'until-mode'].forEach((id) => f(id).addEventListener('input', syncForm));
    f('allday').addEventListener('change', () => { lastStart = readStart(); });
    ['sdate', 'stime'].forEach((id) => f(id).addEventListener('change', onStartChanged));

    $('#name-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#name-input').value.trim();
      if ((!name && !(nameCtx && nameCtx.allowEmpty)) || !nameCtx) return;
      const lim = parseInt($('#name-limit').value, 10);
      const stay = nameCtx.stay;
      nameCtx.onSave(name, nameCtx.color, lim > 0 ? Math.min(lim, 999) : null);
      closeName();
      if (stay) return;
      save();
      render();
    });
    $('#name-delete').onclick = () => {
      const res = nameCtx.onDelete();
      closeName();
      save();
      render();
      if (res) undoable(res.msg, res.before);
    };
    $('#name-close').onclick = $('#name-cancel').onclick = closeName;
    $('#name-overlay').addEventListener('mousedown', (e) => { if (e.target.id === 'name-overlay') closeName(); });

    document.addEventListener('keydown', (e) => {
      if (ringing) {
        if (e.key === 'Escape') { e.preventDefault(); stopRinging(); }
        return;
      }
      // F11 (Cmd + Ctrl + F on a Mac): full screen, from anywhere
      if (e.key === 'F11' || (e.metaKey && e.ctrlKey && e.key.toLowerCase() === 'f')) {
        e.preventDefault();
        appFullscreen(!appIsFullscreen());
        return;
      }
      if (PANE && (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'l') { e.preventDefault(); lockNowAction(); return; }
      // Ctrl/Cmd + K: search everything; with Shift, search the web. Works from anywhere except inside another dialog.
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        const busy = ['#overlay', '#share-overlay', '#name-overlay', '#confirm-overlay', '#restore-overlay'].some((s) => !$(s).hidden);
        if (!busy) { e.preventDefault(); if (e.shiftKey) openPalette(true, '? '); else openPalette(); }
        return;
      }
      // Ctrl/Cmd + \ : side by side; again, or a second press, goes back to the whole window
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === '\\') { e.preventDefault(); return void (PANE ? paneAsk('splitMenu') : splitOn() || !Splits.clean(state.settings.splitLast, SPLIT_MODES) ? splitMenu() : splitBack()); }
      if (!$('#palette').hidden) return; // the palette handles its own keys
      // F3, or Ctrl + ↑ away from text: every section at once
      if (!e.defaultPrevented && !e.altKey && !e.shiftKey && ((e.key === 'F3' && !e.target.closest?.('.monaco-editor, .pdf-wrap')) || (e.key === 'ArrowUp' && (e.ctrlKey || e.metaKey) && !isTyping(e.target) && !document.querySelector('.overlay:not([hidden])')))) { e.preventDefault(); return void openMission(); }
      if (!$('#confirm-overlay').hidden) {
        if (e.key === 'Escape') $('#confirm-no').click();
        return;
      }
      if (!$('#restore-overlay').hidden) {
        if (e.key === 'Escape') openRestore(false);
        return;
      }
      if (!$('#calc-pop').hidden && e.key === 'Escape') return openCalc(false);
      if (!$('#alarm-pop').hidden && e.key === 'Escape') return openAlarms(false);
      if (!$('#music-pop').hidden && e.key === 'Escape') return openMusic(false);
      if (!$('#share-overlay').hidden) {
        if (e.key === 'Escape') closeShare();
        return;
      }
      if (!$('#name-overlay').hidden) {
        if (e.key === 'Escape') closeName();
        return;
      }
      if (!$('#overlay').hidden) {
        if (e.key === 'Escape') closeEditor();
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#form').requestSubmit();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ',') { e.preventDefault(); return setMode('settings'); }
      const tgt = e.target instanceof Element ? e.target : document.body;
      // Ctrl + C / V / D on notes, tasks and cards (text fields keep their normal copy and paste)
      const typing = isTyping(tgt);
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !typing) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) { e.preventDefault(); return undo(); }
        if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); return redo(); }
        if (key === 'a' && state.mode === 'notes') { e.preventDefault(); vNotes().forEach((n) => noteSel.add(n.id)); return paintSel(); } // never what is not drawn
      }
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === 'Delete') { e.preventDefault(); return onDeleteKey(); }
        if (e.key === 'Escape' && state.mode === 'notes' && ink.tool) return setInkTool(null);
        if (e.key === 'Escape' && state.mode === 'notes' && noteSel.size) { noteSel.clear(); return paintSel(); }
        if (e.key === 'Escape' && (evSel.size || libSel.size)) return clearPicked();
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && !typing) {
        const key = e.key.toLowerCase();
        if (key === 'c' && copyItem()) { e.preventDefault(); return; }
        if (key === 'v') { e.preventDefault(); onPasteKey(); return; }
        if (key === 'd') { e.preventDefault(); onDuplicateKey(); return; }
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'p') return musicToggle();
      if (k === 'q') { e.preventDefault(); return ccOpen(); }
      if (k === 'a') return openAlarms();
      if (k === 'r') { e.preventDefault(); return openReminders(); }
      if (k === 'c') { e.preventDefault(); return openCalc(); }
      if (e.key === '/') { e.preventDefault(); return openPalette(true); }
      if (k === 'l' && !PANE) return setMode(state.mode === 'library' ? 'calendar' : 'library');
      if (k === 'g') { e.preventDefault(); return agendaOpen(); } // the full-screen day agenda (2.7)
      if (k === 'w') return !PANE && $('#widgets').classList.contains('open') ? closeWidgets() : openWidgets();
      if (k === 'b' && !PANE) return setMode(state.mode === 'boards' ? 'calendar' : 'boards');
      if (state.mode === 'boards' && k === 'n') { e.preventDefault(); return prNewKey(); }
      if (state.mode !== 'calendar') return;
      if (k === 'n') { e.preventDefault(); openEditor(null, defaultSlot(state.cursor, 'event')); }
      else if (k === 'k') { e.preventDefault(); openEditor(null, defaultSlot(state.cursor, 'task')); }
      else if (k === 't') goto(new Date());
      else if (k === 'd') setView('day');
      else if (k === 'w') setView('week');
      else if (k === 'm') setView('month');
      else if (k === 'y') setView('year');
      else if (e.key === 'ArrowLeft') shift(-1);
      else if (e.key === 'ArrowRight') shift(1);
    });

    let rt;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => state.mode === 'calendar' && state.view === 'month' && render(), 120);
    });


    // clock: move the now-line every minute, full redraw when the day rolls over
    let lastDay = R.fmtDate(new Date());
    setInterval(() => {
      const nowDay = R.fmtDate(new Date());
      if (nowDay !== lastDay) { lastDay = nowDay; if (state.mode === 'calendar' || state.mode === 'boards') render(); return; }
      if (state.mode !== 'calendar' || document.hidden) return;
      const line = document.querySelector('.now-line');
      if (line) { const n = new Date(); line.style.top = `${((n - R.startOfDay(n)) / MIN / 60) * HOUR}px`; }
      renderSidePanel();
    }, MIN);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      if (!PANE) tickClock();
      if (state.mode === 'calendar') render(); // catch up after being in the tray
    });
  }

  (async () => {
    if (!PANE && await lockGate()) return; // the workspace lock: nothing loads until the password is given
    await load();
    applySettings();
    if (api && api.platform === 'darwin') document.body.classList.add('mac');
    wire();
    render({ resetScroll: true });
    if (PANE) return; // the rest belongs to the window
    recordHistory(); // the starting point for Ctrl + Z
    // say so if the data was recovered from a backup, or can't be changed by this version
    if (api && api.dataStatus) {
      api.dataStatus().then((st) => {
        readOnly = !!(st && st.readOnly);
        if (st && st.note) { toast(st.note); clearTimeout(toastTimer); }
      }).catch(() => {});
    }
    checkReminders();
    askAutostart();
    startUpdates();
    // tell the Rust side the page is drawn, so it can swap the splash for this window
    if (api && api.ready) requestAnimationFrame(() => api.ready());
  })();
})();
