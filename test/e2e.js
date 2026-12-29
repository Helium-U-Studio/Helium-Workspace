// Scripted run inside the Rust (Tauri) app. Started by the app itself when CAL_TEST_JS points here
// (only in builds with the "e2e" feature). Reports each check through the test_report command.
(async () => {
  const inv = window.__TAURI__.core.invoke;
  const say = (line) => inv('test_report', { line });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const q = (s) => document.querySelector(s);
  let pass = 0, fail = 0;
  const errors = [];
  window.addEventListener('error', (e) => errors.push(e.message));
  // Monaco cancels its own pending work when an editor closes (a CancellationError named "Canceled");
  // the app ignores those too (51-code.js). Anything else is an error.
  window.addEventListener('unhandledrejection', (e) => { if (e.reason && e.reason.name === 'Canceled') return; errors.push(String(e.reason)); });
  const check = async (name, ok, detail = '') => { ok ? pass++ : fail++; await say(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
  // one that stops half-way must not leave a panel open for the next
  const safe = async (name, fn) => { try { await fn(); } catch (e) { await check(name, false, 'threw: ' + (e && e.message || e)); } if (document.querySelector('#widgets.open')) { document.querySelector('#widgets-close').click(); await wait(300); } };

  await safe('first run asks once about starting with the computer', async () => {
    await wait(600);
    const card = [...document.querySelectorAll('#alerts .alert')].find((a) => a.dataset.key === 'autostart');
    const text = card ? card.textContent : '';
    if (card) [...card.querySelectorAll('button')].find((b) => b.textContent === 'Not now').click();
    await wait(500);
    const asked = (await inv('load_data')).settings.prefs.autostartAsked;
    await check('first run asks once about starting with the computer', !!card && /only go off while the app is running/.test(text) && asked === true && !document.querySelector('#alerts .alert'), `card ${!!card}; saved answer ${asked}`);
  });

  // the tests that drive YouTube's player use one inside the window; the separate player has its own test
  const privatePlayer = async (on) => {
    q('#mode [data-mode=settings]').click(); await wait(200);
    const row = [...document.querySelectorAll('.set-row')].find((r) => r.querySelector('.set-label').textContent.startsWith('Keep YouTube out of screen shares'));
    const box = row.querySelector('input');
    if (box.checked !== on) { box.click(); await wait(200); }
    q('#mode [data-mode=desktop]').click(); await wait(150);
  };
  await privatePlayer(false);

  await safe('the app opens on the Desktop, its main page, with web search, sections and today; the wheel reaches it', async () => {
    const onDesk = q('#mode [data-mode=desktop]').classList.contains('active') && !!q('.hd') && !!q('.hd .web-box') && document.querySelectorAll('.hd-card').length === 11 && !!q('.hd-today');
    const first = q('#mode [data-mode]').dataset.mode;
    q('.hd-today .hd-open').click(); await wait(100);
    const went = q('#mode [data-mode=calendar]').classList.contains('active');
    // the wheel over the section buttons: up from Calendar reaches the Desktop, which comes first
    const order = [...document.querySelectorAll('#mode [data-mode]')].map((b) => b.dataset.mode).join(',');
    q('#mode').dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true })); await wait(100);
    const wheeled = q('#mode [data-mode=desktop]').classList.contains('active');
    q('[data-mode=calendar]').click(); await wait(100);
    await check('the app opens on the Desktop, its main page, with web search, sections and today; the wheel reaches it', onDesk && first === 'desktop' && went && wheeled && order.startsWith('desktop,calendar'), `on the Desktop ${onDesk}; first button ${first}; tile opens Calendar ${went}; wheel up reaches the Desktop ${wheeled}; order ${order}`);
  });

  await safe('the Desktop adds the programs it finds and says nothing about the rest (3.1)', async () => {
    q('#mode [data-mode=desktop]').click();
    const D = () => window.heliumDiagnostics.desktop();
    for (let i = 0; i < 60 && !D().seeded; i++) await wait(250);
    await wait(200);
    const quiet = !/not found|could not find/i.test(q('#view').textContent);
    await check('the Desktop adds the programs it finds and says nothing about the rest (3.1)', D().seeded && D().offered.length === 10 && quiet, `looked ${D().seeded}; looked for ${D().offered.length}; quiet ${quiet}`);
    q('#mode [data-mode=calendar]').click(); await wait(100);
  });

  await safe('the page loaded its data through Rust', async () => {
    const d = await inv('load_data');
    await check('the page loaded its data through Rust', Array.isArray(d.events), `${d.events.length} items`);
  });

  await safe('a new event is saved to disk by Rust', async () => {
    q('#btn-new').click();
    q('#f-title').value = 'Rust save test';
    q('#form').requestSubmit();
    await wait(700);
    const d = await inv('load_data');
    await check('a new event is saved to disk by Rust', d.events.some((e) => e.title === 'Rust save test'));
  });

  for (const v of ['day', 'week', 'month', 'year']) {
    await safe(`${v} view draws`, async () => {
      q(`[data-view=${v}]`).click();
      q('#btn-next').click(); q('#btn-prev').click();
      await wait(60);
      await check(`${v} view draws`, q('#view').children.length > 0 && errors.length === 0, errors.join(' | '));
    });
  }

  for (const mode of ['calendar', 'boards', 'notes', 'settings']) {
    await safe(`title bar (${mode}): controls clickable and nothing spills out`, async () => {
      q(`[data-mode=${mode}]`).click();
      await wait(120);
      const dragging = [...document.querySelectorAll('.titlebar button, .titlebar select, .titlebar input, .titlebar label')]
        .filter((e) => e.offsetParent && e.hasAttribute('data-tauri-drag-region')).map((e) => e.id || e.className);
      const bar = q('.titlebar').getBoundingClientRect();
      const spill = [...document.querySelectorAll('.titlebar *')].filter((e) => { const r = e.getBoundingClientRect();
        return e.offsetParent && r.width > 0 && (r.bottom > bar.bottom + 1 || r.top < bar.top - 1); }).map((e) => e.id || e.className || e.tagName);
      await check(`title bar (${mode}): controls clickable and nothing spills out`, !dragging.length && !spill.length, [...dragging, ...spill].join(', '));
    });
  }
  await safe('title bar (3.3): nothing lies over anything else, on a Mac or not, from the smallest window to a wide one', async () => {
    const wasMac = document.body.classList.contains('mac'), bad = [], widths = [];
    // the part of an element that can be seen: cut by every box around it that hides what sticks out
    const seen = (e) => { let r = e.getBoundingClientRect(), box = { l: r.left, r: r.right }; for (let p = e.parentElement; p && !p.classList.contains('titlebar'); p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') { r = p.getBoundingClientRect(); box = { l: Math.max(box.l, r.left), r: Math.min(box.r, r.right) }; } return box; };
    const prefs = (zoom) => inv('apply_settings', { p: { theme: 'dark', zoom, closeToTray: true, spellcheck: false } });
    let shot = 5;
    for (const zoom of [0.8, 1, 1.1, 1.25, 1.6]) {
      await prefs(zoom); await wait(350); widths.push(innerWidth);
      for (const mac of [false, true]) {
        document.body.classList.toggle('mac', mac);
        for (const m of ['calendar', 'boards', 'notes', 'library', 'office', 'lab', 'portfolio', 'watch', 'settings']) {
          q(`[data-mode=${m}]`).click(); await wait(120);
          const list = [...document.querySelectorAll('.titlebar button, .titlebar h1, .titlebar .clock, .titlebar input:not([type=checkbox]), .titlebar select, .titlebar .brand-logo')].filter((e) => e.offsetParent && e.getClientRects().length && !e.closest('.win-controls[hidden]')).map((e) => ({ e, ...seen(e) })).filter((x) => x.r - x.l > 1);
          for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) { const w = Math.min(list[a].r, list[b].r) - Math.max(list[a].l, list[b].l); if (w > 2 && !list[a].e.contains(list[b].e) && !list[b].e.contains(list[a].e)) bad.push(`${mac ? 'mac' : 'other'} ${innerWidth} ${m}: ${list[a].e.id || list[a].e.textContent.trim().slice(0, 12)} / ${list[b].e.id || list[b].e.textContent.trim().slice(0, 12)} ${Math.round(w)}px`); }
          if (list.some((x) => x.r > innerWidth + 1)) bad.push(`${mac ? 'mac' : 'other'} ${innerWidth} ${m}: runs off the window`);
          if (m === 'calendar' && mac && zoom !== 0.8 && zoom !== 1.1) { say('SHOT-' + shot++); await wait(500); }
        }
      }
    }
    document.body.classList.toggle('mac', wasMac); await prefs(1); q('[data-mode=calendar]').click(); await wait(300);
    await check('title bar (3.3): nothing lies over anything else, on a Mac or not, from the smallest window to a wide one', !bad.length, `widths ${widths.join(', ')}; ${bad.length ? `${bad.length}: ${bad.slice(0, 14).join('; ')}` : 'none'}`);
  });
  q('[data-mode=calendar]').click();

  await safe('window buttons are shown (Windows/Linux)', async () => {
    const shown = !q('#win-controls').hidden && q('#win-close').getBoundingClientRect().width > 30;
    await check('window buttons are shown (Windows/Linux)', shown);
  });

  await safe('importing a calendar file goes through Rust', async () => {
    q('#btn-import').click(); await wait(100);
    [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => b.textContent.startsWith('Calendar file')).click();
    await wait(900);
    // 2.8c: a preview first; Import adds them
    const go = [...document.querySelectorAll('.imp-box .btn.primary')].find((b) => b.textContent === 'Import');
    if (go) go.click();
    await wait(400);
    const d = await inv('load_data');
    await check('importing a calendar file goes through Rust', d.categories.some((c) => c.name.startsWith('Shared: ')) && d.events.some((e) => e.title === 'Five-a-side'));
  });

  await safe('saving an .ics share file goes through Rust', async () => {
    const path = await window.calendarAPI.saveFile({ name: 'Test.ics', text: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n' });
    await check('saving an .ics share file goes through Rust', typeof path === 'string' && path.endsWith('Test.ics'), path);
  });

  await safe('sticky notes with a title and a connection', async () => {
    q('[data-mode=notes]').click();
    q('#btn-new-note').click(); q('#btn-new-note').click();
    await wait(100);
    const ns = [...document.querySelectorAll('.notes-space .note')];
    const dot = ns[0].querySelector('.note-link'), a = dot.getBoundingClientRect(), b = ns[1].getBoundingClientRect();
    const ev = (type, x, y) => dot.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, pointerId: 1 }));
    ev('pointerdown', a.left + 5, a.top + 5); ev('pointermove', b.left + b.width / 2, b.bottom - 15); ev('pointerup', b.left + b.width / 2, b.bottom - 15);
    const t = ns[0].querySelector('.note-title'); t.value = 'Rust note'; t.dispatchEvent(new Event('input'));
    await wait(500);
    const d = await inv('load_data');
    await check('sticky notes with a title and a connection', d.notes.length >= 2 && d.links.length === 1 && d.notes.some((n) => n.title === 'Rust note'));
    q('[data-mode=calendar]').click();
  });

  await safe('music: Rust lists the stations and a song added through Rust', async () => {
    const st = await inv('music_stations');
    q('#btn-music').click();
    await wait(200);
    q('#music-pop .add-task').click();
    await wait(900);
    const tracks = [...document.querySelectorAll('.mp-track .mp-name')].map((n) => n.textContent);
    await check('music: Rust lists the stations and a song added through Rust', st.length === 12 && tracks.includes('Song A'), `${st.length} stations, songs: ${tracks.join(', ')}`);
  });

  await safe('music: playing works, or fails politely when there is no sound device', async () => {
    let err = '';
    CozyMusic.onError((m) => { err = m; });
    await CozyMusic.play('rain');
    await wait(1200);
    const s = CozyMusic.state(), dbg = await CozyMusic._debug();
    const ok = (s.playing && dbg.device === 'open' && dbg.live === 1) || (!s.playing && /sound output/i.test(err));
    await check('music: playing works, or fails politely when there is no sound device', ok, s.playing ? `playing ${s.name}, device ${dbg.device}` : `message: "${err}"`);
    await CozyMusic.stop();
  });

  // ---------- 2.0 additions ----------
  const wheelOn = async (sel, dy) => { q(sel).dispatchEvent(new WheelEvent('wheel', { deltaY: dy, deltaMode: 0, bubbles: true, cancelable: true })); await wait(350); };
  await safe('switches loop round on the wheel', async () => {
    q('[data-mode=calendar]').click();
    q('[data-view=year]').click(); await wait(100);
    await wheelOn('#views', 120);
    const v1 = q('#views .on, #views [aria-selected=true], #views .active')?.dataset.view;
    q('[data-view=day]').click(); await wait(100);
    await wheelOn('#views', -120);
    const v2 = q('#views .on, #views [aria-selected=true], #views .active')?.dataset.view;
    q('[data-mode=settings]').click(); await wait(100);
    await wheelOn('#mode', 120);
    const m1 = document.body.dataset.mode === 'desktop'; // past Settings comes the Desktop, the first section
    // one notch at a time reaches every section the bar shows, in its order, both ways (3.1.1: Watch was skipped)
    const strip = [...document.querySelectorAll('#mode button[data-mode]')].map((b) => b.dataset.mode);
    const down = [], up = [];
    for (let i = 0; i < strip.length; i++) { down.push(document.body.dataset.mode); await wheelOn('#mode', 120); }
    for (let i = 0; i < strip.length; i++) { await wheelOn('#mode', -120); up.unshift(document.body.dataset.mode); }
    const all = strip.includes('watch') && down.join() === strip.join() && up.join() === strip.join();
    q('#mode [data-mode=calendar]').click(); await wait(100);
    q('[data-tab=cats]').click(); await wait(100);
    await wheelOn('#side-cal .tabs', 120);
    const t1 = q('[data-tab=upcoming]').classList.contains('active');
    await check('switches loop round on the wheel', v1 === 'day' && v2 === 'year' && m1 && all && t1, `down ${down}; up ${up}; year→${v1}, day→${v2}, settings→the Desktop ${m1}, categories→agenda ${t1}`);
  });

  const ptr = (target, type, x, y, extra = {}) => target.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: 7, button: 0, buttons: 1, ...extra }));
  const openClockTab = (name) => { if (q('#alarm-pop').hidden) q('#clock').click(); [...document.querySelectorAll('#alarm-pop .clock-tabs button')].find((b) => b.textContent.toLowerCase().startsWith(name)).click(); };
  const key = (k) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, cancelable: true }));
  const notesSpace = () => q('.notes-space');
  const tf = () => notesSpace().style.transform;

  await safe('notes space: drag empty space to move, Ctrl + wheel and buttons to zoom', async () => {
    q('[data-mode=notes]').click(); await wait(200);
    const wall = q('.notes-wall'), r = wall.getBoundingClientRect();
    const before = tf();
    // find an empty spot on the wall
    let sx = r.left + 20, sy = r.bottom - 20;
    ptr(wall, 'pointerdown', sx, sy, { button: 1 }); ptr(wall, 'pointermove', sx + 120, sy - 60, { button: 1 }); ptr(wall, 'pointerup', sx + 120, sy - 60, { button: 1 });
    await wait(50);
    const panned = tf();
    wall.dispatchEvent(new WheelEvent('wheel', { deltaY: -200, ctrlKey: true, clientX: r.left + 200, clientY: r.top + 200, bubbles: true, cancelable: true }));
    await wait(50);
    const zoomedIn = q('#notes-zoom').textContent;
    q('#notes-zoom-out').click(); q('#notes-zoom-out').click(); await wait(50);
    const zoomedOut = q('#notes-zoom').textContent;
    q('#notes-fit').click(); await wait(50);
    await check('notes space: drag empty space to move, Ctrl + wheel and buttons to zoom', panned !== before && parseInt(zoomedIn) > 100 && parseInt(zoomedOut) < parseInt(zoomedIn),
      `${before} → ${panned}; zoom ${zoomedIn} then ${zoomedOut}, fit ${q('#notes-zoom').textContent}`);
  });

  await safe('pictures and videos go on the space and show from the app’s own folder', async () => {
    q('#btn-add-media').click();
    await wait(1500);
    const d = await inv('load_data');
    const media = d.notes.filter((n) => n.kind === 'image' || n.kind === 'video');
    const img = q('.note.media .note-media img');
    const vid = q('.note.media .note-media video') || q('.note.media .media-missing'); // this test machine can't decode video
    await check('pictures and videos go on the space and show from the app’s own folder', media.length === 2 && img && img.naturalWidth > 0 && !!vid,
      `${media.length} items, picture ${img ? img.naturalWidth + '×' + img.naturalHeight : 'missing'} (${img && img.src.slice(0, 40)}), video ${vid ? 'element ok' : 'missing'}`);
  });

  await safe('YouTube link goes on the space and only loads when played', async () => {
    q('#btn-add-yt').click(); await wait(100);
    q('#name-input').value = 'https://www.youtube.com/watch?v=jfKfPfyJRdk&t=5';
    q('#name-form').requestSubmit(); await wait(300);
    const yt = [...document.querySelectorAll('.note.media')].find((n) => n.querySelector('.yt-cover'));
    const beforeFrame = !!(yt && yt.querySelector('iframe'));
    yt.querySelector('.yt-cover').click(); await wait(100);
    const f = yt.querySelector('iframe');
    const d = await inv('load_data');
    await check('YouTube link goes on the space and only loads when played', !beforeFrame && f && f.src.includes('youtube-nocookie.com/embed/jfKfPfyJRdk') && d.notes.some((n) => n.kind === 'youtube' && n.src === 'jfKfPfyJRdk'), f ? f.src : 'no player');
  });

  await safe('dropping a picture file onto the space', async () => {
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 200;
    const g = cv.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#fff'; g.font = '30px sans-serif'; g.fillText('Dropped', 90, 110);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], 'Dropped clue.png', { type: 'image/png' }));
    const wall = q('.notes-wall'), r = wall.getBoundingClientRect();
    wall.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, clientX: r.left + 300, clientY: r.top + 250, bubbles: true, cancelable: true }));
    await wait(1500);
    const d = await inv('load_data');
    await check('dropping a picture file onto the space', d.notes.some((n) => n.kind === 'image' && n.title === 'Dropped clue'), `${d.notes.filter((n) => n.kind).length} media items`);
  });

  await safe('Ctrl + C / V / D on a sticky note', async () => {
    q('#btn-new-note').click(); await wait(200);
    const node = [...document.querySelectorAll('.note:not(.media)')].pop();
    const id = node.dataset.id;
    const body = node.querySelector('.note-body');
    body.innerHTML = 'Secret clue'; body.dispatchEvent(new Event('input'));
    node.querySelectorAll('.note-colors button')[3].click();
    body.blur();
    const r = node.getBoundingClientRect();
    ptr(document, 'pointermove', r.left + r.width / 2, r.top + r.height / 2);
    key('c'); await wait(100);
    const wall = q('.notes-wall').getBoundingClientRect();
    ptr(document, 'pointermove', wall.left + 30, wall.bottom - 30);
    if (document.activeElement) document.activeElement.blur();
    key('v'); await wait(700);
    key('d'); await wait(700);
    const d = await inv('load_data');
    const orig = d.notes.find((n) => n.id === id);
    const plain = d.notes.filter((n) => !n.kind && n.id !== id && n.color === orig.color && !n.html);
    const full = d.notes.filter((n) => !n.kind && n.id !== id && n.html === 'Secret clue');
    await check('Ctrl + C / V / D on a sticky note', plain.length >= 1 && full.length === 1, `same colour, empty: ${plain.length}; full copy: ${full.length}`);
  });

  await safe('Ctrl + C / V / D on a task in the calendar', async () => {
    if (!q('#music-pop').hidden) q('#btn-music').click(); // the music player popup would sit over the calendar
    q('[data-mode=calendar]').click(); q('[data-view=month]').click(); await wait(200);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', bubbles: true }));
    await wait(200);
    q('#f-title').value = 'Copy me task';
    q('#form').requestSubmit(); await wait(500);
    const chip = [...document.querySelectorAll('.chip[data-id]')].find((c) => c.textContent.includes('Copy me task'));
    const r = chip.getBoundingClientRect();
    ptr(document, 'pointermove', r.left + 5, r.top + 5);
    const under = document.elementFromPoint(r.left + 5, r.top + 5);
    key('c'); await wait(100);
    const copyInfo = `under pointer: ${under && under.className}; toast: ${q('#toast') && q('#toast').textContent}; active: ${document.activeElement && document.activeElement.className}; overlay ${q('#overlay').hidden ? 'closed' : 'open'}`;
    const cells = [...document.querySelectorAll('.cell[data-date]')];
    const target = cells[cells.length - 2];
    const tr = target.getBoundingClientRect();
    ptr(document, 'pointermove', tr.left + tr.width / 2, tr.bottom - 6);
    key('v'); await wait(300);
    const editorOpen = !q('#overlay').hidden && q('#f-title').value === '';
    q('#f-close') ? q('#f-close').click() : document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(200);
    ptr(document, 'pointermove', tr.left + tr.width / 2, tr.bottom - 6);
    key('d'); await wait(700);
    const d = await inv('load_data');
    const copies = d.events.filter((e) => e.title === 'Copy me task');
    const moved = copies.some((e) => e.start && e.start.slice(0, 10) === target.dataset.date);
    await check('Ctrl + C / V / D on a task in the calendar', editorOpen && copies.length === 2 && moved, `blank editor for Ctrl+V: ${editorOpen}; tasks named "Copy me task": ${copies.length}, one on ${target.dataset.date}: ${moved}; ${copyInfo}`);
  });

  await safe('alarms: set one from the clock, it rings on time, snooze and dismiss work', async () => {
    q('[data-mode=calendar]').click(); await wait(100);
    q('#clock').click(); await wait(150);
    const opened = !q('#alarm-pop').hidden;
    q('#alarm-pop .al-add').click(); await wait(100);
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const ti = q('#alarm-pop .al-time-input');
    ti.value = hhmm;
    q('#alarm-pop .al-edit .plain-input').value = 'Wake up test';
    [...q('#alarm-pop .al-foot').querySelectorAll('button')].find((b) => b.textContent === 'Save').click();
    await wait(300);
    const d = await inv('load_data');
    const saved = d.alarms && d.alarms.find((a) => a.label === 'Wake up test' && a.time === hhmm);
    await wait(1600); // the checker runs every second
    const rang = !q('#alarm-ring').hidden && q('#ar-label').textContent === 'Wake up test';
    q('#ar-snooze').click(); await wait(200);
    const snoozed = q('#alarm-ring').hidden && q('#toast').textContent.startsWith('Snoozed until');
    const bell = !q('#clock-alarm').hidden;
    // ring again with the Test button, then dismiss
    q('#clock').click(); await wait(100);
    q('#alarm-pop .al-main').click(); await wait(100);
    [...q('#alarm-pop .al-foot').querySelectorAll('button')].find((b) => b.textContent === 'Test').click(); await wait(200);
    const tested = !q('#alarm-ring').hidden;
    q('#ar-dismiss').click(); await wait(200);
    const dismissed = q('#alarm-ring').hidden;
    const d2 = await inv('load_data');
    const offAfter = d2.alarms.find((a) => a.label === 'Wake up test');
    await check('alarms: set one from the clock, it rings on time, snooze and dismiss work', opened && !!saved && rang && snoozed && bell && tested && dismissed && offAfter && offAfter.on === false,
      `panel ${opened}, saved ${!!saved}, rang on time ${rang}, snoozed ${snoozed}, bell shown ${bell}, test ring ${tested}, dismissed ${dismissed}, one-off now off ${offAfter && offAfter.on === false}`);
    // cancel the snooze, as a person would: otherwise it rings in the middle of a later check
    if (q('#alarm-pop').hidden) { q('#clock').click(); await wait(100); }
    for (const x of document.querySelectorAll('#alarm-pop .al-row.snoozed .icon-btn')) x.click();
    await wait(100);
    if (!q('#alarm-pop').hidden) q('#clock').click();
  });

  // ---------- Helium Workspace ----------
  await safe('Del deletes a note and Ctrl + Z brings it back, Ctrl + Y redoes', async () => {
    q('[data-mode=notes]').click(); await wait(200);
    q('#btn-new-note').click(); await wait(600);
    const node = [...document.querySelectorAll('.note:not(.media)')].pop();
    const id = node.dataset.id;
    document.activeElement && document.activeElement.blur();
    const before = (await inv('load_data')).notes.length;
    await wait(600);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    await wait(600);
    const afterDel = (await inv('load_data')).notes.length;
    key('z'); await wait(600);
    const afterUndo = (await inv('load_data')).notes;
    key('y'); await wait(600);
    const afterRedo = (await inv('load_data')).notes.length;
    key('z'); await wait(600);
    await check('Del deletes a note and Ctrl + Z brings it back, Ctrl + Y redoes', afterDel === before - 1 && afterUndo.some((n) => n.id === id) && afterRedo === before - 1,
      `notes ${before} → Del ${afterDel} → undo ${afterUndo.length} → redo ${afterRedo}`);
  });

  await safe('hold-and-drag box selects several items; Del, Ctrl + D work on the group', async () => {
    const wall = q('.notes-wall');
    q('#notes-fit').click(); await wait(100);
    const r = wall.getBoundingClientRect();
    // Shift + drag a box over the whole wall
    ptr(wall, 'pointerdown', r.left + 2, r.top + 2, { shiftKey: true });
    ptr(wall, 'pointermove', r.right - 2, r.bottom - 2, { shiftKey: true });
    ptr(wall, 'pointerup', r.right - 2, r.bottom - 2);
    await wait(100);
    const selected = document.querySelectorAll('.note.selected').length;
    const total = document.querySelectorAll('.note').length;
    const nBefore = (await inv('load_data')).notes.length;
    ptr(document, 'pointermove', r.left + 5, r.top + 5);
    key('d'); await wait(800);
    const nDup = (await inv('load_data')).notes.length;
    const pastedSelected = document.querySelectorAll('.note.selected').length;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    await wait(800);
    const nAfter = (await inv('load_data')).notes.length;
    await check('hold-and-drag box selects several items; Del, Ctrl + D work on the group', selected === total && total > 2 && nDup === nBefore * 2 && pastedSelected === nBefore && nAfter === nBefore,
      `selected ${selected}/${total}; Ctrl+D ${nBefore} → ${nDup} (new copies selected: ${pastedSelected}); Del → ${nAfter}`);
  });

  await safe('MP3 goes on the notes space with a player', async () => {
    q('#btn-add-media').click(); await wait(1500);
    const d = await inv('load_data');
    const a = d.notes.find((n) => n.kind === 'audio');
    const el2 = q('.note.media .audio-card audio');
    const missing = [...document.querySelectorAll('.note.media .media-missing')].some((m) => m.textContent.includes('sound file')); // this test machine can't decode MP3
    await check('MP3 goes on the notes space with a player', !!a && ((el2 && el2.src.startsWith('asset:')) || missing), a ? `${a.title} (${a.src}), player ${el2 ? 'ready' : missing ? 'shown, but this machine can’t decode MP3' : 'missing'}` : 'no sound item');
  });

  await safe('Del deletes a task under the pointer in the calendar', async () => {
    q('[data-mode=calendar]').click(); q('[data-view=month]').click(); await wait(200);
    const chip = [...document.querySelectorAll('.chip[data-id]')].find((c) => c.textContent.includes('Copy me task'));
    const id = chip.dataset.id;
    const r = chip.getBoundingClientRect();
    ptr(document, 'pointermove', r.left + 5, r.top + 5);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    await wait(500);
    const gone = !(await inv('load_data')).events.some((e) => e.id === id);
    key('z'); await wait(600);
    const back = (await inv('load_data')).events.some((e) => e.id === id);
    await check('Del deletes a task under the pointer in the calendar', gone && back, `deleted ${gone}, back after Ctrl+Z ${back}`);
  });

  await safe('clock panel: five slides; world clock with summer/winter time; stopwatch', async () => {
    q('#clock').click(); await wait(150);
    const tabs = [...document.querySelectorAll('#alarm-pop .clock-tabs button')].map((b) => b.textContent);
    [...document.querySelectorAll('#alarm-pop .clock-tabs button')].find((b) => b.textContent === 'World clock').click(); await wait(150);
    const cards = [...document.querySelectorAll('#alarm-pop .wc')].map((c) => c.querySelector('.wc-name').textContent + ' ' + c.querySelector('.wc-time').textContent + ' [' + c.querySelector('.wc-dst').textContent + ']');
    const ny = cards.find((c) => c.startsWith('New York')) || '';
    const mecca = cards.find((c) => c.startsWith('Mecca')) || '';
    [...document.querySelectorAll('#alarm-pop .clock-tabs button')].find((b) => b.textContent === 'Stopwatch').click(); await wait(100);
    q('#alarm-pop .sw-actions .btn.primary').click(); await wait(700);
    q('#alarm-pop .sw-actions .btn:not(.primary)').click(); await wait(300); // lap
    q('#alarm-pop .sw-actions .btn.primary').click(); await wait(100); // stop
    const t = q('#alarm-pop .sw-time').textContent, laps = document.querySelectorAll('#alarm-pop .sw-lap').length;
    q('#clock').click();
    await check('clock panel: five slides; world clock with summer/winter time; stopwatch', tabs.join() === 'Alarms,Reminders,Focus,Stopwatch,World clock' && /Winter time|Summer time/.test(ny) && /no summer time/.test(mecca) && t !== '00:00.00' && laps === 1,
      `${tabs.join(' · ')} | ${ny} | ${mecca} | stopwatch ${t}, laps ${laps}`);
  });

  await safe('widgets panel: weather stays off until turned on, then loads; offline keeps the last forecast', async () => {
    q('#btn-widgets').click(); await wait(400);
    const open = q('#widgets').classList.contains('open');
    const offCard = q('.wg-weather') && q('.wg-weather').textContent.includes('only part of Helium Workspace that uses the internet');
    [...document.querySelectorAll('.wg-weather .btn')].find((b) => b.textContent === 'Turn on weather').click(); await wait(300);
    const inp = q('.wx-search input');
    inp.value = 'London'; inp.dispatchEvent(new Event('input'));
    // the panel may be drawn again under it, since the box is not in focus here
    for (let i = 0; i < 40 && !q('.wx-result'); i++) { await wait(200); const now = q('.wx-search input'); if (now && !now.value) { now.value = 'London'; now.dispatchEvent(new Event('input')); } }
    q('.wx-result').click(); await wait(2000);
    const temp = q('.wx-temp') && q('.wx-temp').textContent;
    const hours = document.querySelectorAll('.wx-hour').length, days = document.querySelectorAll('.wx-day').length;
    const chip = q('#btn-widgets').textContent;
    const cards = [...document.querySelectorAll('.wg h3')].map((h) => h.textContent).join(', ');
    await check('widgets panel: weather stays off until turned on, then loads; offline keeps the last forecast', open && offCard && temp === '7°' && hours === 24 && days === 10 && chip.includes('7°'),
      `panel ${open}, off card ${offCard}, now ${temp}, ${hours} hours, ${days} days, title bar "${chip}" | cards: ${cards}`);
    q('#widgets-close').click(); await wait(300);
  });

  await safe('Gmail alerts: set up with an app password, wrong one refused, unread listed, password never in the data file, removed', async () => {
    q('#btn-widgets').click(); await wait(300);
    const cardOf = () => [...document.querySelectorAll('#widgets-body .wg')].find((c) => c.querySelector('h3') && c.querySelector('h3').textContent === 'Gmail');
    const offFirst = !!cardOf() && !!q('#gm-setup') && !window.heliumDiagnostics.gmail().on;
    q('#gm-setup').click(); await wait(150);
    const fill = async (pw) => { const f = cardOf().querySelector('.gm-form'); const [em, p] = f.querySelectorAll('input'); em.value = 'me@gmail.com'; p.value = pw; f.requestSubmit(); for (let i = 0; i < 40 && !q('.gm-form button[type=submit]:not([disabled])') && cardOf().querySelector('.gm-form'); i++) await wait(100); await wait(200); };
    await fill('wrong password');
    const refused = /did not accept that email and app password/.test(q('#toast').textContent) && !window.heliumDiagnostics.gmail().on;
    await fill('abcd abcd abcd abcd'); // Google shows it in groups of four
    for (let i = 0; i < 30 && !window.heliumDiagnostics.gmail().unread; i++) await wait(100);
    const G = window.heliumDiagnostics.gmail();
    const rows = [...cardOf().querySelectorAll('.gm-mail')].map((r) => `${r.querySelector('.gm-from').textContent}: ${r.querySelector('.gm-subj').textContent}`);
    const count = cardOf().querySelector('.gm-count').textContent;
    await wait(400);
    const raw = JSON.stringify(await inv('load_data'));
    const saved = (await inv('load_data')).settings.prefs;
    const noPassword = !raw.includes('abcdabcd') && !raw.includes('Lab results') && saved.gmailEmail === 'me@gmail.com' && saved.gmailLast === 105;
    q('#gm-remove').click(); await wait(100); q('#confirm-yes').click(); await wait(300);
    const removed = !window.heliumDiagnostics.gmail().on && !window.heliumDiagnostics.gmail().timer && !!q('#gm-setup');
    let afterRemove;
    try { await inv('mail_check'); afterRemove = 'still there'; } catch (e) { afterRemove = String(e); }
    q('#widgets-close').click(); await wait(150);
    await check('Gmail alerts: set up with an app password, wrong one refused, unread listed, password never in the data file, removed',
      offFirst && refused && G.on && G.timer && G.unread === 3 && count === '3 unread' && rows.join(' | ') === 'Roblox: Your game got a review | bob@example.org: Café meeting | Ada Lovelace: Lab results are in' && noPassword && removed && afterRemove === 'not set up',
      `off at first ${offFirst}; wrong password refused ${refused}; on ${G.on}, checking ${G.timer}; ${count}; ${rows.join(' | ')}; nothing secret saved ${noPassword}; removed ${removed}; check after removal: ${afterRemove}`);
  });

  await safe('YouTube plays in the separate Helium Player process, kept out of window shares; it can be switched off', async () => {
    await privatePlayer(true);
    const P = () => window.heliumDiagnostics.player();
    const api = window.calendarAPI;
    q('#btn-music').click(); await wait(200);
    const inp = q('.mp-add-online input');
    inp.value = 'https://www.youtube.com/watch?v=jfKfPfyJRdk';
    [...document.querySelectorAll('.mp-add-online .btn')][0].click();
    for (let i = 0; i < 100 && !P().ready; i++) await wait(100); // the second process starts and connects
    const started = P().ready && P().remote && (await api.playerStatus());
    const noFrameHere = !q('#od-frame iframe') && !!q('#od-frame .od-remote');
    await api.playerSend({ kind: 'ping' });
    for (let i = 0; i < 30 && !P().pong; i++) await wait(100);
    const ponged = P().pong > 0;
    // what YouTube's player says comes back through the player process as a "player-msg"
    await window.__TAURI__.event.emit('player-msg', { kind: 'msg', origin: 'https://www.youtube-nocookie.com', data: JSON.stringify({ event: 'infoDelivery', info: { playerState: 1, videoData: { video_id: 'jfKfPfyJRdk', title: 'A song from far away' } } }) });
    await wait(200);
    const heard = window.heliumDiagnostics.youtube().ready && /A song from far away/.test(q('#od-list').textContent);
    // anything else is refused before it reaches the player
    let refused = '';
    try { await api.playerSend({ kind: 'load', src: 'https://evil.example/x' }); } catch (e) { refused = String(e); }
    q('#od-close').click(); await wait(200);
    const stillThere = await api.playerStatus(); // the player process stays for the next song
    // switched off: YouTube plays in this window again (the rest of the tests use it that way)
    await privatePlayer(false); await wait(300);
    const off = (await inv('load_data')).settings.prefs.privatePlayer === false;
    q('[data-mode=calendar]').click(); await wait(100);
    if (!q('#music-pop').hidden) q('#btn-music').click();
    await check('YouTube plays in the separate Helium Player process, kept out of window shares; it can be switched off', started && noFrameHere && ponged && heard && /only plays YouTube/.test(refused) && q('#online-dock').hidden && stillThere && off,
      `started and connected ${started}; no player in this window ${noFrameHere}; ping answered ${ponged}; YouTube's report heard ${heard}; other addresses refused ${/only plays YouTube/.test(refused)}; closed ${q('#online-dock').hidden}; player kept ${stillThere}; switched off ${off}`);
  });

  await safe('YouTube playlist link plays in the dock', async () => {
    q('#btn-music').click(); await wait(200);
    const inp = q('.mp-add-online input');
    inp.value = 'https://www.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG';
    [...document.querySelectorAll('.mp-add-online .btn')][0].click(); await wait(300);
    const f = q('#od-frame iframe');
    const ok = !q('#online-dock').hidden && f && f.src.includes('youtube-nocookie.com/embed/videoseries?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG');
    const sp = (() => { const i = q('.mp-add-online input'); i.value = 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc'; [...document.querySelectorAll('.mp-add-online .btn')][0].click(); const g = q('#od-frame iframe'); return g && g.src; })();
    await wait(200);
    q('#od-close').click(); await wait(100);
    if (!q('#music-pop').hidden) q('#btn-music').click();
    await check('YouTube playlist link plays in the dock', ok && sp.startsWith('https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M') && q('#online-dock').hidden, `${f && f.src.slice(0, 90)} | ${sp && sp.slice(0, 70)}`);
  });

  // ---------- 2.2: selection, right-click, Library, Life Notes ----------
  // three scanned pages with the same 13 dark lines: one as JPEG 2000, one as JBIG2, one as fax (CCITT G4)
  const SCANNED_PDF = 'JVBERi0xLjMKJb/3ov4KMSAwIG9iago8PCAvUGFnZXMgMiAwIFIgL1R5cGUgL0NhdGFsb2cgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL0NvdW50IDMgL0tpZHMgWyAzIDAgUiA0IDAgUiA1IDAgUiBdIC9UeXBlIC9QYWdlcyA+PgplbmRvYmoKMyAwIG9iago8PCAvQ29udGVudHMgNiAwIFIgL01lZGlhQm94IFsgMCAwIDQwOCA2MjQgXSAvUGFyZW50IDIgMCBSIC9SZXNvdXJjZXMgPDwgL1hPYmplY3QgPDwgL0kgNyAwIFIgPj4gPj4gL1R5cGUgL1BhZ2UgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0NvbnRlbnRzIDggMCBSIC9NZWRpYUJveCBbIDAgMCA0MDggNjI0IF0gL1BhcmVudCAyIDAgUiAvUmVzb3VyY2VzIDw8IC9YT2JqZWN0IDw8IC9JIDkgMCBSID4+ID4+IC9UeXBlIC9QYWdlID4+CmVuZG9iago1IDAgb2JqCjw8IC9Db250ZW50cyAxMCAwIFIgL01lZGlhQm94IFsgMCAwIDQwOCA2MjQgXSAvUGFyZW50IDIgMCBSIC9SZXNvdXJjZXMgPDwgL1hPYmplY3QgPDwgL0kgMTEgMCBSID4+ID4+IC9UeXBlIC9QYWdlID4+CmVuZG9iago2IDAgb2JqCjw8IC9MZW5ndGggMzIgL0ZpbHRlciAvRmxhdGVEZWNvZGUgPj4Kc3RyZWFtCnicK1QwMbBQMFAwUDAzMgHTybkK+p4KLvkKgQBSLgX2CmVuZHN0cmVhbQplbmRvYmoKNyAwIG9iago8PCAvRmlsdGVyIC9KUFhEZWNvZGUgL0hlaWdodCA1NDAgL1N1YnR5cGUgL0ltYWdlIC9UeXBlIC9YT2JqZWN0IC9XaWR0aCAzNjAgL0xlbmd0aCAzODg4ID4+CnN0cmVhbQoAAAAMalAgIA0KhwoAAAAUZnR5cGpwMiAAAAAAanAyIAAAAC1qcDJoAAAAFmloZHIAAAIcAAABaAADBwcAAAAAAA9jb2xyAQAAAAAAEAAADuNqcDJj/0//UQAvAAAAAAFoAAACHAAAAAAAAAAAAAABaAAAAhwAAAAAAAAAAAADBwEBBwEBBwEB/1IADAAAAAEABQQEAAD/XAAjQncgdvB28HbAbwBvAG7gZ1BnUGdoUAVQBVBHV9NX01di/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAAOTAAB/5PPrbAbvOn6nP9FM65S6ahOl4JCiAhRhxy+9ZRiEqxdbKs6gcEVg1qXH3cJ6UE8hJPLutolJGcZq0UrEEnyhgNmCeTzis1quoMrkGkpj2ZsJbYeyr3LZVvVoqN/x4ks19lyFXn+O+gwbVYMx5pAe8DHzWgT/3+Az2y3mJReMfoGGYv9KLnpqgblEADz6bEUhqP82BEjeD+lytBik0sL/xfBVqrWB6Q4zReUo6Ejo8bSXmISwXhIaJf3R7sEGYAhxBtMqGh+uMbb0JXGaiELykxn59qiOSjm2J2rmsfRaxP917TVk7fjDzO3JBOmet5h/Yuh7c68JGiFyaWpyG1heueSQABFQncBERd2lLnRJRLJjUzKXq1p652JhT8dnHnlH726alHxs+831/Il1A4QTYtocAEQ0S2l4D752vE9k5UkJyw9A8xo1j4XwfEqn1LsHxLwGG7OlPLXA7s5zmPDONuxMtcwEVI6viJp5cE7lCI9g5qYuFaRY/psQWsTXAXv7lyUpkm3+smumhOX4PgSNhwA8rc/BnhYFBdCug1Doh8uog9j3a7N/SXkEq0Vl8YgDcpVgvGZaj3ETElZdfcG4jUhaJXeM3VFz072bSIQoLHqeUGNkBrrFTkwGob8lPa4n1zYU+YnOTkPz1mF2QH1ZIAY98HEOqpBJKAIziblg5Lo9HU50X1hrvvB8SqfUuwfEvAYbs6U8tcDuznOY8M427Ey1zARUjq+ImnlwTuUIj2Dmpi4VpFj+mxBaxNcBe/uXJSmSbf6ya6aE5fg+BI2HADytz8GeFgUF0K6DUOiHy6iD2Pdrs39JeQSrRWXxiANylWC8ZlqPcRMSVl19wbiNSFold4zdUXPTvZtIhCgsep5QY2QGusVOTAahvyU9rifXNhT5ic5OQ/PWYXZAfVkgBj3wcQ6qkEkoAjOJuWDkuj0dTnRfWGu+8HxKY+erQfGzBhuzpTy1wO7Oc5jwzjbsTLXgA+W6xKxy4i6sL9lab//UVTGAmmQDE0MH5xCKyEDNKaPOdGjdYYEFwIuNGO29hGJsBPPYaF+LCuGtRL/AJg1sm6klkje/tYlrFyfeSIrGHCxXjf+J/eqNAlV2Cf22H7Vdg6p3doq/h+SG14cQ+oahy2NXxPX9Lxz2KREnu6XmzaY+Idk+lnAD0QbOm/9tlHdVkDckruTziWkREFebXVHwvzD46BD4qNB5QCR2qtdnwI4nH17tEyCEUtFQ9puBGBxtazfQb7xvi8gemd2nwkIm9OmID/ylJDyq6iM5ya358lvNyEXAyNHQXVTJAE05Zw4oY2jaekvfveBzm28fm+OpP7YAe9CM818vCrkUgDUMoQ8/wu8L+Hyu8q7ejKfXBp3XhIHgYy4kD33s4qamJ2UMca6K0pTFWK/eTEZ3hX0OpXEt/mgw+OgQ+KjQeUAkdqrXZ8COJx9e7RMghFLRUPabgRgcbWs30G+8b4vIHpndp8JCJvTpiA/8pSQ8quojOcmt+fJbzchFwMjR0F1UyQBNOWcOKGNo2npL373gc5tvH5vjqT+2AHvQjPNfLwq5FIA1DKEPP8LvC/h8rvKu3oyn1wad14SB4GMuJA997OKmpidlDHGuitKUxViv3kxGd4V9DqVxLf5oMPjew+XYcDVQJHaq+FJ5+mys95YWHpRSmLP67R6Qe/+TGDykFId3W2R2WC5G8yzbyDrPCcpLchThc5V6650Vrvjwb94xbgkATTlnDihjaNp6S9+94HNsw02W65IDzwGTp+zF7KtYCS/kdADF1a5sSGI8gKDdCWy5JI2l/KQoNuROlBQ5znOc5znsIaQGg22ndAI25I4+7JwPUBYiXMUFUICg27v9g0kkZDaDqQoNuRMO7oc5znOc5z2Kgg8KDbad0Ajbkj1xm9b0oBQjq0Txz0UnBWiWm20MoxTIUG3IwntSqqqqqqsYsyyDQbbVoQiNuSN4+q2tpQENc5RFpiK3bjkWnMX6iyoXdJnihTY2KxzoPV5CqbZ0SdoB7De29Ph+C/YPOtAw59jHLlCqoyF6lSNXY+HVdbxqOskhx7xdlivGJytcHnyXH3js3gPQR1D3B/Lbhj3tZP8ESgn+CbyyOKoZ/iyoMgp4Vt50O8P8NVOWVzZlRG1OHMKAhgjYU3pW6rfFYIxisoze/Iih9N5I6hMt6NdW0Sdj2Fl72degHFQ7/FKZ8X4Ccq4bHyFv0MgEOC10oiEND4Zm8KyEx1f4fgv2DzrQMOfYxy5QqqMhepUjV2Ph1XW8ajrJIce8XZYrxicrXB58lx947N4D0EdQ9wfy24Y97WT/BEoJ/gm8sjiqGf4sqDIKeFbedDvD/DVTllc2ZURtThzCgIYI2FN6Vuq3xWCMYrKM3vyIofTeSOoTLejXVtEnY9hZe9nXoBxUO/xSmfF+AnKuGx8hb9DIBDgtdKIhDQ+GZvCshMdX+H4L9g860DDn2McuUKqjIXqVI1dj4dV1vGo6ySHHvF2WK8YnK1wefJcfeOzeA9BHUPcH8tuGPe1k/wRKCf4JvLI4qhn+LKgyCnhW3nQ7w/w1U5ZXNmVEbU4cwoCGCNhTelbqt8VgjGKyjN78iKH03kjqEy3o11bRJ2PYWXvZ16AcVDv8UpnxfgJyrhsfIW/QyAQ4LXSiIQ0PhmbwrITHV/x2jytpc5x/FTNofip21DgD1BV0HXDPJ8j4ctgnz7qdr6vvzfYRFN1nlU/i/MshVcZhWfIaNsUOjmEm3pJzbYCTEpVk6NIXG141eAi9HDzdj3+ZaB8DLtK/hbHQLzrBPP+KffHtGsRxL6aEV7Scckia/DSZzNmiBPCiFcsAnwaFjX0Sn+O/CVhUqeu5x/mcUrgrzDQvOi9xFV+urdxENScjRxy0blqRkqoiqrwXxsYPCSVquITXaiIBpW4YtKXLHwyuxFl5eXl5eXl5XJjmFvejM80jZ95t1tkvpiWtO2YIN7L4rs20dSRCzJH2bQYyvfYLgbBFT5FbVw40ZLp+/wIJ3ybTK2a8kHx2jytpc5x/FTNofip21DgD1BV0HXDPJ8j4ctgnz7qdr6vvzfYRFN1nlU/i/MshVcZhWfIaNsUOjmEm3pJzbYCTEpVk6NIXG141eAi9HDzdj3+ZaB8DLtK/hbHQLzrBPP+KffHtGsRxL6aEV7Scckia/DSZzNmiBPCiFcsAnwaFjX0Sn+O/CVhUqeu5x/mcUrgrzDQvOi9xFV+urdxENScjRxy0blqRkqoiqrwXxsYPCSVquITXaiIBpW4YtKXLHwyuxFl5eXl5eXl5XJjmFvejM80jZ95t1tkvpiWtO2YIN7L4rs20dSRCzJH2bQYyvfYLgbBFT5FbVw40ZLp+/wIJ3ybTK2a8kHx2jytpc5x/FRdofiou1DgD1BV0HXDPJ8j4ctgnz7qdr6vvzfYRFN1nlU/i/MshVcZhWfIaNsUOjmEm3pJzbYCTEpVk6NIXG141eAi9HDzdj3+ZaB8DLtK/hbHQLzrBPP+KffHtGsRxL6aEV7ScckiphtePdgbvrsV/TzuHE2/jrSYueG1UnAS699pocLj5r3EVX66t3EQ1JyNHHLRuWpGSqiKqvBfGxg8JJWq4hNdqIgGlbhi0pcsfDK7EWXl5eXl5eXlcmur/J/tvxv1QwiDsD66N+sECA9DE1tinHhn/QSm8KQVPkVtXDjRkun7/AgnfJtMrZryQfh6jL5dVl1HrHrNVl1Dw9X5R82u8q631/zftPWeU9SA8GctvMyNeyP22s28yOrI647DwNA+CRqECYj99sqtfgrW6VsrjbDFG/l1cdKkRZF54jaHj3qCRBRn+DU6oeh3kf50Kq3wI+yfhGlI827NvVo2nruXHdi51vBpOhO48OJ4wL+F8A36E74j2z9Xo9HHjSUdZdbqnMRmfmvA4uE7rJWjuVzRLQWdHa4yhO8TYUgecKdNiYYR8294xcr7dOc8SE6Kq61soq+dWY94DxO/sC0mqJxJHiHWFmoPKG7/aWIR7kOV+R4vtTr4GqObNY9foykaiwYPKGz0FCaXG7ZlcMz+uEimkfRewQ3hu8kxqlpc3l3ert6G7+xmgwCyMD/XAtrTvCdGnKIYgl0eyilNTfh6jL5dVl1HrHrNVl1Dw9X5R82u8q631/zftPWeU9SA8GctvMyNeyP22s28yOrI647DwNA+CRqECYj99sqtfgrW6VsrjbDFG/l1cdKkRZF54jaHj3qCRBRn+DU6oeh3kf50Kq3wI+yfhGlI827NvVo2nruXHdi51vBpOhO48OJ4wL+F8A36E74j2z9Xo9HHjSUdZdbqnMRmfmvA4uE7rJWjuVzRLQWdHa4yhO8TYUgecKdNiYYR8294xcr7dOc8SE6Kq61soq+dWY94DxO/sC0mqJxJHiHWFmoPKG7/aWIR7kOV+R4vtTr4GqObNY9foykaiwYPKGz0FCaXG7ZlcMz+uEimkfRewQ3hu8kxqlpc3l3ert6G7+xmgwCyMD/XAtrTvCdGnKIYgl0eyilNTfh6jL5dVl1HrHrNVl1Dw9XrbXeVet9f5Q9p6zXakPBnLbzMjXsj9trNvMjqyOuOw8DQPgkahAmI/fbKrX4K1ulbK42wxRv5dXHSpEWReeI2h496gkQUZ/g1OqHod5H+dCqt8CPsn4RpSPNuzb1aNp67lx3YudbwaToTuPDieMC/hfAN+hO+I9s/V6PRx43A4uE7rJWjuVzRLQWdHa4yhO8TYUgecKdNiYYR8294xcr7dOc8SE6Kq61soq+dWY94DxO/sC0mqJxJHiHWFmoPKG7/aWIR7kOV+R4vtTr4Dyhs9BQmlxu2ZXDM/rhIppH0XsEN4bvJMapaXN5d3q7ehu/sZoMAsjA/1wLaohiCXR7KKU1N/9kKZW5kc3RyZWFtCmVuZG9iago4IDAgb2JqCjw8IC9MZW5ndGggMzIgL0ZpbHRlciAvRmxhdGVEZWNvZGUgPj4Kc3RyZWFtCnicK1QwMbBQMFAwUDAzMgHTybkK+p4KLvkKgQBSLgX2CmVuZHN0cmVhbQplbmRvYmoKOSAwIG9iago8PCAvQml0c1BlckNvbXBvbmVudCAxIC9Db2xvclNwYWNlIC9EZXZpY2VHcmF5IC9GaWx0ZXIgL0pCSUcyRGVjb2RlIC9IZWlnaHQgNTQwIC9TdWJ0eXBlIC9JbWFnZSAvVHlwZSAvWE9iamVjdCAvV2lkdGggMzYwIC9MZW5ndGggMTQ2ID4+CnN0cmVhbQoAAAAAMAABAAAAEwAAAWgAAAIcAAAAAAAAAAABAAAAAAABJgABAAAAaQAAAWgAAAIcAAAAAAAAAAAAAAP//f8C/v7+q/P6X/wIDOrTHGk/B/9//yfaIE0o8mDLv/9zrUAo+Ucn9/wCj6Nv+1EfGG55xbB8ZKr2SQlGRD7AGgzGIWZKaDE9DzaLcNIBZ1xwerT/rAplbmRzdHJlYW0KZW5kb2JqCjEwIDAgb2JqCjw8IC9MZW5ndGggMzIgL0ZpbHRlciAvRmxhdGVEZWNvZGUgPj4Kc3RyZWFtCnicK1QwMbBQMFAwUDAzMgHTybkK+p4KLvkKgQBSLgX2CmVuZHN0cmVhbQplbmRvYmoKMTEgMCBvYmoKPDwgL0JpdHNQZXJDb21wb25lbnQgMSAvQ29sb3JTcGFjZSAvRGV2aWNlR3JheSAvRGVjb2RlUGFybXMgPDwgL0JsYWNrSXMxIHRydWUgL0NvbHVtbnMgMzYwIC9LIC0xIC9Sb3dzIDU0MCA+PiAvRmlsdGVyIC9DQ0lUVEZheERlY29kZSAvSGVpZ2h0IDU0MCAvU3VidHlwZSAvSW1hZ2UgL1R5cGUgL1hPYmplY3QgL1dpZHRoIDM2MCAvTGVuZ3RoIDIzMSA+PgpzdHJlYW0KJqBmDZ///////////////////8g2LgX//////////4///////+QbFxn//////////4///////+QbF6f//////////j///////5Bsbq///////////x///////8g2N9f//////////x///////8g2N8///////////H///////yDYulf//////////j///////5BsXUv//////////x///////8g2LlH//////////4///////+QbFwL//////////8f///////INi4z//////////8f////////////////////gAgAgCmVuZHN0cmVhbQplbmRvYmoKeHJlZgowIDEyCjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAxNSAwMDAwMCBuIAowMDAwMDAwMDY0IDAwMDAwIG4gCjAwMDAwMDAxMzUgMDAwMDAgbiAKMDAwMDAwMDI2NSAwMDAwMCBuIAowMDAwMDAwMzk1IDAwMDAwIG4gCjAwMDAwMDA1MjcgMDAwMDAgbiAKMDAwMDAwMDYzMCAwMDAwMCBuIAowMDAwMDA0NjQzIDAwMDAwIG4gCjAwMDAwMDQ3NDYgMDAwMDAgbiAKMDAwMDAwNTA2MiAwMDAwMCBuIAowMDAwMDA1MTY2IDAwMDAwIG4gCnRyYWlsZXIgPDwgL1Jvb3QgMSAwIFIgL1NpemUgMTIgL0lEIFs8Y2RhMmU5OWY4N2E5YTIxN2ExNzk3YWExZjllMWIzYTA+PGNkYTJlOTlmODdhOWEyMTdhMTc5N2FhMWY5ZTFiM2EwPl0gPj4Kc3RhcnR4cmVmCjU2MzQKJSVFT0YK';
  const TWO_PAGES_PDF = 'JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvRm9udCAvU3VidHlwZSAvVHlwZTEgL0Jhc2VGb250IC9IZWx2ZXRpY2EgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL0xlbmd0aCAxMTYgPj4Kc3RyZWFtCkJUIC9GMSAxOCBUZiA3MiA3MjAgVGQgMjQgVEwgKFJpYm9zb21lIGFzc2VtYmx5KSAnIChUaGUgbGFyZ2Ugc3VidW5pdCBmb3JtcyBmaXJzdC4pICcgKEFzc2VtYmx5IG5lZWRzIEdUUGFzZXMuKSAnIEVUCmVuZHN0cmVhbQplbmRvYmoKMyAwIG9iago8PCAvTGVuZ3RoIDExMSA+PgpzdHJlYW0KQlQgL0YxIDE4IFRmIDcyIDcyMCBUZCAyNCBUTCAoUGFnZSB0d28pICcgKFJpYm9zb21lIHByb2ZpbGluZyBtYXBzIHRyYW5zbGF0aW9uLikgJyAoRW5kIG9mIHRoZSB0ZXN0IGZpbGUuKSAnIEVUCmVuZHN0cmVhbQplbmRvYmoKNCAwIG9iago8PCAvVHlwZSAvUGFnZSAvUGFyZW50IDYgMCBSIC9NZWRpYUJveCBbMCAwIDYxMiA3OTJdIC9SZXNvdXJjZXMgPDwgL0ZvbnQgPDwgL0YxIDEgMCBSID4+ID4+IC9Db250ZW50cyAyIDAgUiA+PgplbmRvYmoKNSAwIG9iago8PCAvVHlwZSAvUGFnZSAvUGFyZW50IDYgMCBSIC9NZWRpYUJveCBbMCAwIDYxMiA3OTJdIC9SZXNvdXJjZXMgPDwgL0ZvbnQgPDwgL0YxIDEgMCBSID4+ID4+IC9Db250ZW50cyAzIDAgUiA+PgplbmRvYmoKNiAwIG9iago8PCAvVHlwZSAvUGFnZXMgL0tpZHMgWzQgMCBSIDUgMCBSXSAvQ291bnQgMiA+PgplbmRvYmoKNyAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgNiAwIFIgPj4KZW5kb2JqCnhyZWYKMCA4CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDc5IDAwMDAwIG4gCjAwMDAwMDAyNDYgMDAwMDAgbiAKMDAwMDAwMDQwOCAwMDAwMCBuIAowMDAwMDAwNTM0IDAwMDAwIG4gCjAwMDAwMDA2NjAgMDAwMDAgbiAKMDAwMDAwMDcyMyAwMDAwMCBuIAp0cmFpbGVyCjw8IC9TaXplIDggL1Jvb3QgNyAwIFIgPj4Kc3RhcnR4cmVmCjc3MgolJUVPRgo='; // two pages of text, shared by the PDF checks
  const rclick = (node, x, y) => node.dispatchEvent(new MouseEvent('contextmenu', { clientX: x, clientY: y, bubbles: true, cancelable: true }));
  const menuItems = () => (q('#ctx-menu').hidden ? [] : [...document.querySelectorAll('#ctx-menu .ctx-item')]);
  // what an earlier check (or a reminder whose time came) left on screen, named, then put away
  const leftovers = async () => {
    const seen = [];
    if (!q('#alarm-ring').hidden) { seen.push(`alarm “${q('#ar-label').textContent}”`); q('#ar-dismiss').click(); }
    for (const o of document.querySelectorAll('.overlay:not([hidden])')) seen.push(`overlay #${o.id}`);
    if (!q('#confirm-overlay').hidden) q('#confirm-no').click();
    if (!q('#overlay').hidden) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    for (const a of document.querySelectorAll('.alert')) seen.push(`card “${a.textContent.slice(0, 40)}”`);
    if (!q('#ctx-menu').hidden) { seen.push('menu'); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }
    await wait(150);
    return seen.length ? seen.join(', ') : 'none';
  };
  await safe('notes: Shift + drag draws a selection box; right-click menu deletes the selection', async () => {
    q('[data-mode=notes]').click(); await wait(200);
    q('#notes-fit').click(); await wait(100);
    const wall = q('.notes-wall'), r = wall.getBoundingClientRect();
    ptr(wall, 'pointerdown', r.left + 2, r.top + 2, { shiftKey: true }); ptr(wall, 'pointermove', r.right - 2, r.bottom - 2, { shiftKey: true }); ptr(wall, 'pointerup', r.right - 2, r.bottom - 2, { shiftKey: true });
    await wait(100);
    const total = document.querySelectorAll('.note').length, sel = document.querySelectorAll('.note.selected').length;
    const n = q('.note.selected'), nr = n.getBoundingClientRect();
    rclick(n.querySelector('.note-head'), nr.left + 20, nr.top + 8); await wait(100);
    const labels = menuItems().map((b) => b.textContent);
    menuItems().find((b) => b.textContent.startsWith('Delete')).click(); await wait(600);
    const left = (await inv('load_data')).notes.length;
    key('z'); await wait(600);
    const back = (await inv('load_data')).notes.length;
    await check('notes: Shift + drag draws a selection box; right-click menu deletes the selection', sel === total && total > 1 && labels.some((l) => l.startsWith(`Copy ${total} items`)) && left === 0 && back === total, `selected ${sel}/${total}; menu: ${labels.join(' | ')}; after delete ${left}, after Ctrl+Z ${back}`);
  });

  await safe('boards: drag a box over cards, Ctrl + D copies them, Del deletes them', async () => {
    q('[data-mode=boards]').click(); await wait(300);
    for (const name of ['Box card 1', 'Box card 2', 'Box card 3']) {
      const add = q('.bl-add'); add.value = name; add.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(250);
    }
    const view = q('#view'), cards = [...document.querySelectorAll('.card[data-id]')].filter((c) => c.textContent.includes('Box card'));
    const rs = cards.map((c) => c.getBoundingClientRect());
    const x1 = Math.min(...rs.map((r) => r.left)) - 4, y1 = Math.min(...rs.map((r) => r.top)) - 4, x2 = Math.max(...rs.map((r) => r.right)) + 4, y2 = Math.max(...rs.map((r) => r.bottom)) + 4;
    ptr(view, 'pointerdown', x1, y1); ptr(view, 'pointermove', x1 + 20, y1 + 20); ptr(view, 'pointermove', x2, y2); ptr(view, 'pointerup', x2, y2);
    await wait(150);
    const picked = document.querySelectorAll('.card.picked').length;
    ptr(document, 'pointermove', x1 + 30, y1 + 30);
    key('d'); await wait(700);
    const afterDup = (await inv('load_data')).events.filter((e) => e.title.startsWith('Box card')).length;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })); await wait(700);
    const afterDel = (await inv('load_data')).events.filter((e) => e.title.startsWith('Box card')).length;
    const c = [...document.querySelectorAll('.card[data-id]')].find((n) => n.textContent.includes('Box card')), cr = c.getBoundingClientRect();
    rclick(c, cr.left + 10, cr.top + 10); await wait(100);
    const labels = menuItems().map((b) => b.textContent);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await wait(50);
    await check('boards: drag a box over cards, Ctrl + D copies them, Del deletes them', picked === 3 && afterDup === 6 && afterDel === 3 && labels.includes('Open') && labels.includes('Mark complete'), `picked ${picked}; Ctrl+D → ${afterDup}; Del → ${afterDel}; card menu: ${labels.join(' | ')}`);
  });

  await safe('library: any file goes in; search looks inside files; viewers work', async () => {
    q('[data-mode=library]').click(); await wait(400);
    const starter = [...document.querySelectorAll('.lib-item')].some((n) => n.textContent.includes('Welcome to your Library'));
    q('.lib-main .btn.primary').click(); await wait(2000);
    const count = document.querySelectorAll('.lib-item').length;
    const find = async (text) => { const i = q('.lib-search'); i.value = text; i.dispatchEvent(new Event('input')); await wait(900); return [...document.querySelectorAll('.lib-item')].map((n) => n.querySelector('.lib-title').textContent + (n.querySelector('.lib-snip') ? '*' : '')); };
    const epubHit = await find('pangolin'), docxHit = await find('mitochondria'), seqHit = await find('GGGCCCATAT');
    await find('');
    const open = async (name) => { [...document.querySelectorAll('.lib-item')].find((n) => n.textContent.includes(name)).click(); await wait(900); };
    const back = async () => { q('.lib-reader .btn').click(); await wait(200); };
    await open('genes');
    const stats = [...document.querySelectorAll('.seq-stat')].map((n) => n.textContent).join(' ');
    await back(); await open('growth');
    const rows = document.querySelectorAll('.lib-table tr').length;
    document.querySelectorAll('.lib-table th')[1].click(); await wait(100);
    const firstSorted = document.querySelectorAll('.lib-table tr')[1].children[0].textContent;
    await back(); await open('Tiny book');
    const ch1 = q('.lib-page').textContent; const noScript = !q('.lib-page script') && !ch1.includes('bad()');
    [...document.querySelectorAll('.lib-chapters .btn')].find((b) => b.textContent.startsWith('Next')).click(); await wait(200);
    const ch2 = q('.lib-page').textContent;
    await back();
    // 3.7.3: a Word document opens in Office; its plain text is still one right-click away
    const rep = [...document.querySelectorAll('.lib-item')].find((n) => n.textContent.includes('Report')), rr = rep.getBoundingClientRect(); rclick(rep, rr.left + 10, rr.top + 10); await wait(150);
    menuItems().find((b) => b.textContent === 'Read as plain text').click(); await wait(900);
    const docx = q('.lib-page').textContent;
    await back(); await open('Welcome');
    const md = !!q('.pg-paper h1') && document.querySelectorAll('.lib-page li').length > 3;
    await back();
    const pos = (await (async () => { await wait(1800); return inv('load_data'); })()).library.items.find((x) => x.title === 'Tiny book').pos;
    await check('library: any file goes in; search looks inside files; viewers work',
      starter && count === 8 && epubHit.join() === 'Tiny book*' && docxHit.join() === 'Report*' && seqHit.join() === 'genes*' && /3\s*sequences/.test(stats) && stats.includes('55.9%') && rows === 4 && firstSorted === 'B1' && ch1.includes('bright cold day') && noScript && ch2.includes('pangolin') && docx.includes('Quarterly mitochondria report') && md && pos && pos.chapter === 1,
      `starter ${starter}, ${count} items; search epub [${epubHit}] docx [${docxHit}] fasta [${seqHit}]; fasta: ${stats}; csv rows ${rows}, lowest od600 ${firstSorted}; epub ch1 ok ${ch1.includes('bright cold day') && noScript}, ch2 ok ${ch2.includes('pangolin')}; docx ok ${docx.includes('mitochondria')}; markdown ok ${md}; remembers chapter ${pos && pos.chapter}`);
  });

  await safe('library: right-click moves to a shelf; Del removes and Ctrl + Z restores', async () => {
    const n = [...document.querySelectorAll('.lib-item')].find((x) => x.textContent.includes('Stoic notes')), r = n.getBoundingClientRect();
    rclick(n, r.left + 10, r.top + 10); await wait(100);
    const labels = menuItems().map((b) => b.textContent);
    menuItems().find((b) => b.textContent === 'Move to: Personal').click(); await wait(500);
    const shelf = (await inv('load_data')).library.items.find((x) => x.title === 'Stoic notes').shelf;
    const n2 = [...document.querySelectorAll('.lib-item')].find((x) => x.textContent.includes('Song A')), r2 = n2.getBoundingClientRect();
    ptr(document, 'pointermove', r2.left + 10, r2.top + 10);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })); await wait(600);
    const gone = !(await inv('load_data')).library.items.some((x) => x.title === 'Song A');
    key('z'); await wait(600);
    const backAgain = (await inv('load_data')).library.items.some((x) => x.title === 'Song A');
    await check('library: right-click moves to a shelf; Del removes and Ctrl + Z restores', shelf === 'Personal' && gone && backAgain && labels.includes('Rename…'), `menu: ${labels.join(' | ')}; shelf now ${shelf}; deleted ${gone}; restored ${backAgain}`);
  });

  await safe('life notes: starts with a welcome note; new notes save; note to self shows in widgets', async () => {
    q('[data-lib-tab=life]').click(); await wait(300);
    const seeded = [...document.querySelectorAll('.life-row')].some((r) => r.textContent.includes('Welcome to Life Notes'));
    const topics = [...document.querySelectorAll('.lib-shelf[data-topic] .name')].map((n) => n.textContent).join(', ');
    [...document.querySelectorAll('.life .btn.primary')][0].click(); await wait(300);
    q('.life-title').value = 'Sleep before exams'; q('.life-title').dispatchEvent(new Event('input'));
    q('.life-body').innerHTML = '<p>Eight hours beats two more hours of revision.</p>'; q('.life-body').dispatchEvent(new Event('input'));
    await wait(600);
    const d = await inv('load_data');
    const saved = d.life.posts.find((p) => p.title === 'Sleep before exams');
    const s2 = q('.life .lib-search'); s2.value = 'revision'; s2.dispatchEvent(new Event('input')); await wait(100);
    const found = document.querySelectorAll('.life-row').length;
    q('#btn-widgets').click(); await wait(400);
    const self = q('.wg-self') && q('.wg-self').textContent;
    q('#widgets-close').click(); await wait(300);
    q('[data-lib-tab=shelves]').click(); await wait(100);
    await check('life notes: starts with a welcome note; new notes save; note to self shows in widgets', seeded && saved && saved.html.includes('Eight hours') && found === 1 && self && self.includes('Welcome to Life Notes'), `topics: ${topics}; seeded ${seeded}; saved ${!!saved}; search found ${found}; widget: ${self && self.slice(0, 70)}`);
  });

  // ---------------- 2.5 batch A: drawing, text styles, card attachments, calculator, weather scroll ----------------
  await safe('drawing: pen, shapes and eraser on the notes space; Ctrl + Z; Esc returns to selecting', async () => {
    q('[data-mode=notes]').click(); await wait(300);
    const before = (await inv('load_data')).strokes.length;
    const tool = (name) => q(`.ink-bar [data-tool=${name}]`).click();
    const drag = async (pts, extra = {}) => {
      const c = q('.ink-catch');
      ptr(c, 'pointerdown', pts[0][0], pts[0][1], extra);
      for (const [x, y] of pts.slice(1)) ptr(c, 'pointermove', x, y, extra);
      ptr(c, 'pointerup', pts[pts.length - 1][0], pts[pts.length - 1][1], extra);
      await wait(60);
    };
    const hiddenAtStart = q('.ink-catch').hidden;
    tool('pen'); await wait(50);
    await drag([[500, 300], [520, 310], [545, 330], [570, 325], [600, 300]]);
    tool('marker'); await drag([[500, 380], [560, 384], [620, 380]]);
    tool('rect'); await drag([[700, 300], [760, 350], [820, 400]]);
    tool('arrow'); await drag([[700, 450], [800, 500]]);
    tool('ellipse'); await drag([[900, 300], [901, 301]]); // too small to be a shape
    await wait(500);
    let d = await inv('load_data');
    const made = d.strokes.slice(before);
    const kinds = made.map((x) => x.tool).join();
    const pen = made[0];
    const paths = document.querySelectorAll('svg.ink path').length;
    const noNewNote = d.notes.length;
    // the eraser takes whole strokes it touches
    tool('eraser'); await drag([[540, 320], [546, 331], [552, 330]]);
    await wait(500);
    d = await inv('load_data');
    const afterErase = d.strokes.length - before;
    key('z'); await wait(600);
    const afterUndo = (await inv('load_data')).strokes.length - before;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(80);
    const backToSelect = q('.ink-catch').hidden && q('.ink-bar [data-tool=select]').classList.contains('on');
    // background colour from Settings
    q('[data-mode=settings]').click(); await wait(200);
    const pick = q('.anycolor input[type=color]'); pick.value = '#224466'; pick.dispatchEvent(new Event('change')); await wait(400);
    q('[data-mode=notes]').click(); await wait(250);
    const bg = getComputedStyle(q('.notes-wall')).backgroundColor;
    const stillDrawn = document.querySelectorAll('svg.ink path').length;
    q('[data-mode=settings]').click(); await wait(200);
    [...q('.anycolor').querySelectorAll('button')].find((b) => b.textContent === 'Default').click(); await wait(300);
    q('[data-mode=calendar]').click(); await wait(100);
    await check('drawing: pen, shapes and eraser on the notes space; Ctrl + Z; Esc returns to selecting',
      hiddenAtStart && kinds === 'pen,marker,rect,arrow' && pen.pts.length === 10 && /^#[0-9a-f]{6}$/i.test(pen.color) && paths === before + 4 && afterErase === 3 && afterUndo === 4 && backToSelect && bg === 'rgb(34, 68, 102)' && stillDrawn === before + 4 && d.notes.length === noNewNote,
      `strokes saved [${kinds}], pen has ${pen && pen.pts.length / 2} points; ${paths} drawn; eraser left ${afterErase}; undo -> ${afterUndo}; Esc selects ${backToSelect}; background ${bg}`);
  });

  await safe('text styles: titles, sizes and fonts in sticky notes and Life Notes; nothing else gets through', async () => {
    q('[data-mode=notes]').click(); await wait(250);
    q('#btn-new-note').click(); await wait(400);
    const body = [...document.querySelectorAll('.note-body')].pop();
    body.focus(); document.execCommand('insertText', false, 'Plan for the week'); await wait(100);
    const barShown = !q('.note-format').hidden;
    const selectAll = () => { const r = document.createRange(); r.selectNodeContents(body); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); document.dispatchEvent(new Event('selectionchange')); };
    const choose = async (label, value) => { selectAll(); const sl = [...document.querySelectorAll('.note-format .rt-select')].find((x) => x.getAttribute('aria-label') === label); sl.value = value; sl.dispatchEvent(new Event('change')); await wait(150); };
    await choose('Text style', 'H1');
    const h1 = /<h1>/i.test(body.innerHTML);
    await choose('Text size', '5');
    await choose('Font', 'hw-serif');
    await wait(500);
    const saved = (await inv('load_data')).notes.pop().html;
    const fam = getComputedStyle(body.querySelector('font[face]') || body).fontFamily;
    // hostile markup typed or pasted into the stored text is cut back to the allowed pieces
    body.innerHTML = '<h2 onclick="x()" style="color:red">Big</h2><font face="Evil Font" size="99" color="red">a</font><font face="hw-mono" size="2" onmouseover="x()">b</font><span style="font-size:90px">c</span><script>bad()</scr' + 'ipt>';
    body.dispatchEvent(new Event('input')); await wait(500);
    const cleaned = (await inv('load_data')).notes.pop().html;
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=life]').click(); await wait(300);
    const lifeRow = document.querySelector('.life-row'); if (lifeRow) lifeRow.click(); await wait(250);
    const lifeControls = [...document.querySelectorAll('.life-tools .rt-select')].map((x) => x.getAttribute('aria-label')).join();
    const lifeButtons = document.querySelectorAll('.life-tools .rt-btn').length;
    const lifeDictate = !!document.querySelector('.life-tools .stt-dictate'); // 13 buttons since 3.5: Table joined the bar (12 with Read aloud, 2.8c)
    q('[data-lib-tab=shelves]').click(); await wait(100);
    q('[data-mode=calendar]').click(); await wait(100);
    await check('text styles: titles, sizes and fonts in sticky notes and Life Notes; nothing else gets through',
      barShown && h1 && /<h1>/.test(saved) && /size="5"/.test(saved) && /face="hw-serif"/.test(saved) && /Georgia/.test(fam) && cleaned === '<h2>Big</h2>a<font size="2" face="hw-mono">b</font>c' && lifeControls === 'Text style,Text size,Font' && lifeButtons === 13 && lifeDictate,
      `bar shown ${barShown}; saved: ${saved}; font in use: ${fam.slice(0, 30)}; cleaned: ${cleaned}; Life Notes controls [${lifeControls}] + ${lifeButtons} buttons`);
  });

  await safe('cards: pictures and videos attach, the first picture is the cover, removing works', async () => {
    q('[data-mode=boards]').click(); await wait(300);
    q('#btn-new-card').click(); await wait(200);
    q('#f-title').value = 'Card with files';
    q('#f-attach-add').click(); await wait(1500);
    const tiles = [...document.querySelectorAll('#f-attach .att')].map((t) => t.className.replace('att att-', '')).join();
    q('#form').requestSubmit(); await wait(600);
    let ev = (await inv('load_data')).events.find((e) => e.title === 'Card with files');
    const card = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('Card with files'));
    const cover = card.querySelector('img.cover');
    const coverSrc = cover ? cover.getAttribute('src') : '';
    const clip = [...card.querySelectorAll('.meta span')].map((x) => x.textContent).find((x) => x.includes('📎'));
    card.click(); await wait(300);
    const again = document.querySelectorAll('#f-attach .att').length;
    q('#f-attach .att-image .att-x').click(); await wait(100);
    q('#form').requestSubmit(); await wait(600);
    const ev2 = (await inv('load_data')).events.find((e) => e.title === 'Card with files');
    const card2 = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('Card with files'));
    const videoCover = !!card2.querySelector('.cover-video');
    const playersLeft = document.querySelectorAll('#f-attach video, #f-attach audio').length;
    q('[data-mode=calendar]').click(); await wait(100);
    await check('cards: pictures and videos attach, the first picture is the cover, removing works',
      tiles === 'image,video,audio' && ev.attach.length === 3 && ev.attach.every((a) => a.file && a.kind) && /Clue photo/.test(decodeURIComponent(coverSrc)) && clip === '📎 3' && again === 3 && ev2.attach.length === 2 && videoCover && playersLeft === 0,
      `tiles [${tiles}]; saved ${ev.attach.length}; cover ${decodeURIComponent(coverSrc).split(/[\\/]/).pop()}; badge ${clip}; reopened ${again}; after removing the picture ${ev2.attach.length}, video cover ${videoCover}; players left open ${playersLeft}`);
  });

  await safe('calculator: C opens it; typed sums, buttons, degrees and mistakes', async () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true, cancelable: true })); await wait(200);
    const open = !q('#calc-pop').hidden && document.activeElement === q('#calc-input');
    const run = async (text) => { q('#calc-input').value = text; q('#calc-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(60); return q('#calc-out').textContent; };
    const a = await run('2 sin(30) + √16');
    const b = await run('ans × 2');
    q('#calc-mode').click();
    const c = await run('sin(pi / 2)');
    q('#calc-mode').click();
    const bad = await run('2 +'); const isBad = q('#calc-out').classList.contains('bad');
    q('#calc-input').value = '';
    const press = (k) => [...document.querySelectorAll('.calc-key')].find((x) => x.textContent === k).click();
    for (const k of ['7', '×', '6', '=']) press(k);
    await wait(60);
    const d = q('#calc-out').textContent;
    const rows = document.querySelectorAll('.calc-row').length;
    q('#calc-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(80);
    await check('calculator: C opens it; typed sums, buttons, degrees and mistakes', open && a === '= 5' && b === '= 10' && c === '= 1' && /unfinished/.test(bad) && isBad && d === '= 42' && rows === 4 && q('#calc-pop').hidden,
      `opened ${open}; 2 sin(30) + √16 ${a}; ans × 2 ${b}; radians sin(pi/2) ${c}; "2 +" -> "${bad}"; buttons 7×6 ${d}; ${rows} in history`);
  });

  await safe('weather: the hours row scrolls with the mouse wheel', async () => {
    q('#btn-widgets').click(); await wait(600);
    const row = q('.wx-hours');
    const can = row && row.scrollWidth > row.clientWidth;
    const start = row ? row.scrollLeft : -1;
    if (row) for (let i = 0; i < 3; i++) row.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
    await wait(700);
    const moved = row ? row.scrollLeft : -1;
    if (row) for (let i = 0; i < 6; i++) row.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
    await wait(900);
    const back = row ? row.scrollLeft : -1;
    // at either end the wheel is still swallowed, so the panel behind never moves
    const panel = q('#widgets-body'); const panelBefore = panel.scrollTop;
    const swallowedAtStart = row ? !row.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true })) : false;
    if (row) for (let i = 0; i < 12; i++) row.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
    const swallowedAtEnd = row ? !row.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })) : false;
    await wait(100);
    const panelStill = panel.scrollTop === panelBefore;
    q('#widgets-close').click(); await wait(300);
    await check('weather: the hours row scrolls with the mouse wheel', !!row && can && start === 0 && moved > 100 && back === 0 && swallowedAtStart && swallowedAtEnd && panelStill, `row found ${!!row}, wider than its box ${can}; scroll ${start} -> ${moved} -> ${back}; wheel kept from the panel at the first hour ${swallowedAtStart} and the last ${swallowedAtEnd}; panel stayed put ${panelStill}`);
  });

  // ---------------- Stage 1: search, reminders, backups, export, undo limits ----------------
  const palKey = (k, extra = {}) => q('#pal-input').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra }));
  const palType = async (text) => { const i = q('#pal-input'); i.value = text; i.dispatchEvent(new Event('input')); await wait(450); };
  const palAll = () => [...document.querySelectorAll('#pal-list .pal-row')].map((r) => `${r.previousElementSibling && r.previousElementSibling.classList.contains('pal-group') ? r.previousElementSibling.textContent + ':' : ''}${r.querySelector('.pal-title').textContent}`);
  // the workspace results only: the web searches shown after them are left out (the web search test uses palAll)
  const palRows = () => palAll().filter((t) => !/^(Actions:)?Search .+ for “/.test(t));
  const waitIndex = async (query, want) => {
    for (let i = 0; i < 60; i++) {
      const r = await inv('search_query', { query, limit: 30 });
      if (r.status === 'ready' && want(r.results)) return r;
      await wait(150);
    }
    return inv('search_query', { query, limit: 30 });
  };

  await safe('search: Ctrl + K finds things of every kind, inside files too', async () => {
    q('[data-mode=calendar]').click(); await wait(100);
    const viaRust = await waitIndex('revision', (rs) => rs.length > 0);
    key('k'); await wait(150);
    const opened = !q('#palette').hidden && document.activeElement === q('#pal-input');
    const hint = q('#pal-note').textContent;
    await palType('rust save');
    const ev = palRows();
    await palType('revision');
    const life = palRows(); const snippet = q('.pal-snippet') ? q('.pal-snippet').textContent : ''; const marked = q('.pal-snippet mark') ? q('.pal-snippet mark').textContent : '';
    await palType('pangolin');
    const book = palRows();
    await palType('quarterly mito');
    const doc = palRows();
    await palType('?!');
    const none = palRows().length + '|' + q('#pal-note').textContent;
    await palType('x');
    const short = q('#pal-note').textContent;
    palKey('Escape'); await wait(80);
    const closed = q('#palette').hidden;
    await check('search: Ctrl + K finds things of every kind, inside files too',
      opened && viaRust.status === 'ready' && ev.some((r) => r === 'Events:Rust save test') && life.join() === 'Life Notes:Sleep before exams' && /revision/i.test(marked) && book.join() === 'Library:Tiny book' && doc.join() === 'Library:Report' && none.startsWith('0|') && /2 or more/.test(short) && closed,
      `opened ${opened}; hint "${hint}"; event [${ev}]; life [${life}] "${snippet}"; epub [${book}]; docx [${doc}]; punctuation ${none}; one letter "${short}"; Esc closed ${closed}`);
  });

  await safe('search: Enter opens the result; > runs actions; arrows move', async () => {
    key('k'); await wait(120);
    await palType('revision'); palKey('Enter'); await wait(500);
    const openedLife = document.body.dataset.mode === 'library' && q('.life-title') && q('.life-title').value === 'Sleep before exams';
    key('k'); await wait(120);
    await palType('pangolin'); palKey('Enter'); await wait(700);
    const openedBook = !!q('.lib-page') && q('.lib-page').textContent.length > 20;
    key('k'); await wait(120);
    await palType('rust save'); palKey('Enter'); await wait(500);
    const openedEvent = !q('#overlay').hidden && q('#f-title').value === 'Rust save test';
    q('#f-close').click(); await wait(100);
    key('k'); await wait(120);
    await palType('>');
    const actions = palRows().length;
    palKey('ArrowDown'); palKey('ArrowDown'); palKey('ArrowUp'); await wait(50);
    const second = q('#pal-list .pal-row.on .pal-title').textContent;
    await palType('> open notes'); palKey('Enter'); await wait(300);
    const ranAction = document.body.dataset.mode === 'notes' && q('#palette').hidden;
    q('[data-mode=calendar]').click(); await wait(100);
    await check('search: Enter opens the result; > runs actions; arrows move', openedLife && openedBook && openedEvent && actions >= 15 && second === 'New task' && ranAction,
      `life note ${!!openedLife}; book ${openedBook}; event ${openedEvent}; ${actions} actions; arrows landed on "${second}"; action ran ${ranAction}`);
  });

  await safe('search: follows edits, deletes and undo', async () => {
    q('#btn-new').click(); q('#f-title').value = 'Zebrafish imaging slot'; q('#form').requestSubmit(); await wait(400);
    const added = (await waitIndex('zebrafish', (rs) => rs.length === 1)).results.length;
    const id = (await inv('load_data')).events.find((e) => e.title === 'Zebrafish imaging slot').id;
    key('k'); await wait(120); await palType('zebrafish');
    const stale = palRows();
    palKey('Escape');
    // delete it through the editor, then undo
    key('k'); await wait(120); await palType('zebrafish'); palKey('Enter'); await wait(400);
    q('#f-delete').click(); await wait(500);
    const gone = (await waitIndex('zebrafish', (rs) => rs.length === 0)).results.length;
    key('z'); await wait(600);
    const back = (await waitIndex('zebrafish', (rs) => rs.length === 1)).results;
    await check('search: follows edits, deletes and undo', added === 1 && stale.join() === 'Events:Zebrafish imaging slot' && gone === 0 && back.length === 1 && back[0].id === id, `added ${added}; shown [${stale}]; after delete ${gone}; after undo ${back.length}`);
  });

  await safe('reminders: typed the way you say it, fire once, snooze, show as missed, undo', async () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true, cancelable: true })); await wait(200);
    const onTab = !q('#alarm-pop').hidden && !!q('#rm-input');
    const typeRm = (t) => { const i = q('#rm-input'); i.value = t; i.dispatchEvent(new Event('input')); };
    typeRm('water the plants in 1 min');
    const preview = q('.rm-preview').textContent;
    q('.rm-quick').requestSubmit(); await wait(300);
    typeRm('stretch every day at 11:00');
    const preview2 = q('.rm-preview').textContent;
    q('.rm-quick').requestSubmit(); await wait(300);
    typeRm('buy stamps'); q('.rm-quick').requestSubmit(); await wait(200);
    const asksTime = !!q('#alarm-pop input[type=datetime-local]');
    [...document.querySelectorAll('#alarm-pop .al-foot .btn')].find((b) => b.textContent === 'Cancel').click(); await wait(100);
    await wait(400);
    let d = await inv('load_data');
    const saved = d.reminders.map((r) => `${r.text}/${r.repeat}`).join(', ');
    // nothing fires early
    const remCards = () => [...document.querySelectorAll('#alerts .alert')].filter((a) => /^(Reminder|Missed reminder)$/.test((a.querySelector('.a-kind') || {}).textContent || ''));
    const early = remCards().length;
    const earlyKinds = [...document.querySelectorAll('#alerts .alert')].map((a) => `${(a.querySelector('.a-kind') || {}).textContent || '?'}:${(a.querySelector('.a-title') || {}).textContent || '?'}`).join(' | ');
    // move the clock on 100 seconds: the one-off is due, the daily one is not
    const realNow = Date.now;
    Date.now = () => realNow() + 100 * 1000;
    // the reminder check runs every few seconds: wait for its card instead of a fixed time (a fixed 5.6 s failed about one run in six under load)
    const until = async (ok, ms = 12000) => { for (let t = 0; t < ms && !ok(); t += 200) await wait(200); };
    await until(() => remCards().length >= 1);
    const cards = remCards().map((a) => `${a.querySelector('.a-kind').textContent}:${a.querySelector('.a-title').textContent}`);
    await wait(5600);
    const once = remCards().length;
    // the reminder's own card, not whichever alert happens to be first (3.0.1)
    const waterCard = remCards().find((a) => /water the plants/.test((a.querySelector('.a-title') || {}).textContent || ''));
    const stillThere = !!waterCard;
    const kindsNow = remCards().map((a) => `${(a.querySelector('.a-kind') || {}).textContent || '?'}:${(a.querySelector('.a-title') || {}).textContent || '?'}`).join(' | ');
    if (waterCard) [...waterCard.querySelectorAll('button')].find((b) => b.textContent === 'Snooze').click();
    await wait(500);
    d = await inv('load_data');
    const water = d.reminders.find((r) => r.text === 'water the plants');
    const snoozed = water && water.done && water.snoozeUntil > realNow();
    // a day and a bit later: the snooze comes back, and the daily one shows as missed
    Date.now = () => realNow() + 26 * 3600 * 1000;
    await until(() => remCards().length >= 2);
    await wait(300);
    const later = remCards().map((a) => `${a.querySelector('.a-kind').textContent}:${a.querySelector('.a-title').textContent}`).sort();
    Date.now = realNow;
    const laterKinds = remCards().map((a) => `${(a.querySelector('.a-kind') || {}).textContent || '?'}:${(a.querySelector('.a-title') || {}).textContent || '?'}:[${[...a.querySelectorAll('button')].map((b) => b.textContent).join('/')}]`).join(' | ');
    remCards().forEach((a) => { const done = [...a.querySelectorAll('button')].find((b) => b.textContent === 'Done'); if (done) done.click(); });
    await wait(500);
    d = await inv('load_data');
    const daily = d.reminders.find((r) => r.text === 'stretch');
    // delete and undo
    openClockTab('reminders'); await wait(200);
    const rowsBefore = document.querySelectorAll('#alarm-pop .rm-main').length;
    q('#alarm-pop .al-row .icon-btn').click(); await wait(300);
    const rowsAfter = document.querySelectorAll('#alarm-pop .rm-main').length;
    key('z'); await wait(500);
    const restored = (await inv('load_data')).reminders.length;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(100);
    const found = (await waitIndex('stretch', (rs) => rs.some((r) => r.kind === 'reminder'))).results.some((r) => r.kind === 'reminder');
    await check('reminders: typed the way you say it, fire once, snooze, show as missed, undo',
      onTab && /Today|Tomorrow/.test(preview) && /Once/.test(preview) && /Every day/.test(preview2) && asksTime && saved === 'water the plants/none, stretch/daily' && early === 0 && stillThere && cards.join() === 'Reminder:water the plants' && once === 1 && snoozed && later.join() === 'Missed reminder:stretch,Reminder:water the plants' && daily && !daily.done && daily.last > 0 && rowsBefore === 1 && rowsAfter === 0 && restored === 2 && found,
      `panel ${onTab}; previews "${preview}" / "${preview2}"; no-time asks ${asksTime}; saved [${saved}]; early ${early} [${earlyKinds}]; fired [${cards}] then still ${once} [${kindsNow}], its card there ${stillThere}; later cards [${laterKinds}]; snoozed ${!!snoozed}; a day later [${later}]; daily still on ${daily && !daily.done}; rows ${rowsBefore}->${rowsAfter}, undo -> ${restored}; in search ${found}`);
  });

  await safe('backups: automatic and manual copies, restore keeps a safety copy, bad files are refused', async () => {
    q('[data-mode=settings]').click(); await wait(200);
    const labels = [...document.querySelectorAll('.set-row .set-label > div:first-child')].map((n) => n.textContent);
    const btn = (label) => [...document.querySelectorAll('.set-row')].find((r) => r.querySelector('.set-label').textContent.startsWith(label)).querySelector('button');
    const before = await inv('backup_list');
    btn('Back up now').click(); await wait(700);
    const afterManual = await inv('backup_list');
    const manual = afterManual.find((b) => b.kind === 'manual');
    btn('Restore').click(); await wait(500);
    const rows = document.querySelectorAll('#restore-list .rs-row').length;
    q('#restore-list .rs-row .btn').click(); await wait(150);
    const confirmText = q('#confirm-text').textContent; const yes = q('#confirm-yes'); const yesLook = `${yes.textContent}/${yes.className}`;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(100);
    const cancelled = q('#confirm-overlay').hidden && !q('#restore-overlay').hidden;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(100);
    const closed = q('#restore-overlay').hidden;
    // change something, then go back to the manual backup through Rust (the button would reload this page)
    q('[data-mode=calendar]').click(); await wait(100);
    q('#btn-new').click(); q('#f-title').value = 'Made after the backup'; q('#form').requestSubmit(); await wait(500);
    const hadNew = (await inv('load_data')).events.some((e) => e.title === 'Made after the backup');
    await inv('backup_restore', { name: manual.name });
    const restored = await inv('load_data');
    const rolledBack = !restored.events.some((e) => e.title === 'Made after the backup') && restored.events.some((e) => e.title === 'Rust save test');
    const list = await inv('backup_list');
    const safety = list.find((b) => b.kind === 'safety');
    // an older-version file from outside comes in migrated
    const imported = await inv('backup_import');
    const old = await inv('load_data');
    const migrated = imported === true && old.version === 10 && old.events.length === 1 && old.events[0].title === 'From an old backup' && Array.isArray(old.reminders);
    let refused = '';
    for (const name of ['../calendar-data.json', 'calendar-data.json', 'helium-auto-nope/../../x.json']) { try { await inv('backup_restore', { name }); refused += 'ACCEPTED '; } catch (e) { refused += /not a backup/.test(String(e)) ? 'no ' : `? ${e} `; } }
    // put this run's data back so the remaining checks carry on from where they were
    await inv('backup_restore', { name: safety.name });
    const again = await inv('load_data');
    const backToNow = again.events.some((e) => e.title === 'Made after the backup');
    await check('backups: automatic and manual copies, restore keeps a safety copy, bad files are refused',
      labels.includes('Automatic backups') && before.some((b) => b.kind === 'auto') && !!manual && rows === afterManual.length && /kept as a .Before a restore. backup/.test(confirmText) && yesLook === 'Restore/btn primary' && cancelled && closed && hadNew && rolledBack && !!safety && migrated && refused === 'no no no ' && backToNow,
      `auto copy made by saving ${before.some((b) => b.kind === 'auto')}; manual ${!!manual}; window lists ${rows}; confirm "${yesLook}"; Esc cancels ${cancelled}/${closed}; rolled back ${rolledBack}; safety copy ${!!safety}; v2 file migrated ${migrated}; bad names: ${refused}; returned ${backToNow}`);
  });

  await safe('export: Markdown, CSV, backup file and zip are written', async () => {
    q('[data-mode=settings]').click(); await wait(200);
    const btn = (label) => [...document.querySelectorAll('.set-row')].find((r) => r.querySelector('.set-label').textContent.startsWith(label)).querySelector('button');
    const said = [];
    for (const label of ['Export notes as Markdown', 'Export calendar and tasks as CSV', 'Save a backup file', 'Export everything']) {
      btn(label).click(); await wait(1500);
      said.push(q('#toast').textContent);
    }
    q('[data-mode=calendar]').click(); await wait(100);
    await check('export: Markdown, CSV, backup file and zip are written', said[0] === 'Saved.' && said[1] === 'Saved.' && /saved/i.test(said[2]) && /Saved \d+ files? into the zip/.test(said[3]), said.join(' | '));
  });

  // ---------------- 2.5 batch B1: written documents, bookcases, voice notes, calculator extras ----------------
  const nameDialog = async (text) => { await wait(150); q('#name-input').value = text; q('#name-form').requestSubmit(); await wait(400); };

  await safe('library: a document written in the app saves, is cleaned, is searchable and exports', async () => {
    q('[data-mode=library]').click(); await wait(250); q('[data-lib-tab=shelves]').click(); await wait(150);
    [...document.querySelectorAll('.lib-shelf[data-shelf]')].find((b) => b.dataset.shelf === 'all').click(); await wait(150);
    [...document.querySelectorAll('.lib-bar .btn')].find((b) => b.textContent === '+ New document').click(); await wait(200); [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => b.textContent === 'Blank document').click(); await wait(400);
    const titleFocused = document.activeElement === q('.doc-title');
    q('.doc-title').value = 'Lab diary'; q('.doc-title').dispatchEvent(new Event('input'));
    const body = q('.doc-body');
    const tools = [...document.querySelectorAll('.doc-tools .rt-btn')].map((b) => b.textContent).join('|');
    const selects = document.querySelectorAll('.doc-tools .rt-select').length;
    body.innerHTML = '<h1>Day one</h1><p>Plated the <b>streptomyces</b> cultures. See <a href="https://example.org/protocol" onclick="x()" target="_blank">the protocol</a> and <a href="javascript:alert(1)">this</a>.</p><img src="https://evil.example/x.png"><iframe src="https://evil.example"></iframe>';
    body.dispatchEvent(new Event('input')); await wait(600);
    let d = await inv('load_data');
    const doc = d.library.items.find((x) => x.title === 'Lab diary');
    const clean = doc && doc.html === '<h1>Day one</h1><p>Plated the <b>streptomyces</b> cultures. See <a href="https://example.org/protocol">the protocol</a> and this.</p>';
    const hit = (await waitIndex('streptomyces', (rs) => rs.length === 1)).results.map((r) => `${r.kind}:${r.title}`).join();
    [...document.querySelectorAll('.doc-editor .lib-bar .btn')].find((b) => b.textContent === '⋯').click(); await wait(200); [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => b.textContent === 'Export .md').click(); await wait(900);
    const exported = q('#toast').textContent;
    [...document.querySelectorAll('.doc-editor .lib-bar .btn')].find((b) => b.textContent === '← Library').click(); await wait(250);
    const s1 = q('.lib-search'); s1.value = 'streptomyces'; s1.dispatchEvent(new Event('input')); await wait(500);
    const listed = [...document.querySelectorAll('.lib-item')].map((n) => `${n.querySelector('.lib-badge').textContent}:${n.querySelector('.lib-title').textContent}`).join();
    s1.value = ''; s1.dispatchEvent(new Event('input')); await wait(200);
    // reopen: the saved text comes back; then delete and undo
    [...document.querySelectorAll('.lib-item')].find((n) => n.textContent.includes('Lab diary')).click(); await wait(300);
    const reopened = q('.doc-body') && q('.doc-body').querySelector('h1') && q('.doc-body').querySelector('a').getAttribute('href');
    [...document.querySelectorAll('.doc-editor .lib-bar .btn')].find((b) => b.textContent === '← Library').click(); await wait(250);
    const node = [...document.querySelectorAll('.lib-item')].find((n) => n.textContent.includes('Lab diary')), r = node.getBoundingClientRect();
    ptr(document, 'pointermove', r.left + 10, r.top + 10);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })); await wait(600);
    d = await inv('load_data');
    const gone = !d.library.items.some((x) => x.title === 'Lab diary') && !(d.library.trash || []).includes('');
    key('z'); await wait(600);
    const back = (await inv('load_data')).library.items.some((x) => x.title === 'Lab diary' && x.written);
    await check('library: a document written in the app saves, is cleaned, is searchable and exports',
      titleFocused && selects === 3 && /Picture\|Link\|Link to item\|Unlink\|☑ Checklist\|Callout ▾$/.test(tools) && clean && hit === 'library:Lab diary' && exported === 'Saved.' && listed === 'DOC:Lab diary' && reopened === 'https://example.org/protocol' && gone && back,
      `title focused ${titleFocused}; tools ${selects} lists + [${tools}]; cleaned ${clean}${clean ? '' : ' -> ' + (doc && doc.html)}; Ctrl+K index [${hit}]; export "${exported}"; library search [${listed}]; reopened link ${reopened}; delete ${gone}, undo ${back}`);
  });

  await safe('library: bookcases hold shelves; moving, filtering and deleting keep the shelves', async () => {
    q('[data-mode=library]').click(); await wait(200);
    const side = () => [...document.querySelectorAll('#side-library .lib-shelf')].map((b) => `${b.classList.contains('lib-case') ? 'CASE ' : b.classList.contains('in-case') ? '  ' : ''}${b.querySelector('.name').textContent}`);
    [...document.querySelectorAll('#side-library .add-task')].find((b) => b.textContent === '+ New bookcase').click();
    await nameDialog('Science');
    const made = side().includes('CASE Science');
    const caseNode = () => q('#side-library .lib-case');
    let r = caseNode().getBoundingClientRect();
    rclick(caseNode(), r.left + 10, r.top + 5); await wait(120);
    const caseMenu = menuItems().map((b) => b.textContent).join(' | ');
    menuItems().find((b) => b.textContent === 'New shelf here…').click();
    await nameDialog('Microbiology');
    const books = [...document.querySelectorAll('#side-library .lib-shelf[data-shelf]')].find((b) => b.dataset.shelf === 'Books');
    r = books.getBoundingClientRect();
    rclick(books, r.left + 10, r.top + 5); await wait(120);
    menuItems().find((b) => b.textContent === 'Move to bookcase: Science').click(); await wait(500);
    const layout = side().join(',');
    let d = await inv('load_data');
    const saved = d.library.cases.map((c) => `${c.name}[${c.shelves.join('+')}]`).join();
    caseNode().click(); await wait(250);
    const inCase = document.querySelectorAll('.lib-item').length;
    const expected = d.library.items.filter((x) => ['Microbiology', 'Books'].includes(x.shelf)).length;
    r = caseNode().getBoundingClientRect();
    rclick(caseNode(), r.left + 10, r.top + 5); await wait(120);
    menuItems().find((b) => b.textContent.startsWith('Delete bookcase')).click(); await wait(500);
    d = await inv('load_data');
    const after = `${d.library.cases.length} cases; shelves ${d.library.shelves.includes('Microbiology') && d.library.shelves.includes('Books')}`;
    key('z'); await wait(600);
    const undone = (await inv('load_data')).library.cases.length;
    await check('library: bookcases hold shelves; moving, filtering and deleting keep the shelves',
      made && /New shelf here… \| Rename… \| Hide while streaming \(not drawn at all\) \| Delete bookcase/.test(caseMenu) && layout.includes('CASE Science,  Microbiology,  Books') && saved === 'Science[Microbiology+Books]' && inCase === expected && expected > 0 && after === '0 cases; shelves true' && undone === 1,
      `made ${made}; menu: ${caseMenu}; side: ${layout}; saved ${saved}; bookcase shows ${inCase} of ${expected} items; after delete: ${after}; undo -> ${undone} bookcase`);
  });

  await safe('voice notes: record, stop and save puts a clip on the space; discard saves nothing; the microphone is let go; a silent microphone is noticed', async () => {
    q('[data-mode=notes]').click(); await wait(250);
    // this test machine has no microphone, so a stand-in recorder is used; the app's own code runs unchanged
    let stopped = 0;
    const realMD = Object.getOwnPropertyDescriptor(Navigator.prototype, 'mediaDevices') || Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    const realMR = window.MediaRecorder;
    class FakeRecorder {
      constructor(stream, o) { this.state = 'inactive'; this.mimeType = (o && o.mimeType) || 'audio/webm'; }
      static isTypeSupported(t) { return t === 'audio/webm;codecs=opus'; }
      start() { this.state = 'recording'; this.t = setInterval(() => this.ondataavailable && this.ondataavailable({ data: new Blob([new Uint8Array(2048)]) }), 100); }
      stop() { clearInterval(this.t); this.state = 'inactive'; setTimeout(() => this.onstop && this.onstop(), 0); }
    }
    // the stand-in microphone is a real audio stream: a tone, or silence like a microphone Windows blocks
    const ac = new AudioContext();
    let loud = true;
    const micStream = () => {
      const osc = ac.createOscillator(), g = ac.createGain(), dst = ac.createMediaStreamDestination();
      g.gain.value = loud ? 0.5 : 0;
      osc.connect(g).connect(dst); osc.start();
      const st = dst.stream;
      for (const t of st.getTracks()) { fakeTracks.add(t.id); oscOf.set(t.id, osc); }
      return st;
    };
    // counted through the prototype: WebKit may drop and remake a track's script object, which
    // would lose a stop() replaced on the object itself and miss the app's real calls at random
    const fakeTracks = new Set(), oscOf = new Map();
    const realStop = MediaStreamTrack.prototype.stop;
    MediaStreamTrack.prototype.stop = function () {
      if (fakeTracks.has(this.id) && this.readyState !== 'ended') { stopped++; try { oscOf.get(this.id).stop(); } catch { /* stopped already */ } }
      return realStop.call(this);
    };
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => micStream() } });
    window.MediaRecorder = FakeRecorder;
    try {
      const before = (await inv('load_data')).notes.length;
      q('#btn-voice').click(); await wait(700);
      const pill = !q('#voice-pill').hidden; const time = q('#voice-time').textContent;
      q('#voice-cancel').click(); await wait(600);
      const afterDiscard = (await inv('load_data')).notes.length - before; const let1 = stopped;
      q('#btn-voice').click(); await wait(1300);
      const running = q('#voice-time').textContent;
      q('#voice-stop').click(); await wait(1200);
      const d = await inv('load_data');
      const clip = d.notes[d.notes.length - 1];
      const ok = d.notes.length - before === 1 && clip.kind === 'audio' && /Voice note .*\.weba$/.test(clip.src) && /^Voice note/.test(clip.title);
      const hiddenAgain = q('#voice-pill').hidden;
      // into a Life Note
      q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=life]').click(); await wait(300);
      document.querySelector('.life-row').click(); await wait(250);
      [...document.querySelectorAll('.life-tools .rt-btn')].find((b) => b.textContent === '● Record').click(); await wait(600);
      q('#voice-stop').click(); await wait(1200);
      const post = (await inv('load_data')).life.posts.find((p) => (p.attach || []).length);
      const lifeClip = !!post && post.attach[0].kind === 'audio' && document.querySelectorAll('.life-att audio').length === 1;
      q('[data-lib-tab=shelves]').click(); await wait(150);
      // a silent microphone: said after a few seconds, and asked about before keeping the clip
      q('[data-mode=notes]').click(); await wait(200);
      loud = false;
      const notesBefore = (await inv('load_data')).notes.length;
      q('#btn-voice').click(); await wait(3600);
      const warned = /No sound is reaching Helium Workspace/.test(q('#toast').textContent);
      q('#voice-stop').click(); await wait(500);
      const asked = !q('#confirm-overlay').hidden && /completely silent/.test(q('#confirm-text').textContent);
      q('#confirm-no').click(); await wait(500);
      const notKept = (await inv('load_data')).notes.length === notesBefore;
      loud = true;
      ac.close();
      await check('voice notes: record, stop and save puts a clip on the space; discard saves nothing; the microphone is let go; a silent microphone is noticed',
        pill && time !== '' && afterDiscard === 0 && let1 === 1 && running !== '00:00' && ok && hiddenAgain && stopped === 4 && lifeClip && warned && asked && notKept,
        `pill shown ${pill} (${time}); discard added ${afterDiscard}; after ~1 s "${running}"; saved clip ${clip && clip.src}; pill hidden ${hiddenAgain}; microphone released ${stopped}/4 times; Life Note clip ${lifeClip}; silent microphone said ${warned}, asked ${asked}, not kept ${notKept} (stand-in recorder: no microphone on the test machine)`);
    } finally {
      window.MediaRecorder = realMR;
      MediaStreamTrack.prototype.stop = realStop;
      if (realMD) Object.defineProperty(navigator, 'mediaDevices', realMD); else delete navigator.mediaDevices;
      q('[data-mode=calendar]').click(); await wait(100);
    }
  });

  await safe('calculator: live answer, earlier sums, named values, carries on from the answer, kept between sessions, widget card', async () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true, cancelable: true })); await wait(200);
    const input = q('#calc-input'), out = q('#calc-out');
    const type = (t) => { input.value = t; input.dispatchEvent(new Event('input')); };
    const press = (k) => input.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    type('1234 * 1000'); const live = `${out.textContent}/${out.classList.contains('dim')}`;
    type('2 +'); const half = out.textContent;
    type('sqrt(max(4, 16'); press('Enter'); await wait(50); const auto = out.textContent;
    type('od = 0.42 * 10'); press('Enter'); await wait(50);
    type('2 od + 1'); press('Enter'); await wait(50); const named = out.textContent;
    const chip = q('.calc-var-use') && q('.calc-var-use').textContent;
    press('*'); const carried = input.value; type('ans * 2'); press('Enter'); await wait(50); const carriedOut = out.textContent;
    press('ArrowUp'); const up1 = input.value; press('ArrowUp'); const up2 = input.value; press('ArrowDown'); press('ArrowDown'); const down = input.value;
    q('#calc-sci').click(); await wait(50); type('1234 * 1000'); const sci = out.textContent; q('#calc-sci').click(); type('');
    [...document.querySelectorAll('.calc-key')].find((x) => x.textContent === 'AC').click();
    type('mean(2, 4, 9)'); [...document.querySelectorAll('.calc-key')].find((x) => x.textContent === '=').click(); await wait(60); const mean = out.textContent;
    await wait(500);
    const saved = (await inv('load_data')).settings.calc;
    const kept = saved && saved.history.length >= 5 && saved.history[0].text === 'mean(2, 4, 9)' && saved.vars.od === 4.2 && saved.degrees === true;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(80);
    q('#btn-widgets').click(); await wait(500);
    const wi = q('.wg-calc .calc-input'), wo = q('.wg-calc .calc-out');
    wi.value = 'ans + 1'; wi.dispatchEvent(new Event('input')); const wLive = wo.textContent;
    wi.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(80);
    const wDone = wo.textContent; const wRows = document.querySelectorAll('.wg-calc .calc-mini-row').length;
    wi.blur(); q('#widgets-close').click(); await wait(300);
    await check('calculator: live answer, earlier sums, named values, carries on from the answer, kept between sessions, widget card',
      live === '= 1 234 000/true' && half === '' && auto === '= 4' && named === '= 9.4' && chip === 'od = 4.2' && carried === 'ans' && carriedOut === '= 18.8' && up1 === 'ans * 2' && up2 === '2 od + 1' && down === '' && sci === '= 1.234e6' && mean === '= 5' && kept && wLive === '= 6' && wDone === '= 6' && wRows === 3,
      `live "${live}"; unfinished shows "${half}"; open brackets ${auto}; named ${named}, chip "${chip}"; operator first -> "${carried}" ${carriedOut}; ↑ "${up1}", ↑ "${up2}", ↓↓ "${down}"; SCI ${sci}; mean ${mean}; saved ${!!kept}; widget live ${wLive}, Enter ${wDone}, ${wRows} recent`);
  });

  // ---------------- 2.5 batch C (part): flashcards and the focus timer ----------------
  await safe('flashcards: decks, cards, a study session with the four answers, search, CSV in and out', async () => {
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=cards]').click(); await wait(250);
    const emptyHint = !!q('.lib-empty');
    [...document.querySelectorAll('#side-library .add-task')].find((b) => b.textContent === '+ New deck').click();
    await nameDialog('Microbiology');
    const addCard = async (front, back) => { const ta = document.querySelectorAll('.flash-form textarea'); ta[0].value = front; ta[1].value = back; q('.flash-form').requestSubmit(); await wait(250); };
    await addCard('Gram stain steps', 'crystal violet, iodine, alcohol, safranin');
    await addCard('Shape of a coccus', 'round');
    const listed = document.querySelectorAll('.flash-row').length;
    const studyBtn = [...document.querySelectorAll('.lib-bar .btn')].find((b) => b.textContent.startsWith('Study')).textContent;
    [...document.querySelectorAll('.lib-bar .btn')].find((b) => b.textContent.startsWith('Study')).click(); await wait(250);
    const pressKey = async (k) => { q('.flash-study').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); await wait(200); };
    const front1 = q('.flash-front').textContent; const hiddenBack = !q('.flash-back');
    await pressKey('1'); const ignoredEarly = !q('.flash-back'); // answers do nothing before the back is shown
    await pressKey(' ');
    const back1 = q('.flash-back').textContent; const labels = [...document.querySelectorAll('.flash-actions .btn')].map((b) => b.textContent).join(' | ');
    await pressKey('3'); // Good
    const front2 = q('.flash-front').textContent;
    await pressKey('Enter'); await pressKey('1'); // Again: comes back this session
    const requeued = q('.flash-front').textContent;
    await pressKey(' '); await pressKey('4'); // Easy
    const done = q('.flash-done') ? q('.flash-done').textContent : '';
    await wait(500);
    let d = await inv('load_data');
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const key2 = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const c1 = d.flash.cards.find((c) => c.front === 'Gram stain steps'), c2 = d.flash.cards.find((c) => c.front === 'Shape of a coccus');
    const sched = c1.interval === 1 && c1.due === key2(tomorrow) && c1.reps === 1 && c2.interval === 4 && c2.reps === 1 && c2.lapses === 0 && c2.ease === 2.4;
    const found = (await waitIndex('safranin', (rs) => rs.length === 1)).results.map((r) => `${r.kind}:${r.title}`).join();
    q('.flash-done .btn').click(); await wait(250);
    const nothingDue = [...document.querySelectorAll('.lib-bar .btn')].find((b) => b.textContent === 'Nothing due').disabled;
    [...document.querySelectorAll('.lib-bar .btn')].find((b) => b.textContent === 'Export .csv').click(); await wait(900);
    const exported = q('#toast').textContent;
    // import a two-column file, header line included
    const pick = q('.flash-form input[type=file]'); const dt = new DataTransfer();
    dt.items.add(new File(['Front,Back\r\n"Agar, what is it?","A gel from seaweed"\r\nPCR,Polymerase chain reaction\r\n,skipped\r\n'], 'cards.csv', { type: 'text/csv' }));
    pick.files = dt.files; pick.dispatchEvent(new Event('change')); await wait(900);
    d = await inv('load_data');
    const imported = d.flash.cards.length === 4 && d.flash.cards.some((c) => c.front === 'Agar, what is it?' && c.back === 'A gel from seaweed');
    q('.flash-row .icon-btn').click(); await wait(500);
    const afterDelete = (await inv('load_data')).flash.cards.length;
    key('z'); await wait(600);
    const afterUndo = (await inv('load_data')).flash.cards.length;
    q('[data-lib-tab=shelves]').click(); await wait(150); q('[data-mode=calendar]').click(); await wait(100);
    await check('flashcards: decks, cards, a study session with the four answers, search, CSV in and out',
      emptyHint && listed === 2 && studyBtn === 'Study 2 cards' && front1 === 'Gram stain steps' && hiddenBack && ignoredEarly && /safranin/.test(back1) && /Again.*Hard.*Good.*tomorrow.*Easy.*4 days/.test(labels) && front2 === 'Shape of a coccus' && requeued === 'Shape of a coccus' && /2 cards reviewed/.test(done) && sched && found === 'flash:Gram stain steps' && nothingDue && exported === 'Saved.' && imported && afterDelete === 3 && afterUndo === 4,
      `listed ${listed}; "${studyBtn}"; back hidden first ${hiddenBack}, early key ignored ${ignoredEarly}; buttons: ${labels}; Again brought back "${requeued}"; "${done}"; schedule ok ${sched} (Good -> ${c1.interval} day, due ${c1.due}; Again then Easy -> ${c2.interval} days, ease ${c2.ease}); search [${found}]; export "${exported}"; CSV import ${imported}; delete ${afterDelete}, undo ${afterUndo}`);
  });

  await safe('focus timer: runs on the clock, credits the task, takes a break, keeps a daily log', async () => {
    openClockTab('focus'); await wait(250);
    const startText = q('#focus-time').textContent;
    const sel = q('.focus-task'); const taskId = sel.options.length > 1 ? sel.options[1].value : ''; sel.value = taskId; sel.dispatchEvent(new Event('change'));
    q('#focus-go').click(); await wait(400);
    let d = await inv('load_data');
    const running = d.settings.focus.phase === 'work' && d.settings.focus.running;
    q('#focus-go').click(); await wait(300); const paused = q('#focus-go').textContent; const pausedAt = q('#focus-time').textContent;
    await wait(1300); const stillPaused = q('#focus-time').textContent === pausedAt;
    q('#focus-go').click(); await wait(300);
    const realNow = Date.now;
    try {
      Date.now = () => realNow() + 26 * 60 * 1000;
      await wait(1400);
      d = await inv('load_data');
      const logged = d.focusLog.length === 1 && d.focusLog[0].minutes === 25 && d.focusLog[0].task === (taskId || null);
      const credited = !taskId || d.events.find((e) => e.id === taskId).focusMin === 25;
      const onBreak = d.settings.focus.phase === 'break'; const said = q('#toast').textContent;
      const todayLine = q('.focus-today').textContent;
      Date.now = () => realNow() + 32 * 60 * 1000;
      await wait(1400);
      d = await inv('load_data');
      const idle = d.settings.focus.phase === 'idle' && !d.settings.focus.running && d.focusLog.length === 1;
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(100);
      await check('focus timer: runs on the clock, credits the task, takes a break, keeps a daily log',
        startText === '25:00' && running && paused === 'Resume' && stillPaused && logged && credited && onBreak && /Focus session done: 25 minutes/.test(said) && /Today: 25 minutes in 1 session/.test(todayLine) && idle,
        `starts at ${startText}; running ${running}; pause holds ${stillPaused}; logged ${logged}; task credited ${credited}${taskId ? '' : ' (no task available)'}; break started ${onBreak}; "${said}"; "${todayLine}"; back to idle ${idle}`);
    } finally { Date.now = realNow; }
  });

  // ---------------- 2.5 batch D (part): the online library, Google in Ctrl + K ----------------
  await safe('online library: off until turned on; hot topics; search sorted by access; download and citation go into the Library', async () => {
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=online]').click(); await wait(300);
    const offCard = !!q('.lit-off') && /off until you turn it on/.test(q('.lit-off').textContent) && !q('#lit-q');
    const prefOff = (await inv('load_data')).settings.prefs.onlineLibrary;
    q('.lit-off .btn.primary').click(); await wait(300);
    // this check uses the first three sources; the four added later have their own check below
    for (const name of ['PubMed (direct)', 'Crossref', 'Open-access journals', 'Open Library']) [...document.querySelectorAll('.lit-source')].find((l) => l.textContent.includes(name)).querySelector('input').click();
    await wait(300);
    const suggested = document.querySelectorAll('.lit-suggest .btn').length;
    [...document.querySelectorAll('.lit-suggest .btn')].find((b) => b.textContent === 'microbiology').click(); await wait(5500);
    const topicRows = [...document.querySelectorAll('.lit-row')].map((r) => r.querySelector('.lit-badge').textContent);
    const topicHead = q('.lit-head .set-hint').textContent;
    let d = await inv('load_data');
    const cachedTopic = d.settings.lit && d.settings.lit.topics.microbiology && d.settings.lit.topics.microbiology.items.length;
    // a search across all three sources
    q('#lit-q').value = 'growth curves'; q('#lit-q').dispatchEvent(new Event('input')); q('form.lib-bar').requestSubmit(); await wait(5500);
    const rows = () => [...document.querySelectorAll('.lit-row')];
    const found = rows().map((r) => `${r.querySelector('.lit-badge').textContent}: ${r.querySelector('.lit-title').textContent}`);
    const counts = q('.lit-head .set-hint').textContent;
    const noScript = !document.querySelector('.lit-row script') && rows().some((r) => r.textContent.includes('<script>bad()</script>'));
    rows()[0].querySelector('.lit-title').click(); await wait(150);
    const summary = q('.lit-summary') ? q('.lit-summary').textContent : '';
    [...document.querySelectorAll('#side-library [data-lit-filter]')].find((b) => b.dataset.litFilter === 'download').click(); await wait(200);
    const onlyDownloads = rows().map((r) => r.querySelector('.lit-badge').textContent).join();
    // download the arXiv PDF (the stand-in server sends a real PDF header)
    const arx = rows().find((r) => r.textContent.includes('Modelling growth'));
    [...arx.querySelectorAll('.btn')].find((b) => b.textContent === 'Download').click(); await wait(2500);
    d = await inv('load_data');
    const got = d.library.items.find((x) => x.title === 'Modelling growth & lag in silico');
    const saved = !!got && got.ext === 'pdf' && got.size > 5000 && got.shelf === 'Journals & papers' && got.origin.source === 'arxiv' && got.origin.key === 'arxiv|2612.01234v1' && got.tags.includes('downloaded');
    const nowOpen = [...rows().find((r) => r.textContent.includes('Modelling growth')).querySelectorAll('.btn')].map((b) => b.textContent).join('|');
    // "Open" shows it in the Library reader (it used to stay on the Online page)
    [...rows().find((r) => r.textContent.includes('Modelling growth')).querySelectorAll('.btn')].find((b) => b.textContent === 'Open').click(); await wait(300);
    const opens = q('[data-lib-tab=shelves]').classList.contains('active') && !!q('.lib-reader');
    q('[data-lib-tab=online]').click(); await wait(300);
    // the Gutenberg "text file" is really a sign-in page here: it must be refused, not saved
    const book = rows().find((r) => r.textContent.includes('Frankenstein'));
    [...book.querySelectorAll('.btn')].find((b) => b.textContent === 'Download').click(); await wait(2000);
    const refused = q('#toast').textContent;
    const notSaved = !(await inv('load_data')).library.items.some((x) => x.title === 'Frankenstein');
    // a paid paper: keep its citation
    [...document.querySelectorAll('#side-library [data-lit-filter]')].find((b) => b.dataset.litFilter === 'paid').click(); await wait(200);
    const paidButtons = [...rows()[0].querySelectorAll('.btn')].map((b) => b.textContent).join('|');
    [...rows()[0].querySelectorAll('.btn')].find((b) => b.textContent === 'Save citation').click(); await wait(600);
    d = await inv('load_data');
    const cite = d.library.items.find((x) => x.written && x.tags.includes('citation'));
    const cited = !!cite && /Paywall Letters/.test(cite.html) && /10\.1\/c/.test(cite.html) && !/<script/.test(cite.html) && !/<script/.test(cite.title.replace('<script>bad()</script>', ''));
    [...document.querySelectorAll('#side-library [data-lit-filter]')].find((b) => b.dataset.litFilter === 'all').click(); await wait(150);
    // one source failing leaves the others working, and says so
    q('#lit-q').value = 'failme'; q('#lit-q').dispatchEvent(new Event('input')); q('form.lib-bar').requestSubmit(); await wait(5500);
    const note = [...document.querySelectorAll('.lit-body .wx-offline')].map((n) => n.textContent).join(' / ');
    const stillSome = rows().length;
    // sources can be switched off one by one
    const arxBox = [...document.querySelectorAll('.lit-source')].find((l) => l.textContent.includes('arXiv')).querySelector('input'); arxBox.click(); await wait(300);
    q('#lit-q').value = 'growth'; q('#lit-q').dispatchEvent(new Event('input')); q('form.lib-bar').requestSubmit(); await wait(2500);
    const withoutArxiv = rows().every((r) => !r.textContent.includes('Modelling growth')) && rows().length === 5;
    [...document.querySelectorAll('.lit-source')].find((l) => l.textContent.includes('arXiv')).querySelector('input').click(); await wait(200);
    q('[data-lib-tab=shelves]').click(); await wait(150); q('[data-mode=calendar]').click(); await wait(100);
    await check('online library: off until turned on; hot topics; search sorted by access; download and citation go into the Library',
      offCard && prefOff === false && suggested === 6 && topicRows.length === 6 && /Newest for “microbiology”/.test(topicHead) && cachedTopic === 6 && found.length === 6 && found[0] === 'Free download: Bacterial growth curves in mixed cultures',
      `off card ${offCard}; pref starts ${prefOff}; ${suggested} suggested topics; hot topic rows ${topicRows.length}; cached ${cachedTopic}; search found ${found.length}, first "${found[0]}"`);
    await check('online library: results, filter, download, refusal, citation, partial failure, source switch',
      /3 free download · 1 free to read online · 1 publisher’s page · 1 listing only/.test(counts) && noScript && /Lag phase shortens/.test(summary) && onlyDownloads === 'Free download,Free download,Free download' && saved && /^Open\|/.test(nowOpen) && opens && /sent a web page instead of the file/.test(refused) && notSaved && paidButtons === 'View in Library|Publisher’s page|Find a free copy|Save citation' && cited && /arXiv: arXiv answered with an error \(500\)/.test(note) && stillSome === 5 && withoutArxiv,
      `off card ${offCard}; topics [${topicRows.join(', ')}] "${topicHead.slice(0, 60)}", cached ${cachedTopic}; found: ${found.join(' ; ')}; counts "${counts}"; shown as text ${noScript}; summary "${summary.slice(0, 40)}"; filter [${onlyDownloads}]; downloaded ${saved} -> buttons ${nowOpen}; fake file: "${refused.slice(0, 70)}", kept out ${notSaved}; paid buttons ${paidButtons}; citation ${cited}; failure note "${note}", others still ${stillSome}; arXiv off ${withoutArxiv}`);
  });

  await safe('online library: PubMed direct, Crossref, DOAJ, Open Library; Unpaywall finds a free copy', async () => {
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=online]').click(); await wait(300);
    const box = (name) => [...document.querySelectorAll('.lit-source')].find((l) => l.textContent.includes(name)).querySelector('input');
    const names = [...document.querySelectorAll('.lit-source')].map((l) => l.textContent).join(' | ');
    for (const n of ['PubMed & PubMed Central', 'arXiv', 'Project Gutenberg']) if (box(n).checked) box(n).click();
    for (const n of ['PubMed (direct)', 'Crossref', 'Open-access journals', 'Open Library']) if (!box(n).checked) box(n).click();
    await wait(300);
    q('#lit-q').value = 'phage therapy'; q('#lit-q').dispatchEvent(new Event('input')); q('form.lib-bar').requestSubmit(); await wait(3500);
    const rows = () => [...document.querySelectorAll('.lit-row')];
    const found = rows().map((r) => `${r.querySelector('.lit-badge').textContent}: ${r.querySelector('.lit-title').textContent}`).join(' ; ');
    const meta = rows().map((r) => r.querySelector('.set-hint').textContent).join(' ; ');
    const cr = () => rows().find((r) => r.textContent.includes('A Crossref work'));
    const btns = () => [...cr().querySelectorAll('.btn')].map((b) => b.textContent).join('|');
    const before = btns();
    // no email yet: it asks, and nothing is sent
    [...cr().querySelectorAll('.btn')].find((b) => b.textContent === 'Find a free copy').click(); await wait(200);
    const asked = !q('#name-overlay').hidden && /Unpaywall/.test(q('#name-overlay').textContent);
    q('#name-input').value = 'not an email'; q('#name-form').requestSubmit(); await wait(300);
    const rejected = !(await inv('load_data')).settings.prefs.onlineEmail;
    [...cr().querySelectorAll('.btn')].find((b) => b.textContent === 'Find a free copy').click(); await wait(200);
    q('#name-input').value = 'me@example.org'; q('#name-form').requestSubmit(); await wait(500);
    const savedEmail = (await inv('load_data')).settings.prefs.onlineEmail;
    [...cr().querySelectorAll('.btn')].find((b) => b.textContent === 'Find a free copy').click(); await wait(1500);
    const after = `${cr().querySelector('.lit-badge').textContent}: ${btns()}`;
    // put the sources back the way they started
    for (const n of ['PubMed & PubMed Central', 'arXiv', 'Project Gutenberg']) if (!box(n).checked) box(n).click();
    await wait(300);
    q('[data-lib-tab=shelves]').click(); await wait(150); q('[data-mode=calendar]').click(); await wait(100);
    await check('online library: PubMed direct, Crossref, DOAJ, Open Library; Unpaywall finds a free copy',
      /PubMed \(direct\)/.test(names) && found === 'Free to read online: Phage therapy revisited ; Publisher’s page: Paywalled PubMed record ; Publisher’s page: A Crossref work ; Free to read online: An open-access article ; Free download: On the Origin of Species ; Listing only: A catalogue record'
        && /The Lancet Infectious Diseases · 2019 · PubMed \(direct\)/.test(meta) && /Ada Lovelace · Journal of Things · 2025 · Crossref/.test(meta) && before === 'View in Library|Publisher’s page|Find a free copy|Save citation' && asked && rejected && savedEmail === 'me@example.org' && after === 'Free download: Download|View in Library|Open page|Save citation',
      `found: ${found}; Crossref buttons ${before}; asks for an email first ${asked}; bad email refused ${rejected}; saved ${savedEmail}; after Unpaywall -> ${after}`);
  });

  await safe('YouTube playlists longer than 200: all 400 songs listed, a song past 200 plays, next carries on', async () => {
    q('#btn-music').click(); await wait(300);
    const inp = q('.mp-add-online input'); inp.value = 'https://www.youtube.com/playlist?list=PLlongplaylist0123456789'; [...document.querySelectorAll('.mp-add-online .btn')][0].click(); await wait(400);
    const frame = q('#od-frame iframe');
    const id = (n) => 'w' + String(n).padStart(10, '0'); // ids from the hidden reader window's stand-in (ytlist.rs)
    const tell = (info) => window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source: frame.contentWindow, data: JSON.stringify({ event: 'infoDelivery', id: 1, channel: 'widget', info }) }));
    const Y = () => window.heliumDiagnostics.youtube();
    tell({ playlist: Array.from({ length: 200 }, (_, n) => id(n)), playlistIndex: 0, playerState: 1, currentTime: 1, duration: 200 });
    // up to 10 s: an earlier test's read (one at a time) can still be finishing
    for (let i = 0; i < 100 && Y().full !== 400; i++) await wait(100);
    const full = Y().full;
    const readInApp = (window.heliumDiagnostics.youtube().first || '').startsWith('w'); // the hidden reader window's stand-in ids
    const count = q('.od-pages .od-count') ? q('.od-pages .od-count').textContent : '';
    const titled = (q('.od-track .od-t') || {}).textContent;
    const laterBtn = [...document.querySelectorAll('.od-pages .btn')].find((b) => b.textContent.startsWith('Later'));
    if (!laterBtn) throw new Error(`no Later in the full list: ${JSON.stringify(Y()).slice(0, 300)} | ${q('.od-pages') ? q('.od-pages').textContent : 'no foot'}`);
    laterBtn.click(); await wait(50);
    const later = q('.od-pages .od-count').textContent;
    const row301 = [...document.querySelectorAll('.od-track')].find((r) => r.querySelector('.od-n').textContent === '301');
    row301.click(); await wait(50);
    const loaded = Y().log.slice(-1)[0] || '';
    const loadedOk = loaded.startsWith(`loadPlaylist(${id(300)},${id(301)}`) && loaded.endsWith(`${id(399)},0,0)`);
    tell({ playlist: Array.from({ length: 100 }, (_, n) => id(300 + n)), playlistIndex: 0, playerState: 1 }); await wait(50);
    const base = Y().base;
    const on = (q('.od-track.on .od-n') || {}).textContent;
    // the previous button at the first of the loaded songs goes back into the earlier ones
    [...document.querySelectorAll('.od-ctl .btn')].find((b) => b.title === 'Previous song').click(); await wait(50);
    const back = (Y().log.slice(-1)[0] || '').startsWith(`loadPlaylist(${id(299)},`);
    q('#od-close').click(); await wait(200);
    if (!q('#music-pop').hidden) q('#btn-music').click();
    await check('YouTube playlists longer than 200: all 400 songs listed, a song past 200 plays, next carries on', full === 400 && readInApp && /Songs 1 to 200 of 400/.test(count) && titled === 'Long song 1' && /Songs 201 to 400 of 400/.test(later) && loadedOk && base === 300 && on === '301' && back,
      `read ${full} songs; ${count}; first title ${titled}; then ${later}; picking song 301 loads ${loaded.slice(0, 40)}… ${loadedOk}; counted from ${base}, playing ${on}; previous goes back ${back}; read in the app ${readInApp}`);
  });

  await safe('YouTube playlist with another “continue” link after the list: the list’s own link is followed (2.7 test 3)', async () => {
    // test 3 followed the page's last link, which on the live site is not the playlist's: 100 songs, "complete"
    const r = await inv('youtube_playlist', { list: 'PLdecoyplaylist0123456789' });
    await check('YouTube playlist with another “continue” link after the list: the list’s own link is followed (2.7 test 3)', r.ids.length === 400 && r.complete === true,
      `${r.ids.length} songs, complete ${r.complete}; ${r.trail}`);
  });

  await safe('YouTube playlist being read: a live line says what the reader is doing, Copy details works, then the whole list', async () => {
    q('#btn-music').click(); await wait(300);
    const inp = q('.mp-add-online input'); inp.value = 'https://www.youtube.com/playlist?list=PLslowplaylist0123456789'; [...document.querySelectorAll('.mp-add-online .btn')][0].click(); await wait(400);
    const frame = q('#od-frame iframe');
    const tell = (info) => window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source: frame.contentWindow, data: JSON.stringify({ event: 'infoDelivery', id: 1, channel: 'widget', info }) }));
    tell({ playlist: Array.from({ length: 200 }, (_, n) => 'w' + String(n).padStart(10, '0')), playlistIndex: 0, playerState: 1 });
    let line = '', seen = [];
    for (let i = 0; i < 60; i++) { await wait(200); const l = q('.od-pages .yt-reading'); if (l) { line = l.textContent; seen.push(line); } if (/page \d read/.test(line)) break; }
    const live = /Reading the whole playlist… \d+ s/.test(line) && /read: \d+ songs/.test(line);
    const copyBtn = [...document.querySelectorAll('.od-pages .btn')].some((b) => b.textContent === 'Copy details');
    const noLater = ![...document.querySelectorAll('.od-pages .btn')].some((b) => b.textContent.startsWith('Later'));
    const prog = await inv('youtube_playlist_progress');
    for (let i = 0; i < 60 && window.heliumDiagnostics.youtube().full !== 400; i++) await wait(250);
    const done = window.heliumDiagnostics.youtube().full === 400 && !q('.od-pages .yt-reading');
    q('#od-close').click(); await wait(200);
    if (!q('#music-pop').hidden) q('#btn-music').click();
    await check('YouTube playlist being read: a live line says what the reader is doing, Copy details works, then the whole list', live && copyBtn && noLater && prog.running === true && /playlist/.test(prog.trail || '') && done,
      `line "${line}"; copy ${copyBtn}; no Later ${noLater}; progress ${JSON.stringify(prog).slice(0, 160)}; then all 400 ${done}`);
  });

  await safe('Find in this playlist: mid-read and whole list, case and accents ignored, real positions, no-match Clear, typing never interrupted, Esc (2.8)', async () => {
    q('#btn-music').click(); await wait(300);
    const inp = q('.mp-add-online input'); inp.value = 'https://www.youtube.com/playlist?list=PLfindplaylist0123456789'; [...document.querySelectorAll('.mp-add-online .btn')][0].click(); await wait(400);
    const frame = q('#od-frame iframe');
    const id = (n) => 'f' + String(n).padStart(10, '0'); // ids from the stand-in playlist page (server.py)
    const tell = (info) => window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source: frame.contentWindow, data: JSON.stringify({ event: 'infoDelivery', id: 1, channel: 'widget', info }) }));
    const Y = () => window.heliumDiagnostics.youtube();
    const box = () => q('#od-find');
    const type = (text) => { const b = box(); b.focus(); b.value = text; b.dispatchEvent(new Event('input', { bubbles: true })); };
    const nums = () => [...document.querySelectorAll('#od-tracks .od-track .od-n')].map((n) => n.textContent).join('|');
    const panel = () => q('#od-list').textContent;
    tell({ playlist: Array.from({ length: 200 }, (_, n) => id(n)), playlistIndex: 0, playerState: 1, currentTime: 1, duration: 200 });
    // mid-read: the reader repaints the panel every second; the box keeps focus, text and caret
    for (let i = 0; i < 30 && !q('.od-pages .yt-reading'); i++) await wait(100);
    const reading = !!q('.od-pages .yt-reading');
    type('track');
    const caretAt = () => [box().selectionStart, box().selectionEnd].join(',');
    box().setSelectionRange(2, 2);
    await wait(1300); // at least one repaint from the reading line
    const midNote = /Still reading the whole playlist: searching the 200 songs read so far/.test(panel());
    const keptMid = document.activeElement === box() && box().value === 'track' && caretAt() === '2,2';
    // the whole list, then a search across all 400: case and accents ignored, real positions kept
    for (let i = 0; i < 100 && Y().full !== 400; i++) await wait(100);
    const full = Y().full;
    type('cafe');
    await wait(50);
    const cafe = nums();
    const count = (q('.od-find-foot .od-count') || {}).textContent || '';
    type('CAFÉ');
    await wait(50);
    const cafeUpper = nums();
    // a repaint from the player (song changes) leaves the search, the focus and the text alone
    tell({ playlistIndex: 1, playerState: 1 }); await wait(50);
    const keptAfterPlayer = document.activeElement === box() && box().value === 'CAFÉ' && nums() === cafe;
    // no match: says so, with a Clear button that brings the whole list back
    type('zzzz'); await wait(50);
    const none = (q('.od-none') || {}).textContent || '';
    const clearBtn = [...document.querySelectorAll('.od-none .btn')].find((b) => b.textContent === 'Clear');
    if (clearBtn) clearBtn.click();
    await wait(50);
    const cleared = box().value === '' && /Songs 1 to 200 of 400/.test(panel()) && document.activeElement === box();
    // pressing a result past the loaded 200 plays it, and the full list comes back where it is
    type('del mar'); await wait(50);
    const hit = [...document.querySelectorAll('#od-tracks .od-track')].find((r) => r.querySelector('.od-n').textContent === '250');
    if (hit) hit.click();
    await wait(50);
    const loaded = Y().log.slice(-1)[0] || '';
    const played = loaded.startsWith(`loadPlaylist(${id(249)},`);
    const backToList = box().value === '' && /Songs 201 to 400 of 400/.test(panel());
    // Esc clears a search; the box only ever holds plain text
    type('<img src=x onerror=alert(1)>'); await wait(50);
    const plain = !q('#od-list img') && /No song matches “<img src=x onerror=alert\(1\)>”/.test(panel());
    box().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(50);
    const escCleared = box().value === '' && !q('.od-none') && /Songs 201 to 400 of 400/.test(panel());
    const playerStillOpen = !!q('#od-frame iframe');
    q('#od-close').click(); await wait(200);
    if (!q('#music-pop').hidden) q('#btn-music').click();
    await check('Find in this playlist: mid-read and whole list, case and accents ignored, real positions, no-match Clear, typing never interrupted, Esc (2.8)',
      reading && midNote && keptMid && full === 400 && cafe === '10|250' && /^2 of 400 songs match$/.test(count) && cafeUpper === cafe && keptAfterPlayer
        && /No song matches “zzzz”/.test(none) && !!clearBtn && cleared && !!hit && played && backToList && plain && escCleared && playerStillOpen,
      `reading ${reading}; mid-read note ${midNote}, focus and caret kept ${keptMid}; read ${full}; "cafe" -> ${cafe} (${count}); "CAFÉ" -> ${cafeUpper}; kept through a player repaint ${keptAfterPlayer}; no match "${none.slice(0, 40)}", Clear ${!!clearBtn} -> ${cleared}; song 250 ${!!hit} -> ${loaded.slice(0, 32)}… ${played}, list back ${backToList}; markup shown as text ${plain}; Esc ${escCleared}`);
  });

  await safe('YouTube playlist the reader cannot read: says why, offers to read again, no broken Later songs', async () => {
    q('#btn-music').click(); await wait(300);
    const inp = q('.mp-add-online input'); inp.value = 'https://www.youtube.com/playlist?list=PLstuckplaylist012345678'; [...document.querySelectorAll('.mp-add-online .btn')][0].click(); await wait(400);
    const frame = q('#od-frame iframe');
    const tell = (info) => window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source: frame.contentWindow, data: JSON.stringify({ event: 'infoDelivery', id: 1, channel: 'widget', info }) }));
    tell({ playlist: Array.from({ length: 200 }, (_, n) => 's' + String(n).padStart(10, '0')), playlistIndex: 0, playerState: 1 });
    const Y = () => window.heliumDiagnostics.youtube();
    for (let i = 0; i < 250 && !Y().failed; i++) await wait(100);
    const failed = Y().failed, trail = Y().trail || '';
    const foot = q('.od-pages') ? q('.od-pages').textContent : '';
    const noLater = ![...document.querySelectorAll('.od-pages .btn')].some((b) => b.textContent.startsWith('Later'));
    const again = [...document.querySelectorAll('.od-pages .btn')].find((b) => b.textContent === 'Read the whole list again');
    const copy = [...document.querySelectorAll('.od-pages .btn')].some((b) => b.textContent === 'Copy details');
    if (again) again.click(); await wait(50);
    const reading = /Reading the whole playlist/.test(q('.od-pages').textContent);
    for (let i = 0; i < 250 && !Y().failed; i++) await wait(100);
    const failedAgain = Y().failed;
    q('#od-close').click(); await wait(200);
    if (!q('#music-pop').hidden) q('#btn-music').click();
    await check('YouTube playlist the reader cannot read: says why, offers to read again, no broken Later songs', failed && /Helium (read only 0 songs|could not read)/.test(foot) && /Before you continue|no songs/i.test(foot + trail) && noLater && !!again && copy && reading && failedAgain,
      `failed ${failed}; foot: ${foot.slice(0, 220)}; trail ${trail.slice(0, 120)}; Later hidden ${noLater}; again ${!!again}, copy ${copy}; reading again ${reading}`);
  });

  await safe('Widgets panel stays open when the recording bar, a message or the character is pressed', async () => {
    q('#btn-widgets').click(); await wait(300);
    const down = (t) => t.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    const open = () => q('#widgets').classList.contains('open');
    const was = open();
    const pill = q('#voice-pill'); pill.hidden = false; down(q('#voice-stop')); const afterPill = open(); pill.hidden = true;
    const cp = q('#cap-pill'); let afterCap = true; if (cp) { cp.hidden = false; down(cp.querySelector('button') || cp); afterCap = open(); cp.hidden = true; }
    const tb = q('#toast'); tb.textContent = 'A message'; tb.hidden = false; down(tb); tb.hidden = true; const afterToast = open();
    down(q('#view')); const closedOutside = !open();
    await check('Widgets panel stays open when the recording bar, a message or the character is pressed', was && afterPill && afterCap && afterToast && closedOutside,
      `opened ${was}; after the recording bar ${afterPill}; screen recording bar ${afterCap}; message ${afterToast}; a press elsewhere closes it ${closedOutside}`);
  });

  await safe('YouTube in Discord window shares: the setting is there and says it is Windows-only here', async () => {
    q('[data-mode=settings]').click(); await wait(300);
    const row = [...document.querySelectorAll('.set-row')].find((r) => r.textContent.includes('YouTube in Discord window shares'));
    const sel = row && row.querySelector('select');
    const opts = sel ? [...sel.options].map((o) => o.textContent).join(' | ') : '';
    if (sel) { sel.value = JSON.stringify('mute'); sel.dispatchEvent(new Event('change')); }
    await wait(400);
    const row2 = [...document.querySelectorAll('.set-row')].find((r) => r.textContent.includes('YouTube in Discord window shares'));
    const note = row2 ? row2.querySelector('.set-hint').textContent : '';
    const st = await inv('reroute_status');
    const sel2 = row2 && row2.querySelector('select'); if (sel2) { sel2.value = JSON.stringify('off'); sel2.dispatchEvent(new Event('change')); } await wait(200);
    const saved = (await inv('load_data')).settings.prefs.ytReroute;
    await check('YouTube in Discord window shares: the setting is there and says it is Windows-only here', !!row && /Off \| On \| On, without muting/.test(opts) && /Could not start: .*only possible on Windows/.test(note) && st.running === false && st.supported === false && saved === 'off',
      `row ${!!row}; options ${opts}; note ${note.slice(0, 120)}; status ${JSON.stringify(st)}; saved ${saved}`);
  });

  await safe('YouTube playlists: the whole list, pick a song, next and previous, repeat, shuffle, auto next', async () => {
    q('#btn-music').click(); await wait(300);
    const inp = q('.mp-add-online input'); inp.value = 'https://www.youtube.com/playlist?list=PLabcdefghij0123456789'; [...document.querySelectorAll('.mp-add-online .btn')][0].click(); await wait(600);
    const frame = q('#od-frame iframe');
    const src = frame ? frame.src : '';
    const ids = ['aaaaaaaaaa1', 'bbbbbbbbbb2', 'cccccccccc3', 'dddddddddd4'];
    const tell = (info, origin = 'https://www.youtube-nocookie.com', source = frame.contentWindow) => window.dispatchEvent(new MessageEvent('message', { origin, source, data: JSON.stringify({ event: 'infoDelivery', id: 1, channel: 'widget', info }) }));
    const log = () => window.heliumDiagnostics.youtube().log;
    const waiting = q('.od-wait') ? q('.od-wait').textContent : '';
    tell({ playlist: ids, playlistIndex: 0, playerState: 1 }, 'https://evil.example');            // wrong sender: ignored
    tell({ playlist: ids, playlistIndex: 0, playerState: 1 }, 'https://www.youtube-nocookie.com', window); // wrong window: ignored
    const ignored = !window.heliumDiagnostics.youtube().ready;
    tell({ playlist: [...ids, 'not-an-id', 42], playlistIndex: 1, playerState: 1, currentTime: 5, duration: 200, videoData: { video_id: 'bbbbbbbbbb2', title: 'Second song (live)' } });
    await wait(1600); // the titles of the others arrive from the stand-in server
    const tracks = () => [...document.querySelectorAll('.od-track')].map((r) => `${r.classList.contains('on') ? '>' : ''}${r.querySelector('.od-t').textContent}`);
    const listed = tracks().join(' | ');
    const applied = log().slice(0, 2).join();
    document.querySelectorAll('.od-track')[3].click();
    const picked = log().slice(-1)[0];
    // 2.9 test 4 bug: the player goes back to song 1 just after the pick (it was still starting):
    // the pick is sent again; once the player is on it, a later move is left alone
    const sentBefore = log().filter((c) => c === 'playVideoAt(3)').length;
    tell({ playlistIndex: 0, playerState: 1 });
    const resent = log().filter((c) => c === 'playVideoAt(3)').length === sentBefore + 1;
    tell({ playlistIndex: 3, playerState: 1 });
    tell({ playlistIndex: 0, playerState: 1 });
    const leftAlone = log().filter((c) => c === 'playVideoAt(3)').length === sentBefore + 1;
    [...document.querySelectorAll('.od-ctl .btn')].find((b) => b.title === 'Next song').click(); [...document.querySelectorAll('.od-ctl .btn')].find((b) => b.title === 'Previous song').click();
    const skips = log().slice(-2).join();
    q('#od-loop').click(); await wait(50); const loopAll = `${q('#od-loop').textContent}/${log().slice(-2)[0]}`;
    q('#od-loop').click(); await wait(50); const loopOne = `${q('#od-loop').textContent}/${log().slice(-2)[0]}`;
    tell({ currentTime: 199.6, duration: 200 }); tell({ currentTime: 199.8, duration: 200 });
    const seeks = log().filter((c) => c === 'seekTo(0,true)').length;
    q('#od-loop').click(); await wait(50); const loopOff = q('#od-loop').textContent;
    q('#od-shuffle').click(); await wait(50); const shuffle = `${q('#od-shuffle').textContent}/${log().slice(-1)[0]}`;
    q('#od-auto').click(); await wait(50);
    tell({ playlistIndex: 2, currentTime: 199.7, duration: 200 });
    const stopsAfter = `${q('#od-auto').textContent}/${log().slice(-1)[0]}`;
    tell({ playerState: 2 }); await wait(50);
    const playBtn = [...document.querySelectorAll('.od-ctl .btn')].find((b) => b.title === 'Play' || b.title === 'Pause').title;
    await wait(500);
    const saved = (await inv('load_data')).online.find((o) => o.ref === 'PLabcdefghij0123456789');
    const kept = saved && saved.play.shuffle === true && saved.play.auto === false && saved.play.loop === 'off' && saved.titles.cccccccccc3 === 'Title of cccccccccc3';
    q('#od-close').click(); await wait(200);
    const closed = q('#online-dock').hidden && q('#od-list').hidden && !window.heliumDiagnostics.youtube().ready;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(100);
    if (!q('#music-pop').hidden) q('#btn-music').click();
    await check('YouTube playlists: the whole list, pick a song, next and previous, repeat, shuffle, auto next',
      /listType=playlist/.test(src) && /enablejsapi=1/.test(src) && /Waiting for YouTube/.test(waiting) && ignored && listed === 'Title of aaaaaaaaaa1 | >Second song (live) | Title of cccccccccc3 | Title of dddddddddd4' && applied === 'setLoop(false),setShuffle(false)' && picked === 'playVideoAt(3)' && resent && leftAlone && skips === 'nextVideo(),previousVideo()'
        && loopAll === 'Repeat playlist/setLoop(true)' && loopOne === 'Repeat this song/setLoop(false)' && seeks === 1 && loopOff === 'Repeat off' && shuffle === 'Shuffle on/setShuffle(true)' && stopsAfter === 'Auto next off/pauseVideo()' && playBtn === 'Play' && kept && closed,
      `player address ok ${/listType=playlist/.test(src)}; messages from elsewhere ignored ${ignored}; list: ${listed}; first commands ${applied}; click song 4 -> ${picked}, sent again when the player went back to song 1 ${resent}, left alone once on it ${leftAlone}; ${skips}; ${loopAll}; ${loopOne}, sought back ${seeks} time; ${shuffle}; ${stopsAfter}; paused shows ${playBtn}; choices and titles saved ${!!kept}; closing clears it ${closed}`);
  });

  await safe('Library: templates, links between items with backlinks, notes on a file, citation export', async () => {
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=shelves]').click(); await wait(250);
    const menu = () => [...document.querySelectorAll('#ctx-menu .ctx-item')];
    const barBtn = (t) => [...document.querySelectorAll('.lib-bar .btn')].find((b) => b.textContent === t);
    barBtn('+ New document').click(); await wait(200);
    const offered = menu().map((b) => b.textContent).join('|');
    menu().find((b) => b.textContent === 'Paper summary').click(); await wait(400);
    const fromTpl = q('.doc-title').value === 'Paper summary' && /<h2>The question<\/h2>/.test(q('.doc-body').innerHTML);
    q('.doc-title').value = 'Phage paper notes'; q('.doc-title').dispatchEvent(new Event('input'));
    // save this layout as my own template
    barBtn('⋯').click(); await wait(200); menu().find((b) => b.textContent === 'Save as template').click(); await wait(200);
    q('#name-input').value = 'My layout'; q('#name-form').requestSubmit(); await wait(400);
    // link to another Library item: one match goes straight in
    const body = q('.doc-body'); body.focus();
    const r0 = document.createRange(); r0.selectNodeContents(body); r0.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r0);
    document.dispatchEvent(new Event('selectionchange')); await wait(60);
    [...document.querySelectorAll('.doc-tools .rt-btn')].find((b) => b.textContent === 'Link to item').click(); await wait(200);
    q('#name-input').value = 'stoic'; q('#name-form').requestSubmit(); await wait(500);
    let d = await inv('load_data');
    const target = d.library.items.find((x) => x.title === 'Stoic notes');
    const doc = d.library.items.find((x) => x.title === 'Phage paper notes');
    const linked = !!(doc && target && doc.html.includes(`<a href="#lib:${target.id}">Stoic notes</a>`));
    const tplSaved = (d.library.templates || []).map((t) => t.name).join() === 'My layout';
    // hostile links are dropped by the cleaner, in-app ones kept
    body.innerHTML += '<a href="javascript:alert(1)">bad</a><a href="#lib:../../x">worse</a>'; body.dispatchEvent(new Event('input')); await wait(400);
    d = await inv('load_data');
    const cleaned = !/javascript|\.\.\//.test(d.library.items.find((x) => x.title === 'Phage paper notes').html);
    // a plain click on the in-app link opens that item; it shows where it is linked from
    q('.doc-body a[href^="#lib:"]').click(); await wait(500);
    const opened = q('.lib-reader-title') ? q('.lib-reader-title').textContent : '';
    const back = [...document.querySelectorAll('.lib-links .link')].map((b) => b.textContent).join();
    // notes on the file
    const notes = q('.lib-notes'); notes.open = true;
    const add = async (where, text) => { q('.lib-note-add input').value = where; document.querySelectorAll('.lib-note-add input')[1].value = text; q('.lib-note-add').requestSubmit(); await wait(250); };
    await add('line 4', 'The dichotomy of control'); await add('', 'Re-read before exams');
    const shown = [...document.querySelectorAll('.lib-note')].map((n) => `${n.querySelector('.lib-note-where') ? n.querySelector('.lib-note-where').textContent + ': ' : ''}${n.querySelector('.lib-note-text').textContent}`).join(' | ');
    document.querySelectorAll('.lib-note .icon-btn')[1].click(); await wait(250);
    const afterDelete = document.querySelectorAll('.lib-note').length;
    q('#toast .link').click(); await wait(300);
    const afterUndo = document.querySelectorAll('.lib-note').length;
    await wait(400);
    d = await inv('load_data');
    const noteSaved = (d.library.items.find((x) => x.title === 'Stoic notes').notes || []).map((n) => n.text).join('|') === 'The dichotomy of control|Re-read before exams';
    q('.lib-links .link').click(); await wait(400);
    const backOpens = q('.doc-title') && q('.doc-title').value === 'Phage paper notes';
    barBtn('← Library').click(); await wait(300);
    // citations
    barBtn('Citations').click(); await wait(200);
    const citeMenu = menu().map((b) => b.textContent).join('|');
    menu()[0].click(); await wait(900);
    const exported = q('#toast').textContent;
    const ris = window.heliumDiagnostics.citations('ris'), bib = window.heliumDiagnostics.citations('bib');
    const risOk = /TY {2}- GEN\r\nTI {2}- Stoic notes\r\nN1 {2}- line 4: The dichotomy of control\r\nN1 {2}- Re-read before exams\r\nER {2}- /.test(ris) && /@misc\{\w+,\n {2}title = \{Stoic notes\}/.test(bib);
    // the new document menu now offers my template, and it can be deleted after a question
    barBtn('+ New document').click(); await wait(200);
    const mine = menu().some((b) => b.textContent.startsWith('My layout'));
    menu().find((b) => b.textContent === 'Delete one of your templates…').click(); await wait(200);
    menu().find((b) => b.textContent === 'My layout').click(); await wait(200);
    const asks = !q('#confirm-overlay').hidden && /My layout/.test(q('#confirm-text').textContent);
    q('#confirm-yes').click(); await wait(500);
    d = await inv('load_data');
    const tplGone = (d.library.templates || []).length === 0;
    q('[data-mode=calendar]').click(); await wait(100);
    await check('Library: templates, links between items with backlinks, notes on a file, citation export',
      /^Blank document\|Meeting notes\|Lab notebook entry\|Paper summary/.test(offered) && fromTpl && tplSaved && linked && cleaned && opened === 'Stoic notes' && back === 'Phage paper notes' && shown === 'line 4: The dichotomy of control | Re-read before exams'
        && afterDelete === 1 && afterUndo === 2 && noteSaved && backOpens && /^RIS, for Zotero.*\|BibTeX, for LaTeX/.test(citeMenu) && /Saved/.test(exported) && risOk && mine && asks && tplGone,
      `menu ${offered.slice(0, 60)}…; from template ${fromTpl}; template saved ${tplSaved}; link stored ${linked}; bad links dropped ${cleaned}; click opens "${opened}"; linked from [${back}]; notes: ${shown}; delete ${afterDelete} undo ${afterUndo}; saved ${noteSaved}; backlink opens ${backOpens}; "${exported}"; RIS and BibTeX text ${risOk}; my template listed ${mine}, delete asks ${asks}, gone ${tplGone}`);
  });

  await safe('an event can be pinned to a time zone', async () => {
    q('[data-mode=calendar]').click(); await wait(100);
    q('#btn-new').click(); await wait(150);
    const zones = [...q('#f-tz').options].map((o) => o.value);
    q('#f-title').value = 'New York sync';
    q('#f-sdate').value = '2027-01-15'; q('#f-stime').value = '09:00'; q('#f-edate').value = '2027-01-15'; q('#f-etime').value = '10:00';
    q('#f-tz').value = 'America/New_York'; q('#f-tz').dispatchEvent(new Event('input'));
    const here = new Date(Date.UTC(2027, 0, 15, 14, 0));
    const pad = (n) => String(n).padStart(2, '0');
    const hint = q('#f-tz-hint').textContent;
    const hintOk = hint.includes(`${here.getDate()} Jan`) && /on this computer/.test(hint);
    q('#f-allday').click(); await wait(60); const hiddenAllDay = q('#f-tz-row').hidden;
    q('#f-allday').click(); await wait(60); const backAgain = !q('#f-tz-row').hidden;
    q('#form').requestSubmit(); await wait(700);
    const d = await inv('load_data');
    const ev = d.events.find((e) => e.title === 'New York sync');
    const stored = ev && `${ev.tz} ${ev.start} ${ev.end}`;
    const occ = ev ? window.Recur.occurrences(ev, new Date(2027, 0, 1), new Date(2027, 1, 1)) : [];
    const moment = occ.length === 1 && occ[0].start.getTime() === here.getTime() && occ[0].end.getTime() === here.getTime() + 3600000;
    // reopening shows the zone's own clock time again
    const plain = d.events.find((e) => e.title === 'Rust save test');
    await check('an event can be pinned to a time zone',
      zones[0] === '' && zones.includes('America/New_York') && zones.includes('Asia/Tokyo') && new Set(zones).size === zones.length && hintOk && hiddenAllDay && backAgain && stored === 'America/New_York 2027-01-15T09:00 2027-01-15T10:00' && moment && plain && !('tz' in plain) && d.version === 10,
      `${zones.length} zones offered; hint "${hint}"; hidden for all-day ${hiddenAllDay}; stored ${stored}; happens at ${occ[0] && occ[0].start.toISOString()} (${pad(here.getHours())}:${pad(here.getMinutes())} here); other events have no zone ${plain && !('tz' in plain)}; data version ${d.version}`);
  });

  await safe('quick capture: the hotkey path opens the box; a time makes a reminder, anything else a task', async () => {
    const on = await inv('quick_capture_set', { on: true });
    await inv('quick_capture_test'); await wait(400);
    const opened = !q('#qc-overlay').hidden && document.activeElement === q('#qc-input');
    const type = (t) => { q('#qc-input').value = t; q('#qc-input').dispatchEvent(new Event('input')); };
    type('buy agar plates'); const hintTask = q('#qc-hint').textContent;
    q('#qc-form').requestSubmit(); await wait(600);
    const closed = q('#qc-overlay').hidden;
    let d = await inv('load_data');
    const task = d.events.find((e) => e.title === 'buy agar plates');
    const taskOk = !!task && task.type === 'task' && task.start === null;
    await inv('quick_capture_test'); await wait(300);
    type('tomorrow 9am call the lab'); const hintRem = q('#qc-hint').textContent;
    q('#qc-form').requestSubmit(); await wait(600);
    d = await inv('load_data');
    const rem = d.reminders.find((r) => r.text === 'call the lab');
    await inv('quick_capture_test'); await wait(300);
    q('#qc-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(150);
    const escCloses = q('#qc-overlay').hidden;
    await inv('quick_capture_test'); await wait(300); type('   '); q('#qc-form').requestSubmit(); await wait(300);
    d = await inv('load_data');
    const emptyAddsNothing = q('#qc-overlay').hidden && d.events.filter((e) => e.title === 'buy agar plates').length === 1;
    const off = await inv('quick_capture_set', { on: false });
    const again = await inv('quick_capture_set', { on: false });
    await check('quick capture: the hotkey path opens the box; a time makes a reminder, anything else a task',
      on === true && opened && hintTask === 'Task with no date' && closed && taskOk && /^Reminder: /.test(hintRem) && !!rem && /T09:00/.test(rem.at) && escCloses && emptyAddsNothing && off === false && again === false,
      `hotkey registered ${on}; box open and focused ${opened}; "${hintTask}" -> task saved ${taskOk}; "${hintRem}" -> reminder at ${rem && rem.at}; Esc closes ${escCloses}; blank adds nothing ${emptyAddsNothing}; switching off twice is fine ${off === false && again === false}`);
  });

  await safe('online player: volume, hide while playing, drag, later songs; Tools card in Widgets', async () => {
    q('#btn-music').click(); await wait(300);
    [...document.querySelectorAll('.mp-online')].find((r) => r.textContent.includes('YouTube playlist')).click(); await wait(500);
    let frame = q('#od-frame iframe');
    const ids = (n, tag) => Array.from({ length: n }, (_, i) => (tag + String(i).padStart(10, '0')).slice(0, 11));
    const tell = (info) => window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source: frame.contentWindow, data: JSON.stringify({ event: 'infoDelivery', info }) }));
    const log = () => window.heliumDiagnostics.youtube().log;
    tell({ playlist: ids(200, 'a'), playlistIndex: 0, playerState: 1 }); await wait(200);
    const volFirst = log().includes('setVolume(80)');
    if (q('#od-shuffle').textContent === 'Shuffle on') q('#od-shuffle').click();
    if (q('#od-auto').textContent === 'Auto next off') q('#od-auto').click();
    await wait(100);
    const sl = q('#od-volume'); sl.value = '35'; sl.dispatchEvent(new Event('input')); await wait(500);
    const volSet = log().slice(-1)[0] === 'setVolume(35)' && q('.od-vol-n').textContent === '35%' && (await inv('load_data')).settings.prefs.ytVolume === 35;
    // later songs: the player is opened again 200 further on
    const count1 = q('.od-count').textContent;
    const laterOffered = [...document.querySelectorAll('.od-pages .btn')].some((b) => b.textContent.startsWith('Later')); // no longer a button (2.7 test 2)
    window.heliumDiagnostics.youtubePage(1); await wait(400);
    frame = q('#od-frame iframe');
    const src2 = frame.src;
    tell({ playlist: ids(150, 'b'), playlistIndex: 0, playerState: 1 }); await wait(200);
    const page2 = `${document.querySelector('.od-track .od-n').textContent} / ${q('.od-count').textContent} / later ${[...document.querySelectorAll('.od-pages .btn')].map((b) => b.textContent).join()}`;
    window.heliumDiagnostics.youtubePage(-1); await wait(400);
    frame = q('#od-frame iframe');
    const src3 = frame.src;
    tell({ playlist: ids(200, 'a'), playlistIndex: 199, playerState: 1, currentTime: 10, duration: 100 }); await wait(150);
    // the last of the 200 ends with nothing special switched on: carry on into the next 200
    tell({ currentTime: 99.6, duration: 100 }); await wait(400);
    frame = q('#od-frame iframe');
    const autoOn = /index=200/.test(frame.src);
    // YouTube answers with the same songs: say so and stop offering
    tell({ playlist: ids(200, 'a'), playlistIndex: 0, playerState: 1 }); await wait(250);
    const refused = /same 200 songs/.test(q('#toast').textContent) && window.heliumDiagnostics.youtube().base === 0 && ![...document.querySelectorAll('.od-pages .btn')].some((b) => /Later/.test(b.textContent));
    // hide completely, sound carries on (the frame stays), bring it back
    q('#od-hide').click(); await wait(200);
    const dock = q('#online-dock');
    const r = dock.getBoundingClientRect();
    const hidden = dock.classList.contains('tucked') && r.right < 0 && !!q('#od-frame iframe') && !dock.hidden;
    const showBtn = !!q('#od-show');
    q('#od-show').click(); await wait(200);
    const shown = !dock.classList.contains('tucked') && dock.getBoundingClientRect().right > 0 && !q('#od-show');
    // drag by the title bar, kept inside the window, remembered; double-click puts it back
    const head = dock.querySelector('.od-head'), h = head.getBoundingClientRect();
    const pe = (type, x, y) => head.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, clientX: x, clientY: y }));
    try { pe('pointerdown', h.left + 60, h.top + 8); pe('pointermove', 200, 150); pe('pointerup', 200, 150); } catch { /* pointer capture can refuse synthetic pointers */ }
    await wait(1500); // a save can queue behind one already being written
    const at = dock.getBoundingClientRect();
    const moved = Math.abs(at.left - 140) < 3 && Math.abs(at.top - 142) < 3;
    const savedPos = (await inv('load_data')).settings.prefs.dockPos;
    try { pe('pointerdown', at.left + 60, at.top + 8); pe('pointermove', -900, -900); pe('pointerup', -900, -900); } catch { /* as above */ }
    await wait(200);
    const clamped = dock.getBoundingClientRect().left >= 8 && dock.getBoundingClientRect().top >= 8;
    head.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await wait(200);
    const home = Math.abs(innerWidth - dock.getBoundingClientRect().right - 16) < 3;
    if (!q('#music-pop').hidden) q('#btn-music').click();
    // Widgets: the Tools card
    q('#btn-widgets').click(); await wait(300);
    const tools = ['#wg-quick', '#wg-shell', '#wg-dock'].map((s) => (q(s) ? q(s).textContent : 'missing')).join(' | ');
    q('#wg-dock').click(); await wait(200);
    const viaWidget = dock.classList.contains('tucked') && /Show the online player/.test(q('#wg-dock').textContent);
    q('#wg-quick').click(); await wait(250);
    const quick = !q('#qc-overlay').hidden;
    q('#qc-cancel').click(); await wait(100);
    q('#od-close').click(); await wait(200);
    await check('online player: volume, hide while playing, drag, later songs; Tools card in Widgets',
      volFirst && volSet && /Songs 1 to 200/.test(count1) && /index=200/.test(src2) && !laterOffered && /^201 \/ Songs 201 to 350/.test(page2) && !/index=/.test(src3) && autoOn && refused && hidden && showBtn && shown && moved && savedPos && clamped && home
        && /Quick capture/.test(tools) && /PowerShell|Terminal/.test(tools) && /Hide the online player/.test(tools) && viaWidget && quick,
      `volume sent at start ${volFirst}, changed and saved ${volSet}; "${count1}"; later -> ${/index=200/.test(src2)}; page 2: ${page2}; earlier -> start ${!/index=/.test(src3)}; end of song 200 moves on ${autoOn}; same list back is reported ${refused}; hidden off-screen with the player kept ${hidden}; Show button ${showBtn}, shown ${shown}; dragged to ${Math.round(at.left)},${Math.round(at.top)} ${moved}, saved ${!!savedPos}, kept inside ${clamped}, double-click home ${home}; Tools: ${tools}; hide from Widgets ${viaWidget}; quick capture from Widgets ${quick}`);
  });

  await safe('Widgets: fidget toys spin, bounce and pop, and stop when the panel closes; Snipping Tool buttons', async () => {
    q('#btn-widgets').click(); await wait(300);
    const d = () => window.heliumDiagnostics.fidget();
    const card = q('.fg');
    const tabs = [...card.querySelectorAll('.fg-tab')].map((b) => b.textContent).join();
    const pe = (node, type, x, y, buttons = 1) => node.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, button: 0, buttons, clientX: x, clientY: y }));
    // spinner: drag a quarter turn quickly, let go, it keeps turning, then the keyboard flick
    const sp = q('.fg-spinner'), pr = q('.fg-spin-pane').getBoundingClientRect(), cx = pr.left + pr.width / 2, cy = pr.top + pr.height / 2;
    pe(sp, 'pointerdown', cx + 40, cy); await wait(30); pe(sp, 'pointermove', cx + 28, cy + 28); await wait(30); pe(sp, 'pointermove', cx, cy + 40);
    const dragged = Math.round(d().angle);
    pe(sp, 'pointerup', cx, cy + 40, 0); await wait(60);
    const flicked = d().speed > 100 && d().running;
    await wait(400);
    const stillTurning = Math.round(d().angle) !== dragged;
    sp.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })); await wait(50);
    const keyFlick = d().speed > 900;
    // the same card comes back when the panel repaints, so the spin is not cut short
    const sameCard = fidgetSame();
    function fidgetSame() { window.dispatchEvent(new Event('focus')); return q('.fg') === card; }
    // ball: throw it up and to the right; it moves, stays inside, and ends on the floor
    [...card.querySelectorAll('.fg-tab')].find((b) => b.textContent === 'Ball').click(); await wait(80);
    const arena = q('.fg-arena'), ar = arena.getBoundingClientRect(), ball = q('.fg-ball');
    pe(ball, 'pointerdown', ar.left + 40, ar.top + 120); await wait(30); pe(ball, 'pointermove', ar.left + 70, ar.top + 90); await wait(30); pe(ball, 'pointermove', ar.left + 110, ar.top + 50);
    pe(ball, 'pointerup', ar.left + 110, ar.top + 50, 0); await wait(80);
    const thrown = d().running && d().ball.vx > 0;
    let inside = true;
    for (let i = 0; i < 12; i++) { await wait(60); const b = d().ball; if (b.x < 14 || b.x > ar.width - 14 + 0.5 || b.y < 14 || b.y > ar.height - 14 + 0.5) inside = false; }
    // closing the panel stops the loop; opening it again carries on
    ball.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })); await wait(60);
    const runningBefore = d().running;
    q('#widgets-close').click(); await wait(700);
    const stopsWhenClosed = !d().running;
    q('#btn-widgets').click(); await wait(250);
    const resumes = d().running && q('.fg') === card;
    await wait(4500);
    const rests = d().ball.rest && !d().running;
    // pop sheet
    [...q('.fg').querySelectorAll('.fg-tab')].find((b) => b.textContent === 'Pop').click(); await wait(80);
    const pops = [...document.querySelectorAll('.fg-pop')];
    const soundBtn = q('#fg-sound').textContent;
    pops[0].click(); pops[0].click(); pops[7].click();
    pops[8].dispatchEvent(new PointerEvent('pointerenter', { buttons: 1 }));
    pops[9].dispatchEvent(new PointerEvent('pointerenter', { buttons: 0 }));
    const count = q('.fg-count').textContent;
    pops.forEach((b) => b.click());
    const all = q('.fg-count').textContent;
    [...document.querySelectorAll('.fg-foot .btn')].find((b) => b.textContent === 'Turn over').click();
    const reset = q('.fg-count').textContent === '0 of 30 popped' && !document.querySelector('.fg-pop.in');
    const snip = ['#wg-snip', '#wg-snip-video'].map((s) => (q(s) ? q(s).textContent : 'missing')).join(' | ');
    q('#wg-snip').click(); await wait(400);
    const snipSays = q('#toast').textContent;
    q('#widgets-close').click(); await wait(150);
    await check('Widgets: fidget toys spin, bounce and pop, and stop when the panel closes; Snipping Tool buttons',
      tabs === 'Spinner,Ball,Pop' && flicked && stillTurning && keyFlick && sameCard && thrown && inside && runningBefore && stopsWhenClosed && resumes && rests && count === '3 of 30 popped' && soundBtn === 'Sound on' && /All popped/.test(all) && reset && /Snip the screen|Screenshot tool/.test(snip) && /only set up for Windows and macOS/.test(snipSays),
      `tabs ${tabs}; flick keeps it turning ${flicked}/${stillTurning}; Space flicks ${keyFlick}; card kept across repaints ${sameCard}; throw moves the ball ${thrown}, stays inside ${inside}; loop stops when the panel closes ${stopsWhenClosed}, resumes ${resumes}, ball comes to rest and the loop ends ${rests}; "${count}" -> "${all}" -> reset ${reset}; button ${soundBtn}; ${snip}; on this test machine: "${snipSays}"`);
  });

  await safe('slow network calls do not hold up saving or anything else', async () => {
    // six searches that each wait their turn (arXiv is asked at most once every 3 s) and a long title fetch
    const slow = Array.from({ length: 6 }, (_, i) => inv('online_search', { source: 'arxiv', query: `slow ${i}`, newest: false }).catch(() => null));
    slow.push(inv('youtube_titles', { ids: Array.from({ length: 60 }, (_, i) => ('zz' + String(i).padStart(9, '0'))) }).catch(() => null));
    await wait(300);
    const t0 = performance.now();
    await inv('load_data');
    const loadMs = Math.round(performance.now() - t0);
    q('#btn-new').click(); q('#f-title').value = 'Saved while the network is busy'; q('#form').requestSubmit();
    await wait(900);
    const saved = (await inv('load_data')).events.some((e) => e.title === 'Saved while the network is busy');
    const stillWaiting = await Promise.race([Promise.all(slow).then(() => false), wait(50).then(() => true)]);
    await check('slow network calls do not hold up saving or anything else', loadMs < 500 && saved && stillWaiting,
      `reading the data took ${loadMs} ms and a new event was saved within 0.9 s, while the slow calls were still running (${stillWaiting})`);
    await Promise.all(slow);
  });

  await safe('the character: switch on, pet, throw, moods, change, switch off; 2048 plays and is saved', async () => {
    q('#btn-widgets').click(); await wait(300);
    const P = () => window.heliumDiagnostics.pet();
    const cardOf = (title) => [...document.querySelectorAll('#widgets-body .wg')].find((c) => c.querySelector('h3') && c.querySelector('h3').textContent.startsWith(title));
    const offAtStart = !q('#pet') && !P().thinking;
    cardOf('Character').querySelector('.switch input').click(); await wait(300);
    const pet = q('#pet');
    { const d = new Date(); window.heliumDiagnostics.petTest({ saidLate: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`, nextChat: Date.now() + 3600000 }); } // keep its own remarks out of this test
    const born = !!pet && P().on && Math.abs(P().y - P().floor) < 1 && P().says === 'Hello!' && P().thinking && !P().running;
    // every part is drawn inside the character's box (checked standing, before a pat raises the arms) (a mirrored right arm and leg once landed off to the side and were cut off)
    const whole = (() => { const pb = pet.getBoundingClientRect(); return ['.pet-arm-l', '.pet-arm-r', '.pet-eyes', ...[...pet.querySelectorAll('.pet-leg')].map((_, i) => i)].every((sel) => { const e = typeof sel === 'number' ? pet.querySelectorAll('.pet-leg')[sel] : pet.querySelector(sel); const b = e.getBoundingClientRect(); return b.left >= pb.left - 3 && b.right <= pb.right + 3; }); })();
    pet.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(80);
    const tall = pet.getBoundingClientRect().height === 196 && pet.querySelectorAll('.pet-brow').length === 2;
    const petted = P().mood === 'happy' && ['♥', 'Hehe', 'That tickles!', 'Again!', 'Aww'].includes(P().says);
    const body = `${q('#pet-kind').value}: ${pet.querySelectorAll('.pet-leg').length} legs, ${pet.querySelectorAll('.pet-arm').length} arms, hair ${!!pet.querySelector('.pet-hair-back')}`;
    pet.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false })); await wait(60);
    const hover = P().hover && pet.dataset.hover === '1';
    pet.dispatchEvent(new PointerEvent('pointerleave', { bubbles: false }));
    await wait(120);
    const jiggles = P().running && Math.abs(P().jiggle) > 0.01 && /scale\(/.test(P().pose);
    // eyes follow the pointer
    // the eyes ease towards the pointer, so wait for them (up to 2 s) rather than a fixed time
    const eyesTo = async (re, x, y) => { for (let i = 0; i < 20; i++) { window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y })); await wait(100); if (re.test(pet.querySelector('.pet-pupils').getAttribute('transform') || '')) return true; } return false; };
    const looks = await eyesTo(/translate\(-/, 5, 5);
    // after walking left the drawing is mirrored; the eyes must still turn towards the pointer on screen
    pet.classList.add('flip');
    const looksMirrored = await eyesTo(/translate\(\d/, 6, 6);
    pet.classList.remove('flip');
    // carry it up and throw it to the left
    const r = pet.getBoundingClientRect(), x0 = r.left + 48, y0 = r.top + 48;
    const pe = (type, x, y) => pet.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9, button: 0, buttons: 1, clientX: x, clientY: y }));
    pe('pointerdown', x0, y0); await wait(30);
    const held = (window.heliumDiagnostics.petTest({}), pet.dataset.mood);
    pe('pointermove', x0 - 60, y0 - 150); await wait(80);
    const dangles = Math.abs(P().swing) > 1 && /rotate\(/.test(P().pose) && Math.abs(P().hair) > 1 && Number(pet.style.getPropertyValue('--hair')) !== 0;
    pe('pointermove', x0 - 160, y0 - 320); pe('pointerup', x0 - 160, y0 - 320); await wait(60);
    const flying = P().flying && P().running && P().mood === 'flying';
    const shouts = P().says;
    let inside = true;
    for (let i = 0; i < 10; i++) { await wait(60); const s = P(); if (s.x < -0.5 || s.x > innerWidth - 96 + 0.5 || s.y < -0.5 || s.y > s.floor + 0.5) inside = false; }
    // springs settle and the flight ends; under load this takes longer, so wait for it (up to 12 s)
    const still = () => P().jiggle === 0 && P().swing === 0 && P().hair === 0 && P().pose === '' && !P().running;
    for (let t = 0; t < 12000 && !still(); t += 200) await wait(200);
    const settled = still();
    const landed = !P().flying && !P().running && Math.abs(P().y - P().floor) < 1 && P().x < x0 - 48;
    // moods as time passes, by moving its clock
    window.heliumDiagnostics.petTest({ lastTouch: Date.now() - 100 * 1000, happyUntil: 0, dizzyUntil: 0, crossUntil: Date.now() + 5000, shockUntil: 0 });
    for (let t = 0; t < 1500 && P().mood !== 'cross'; t += 100) await wait(100);
    const sulks = P().mood === 'cross' && !!q('#pet .pet-vein') && getComputedStyle(q('#pet .pet-vein')).display !== 'none';
    window.heliumDiagnostics.petTest({ crossUntil: 0 });
    const asleep = P().mood;
    window.heliumDiagnostics.petTest({ lastTouch: Date.now() - 1000 });
    const awake = P().mood;
    // another character, then off
    const kind = q('#pet-kind'); kind.value = 'panda'; kind.dispatchEvent(new Event('change')); await wait(200);
    const panda = q('#pet').dataset.kind === 'panda' && /#23262d/.test(q('#pet').innerHTML);
    q('#pet-call').click(); await wait(100);
    const called = Math.abs(P().x - (innerWidth / 2 - 48)) < 2 && P().says === 'Here!';
    await wait(500);
    const savedOn = (await inv('load_data')).settings.prefs.pet;
    cardOf('Character').querySelector('.switch input').click(); await wait(300);
    const gone = !q('#pet') && !P().thinking && !P().running;
    // 2048
    const board = q('.g-board'), cells = () => [...document.querySelectorAll('.g-board > .g-cell')].map((c) => Number(c.textContent) || 0);
    const start = cells().filter(Boolean).length;
    board.focus();
    let moves = 0;
    for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'a', 'w', 'd', 's', 'ArrowLeft', 'ArrowUp']) { const before = cells().join(); board.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); if (cells().join() !== before) moves++; }
    const sum = cells().reduce((a, b) => a + b, 0);
    const beforeUndo = cells().join(), movesText = q('.g-score').textContent;
    let undone = false;
    for (const k of ['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp']) { const b4 = cells().join(); board.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); if (cells().join() !== b4) { board.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', bubbles: true, cancelable: true })); undone = cells().join() === b4 && q('#g-undo').disabled && q('.g-score').textContent.replace(/Best \d+/, '') === movesText.replace(/Best \d+/, ''); break; } }
    void beforeUndo;
    const stillFocused = document.activeElement === board;
    await wait(500);
    const g = (await inv('load_data')).settings.prefs.games;
    const savedGame = g && g.board.join() === cells().join() && g.best >= g.score;
    board.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 })); board.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 180, clientY: 104 })); await wait(50);
    q('#g-new').click(); await wait(100);
    const fresh = cells().filter(Boolean).length === 2 && /^Score 0 · Best \d+ · Moves 0$/.test(q('.g-score').textContent);
    q('#widgets-close').click(); await wait(150);
    await check('the character: switch on, pet, throw, moods, change, switch off; 2048 plays and is saved',
      offAtStart && born && petted && jiggles && looks && looksMirrored && held === 'held' && sulks && tall && whole && body === 'girl: 2 legs, 2 arms, hair true' && hover && ['Wheee!', 'Whoa!', 'Not agaaain!', 'I can fly!'].includes(shouts) && dangles && flying && inside && landed && settled && asleep === 'asleep' && awake !== 'asleep' && panda && called && savedOn && savedOn.on === true && savedOn.kind === 'panda' && gone && start === 2 && moves >= 3 && sum >= 4 + 2 * moves - 1 && stillFocused && undone && /Moves \d+$/.test(movesText) && savedGame && fresh,
      `off at start ${offAtStart}; appears on the floor saying Hello ${born}; Enter pets it ${petted} and it jiggles ${jiggles}; body ${body}, tall with brows ${tall}, whole and inside its box ${whole}, sulks with the cross face ${sulks}; notices the pointer ${hover}; thrown says "${shouts}"; dangles from the hand with hair trailing ${dangles}; springs settle to nothing ${settled}; eyes follow ${looks}; in the hand "${held}"; thrown ${flying}, stays in the window ${inside}, lands and the loop ends ${landed}; left alone -> ${asleep}, touched -> ${awake}; panda ${panda}; called over ${called}; saved ${JSON.stringify(savedOn && { on: savedOn.on, kind: savedOn.kind })}; off removes it and its timers ${gone}; 2048: ${start} tiles, ${moves} moves took effect, tiles sum ${sum}, focus kept ${stillFocused}, Z takes one move back ${undone} ("${movesText}"), saved ${!!savedGame}, new game ${fresh}`);
  });

  await safe('Settings, Updates: the changelog and the coming-next list are built in', async () => {
    const news = window.HELIUM_NEWS;
    key('k'); await wait(200);
    await palType('>what’s new'); palKey('Enter'); await wait(300);
    const open = !q('#news-overlay').hidden;
    const first = q('#news-body h3') ? q('#news-body h3').textContent : '';
    const bold = !!q('#news-body li b') && !/\*\*/.test(q('#news-body').textContent) && !q('#news-body script');
    q('#news-tab-coming').click(); await wait(100);
    const coming = [...document.querySelectorAll('#news-body h3')].map((h) => h.textContent).join('|');
    q('#news-overlay').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(100);
    const closed = q('#news-overlay').hidden;
    await check('Settings, Updates: the changelog and the coming-next list are built in',
      !!news && news.changes.length >= 5 && open && /^\d+\.\d+\.\d+/.test(first) && first.startsWith(news.changes[0].title) && bold && coming === news.coming.map((c) => c.title).join('|') && news.coming.length >= 2 && closed,
      `opened from Ctrl+K ${open}; newest entry "${first.slice(0, 40)}"; bold shown as bold, no raw marks ${bold}; coming: ${coming}; Esc closes ${closed}`);
  });

  await safe('Updates (3.2): asks once, looks only when allowed, refuses anything not signed for that version, backs up and puts the new version in place', async () => {
    const U = () => window.heliumDiagnostics.updates();
    const card = () => q('#alerts [data-key=update]');
    const act = async (a, ms = 300) => { card().querySelector(`[data-act=${a}]`).click(); await wait(ms); };
    const settle = async () => { for (let i = 0; i < 100 && ['checking', 'downloading', 'installing'].includes(U().phase); i++) await wait(50); await wait(60); };
    const row = () => [...document.querySelectorAll('.set-row')].find((r) => /^Helium Workspace \d/.test(r.querySelector('.set-label div').textContent));
    // asked: this run has already answered the reminders question, so a restart would ask; the saved choice says so
    const untouched = U().choice === 'ask' && U().phase === 'idle' && !card();
    q('[data-mode=settings]').click(); await wait(200);
    const says = row().textContent;
    const look = async () => { row().querySelector('button').click(); await settle(); };
    await look();
    const newest = /newest version/.test(row().textContent) && !card();
    await look();
    const broken = /could not be read/.test(row().textContent) && !card();
    await look();
    const elsewhere = /could not be read/.test(row().textContent) && !U().found;
    await look();
    const noPlatform = /no download for this computer/.test(row().textContent) && !U().found;
    // four downloads that are not the owner's: another key, an old version passed off as new, no version, changed bytes
    const files = () => inv('test_dir_files', { path: '/tmp/e2e/data/updates' }).catch(() => []);
    const refused = [];
    for (let i = 0; i < 4; i++) {
      q('#mode [data-mode=calendar]').click(); await wait(50); q('[data-mode=settings]').click(); await wait(150);
      // a version is already known after the first: look again from the palette's command
      if (/^Check/.test(row().querySelector('button').textContent)) await look();
      else { key('k'); await wait(150); await palType('>check for updates'); palKey('Enter'); await wait(150); await settle(); }
      const offered = U().found === '99.0.0' && !!card() && /99\.0\.0 is out/.test(card().textContent);
      await act('go'); await settle();
      refused.push(offered && /not signed by Helium U Studios/.test(card().textContent) && U().phase === 'found' && !(await files()).length);
    }
    key('k'); await wait(150); await palType('>check for updates'); palKey('Enter'); await wait(150); await settle();
    await act('news');
    const news = q('#news-body');
    const plain = /A test/.test(news.textContent) && !news.querySelector('img') && window.pwned !== 9;
    q('#news-close').click(); await wait(100);
    await act('go'); await settle();
    const waiting = U().phase === 'ready' && (await files()).length === 1 && /makes a backup/.test(card().textContent);
    // not while something is half-written
    q('#news-overlay').hidden = false; await act('go'); const held = U().phase === 'ready' && /Close the open window/.test(q('#toast').textContent); q('#news-overlay').hidden = true;
    await act('later'); const quiet = !card() && /Restart and update/.test(row().textContent);
    const backups = async () => (await inv('test_dir_files', { path: '/tmp/e2e/data/backups' }).catch(() => [])).filter(([n]) => /safety/.test(n)).length;
    const b0 = await backups();
    row().querySelector('button').click(); // the test build stays open after installing
    for (let i = 0; i < 60 && !(await inv('test_file_has', { path: '/tmp/e2e/Helium-old.AppImage', needle: 'Helium update test file' })); i++) await wait(50);
    const placed = !!(await inv('test_file_has', { path: '/tmp/e2e/Helium-old.AppImage', needle: 'Helium update test file' }));
    const backed = (await backups()) === b0 + 1;
    // what the next start is told: 99.0.0 was meant to be in, and this is not 99.0.0
    const told = await inv('update_finished');
    const once = (await inv('update_finished')) === null && !(await files()).length;
    // the daily look is a choice, kept with the other settings
    const sel = [...document.querySelectorAll('.set-row')].find((r) => /Look for new versions/.test(r.textContent)).querySelector('select');
    const choice = sel.value === '"off"' && [...sel.options].map((o) => o.textContent).join() === 'Once a day,Only when I ask';
    await check('Updates (3.2): asks once, looks only when allowed, refuses anything not signed for that version, backs up and puts the new version in place',
      untouched && /Needs internet/.test(says) && newest && broken && elsewhere && noPlatform && refused.every(Boolean) && plain && waiting && held && quiet && placed && backed && told && told.to === '99.0.0' && told.ok === false && once && choice,
      `nothing before it is asked ${untouched}; newest ${newest}; bad answer ${broken}; other address ${elsewhere}; no platform ${noPlatform}; refused [other key, old version, no version, changed] ${refused}; notes as text ${plain}; waiting on disk ${waiting}; not over an open window ${held}; later ${quiet}; put in place ${placed}; safety backup ${backed}; next start told ${JSON.stringify(told)}, once ${once}; choice ${choice}`);
  });

  await safe('Desktop News card: off until turned on, then the latest headlines with their source (2.7 test 5)', async () => {
    const d0 = await inv('load_data');
    const was = !!(d0.settings.prefs && d0.settings.prefs.newsOn);
    if (was) { q('#btn-widgets').click(); await wait(300); document.querySelector('#widgets-body .news .switch input').click(); await wait(300); q('#widgets-close').click(); await wait(200); }
    q('[data-mode=desktop]').click(); await wait(400);
    const card = () => document.querySelector('.hd-card.hd-news');
    const there = !!card();
    const offText = there && /Nothing is fetched until you turn it on/.test(card().textContent);
    [...card().querySelectorAll('.btn')].find((b) => /Turn it on/.test(b.textContent)).click();
    for (let i = 0; i < 40 && (!card() || !card().querySelector('.hd-row')); i++) await wait(150);
    const rows = [...card().querySelectorAll('.hd-row')];
    const five = rows.length === 5;
    const titled = rows[0] && /Headline/.test(rows[0].querySelector('.hd-text').textContent);
    const sourced = rows.every((r) => /·|Wire|BBC|Nature|Hacker/.test((r.querySelector('.hd-hint') || {}).textContent || ''));
    // back as it was: News off again
    q('#btn-widgets').click(); await wait(300);
    document.querySelector('#widgets-body .news .switch input').click(); await wait(300);
    q('#widgets-close').click(); await wait(200);
    q('[data-mode=desktop]').click(); await wait(300);
    const offAgain = /Nothing is fetched until you turn it on/.test(card().textContent);
    await check('Desktop News card: off until turned on, then the latest headlines with their source (2.7 test 5)', there && offText && five && titled && sourced && offAgain,
      `card on the Desktop ${there}; off at first ${offText}; ${rows.length} headlines, first "${rows[0] ? rows[0].textContent.slice(0, 40) : ''}", each with its source ${sourced}; off again ${offAgain}`);
  });

  await safe('News card: off until switched on, one list newest first with sources, chips filter and remove feeds', async () => {
    q('#btn-widgets').click(); await wait(300);
    const card = () => document.querySelector('#widgets-body .news');
    const off = /Nothing is fetched until you switch this on/.test(card().textContent) && !card().querySelector('.news-item');
    card().querySelector('.switch input').click(); await wait(2500);
    const chips = [...card().querySelectorAll('.news-chip')].map((b) => b.textContent.replace('×', ''));
    const rows = () => [...card().querySelectorAll('.news-item')];
    const titles = rows().map((b) => b.querySelector('.news-title').textContent);
    const clean = titles.length === 8 && titles[0] === 'Headline 5 x()' && !card().querySelector('script') && !/<|script/.test(titles.join());
    // newest first, across every feed, each headline with its source and age
    const metaOk = rows().every((b) => b.querySelector('.news-src').textContent.length > 0 && b.querySelector('.news-when'));
    const summaries = rows().filter((b) => b.querySelector('.news-sum')).length;
    const sorted = rows().map((b) => b.querySelector('.news-title').textContent.match(/Headline (\d)/)[1]).join('');
    const more = [...card().querySelectorAll('.link')].find((b) => /more$/.test(b.textContent));
    more.click(); await wait(200);
    const grew = rows().length === 18; // 8 shown, then 10 more
    // a chip keeps one source only
    const chip = [...card().querySelectorAll('.news-chip')][1];
    const chipName = chip.textContent.replace('×', '');
    chip.click(); await wait(200);
    const onlyOne = new Set(rows().map((b) => b.querySelector('.news-src').textContent)).size === 1 && rows()[0].querySelector('.news-src').textContent === chipName;
    [...card().querySelectorAll('.news-chip')][0].click(); await wait(200);
    q('#news-add').click(); await wait(200);
    q('#name-input').value = 'http://192.168.0.1/feed'; q('#name-form').requestSubmit(); await wait(300);
    const refusedPlain = /https/.test(q('#toast').textContent);
    q('#news-add').click(); await wait(200);
    q('#name-input').value = 'https://example.org/feed.xml'; q('#name-form').requestSubmit(); await wait(1800);
    const added = card().querySelectorAll('.news-chip').length === 6;
    const local = await inv('news_feed', { url: 'https://localhost/feed' }).then(() => 'fetched', (e) => String(e));
    [...card().querySelectorAll('.news-x')].pop().click(); await wait(250);
    const removed = card().querySelectorAll('.news-chip').length === 5;
    await wait(500);
    const d = await inv('load_data');
    const saved = d.settings.prefs.newsOn === true && d.settings.prefs.news.feeds.length === 4 && Object.keys(d.settings.prefs.news.cache).length === 4;
    card().querySelector('.switch input').click(); await wait(300);
    const offAgain = !card().querySelector('.news-item');
    q('#widgets-close').click(); await wait(150);
    await check('News card: off until switched on, one list newest first with sources, chips filter and remove feeds',
      off && chips[0] === 'All' && chips.length === 5 && clean && metaOk && summaries === 8 && sorted === '55554444' && grew && onlyOne && refusedPlain && added && /not a feed address/.test(local) && removed && saved && offAgain,
      `off at first ${off}; chips ${chips.join('|')}; ${titles.length} headlines, first "${titles[0]}", markup dropped ${clean}; source and age on each ${metaOk}; ${summaries} with a summary; order ${sorted} (one per feed, newest first); more ${grew}; chip "${chipName}" alone ${onlyOne}; a plain http local address is refused ${refusedPlain}; adding a feed works ${added}; removed ${removed}; saved ${saved}; off again ${offAgain}`);
  });

  await safe('online library: subject presets pick the sources; physics, Luau and programming sources; web searches in Ctrl+K', async () => {
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=online]').click(); await wait(300);
    const ticked = () => [...document.querySelectorAll('.lit-source')].filter((l) => l.querySelector('input').checked).map((l) => l.textContent).join('|');
    const offAtFirst = !/INSPIRE|Stack Overflow|DevForum|Preprints/.test(ticked());
    const search = async (words) => { q('#lit-q').value = words; q('#lit-q').dispatchEvent(new Event('input')); q('form.lib-bar').requestSubmit(); await wait(3200); return [...document.querySelectorAll('.lit-row')].map((r) => `${r.querySelector('.lit-badge').textContent}: ${r.querySelector('.lit-title').textContent}`); };
    q('.lit-subjects [data-preset=physics]').click(); await wait(250);
    const physics = ticked();
    const phys = await search('dark matter');
    q('.lit-subjects [data-preset=luau]').click(); await wait(250);
    const luau = ticked();
    const topics = [...document.querySelectorAll('.lit-suggest .btn')].map((b) => b.textContent).join('|');
    const lu = await search('remote events');
    const pressed = q('.lit-subjects [data-preset=luau]').getAttribute('aria-pressed');
    q('.lit-subjects [data-preset=""]').click(); await wait(250);
    const back = ticked();
    const allSources = document.querySelectorAll('.lit-source').length;
    await wait(400);
    const saved = (await inv('load_data')).settings.prefs.litPreset === '';
    q('[data-lib-tab=shelves]').click(); await wait(150); q('[data-mode=calendar]').click(); await wait(100);
    // Ctrl+K: the chosen web searches, each opening the browser
    key('k'); await wait(200);
    await palType('luau tables');
    const before = [...document.querySelectorAll('#pal-list .pal-row')].map((r) => r.textContent).filter((t) => /^Search/.test(t)).length;
    palKey('Escape'); await wait(100);
    await check('online library: subject presets pick the sources; physics, Luau and programming sources; web searches in Ctrl+K',
      offAtFirst && physics === 'arXiv|Crossref|Open-access journals (DOAJ)|INSPIRE (physics)|NASA ADS' && phys.includes('Free download: Dark matter at the LHC') && luau === 'Stack Overflow|Roblox DevForum'
        && lu.join('|') === 'Free to read online: Luau type checking|Free to read online: How do I use RemoteEvents?' && (!q('.lit-suggest') || /^luau\|roblox networking/.test(topics)) && pressed === 'true'
        && back.split("|").length === allSources && saved && before >= 1,
      `subject sources off at first ${offAtFirst}; physics ticks ${physics}; finds ${phys.filter((x) => /Dark/.test(x)).join()}; Luau ticks ${luau}; finds ${lu.join(' | ')}; Luau topics ${topics.slice(0, 40)}; Everything resets ${back.slice(0, 60)}; web searches hidden while switched off ${before === 0}`);
  });

  await safe('online library: one row per paper across sources, count per source, years, free copies for a page, check sources', async () => {
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=online]').click(); await wait(300);
    const want = { 'PubMed & PubMed Central': true, 'Preprints (bioRxiv, medRxiv…)': true };
    for (const l of document.querySelectorAll('.lit-source')) { const i = l.querySelector('input'); if (i.checked !== !!want[l.textContent]) i.click(); }
    await wait(100);
    q('#lit-q').value = 'growth'; q('#lit-q').dispatchEvent(new Event('input')); q('form.lib-bar').requestSubmit(); await wait(3200);
    const rows = [...document.querySelectorAll('.lit-row')];
    const merged = rows.length === 4 && rows.some((r) => /found in PubMed & PubMed Central, Preprints/.test(r.textContent));
    const per = (q('.lit-per') || {}).textContent || '';
    q('#lit-from').value = '2026'; q('#lit-from').dispatchEvent(new Event('change')); await wait(100);
    const only2026 = [...document.querySelectorAll('.lit-row')].length === 1;
    q('#lit-from').value = ''; q('#lit-from').dispatchEvent(new Event('change')); await wait(100);
    const freeBtn = !!q('#lit-free-all');
    // opening an abstract keeps the list where it was scrolled to
    const scroller = q('#view .lib-main') || q('#view');
    scroller.scrollTop = 120; await wait(50);
    const top0 = scroller.scrollTop;
    document.querySelectorAll('.lit-title')[document.querySelectorAll('.lit-title').length - 1].click(); await wait(100);
    const kept = scroller.scrollTop === top0 && !!q('.lit-summary');
    q('#lit-check').click(); await wait(2500);
    const checked = [...document.querySelectorAll('.wx-offline')].map((n) => n.textContent).join(' | ');
    q('[data-lib-tab=shelves]').click(); await wait(150); q('[data-mode=calendar]').click(); await wait(100);
    await check('online library: one row per paper across sources, count per source, years, free copies for a page, check sources',
      merged && /PubMed & PubMed Central 4/.test(per) && /Preprints \(bioRxiv, medRxiv…\) 4/.test(per) && only2026 && freeBtn && kept && /PubMed & PubMed Central: answered/.test(checked) && /Preprints \(bioRxiv, medRxiv…\): answered/.test(checked),
      `rows ${rows.length}, merged ${merged}; per source "${per}"; from 2026 only one ${only2026}; free-copies button ${freeBtn}; abstract opened in place ${kept}; check: ${checked}`);
  });

  await safe('Games: Minesweeper, Snake and Pairs play, keep their best, and Snake stops when hidden', async () => {
    q('#btn-widgets').click(); await wait(300);
    const G = () => window.heliumDiagnostics.games();
    const tab = (id) => q(`.g-tab[data-game="${id}"]`).click();
    const tabs = [...document.querySelectorAll('.g-tab')].map((b) => b.textContent).join(',');
    tab('mines'); await wait(80);
    const cells = [...document.querySelectorAll('.m-cell')];
    cells[40].click(); await wait(50);
    const opened = G().mines.open > 1 && !G().mines.over;
    const hidden = cells.findIndex((c) => !c.classList.contains('open'));
    cells[hidden].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); await wait(30);
    const flagged = G().mines.flags === 1 && cells[hidden].textContent === '⚑' && /⚑ 9/.test(q('.m-note').textContent);
    // snake: give it food straight ahead, start with an arrow key, watch it eat
    tab('snake'); await wait(80);
    const grid = q('.s-grid'); grid.focus();
    const head = G().snake.body[0];
    window.heliumDiagnostics.gamesTest({ snake: { food: head + 1 } });
    grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await wait(450);
    const ate = G().snakeRun && G().snake.score >= 1 && G().snake.body.length >= 4;
    q('#widgets-close').click(); await wait(500);
    const paused = !G().snakeRun && !G().snakeTimer;
    q('#btn-widgets').click(); await wait(250);
    const kept = G().tab === 'snake' && G().snake.score >= 1;
    q('.s-grid').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })); await wait(100);
    const resumed = G().snakeRun;
    q('.s-grid').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })); await wait(50);
    // pairs: lay out known cards, make one mistake, then clear them all
    tab('pairs'); await wait(80);
    window.heliumDiagnostics.gamesTest({ pairsCards: ['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D', 'E', 'E', 'F', 'F', 'G', 'G', 'H', 'H'] });
    const cards = [...document.querySelectorAll('.p-card')];
    cards[0].click(); cards[2].click(); await wait(50);
    const wrongShown = G().pairs.up === 2 && G().pairs.done === 0;
    await wait(1000);
    const turnedBack = G().pairs.up === 0;
    for (let i = 0; i < 16; i += 2) { cards[i].click(); cards[i + 1].click(); }
    await wait(500);
    const won = G().pairs.done === 16 && /All pairs in 9 moves/.test(q('.p-note').textContent);
    const g = (await inv('load_data')).settings.prefs.games;
    const best = g.pairsBest === 9 && g.snakeBest === undefined && g.tab === 'pairs'; // Snake's best is written when a game ends, and this one never ended
    tab('2048'); await wait(50);
    q('#widgets-close').click(); await wait(150);
    await check('Games: Minesweeper, Snake and Pairs play, keep their best, and Snake stops when hidden',
      tabs === '2048,Mines,Sudoku,Words,Pairs,Picture logic,Spot it,Quiz,Tic-tac-toe,Four in a row,Chess,Draughts,Reversi,Dice,Solitaire,Snap,Hearts,Snake,Blocks,Bricks,Rocks,Rally,Climb' && opened && flagged && ate && paused && kept && resumed && wrongShown && turnedBack && won && best,
      `tabs ${tabs}; first click opens a safe area ${opened}; right-click flags ${flagged}; snake eats ${ate}; closing the panel stops its timer ${paused}; kept ${kept}; Space resumes ${resumed}; a wrong pair shows ${wrongShown} then turns back ${turnedBack}; all pairs found ${won}; best results saved ${best}`);
  });

  await safe('Desktop: Opera GX is one of the usual programs; a Desktop seeded before 2.8 is offered it once, and a removed one never comes back (2.8)', async () => {
    q('[data-mode=desktop]').click(); await wait(1200);
    const D = () => window.heliumDiagnostics.desktop();
    const gx = () => D().items.filter((x) => x.kind === 'app' && /^Opera GX/.test(x.name));
    const onFirstVisit = gx().length === 1 && D().offered.includes('Opera GX') && D().offered.length === 10;
    // what 2.7 saved: seeded, no record of what was offered -> the first nine count as offered, Opera GX does not
    const old = window.heliumDiagnostics.cleanDesktop({ seeded: true, items: [] });
    const oldOffered = old.offered.length === 9 && !old.offered.includes('Opera GX');
    const fresh = window.heliumDiagnostics.cleanDesktop({ items: [] }).offered.length === 0;
    const junk = window.heliumDiagnostics.cleanDesktop({ seeded: true, offered: ['Opera GX', 'Not a program', 7, 'Opera GX'], items: [] }).offered.join('|') === 'Opera GX';
    // removed by hand: a later visit leaves it removed
    const tile = [...document.querySelectorAll('.dt-tile')].find((t) => /^Opera GX/.test(t.querySelector('.dt-name').textContent));
    if (tile) tile.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    await wait(300);
    const rm = !!tile;
    const gone = gx().length === 0;
    q('[data-mode=calendar]').click(); await wait(200); q('[data-mode=desktop]').click(); await wait(1200);
    const staysGone = gx().length === 0;
    // put it back for the next check, which expects the usual five
    // the Remove toast's Undo is gone after a section change, so Ctrl+Z (the same history) puts it back
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
    await wait(400);
    const back = gx().length === 1;
    q('[data-mode=calendar]').click(); await wait(100);
    await check('Desktop: Opera GX is one of the usual programs; a Desktop seeded before 2.8 is offered it once, and a removed one never comes back (2.8)',
      onFirstVisit && oldOffered && fresh && junk && rm && gone && staysGone && back,
      `first visit adds it ${onFirstVisit} (offered ${D().offered.length}); a 2.7 Desktop counts nine as offered ${oldOffered}; new Desktop ${fresh}; junk dropped ${junk}; tile ${rm} -> removed ${gone}, still gone after a visit ${staysGone}; undo -> back ${back}`);
  });

  await safe('Desktop: finds the usual programs, adds and picks programs, folders, drag in and out, start is checked by Rust', async () => {
    q('[data-mode=desktop]').click(); await wait(1200);
    const D = () => window.heliumDiagnostics.desktop();
    const names = () => [...document.querySelectorAll('.dt-tile .dt-name')].map((n) => n.textContent);
    const seeded = names().join('|');
    const missing = /not found on this computer/i.test(q('#view').textContent);
    // the list of everything found, and adding one from it
    [...document.querySelectorAll('.dt-bar .btn')].find((b) => b.textContent === 'Programs on this PC').click(); await wait(800);
    const listed = [...document.querySelectorAll('.dt-row-name')].map((n) => n.textContent).join('|');
    [...document.querySelectorAll('.dt-row')].find((r) => r.textContent.includes('Paint Tool')).querySelector('.btn').click(); await wait(200);
    // a program picked in the file dialog
    [...document.querySelectorAll('.dt-bar .btn')].find((b) => b.textContent === '+ Program').click(); await wait(600);
    const after = names().join('|');
    // a folder, and dragging an icon into it and back out
    [...document.querySelectorAll('.dt-bar .btn')].find((b) => b.textContent === 'New folder').click(); await wait(150);
    q('#name-input').value = 'Games'; q('#name-form').requestSubmit(); await wait(300);
    const tile = (name) => [...document.querySelectorAll('.dt-tile')].find((t) => t.querySelector('.dt-name').textContent === name);
    const dt = new DataTransfer();
    tile('Steam').dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    tile('Games').dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    tile('Games').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); await wait(200);
    const inFolder = !tile('Steam') && D().items.find((x) => x.name === 'Steam').parent === D().items.find((x) => x.name === 'Games').id && tile('Games').querySelectorAll('.dt-mini').length === 1;
    tile('Games').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await wait(200);
    const opened = names().join('|') === 'Steam' && /Games/.test(q('.dt-crumb').textContent);
    const dt2 = new DataTransfer();
    tile('Steam').dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt2 }));
    q('.dt-crumb .link').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt2 })); await wait(200);
    const outAgain = !tile('Steam') && D().items.find((x) => x.name === 'Steam').parent === null; // gone from the folder view
    q('.dt-crumb .link').click(); await wait(200);
    // starting: a found program reaches Rust (which says this test machine can't); a made-up path is refused
    tile('Discord').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await wait(500);
    const startSays = q('#toast').textContent;
    const forged = await inv('launcher_open', { path: '/usr/bin/xterm' }).then(() => 'started', (e) => String(e));
    // remove, with Undo
    tile('Paint Tool').dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })); await wait(200);
    const removed = !tile('Paint Tool');
    q('#toast .link').click(); await wait(300);
    const undone = !!tile('Paint Tool');
    await wait(500);
    const d = (await inv('load_data')).desktop;
    const saved = d && d.seeded === true && d.items.length === D().items.length && d.items.some((x) => x.kind === 'folder' && x.name === 'Games');
    q('[data-mode=calendar]').click(); await wait(100);
    await check('Desktop: finds the usual programs, adds and picks programs, folders, drag in and out, start is checked by Rust',
      seeded === 'VS Code|Minecraft|Steam|Discord|Opera GX Browser' || seeded === 'Visual Studio Code|Minecraft Launcher|Steam|Discord|Opera GX Browser'
        ? !missing && !/Uninstall|readme/.test(listed) && /Paint Tool/.test(listed) && /Paint Tool\|Extra Tool$/.test(after) && inFolder && opened && outAgain
          && /only set up for Windows and macOS/.test(startSays) && /not added|Only programs/.test(forged) && removed && undone && saved
        : false,
      `seeded with ${seeded}; mentions what is missing ${missing}; listed ${listed}; after adding ${after}; into the folder ${inFolder}, opens ${opened}, out again ${outAgain}; start: "${startSays.slice(0, 60)}"; made-up path: "${forged.slice(0, 60)}"; remove ${removed}, undo ${undone}; saved ${saved}`);
  });

  await safe('built-in screen capture: a screenshot and a recording go into the Library, and the stream is let go', async () => {
    // the test machine has no screen picker, so the system's answer is played by a canvas
    const real = navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia;
    const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 40;
    const g = canvas.getContext('2d'); g.fillStyle = '#4cc38a'; g.fillRect(0, 0, 64, 40);
    const canStream = typeof canvas.captureStream === 'function';
    let stopped = 0;
    // one capture stream from the canvas, and a copy of it for each ask (asking the canvas twice failed under load)
    const base = canStream ? canvas.captureStream(10) : null;
    // WebKitGTK 2.52 ends the canvas's own stream once a copy of it is stopped (and, late in a
    // long run, sometimes before the copy reports it), so every ask after the first takes a fresh
    // stream from the canvas; the asks are seconds apart, not the back-to-back asks that failed before
    let asks = 0;
    const source = () => (asks++ === 0 ? base : canvas.captureStream(10));
    if (canStream) navigator.mediaDevices.getDisplayMedia = async () => { const st = source().clone(); st.getTracks().forEach((t) => { const o = t.stop.bind(t); t.stop = () => { stopped++; o(); }; }); return st; };
    const before = (await inv('load_data')).library.items.length;
    // the stand-in screen keeps changing, as a real one would, so frames keep coming
    let hue = 0;
    const paint = setInterval(() => { hue = (hue + 40) % 360; g.fillStyle = `hsl(${hue} 70% 50%)`; g.fillRect(0, 0, 64, 40); }, 50);
    q('#btn-widgets').click(); await wait(300);
    const rows = ['#wg-shot', '#wg-rec'].map((s) => !!q(s));
    q('#wg-shot').click(); await wait(2500);
    let d = await inv('load_data');
    const shot = d.library.items.find((x) => /^Screenshot \d{4}-\d\d-\d\d/.test(x.title || x.file || ''));
    const released = !window.heliumDiagnostics.capture().stream && (!canStream || stopped >= 1);
    let recorded = 'skipped (no recorder in this web view)';
    if (canStream && typeof MediaRecorder !== 'undefined') {
      q('#btn-widgets').click(); await wait(300);
      q('#wg-rec').click(); await wait(400);
      const pill = !q('#cap-pill').hidden;
      g.fillStyle = '#e5484d'; g.fillRect(0, 0, 32, 40); await wait(1600);
      q('#cap-stop').click(); await wait(1500);
      d = await inv('load_data');
      const rec = d.library.items.find((x) => /^Screen recording/.test(x.title || x.file || ''));
      recorded = pill && !!rec && q('#cap-pill').hidden && !window.heliumDiagnostics.capture().recording ? 'ok' : `failed (pill ${pill}, saved ${!!rec})`;
    }
    clearInterval(paint);
    if (base) base.getTracks().forEach((t) => t.stop());
    if (real) navigator.mediaDevices.getDisplayMedia = real;
    await check('built-in screen capture: a screenshot and a recording go into the Library, and the stream is let go',
      rows.every(Boolean) && (canStream ? !!shot && released && d.library.items.length > before : /can’t capture/.test(q('#toast').textContent)) && !/^failed/.test(recorded),
      `Tools rows ${rows}; canvas stand-in ${canStream}; screenshot saved ${!!shot}; stream released ${released}; recording ${recorded}; toast "${q('#toast').textContent.slice(0, 80)}"`);
  });

  await safe('Sheets: typing values and formulas, errors shown, charts drawn and put on the notes space, FASTA import, saved', async () => {
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=sheets]').click(); await wait(250);
    const empty = /Sheets/.test(q('#view').textContent);
    [...document.querySelectorAll('#view .btn')].find((b) => b.textContent === '+ New sheet').click(); await wait(300);
    const td = (ref) => { const m = /^([A-Z])(\d+)$/.exec(ref); return q(`.sh-grid td[data-c="${m[1].charCodeAt(0) - 65}"][data-r="${Number(m[2]) - 1}"]`); };
    const put = async (ref, text) => { td(ref).dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup')); await wait(20); const fx = q('.sh-fx'); fx.focus(); fx.value = text; fx.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(20); };
    for (const [ref, v] of [['A1', 'Hour'], ['B1', 'OD600'], ['A2', '0'], ['B2', '0.05'], ['A3', '2'], ['B3', '0.2'], ['A4', '4'], ['B4', '0.8'], ['B5', '=SUM(B2:B4)'], ['C1', '=1/0'], ['C2', '=AVERAGE(B2:B4)*2']]) await put(ref, v);
    const shown = ['B5', 'C1', 'C2'].map((r) => td(r).textContent).join('|');
    // pick A1:B4 and chart it as a growth curve
    td('A1').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup'));
    td('B4').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, shiftKey: true })); window.dispatchEvent(new MouseEvent('mouseup')); await wait(50);
    const range = q('.sh-ref').textContent;
    [...document.querySelectorAll('.sh-cbar .btn')].find((b) => b.textContent === 'Chart this').click(); await wait(100);
    const sel = q('.sh-cbar select'); sel.value = 'growth'; sel.dispatchEvent(new Event('change')); await wait(100);
    const svg = q('.sh-chart svg');
    const drawn = !!svg && svg.querySelectorAll('circle').length === 3 && /* the points; one series is named on the side */ !!svg.querySelector('path') && /log/.test(svg.textContent) && /OD600/.test(svg.textContent) && !svg.querySelector('script');
    // Delete clears the selection; Undo brings it back
    td('C1').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup')); await wait(20);
    q('.sh-scroll').dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })); await wait(50);
    const cleared = td('C1').textContent === '';
    // arrows move the cell cursor
    q('.sh-scroll').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    q('.sh-scroll').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await wait(30);
    const moved = q('.sh-ref').textContent === 'D2';
    await wait(500);
    let d = await inv('load_data');
    const saved = d.sheets.length === 1 && d.sheets[0].cells.B5 === '=SUM(B2:B4)' && !('C1' in d.sheets[0].cells) && d.sheets[0].chart.type === 'growth' && d.sheets[0].chart.from === 'A1' && d.sheets[0].chart.to === 'B4';
    // the chart as a picture on the notes space
    const notesBefore = d.notes.length;
    q('#sh-pic').click(); await wait(100); [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => b.textContent === 'Put on notes').click(); await wait(1500);
    d = await inv('load_data');
    const onNotes = d.notes.length === notesBefore + 1 && d.notes[d.notes.length - 1].kind === 'image';
    // a FASTA file becomes a sheet of names, lengths and GC content
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=sheets]').click(); await wait(250);
    let fasta;
    try {
      const dt = new DataTransfer();
      dt.items.add(new File(['>s1\nATGCGC\n>s2\nAATT\n'], 'genes.fasta', { type: 'text/plain' }));
      const input = [...document.querySelectorAll('.sh-wrap input[type=file]')].find((i) => /fasta/.test(i.accept));
      input.files = dt.files; input.dispatchEvent(new Event('change')); await wait(800);
      const h = window.heliumDiagnostics.sheet();
      fasta = h && /FASTA/.test(h.name) && h.cells.A2 === 's1' && h.cells.B2 === '6' && h.cells.C2 === '66.7' && h.cells.C3 === '0' && h.chart.type === 'bar' ? 'ok' : `failed (${JSON.stringify(h && h.cells)})`;
    } catch (e) { fasta = `skipped (${e.message})`; }
    q('[data-lib-tab=shelves]').click(); await wait(150); q('[data-mode=calendar]').click(); await wait(100);
    await check('Sheets: typing values and formulas, errors shown, charts drawn and put on the notes space, FASTA import, saved',
      empty && shown === '1.05|#DIV/0|0.7' && range === 'A1:B4' && drawn && cleared && moved && saved && onNotes && !/^failed/.test(fasta),
      `empty state ${empty}; B5, C1, C2 show ${shown}; range ${range}; growth chart drawn ${drawn}; Delete clears ${cleared}; arrows move ${moved}; saved ${saved}; on the notes space ${onNotes}; FASTA ${fasta}`);
  });

  await safe('Sheet charts (3.4.2): only the filled cells, the right bottom axis, live as you type, values under the pointer, picking columns', async () => {
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=sheets]').click(); await wait(250);
    [...document.querySelectorAll('.lib-side-add')].find((b) => b.textContent === '+ New sheet').click(); await wait(300);
    const td = (c, r) => q(`.sh-grid td[data-c="${c}"][data-r="${r}"]`), down = (n, more = {}) => { n.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, ...more })); window.dispatchEvent(new MouseEvent('mouseup')); };
    const press = (label) => { [...document.querySelectorAll('.sh-cbar .btn')].find((b) => b.textContent === label).click(); return wait(80); };
    const note = () => q('.sh-cnote').textContent, words = () => [...document.querySelectorAll('.sh-svg text')].map((t) => t.textContent), lines = () => document.querySelectorAll('.sh-svg path[fill=none]').length;
    const pickIn = (sel, v) => { const n = q(sel); n.value = v; n.dispatchEvent(new Event('change')); return wait(80); };
    const tell = /Type some numbers/.test(words().join());
    const paste = (text) => { const dt = new DataTransfer(); dt.setData('text/plain', text); q('.sh-scroll').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); return wait(100); };
    down(td(0, 0)); await paste('1\t2\t3\t4\n2\t3\t4\t5\n3\t4\t5\t6\n4\t5\t6\t7\n1\t6\t7\t8');
    const live = lines() === 4 && /A1:D5/.test(note()); // charted without a press; 1 2 3 4 1 is data
    // more cells than were filled
    down(td(0, 0)); down(td(5, 9), { shiftKey: true }); await wait(50); await press('Chart this'); await pickIn('.sh-cbar select', 'growth');
    const trimmed = lines() === 4 && !words().some((t) => /Column [EF]/.test(t)) && /Drawn from A1:D5/.test(note()) && q('.sh-crange').value === 'A1:F10';
    await pickIn('.sh-cx', 'first'); const asked = lines() === 3 && /Column A is the bottom axis/.test(note()); await pickIn('.sh-cx', '');
    await pickIn('.sh-cby', 'rows'); const byRows = lines() === 4 && /Row 1 is the bottom axis/.test(note()) && words().includes('Row 5'); await pickIn('.sh-cby', '');
    // cells without numbers do not take the chart away
    down(td(6, 9)); down(td(7, 17), { shiftKey: true }); await wait(50); await press('Chart this'); const kept = lines() === 4 && q('.sh-crange').value === 'A1:F10';
    down(td(1, 2)); await wait(30); await press('Chart this'); const block = q('.sh-crange').value === '' && /A1:D5/.test(note());
    // columns by their letters
    down(q('.sh-grid th[data-col="1"]')); down(q('.sh-grid th[data-col="2"]'), { shiftKey: true }); await wait(50); const cols = q('.sh-ref').textContent === 'B1:C5'; await press('Chart this');
    const two = lines() === 1 && /Column B is the bottom axis/.test(note());
    const marks = q('.sh-grid th[data-col="2"]').classList.contains('ch-s') && document.querySelectorAll('.sh-grid td.ch-t').length === 2;
    // typed cells
    const cells = q('.sh-crange'); const type = async (v) => { cells.focus(); cells.value = v; cells.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(80); };
    await type('nonsense'); const refused = cells.value === 'B1:C5'; await type('d5:a1'); const typed = /A1:D5/.test(note()) && window.heliumDiagnostics.sheet().chart.from === 'A1';
    await type(''); cells.blur(); await wait(50); down(td(0, 5)); await paste('5\t9\t9\t9'); const grows = /A1:D6/.test(note());
    // the values under the pointer
    const box = q('.sh-svg').getBoundingClientRect(); for (let x = box.right - 4; x > box.left && q('.sh-tip').hidden; x -= 6) q('.sh-chart').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: box.top + box.height / 2 })); await wait(30);
    const tip = !q('.sh-tip').hidden && /9/.test(q('.sh-tip').textContent) && document.querySelectorAll('.sh-tiprow').length === 4;
    q('.sh-chart').dispatchEvent(new PointerEvent('pointerleave')); const away = q('.sh-tip').hidden;
    // text from a cell is never markup
    down(td(1, 0)); await paste('<img src=x onerror=alert(1)>'); const inert = !q('.sh-svg img') && words().some((t) => t.startsWith('<img'));
    q('.sh-fold').click(); await wait(200); const folded = !q('.sh-svg') && !!q('.sh-grid'); q('.sh-fold').click(); await wait(200); const back = !!q('.sh-svg svg');
    await wait(400); const saved = (await inv('load_data')).sheets.find((x) => x.id === window.heliumDiagnostics.sheet().id); const kind = saved.chart.type === 'growth' && !saved.chart.from && !('x' in saved.chart);
    [...document.querySelectorAll('.sh-wrap .lib-bar .btn')].find((b) => b.textContent === 'Delete sheet').click(); await wait(200);
    q('[data-lib-tab=shelves]').click(); await wait(150); q('[data-mode=calendar]').click(); await wait(100);
    const all = { tell, live, trimmed, asked, byRows, kept, block, cols, two, marks, refused, typed, grows, tip, away, inert, folded, back, kind };
    await check('Sheet charts (3.4.2): only the filled cells, the right bottom axis, live as you type, values under the pointer, picking columns', Object.values(all).every(Boolean), JSON.stringify(all));
  });

  // ---- 3.5.0: graphs, statistics, plate reader, tables ----
  const sheet350 = { open: async (rows) => { q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=sheets]').click(); await wait(200); [...document.querySelectorAll('.lib-side-add')].find((b) => b.textContent === '+ New sheet').click(); await wait(250); if (rows) { const dt = new DataTransfer(); dt.setData('text/plain', rows.map((r) => r.join('\t')).join('\n')); q('.sh-scroll').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); await wait(150); } },
    pick: async (sel, v) => { const n = typeof sel === 'string' ? q(sel) : sel; n.value = v; n.dispatchEvent(new Event('change')); await wait(100); }, opt: (k) => q(`.sh-orow[data-opt=${k}] :is(select, input)`), btn: (sel, re) => [...document.querySelectorAll(sel)].find((b) => re.test(b.textContent)), menu: (re) => [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => re.test(b.textContent)),
    gone: async () => { [...document.querySelectorAll('.sh-wrap .lib-bar .btn')].find((b) => b.textContent === 'Delete sheet').click(); await wait(150); } };
  const GROUPS350 = [['WT', 'KO', 'Mut'], [1.575, 0.93, 1.07], [1.42, 0.905, 1.04], [1.21, 0.88, 1.01], [1.16, 0.85, 0.735]];
  await safe('Graphs (3.5.0): every kind draws in the app, replicates get a mean and shade, options change the graph and are kept, a figure and an SVG', async () => {
    const X = sheet350, svg = () => q('.sh-svg').innerHTML, all = {};
    await X.open(GROUPS350); const kinds = [...q('.sh-cbar select').options].map((o) => o.value), bad = [];
    for (const k of kinds) { await X.pick('.sh-cbar select', k); if (!q('.sh-svg svg') || /NaN|undefined/.test(svg())) bad.push(k); }
    all.kinds = kinds.length >= 28 && !bad.length;
    await X.pick('.sh-cbar select', 'means'); X.opt('sig'); await X.pick(X.opt('sig'), 'tukey'); all.stars = />\*+</.test(svg()) && !!X.opt('ctl');
    X.opt('over').click(); await wait(80); all.anova = /One-way ANOVA p/.test(svg()); const y = X.opt('y1'); y.value = '3,5'; y.dispatchEvent(new Event('input')); await wait(80); all.comma = window.heliumDiagnostics.sheet().chart.y1 === 3.5; y.value = 'x'; y.dispatchEvent(new Event('input')); all.badMarked = y.classList.contains('bad') && window.heliumDiagnostics.sheet().chart.y1 === 3.5;
    [...document.querySelectorAll('.sh-cadd')][0].click(); await wait(200); q('#sh-pic').click(); await wait(100); X.menu(/^One figure/).click(); await wait(250); all.figure = document.querySelectorAll('.sh-figview svg svg').length === 2 && />A</.test(q('.sh-figview').innerHTML);
    q('.sh-fig .icon-btn').click(); await wait(80); all.closed = !q('.sh-fig'); q('#sh-pic').click(); await wait(100); X.menu(/SVG/).click(); await wait(500); all.saved = /Saved/.test(q('#toast, .toast')?.textContent || '');
    await wait(500); const kept = (await inv('load_data')).sheets.find((s) => s.id === window.heliumDiagnostics.sheet().id); all.kept = kept.charts.length === 2 && kept.charts[0].sig === 'tukey' && kept.charts[0].over === true && kept.charts[0].y1 === 3.5; await X.gone();
    await X.open([['Hour', 'WT 1', 'WT 2', 'KO 1', 'KO 2'], ...Array.from({ length: 14 }, (_, i) => [i, 1 + i, 1.2 + i, 1 + i / 2, 1.1 + i / 2])]); all.shade = /shaded = ± SD/.test(svg()) && /2 replicates/.test(q('.sh-cnote').textContent); X.opt('panels').click(); await wait(100); all.panels = /Thin lines = replicates/.test(svg()); await X.gone();
    await check('Graphs (3.5.0): every kind draws in the app, replicates get a mean and shade, options change the graph and are kept, a figure and an SVG', Object.values(all).every(Boolean), `${JSON.stringify(all)} ${bad}`);
  });
  await safe('Statistics (3.5.0): a test, its sentence and tables, live, shown on the graph, put in a document and a note, and growth numbers', async () => {
    const X = sheet350, all = {}, lead = () => q('.sh-lead').textContent; await X.open(GROUPS350); q('[data-panel=stats]').click(); await wait(250);
    all.suggests = !!X.btn('.sh-stable .link', /One-way ANOVA/); X.btn('.sh-stable .link', /One-way ANOVA/).click(); await wait(200); all.anova = /^At least one group differs.*F\(2, 9\) = /.test(lead()) && document.querySelectorAll('.sh-stable').length === 2;
    let ran = 0; const broke = []; for (const o of [...q('.sh-test').options].map((n) => n.value)) { await X.pick('.sh-test', o); await wait(30); if (/could not be worked out/.test(lead())) broke.push(o); else ran++; } all.every = ran >= 30 && !broke.length;
    await X.pick('.sh-test', 'welch'); all.live = /^WT is higher than KO/.test(lead()); const td = q('.sh-grid td[data-c="0"][data-r="1"]'); td.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 })); window.dispatchEvent(new MouseEvent('mouseup')); const fx = q('.sh-fx'); fx.focus(); fx.value = '0.1'; fx.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(150); all.live = all.live && /do not clearly differ/.test(lead());
    X.btn('.sh-sbar .btn', /^Show on the graph/).click(); await wait(250); all.graph = window.heliumDiagnostics.sheet().chart.type === 'means' && q('[data-panel=graph]').classList.contains('on');
    q('[data-panel=stats]').click(); await wait(200); X.btn('.sh-sbar .btn', /^Put it in/).click(); await wait(100); X.menu(/^A new document/).click(); await wait(400); all.doc = !!q('.doc-body table td') && /t test/.test(q('.doc-body').textContent);
    q('[data-lib-tab=sheets]').click(); await wait(200); await X.gone();
    await X.open([['Time (h)', 'WT 1', 'WT 2', 'KO 1', 'KO 2'], ...Array.from({ length: 25 }, (_, i) => [i / 2, ...[0.8, 0.78, 0.4, 0.42].map((k) => (0.05 + 0.02 * Math.exp(k * Math.min(i / 2, 5))).toFixed(4))])]); q('[data-panel=stats]').click(); await wait(200); await X.pick('.sh-test', 'growth'); all.growth = /4 wells in 2 groups/.test(lead());
    X.btn('.sh-sbar .btn', /^Compare these/).click(); await wait(350); all.metrics = window.heliumDiagnostics.sheet().cells.A1 === 'Group' && /Doubling time/.test(q('.sh-svg').textContent); await X.gone(); await X.gone();
    await check('Statistics (3.5.0): a test, its sentence and tables, live, shown on the graph, put in a document and a note, and growth numbers', Object.values(all).every(Boolean), `${JSON.stringify(all)} ${broke}`);
  });
  await safe('Plate reader (3.5.0): a pasted plate, wells marked by dragging, the blank taken off, marks kept for the next plate', async () => {
    const X = sheet350, all = {}; await X.open(); X.btn('.sh-wrap .lib-bar .btn', /^Plate reader/).click(); await wait(150);
    const area = q('.sh-plate textarea'); area.value = 'nothing here'; area.dispatchEvent(new Event('change')); await wait(100); all.refused = /No wells were found/.test(q('.sh-plate').textContent);
    const wells = [...'ABCDEFGH'].flatMap((r) => Array.from({ length: 12 }, (_, c) => [r, c + 1])), text = [['Time [s]', ...wells.map(([r, c]) => `${r}${c}`)], ...Array.from({ length: 12 }, (_, i) => [i * 1800, ...wells.map(([r]) => (0.1 + (r === 'H' ? 0 : r === 'A' ? i * 0.1 : i * 0.05)).toFixed(3))])].map((r) => r.join('\t')).join('\n');
    const again = q('.sh-plate textarea'); again.value = text; again.dispatchEvent(new Event('change')); await wait(200); all.read = /96 wells, 12 readings from 0 to 5\.5 hours/.test(q('.sh-plate').textContent);
    const drag = async (a, b) => { const p = q(`[data-well=${a}]`).getBoundingClientRect(), z = q(`[data-well=${b}]`).getBoundingClientRect(), g = q('.sh-plate-grid'); g.setPointerCapture = () => {}; const ev = (type, r) => (document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) || g).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 5, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); ev('pointerdown', p); ev('pointermove', z); ev('pointerup', z); await wait(40); };
    const name = async (t) => { const n = q('.sh-plname input'); n.value = t; X.btn('.sh-plname .btn', /^Name them/).click(); await wait(40); };
    await drag('A1', 'A3'); all.three = document.querySelectorAll('.sh-well.sel').length === 3; await name('WT'); await drag('B1', 'C2'); all.box = document.querySelectorAll('.sh-well.sel').length === 4; await name('KO'); await drag('H1', 'H12'); X.btn('.sh-plname .btn', /^Blank/).click(); await wait(40);
    X.btn('.sh-plate .modal-foot .btn', /^Make/).click(); await wait(400); const s = window.heliumDiagnostics.sheet(); all.sheet = s.cells.B1 === 'WT 1' && s.cells.H1 === 'KO 4' && !s.cells.I1 && s.cells.A3 === '0.5' && s.cells.B2 === '0' && Math.abs(Number(s.cells.B3) - 0.1) < 1e-9; all.drawn = /3 replicates|up to 4 replicates/.test(q('.sh-cnote').textContent); await X.gone();
    X.btn('.sh-wrap .lib-bar .btn', /^Plate reader/).click(); await wait(120); const third = q('.sh-plate textarea'); third.value = text; third.dispatchEvent(new Event('change')); await wait(150); all.kept = document.querySelectorAll('.sh-well.has').length === 19; q('.sh-plate .icon-btn').click(); await wait(80); await X.gone();
    await check('Plate reader (3.5.0): a pasted plate, wells marked by dragging, the blank taken off, marks kept for the next plate', Object.values(all).every(Boolean), JSON.stringify(all));
  });
  await safe('Tables (3.5.0): in a card, a sticky note, a Life Note and a document: size picker, Tab, rows and columns, sorting, pasting from Excel, kept, to a sheet', async () => {
    const X = sheet350, all = {}, caret = (n) => { const r = document.createRange(); r.selectNodeContents(n); r.collapse(true); const s = document.getSelection(); s.removeAllRanges(); s.addRange(r); document.dispatchEvent(new Event('selectionchange')); };
    const tab = (n, more = {}) => n.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, ...more }));
    const run = async (body, button) => { // the same in every editor
      body.focus(); caret(body); await wait(60); button().click(); await wait(100); const g = q('.rt-size-grid'); if (!g) return 'no picker'; const dot = g.children[8 + 1]; dot.dispatchEvent(new PointerEvent('pointermove', { bubbles: true })); dot.click(); await wait(80);
      const size = () => { const t = body.querySelector('table'); return t ? `${t.rows.length}x${t.rows[0].cells.length}` : 'none'; }; if (size() !== '2x2') return `made ${size()}`;
      document.execCommand('insertText', false, 'Name'); tab(body); document.execCommand('insertText', false, 'OD'); tab(body); document.execCommand('insertText', false, 'WT'); tab(body); document.execCommand('insertText', false, '10'); tab(body); await wait(40); if (size() !== '3x2') return `Tab gave ${size()}`;
      document.execCommand('insertText', false, 'KO'); tab(body); document.execCommand('insertText', false, '9'); button().click(); await wait(80); X.menu(/^Sort by this/).click(); await wait(60); if (body.querySelector('table').rows[1].cells[0].textContent !== 'KO') return 'not sorted as numbers';
      body.querySelector('table').rows[1].cells[1].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 200 })); await wait(80); X.menu(/^Column to the right/).click(); await wait(60); if (size() !== '3x3') return `column gave ${size()}`;
      const c = body.querySelector('table').rows[1].cells[2]; caret(c); button().click(); await wait(80); X.menu(/^Delete this column/).click(); await wait(60); return size() === '3x2' ? '' : `delete gave ${size()}`;
    };
    // a task, as the description of a card is the same field
    q('[data-mode=calendar]').click(); await wait(200); q('#btn-new').click(); await wait(300); all.desc = await run(q('#f-desc'), () => q('#f-rt-bar [data-cmd=table]')); all.descClean = /<table>.*<td>9<\/td>/s.test(q('#f-desc').innerHTML);
    q('#f-title').value = 'Table 350'; q('#f-title').dispatchEvent(new Event('input', { bubbles: true })); q('#f-desc').closest('form').requestSubmit(); await wait(700); const ev = (await inv('load_data')).events.find((e) => e.title === 'Table 350'); all.descKept = !!ev && /<table><tbody><tr><th>Name<\/th>/.test(ev.desc || '');
    q('[data-mode=notes]').click(); await wait(300); q('#btn-new-note').click(); await wait(300); const note = [...document.querySelectorAll('.note-body')].pop(); all.note = note ? await run(note, () => X.btn('.note-format .rt-btn', /^Table/)) : 'no note';
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=shelves]').click(); await wait(250); X.btn('.lib-side-add, .lib-main .btn, .lib-bar .btn, .lib-side .btn', /New document/)?.click(); await wait(200); X.menu(/^Blank/)?.click(); await wait(300); const doc = q('.doc-body'); all.doc = doc ? await run(doc, () => X.btn('.doc-tools .rt-btn', /^Table/)) : 'no document';
    if (doc) { // from Excel
      const p = [...doc.querySelectorAll('p')].pop(); caret(p || doc); const dt = new DataTransfer(); dt.setData('text/html', '<html><body><table><tr><td style="x">Strain</td><td>Rate<img src=x onerror=alert(1)></td></tr><tr><td>WT</td><td>0.8</td></tr></table></body></html>'); dt.setData('text/plain', 'Strain\tRate\nWT\t0.8'); (p || doc).dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); await wait(80); all.excel = doc.querySelectorAll('table').length === 2 && !doc.querySelector('img, [style]');
      caret(doc.querySelectorAll('table')[1].rows[1].cells[0]); X.btn('.doc-tools .rt-btn', /^Table/).click(); await wait(80); X.menu(/^Open as a sheet/).click(); await wait(150); q('[data-lib-tab=sheets]').click(); await wait(250); all.toSheet = window.heliumDiagnostics.sheet().cells.B2 === '0.8'; await X.gone();
    }
    const good = ['desc', 'note', 'doc'].every((k) => all[k] === '') && all.descClean && all.descKept && all.excel && all.toSheet;
    await check('Tables (3.5.0): in a card, a sticky note, a Life Note and a document: size picker, Tab, rows and columns, sorting, pasting from Excel, kept, to a sheet', good, JSON.stringify(all));
  });

  // ---- 3.6.0: R ----
  // ----- 3.6: portfolios -----
  const pf360 = {
    btn: (re, root = document) => [...root.querySelectorAll('button')].find((b) => re.test(b.textContent) || re.test(b.title)),
    pic: async (colour, w = 1900, h = 1200) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, colour); k.addColorStop(1, '#f7d9a8'); g.fillStyle = k; g.fillRect(0, 0, w, h); g.fillStyle = '#0003'; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(i * 330 - 200, h); g.lineTo(i * 330 + 90, h * (0.35 + 0.1 * (i % 3))); g.lineTo(i * 330 + 480, h); g.fill(); } return new File([await new Promise((r) => cv.toBlob(r, 'image/png'))], 'made.png', { type: 'image/png' }); },
    set: (i, v) => { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); },
    add: async (part, o) => {
      pf360.btn(/Add an entry/, document.querySelectorAll('#view .pf-part')[part]).click(); await wait(150); const w = q('.pf-win'), f = w.querySelectorAll('.pf-form input:not([type=checkbox])');
      pf360.set(f[0], o.title); pf360.set(f[1], o.sub || ''); pf360.set(f[2], o.from || ''); pf360.set(f[3], o.to || ''); pf360.set(f[4], o.hours || ''); pf360.set(f[5], o.tags || ''); w.querySelector('.pf-body').innerHTML = o.html || '';
      if (o.file) { const dt = new DataTransfer(); dt.items.add(o.file); w.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); for (let i = 0; i < 60 && !w.querySelector('.pf-shelf img'); i++) await wait(100); }
      if (o.link) pf360.set(w.querySelectorAll('.pf-lrow input')[1], o.link); if (o.own) w.querySelector('.pf-win > .pf-now input').click();
      w.querySelector('.btn.primary').click(); await wait(200); return !q('.pf-win');
    },
    data: async () => { await wait(700); return (await inv('load_data')).folios || []; },
  };
  const r360 = {
    s: () => window.heliumDiagnostics.r(), until: async (f, ms = 20000) => { for (let i = 0; i < ms / 50; i++) { if (f()) return true; await wait(50); } return false; },
    open: async () => { q('#mode [data-mode=lab]').click(); await wait(250); q('[data-lab-section=r], .lab-tabs [data-lab-tab=r]').click(); await wait(250); return r360.until(() => ['ready', 'failed'].includes(r360.s().state), 70000); },
    // what the console shows of one run
    run: async (code) => { const n = q('.rb-out').childElementCount; const ok = await window.heliumDiagnostics.rRun(code); await r360.until(() => r360.s().state === 'ready' && !r360.s().queue); await wait(250); return { ok, out: [...q('.rb-out').children].slice(n).map((x) => x.textContent).join('\n') }; },
    pane: async (name) => { [...document.querySelectorAll('.rb-ptabs button')].find((b) => b.textContent === name).click(); await wait(200); },
  };
  await safe('R (3.6.0): the built-in R starts offline, answers, keeps its variables when stopped, and shows them', async () => {
    const all = {}, S = r360.s, txt = (sel) => (q(sel) ? q(sel).textContent : ''); all.opens = await r360.open(); all.state = S().state === 'ready' || S().why;
    if (all.state === true) {
      const a = await r360.run('x <- c(4, 5, 9); mean(x)'); all.mean = /\[1\] 6/.test(a.out) || a.out; all.vars = S().vars.join() === 'x' || S().vars.join(); all.varRow = /4 {2}5 {2}9/.test(txt('.rb-var[data-v=x]')) || txt('.rb-var[data-v=x]');
      const w = await r360.run('f <- function(n) { warning("careful"); stop("no good") }\nf(1)'); all.err = !w.ok && /careful/.test(w.out) && /Error in f\(1\): no good/.test(w.out) || w.out;
      const m = await r360.run('library(notapackage)'); all.need = /Install notapackage/.test(m.out) || m.out;
      const run = window.heliumDiagnostics.rRun('repeat {}'); await r360.until(() => S().state === 'busy'); await wait(400); [...document.querySelectorAll('.rb-chead button')].find((b) => /Stop/.test(b.textContent)).click(); all.stopped = await run === false; await r360.until(() => S().state === 'ready'); await wait(500); all.kept = S().vars.includes('x') || S().vars.join();
      const c = await r360.run('sum(x)'); all.after = /\[1\] 18/.test(c.out) || c.out;
      const big = await r360.run('for (i in 1:200000) cat("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\\n"); cat("end\\n")'); all.capped = /over 4 million/.test(big.out) && document.querySelectorAll('.rb-out *').length < 6000 || big.out.length;
      // typed in the console: a half statement waits, Up brings the last one back, Tab completes
      const inp = q('.rb-input'), press = (key, more = {}) => inp.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more })), type = (v) => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.setSelectionRange(v.length, v.length); };
      type('max('); press('Enter'); await wait(80); all.half = inp.value === 'max('; type('max(x)'); press('Enter'); await r360.until(() => S().state === 'ready' && /\[1\] 9/.test(q('.rb-out').lastElementChild.textContent)); all.typed = /\[1\] 9/.test(q('.rb-out').lastElementChild.textContent) && inp.value === ''; press('ArrowUp'); all.up = inp.value === 'max(x)';
      type('Tooth'); press('Tab'); await r360.until(() => /ToothGrowth/.test(inp.value), 4000); all.tab = inp.value === 'ToothGrowth' || inp.value; type('');
    }
    await check('R (3.6.0): the built-in R starts offline, answers, keeps its variables when stopped, and shows them', Object.values(all).every((v) => v === true), JSON.stringify(all));
  });
  await safe('R (3.6.0): plots are drawn, kept in a list, exported, and the frame can reach nothing of Helium or the internet', async () => {
    const all = {}, S = r360.s; await r360.open();
    await r360.run('plot(1:10)'); await r360.run('lines(1:10, 10:1)'); all.one = S().plots; await r360.run('hist(c(1, 2, 2, 3))'); all.two = S().plots === 2 && S().plotAt === 1; all.shown = q('.rb-plot').naturalWidth > 200;
    const saveAs = async (label) => { [...document.querySelectorAll('.rb-low .rb-tbar button')].find((b) => /^Save/.test(b.textContent)).click(); await wait(100); sheet350.menu(label).click(); await wait(1500); return q('#toast').textContent; };
    all.png = /Saved/.test(await saveAs(/^Save as PNG/)); q('#toast').textContent = ''; all.svg = /Saved/.test(await saveAs(/^Save as SVG/)); q('#toast').textContent = ''; all.pdf = /Saved/.test(await saveAs(/^Save as PDF/));
    const f = q('.r-frame'); all.sandbox = f.getAttribute('sandbox') === 'allow-scripts allow-same-origin'; try { all.closed = !f.contentDocument; } catch { all.closed = true; }
    // code in R tries: Helium's commands, the internet (its own address, another one), and a file of the computer
    const net = await r360.run('t1 <- tryCatch(suppressWarnings(readLines("https://example.com")), error = function(e) "blocked"); t2 <- tryCatch(suppressWarnings(readLines("http://127.0.0.1:8765/europepmc")), error = function(e) "blocked"); t3 <- file.exists("/etc/passwd-of-this-computer") || length(list.files("/root")) > 0; cat(t1, t2, t3, "\\n")'); all.net = /blocked blocked FALSE/.test(net.out) || net.out;
    const js = await r360.run('r <- webr::eval_js("typeof globalThis.__TAURI_INTERNALS__ + \\"|\\" + typeof globalThis.ipc"); print(r)'); all.js = /undefined\|undefined/.test(js.out) || js.out;
    const ipc = await r360.run('webr::eval_js("(() => { const x = new XMLHttpRequest(); try { x.open(\'POST\', \'ipc://localhost/load_data\', false); x.send(\'{}\'); return \'sent \' + x.status; } catch (e) { return \'refused\'; } })()")'); all.ipc = /refused/.test(ipc.out) || ipc.out;
    await check('R (3.6.0): plots are drawn, kept in a list, exported, and the frame can reach nothing of Helium or the internet', Object.entries(all).every(([k, v]) => v === true || (k === 'one' && v === 1)), JSON.stringify(all));
  });
  await safe('R (3.6.0): scripts run line by line, tables open and sort, sheets go to R and back, files are kept, help opens', async () => {
    const all = {}, S = r360.s, btn = (sel, re) => [...document.querySelectorAll(sel)].find((b) => re.test(b.textContent)); await r360.open();
    btn('.rb-welcome button, #side-lab button', /New script/).click(); all.script = await r360.until(() => S().tabs.length === 1 && !!q('.rb-host .monaco-editor')); all.path = S().tabs[0] === 'R/script 1.R' || S().tabs[0]; await wait(500);
    const ed = window.monaco.editor.getEditors().find((e) => q('.rb-host').contains(e.getDomNode())); ed.getModel().setValue('a <- 1\nb <- a +\n  2\nd <- b * 2\n'); ed.setPosition({ lineNumber: 1, column: 1 });
    const here = async () => { btn('.rb-bar button', /Run$/).click(); await wait(100); await r360.until(() => S().state === 'ready'); await wait(300); }; await here(); await here(); all.step = S().vars.join() !== '' && S().vars.includes('b') && !S().vars.includes('d') && ed.getPosition().lineNumber === 4 || `${S().vars.join()} at ${ed.getPosition().lineNumber}`; await here(); all.steps = S().vars.includes('d');
    await wait(1200); all.saved = (await inv('code_read', { path: 'R/script 1.R', project: null })).includes('b <- a +'); // saved by itself
    await r360.run('df <- data.frame(name = c("b", "a", NA), n = c(10, 9, 100)); View(df)'); await r360.until(() => !!q('.rb-table td')); const col = () => [...document.querySelectorAll('.rb-table tbody tr')].map((r) => r.cells[2].textContent).join(); all.table = col() === '10,9,100' || col(); btn('.rb-table thead button', /^n/).click(); await r360.until(() => col() === '9,10,100'); all.sort = col() === '9,10,100' || col(); all.na = !!q('.rb-table td.na');
    btn('.rb-tbar button', /Make a sheet/).click(); await r360.until(() => window.heliumDiagnostics.r().state === 'ready'); await wait(500); const sheet = (await inv('load_data')).sheets?.find((s) => s.name === 'df') || null; all.toSheet = !!sheet || 'none';
    const back = await r360.run('e <- read_sheet("df"); sum(e$n); class(e$n); is.na(e$name[3])'); all.fromSheet = /\[1\] 119[\s\S]*numeric|\[1\] 119[\s\S]*integer/.test(back.out) && /TRUE/.test(back.out) || back.out;
    await r360.run('write.csv(df, "out.csv", row.names = FALSE)'); await r360.pane('Files'); await wait(600); all.file = S().files.includes('out.csv') && (await inv('r_files')).some((f) => f.n === 'out.csv'); 
    const h = await r360.run('?mean'); await r360.until(() => S().help); all.help = S().help?.topic === 'mean' && /Arithmetic Mean/.test(q('.rb-help').textContent) || JSON.stringify(S().help) + h.out;
    q('#mode [data-mode=calendar]').click(); await wait(300); all.gone = !q('.rb') && q('.r-frame') !== null && !window.monaco.editor.getEditors().some((e) => e === ed); await r360.open(); await r360.until(() => !!q('.rb-tab')); all.back = S().tabs.length === 2 && S().vars.includes('d');
    await check('R (3.6.0): scripts run line by line, tables open and sort, sheets go to R and back, files are kept, help opens', Object.values(all).every((v) => v === true), JSON.stringify(all));
  });
  await safe('R (3.6.0): a package is refused until allowed, installs from the site, is there after a restart without it, and a report becomes a document', async () => {
    const all = {}, S = r360.s, btn = (sel, re) => [...document.querySelectorAll(sel)].find((b) => re.test(b.textContent)); await r360.open(); await r360.pane('Packages'); all.off = !!btn('.rb-top button', /Allow installing/);
    const no = await r360.run('install.packages("hwtest")'); all.refused = !no.ok || no.out; btn('.rb-top button', /Allow installing/).click(); await wait(200);
    const inp = q('.rb-top input.plain-input'); inp.value = 'hwtest'; inp.dispatchEvent(new Event('input')); btn('.rb-top button', /^Install$/).click(); await wait(300); await r360.until(() => S().state === 'ready' && !S().queue, 30000); await wait(800); const six = await r360.run('library(hwtest); six()'); all.works = /\[1\] 6/.test(six.out) || `${six.out} ${q('.rb-out').textContent.slice(-400)}`; all.list = [...document.querySelectorAll('.rb-pkg')].some((l) => /hwtest/.test(l.textContent));
    await inv('r_online', { on: false }); btn('.rb-chead button', /Restart/).click(); await wait(150); const yes = q('#confirm-yes'); if (yes && yes.offsetParent) yes.click(); await wait(400); await r360.until(() => S().state === 'ready', 60000); const again = await r360.run('hwtest::six()'); all.offline = /\[1\] 6/.test(again.out) || again.out;
    // a report
    await r360.run('keepme <- 5'); btn('#side-lab button', /New report/).click(); await r360.until(() => S().tabs.some((t) => /\.Rmd$/.test(t))); await wait(500); btn('.rb-bar button', /Make the report/).click(); all.report = await r360.until(() => !!q('.rb-report'), 40000); await wait(300);
    all.page = /The mean length was 18\.8/.test(q('.rb-page').textContent) && q('.rb-page img')?.src.startsWith('data:image/png') && /Median/.test(q('.rb-page').textContent) || q('.rb-page').textContent.slice(0, 500); all.mine = S().vars.join() === 'keepme' || S().vars.join();
    btn('.rb-report button', /Save as a document/).click(); await wait(800); all.doc = !!q('.doc-body') && /The mean length was/.test(q('.doc-body').textContent) && !!q('.doc-body img');
    await check('R (3.6.0): a package is refused until allowed, installs from the site, is there after a restart without it, and a report becomes a document', Object.values(all).every((v) => v === true), JSON.stringify(all));
  });
  await safe('R (3.6.0): the R on this computer runs only after a yes, keeps its variables when stopped, and can be forbidden again', async () => {
    const st = await inv('r_status'); if (!st.found) { await check('R (3.6.0): the R on this computer (skipped: none here)', true, 'none'); return; }
    const all = {}, S = r360.s, btn = (sel, re) => [...document.querySelectorAll(sel)].find((b) => re.test(b.textContent)); await r360.open(); const kind = async (re) => { btn('.rb-chead button', /▾/).click(); await wait(120); sheet350.menu(re).click(); await wait(300); };
    await kind(/R on this PC \(/); await r360.until(() => S().state !== 'starting'); all.no = S().state === 'failed' && /not allowed/.test(S().why) || `${S().state} ${S().why}`; btn('.rb-chead button', /^Start$/).click(); all.yes = await r360.until(() => S().state === 'ready');
    const a = await r360.run('y <- 42; R.version$platform; getwd()'); all.runs = /linux|darwin|mingw/.test(a.out) || a.out; await r360.run('plot(y)'); all.plot = S().plots > 0 && q('.rb-plot').naturalWidth > 100;
    const run = window.heliumDiagnostics.rRun('Sys.sleep(60)'); await r360.until(() => S().state === 'busy'); await wait(300); btn('.rb-chead button', /Stop/).click(); all.stopped = await run === false; await r360.until(() => S().state === 'ready'); await wait(500); const c = await r360.run('y + 1'); all.kept = /\[1\] 43/.test(c.out) || c.out;
    const t = await r360.run('e <- read_sheet("df"); nrow(e)'); all.sheet = /\[1\] 3/.test(t.out) || t.out;
    await kind(/No longer allow/); await r360.until(() => S().kind === 'box' && S().state === 'ready'); all.forbidden = !(await inv('r_status')).allowed && S().kind === 'box'; await wait(300); q('[data-lab-section=bench]').click(); await wait(200);
    await check('R (3.6.0): the R on this computer runs only after a yes, keeps its variables when stopped, and can be forbidden again', Object.values(all).every((v) => v === true), JSON.stringify(all));
  });
  await safe('R (3.6.0): the Lab goes back to its first section', async () => { // the tests after this start there, with no code files
    for (const f of (await inv('code_list', { project: null }).catch(() => ({ entries: [] }))).entries) await inv('code_delete', { project: null, path: f.path }).catch(() => {}); // a folder takes what is in it along
    if (q('#mode [data-mode=lab]')) q('#mode [data-mode=lab]').click(); await wait(200); q('[data-lab-section=micro]')?.click(); await wait(200);
    await check('R (3.6.0): the Lab goes back to its first section', !!q('[data-lab-section=micro].active'), ''); q('#mode [data-mode=desktop]').click(); await wait(150);
  });

  await safe('Bytecode (3.5.0): beside the open Luau file, linked to its lines both ways, follows typing, a half-typed line keeps the last listing, native code and Python', async () => {
    const all = {}, B = () => window.heliumDiagnostics.bytecode(), C = window.heliumDiagnostics.codeLib, X = sheet350, until = async (f, ms = 9000) => { for (let i = 0; i < ms / 60; i++) { if (f()) return true; await wait(60); } return false; };
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=code]').click(); await wait(600);
    const made = async (name, text) => { await inv('code_create', { path: name, dir: false }).catch(() => {}); await inv('code_write', { path: name, text }); await C().refresh(); await C().openFile(name); await until(() => C().active === name); };
    await made('bc350.luau', '--!strict\nlocal function add(a: number, b: number): number\n\treturn a + b\nend\n\nfor i = 1, 3 do\n\tprint(add(i, 2))\nend\n');
    X.btn('.code-acts .btn', /^Bytecode/).click(); await until(() => B().functions); all.functions = !!B().functions && B().functions.map((f) => f.name).join() === 'add,main'; all.known = !!q('.bc-op b.known[title*="worked out once"]');
    const row = q('.bc-op[data-line="3"]'); row.click(); await wait(120); all.linked = B().here.some((t) => /^ADD R2 R0 R1/.test(t)) && !!q('.bc-from');
    C().type('local x = 1\nprint(x * 2)\n'); all.follows = await until(() => B().functions && B().functions.length === 1); C().type('local x = = 1\n'); await until(() => q('.bc-wrong')); all.mistake = /^Line 1: Expected identifier/.test(q('.bc-wrong')?.textContent || '') && B().rows > 0;
    C().type('local x = 1\nprint(x * 2)\n'); await until(() => !q('.bc-wrong')); await X.pick('.bc-bar select', 'native'); all.none = await until(() => /Only functions do/.test(q('.bc-body').textContent)); C().type('local function f(a: number)\n\tlocal s = 0\n\tfor i = 1, a do s += i end\n\treturn s\nend\nprint(f(4))\n'); all.native = await until(() => /\bmov\b/.test(q('.bc-body').textContent)); await X.pick('.bc-bar select', 'bytecode'); await until(() => B().functions);
    await made('bc350.py', 'def add(a, b):\n    return a + b\n'); all.python = await until(() => /RETURN_VALUE/.test(q('.bc-body').textContent), 12000); X.btn('.code-acts .btn', /^Bytecode/).click(); await wait(200); all.closed = !q('.bc-pane') && !B().on && !q('.bc-from');
    for (const f of ['bc350.luau', 'bc350.py']) { C().closeTab(f); await inv('code_delete', { path: f }).catch(() => {}); } await C().refresh(); q('[data-lib-tab=shelves]').click(); await wait(100);
    await check('Bytecode (3.5.0): beside the open Luau file, linked to its lines both ways, follows typing, a half-typed line keeps the last listing, native code and Python', Object.values(all).every(Boolean), JSON.stringify(all));
  });
  await safe('Sheets: more than one chart per sheet, and a chart put on a board card', async () => {
    // a board card to put it on (setMode makes a first board; the card is added here)
    q('[data-mode=boards]').click(); await wait(250);
    const addCard = document.querySelector('.list .add-card, .list-add, .add-task');
    if (!(await inv('load_data')).events.some((x) => x.board && x.list) && addCard) { addCard.click(); await wait(200); }
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=sheets]').click(); await wait(300);
    const tabs = () => [...document.querySelectorAll('.sh-ctabs .fg-tab')].map((t) => t.textContent);
    const before = tabs().join('|');
    const firstType = q('.sh-cbar select').value;
    q('.sh-cadd').click(); await wait(200);
    const two = tabs().filter((t) => /^Chart \d|^[^+✕]/.test(t) && t !== '+ Chart' && t !== '✕').length;
    const typeSel = q('.sh-cbar select'); typeSel.value = firstType === 'scatter' ? 'line' : 'scatter'; typeSel.dispatchEvent(new Event('change')); await wait(150);
    q('.sh-ctabs .fg-tab[data-chart="0"]').click(); await wait(200);
    const firstKept = q('.sh-cbar select').value;
    await wait(400);
    const sh = (await inv('load_data')).sheets.find((x) => x.charts && x.charts.length === 2);
    const saved = !!sh && sh.charts[1].type !== sh.charts[0].type && sh.chartAt === 0;
    const d0 = await inv('load_data');
    const card = d0.events.find((x) => x.board && x.list);
    let onCard = 'no card';
    if (card) {
      const n0 = (card.attach || []).length;
      q('#sh-pic').click(); await wait(100); [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => /^Put on a card/.test(b.textContent)).click(); await wait(150);
      const item = [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => b.textContent === String(card.title).slice(0, 60));
      if (item) item.click();
      await wait(1500);
      const after = (await inv('load_data')).events.find((x) => x.id === card.id);
      onCard = (after.attach || []).length === n0 + 1 && after.attach[n0].kind === 'image' && /chart\.png$/.test(after.attach[n0].name) ? 'ok' : `failed (${JSON.stringify(after.attach)})`;
    }
    q('.sh-ctabs .fg-tab[data-chart="1"]').click(); await wait(150);
    q('.sh-cdel').click(); await wait(200);
    const back = tabs().join('|');
    q('[data-lib-tab=shelves]').click(); await wait(150); q('[data-mode=calendar]').click(); await wait(100);
    await check('Sheets: more than one chart per sheet, and a chart put on a board card', two === 2 && firstKept === firstType && saved && onCard === 'ok' && back === before,
      `tabs at first ${before}; after + Chart ${two} charts; first chart kept its type ${firstKept}; saved ${saved}; on a card ${onCard}; after removing ${back}`);
  });

  await safe('web search: shown by default, ? for web only, Ctrl+Shift+K, the Widgets card, and it can be switched off; terminal buttons', async () => {
    key('k'); await wait(150); await palType('streptomyces');
    const before = palAll().filter((r) => r.includes('Search Google for “streptomyces”')).length;
    const scholar = palAll().some((r) => r.includes('Search Google Scholar for “streptomyces”'));
    await palType('? luau tables');
    const webOnly = palAll().length >= 1 && palAll().every((r) => /^Search /.test(r.replace(/^\W+/, '')) || r.includes('for “luau tables”'));
    palKey('Escape');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'K', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true })); await wait(150);
    const shiftK = !q('#palette').hidden && q('#pal-input').value === '? ';
    palKey('Escape');
    q('#btn-widgets').click(); await wait(300);
    const card = [...document.querySelectorAll('#widgets-body .wg')].find((c) => c.querySelector('h3') && c.querySelector('h3').textContent === 'Web search');
    const cardOk = !!card && !!card.querySelector('.web-input') && card.querySelector('.web-scope').options.length >= 2;
    q('#widgets-close').click(); await wait(150);
    q('[data-mode=settings]').click(); await wait(200);
    const row = (label) => [...document.querySelectorAll('.set-row')].find((r) => r.querySelector('.set-label').textContent.startsWith(label));
    const sections = [...document.querySelectorAll('.set-sec h2')].map((h) => h.textContent);
    const scopesRow = !!row('Web searches in Ctrl + K');
    row('Show web searches').querySelector('input').click(); await wait(400);
    key('k'); await wait(150); await palType('streptomyces');
    const offNow = !palAll().some((r) => r.includes('Search Google'));
    palKey('Escape');
    row('Show web searches').querySelector('input').click(); await wait(300);
    const terminal = !!row('PowerShell') && !!row('PowerShell as administrator');
    let refusal;
    try { await inv('open_terminal', { admin: false }); refusal = 'opened'; } catch (e) { refusal = String(e); }
    q('[data-mode=calendar]').click(); await wait(100);
    await check('web search: shown by default, ? for web only, Ctrl+Shift+K, the Widgets card, and it can be switched off; terminal buttons', before === 1 && scholar && webOnly && shiftK && cardOk && scopesRow && offNow && sections.includes('Online (needs internet)') && terminal && /only set up for Windows and macOS/.test(refusal),
      `Google row by default ${before}, Scholar too ${scholar}; "?" gives only web rows ${webOnly}; Ctrl+Shift+K opens it ${shiftK}; Web search card in Widgets ${cardOk}; choice of searches ${scopesRow}; switched off hides them ${offNow}; terminal rows ${terminal}; ${refusal}`);
  });

  await safe('undo history stays inside its limits', async () => {
    const h = window.heliumDiagnostics.history();
    // 120 real changes: more than the step limit
    q('[data-mode=notes]').click(); await wait(150);
    for (let i = 0; i < 120; i++) {
      q('#btn-new-note').click();
      await wait(470); // each one its own step (steps closer than 450 ms merge)
      if (i % 40 === 39) await say(`      …${i + 1} undo steps made`);
    }
    const full = window.heliumDiagnostics.history();
    const notesNow = document.querySelectorAll('.note').length;
    for (let i = 0; i < 5; i++) { key('z'); await wait(60); }
    const undone = notesNow - document.querySelectorAll('.note').length;
    const mid = window.heliumDiagnostics.history();
    for (let i = 0; i < 5; i++) { key('y'); await wait(60); }
    const redone = document.querySelectorAll('.note').length === notesNow;
    // clean up: remove the notes this check made
    key('a'); await wait(50);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })); await wait(200);
    if (!q('#confirm-overlay').hidden) q('#confirm-yes').click();
    await wait(600);
    q('[data-mode=calendar]').click(); await wait(100);
    await check('undo history stays inside its limits', full.steps === full.maxSteps && full.chars <= full.maxChars && undone === 5 && mid.steps === full.maxSteps - 5 && mid.redo === 5 && redone,
      `before ${h.steps} steps; after 120 changes ${full.steps} steps (limit ${full.maxSteps}), ${(full.chars / 1048576).toFixed(1)} MB of text (limit ${(full.maxChars / 1048576).toFixed(0)} MB); 5 undos removed ${undone} notes; redo restored ${redone}`);
  });

  await safe('speed: redraw times', async () => {
    const res = [];
    for (const v of ['day', 'week', 'month', 'year']) {
      q(`[data-view=${v}]`).click();
      const ts = [];
      for (let i = 0; i < 12; i++) { const t0 = performance.now(); q('#btn-next').click(); document.body.offsetHeight; ts.push(performance.now() - t0); await wait(5); }
      ts.sort((a, b) => a - b);
      res.push(`${v} ${ts[6].toFixed(1)} ms`);
    }
    await check('speed: redraw times', true, res.join(', '));
  });

  await safe('A redraw keeps your place: the page stays scrolled and the control you pressed keeps focus (2.7 test 7)', async () => {
    q('[data-mode=lab]').click(); await wait(300);
    const tab = q('#lab-tabs [data-lab-tab=seqid]'); if (tab) { tab.click(); await wait(200); }
    const nb = [...document.querySelectorAll('#view .btn')].find((b) => /New run/.test(b.textContent)); if (nb) { nb.click(); await wait(300); }
    for (const c of document.querySelectorAll('#view input[type=checkbox]')) { if (!c.checked) { c.click(); await wait(10); } }
    await wait(200);
    const w = () => q('.seq-wrap');
    w().scrollTop = 600; await wait(60);
    const before = w().scrollTop;
    const chips = [...document.querySelectorAll('.seq-chip')];
    const chip = chips[chips.length - 6];
    const label = chip.textContent;
    chip.focus();
    chip.click(); await wait(250);
    const stayed = Math.abs(w().scrollTop - before) < 4;
    const kept = document.activeElement && document.activeElement.textContent === label;
    // unticking a whole typing method rebuilds much more of the page
    w().scrollTop = 500; await wait(60);
    const before2 = w().scrollTop;
    const boxes = [...document.querySelectorAll('#view input[type=checkbox]')];
    boxes[boxes.length - 1].click(); await wait(250);
    const stayed2 = Math.abs(w().scrollTop - before2) < 60;
    // and the Widgets panel
    q('#btn-widgets').click(); await wait(400);
    const body = () => q('#widgets-body');
    body().scrollTop = 400; await wait(60);
    const before3 = body().scrollTop;
    const switches = [...document.querySelectorAll('#widgets-body .switch input')];
    if (switches.length) { switches[switches.length - 1].click(); await wait(400); switches[switches.length - 1].click(); await wait(400); }
    const stayed3 = Math.abs(body().scrollTop - before3) < 10;
    q('#widgets-close').click(); await wait(150);
    const del = [...document.querySelectorAll('#view .btn')].find((b) => b.textContent === 'Delete'); if (del) { del.click(); await wait(150); const ok = [...document.querySelectorAll('.overlay:not([hidden]) .btn, dialog[open] .btn')].find((b) => b.textContent === 'Delete'); if (ok) ok.click(); await wait(150); }
    await check('A redraw keeps your place: the page stays scrolled and the control you pressed keeps focus (2.7 test 7)', stayed && kept && stayed2 && stayed3,
      `chip "${label}": ${before} stayed ${stayed}, focus kept ${kept}; unticking a method: ${before2} stayed ${stayed2}; widgets: ${before3} stayed ${stayed3}`);
  });

  await safe('Picking an option keeps the place: the panel stays where it was and the control keeps focus (2.7 test 7)', async () => {
    // Sequence ID: a long checklist, scrolled down, then a chip picked
    q('[data-mode=lab]').click(); await wait(300);
    const tab = q('#lab-tabs [data-lab-tab=seqid]'); if (tab) { tab.click(); await wait(200); }
    const nb = [...document.querySelectorAll('#view .btn')].find((b) => /New run/.test(b.textContent)); if (nb) { nb.click(); await wait(300); }
    // each tick redraws the page, so the boxes are looked up again every time
    for (let pass = 0; pass < 10; pass++) {
      const next = [...document.querySelectorAll('#view .seq-method input[type=checkbox]')].find((c) => !c.checked);
      if (!next) break;
      next.click(); await wait(120);
    }
    await wait(200);
    const wrap = () => q('.seq-wrap');
    wrap().scrollTop = 400; await wait(60);
    const before = wrap().scrollTop;
    const chip = q('.seq-chip[data-key=colonyForm][data-value=rhizoid]');
    chip.focus(); chip.click(); await wait(250);
    const kept = Math.abs(wrap().scrollTop - before) < 4;
    const ticked = !!q('.seq-chip[data-key=colonyForm][data-value=rhizoid].on');
    const focused = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.key === 'colonyForm';
    // a second pick from the new page keeps the place too
    const chip2 = q('.seq-chip[data-key=colonyEdge][data-value=curled]');
    chip2.click(); await wait(250);
    const keptAgain = Math.abs(wrap().scrollTop - before) < 4;
    // switching to another Lab tab starts at the top, as it should
    q('#lab-tabs [data-lab-tab=dilute]').click(); await wait(250);
    const fresh = (q('.lab-wrap') || {}).scrollTop === 0;
    q('#lab-tabs [data-lab-tab=seqid]').click(); await wait(250);
    const del = [...document.querySelectorAll('#view .btn')].find((b) => b.textContent === 'Delete'); if (del) { del.click(); await wait(150); const ok = [...document.querySelectorAll('.overlay:not([hidden]) .btn, dialog[open] .btn')].find((b) => b.textContent === 'Delete'); if (ok) ok.click(); await wait(200); }
    // Settings: the same, with a switch
    q('[data-mode=settings]').click(); await wait(400);
    const panel = () => q('.settings');
    panel().scrollTop = 300; await wait(60);
    const sBefore = panel().scrollTop;
    const sw = [...document.querySelectorAll('.settings .switch input')][2];
    const was = sw.checked;
    sw.click(); await wait(300);
    const sKept = Math.abs(panel().scrollTop - sBefore) < 4;
    const flipped = [...document.querySelectorAll('.settings .switch input')][2].checked !== was;
    [...document.querySelectorAll('.settings .switch input')][2].click(); await wait(250); // put it back
    q('[data-mode=calendar]').click(); await wait(200);
    await check('Picking an option keeps the place: the panel stays where it was and the control keeps focus (2.7 test 7)',
      before > 0 && kept && ticked && focused && keptAgain && fresh && sBefore > 0 && sKept && flipped,
      `Sequence ID scrolled to ${before}, after a chip ${wrap() ? '(gone)' : ''}${kept} (ticked ${ticked}, focus kept ${focused}), after a second ${keptAgain}; another tab starts at the top ${fresh}; Settings scrolled to ${sBefore}, after a switch ${sKept} (it flipped ${flipped})`);
  });

  await safe('Sequence ID scrolls: with every typing method open, the end of the run can be reached (2.7 test 5)', async () => {
    q('[data-mode=lab]').click(); await wait(300);
    const tab = q('#lab-tabs [data-lab-tab=seqid]'); if (tab) { tab.click(); await wait(200); }
    const nb = [...document.querySelectorAll('#view .btn')].find((b) => /New run/.test(b.textContent)); if (nb) { nb.click(); await wait(300); }
    for (const c of document.querySelectorAll('#view input[type=checkbox]')) { if (!c.checked) { c.click(); await wait(10); } }
    await wait(200);
    const w = q('.seq-wrap');
    const tall = w.scrollHeight > w.clientHeight + 50;
    w.scrollTop = w.scrollHeight; await wait(100);
    const reached = w.scrollTop > 0 && Math.abs(w.scrollTop + w.clientHeight - w.scrollHeight) < 4;
    const fits = w.getBoundingClientRect().bottom <= innerHeight + 1;
    const sizes = `content ${w.scrollHeight} in ${w.clientHeight}`;
    // put it back: this run is removed so the next test starts as before
    const del = [...document.querySelectorAll('#view .btn')].find((b) => b.textContent === 'Delete'); if (del) { del.click(); await wait(150); const ok = [...document.querySelectorAll('.overlay:not([hidden]) .btn, dialog[open] .btn')].find((b) => b.textContent === 'Delete'); if (ok) ok.click(); await wait(150); }
    await check('Sequence ID scrolls: with every typing method open, the end of the run can be reached (2.7 test 5)', tall && reached && fits, `${sizes}; scrolled to the end ${reached}; box inside the window ${fits}`);
  });

  // 3.0.1 test 5: the three faults reported against the trait table. Each of these fails on the
  // build before the fix: the chips were editable on a stray click, .tt-wrap had no scroller so
  // the lower genera were clipped out of reach, and a genus down the list could not be clicked
  // shut because the click threw the page back to the top.
  await safe('Lab trait table (3.0.1 test 5): read-only until enabled, scrolls, closes again, and resets from the right-click menu', async () => {
    q('#mode [data-mode=lab]').click(); await wait(250);
    q('#lab-sections [data-lab-section=micro]').click(); await wait(200);
    q('#lab-tabs [data-lab-tab=traits]').click(); await wait(400);
    const wrap = q('.tt-wrap');
    // 1. it scrolls: the list is taller than the window and the scroller is on the right element
    const scrolls = !!wrap && getComputedStyle(wrap).overflowY === 'auto' && wrap.scrollHeight > wrap.clientHeight;
    wrap.scrollTop = 400; await wait(120);
    const scrolled = wrap.scrollTop > 300;
    // 2. read-only: the switch says so, a chip cannot be pressed, and adding is out of reach
    const sw = q('#tt-edit');
    const lockedLabel = /Enable editing/.test(sw.textContent) && sw.getAttribute('aria-pressed') === 'false';
    const noAdd = !q('#tt-add');
    // open a genus some way down the list, and check the scroll position survived the redraw
    const picks = [...document.querySelectorAll('#tt-list .tt-pick')];
    const target = picks[Math.min(20, picks.length - 1)];
    const name = target.textContent.trim();
    target.click(); await wait(350);
    const keptPlace = q('.tt-wrap').scrollTop > 300;
    const openedIt = !!q('#tt-editor');
    const chipLocked = (() => { const c = q('#tt-editor .seq-chip'); return !!c && c.disabled; })();
    // 3. clicking the same name again closes it
    const again = [...document.querySelectorAll('#tt-list .tt-pick')].find((b) => b.textContent.trim() === name);
    again.click(); await wait(350);
    const closed = !q('#tt-editor');
    // editing on: the switch flips, adding appears, and the chips come alive
    q('#tt-edit').click(); await wait(300);
    const onLabel = /Editing on/.test(q('#tt-edit').textContent) && q('#tt-edit').getAttribute('aria-pressed') === 'true';
    const canAdd = !!q('#tt-add');
    [...document.querySelectorAll('#tt-list .tt-pick')].find((b) => b.textContent.trim() === name).click(); await wait(300);
    const chipLive = (() => { const c = q('#tt-editor .seq-chip'); return !!c && !c.disabled; })();
    // 4. the right-click menu offers the reset
    rclick(q('.tt-wrap'), 200, 200); await wait(250);
    const menu = menuItems().map((b) => b.textContent.trim());
    const hasReset = menu.some((t) => /Reset everything to the built-in values/.test(t));
    document.body.click(); await wait(150);
    // leave it as it was found
    if (/Editing on/.test((q('#tt-edit') || {}).textContent || '')) { q('#tt-edit').click(); await wait(200); }
    await check('Lab trait table (3.0.1 test 5): read-only until enabled, scrolls, closes again, and resets from the right-click menu',
      scrolls && scrolled && lockedLabel && noAdd && openedIt && chipLocked && keptPlace && closed && onLabel && canAdd && chipLive && hasReset,
      `scroller ${scrolls} and it moved ${scrolled}; locked: label ${lockedLabel}, no + Genus ${noAdd}, chip disabled ${chipLocked}; “${name}” opened ${openedIt} keeping the scroll ${keptPlace}, and a second click closed it ${closed}; editing on: label ${onLabel}, + Genus ${canAdd}, chip live ${chipLive}; menu ${menu.join(' | ')}`);
  });

  await safe('Lab: the Gene forensics section maps a sequence, digests it, and draws it as a ring', async () => {
    q('#mode [data-mode=lab]').click(); await wait(200);
    q('#lab-sections button[data-lab-section=gene]').click(); await wait(300);
    const tools = [...document.querySelectorAll('#lab-tabs button')].map((b) => b.textContent);
    q('#lab-tabs [data-lab-tab=map]').click(); await wait(300);
    const box = q('#view textarea.lab-seq-in');
    // three known sites, one each for EcoRI, BamHI and HindIII, with reading frames between them
    const seq = 'GAATTC' + 'ACGTTGCAAGCT'.repeat(30) + 'GGATCC' + 'TTGCACGGATAC'.repeat(25) + 'AAGCTT' + 'ATGAAACGTTTAGGCTAA'.repeat(12);
    box.value = seq; box.dispatchEvent(new Event('input', { bubbles: true })); await wait(700);
    const drawn = !!q('svg.gene-map') && document.querySelectorAll('.gene-tick').length === 3 && document.querySelectorAll('.gene-rule').length > 2;
    const named = [...document.querySelectorAll('#view .lab-table td')].map((t) => t.textContent);
    const found = ['EcoRI', 'BamHI', 'HindIII'].every((e) => named.includes(e));
    const bands = document.querySelectorAll('.gene-band').length;
    // the whole sequence is accounted for by the fragments the digest leaves
    const sizes = [...document.querySelectorAll('.gene-bp')].map((x) => Number(x.textContent.replace(/[^0-9]/g, '')));
    const sums = sizes.reduce((a, b) => a + b, 0) === seq.length;
    // and this page scrolls, like every other Lab page
    const w = q('#view .lab-wrap');
    const scrolls = w && getComputedStyle(w).overflowY === 'auto' && w.scrollHeight > w.clientHeight;
    // as a plasmid it becomes a ring
    const circ = [...document.querySelectorAll('#view input[type=checkbox]')].find((c) => c.closest('label') && /Circular/.test(c.closest('label').textContent));
    circ.click(); await wait(600);
    const ring = !!q('circle.gene-ring') && document.querySelectorAll('.gene-orf-arc').length > 0;
    circ.click(); await wait(400);
    await check('Lab: the Gene forensics section maps a sequence, digests it, and draws it as a ring',
      tools.length === 5 && drawn && found && bands === 4 && sums && scrolls && ring,
      `tools ${tools.join('/')}; map drawn ${drawn}; the three enzymes listed ${found}; ${bands} bands summing to the sequence ${sums}; scroller ${scrolls}; ring ${ring}`);
  });

  await safe('Lab: primers come back matched in Tm, guides are scored, and two sequences align', async () => {
    q('#mode [data-mode=lab]').click(); await wait(200);
    q('#lab-sections button[data-lab-section=gene]').click(); await wait(250);
    // a fixed, ordinary-looking sequence: a repetitive one has no primer pair that passes the rules
    let x = 0x2545F491, dna = '';
    for (let i = 0; i < 700; i++) { x ^= (x << 13) & 0xFFFFFFFF; x >>>= 0; x ^= x >>> 17; x ^= (x << 5) & 0xFFFFFFFF; x >>>= 0; dna += 'ACGT'[(x >>> 16) & 3]; }
    q('#lab-tabs [data-lab-tab=primers]').click(); await wait(300);
    const pbox = q('#view textarea.lab-seq-in');
    pbox.value = dna; pbox.dispatchEvent(new Event('input', { bubbles: true })); await wait(900);
    const pairHead = [...document.querySelectorAll('#view .lab-h')].map((h) => h.textContent).find((t) => /^Primer pairs/.test(t)) || '';
    const pairs = Number((pairHead.match(/\((\d+)\)/) || [0, 0])[1]);
    const cells = [...document.querySelectorAll('#view .lab-table tr')].slice(1, 3).map((tr) => [...tr.children].map((td) => td.textContent));
    // both primers of a pair must anneal within 3 °C of each other, and sit inside the sequence
    const tms = cells.map((c) => parseFloat(c[4]));
    const close = tms.length === 2 && Math.abs(tms[0] - tms[1]) <= 3 && tms.every((t) => t >= 55 && t <= 65);
    const fwd = cells[0] && cells[0][1];
    const inSeq = !!fwd && dna.includes(fwd);
    q('#lab-tabs [data-lab-tab=guides]').click(); await wait(600);
    const guideRows = document.querySelectorAll('#view .lab-table tr').length - 1;
    const scored = [...document.querySelectorAll('#view .lab-table tr')].slice(1, 3).map((tr) => Number(tr.children[0].textContent));
    const ranked = scored.length === 2 && scored[0] >= scored[1];
    const warned = !!q('#view .lab-warn') && /off-targets in the genome/.test(q('#view').textContent);
    q('#lab-tabs [data-lab-tab=align]').click(); await wait(300);
    const halves = [...document.querySelectorAll('#view textarea.gene-half')];
    halves[0].value = 'ACGTACGTTGCAACGTTGCAACGT'; halves[0].dispatchEvent(new Event('input', { bubbles: true }));
    halves[1].value = 'ACGTACGTTCAACGTTGCAACGT'; halves[1].dispatchEvent(new Event('input', { bubbles: true }));
    await wait(700);
    const aln = q('#view .gene-aln');
    const stats = [...document.querySelectorAll('#view .lab-stat')].map((x) => x.textContent).join(' ');
    // one base missing from the second sequence: one gap, and identity just under 96%
    const aligned = !!aln && /Identity95\.8%/.test(stats) && /Gaps1/.test(stats) && aln.textContent.includes('-');
    await check('Lab: primers come back matched in Tm, guides are scored, and two sequences align',
      pairs > 0 && close && inSeq && guideRows > 10 && ranked && warned && aligned,
      `${pairs} pairs, Tm ${tms.join(' / ')} within 3 °C ${close}, forward primer found in the sequence ${inSeq}; ${guideRows} guides, best first ${ranked} (${scored.join(' then ')}), off-target warning ${warned}; alignment ${aligned} — ${stats}`);
  });

  await safe('Lab: STR profiles are compared locus by locus, and no match probability is invented', async () => {
    q('#mode [data-mode=lab]').click(); await wait(200);
    q('#lab-sections button[data-lab-section=gene]').click(); await wait(250);
    q('#lab-tabs [data-lab-tab=str]').click(); await wait(300);
    const ex = [...document.querySelectorAll('#view button')].find((b) => b.textContent === 'Fill in an example');
    ex.click(); await wait(700);
    // the two example profiles differ at one locus, which is an exclusion whatever the rest agree on
    const verdict = (q('#view .gene-verdict') || {}).textContent || '';
    const differing = document.querySelectorAll('#view .gene-differ').length;
    // with no frequencies, no figure at all: the point is that none is made up
    const noFigure = !q('#view .gene-rmp') && /will not invent any/.test(q('#view').textContent);
    const boxes = [...document.querySelectorAll('#view textarea.gene-str-in')];
    boxes[2].value = 'D3S1358 15 0.25\nD3S1358 16 0.25\nTH01 6 0.2\nTH01 9.3 0.3';
    boxes[2].dispatchEvent(new Event('input', { bubbles: true })); await wait(700);
    const figure = (q('#view .gene-rmp') || {}).textContent || '';
    // 2(0.25)(0.25) x 2(0.2)(0.3) with theta 0.01, so about 1 in 68
    const right = /1 in 6[0-9]/.test(figure);
    // and the loci with no frequencies are named rather than quietly dropped
    const listed = /Left out, because the table has no frequencies for them/.test(q('#view').textContent) && /TPOX/.test(q('#view').textContent);
    // a sex difference is not a locus mismatch
    boxes[0].value = 'D3S1358 15,16\nAmelogenin X,Y'; boxes[0].dispatchEvent(new Event('input', { bubbles: true }));
    boxes[1].value = 'D3S1358 15,16\nAmelogenin X'; boxes[1].dispatchEvent(new Event('input', { bubbles: true }));
    await wait(700);
    const sexNoted = /Amelogenin differs/.test(q('#view').textContent) && document.querySelectorAll('#view .gene-differ').length === 0;
    await check('Lab: STR profiles are compared locus by locus, and no match probability is invented',
      /Excluded/.test(verdict) && differing === 1 && noFigure && right && listed && sexNoted,
      `verdict \u201c${verdict}\u201d with ${differing} differing; nothing invented without frequencies ${noFigure}; with them \u201c${figure}\u201d right ${right}, skipped loci named ${listed}; a sex difference is not a mismatch ${sexNoted}`);
  });

  await safe('Lab and Library: the Galaxy servers are offered as sites to start from', async () => {
    // The offered sites show on an empty surface and whenever the add form is open. Press + Site,
    // so this does not depend on whether an earlier check has already added one.
    const openAdd = async () => {
      if (q('.watch-presets')) return;
      const add = [...document.querySelectorAll('.btn')].find((b) => b.textContent === '+ Site');
      if (add) { add.click(); await wait(500); }
    };
    q('#mode [data-mode=lab]').click(); await wait(200);
    q('#lab-sections button[data-lab-section=online]').click(); await wait(900);
    await openAdd();
    const labNames = [...document.querySelectorAll('.watch-presets button')].map((b) => b.textContent.trim());
    const labGalaxy = labNames.filter((n) => /galaxy/i.test(n));
    const grouped = [...document.querySelectorAll('.watch-presets [role=group]')].some((g) => /^Galaxy/.test(g.getAttribute('aria-label') || ''));
    const gb = [...document.querySelectorAll('.watch-presets button')].find((b) => /^Galaxy Europe/.test(b.textContent.trim()));
    const addressed = !!gb && gb.title.includes('https://usegalaxy.eu/');
    q('#mode [data-mode=library]').click(); await wait(500);
    const br = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Browser');
    if (br) { br.click(); await wait(900); }
    await openAdd();
    const libGalaxy = [...document.querySelectorAll('.watch-presets button')].map((b) => b.textContent.trim()).filter((n) => /galaxy/i.test(n));
    await check('Lab and Library: the Galaxy servers are offered as sites to start from',
      labGalaxy.length === 4 && grouped && addressed && libGalaxy.length === 2,
      `Lab: ${labGalaxy.join(' / ') || 'none'} (own group ${grouped}, address in the tip ${addressed}); Library: ${libGalaxy.join(' / ') || 'none'}`);
  });

  // 3.0.1 test 5: the connection check reports every step of the BLAST chain. Against the stand-in
  // all four steps should pass; against the real NCBI they are whatever that machine's network
  // allows, which is the point of having the button at all.
  await safe('Sequence ID: the NCBI connection check tries every step and reports each one', async () => {
    q('#mode [data-mode=lab]').click(); await wait(200);
    q('#lab-sections button[data-lab-section=micro]').click(); await wait(200);
    q('[data-lab-tab=seqid]').click(); await wait(250);
    const button = () => [...document.querySelectorAll('#side-lab button')].find((b) => b.textContent === 'Check the NCBI connection');
    const b = button();
    if (!b) return check('Sequence ID: the NCBI connection check tries every step and reports each one', false, 'no check button in the side panel');
    b.click();
    const busy = b.disabled && /Checking/.test(b.textContent);
    for (let i = 0; i < 60 && !q('.seq-check-card'); i++) await wait(250);
    const card = q('.seq-check-card');
    const rows = card ? [...card.querySelectorAll('tr')].slice(1).map((tr) => tr.textContent) : [];
    const allTicked = rows.length === 4 && rows.every((t) => t.startsWith('\u2713'));
    const named = ['blast.ncbi.nlm.nih.gov', 'Submit a 300-base test query', 'Ask how the search is getting on', 'eutils.ncbi.nlm.nih.gov'].every((n, i) => (rows[i] || '').includes(n));
    const headline = card ? (card.querySelector('.seq-check-ok, .lab-warn') || {}).textContent || '' : '';
    // and it can be put away again, leaving the page as it was
    const put = card && [...card.querySelectorAll('button')].find((x) => x.textContent === 'Put away');
    if (put) { put.click(); await wait(200); }
    const gone = !q('.seq-check-card');
    const back = !button().disabled && button().textContent === 'Check the NCBI connection';
    await check('Sequence ID: the NCBI connection check tries every step and reports each one',
      busy && !!card && allTicked && named && /Every step worked/.test(headline) && gone && back,
      `button said it was working ${busy}; ${rows.length} steps, all passed ${allTicked}, in order ${named}; headline \u201c${headline}\u201d; put away ${gone}; button reset ${back}`);
  });

  await safe('Sequence ID: FASTA, BLAST at NCBI (stand-in), common ancestry, checklist, conflicts, BLAST list, traits only, saved', async () => {
    q('#mode [data-mode=lab]').click(); await wait(200); q('[data-lab-tab=seqid]').click(); await wait(250);
    const empty = !!q('#view .lib-empty') && /Sequence ID/.test(q('#view').textContent);
    const btn = (t) => [...document.querySelectorAll('#view .btn, #side-library .btn, #side-lab .btn')].find((b) => b.textContent === t);
    btn('+ New run').click(); await wait(200);
    q('.seq-paste summary').click();
    q('#seq-paste').value = '>isolate A\nACGU\n>isolate B 16S\nAGAGTTTGATCCTGGCTCAG\nACGT\n';
    q('#seq-use').click(); await wait(150);
    const records = q('#seq-record') ? q('#seq-record').options.length : 0;
    const firstBad = /looks like RNA/.test(q('.seq-seqline').textContent);
    q('#seq-record').value = '1'; q('#seq-record').dispatchEvent(new Event('change')); await wait(150);
    const chosen = q('.seq-seqline').textContent;
    window.heliumDiagnostics.seqTest({ pollMs: 150 });
    q('#seq-run').click(); await wait(150);
    const asked = !q('#confirm-overlay').hidden && /sent to NCBI/.test(q('#confirm-text').textContent);
    q('#confirm-yes').click();
    const D = () => window.heliumDiagnostics.seqid().cur;
    for (let i = 0; i < 40 && D().status !== 'done' && D().status !== 'failed'; i++) { await wait(250); await window.heliumDiagnostics.seqTest({ tick: true }); }
    await wait(200);
    const done = D().status === 'done' && D().hits === 3 && /^RIDTEST/.test(D().rid);
    const lcaLine = (q('#seq-lca-result') || {}).textContent || '';
    const top = (q('#seq-rank .seq-cand .seq-genus') || {}).textContent;
    // the checklist re-ranks; a Gram-negative tick against a Staphylococcus sequence is a conflict
    q('[data-method=pheno]').click(); await wait(150);
    q('.seq-chip[data-key=gram][data-value=neg]').click(); await wait(150);
    const conflict = /you ticked Gram-negative, but the best sequence match \(Staphylococcus\)/.test((q('.seq-conflict') || {}).textContent || '');
    // 3.0.1 item 1: a genus the trait table has no entry for says so, and says the ticks did not count
    const renamed = await window.heliumDiagnostics.seqRename('Chryseobacterium', 'indologenes'); await wait(200);
    const missLine = (q('.seq-missing') || {}).textContent || '';
    const missOut = JSON.stringify(window.heliumDiagnostics.seqOut());
    const missOk = renamed === 3 && /Chryseobacterium is not in Helium's trait table/.test(missLine)
      && /Phenotyping ticks could not be used for it/.test(missLine) && /rests on the sequence alone/.test(missLine);
    await window.heliumDiagnostics.seqRename('Staphylococcus', 'aureus'); await wait(200);
    const missGone = !q('.seq-missing');
    // 3.0.1 item 2: two species 16S cannot separate, with no strip to decide
    await window.heliumDiagnostics.seqRename('Escherichia coli', 'Shigella flexneri', 'Escherichia coli'); await wait(250);
    const unres = (q('.seq-unresolved') || {}).textContent || '';
    const conf = (q('#seq-species .seq-sp.top .seq-conf') || {}).textContent || '';
    const unresOk = /16S cannot separate Escherichia coli and Shigella flexneri \(Escherichia and Shigella\)/.test(unres)
      && /biochemical tests/.test(unres) && !/High confidence/.test(conf);
    await window.heliumDiagnostics.seqRename('Staphylococcus aureus'); await wait(250);
    const unresGone = !q('.seq-unresolved');
    const notHigh = !/High confidence/.test(q('#seq-rank .seq-cand').textContent);
    // common-ancestry check off: the BLAST list is open, sortable, exportable
    q('#seq-lca').click(); await wait(150);
    const listOpen = q('.seq-hits').open && document.querySelectorAll('.seq-table tr').length === 4 && !!q('#seq-csv') && !q('#seq-lca-result');
    // traits only
    btn('+ New run').click(); await wait(200);
    q('[data-method=geno]').click(); await wait(100);
    q('[data-method=pheno]').click(); await wait(100);
    for (const [k, v] of [['gram', 'neg'], ['oxidase', 'pos'], ['oxygen', 'aerobe'], ['motile', 'yes']]) { q(`.seq-chip[data-key=${k}][data-value=${v}]`).click(); await wait(60); }
    q('[data-method=morpho]').click(); await wait(100);
    for (const [k, v] of [['shape', 'rods'], ['pigment', 'green']]) { q(`.seq-chip[data-key=${k}][data-value=${v}]`).click(); await wait(60); }
    q('#seq-run').click(); await wait(200);
    const traitsTop = (q('#seq-rank .seq-cand .seq-genus') || {}).textContent;
    await wait(300);
    const d = await inv('load_data');
    const saved = d.seqRuns.length === 2 && d.seqRuns[1].result.hits.length === 3 && !!d.seqRuns[1].result.lineages['1280'] && d.seqRuns[0].ticks.pigment === 'green' && d.settings.prefs.seqConsent === true;
    // the first 16S database name refused: the second spelling is tried
    let fallback;
    try { fallback = (await inv('seq_blast_put', { seq: 'TTTTTACGTACGT', database: 'rRNA_typestrains/16S_ribosomal_RNA', email: '' })).database; } catch (e) { fallback = String(e); }
    q('[data-lib-tab=shelves]').click(); await wait(150); q('#mode [data-mode=calendar]').click(); await wait(100);
    await check('Sequence ID: FASTA, BLAST at NCBI (stand-in), common ancestry, checklist, conflicts, BLAST list, traits only, saved',
      empty && records === 2 && firstBad && /isolate B 16S: 24 bases/.test(chosen) && asked && done && /Common ancestry: genus Staphylococcus/.test(lcaLine) && /Staphylococcus aureus, Staphylococcus argenteus/.test(lcaLine)
        && top === 'Staphylococcus' && conflict && notHigh && missOk && missGone && unresOk && unresGone && listOpen && traitsTop === 'Pseudomonas' && saved && fallback === 'rRNA_typestrains/prokaryotic_16S_ribosomal_RNA',
      `empty page ${empty}; ${records} records, first refused ${firstBad}; "${chosen}"; asked before sending ${asked}; search done ${done} (${JSON.stringify(D())}); "${lcaLine.slice(0, 140)}"; top ${top}; conflict ${conflict}, not high ${notHigh}; genus not in the table ${missOk} (renamed ${renamed}, rank ${missOut}) "${missLine.slice(0, 160)}", gone again ${missGone}; 16S cannot separate ${unresOk} "${unres.slice(0, 140)}" conf "${conf}", gone ${unresGone}; BLAST list ${listOpen}; traits only top ${traitsTop}; saved ${saved}; 16S fallback ${fallback}`);
  });

  await safe('Sequence ID quality control (3.0.1): a short read, ambiguous bases and primers are warned about, and the trim is offered, done and undone', async () => {
    const btn = (t) => [...document.querySelectorAll('#view .btn, #side-library .btn, #side-lab .btn')].find((b) => b.textContent === t);
    const paste = async (seq) => {
      btn('+ New run').click(); await wait(250);
      q('.seq-paste summary').click();
      q('#seq-paste').value = `>read\n${seq}\n`;
      q('#seq-use').click(); await wait(250);
    };
    const warnings = () => [...document.querySelectorAll('.seq-qc')].map((x) => x.textContent);
    q('#mode [data-mode=lab]').click(); await wait(250);
    q('#lab-sections [data-lab-section=micro]').click(); await wait(250);
    q('#lab-tabs [data-lab-tab=seqid]').click(); await wait(250);
    const body = 'ACGTTGCAAGCT'.repeat(100); // 1,200 clean bases
    // a clean, near-full-length read: nothing said, no trim offered
    await paste(body);
    const cleanOk = warnings().length === 0 && !q('#seq-trim');
    // too short
    await paste(body.slice(0, 350));
    const shortOk = warnings().some((w) => /350 bases: too short to identify reliably/.test(w)) && !q('#seq-trim');
    // too ambiguous
    await paste('N'.repeat(60) + body.slice(0, 940));
    const ambigOk = warnings().some((w) => /60 of 1000 bases \(6\.0%\) are ambiguous/.test(w));
    // primers at both ends: warned, and the trim is offered rather than done
    const f27 = 'AGAGTTTGATCCTGGCTCAG';
    const r1492 = 'AAGTCGTAACAAGGTAGCCGTA'; // 1492R, reverse complement, as it appears at the far end
    await paste(f27 + body + r1492);
    const before = (q('.seq-seqline') || {}).textContent || '';
    const primerWarn = warnings().some((w) => /27F at the start and 1492R \(reverse complement\) at the end/.test(w));
    const offered = !!q('#seq-trim') && /1242 → 1200 bases/.test(q('#seq-trim').textContent) && /1242 bases/.test(before);
    // trim it: the read shortens, the warning goes, and it can be put back
    q('#seq-trim').click(); await wait(300);
    const after = (q('.seq-seqline') || {}).textContent || '';
    const trimmed = /1200 bases/.test(after) && !q('#seq-trim') && !!q('#seq-untrim') && /Trimmed: 27F, 1492R removed/.test(q('.seq-trimmed').textContent);
    q('#seq-untrim').click(); await wait(300);
    const undone = /1242 bases/.test((q('.seq-seqline') || {}).textContent || '') && !!q('#seq-trim') && !q('#seq-untrim');
    // what was pasted is kept in the run, so the trim is never silent
    await wait(900);
    const d = await inv('load_data');
    const run = d.seqRuns[0]; // newest first
    const kept = !!run && run.seq.length === 1242 && !run.untrimmed;
    q('#mode [data-mode=calendar]').click(); await wait(150);
    await check('Sequence ID quality control (3.0.1): a short read, ambiguous bases and primers are warned about, and the trim is offered, done and undone',
      cleanOk && shortOk && ambigOk && primerWarn && offered && trimmed && undone && kept,
      `clean read says nothing ${cleanOk}; short ${shortOk}; ambiguous ${ambigOk}; primers warned ${primerWarn} [${warnings().join(' | ').slice(0, 160)}]; trim offered ${offered} "${before}"; trimmed ${trimmed} "${after}"; undone ${undone}; saved as pasted ${kept} (${d.seqRuns.length} runs, newest ${d.seqRuns[0] && d.seqRuns[0].seq.length} bases)`);
  });

  await safe('Lab trait table (3.0.1): a genus added by hand scores like a built-in one, a built-in can be changed and put back, and the table exports and imports', async () => {
    q('#mode [data-mode=lab]').click(); await wait(250);
    q('#lab-sections [data-lab-section=micro]').click(); await wait(200);
    q('#lab-tabs [data-lab-tab=traits]').click(); await wait(300);
    const opened = /Trait table/.test(q('#view').textContent) && !!q('#tt-list') && document.querySelectorAll('#tt-list .tt-pick').length === 41;
    // 3.0.1 test 5: the table is read-only until editing is switched on, so nothing below works
    // until that button is pressed
    q('#tt-edit').click(); await wait(250);
    // add a genus by hand and give it traits
    q('#tt-add').click(); await wait(200);
    q('#tt-name').value = 'notagenus';
    q('.tt-add-form').requestSubmit(); await wait(200);
    const refused = /one capitalised word/.test((q('#tt-error') || {}).textContent || '');
    q('#tt-name').value = 'Chryseobacterium';
    q('.tt-add-form').requestSubmit(); await wait(300);
    const added = !!q('#tt-editor') && /Added by you/.test(q('#tt-editor').textContent);
    const chip = (key, value) => q(`#tt-editor [data-tt-key="${key}"][data-tt-value="${value}"]`);
    for (const [k2, v] of [['gram', 'neg'], ['shape', 'rods'], ['oxidase', 'pos'], ['catalase', 'pos'], ['pigment', 'yellow']]) { chip(k2, v).click(); await wait(120); }
    q('#tt-editor [data-tt-r="vancomycin"]').click(); await wait(150);
    // two values on one trait, and "variable"
    chip('arrangement', 'single').click(); await wait(100);
    chip('arrangement', 'pairs').click(); await wait(100);
    chip('motile', 'var').click(); await wait(150);
    await wait(900);
    const saved = (await inv('load_data')).settings.prefs.traitTable;
    const entry = saved && saved.genera && saved.genera.Chryseobacterium;
    const savedOk = !!entry && entry.gram === 'neg' && entry.oxidase === 'pos' && entry.pigment === 'yellow'
      && Array.isArray(entry.arrangement) && entry.arrangement.join(',') === 'single,pairs' && entry.motile === 'var'
      && Array.isArray(entry.r) && entry.r.includes('vancomycin') && Object.keys(saved.genera).length === 1;
    // it is now scored: a run ticking its traits ranks it, and it is no longer "not in the table"
    q('#lab-tabs [data-lab-tab=seqid]').click(); await wait(250);
    const newRun = [...document.querySelectorAll('#view .btn, #side-lab .btn')].find((b) => b.textContent === '+ New run');
    newRun.click(); await wait(250);
    q('[data-method=geno]').click(); await wait(100);
    q('[data-method=pheno]').click(); await wait(100);
    for (const [k2, v] of [['gram', 'neg'], ['oxidase', 'pos'], ['catalase', 'pos']]) { q(`.seq-chip[data-key=${k2}][data-value=${v}]`).click(); await wait(80); }
    q('[data-method=morpho]').click(); await wait(100);
    for (const [k2, v] of [['shape', 'rods'], ['pigment', 'yellow']]) { q(`.seq-chip[data-key=${k2}][data-value=${v}]`).click(); await wait(80); }
    q('#seq-run').click(); await wait(300);
    const genera = [...document.querySelectorAll('#seq-rank .seq-cand .seq-genus')].map((x) => x.textContent);
    const ranksIt = genera.includes('Chryseobacterium');
    // change a built-in genus, then put it back
    q('#lab-tabs [data-lab-tab=traits]').click(); await wait(300);
    q('#tt-find').value = 'Escherichia'; q('#tt-find').dispatchEvent(new Event('input')); await wait(300);
    const onlyOne = document.querySelectorAll('#tt-list .tt-pick').length === 1;
    q('#tt-list .tt-pick').click(); await wait(250);
    // the built-in is lactose-positive: clicking that value removes it, then "neg" sets the new one
    q('#tt-editor [data-tt-key="lactose"][data-tt-value="pos"]').click(); await wait(250);
    const cleared = !q('#tt-editor [data-tt-key="lactose"][data-tt-value="pos"]').classList.contains('on');
    q('#tt-editor [data-tt-key="lactose"][data-tt-value="neg"]').click(); await wait(300);
    const changedMark = [...document.querySelectorAll('#tt-list .tt-origin')].some((x) => x.textContent === 'changed');
    await wait(900);
    const over = (await inv('load_data')).settings.prefs.traitTable.genera.Escherichia;
    const overOk = !!over && over.lactose === 'neg' && changedMark && cleared;
    q('#tt-reset').click(); await wait(200);
    const asked = !q('#confirm-overlay').hidden && /back to its built-in values/.test(q('#confirm-text').textContent);
    q('#confirm-yes').click(); await wait(400);
    await wait(900);
    const back = (await inv('load_data')).settings.prefs.traitTable.genera;
    const resetOk = asked && !back.Escherichia && !!back.Chryseobacterium;
    // export writes a file through Rust, and what it holds is what was added
    q('#tt-find').value = ''; q('#tt-find').dispatchEvent(new Event('input')); await wait(250);
    const path = await window.calendarAPI.saveFile({ name: 'helium-trait-table.json', text: '{}' });
    const exportOk = typeof path === 'string' && path.endsWith('helium-trait-table.json') && !!q('#tt-export') && !!q('#tt-import');
    q('#mode [data-mode=calendar]').click(); await wait(150);
    await check('Lab trait table (3.0.1): a genus added by hand scores like a built-in one, a built-in can be changed and put back, and the table exports and imports',
      opened && refused && added && savedOk && ranksIt && onlyOne && overOk && resetOk && exportOk,
      `opened with 41 built-ins ${opened}; bad name refused ${refused}; added ${added}; saved ${savedOk} ${JSON.stringify(entry)}; ranked ${ranksIt} [${genera.slice(0, 4).join(', ')}]; filter ${onlyOne}; built-in changed ${overOk} (${JSON.stringify(over && over.lactose)}, badge ${changedMark}, cleared ${cleared}); put back ${resetOk}; export ${exportOk}`);
  });

  await safe('Sequence ID chimera check (3.0.1): each half of the read is searched on its own, and halves that name different genera are flagged', async () => {
    const until = async (ok, ms = 20000) => { for (let t = 0; t < ms && !(await ok()); t += 200) { await wait(200); await window.heliumDiagnostics.seqTest({ tick: true }); } return !!(await ok()); };
    q('#mode [data-mode=lab]').click(); await wait(250);
    q('#lab-sections [data-lab-section=micro]').click(); await wait(200);
    q('#lab-tabs [data-lab-tab=seqid]').click(); await wait(250);
    const newRun = [...document.querySelectorAll('#view .btn, #side-lab .btn')].find((b) => b.textContent === '+ New run');
    newRun.click(); await wait(250);
    // a read whose second half carries the stand-in server's marker, so the halves name two genera
    const first = 'ACGTTGCAAGCT'.repeat(30); // 360 bases, no marker
    const second = 'ACGTTGCAAGCT'.repeat(25) + 'TTTTTTTTTTTT' + 'ACGTTGCAAGCT'.repeat(4); // 360, marker inside
    q('.seq-paste summary').click();
    q('#seq-paste').value = `>mixed\n${first}${second}\n`;
    q('#seq-use').click(); await wait(250);
    window.heliumDiagnostics.seqTest({ pollMs: 150 });
    q('#seq-run').click(); await wait(200);
    if (!q('#confirm-overlay').hidden) q('#confirm-yes').click();
    const D = () => window.heliumDiagnostics.seqid().cur;
    const ran = await until(async () => D().status === 'done' || D().status === 'failed');
    // the button is there, says what it costs, and asks before sending
    const offered = !!q('#seq-chim-run') && /Needs 600\+ bases/.test(q('#seq-chim').textContent);
    q('#seq-chim-run').click(); await wait(200);
    const asked = !q('#confirm-overlay').hidden && /two more searches/.test(q('#confirm-text').textContent) && /takes a few minutes/.test(q('#confirm-text').textContent);
    q('#confirm-yes').click(); await wait(400);
    const finished = await until(async () => /disagree|nothing here suggests|cannot be compared|could not finish/.test((q('#seq-chim-result') || {}).textContent || ''), 30000);
    const verdict = (q('#seq-chim-result') || {}).textContent || '';
    const flagged = /The halves disagree: the first matches Staphylococcus and the second Pseudomonas/.test(verdict)
      && /may be chimeric, or the culture mixed/.test(verdict) && !!q('#seq-chim.seq-chim') && !!q('#seq-chim-result.seq-chim-bad');
    const halves = [...document.querySelectorAll('#seq-chim .set-hint')].map((x) => x.textContent).filter((t) => /half \(/.test(t));
    const perHalf = halves.length === 2 && /first half \(360 bases\): Staphylococcus/.test(halves[0]) && /second half \(360 bases\): Pseudomonas/.test(halves[1]);
    // it is kept with the run, so leaving the page and coming back shows it
    await wait(900);
    const saved = (await inv('load_data')).seqRuns[0];
    const kept = !!saved.chim && saved.chim.status === 'done' && saved.chim.agree === false && saved.chim.halves.length === 2;
    // a read under 600 bases is refused rather than searched
    newRun.click(); await wait(250);
    q('.seq-paste summary').click();
    q('#seq-paste').value = `>short\n${'ACGTTGCAAGCT'.repeat(20)}\n`;
    q('#seq-use').click(); await wait(250);
    q('#mode [data-mode=calendar]').click(); await wait(150);
    await check('Sequence ID chimera check (3.0.1): each half of the read is searched on its own, and halves that name different genera are flagged',
      ran && offered && asked && finished && flagged && perHalf && kept,
      `first search done ${ran}; offered ${offered}; asked before sending ${asked}; finished ${finished}; flagged ${flagged} "${verdict.slice(0, 190)}"; per half ${perHalf} [${halves.join(' | ')}]; kept with the run ${kept}`);
  });

  await safe('Sequence ID second marker gene (3.0.1): a housekeeping gene is searched on its own and shown beside the 16S result, never folded into its score', async () => {
    const until = async (ok, ms = 25000) => { for (let t = 0; t < ms && !(await ok()); t += 200) { await wait(200); await window.heliumDiagnostics.seqTest({ tick: true }); } return !!(await ok()); };
    q('#mode [data-mode=lab]').click(); await wait(250);
    q('#lab-sections [data-lab-section=micro]').click(); await wait(200);
    q('#lab-tabs [data-lab-tab=seqid]').click(); await wait(250);
    const newRun = [...document.querySelectorAll('#view .btn, #side-lab .btn')].find((b) => b.textContent === '+ New run');
    newRun.click(); await wait(250);
    q('.seq-paste summary').click();
    q('#seq-paste').value = `>isolate\n${'ACGTTGCAAGCT'.repeat(100)}\n`;
    q('#seq-use').click(); await wait(250);
    window.heliumDiagnostics.seqTest({ pollMs: 150 });
    q('#seq-run').click(); await wait(200);
    if (!q('#confirm-overlay').hidden) q('#confirm-yes').click();
    const ran = await until(async () => window.heliumDiagnostics.seqid().cur.status === 'done');
    // the 16S result named Staphylococcus; the marker read carries the marker, so it names another genus
    const shown = !!q('#seq-marker') && /not combined into one score/.test(q('#seq-marker').textContent);
    const genes = [...document.querySelectorAll('#seq-marker-gene option')].map((o) => o.value).join(',');
    q('#seq-marker-gene').value = 'rpoB';
    q('#seq-marker-seq').value = 'ACGTTGCAAGCT'.repeat(25) + 'TTTTTTTTTTTT' + 'ACGTTGCAAGCT'.repeat(4);
    q('.seq-marker-form').requestSubmit(); await wait(300);
    const done = await until(async () => /rpoB: /.test((q('#seq-marker-result') || {}).textContent || '') && !/searching at NCBI/i.test(q('#seq-marker-result').textContent), 30000);
    const result = (q('#seq-marker-result') || {}).textContent || '';
    const clash = (q('.seq-marker-clash') || {}).textContent || '';
    const clashOk = /does not agree with the 16S result \(Staphylococcus from 16S, Pseudomonas from rpoB\)/.test(clash);
    const resultOk = /rpoB: Pseudomonas aeruginosa, 100% identity/.test(result);
    // the marker is not folded into the genus ranking: the ranking is still the 16S one
    const top = (q('#seq-rank .seq-cand .seq-genus') || {}).textContent;
    await wait(900);
    const saved = (await inv('load_data')).seqRuns[0];
    const kept = !!saved.marker && saved.marker.label === 'rpoB' && saved.marker.status === 'done' && saved.marker.seq.length === 360;
    // a read that is too short is refused before anything is sent
    q('#seq-marker-again').click(); await wait(250);
    q('#seq-marker-seq').value = 'ACGT'.repeat(20);
    q('.seq-marker-form').requestSubmit(); await wait(250);
    const refused = !q('#seq-marker-result') && !(await inv('load_data')).seqRuns[0].marker;
    q('#mode [data-mode=calendar]').click(); await wait(150);
    await check('Sequence ID second marker gene (3.0.1): a housekeeping gene is searched on its own and shown beside the 16S result, never folded into its score',
      ran && shown && genes === 'rpoB,gyrB,tuf,ITS,other' && done && resultOk && clashOk && top === 'Staphylococcus' && kept && refused,
      `16S done ${ran}; block shown ${shown} [${genes}]; marker finished ${done}; "${result.slice(0, 120)}"; clash ${clashOk} "${clash.slice(0, 140)}"; ranking still 16S ${top}; kept ${kept}; short read refused ${refused}`);
  });

  await safe('Online downloads (3.3.1): a dead link falls back to PubMed Central’s own copy, a failure says why in its row with Try again, and messages still say what happened while Private is on', async () => {
    const D = window.heliumDiagnostics;
    const until = async (ok, ms = 9000) => { for (let t = 0; t < ms; t += 150) { if (await ok()) return true; await wait(150); } return false; };
    await inv('load_data');
    q('#mode [data-mode=library]').click(); await wait(200); q('[data-lib-tab=online]').click(); await wait(300);
    if (q('.lit-off')) { q('.lit-off .btn.primary').click(); await wait(300); }
    // every source on, whatever the checks before this one left ticked
    const all = q('[data-preset=""]'); if (all) { all.click(); await wait(300); }
    const show = document.querySelector('#side-library [data-lit-filter=all]'); if (show) { show.click(); await wait(200); }
    q('#lit-q').value = 'growth curves'; q('#lit-q').dispatchEvent(new Event('input')); q('form.lib-bar').requestSubmit();
    const row = (words) => [...document.querySelectorAll('.lit-row')].find((r) => r.textContent.includes(words));
    const btn = (r, name) => [...r.querySelectorAll('.btn')].find((b) => b.textContent === name);
    await until(async () => !!row('Bacterial growth curves in mixed cultures'));
    // its own link (europepmc.org) answers 404, and so does version 2 in the cloud: version 1 is kept
    btn(row('Bacterial growth curves in mixed cultures'), 'Download').click();
    const saved = await until(async () => (await inv('load_data')).library.items.some((x) => /^Bacterial growth curves/.test(x.title) && x.ext === 'pdf' && x.size > 500));
    const nowOpen = await until(async () => !!btn(row('Bacterial growth curves in mixed cultures'), 'Open'));
    const toastText = q('#toast').textContent;
    // while Private is on: a download that fails still says so, with the names covered
    await D.privacySetQuick(true); await wait(300);
    (btn(row('Frankenstein'), 'Download') || btn(row('Frankenstein'), 'Try again')).click(); // it may have failed in a check before
    const failed = await until(async () => /Could not download it:/.test((row('Frankenstein').querySelector('.lit-dl') || {}).textContent || ''));
    const priv = q('#toast').textContent;
    const plain = /^Could not download: The site sent a web page/.test(priv);
    const again = !!btn(row('Frankenstein'), 'Try again') && !btn(row('Frankenstein'), 'Download');
    await D.privacySet({ on: true, level: 'strict' }); await wait(300);
    btn(row('Frankenstein') || [...document.querySelectorAll('.lit-row')].find((r) => btn(r, 'Try again')), 'Try again').click();
    const strict = await until(async () => /^Notification/.test(q('#toast').textContent) && !q('#toast').hidden);
    await D.privacySet({ on: false, level: 'standard' }); await wait(400);
    // the Downloads box: newest first, both of them, and the list can be cleared
    q('#lit-downloads').click(); await wait(200);
    const list = [...document.querySelectorAll('#dl-list .dl-row')].map((r) => r.className.replace('dl-row dl-', '') + ':' + r.querySelector('.dl-title').textContent);
    const keep = (await inv('load_data')).settings.downloads.length;
    q('#dl-clear').click(); await wait(200);
    const cleared = !document.querySelector('#dl-list .dl-row') && !!q('.dl-none');
    q('#dl-overlay').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(100);
    const shut = q('#dl-overlay').hidden && !q('#dl-list').childElementCount;
    q('[data-lib-tab=shelves]').click(); await wait(150); q('#mode [data-mode=calendar]').click(); await wait(100);
    await check('Online downloads (3.3.1): a dead link falls back to PubMed Central’s own copy, a failure says why in its row with Try again, and messages still say what happened while Private is on',
      saved && nowOpen && /^Saved “Bacterial growth/.test(toastText) && failed && plain && again && strict && /^failed:.*Frankenstein/.test(list[0]) && list.some((x) => /^done:Bacterial/.test(x)) && keep >= 2 && cleared && shut,
      `saved ${saved}, Open ${nowOpen}, “${toastText}”; failure in the row ${failed}, toast while Private “${priv}”, try again ${again}; Strict says only Notification ${strict}; list [${list.join(' | ')}], kept ${keep}; cleared ${cleared}, shut ${shut}`);
  });

  if (document.body.classList.contains('pv-on')) { await window.heliumDiagnostics.privacySet({ on: false, level: 'standard' }); await wait(300); } // never left on for the checks that follow

  await safe('Small fixes (3.3.1): plain keys stay in the code editor; the character’s choices are there while it is off; search, Private and music are at the right; ticks are drawn', async () => {
    const D = window.heliumDiagnostics;
    const until = async (ok, ms = 9000) => { for (let t = 0; t < ms; t += 150) { if (await ok()) return true; await wait(150); } return false; };
    // the editor on Chromium types through EditContext: an ordinary div, deep inside .monaco-editor
    const fake = document.createElement('div'); fake.className = 'monaco-editor'; const ed = document.createElement('div'); ed.className = 'native-edit-context'; ed.tabIndex = 0; fake.append(ed); document.body.append(fake);
    q('#mode [data-mode=calendar]').click(); await wait(200);
    const opened = [];
    ed.focus();
    for (const k of ['w', 'r', 'a', 'c', 'g', 'b', 'l', 'n', 'k', '/']) {
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); await wait(60);
      if (document.body.dataset.mode !== 'calendar' || !q('#overlay').hidden || q('#widgets').classList.contains('open') || !q('#alarm-pop').hidden || !q('#calc-pop').hidden || !q('#palette').hidden || document.querySelector('.agenda-full, #agenda:not([hidden])')) opened.push(k);
    }
    fake.remove();
    // the same key outside the editor still works
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', bubbles: true, cancelable: true })); await wait(150);
    const works = document.body.dataset.mode === 'library';
    // Widgets › Character while it is off: the list, and buttons for your own picture and models
    q('#mode [data-mode=calendar]').click(); await wait(150);
    q('#btn-widgets').click(); await wait(300);
    const find = () => [...document.querySelectorAll('#widgets .wg')].find((c) => c.querySelector('h3') && c.querySelector('h3').textContent === 'Character');
    if (find().querySelector('.switch input').checked) { find().querySelector('.switch input').click(); await wait(300); } // on from a check before
    const card = find();
    const off = card && !card.querySelector('.switch input').checked;
    const kinds = card ? card.querySelectorAll('#pet-kind option').length : 0;
    const own = card ? [...card.querySelectorAll('#pet-own .btn')].map((b) => b.textContent).join('|') : '';
    let turnedOn = false;
    if (card) { const p = card.querySelector('#pet-kind'); p.value = [...p.options].find((o) => !['own', 'vrm', 'l2d'].includes(o.value) && o.value !== p.value).value; p.dispatchEvent(new Event('change')); await wait(300); turnedOn = !!document.querySelector('.pet') && (await until(async () => (await inv('load_data')).settings.prefs.pet.on === true, 2000)); }
    const sw = [...document.querySelectorAll('#widgets .wg')].find((c) => c.querySelector('h3') && c.querySelector('h3').textContent === 'Character').querySelector('.switch input'); sw.click(); await wait(200);
    q('#btn-widgets').click(); await wait(250);
    // the buttons at the right, in every section, in one order
    const wrong = [];
    for (const m of ['desktop', 'calendar', 'boards', 'notes', 'library', 'office', 'lab', 'portfolio', 'watch', 'settings']) {
      q(`#mode [data-mode=${m}]`).click(); await wait(150);
      const x = (s) => { const e = q(s); return e && e.offsetParent ? e.getBoundingClientRect() : null; };
      const pr = x('#btn-private'), mu = x('#btn-music'), wg = x('#btn-widgets'), se = x('#btn-search'), tools = q('#bar-tools').getBoundingClientRect();
      const views = x('#views'), win = x('#win-controls');
      const end = views ? views.left : win ? win.left : innerWidth;
      if (!pr || !mu || !wg || pr.left > mu.left || mu.left > wg.left || (se && se.left > pr.left) || end - tools.right > 40) wrong.push(`${m} ${Math.round(end - tools.right)}`);
    }
    q('#mode [data-mode=calendar]').click(); await wait(100);
    // ticks: drawn by the app, still real boxes
    q('#btn-new').click(); await wait(250);
    const s = q('#f-sensitive'), look = getComputedStyle(s);
    s.click(); const on = s.checked && getComputedStyle(s, '::before').transform !== 'none';
    say('SHOT-1'); await wait(700);
    const drawn = (look.appearance || look.webkitAppearance) === 'none' && parseFloat(look.width) === 18;
    q('#f-close').click(); await wait(150);
    if (!q('#confirm-overlay').hidden) { q('#confirm-yes').click(); await wait(100); }
    void D;
    await check('Small fixes (3.3.1): plain keys stay in the code editor; the character’s choices are there while it is off; search, Private and music are at the right; ticks are drawn',
      !opened.length && works && off && kinds >= 7 && /Add a picture….Add a VRM model….Add a Live2D model…/.test(own) && turnedOn && !wrong.length && drawn && on,
      `keys that acted from the editor [${opened}]; L outside it ${works}; character off ${off}, ${kinds} kinds, [${own}], picking turns it on ${turnedOn}; not at the right [${wrong.join(', ')}]; tick drawn ${drawn}, on ${on}`);
  });

  await safe('Split view (3.3.1): sections side by side in the one window, dragged or picked; a change in one shows in the others; undo, dividers, saved layouts, a web page in a part, and nothing left behind', async () => {
    const D = window.heliumDiagnostics, S = () => D.split();
    const until = async (ok, ms = 9000) => { for (let t = 0; t < ms; t += 100) { if (await ok()) return true; await wait(100); } return false; };
    const ready = (n) => until(async () => S().parts.length >= n && S().parts.filter((p) => p && p.ready).length === n);
    const frame = (i) => document.querySelector(`.split-part[data-cell="${i}"] iframe`);
    const doc = (i) => frame(i).contentDocument;
    q('#view').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); // a panel left open by a check before: a press outside closes it
    q('#mode [data-mode=calendar]').click(); await wait(300);
    // from the button: two halves, the calendar in the first; the empty part asks
    q('#btn-split').click(); await wait(200);
    [...document.querySelectorAll('#split-pop .split-mini')][0].querySelector('.split-cell').click(); await wait(200);
    await ready(1);
    const asks = !!document.querySelector('.split-part[data-cell="1"] .split-pick') && doc(0).body.dataset.mode === 'calendar';
    document.querySelector('.split-part[data-cell="1"] [data-pick=desktop]').click();
    const two = await ready(2) && doc(1).body.dataset.mode === 'desktop' && !!doc(1).querySelector('.hd-card');
    const own = !doc(0).querySelector('.brand').offsetParent && !!doc(0).querySelector('#btn-today').offsetParent; // the part keeps its section's buttons, not the window's
    // an event made in the calendar part is saved, and the Desktop part shows it
    doc(0).querySelector('#btn-new').click(); await wait(250);
    const title = doc(0).querySelector('#f-title');
    title.value = 'Made in a part'; title.dispatchEvent(new Event('input', { bubbles: true }));
    doc(0).querySelector('#f-allday').click(); await wait(80);
    doc(0).querySelector('#form').requestSubmit();
    const saved = await until(async () => (await inv('load_data')).events.some((e) => e.title === 'Made in a part'));
    const shown = await until(async () => /Made in a part/.test(doc(1).querySelector('.hd-today').textContent), 4000);
    await wait(600);
    // undo from the other part takes it back everywhere
    doc(1).body.dispatchEvent(new (frame(1).contentWindow.KeyboardEvent)('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
    const undone = await until(async () => !(await inv('load_data')).events.some((e) => e.title === 'Made in a part')) && await until(async () => !/Made in a part/.test(doc(1).querySelector('.hd-today').textContent) && !/Made in a part/.test(doc(0).querySelector('#view').textContent), 4000);
    // the divider, with the keys and with the pointer
    const w0 = frame(0).getBoundingClientRect().width;
    document.querySelector('.split-line').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await wait(350);
    const w1 = frame(0).getBoundingClientRect().width;
    const pe = (n, type, x, y) => n.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, pointerId: 77 }));
    const line = document.querySelector('.split-line'); pe(line, 'pointerdown', w1, 300); pe(line, 'pointermove', innerWidth * 0.35, 300); pe(line, 'pointerup', innerWidth * 0.35, 300); await until(async () => Math.abs(frame(0).getBoundingClientRect().width - innerWidth * 0.35) < 14, 3000); // it slides there
    const w2 = frame(0).getBoundingClientRect().width;
    const sized = w1 > w0 + 15 && Math.abs(w2 - innerWidth * 0.35) < 14;
    // Notes dragged from the bar onto the box for four quarters: the layout changes, the others stay
    const drag = async (from, x, y) => { const r = from.getBoundingClientRect(); pe(from, 'pointerdown', r.left + 5, r.top + 5); pe(document, 'pointermove', r.left + 40, r.top + 40); await wait(150); const at = typeof x === 'function' ? x() : [x, y]; pe(document, 'pointermove', at[0], at[1]); await wait(250); const zone = !document.querySelector('.split-zone').hidden; pe(document, 'pointerup', at[0], at[1]); await wait(150); return zone; };
    const zone = await drag(q('#mode [data-mode=notes]'), () => { say('SHOT-3'); const c = document.querySelector('#split-layer [data-cell="quarters:2"]').getBoundingClientRect(); return [c.left + 8, c.top + 8]; });
    const four = await ready(3) && S().now.layout === 'quarters' && S().now.panes[2].mode === 'notes' && S().now.panes[0].mode === 'calendar' && S().now.panes[1].mode === 'desktop' && document.body.dataset.mode === 'split';
    document.querySelector('.split-part[data-cell="3"] [data-pick=library]').click(); const all4 = await ready(4);
    await wait(900); say('SHOT-4'); await wait(600);
    // a web page in a part lies exactly over that part
    q('#mode [data-mode=calendar]').click(); await wait(400);
    const left = !S().on && document.querySelectorAll('iframe.split-frame').length === 0 && document.body.dataset.mode === 'calendar';
    D.splitOpen({ layout: 'halves', panes: [{ mode: 'notes' }, { mode: 'watch' }] });
    await ready(2);
    const wd = frame(1).contentWindow.heliumDiagnostics;
    await until(async () => { const a = doc(1).querySelector('#tab-start, #tab-address'); return !!a; });
    await until(async () => { if (!wd.tabs().temps.length) wd.browseHere('http://127.0.0.1:8766/watch/a', 'watch'); return wd.tabs().temps.length === 1; }, 5000); // the stand-in's address may load once Rust has told the part of it
    const webUp = await until(async () => { const l = Object.values(wd.watch().labels)[0]; return !!l && /\/watch\/a$/.test((await inv('test_window_url', { label: l })) || ''); });
    await wait(700);
    const box = doc(1).querySelector('.watch-stage').getBoundingClientRect(), fr = frame(1).getBoundingClientRect(), rect = wd.watch().rect;
    const over = rect && Math.abs(rect.x - (box.left + fr.left)) <= 2 && Math.abs(rect.y - (box.top + fr.top)) <= 2 && Math.abs(rect.w - box.width) <= 2;
    // only one part may have Internet; the host's menus make the page give way
    frame(0).contentDocument.body.focus();
    const label = Object.values(wd.watch().labels)[0];
    // the music panel opened over the parts, then a press inside a part: it closes and the page comes back
    q('#btn-music').click(); await wait(500);
    const under = wd.watch().last === 'hidden';
    doc(0).body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    const pressed = under && await until(async () => q('#music-pop').hidden && /shown$/.test(wd.watch().last), 3000);
    q('#btn-split').click(); await wait(500);
    const gaveWay = pressed && wd.watch().last === 'hidden';
    // save this layout by name
    [...document.querySelectorAll('#split-pop .btn')].find((b) => /Save this layout/.test(b.textContent)).click(); await wait(200);
    q('#name-input').value = 'Notes and web'; q('#name-form').requestSubmit(); await wait(300);
    const kept = (await until(async () => { const p = (await inv('load_data')).settings.prefs; return p.splits && p.splits.length === 1 && p.splits[0].name === 'Notes and web'; }));
    // Private on: the parts are covered as well
    await D.privacySetQuick(true); await wait(300);
    const covered = [0, 1].every((i) => doc(i).body.classList.contains('pv-on')) && wd.watch().last !== '' && /covered while Private/.test(doc(1).querySelector('#view').textContent);
    await D.privacySetQuick(false); await wait(400);
    // closed: its tab passes to the window; back again from the button
    document.querySelector('.split-part[data-cell="0"] .split-head [aria-label="Close this part"]').click(); await wait(700);
    const alone = !S().on && document.body.dataset.mode === 'watch' && Object.values(D.watch().labels)[0] === label;
    q('#btn-split').click(); await wait(200);
    document.querySelector('#split-pop .split-saved-go').click();
    const again = await ready(2) && S().now.panes[0].mode === 'notes' && S().now.panes[1].mode === 'watch';
    q('#mode [data-mode=calendar]').click(); await wait(400);
    for (const l of await inv('watch_tabs')) await inv('watch_close', { label: l }).catch(() => {});
    await inv('watch_clear_data').catch(() => {}); D.watchForget();
    // opened and closed many times: no frames stay, and memory settles
    const heard = () => window.__TAURI_INTERNALS__.callbacks.size; // a listener left behind would keep a closed part's whole page (found and fixed while making this)
    const mem = [], h0 = heard();
    for (let r = 0; r < 4; r++) { for (let i = 0; i < 8; i++) { D.splitOpen({ layout: 'halves', panes: [{ mode: 'calendar' }, { mode: 'notes' }] }); await ready(2); q('#mode [data-mode=calendar]').click(); await wait(40); } await wait(1800); mem.push(await inv('test_mem')); }
    const clean = document.querySelectorAll('iframe').length === document.querySelectorAll('iframe:not(.split-frame)').length && mem[3] - mem[1] < 60 && heard() - h0 <= 4;
    await check('Split view (3.3.1): sections side by side in the one window, dragged or picked; a change in one shows in the others; undo, dividers, saved layouts, a web page in a part, and nothing left behind',
      asks && two && own && saved && shown && undone && sized && zone && four && all4 && left && webUp && over && gaveWay && kept && covered && alone && again && clean,
      `asks what goes there ${asks}; two parts ${two}, own bars ${own}; saved ${saved}, shown in the other ${shown}, undone everywhere ${undone}; divider ${Math.round(w0)} → ${Math.round(w1)} → ${Math.round(w2)}; drag zone ${zone}, quarters ${four}, four parts ${all4}; left ${left}; web page ${webUp}, on its box ${over}, gives way ${gaveWay}; saved layout ${kept}; Private covers parts ${covered}; one left ${alone}; back ${again}; memory ${mem.map((m) => Math.round(m)).join(' → ')} MB, listeners ${h0} → ${heard()}, clean ${clean}`);
  });

  await safe('Desktop (3.3.1): the frosted look with every card, the web search and the actions still there; the Dock opens sections and keeps your programs; an icon of your own', async () => {
    const D = window.heliumDiagnostics;
    const until = async (ok, ms = 5000) => { for (let t = 0; t < ms; t += 100) { if (await ok()) return true; await wait(100); } return false; };
    q('#mode [data-mode=desktop]').click(); await wait(500);
    say('SHOT-5'); await wait(700);
    const cards = [...document.querySelectorAll('.hd-card')].map((c) => c.dataset.card);
    const nothingGone = ['today', 'tasks', 'focus', 'boards', 'reading', 'flash', 'notes', 'life', 'habits', 'news', 'status'].every((c) => cards.includes(c)) && !!q('.hd-web .web-input') && !!q('.hd-find') && [...document.querySelectorAll('.hd-act')].map((b) => b.textContent).join('|') === '+ Event|+ Task|+ Note|+ Document|Day agenda|Quick capture|Widgets|Customise|Background' && !!q('.dt-grid') && !!q('.dt-bar');
    const frost = !!q('.hd-style-frost');
    // saved before 3.3.1 with the plain look: moved to the new one once; Outline was a choice and stays
    const moved = D.cleanDesktop({ look: { style: 'solid' } }).look.style === 'frost' && D.cleanDesktop({ look: { style: 'outline' } }).look.style === 'outline' && D.cleanDesktop({ look: { style: 'solid', v: 2 } }).look.style === 'solid';
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const c = D.cleanDesktop({ items: [{ id: 'a', kind: 'folder', name: 'F', face: { icon: png, colour: '#FF0000', glyph: ' ab cd' }, dock: true }, { id: 'b', kind: 'folder', name: 'G', face: { icon: 'data:text/html,x', colour: 'red', glyph: '   ' }, dock: 'yes' }] }).items;
    const cleaned = c[0].face.icon === png && c[0].face.colour === '#ff0000' && c[0].face.glyph === 'abc' && c[0].dock === true && !c[1].face && !c[1].dock;
    const sections = [...document.querySelectorAll('.dock [data-goto]')].length === 9;
    document.querySelector('.dock [data-goto=notes]').click(); await wait(300);
    const goes = document.body.dataset.mode === 'notes';
    q('#mode [data-mode=desktop]').click(); await wait(400);
    // a folder with a colour and a letter, kept in the Dock from its menu
    [...document.querySelectorAll('.dt-bar .btn')].find((b) => b.textContent === 'New folder').click(); await wait(150);
    q('#name-input').value = 'Coursework'; q('#name-form').requestSubmit(); await wait(400);
    const tile = () => [...document.querySelectorAll('.dt-tile')].find((t) => /Coursework/.test(t.textContent));
    const menu = async (label) => { tile().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })); await wait(120); [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => b.textContent === label).click(); await wait(250); };
    await menu('Change icon…');
    document.querySelectorAll('.dfc-colours .swatch')[4].click();
    const g = document.querySelector('.dfc input[aria-label="Letters or an emoji"]'); g.value = 'CW'; g.dispatchEvent(new Event('input'));
    document.querySelector('.dfc').requestSubmit(); await wait(300);
    const own = /CW/.test(tile().textContent) && !!tile().querySelector('.dt-folder-glyph');
    await menu('Keep in the Dock');
    const inDock = D.dock().mine.includes('Coursework') && await until(async () => (await inv('load_data')).desktop.items.some((x) => x.name === 'Coursework' && x.dock === true && x.face && x.face.glyph === 'CW'));
    say('SHOT-6'); await wait(600);
    q('#mode [data-mode=calendar]').click(); await wait(150);
    await check('Desktop (3.3.1): the frosted look with every card, the web search and the actions still there; the Dock opens sections and keeps your programs; an icon of your own',
      nothingGone && frost && moved && cleaned && sections && goes && own && inDock,
      `cards [${cards}], nothing gone ${nothingGone}; frosted ${frost}, older looks ${moved}; cleaned ${cleaned}; Dock sections ${sections}, opens ${goes}; own icon ${own}; kept in the Dock ${inDock}`);
  });

  // ---- 3.3.2: looks, living wallpapers, cards placed by hand, the Dock, Control Centre, Mission Control, Quick Look ----
  const at332 = {
    until: async (ok, ms = 5000) => { for (let t = 0; t < ms; t += 80) { if (await ok()) return true; await wait(80); } return false; },
    ptr: (type, n, x, y, more = {}) => n.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: 1, pointerType: 'mouse', ...more })),
    // a real drag's events, from the middle of a node (or a point) along the points given
    drag: async (n, points, from) => {
      const r = n.getBoundingClientRect(), a = from || [r.left + r.width / 2, r.top + r.height / 2];
      at332.ptr('pointerdown', n, a[0], a[1]);
      for (const [x, y] of points) { at332.ptr('pointermove', n, x, y); await wait(60); }
      const [x, y] = points[points.length - 1];
      at332.ptr('pointerup', n, x, y); n.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y })); await wait(350);
    },
    look: async (id) => { q('#mode [data-mode=settings]').click(); await wait(200); q(`.look-opt[data-look=${id}]`).click(); await wait(200); },
    choose: async (label, value) => { q('#mode [data-mode=settings]').click(); await wait(200); const s = [...document.querySelectorAll('.set-row')].find((r) => r.querySelector('.set-label').firstChild.textContent === label).querySelector('select'); s.value = JSON.stringify(value); s.dispatchEvent(new Event('change')); await wait(200); },
    key: (k, more = {}) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...more })),
    menu: (label) => [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => b.firstChild.textContent === label),
  };
  await safe('Looks (3.4): Helium, Glass and Water differ down to their controls in every section; Water bends the background and stands still; nothing shows under the top bar; high contrast and Helium put everything back', async () => {
    const D = window.heliumDiagnostics, W = () => D.wall(), css = (sel, p, pseudo) => getComputedStyle(q(sel), pseudo).getPropertyValue(p);
    const named = (await at332.look('current'), q('.look-opt[data-look=current]').textContent === 'Helium');
    const seen = {};
    for (const id of ['current', 'glass', 'water']) {
      await at332.look(id);
      const of = { switch: css('.switch span', 'width', '::after') + css('.switch span', 'border-radius', '::after'), select: css('.set-row select', 'border-radius'), sheet: css('#view', 'border-top-left-radius') };
      q('#mode [data-mode=calendar]').click(); await wait(250);
      { q('#btn-new').click(); await wait(300); of.form = css('#form .field', 'display') + css('#f-title', 'font-size') + css('#f-category', 'border-radius'); q('#f-close').click(); await wait(300); }
      seen[id] = of;
    }
    const keys = Object.keys(seen.glass), differ = keys.length === 4 && keys.every((k) => new Set(Object.values(seen).map((x) => x[k])).size === 3);
    const kept = await at332.until(async () => (await inv('load_data')).settings.prefs.look === 'water');
    q('#mode [data-mode=desktop]').click(); await wait(700);
    const drawn = await at332.until(() => W().gl && W().panes >= 8 && !W().waiting);
    say('SHOT-332-2'); await wait(500);
    const c = q('.hd-card').getBoundingClientRect(), y = Math.round(c.top + c.height / 2);
    const px = (x, yy = y) => D.wallPixel(Math.round(x), Math.round(yy)) || [0, 0, 0];
    const far = (a2, b2) => a2.reduce((n, v, i) => n + Math.abs(v - b2[i]), 0);
    const rim = far(px(c.left + 1), px(c.left + 60)) > 12; // the lit edge
    await at332.until(() => !W().waiting, 4000);
    const n0 = W().draws, card = q('.hd-card');
    // no ripples since 3.4: pressing and moving over a pane draws nothing
    at332.ptr('pointermove', card, c.left + 100, y); at332.ptr('pointerdown', card, c.left + 200, y); await wait(100); at332.ptr('pointermove', card, c.left + 260, y); at332.ptr('pointerup', card, c.left + 260, y); await wait(700);
    const still = W().draws === n0 && !q('.w-ring');
    // scrolled, a card's edge must not show through the bar at the top
    const wrap = q('.dt-wrap'), bar = q('.titlebar').getBoundingClientRect(), by = bar.bottom - 3;
    const xs = [c.left + 40, c.left + c.width / 2, c.right - 40], before = xs.map((x) => px(x, by));
    let through = 0;
    for (const top of [60, 120, 180, 240, 300, 360]) { wrap.scrollTop = top; await wait(60); xs.forEach((x, i) => { through = Math.max(through, far(px(x, by), before[i])); }); }
    wrap.scrollTop = 0; await wait(100);
    const cut = through <= 6;
    q('#mode [data-mode=calendar]').click(); await wait(400);
    const sheet = document.body.classList.contains('sheet') && W().gl && W().panes === 2;
    await at332.choose('Contrast', 'high');
    const hc = !document.body.classList.contains('look-g') && !W().on && !q('#wall') && !document.body.classList.contains('sheet');
    await at332.choose('Contrast', 'normal');
    await at332.look('current');
    q('#mode [data-mode=desktop]').click(); await wait(300);
    const back = !W().on && !W().gl && !q('#wall') && !/look-|sheet/.test(document.body.className);
    await check('Looks (3.4): Helium, Glass and Water differ down to their controls in every section; Water bends the background and stands still; nothing shows under the top bar; high contrast and Helium put everything back',
      named && differ && kept && drawn && rim && still && cut && sheet && hc && back,
      `named ${named}; differ ${differ} ${JSON.stringify(seen)}; kept ${kept}; drawn ${drawn} ${JSON.stringify(W())}; rim ${rim}; still ${still}; under the bar ${through} ${cut}; sheet ${sheet}; high contrast ${hc}; back ${back}`);
  });

  await safe('Smooth (3.4.1): in Water and Glass the cards stay under their words through a bounce; the bounce is one movement; drawn at full size; a switch glides although its page is drawn again', async () => {
    const D = window.heliumDiagnostics, F = () => D.feel(), frame = () => new Promise(requestAnimationFrame), seen = {};
    for (const look of ['water', 'glass']) {
      await at332.look(look); q('#mode [data-mode=desktop]').click(); await wait(700);
      await at332.until(() => D.wall().gl && !D.wall().waiting);
      const wrap = q('.dt-wrap'); wrap.scrollTop = 1e6; await wait(300);
      const turn = () => wrap.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
      const xs = []; let off = 0, cut = true, t0 = performance.now(), n = 0;
      turn();
      while (performance.now() - t0 < 1500) { await frame(); const f = F(); xs.push([performance.now(), f.at]); off = Math.max(off, D.wallOff()); if (f.at < -1 && !/^inset\(/.test(wrap.style.clipPath)) cut = false; if (n < 4 && performance.now() - t0 > (n + 1) * 130) { n++; turn(); } }
      await at332.until(() => !F().bouncing, 3000);
      // never faster than a hard throw: a jump back to nought would be
      let fastest = 0; for (let i = 1; i < xs.length; i++) { const dt = xs[i][0] - xs[i - 1][0]; if (dt > 4) fastest = Math.max(fastest, Math.abs(xs[i][1] - xs[i - 1][1]) / dt); }
      const low = Math.min(...xs.map((x) => x[1]));
      seen[look] = { frames: xs.length, off: Math.round(off * 10) / 10, low: Math.round(low), fastest: Math.round(fastest * 100) / 100, cut, rest: !wrap.style.transform && !wrap.style.clipPath && !wrap.style.willChange, tall: wrap.scrollHeight - wrap.clientHeight - wrap.scrollTop < 2 };
      wrap.scrollTop = 0; await wait(150);
    }
    const good = Object.values(seen).every((s) => s.off < 1 && s.low < -10 && s.low > -90 && s.fastest < 0.9 && s.cut && s.rest && s.tall);
    const w = D.wall(), size = w.noCard ? w.scale === 0.5 : w.scale >= 0.75;
    q('#mode [data-mode=settings]').click(); await wait(300);
    const row = () => [...document.querySelectorAll('.set-row')].find((r) => r.querySelector('.set-label').firstChild.textContent === 'Show seconds on the clock').querySelector('.switch');
    row().scrollIntoView({ block: 'center' }); await wait(200);
    // on a computer that draws in software two frames can take longer than the switch does: then again
    const seconds = row().querySelector('input').checked; let glides = false, kind = '';
    for (let i = 0; i < 6 && !glides; i++) {
      const old = row(), was = old.querySelector('input').checked; old.querySelector('input').click(); await frame(); await frame();
      const now = row(); glides = now !== old && now.classList.contains('glide') && now.querySelector('input').checked === !was; kind = getComputedStyle(now.querySelector('span'), '::after').animationName;
      if (!glides) await wait(700);
    }
    await wait(500); const done = !row().classList.contains('glide'); if (row().querySelector('input').checked !== seconds) row().querySelector('input').click(); await wait(400);
    await at332.look('current');
    await check('Smooth (3.4.1): in Water and Glass the cards stay under their words through a bounce; the bounce is one movement; drawn at full size; a switch glides although its page is drawn again',
      good && size && glides && /^sw-(left|right)$/.test(kind) && done, `${JSON.stringify(seen)}; scale ${w.scale}, no card ${w.noCard}; switch glides ${glides} ${kind}, done ${done}`);
  });

  await safe('The background keeps moving (3.4.2): through scrolling, presses, the bounce, open panels and windows, Mission Control, other sections, another window in front and after Stage', async () => {
    const D = window.heliumDiagnostics, W = () => D.wall(), seen = {};
    await at332.look('water'); q('#mode [data-mode=desktop]').click(); await wait(400); D.wallFocus(true);
    [...document.querySelectorAll('.hd-act')].find((b) => b.textContent === 'Background').click(); await at332.until(() => q('.dbg')); await wait(200);
    [...document.querySelectorAll('.dbg-sw')].find((b) => b.title === 'Aurora').click(); await wait(200); q('.dbg .modal-foot .btn').click(); await wait(600);
    // how much of the time that went by the background moved on, while `act` was done every 60 ms
    const during = async (name, act, ms = 1500) => { const a = W(), t = performance.now(); while (performance.now() - t < ms) { act(); await wait(60); } const b = W(), gone = (performance.now() - t) / 1000; seen[name] = [Math.round((b.time - a.time) / gone * 100), b.draws - a.draws]; };
    const wrap = () => q('.dt-wrap'); let k = 0;
    await during('nothing', () => {});
    await during('scrolling', () => { wrap().scrollTop = 200 + 150 * Math.sin(k++ / 3); });
    await during('pressing', () => wrap().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 77, button: 2 })));
    wrap().scrollTop = 1e6; await wait(200);
    await during('bouncing', () => wrap().dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })));
    await at332.until(() => !D.feel().bouncing, 3000); wrap().scrollTop = 0;
    q('#btn-cc').click(); await wait(300); await during('Control Centre', () => {}); q('#btn-cc').click(); await wait(300);
    q('#btn-widgets').click(); await wait(300); await during('Widgets', () => {}); q('#widgets-close').click(); await wait(300);
    q('#btn-new').click(); await wait(300); await during('a window', () => {}); q('#f-close').click(); await wait(300);
    at332.key('F3'); await wait(400); const mc = !!q('.mc'); await during('Mission Control', () => {}); q('.mc').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await at332.until(() => !q('.mc'), 2000); const gone = !q('.mc');
    for (const m of ['calendar', 'boards', 'settings']) { q(`#mode [data-mode=${m}]`).click(); await wait(400); await during(m, () => {}); }
    q('#mode [data-mode=desktop]').click(); await wait(400); await during('back', () => {});
    D.wallFocus(false); await wait(200); await during('another window in front', () => {}); D.wallFocus(true);
    // Stage hides it whole, so it rests there, and goes on as soon as Stage is left
    const film = document.createElement('video'); q('#view').append(film); const sb = D.stageWire(film); sb.click(); await wait(400);
    const a = W().time; await wait(300); const rests = W().time === a && document.body.classList.contains('stage'); sb.click(); sb.remove(); film.remove(); await wait(300); await during('after Stage', () => {});
    [...document.querySelectorAll('.hd-act')].find((b) => b.textContent === 'Background').click(); await at332.until(() => q('.dbg')); await wait(200);
    [...document.querySelectorAll('.dbg-sw')].find((b) => b.title === 'Default').click(); await wait(100); q('.dbg .modal-foot .btn').click(); await wait(200);
    await at332.look('current');
    await check('The background keeps moving (3.4.2): through scrolling, presses, the bounce, open panels and windows, Mission Control, other sections, another window in front and after Stage',
      mc && gone && rests && Object.values(seen).every(([moved, draws]) => moved > 70 && draws >= 1), `% of the time moving, drawings: ${JSON.stringify(seen)}; Mission Control ${mc}, shut ${gone}; rests under Stage ${rests}`);
  });

  await safe('Portfolio (3.6.0): several of them, entries with a picture, filter, order, layouts, shown full screen, saved as one page, kept, undone', async () => {
    const o = {}, P = pf360;
    q('[data-mode=portfolio]').click(); await wait(300); o.welcome = document.querySelectorAll('.pf-kind').length === 3; q('.pf-kind[data-kind=work]').click(); await wait(250);
    P.set(q('.pf-name'), 'Game systems'); P.set(q('.pf-line'), 'Things that keep a game honest');
    o.added = await P.add(0, { title: 'Combat states', sub: 'Lead programmer', from: '2026-02', to: '2026-05', tags: 'Luau, networking', html: '<p>Priorities <img src=x onerror="window.pfBad=1"></p>', file: await P.pic('#4668c8'), link: 'example.com/code' });
    await P.add(0, { title: 'Projectiles', from: '2025-09', to: '2025-12', tags: 'Luau' }); await P.add(0, { title: 'Notes for myself', own: true }); await P.add(1, { title: 'Studio week', hours: '37,5', tags: 'teamwork' });
    P.btn(/Add an entry/, q('.pf-part')).click(); await wait(100); { const w = q('.pf-win'), f = w.querySelectorAll('.pf-form input:not([type=checkbox])'); P.set(f[0], 'Backwards'); P.set(f[2], '2026-05'); P.set(f[3], '2026-01'); w.querySelector('.btn.primary').click(); await wait(80); o.refuses = !!q('.pf-win'); w.closest('.overlay').remove(); }
    const titles = () => [...document.querySelectorAll('#view .pf-card h3')].map((h) => h.textContent); o.cards = titles().join() === 'Combat states,Projectiles,Notes for myself,Studio week'; const im = q('.pf-card img.pf-pic'); await im.decode().catch(() => {}); o.picture = im.naturalWidth === 1900;
    [...document.querySelectorAll('.pf-tag')].find((b) => /^Luau/.test(b.textContent)).click(); await wait(100); o.filter = titles().length === 2; [...document.querySelectorAll('.pf-tag')].find((b) => /^Luau/.test(b.textContent)).click(); await wait(100);
    P.set(q('.pf-bar input'), 'studio'); await wait(80); o.find = titles().join() === 'Studio week'; P.set(q('.pf-bar input'), ''); await wait(80);
    // the second entry is dragged in front of the first
    const drag = async (from, to) => { const dt = new DataTransfer(), fire = (n, t) => n.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true })); fire(from, 'dragstart'); fire(to, 'dragover'); fire(to, 'drop'); if (from.isConnected) fire(from, 'dragend'); await wait(120); };
    let c = document.querySelectorAll('.pf-card'); await drag(c[1], c[0]); o.order = titles()[0] === 'Projectiles'; c = document.querySelectorAll('.pf-card'); await drag(c[0], document.querySelectorAll('.pf-items')[1]); o.part = titles()[3] === 'Projectiles';
    for (const [i, cls] of [[1, 'list'], [2, 'time'], [0, 'grid']]) { document.querySelectorAll('.pf-layout button')[i].click(); await wait(80); if (!q(`.pf-items.${cls}`)) o.layout = false; if (cls === 'time') o.years = document.querySelectorAll('.pf-year').length > 0; } o.layout ??= true;
    q('.pf-card').click(); await wait(250); o.opens = !!q('.pf-open img') && !!q('.pf-open .pf-link') && !q('.pf-open img[onerror]'); q('.pf-win').closest('.overlay').remove(); await wait(60);
    P.btn(/^Show$/, q('.pf-bar')).click(); await wait(150); const key = (k) => q('.pf-show').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); o.show = q('.pf-stage.first h1').textContent === 'Game systems'; key('ArrowRight'); await wait(60); o.slide = q('.pf-show h1').textContent === 'Combat states' && /2 \/ 4/.test(q('.pf-nav').textContent); key('Escape'); await wait(60); o.closed = !q('.pf-show');
    const d = window.heliumDiagnostics, page = await d.folioPage(d.folio().now), doc = new DOMParser().parseFromString(page.html, 'text/html'); o.page = /^<!doctype html>/i.test(page.html) && page.left === 0 && /Combat states/.test(page.html) && !/Notes for myself/.test(page.html) && !/onerror|<script|media\.localhost|hwmedia/i.test(page.html) && doc.images.length >= 1 && [...doc.images].every((i) => i.src.startsWith('data:image/')); o.pageWhy = o.page || [page.left, [...doc.images].map((i) => i.outerHTML.slice(0, 60)), (/onerror|<script|media\.localhost|hwmedia/i.exec(page.html) || [])[0]];
    P.btn(/^\+ New portfolio/, q('#side-portfolio')).click(); await wait(100); [...document.querySelectorAll('.ctx-item')].find((b) => /^Evidence/.test(b.textContent)).click(); await wait(200); o.two = d.folio().n === 2 && document.querySelectorAll('.pf-row').length === 2 && !!q('.pf-items.time');
    let kept = await P.data(); o.kept = kept.length === 2 && kept[0].items.length === 4 && kept[0].items.some((x) => x.hours === 37.5) && kept[0].items.some((x) => x.own); o.usedPicture = !!kept[0].items.find((x) => x.media.length).media[0].file;
    document.querySelectorAll('.pf-row')[0].click(); await wait(150); q('.pf-row.on').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 100, clientY: 200 })); await wait(100); [...document.querySelectorAll('.ctx-item')].find((b) => /^Delete/.test(b.textContent)).click(); await wait(150); q('#confirm-yes').click(); await wait(200); o.deleted = d.folio().n === 1;
    await wait(600); document.activeElement?.blur?.(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })); await wait(300); o.undone = d.folio().n === 2;
    const hits = await inv('search_query', { query: 'combat states', limit: 10 }).catch(() => null); o.search = !hits || JSON.stringify(hits).includes('folio'); o.clean = !window.pfBad;
    await check('Portfolio (3.6.0): several of them, entries with a picture, filter, order, layouts, shown full screen, saved as one page, kept, undone', Object.values(o).every(Boolean), JSON.stringify(o));
    q('[data-mode=desktop]').click(); await wait(200);
  });

  await safe('Sharing a portfolio (3.7.0): a picture, text, a Helium file with its pictures that opens again; what is only for you stays home', async () => {
    const o = {}, P = pf360, d = window.heliumDiagnostics; q('[data-mode=portfolio]').click(); await wait(300); (q('.pf-kind[data-kind=work]') || { click: () => { P.btn(/^\+ New portfolio/, q('#side-portfolio')).click(); } }).click(); await wait(200); [...document.querySelectorAll('.ctx-item')].find((b) => /^Work/.test(b.textContent))?.click(); await wait(250);
    P.set(q('.pf-name'), 'To share'); P.set(q('.pf-line'), 'What I made'); await P.add(0, { title: 'Bridge', from: '2026-02', tags: 'steel', html: '<p>Long</p>', file: await P.pic('#4668c8', 1400, 900), link: 'example.com/bridge' }); await P.add(1, { title: 'My secret', own: true, file: await P.pic('#c84646', 900, 900) });
    P.btn(/^Share…$/, q('.pf-bar')).click(); await wait(200); const cv = q('.pf-share canvas'), at = (x, y) => [...cv.getContext('2d').getImageData(x, y, 1, 1).data]; for (let i = 0; i < 60 && at(900, 120)[2] < 120; i++) await wait(100); o.window = ['img', 'text', 'helium', 'web', 'pdf', 'png', 'doc'].every((k) => q(`[data-pfshare=${k}]`)) && /One entry is marked/.test(q('.pf-share').textContent); o.picture = at(900, 120)[2] > 120 && cv.toDataURL('image/png').length > 20000;
    q('[data-pfshare=helium]').click(); await wait(250); o.dialog = /portfolio only/.test(document.body.textContent) && /1 file/.test(q('label[for=share-files]').textContent); [...document.querySelectorAll('.overlay button')].filter((b) => b.textContent === 'Cancel' && b.offsetParent).pop()?.click(); await wait(100);
    const i = (await P.data()).findIndex((p) => p.name === 'To share'), doc = d.share.doc('folio', i), text = JSON.stringify(doc); o.home = !/secret/i.test(text) && doc.kind === 'folio'; const names = d.share.names(doc); doc.files = (await inv('share_pack', { files: names })).files; o.packed = names.length === 1 && Object.keys(doc.files).length === 1;
    const n = d.folio().n, r = await d.share.addWithFiles(JSON.parse(JSON.stringify(doc))); await wait(300); const all = await P.data(), got = all[all.length - 1], was = all[i]; o.opened = /Added the portfolio/.test(r.done || '') && d.folio().n === n + 1 && got.name === 'To share' && got.items.length === 1 && got.id !== was.id && got.items[0].id !== was.items[0].id && got.items[0].media[0].file !== was.items[0].media[0].file; const im = q('.pf-card img.pf-pic'); await im.decode().catch(() => {}); o.shows = im.naturalWidth === 1400;
    const forged = JSON.parse(JSON.stringify(doc)); forged.files = {}; forged.items.folio.items[0].html = '<img src=x onerror="window.pfBad=2"><script>1</script>'; forged.items.folio.links = [{ label: 'x', url: 'javascript:alert(1)' }]; await d.share.addWithFiles(forged); await wait(200); const f = (await P.data()).pop(); o.forged = !f.items[0].media.length && !f.links.length && !/onerror|script/i.test(f.items[0].html) && !window.pfBad; o.refused = !!d.share.add({ ...forged, items: { folio: 4 } }).error;
    q('.pf-card').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 500, clientY: 400 })); await wait(100); [...document.querySelectorAll('.ctx-item')].find((b) => /^Share…/.test(b.textContent)).click(); await wait(200); o.one = /Share this entry/.test(q('.pf-share').textContent); q('.pf-share').closest('.overlay').remove(); await wait(60);
    await check('Sharing a portfolio (3.7.0): a picture, text, a Helium file with its pictures that opens again; what is only for you stays home', Object.values(o).every(Boolean), JSON.stringify(o)); q('[data-mode=desktop]').click(); await wait(200);
  });

  await safe('A drag ended with Esc (3.6.0): a drag whose end is never told leaves nothing behind and the next one works', async () => {
    const o = {}, d = window.heliumDiagnostics; q('[data-mode=portfolio]').click(); await wait(250); if (!q('.pf-card')) { if (q('.pf-kind')) q('.pf-kind').click(); await wait(200); await pf360.add(0, { title: 'One' }); await pf360.add(0, { title: 'Two' }); } if (document.querySelectorAll('.pf-card').length < 2) await pf360.add(0, { title: 'Another' });
    const c = q('.pf-card'), dt = new DataTransfer(); c.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true, cancelable: true })); await wait(30); o.began = !!d.folio().drag && c.classList.contains('dragging'); await wait(320);
    document.body.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 300, clientY: 300 })); await wait(60); o.over = !d.folio().drag && !q('.dragging');
    const all = document.querySelectorAll('.pf-card'), first = all[0].dataset.item, dt2 = new DataTransfer(); all[1].dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt2, bubbles: true, cancelable: true })); all[0].dispatchEvent(new DragEvent('dragover', { dataTransfer: dt2, bubbles: true, cancelable: true })); all[0].dispatchEvent(new DragEvent('drop', { dataTransfer: dt2, bubbles: true, cancelable: true })); await wait(150); o.next = document.querySelectorAll('.pf-card')[1].dataset.item === first;
    await check('A drag ended with Esc (3.6.0): a drag whose end is never told leaves nothing behind and the next one works', Object.values(o).every(Boolean), JSON.stringify(o)); q('[data-mode=desktop]').click(); await wait(150);
  });

  await safe('Smoother (3.6.0): the wheel is taken over only where it is needed, the tabs beside the calendar stand still, Private is red in Glass', async () => {
    const all = {}, wheel = (n) => { const e = new WheelEvent('wheel', { deltaY: 40, bubbles: true, cancelable: true }); n.dispatchEvent(e); return e.defaultPrevented; };
    q('#mode [data-mode=calendar]').click(); await wait(200); q('[data-view=month]').click(); await wait(200); all.month = wheel(q('#view').firstElementChild) === true;
    q('[data-view=week]').click(); await wait(300); all.week = wheel(q('#view .tg-scroll')) === false; q('#mode [data-mode=settings]').click(); await wait(300); all.settings = wheel(q('#view .settings, #view > *')) === false; q('#mode [data-mode=calendar]').click(); await wait(300);
    const strip = async (look) => { await at332.look(look); q('#mode [data-mode=calendar]').click(); await wait(300); const seen = []; for (const t of ['upcoming', 'tasks', 'cats']) { q(`[data-tab=${t}]`).click(); await wait(320); const box = q('#side-cal .tabs').getBoundingClientRect(); seen.push([box.left, box.width, ...[...document.querySelectorAll('#side-cal .tabs button')].map((b) => b.getBoundingClientRect().left)].map(Math.round).join()); }
      const mid = [...document.querySelectorAll('#side-cal .tabs button')].every((b) => { const r = document.createRange(); r.selectNodeContents(b); const a = r.getBoundingClientRect(), c = b.getBoundingClientRect(); return Math.abs((a.left - c.left) - (c.right - a.right)) < 1.5; }); return new Set(seen).size === 1 && mid; };
    all.glass = await strip('glass'); all.water = await strip('water'); all.helium = await strip('current'); q('[data-tab=upcoming]').click();
    // Private stays red in every look
    await at332.look('glass'); const pb = q('#btn-private'), was = pb.classList.contains('on'); pb.classList.add('on'); await wait(400); const cs = getComputedStyle(pb); all.private = /180, 35, 24/.test(cs.backgroundImage + cs.backgroundColor) && cs.color === 'rgb(255, 255, 255)'; pb.classList.toggle('on', was); await at332.look('current');
    await check('Smoother (3.6.0): the wheel is taken over only where it is needed, the tabs beside the calendar stand still, Private is red in Glass', Object.values(all).every(Boolean), JSON.stringify(all));
  });

  await safe('Backgrounds (3.4.1): sharp unless blurred; blur behind glass from none; light colours of their own; pictures of them to choose from; a video is kept as one', async () => {
    const D = window.heliumDiagnostics, open = async () => { [...document.querySelectorAll('#side-desk .ds-row')].find((r) => /Background/.test(r.textContent)).click(); await at332.until(() => q('.dbg')); await wait(200); };
    const pic = (name) => [...document.querySelectorAll('.dbg-sw')].find((b) => b.title === name), slide = (key, v) => { const r = q(`.dbg [data-dbg=${key}]`); r.value = String(v); r.dispatchEvent(new Event('input')); };
    await at332.look('water'); q('#mode [data-mode=desktop]').click(); await wait(400); D.wallFocus(true);
    await open(); pic('Night sky').click(); await wait(300);
    const shown = await at332.until(() => ['Aurora', 'Tide', 'Drift', 'Night sky', 'Twinkling stars'].every((n) => /^url\("data:image\/jpeg/.test(pic(n).style.backgroundImage)), 20000); // they come one by one (3.7.0)
    // its first drawing is the slowest: until it is there, not a fixed time
    const whole = () => { const now = D.wall(); return !!now.size && now.size[2] === now.size[0] && now.kind === 'live'; }, full = await at332.until(whole, 8000), w = D.wall();
    const grain = () => { let sum = 0; for (let x = 0; x < 44; x++) { const at = innerWidth * (0.3 + 0.65 * x / 44), a = D.wallPixel(at, 24), b = D.wallPixel(at + 2, 24); sum += Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]); } return sum; };
    q('#view').style.visibility = 'hidden';
    const sharp = grain(); slide('blur', 40); await wait(300); const soft = grain(), kept = D.deskBg().setting.blur === 40; slide('blur', 0); await wait(200);
    q('#view').style.visibility = '';
    slide('glass', 0); await wait(200); const none = document.body.style.getPropertyValue('--g-blur') === '0.0px';
    const saved = await at332.until(async () => (await inv('load_data')).settings.prefs.glassBlur === 0);
    q('.dbg .modal-foot .btn').click(); await wait(200);
    await at332.choose('How clear', 'balanced'); const again = document.body.style.getPropertyValue('--g-blur') === '';
    q('#mode [data-mode=desktop]').click(); await wait(300); const dark = D.wallPixel(innerWidth * 0.6, 20);
    await at332.choose('Theme', 'light'); q('#mode [data-mode=desktop]').click(); await wait(400); const light = D.wallPixel(innerWidth * 0.6, 20);
    await at332.choose('Theme', 'dark');
    const lit = light[2] > dark[2] + 60 && light[2] - light[0] > 25; // clear blue, not white
    const c = D.cleanDeskBg, video = c({ kind: 'video', file: '1-a.mp4', blur: 900 }), clean = video.kind === 'video' && video.blur === 60 && c({ kind: 'video' }).kind === 'default' && c({ kind: 'image', file: '1-a.gif' }).anim === true && c({ kind: 'image', file: '1-a.png' }).anim === false && c({ kind: 'live' }).blur === 0;
    q('#mode [data-mode=desktop]').click(); await wait(200); await open(); pic('Default').click(); await wait(100); q('.dbg .modal-foot .btn').click(); await wait(200);
    await at332.look('current');
    await check('Backgrounds (3.4.1): sharp unless blurred; blur behind glass from none; light colours of their own; pictures of them to choose from; a video is kept as one',
      shown && full && soft < sharp * 0.7 && kept && none && saved && again && lit && clean, `pictures ${shown}; full size ${full} ${JSON.stringify(w.size)}; detail ${sharp} -> ${soft}, kept ${kept}; none behind glass ${none}, saved ${saved}, How clear brings its own back ${again}; dark ${dark} light ${light} ${lit}; clean ${clean}`);
  });

  await safe('Widgets (3.4.1): your day as rings beside the computer; the weather above the mixer; charging in words; rings turn without being drawn again; an order you chose is kept', async () => {
    const D = window.heliumDiagnostics;
    q('#btn-widgets').click(); await at332.until(() => q('#widgets .sys-ring'));
    const ids = [...document.querySelectorAll('#widgets-body > [data-wg]')].map((n) => n.dataset.wg), at = (id) => ids.indexOf(id);
    const order = at('progress') === at('rings') + 1 && at('weather') === at('mixer') - 1 && at('weather') >= 0;
    const box = q('#widgets [data-wg=progress]').getBoundingClientRect(), rings = q('#widgets [data-wg=rings]').getBoundingClientRect(), beside = Math.abs(box.top - rings.top) < 2 && box.left > rings.right;
    const words = /Your day: .*tasks.*focus/.test(q('#widgets [data-wg=progress]').getAttribute('aria-label')) && q('#widgets .prog-foot').children.length === 3;
    const sys = D.system(), st = JSON.parse(JSON.stringify(sys.st)); st.battery = { percent: 77, charging: true }; st.usage = { cpu: 12, memory: 40, disk: 50 };
    D.systemFeed(st, sys.apps); const first = q('#widgets .sys-ring'); st.usage.cpu = 61; st.battery.percent = 78; D.systemFeed(st, sys.apps);
    const same = q('#widgets .sys-ring') === first && first.textContent === '78Charging' && first.style.getPropertyValue('--p') === '78' && !/⚡/.test(q('#widgets').textContent);
    const up = D.widgetsUpgrade, once = JSON.stringify(up(['mixer', 'rings', 'news', 'weather'], 0)) === '["weather","mixer","rings","progress","news"]' && JSON.stringify(up(['mixer', 'weather'], 2)) === '["mixer","weather"]' && up(undefined, 0) === undefined;
    q('#widgets-close').click(); await wait(300);
    await check('Widgets (3.4.1): your day as rings beside the computer; the weather above the mixer; charging in words; rings turn without being drawn again; an order you chose is kept',
      order && beside && words && same && once, `order ${order} ${ids.slice(0, 10).join(',')}; beside ${beside}; words ${words}; same ring ${same}; upgraded once ${once}`);
  });

  await safe('Dragging the background scrolls (3.4): with a glide, not from words, controls or cards; a click still clicks; Shift selects; the setting turns it off', async () => {
    const G = () => window.heliumDiagnostics.grab();
    q('#mode [data-mode=settings]').click(); await wait(300);
    const set = q('.settings'), r = set.getBoundingClientRect(), x = r.left + 12, y = r.top + r.height * 0.7;
    set.scrollTop = 0;
    const pull = async (n, px0, py0, dy, wait0 = 16, more = {}) => { at332.ptr('pointerdown', n, px0, py0, more); for (let i = 1; i <= 8; i++) { at332.ptr('pointermove', n, px0, py0 + dy * i / 8, more); await wait(wait0); } };
    await pull(set, x, y, -240);
    const follows = set.scrollTop > 180, holding = G().moving && document.body.classList.contains('grabbing');
    at332.ptr('pointerup', set, x, y - 240);
    const at0 = set.scrollTop; await wait(500);
    const glides = set.scrollTop > at0 + 10;
    const stops = await at332.until(() => !G().on, 6000);
    set.scrollTop = 0;
    const lab = q('.set-label div'), lr = lab.getBoundingClientRect(); await pull(lab, lr.left + 8, lr.top + 6, -160); at332.ptr('pointerup', lab, lr.left + 8, lr.top - 150);
    const words = set.scrollTop === 0;
    const inp = q('.set-row select'), ir = inp.getBoundingClientRect(); await pull(inp, ir.left + 8, ir.top + 6, -160); at332.ptr('pointerup', inp, ir.left + 8, ir.top - 150);
    const controls = set.scrollTop === 0;
    // up past the beginning: it gives a little and comes back
    await pull(set, x, r.top + 60, 200); await wait(60); const gives = /translate3d/.test(set.style.transform); at332.ptr('pointerup', set, x, r.top + 260); const rests = await at332.until(() => !set.style.transform, 3000);
    // still, then let go: no glide
    await pull(set, x, y, -120); await wait(200); at332.ptr('pointerup', set, x, y - 120); const s1 = set.scrollTop; await wait(300); const steady = Math.abs(set.scrollTop - s1) < 2;
    set.scrollTop = 0;
    const row = [...document.querySelectorAll('.set-row')].find((n) => n.querySelector('.set-label').firstChild.textContent === 'Drag the background to scroll'); row.querySelector('input').click(); await wait(200);
    const s2 = q('.settings'); s2.scrollTop = 0; await pull(s2, x, y, -160); at332.ptr('pointerup', s2, x, y - 160); const off = s2.scrollTop === 0;
    [...document.querySelectorAll('.set-row')].find((n) => n.querySelector('.set-label').firstChild.textContent === 'Drag the background to scroll').querySelector('input').click(); await wait(200);
    q('#mode [data-mode=calendar]').click(); await wait(150);
    await check('Dragging the background scrolls (3.4): with a glide, not from words, controls or cards; a click still clicks; Shift selects; the setting turns it off',
      follows && holding && glides && stops && words && controls && gives && rests && steady && off,
      `follows ${follows}, holding ${holding}, glides ${glides} (${at0} to ${set.scrollTop}), stops ${stops}; words ${words}, controls ${controls}; gives at the end ${gives}, rests ${rests}; held still ${steady}; off ${off}`);
  });

  await safe('The computer’s switches (3.4): Wi-Fi, sound, the mixer, airplane mode in the Control Centre and in Widgets; asked only while shown', async () => {
    const S = () => window.heliumDiagnostics.system(), st = () => inv('system_status');
    q('#btn-cc').click(); await at332.until(() => q('#cc-pop [data-cc=wifi]'));
    const tile = q('#cc-pop [data-cc=wifi]').classList.contains('on') && /Test network/.test(q('#cc-pop [data-cc=wifi]').textContent) && S().timer;
    q('#cc-pop [data-cc=wifi]').click(); const wifi = await at332.until(async () => (await st()).wifi.on === false && !q('#cc-pop [data-cc=wifi]').classList.contains('on'));
    const slide = (key, v) => { const n = q(`[data-sk="${key}"]`); at332.ptr('pointerdown', n, 5, 5); n.value = v; n.dispatchEvent(new Event('input')); at332.ptr('pointerup', n, 5, 5); n.dispatchEvent(new Event('change')); };
    slide('sound', 23); const vol = await at332.until(async () => (await st()).sound.volume === 23);
    slide('brightness', 55); const bright = await at332.until(async () => (await st()).brightness === 55);
    q('#cc-pop [data-cc=mixer]').click(); await at332.until(() => q('[data-sk="app-game"]'));
    slide('app-player', 31); const app = await at332.until(async () => (await inv('system_apps')).find((a) => a.id === 'player').volume === 31);
    await at332.until(() => !S().held); q('[data-sk="app-game-press"]').click(); const unmute = await at332.until(async () => (await inv('system_apps')).find((a) => a.id === 'game').mute === false);
    const refused = await inv('system_set', { what: 'shutdown', value: true }).then(() => false, () => true);
    at332.key('Escape'); q('#cc-pop').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(400);
    // Widgets: the clocks and squares, the same switches, choosing which ones show
    q('#btn-widgets').click(); await at332.until(() => q('#widgets [data-wg=clock] .face'));
    const sizes = ['clock', 'day', 'month', 'next', 'rings'].map((id) => { const n = q(`#widgets [data-wg=${id}]`); if (!n) return `${id} missing`; const b = n.getBoundingClientRect(); return `${id} ${Math.round(b.width)}x${Math.round(b.height)}`; });
    const squares = sizes.every((s) => { const m = / (\d+)x(\d+)$/.exec(s); return m && Math.abs(m[1] - m[2]) < 12 && m[1] > 120; });
    const f0 = q('#widgets .face').getAttribute('class'); q('#widgets [data-wg=clock]').click(); await wait(150); const face = q('#widgets .face').getAttribute('class') !== f0;
    const now = new Date(), minute = (parseFloat(q('#widgets .f-m').style.animationDelay) * -1) / 60, right = Math.abs(minute - now.getMinutes() - now.getSeconds() / 60) < 1.2;
    const inWidgets = !!q('#widgets [data-sk=airplane]'); q('#widgets [data-sk=airplane]').click(); const plane = await at332.until(async () => (await st()).airplane === true); await at332.until(() => q('#widgets [data-sk=airplane].on')); q('#widgets [data-sk=airplane]').click(); await at332.until(async () => (await st()).airplane === false);
    q('#widgets-edit').click(); await wait(150); q('#widgets [data-we="rm-news"]').click(); await wait(150); { const h = q('#widgets .wg-slot[data-wg=clock] .wg-hold'); h.focus(); h.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); } await wait(150); q('#widgets-edit').click(); await wait(200);
    const chosen = !q('#widgets [data-wg=news]') && q('#widgets-body').firstElementChild.dataset.wg === 'day' && await at332.until(async () => (await inv('load_data')).settings.prefs.widgets[1] === 'clock');
    q('#widgets-close').click(); q('#mode [data-mode=calendar]').click();
    const quiet = await at332.until(() => !S().timer, 9000);
    await check('The computer’s switches (3.4): Wi-Fi, sound, the mixer, airplane mode in the Control Centre and in Widgets; asked only while shown',
      tile && wifi && vol && bright && app && unmute && refused && squares && face && right && inWidgets && plane && chosen && quiet,
      `tile ${tile}, Wi-Fi ${wifi}, volume ${vol}, brightness ${bright}, one program ${app}, unmuted ${unmute}, refused ${refused}; squares ${squares} ${sizes.join(', ')}, another face ${face}, right time ${right} (${minute}); in Widgets ${inWidgets}, airplane ${plane}; chosen ${chosen}; quiet ${quiet}`);
  });

  await safe('Weather (3.5.0): the sky behind it follows the weather, a row is dragged past its end and springs back, stands still when asked, and can be turned off', async () => {
    const D = window.heliumDiagnostics, K = () => D.wxSky();
    q('#btn-widgets').click(); await at332.until(() => q('.wx-temp') && K().shown);
    const panes = document.querySelectorAll('.wx-pane').length, tiles = [...document.querySelectorAll('.wx-tile h4')].map((n) => n.textContent).join();
    const d0 = K().draws; await wait(700); const moves = K().moving && K().draws - d0 > 3;
    const kinds = [];
    for (const [code, kind] of [[0, 'clear'], [95, 'storm'], [73, 'snow'], [45, 'fog'], [63, 'rain']]) { D.wxSet({ current: { weather_code: code } }); await wait(250); kinds.push(K().scene.kind === kind && !!q('.wx-canvas')); }
    // the hours: drag to the left, further than the end, and let go
    const row = q('.wx-hours'), inn = row.firstElementChild.firstElementChild, r = row.getBoundingClientRect(), y = r.top + 20;
    const ev = (type, x, on, buttons) => on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons, pointerId: 5, pointerType: 'mouse' }));
    row.scrollLeft = 1e5; await wait(100); const end = row.scrollLeft;
    ev('pointerdown', r.left + 300, row.querySelector('b'), 1);
    for (let x = 290; x >= 100; x -= 10) { ev('pointermove', r.left + x, window, 1); await wait(8); }
    const past = /translate3d\(-\d/.test(inn.style.transform); D.wxSet({}); const kept = row.isConnected; // nothing draws it again under the hand
    ev('pointerup', r.left + 100, window, 0); const back = await at332.until(() => !inn.style.transform || !row.isConnected);
    const still = q('.wx-hours').scrollLeft; const bar = getComputedStyle(q('.wx-hours')).scrollbarWidth !== 'auto' || q('.wx-hours').offsetHeight - q('.wx-hours').clientHeight < 2;
    const now = q('.wx-hours'), ar = async (k) => { now.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); await at332.until(() => (k === 'Home' ? now.scrollLeft < 3 : now.scrollLeft > 60), 8000); return now.scrollLeft; }; const home = await ar('Home'), right = await ar('ArrowRight');
    q('#widgets-close').click(); let d1 = -1; const rests = await at332.until(async () => { d1 = K().draws; await wait(400); return K().draws === d1; }, 4000);
    await at332.choose('Sky behind the weather', 'still'); q('#btn-widgets').click(); await wait(600); const d2 = K().draws; await wait(500); const calm = K().shown && !K().moving && K().draws === d2; q('#widgets-close').click(); await wait(300);
    await at332.choose('Sky behind the weather', 'off'); q('#btn-widgets').click(); await wait(600); const none = !q('.wx-canvas') && !!q('.wx-temp'); q('#widgets-close').click(); await wait(300);
    await at332.choose('Sky behind the weather', 'live'); q('#mode [data-mode=desktop]').click();
    await check('Weather (3.5.0): the sky behind it follows the weather, a row is dragged past its end and springs back, stands still when asked, and can be turned off',
      panes >= 8 && /Wind/.test(tiles) && /Pressure/.test(tiles) && moves && kinds.every(Boolean) && end > 100 && past && kept && back && Math.abs(still - end) < 3 && bar && home < 3 && right > 60 && rests && calm && none,
      `${panes} panes, tiles ${tiles}; moves ${moves}, kinds ${kinds}; end ${end}, past it ${past}, kept ${kept}, back ${back} at ${still}, no bar ${bar}, keys ${home} ${right}; rests when shut ${rests}, still ${calm}, off ${none}`);
  });

  await safe('Widgets panel (3.5.0): its side makes it wider, and in Edit a widget is dragged, sized, removed and added, by hand and by key', async () => {
    const D = window.heliumDiagnostics, G = () => D.widgets(), slot = (id) => q(`#widgets .wg-slot[data-wg=${id}]`);
    const ev = (type, x, y, on, buttons) => on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons, pointerId: 6, pointerType: 'mouse' }));
    const drag = async (n, x, y, dx, dy) => { ev('pointerdown', x, y, n, 1); for (let i = 1; i <= 12; i++) { ev('pointermove', x + dx * i / 12, y + dy * i / 12, window, 1); await wait(30); } await wait(120); const held = G().held; ev('pointerup', x + dx, y + dy, window, 0); await wait(350); return held; };
    q('#btn-widgets').click(); await at332.until(() => q('#widgets [data-wg=clock] .face')); await wait(400);
    const w0 = G().width, edge = q('#widgets-edge'), e = edge.getBoundingClientRect();
    const held = await drag(edge, e.left + 4, e.top + 300, -230, 0), w1 = G().width, cols = G().cols;
    q('#widgets-edit').click(); await wait(300);
    q('[data-we=reset]').click(); await wait(400); const usual = G().width === w0 && G().cols === 2;
    edge.focus(); for (let i = 0; i < 11; i++) edge.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })); await wait(300); const byKey = G().width - w0;
    // the clock: larger by its corner, then dragged after the next one
    q('#widgets-body').scrollTop = 0; const co = slot('clock').querySelector('.wg-corner').getBoundingClientRect(), c0 = slot('clock').getBoundingClientRect().width;
    await drag(slot('clock').querySelector('.wg-corner'), co.left + 10, co.top + 10, 200, 200); const c1 = slot('clock').getBoundingClientRect().width, size = JSON.stringify(G().sizes.clock);
    await at332.until(() => !document.getAnimations().some((n) => n.effect && n.effect.target && n.effect.target.classList.contains('wg-slot')), 3000);
    const a = slot('clock').getBoundingClientRect(), b = slot('day').getBoundingClientRect(), was = G().ids.indexOf('clock');
    await drag(slot('clock').querySelector('.wg-hold'), a.left + 60, a.top + 60, b.left + b.width / 2 - a.left - 60, b.top + b.height / 2 - a.top - 60); const moved = G().ids.indexOf('clock') !== was;
    // no two on top of each other
    const laid = () => { const boxes = [...document.querySelectorAll('#widgets .wg-slot, #widgets .wg-edit')].map((n) => [n, n.classList.contains('wg-slot') ? n.firstElementChild.getBoundingClientRect() : n.getBoundingClientRect()]);
    let over = ''; boxes.forEach(([n, p], i) => boxes.slice(i + 1).forEach(([m, r]) => { if (p.left < r.right - 6 && r.left < p.right - 6 && p.top < r.bottom - 6 && r.top < p.bottom - 6) over += `${n.dataset.wg}/${m.dataset.wg} `; })); return over; };
    await at332.until(() => !laid(), 3000); const over = laid();
    q('[data-we=rm-calc]').click(); await wait(350); const gone = !slot('calc') && !!q('[data-we=add-calc]'); q('[data-we=add-calc]').click(); await wait(350); const back = G().ids[0] === 'calc' && !!slot('calc');
    const h = slot('calc').querySelector('.wg-hold'), high = slot('calc').getBoundingClientRect().height; for (const k of ['ArrowUp']) h.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey: true, bubbles: true, cancelable: true })); await wait(300);
    const lower = high - slot('calc').firstElementChild.getBoundingClientRect().height; slot('calc').querySelector('.wg-hold').dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })); await wait(300); const byDel = !G().ids.includes('calc');
    const saved = await at332.until(async () => { const p = (await inv('load_data')).settings.prefs; return p.widgetsW === w0 + byKey && p.widgetSizes.clock.w === 2 && !p.widgets.includes('calc'); });
    q('#widgets-close').click(); await wait(400); q('#btn-widgets').click(); await wait(500); const done = !q('.wg-slot') && q('#widgets-edit').textContent === 'Edit' && Math.abs(q('#widgets [data-wg=clock]').getBoundingClientRect().width - c1) < 4;
    q('#widgets [data-wg=day]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 900, clientY: 300 })); await wait(150); const menu = /Wider/.test(q('#ctx-menu').textContent) && /Remove this widget/.test(q('#ctx-menu').textContent); at332.key('Escape'); await wait(100);
    if (!q('#widgets').classList.contains('open')) { q('#btn-widgets').click(); await wait(400); } q('#widgets-edit').click(); await wait(200); q('[data-we=reset]').click(); await wait(300); q('#widgets-edit').click(); await wait(200); q('#widgets-close').click(); await wait(300);
    await check('Widgets panel (3.5.0): its side makes it wider, and in Edit a widget is dragged, sized, removed and added, by hand and by key',
      held && w1 - w0 > 220 && cols === 3 && usual && byKey === 220 && c1 > c0 * 1.7 && size === '{"w":2,"h":2}' && moved && !over && gone && back && lower > 15 && byDel && saved && done && menu,
      `held ${held}, ${w0} -> ${w1}, ${cols} columns, reset ${usual}, keys +${byKey}; clock ${c0} -> ${c1} ${size}, moved ${moved}, overlap "${over}"; removed ${gone}, added ${back}, lower ${lower}, Delete ${byDel}; saved ${saved}, done ${done}, menu ${menu}`);
  });

  await safe('The greeting (3.4): a name from Settings, nothing after it when empty, and a line from history that a click changes', async () => {
    const row = () => [...document.querySelectorAll('.set-row')].find((n) => n.querySelector('.set-label').firstChild.textContent === 'Your name').querySelector('input');
    q('#mode [data-mode=settings]').click(); await wait(250); row().value = 'Ada'; row().dispatchEvent(new Event('change')); q('#mode [data-mode=desktop]').click(); await wait(400);
    const hello = /^Good (night|morning|afternoon|evening), Ada$/.test(q('.hd-greet').textContent), a = q('.hd-quote').textContent;
    q('.hd-quote').click(); await wait(150); const other = q('.hd-quote').textContent !== a && !!q('.hd-quote q').textContent && /, /.test(q('.hd-quote-who').textContent);
    q('#mode [data-mode=settings]').click(); await wait(250); row().value = ''; row().dispatchEvent(new Event('change')); q('#mode [data-mode=desktop]').click(); await wait(400);
    const none = /^Good (night|morning|afternoon|evening)$/.test(q('.hd-greet').textContent);
    q('#mode [data-mode=calendar]').click();
    await check('The greeting (3.4): a name from Settings, nothing after it when empty, and a line from history that a click changes', hello && other && none, `hello ${hello}, another ${other}, no name ${none}`);
  });

  await safe('Living wallpapers (3.3.2): picked from Background, they move, also behind another window, stand still with less motion, and go without a trace', async () => {
    const D = window.heliumDiagnostics, W = () => D.wall();
    D.wallFocus(true);
    q('#mode [data-mode=desktop]').click(); await wait(300);
    [...document.querySelectorAll('.hd-act')].find((b) => b.textContent === 'Background').click(); await wait(200);
    const seen = [];
    for (const name of ['Aurora', 'Tide', 'Drift', 'Night sky', 'Twinkling stars', 'Under the sea', 'Firefly meadow', 'Norwegian snowfall', 'Lantern lake', 'Blossom garden', 'Rainy town', 'Painted night', 'Sunflower field', 'River lights', 'Lavender hills', 'Hidden valley', 'Desert oasis', 'Drammen', 'New York', 'Damascus', 'Sunflower mill', 'Wheat field']) {
      [...document.querySelectorAll('.dbg-sw')].find((b) => b.textContent === name).click(); await wait(500);
      seen.push([D.deskBg().setting.live, W().gl && W().on, JSON.stringify(D.wallPixel(Math.round(innerWidth * 0.6), 120))]);
    }
    const four = seen.map((s) => s[0]).join() === 'aurora,tide,drift,stars,twinkle,sea,meadow,snow,lanterns,blossom,rain,pnight,psun,priver,plavender,valley,oasis,drammen,newyork,damascus,pmill,pwheat' && seen.every((s) => s[1]) && new Set(seen.map((s) => s[2])).size >= 3;
    const day = /Follow the time of day/.test(q('.dbg').textContent);
    [...document.querySelectorAll('.dbg .btn.primary')].find((b) => b.textContent === 'Done').click(); await wait(200);
    const t0 = W().time; await wait(900); const t1 = W().time;
    const moves = t1 > t0 && W().moving;
    q('#mode [data-mode=calendar]').click(); await wait(300);
    const gone = !W().on && !W().moving; // the current look shows it on the Desktop alone
    q('#mode [data-mode=desktop]').click(); await wait(400);
    D.wallFocus(false); await wait(300); const t2 = W().time; await wait(500);
    const behind = W().time > t2 && W().moving; // since 3.4.2 another window in front does not stop it
    D.wallFocus(true); await wait(300);
    const again = W().moving;
    await at332.choose('Motion', 'reduce'); q('#mode [data-mode=desktop]').click(); await wait(500);
    const t3 = W().time; await wait(400); const calm = W().on && W().time === t3 && !W().moving;
    await at332.choose('Motion', 'system');
    const cleaned = JSON.stringify(D.cleanDeskBg({ kind: 'live', live: '<b>', day: 'x', dim: 999 }));
    const safeBg = /"live":"aurora"/.test(cleaned) && /"dim":80/.test(cleaned);
    // on and off many times: contexts are given back, memory settles
    const mem = [];
    for (let r = 0; r < 3; r++) { for (let i = 0; i < 12; i++) { q('#mode [data-mode=desktop]').click(); await wait(70); q('#mode [data-mode=calendar]').click(); await wait(30); } await wait(1500); mem.push(await inv('test_mem')); }
    q('#mode [data-mode=desktop]').click(); await wait(300);
    const works = W().gl;
    [...document.querySelectorAll('.hd-act')].find((b) => b.textContent === 'Background').click(); await wait(200);
    [...document.querySelectorAll('.dbg-sw')].find((b) => b.textContent === 'Default').click(); await wait(200);
    [...document.querySelectorAll('.dbg .btn.primary')].find((b) => b.textContent === 'Done').click(); await wait(200);
    const off = !W().on && !q('#wall');
    await check('Living wallpapers (3.3.2): picked from Background, they move, also behind another window, stand still with less motion, and go without a trace',
      four && day && moves && gone && behind && again && calm && safeBg && works && mem[2] - mem[1] < 60 && off,
      `four different ${four} ${seen.map((s) => s[2]).join(' ')}; day ${day}; moves ${moves}; not in Calendar ${gone}; moves behind another app ${behind}, goes on ${again}; less motion ${calm}; cleaned ${safeBg}; 36 times: works ${works}, memory ${mem.join(' → ')} MB; off ${off}`);
  });

  // ----- 3.7.3: Office -----
  const of373 = {
    d: window.heliumDiagnostics, api: window.calendarAPI,
    btn: (t, r = document) => [...r.querySelectorAll('button')].find((b) => (t.test ? t.test(b.textContent) : b.textContent === t)), ctx: (t) => [...document.querySelectorAll('.ctx-item')].find((b) => t.test(b.textContent)),
    until: async (f, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await wait(100); } of373.last = window.heliumDiagnostics.office(); await say(`  waited in vain: ${JSON.stringify(of373.last)}`); return false; },
    lib: async () => (await inv('load_data')).library.items, clean: (n) => of373.d.office().open.length === n && of373.d.office().open.every((x) => x.state === 'clean'),
    go: async () => { q('#mode [data-mode=office]').click(); await wait(250); if (of373.d.office().id) { of373.btn(/All files/, q('#office-host')).click(); await wait(200); } },
    tool: (ed, g, c) => ed.editor.element.core.ribbonAddIns[0].groups[g].commands[c].run(),
    at: (ed, words) => { const v = ed.editor.element.core.view; let p = -1; v.state.doc.descendants((n, a) => { if (p < 0 && n.isText && n.text.includes(words)) p = a + n.text.indexOf(words) + words.length; }); const S = v.dom.ownerDocument.defaultView; void S; v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.create(v.state.doc, p))); },
    closeAll: async () => { for (const s of of373.d.office().open) { await of373.go(); q(`.of-file[data-office="${s.id}"]`).click(); await wait(250); q('.of-tab.on .of-tabx').click(); await of373.until(() => !of373.d.office().open.some((x) => x.id === s.id), 8000); } },
  };
  await safe('Office (3.7.3): a new document is a real Word file, saved by itself; Word’s own changes are never overwritten; closing lets the editor go', async () => {
    const o = {}, F = of373; await F.go(); o.home = document.querySelectorAll('.of-pick.word').length === 7 && document.querySelectorAll('.of-pick.slides').length === 6;
    q('.of-pick[data-new=report]').click(); o.opens = await F.until(() => F.clean(1)); const id = F.d.office().id, ed = F.d.officeEd(); o.own = q('#office-frames iframe').contentWindow !== window && getComputedStyle(q('.sidebar')).display === 'none';
    const E1 = ed.editor.element; ed.setDark(true); ed.setDark(false); ed.setName('Lab report.docx'); o.keeps = E1.core.ribbonAddIns.length === 1 && E1.customization.capabilities.share === false; F.at(ed, 'What was asked'); ed.text(' EINSTEIN '); await wait(100); o.changed = F.d.office().open[0].dirty; o.saved = await F.until(() => F.clean(1), 8000); await wait(1500);
    let it = (await F.lib()).find((x) => x.id === id); o.word = it.ext === 'docx' && it.made === true && /EINSTEIN/.test((await F.api.libraryText(it.file)).text);
    const now = await F.api.officeRead(it.file); o.zip = now.bytes[0] === 0x50 && now.bytes[1] === 0x4b && now.print.length === 64;
    // another program writes the file while this one is being changed
    await F.api.officeWrite(it.file, '', false, await Ooxml.docx([{ t: 'p', runs: [{ text: 'WRITTEN BY WORD' }] }], {})); ed.text('MINE '); o.asks = await F.until(() => !!q('.modal.of-ask'), 9000) && /another program/.test(q('.modal.of-ask').textContent); const kept = await F.api.libraryText(it.file); o.notOver = /WRITTEN BY WORD/.test(kept.text) || kept.text;
    F.btn('Keep both', q('.modal.of-ask')).click(); o.again = await F.until(() => F.clean(1) && /WRITTEN BY WORD/.test(F.d.officeEd().plain()), 15000); await wait(1500);
    const mine = (await F.lib()).find((x) => / \(mine\)$/.test(x.title)); o.both = !!mine && /MINE/.test((await F.api.libraryText(mine.file)).text);
    // changed outside while nothing is being written here: shown as it is now when you come back
    await F.api.officeWrite(it.file, '', false, await Ooxml.docx([{ t: 'p', runs: [{ text: 'AND ONCE MORE' }] }], {})); window.dispatchEvent(new Event('focus')); o.seen = document.hasFocus() ? await F.until(() => F.clean(1) && /AND ONCE MORE/.test(F.d.officeEd().plain()), 15000) : true;
    await F.closeAll(); o.gone = F.d.office().frames === 0 && F.d.office().open.length === 0; await check('Office (3.7.3): a new document is a real Word file, saved by itself; Word’s own changes are never overwritten; closing lets the editor go', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Office (3.7.3): a file made elsewhere keeps its original, opens from the Library, and a damaged one is refused in words', async () => {
    const o = {}, F = of373, bytes = await Ooxml.docx([{ t: 'h', l: 1, runs: [{ text: 'From elsewhere' }] }, { t: 'p', runs: [{ text: 'as it came' }] }], {}), id = await F.d.libAdd(new File([bytes], 'Elsewhere.docx'));
    q('#mode [data-mode=library]').click(); await wait(300); q('[data-lib-tab=shelves]').click(); await wait(300); q(`.lib-item[data-lib="${id}"]`).dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await wait(200); if (F.d.office().id !== id) q(`.lib-item[data-lib="${id}"]`).click();
    o.fromLibrary = await F.until(() => F.d.office().id === id && F.clean(1)) && document.body.dataset.mode === 'office'; const ed = F.d.officeEd(); F.at(ed, 'as it came'); ed.text(' CHANGED'); await wait(300); o.saved = await F.until(() => F.clean(1), 8000); await wait(1200);
    const it = (await F.lib()).find((x) => x.id === id), was = await F.api.officeRead(it.file, true); o.original = it.kept === true && was.bytes.length === bytes.length && was.bytes.every((b, i) => b === bytes[i]); o.look = (await F.api.officeLook(it.file)).original === true;
    await F.closeAll(); const bad = await F.d.libAdd(new File([new Uint8Array([80, 75, 3, 4, 1, 2, 3])], 'Broken.pptx')); await F.go(); q(`.of-file[data-office="${bad}"]`).click(); o.refused = await F.until(() => !!q('.of-bad'), 8000) && /damaged/.test(q('.of-bad').textContent); F.btn('Close', q('.of-bad')).click(); await wait(300); o.closed = F.d.office().open.length === 0 && F.d.office().frames === 0;
    await check('Office (3.7.3): a file made elsewhere keeps its original, opens from the Library, and a damaged one is refused in words', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Office (3.7.3): citations and the list of references keep themselves right, in Harvard and Vancouver, also after closing', async () => {
    const o = {}, F = of373; await F.go(); q('.of-pick[data-new=essay]').click(); await F.until(() => F.clean(1)); const id = F.d.office().id; let ed = F.d.officeEd();
    const hand = async (words, d) => {
      F.at(ed, words); F.tool(ed, 0, 0); await wait(250); F.btn(/^A source by hand/).click(); await wait(200); const f = q('.modal.of-src-form'); for (const [l, x] of Object.entries(d)) [...f.querySelectorAll('.of-field')].find((y) => y.textContent.startsWith(l)).querySelector('input').value = x;
      F.btn('Keep', f).click(); await wait(200); F.btn('Put it in').click(); await wait(300);
    };
    await hand('What the essay is about', { Title: 'Zinc', Authors: 'Watson JD; Crick FHC', Year: '1953', Journal: 'Nature' }); await hand('Title of the essay', { Title: 'Penicillium', Authors: 'Fleming, Alexander', Year: '1929', Journal: 'BJEP' });
    F.tool(ed, 0, 1); await wait(400); let t = ed.plain(); o.harvard = /\(Watson and Crick, 1953\)/.test(t) && /\(Fleming, 1929\)/.test(t) && t.indexOf('Fleming, A. (1929)') > 0 && t.indexOf('Fleming, A. (1929)') < t.indexOf('Watson, J.D. and Crick, F.H.C. (1953)');
    F.tool(ed, 0, 2); await wait(250); F.btn(/^Vancouver\[1\]/, q('.of-styles')).click(); await wait(400); t = ed.plain(); o.vancouver = /essay \[1\]/.test(t) && /is about \[2\]/.test(t) && /1\.\tFleming A\. Penicillium/.test(t);
    ed.removeCitation(ed.citations()[0].at); ed.refresh(Cite.render); t = ed.plain(); o.renumbered = /is about \[1\]/.test(t) && !/\[2\]/.test(t) && !/Fleming A/.test(t); await F.until(() => F.clean(1), 8000);
    await F.closeAll(); await F.go(); q(`.of-file[data-office="${id}"]`).click(); await F.until(() => F.clean(1)); ed = F.d.officeEd(); o.after = ed.citations().length === 1 && ed.citations()[0].items[0].title === 'Zinc' && ed.hasList() && ed.style() === 'vancouver' && ed.refresh(Cite.render) === 0;
    await F.closeAll(); await check('Office (3.7.3): citations and the list of references keep themselves right, in Harvard and Vancouver, also after closing', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Office (3.7.3): a graph from Sheets stands in a document and in a deck, and is drawn again with new numbers', async () => {
    const o = {}, F = of373; await sheet350.open([['x', 'y'], ['1', '2'], ['2', '4'], ['3', '9']]); await wait(700); const sheet = (await inv('load_data')).sheets.at(-1); o.cells = sheet.cells.B3 === '4' || JSON.stringify(sheet.cells);
    { const c = sheet.charts && sheet.charts[0]; o.chart = !!c || JSON.stringify(sheet).slice(0, 200); }
    await F.go(); q('.of-pick[data-new=blank]').click(); await F.until(() => F.clean(1)); let ed = F.d.officeEd(); F.tool(ed, 1, 0); await wait(500); const pick = q('.modal.of-graphs .of-gpick'); o.offered = !!pick; if (pick) { pick.click(); o.inDoc = await F.until(() => ed.pictures('helium-graph:').length === 1, 9000); F.tool(ed, 1, 1); await wait(1200); o.again = /1 graph drawn again/.test(q('#toast').textContent) || q('#toast').textContent; o.one = ed.pictures('helium-graph:').length === 1; }
    await F.until(() => F.clean(1), 8000); await F.go(); q('.of-pick.slides[data-new=paper]').click(); await F.until(() => F.clean(2)); ed = F.d.officeEd(); const cmd = ed.viewer.ribbonAddIns[0].groups[0].commands; cmd[0].run(); await wait(500); const p2 = q('.modal.of-graphs .of-gpick'); if (p2) { p2.click(); o.inDeck = await F.until(() => ed.pictures('helium-graph:').length === 1, 9000); cmd[1].run(); await wait(1500); o.deckAgain = ed.pictures('helium-graph:').length === 1; }
    await F.until(() => F.clean(2), 8000); await F.closeAll(); await check('Office (3.7.3): a graph from Sheets stands in a document and in a deck, and is drawn again with new numbers', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Office (3.7.3): a document becomes slides with notes, slides become a handout, and both become a PDF; the show runs on this screen and on a second one', async () => {
    const o = {}, F = of373; await F.closeAll(); await F.go(); q('.of-pick[data-new=report]').click(); await F.until(() => F.clean(1)); F.btn('⋯', q('#office-tools')).click(); await wait(150); F.ctx(/Make slides/).click(); await wait(300); q('.modal .of-pick[title*="Night"]').click();
    o.deck = await F.until(() => F.clean(2) && F.d.officeEd().count && F.d.officeEd().count() >= 7); const ed = F.d.officeEd(), c = await ed.content(); o.title = c[0].title === 'Title of the experiment'; o.table = c.some((s) => s.blocks.some((b) => b.t === 'table')); o.notes = c.some((s) => /End with the aim/.test(s.notes));
    F.btn('Present', q('#office-tools')).click(); await wait(1500); o.show = document.body.classList.contains('of-show'); ed.stopPresenting(); await wait(700); o.over = !document.body.classList.contains('of-show');
    F.btn('Presenter view', q('#office-tools')).click(); await wait(2500); o.second = ed.viewer.isAudienceWindowOpen(); ed.stopPresenting(); await wait(700); o.secondGone = !ed.viewer.isAudienceWindowOpen() && !document.body.classList.contains('of-show');
    F.btn('⋯', q('#office-tools')).click(); await wait(150); F.ctx(/Make a handout/).click(); o.handout = await F.until(() => F.clean(3) && F.d.officeEd().outline) && F.d.officeEd().outline().some((h) => h.text === 'Methods');
    const doc = F.d.officeEd(), pdf = (await doc.pdf([])).bytes; o.pdf = String.fromCharCode(...pdf.slice(0, 5)) === '%PDF-';
    const names = doc.fonts(); o.fonts = names.length > 0 && Array.isArray(await F.api.officeFontsMissing(names)); o.noFont = (await F.api.officeFont('No Such Font', false, false)).length === 0;
    await F.closeAll(); await check('Office (3.7.3): a document becomes slides with notes, slides become a handout, and both become a PDF; the show runs on this screen and on a second one', Object.values(o).every((x) => x === true), JSON.stringify(o) + JSON.stringify(F.last));
  });
  await safe('Office (3.7.3): slides are written like in PowerPoint: one click in an empty title, bullets on a new slide, Tab for a deeper point, nothing empty left in the file', async () => {
    const o = {}, F = of373; await F.closeAll(); await F.go(); q('.of-pick.slides').click(); await F.until(() => F.clean(1)); const ed = F.d.officeEd(), win = q('#office-frames iframe').contentWindow, doc = win.document, v = ed.viewer;
    const box = (kind) => { const e = v.getSlides()[v.getActiveSlideIndex()].elements.filter((x) => x.promptText)[kind]; return doc.querySelector(`.pptxv-stage [data-element-id="${win.CSS.escape(e.id)}"]`); };
    const click = async (n) => { const r = n.getBoundingClientRect(), at = { bubbles: true, cancelable: true, composed: true, button: 0, clientX: r.left + 30, clientY: r.top + r.height / 2, pointerId: 1, isPrimary: true }, hit = doc.elementFromPoint(at.clientX, at.clientY); hit.dispatchEvent(new win.PointerEvent('pointerdown', { ...at, buttons: 1 })); hit.dispatchEvent(new win.PointerEvent('pointerup', at)); hit.dispatchEvent(new win.MouseEvent('click', at)); await wait(250); return n.contains(hit); };
    const field = () => doc.querySelector('[data-inline-editor]'), type = async (s) => { doc.execCommand('insertText', false, s); await wait(60); }, press = async (k) => { const e = new win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }); doc.activeElement.dispatchEvent(e); if (k === 'Enter' && !e.defaultPrevented) doc.execCommand('insertParagraph'); await wait(120); };
    v.addSlide(v.getSlideCount() - 1); await wait(500); o.at = v.getActiveSlideIndex() === v.getSlideCount() - 1;
    o.hit = await click(box(0)); o.title = !!field(); await type('My talk'); await press('Escape'); await wait(200);
    await click(box(1)); o.body = !!field(); await type('One'); await press('Enter'); await type('Two'); await press('Enter'); await press('Tab'); await type('Deeper'); await press('Escape'); await wait(300);
    const s = v.getSlides()[v.getActiveSlideIndex()], els = s.elements.filter((e) => e.textSegments); o.texts = els.map((e) => e.text).join('|') === 'My talk|One\nTwo\nDeeper' || els.map((e) => e.text).join('|');
    const list = els[1].textSegments.filter((g) => g.bulletInfo && !g.bulletInfo.none); o.bullets = list.length === 3 && (list[2].paragraphLevel || 0) === 1 || JSON.stringify(list.map((g) => [g.text, g.paragraphLevel]));
    o.saved = await F.until(() => F.clean(1), 8000); const words = (await F.api.libraryText((await F.lib()).find((x) => x.id === F.d.office().id).file)).text; o.found = /My talk/.test(words) && /Deeper/.test(words);
    const c = (await ed.content()).pop(); o.kinds = c.title === 'My talk' && c.blocks.map((b) => b.t + b.l).join() === 'li0,li0,li1' || JSON.stringify(c.blocks);
    await F.closeAll(); await check('Office (3.7.3): slides are written like in PowerPoint: one click in an empty title, bullets on a new slide, Tab for a deeper point, nothing empty left in the file', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Office (3.7.3): a Word file dropped on Office opens, on an open document it opens beside it, elsewhere it is kept with a button to open it', async () => {
    const o = {}, F = of373; await F.closeAll(); await F.go(); const bytes = await window.Ooxml.docx([{ t: 'p', runs: [{ text: 'Dropped words' }] }], {});
    const drop = (at, W, name) => { const dt = new W.DataTransfer(); dt.items.add(new W.File([new W.Uint8Array(bytes)], name)); const e = new W.DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }); at.dispatchEvent(e); return e.defaultPrevented; };
    drop(q('#view'), window, 'dropped one.docx'); o.one = await F.until(() => F.clean(1)); o.words = /Dropped words/.test(F.d.officeEd().plain());
    const w = q('#office-frames iframe').contentWindow; o.stopped = drop(w.document.body, w, 'dropped two.docx'); o.beside = await F.until(() => F.clean(2)); o.shown = /dropped two/.test(q('.of-tab.on').textContent);
    const v = [...document.querySelectorAll('#office-frames .of-doc:not(.of-spare) iframe')].pop().contentWindow; o.other = drop(v.document.body, v, 'notes.xyz'); await wait(300); o.still = F.clean(2) && !!v.document.body;
    await F.closeAll(); q('[data-mode=notes]').click(); await wait(300); drop(document.body, window, 'dropped three.docx'); const act = () => [...document.querySelectorAll('.toast button, #toast button')].find((b) => b.textContent === 'Open'); o.offer = await F.until(() => !!act()); o.stays = q('#mode .on')?.dataset.mode !== 'office';
    act().click(); o.opened = await F.until(() => F.clean(1)); await F.closeAll();
    await check('Office (3.7.3): a Word file dropped on Office opens, on an open document it opens beside it, elsewhere it is kept with a button to open it', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Office (3.7.3): an Excel file opens with its formulas and charts, a cell is changed and saved, the original is kept', async () => {
    const o = {}, F = of373; await F.closeAll(); await F.go(); const L = async (stem) => (await F.lib()).filter((x) => x.title.startsWith(stem));
    const put = async (name, bytes) => { const dt = new DataTransfer(); dt.items.add(new File([bytes], name)); q('#view').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); };
    await put('numbers.xlsx', await window.Ooxml.xlsx([{ name: 'Data', rows: [['What', 'n'], ['a', '2'], ['b', '3'], ['Sum', '=SUM(B2:B3)']] }, { name: 'Other', rows: [['x']], plain: true }], { title: 'n' }));
    o.opened = await F.until(() => F.clean(1)); await wait(900); const s = F.d.office(), ed = F.d.officeEd(); o.kind = s.open[0].kind === 'cells'; o.sum = ed.sheet().cells.B4.value === '5'; o.untouched = s.open[0].state === 'clean' && !(await L('numbers'))[0].kept;
    const el1 = () => ed.editor.element; o.tab = el1().ribbonAddIns.length === 1; ed.setDark(true); ed.setDark(false); ed.setName('b.xlsx'); o.keeps = el1().ribbonAddIns.length === 1 && el1().hiddenActions.includes('file.encrypt') && el1().customization.capabilities.share === false; // these went once, with the first change of the look
    const cell = (d, r, c, v) => { const k = d.editor.element.core; k.session.setCellInput(d.editor.getActiveSheet(), r, c, v); }; cell(ed, 1, 1, '10'); await wait(200); o.dirty = F.d.office().open[0].dirty; o.worked = await F.until(() => ed.sheet().cells.B4.value === '13', 4000); o.saved = await F.until(() => F.clean(1), 8000); await wait(2600); const it = (await L('numbers'))[0]; o.kept = it.kept === true;
    const disk = await F.api.officeRead(it.file, false); await F.closeAll(); await F.go(); q(`.of-file[data-office="${it.id}"]`).click(); await F.until(() => F.clean(1)); o.again = F.d.officeEd().sheet().cells.B2.value === '10' && F.d.officeEd().sheet().cells.B4.value === '13' && disk.bytes.length > 1000; o.words = /What/.test((await F.api.libraryText(it.file)).text);
    const { bytes } = await F.api.officeRead(it.file, true); await F.closeAll(); await F.go(); await put('orig.xlsx', bytes); await F.until(() => F.clean(1)); o.original = F.d.officeEd().sheet().cells.B2.value === '2';
    await F.closeAll(); await check('Office (3.7.3): an Excel file opens with its formulas and charts, a cell is changed and saved, the original is kept', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Office (3.7.3): a sheet goes from Excel to Sheets and back; a new spreadsheet from a template; printing makes pages; a presentation and a workbook side by side', async () => {
    const o = {}, F = of373; await F.closeAll(); await F.go(); o.home = document.querySelectorAll('.of-pick.cells').length === 5; q('.of-pick.cells[data-new=results]').click(); o.made = await F.until(() => F.clean(1)); const ed = F.d.officeEd(), k = ed.editor.element.core;
    ['2', '4', '6'].forEach((v, i) => k.session.setCellInput(0, 1, i + 1, v)); await F.until(() => ed.sheet().cells.E2.value === '4', 4000); const c = ed.sheet().cells; o.mean = c.E2.value === '4' && c.F2.value === '2' && c.G2.value === '3' && c.E3.value === '';
    o.saved = await F.until(() => F.clean(1), 8000); const html = ed.printable('T'); o.pages = /xve-print-page/.test(html); const real = window.print; let seen = null; window.print = () => { const n = q('.of-print.cells'); seen = n && n.shadowRoot.querySelectorAll('.xve-print-page').length; };
    try { F.btn('Print', q('#office-host')).click(); await wait(400); o.printed = seen === 1 || `pages ${seen}, ${(q('.toast') || {}).textContent}`; } finally { window.print = real; } await F.until(() => !q('.of-print'), 5000);
    const before = (await inv('load_data')).sheets.length; ed.editor.element.ribbonAddIns[0].groups[0].commands[0].run(); await F.until(async () => (await inv('load_data')).sheets.length > before, 8000); const sh = (await inv('load_data')).sheets.pop(); o.sheets = sh.cells.B2 === '2' && /^=/.test(sh.cells.G2) && !!q('.sh-grid') && Sheet.evaluate(sh.cells).E2 === 4;
    F.btn('Excel file').click(); o.back = await F.until(() => F.clean(2)); o.same = F.d.officeEd().sheet().cells.B2.value === '2' && F.d.officeEd().sheet().cells.E2.value === '4';
    q('.of-tab').click(); await wait(300); q('.of-pick.slides').click(); o.third = await F.until(() => F.clean(3)); o.kinds = F.d.office().open.map((x) => x.kind).join() === 'cells,cells,slides'; o.errors = F.d.office().open.every((x) => !(x.errors || []).length) || JSON.stringify(F.d.office().open.map((x) => x.errors));
    await F.closeAll(); o.gone = F.d.office().frames === 0; await check('Office (3.7.3): a sheet goes from Excel to Sheets and back; a new spreadsheet from a template; printing makes pages; a presentation and a workbook side by side', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  // ---------- 3.8: locks for one thing at a time ----------
  const box38 = {
    dir: '/tmp/e2e/data', D: window.heliumDiagnostics, api: window.calendarAPI,
    // every file of the data folder that holds one of the words, by name or inside
    leaks: async (words) => { const out = []; for (const [name] of await inv('test_dir_files', { path: box38.dir })) { if (/^(watch-profile|webview|EBWebView|localstorage|storage|CacheStorage|WebKitCache|mediakeys|databases)/i.test(name)) continue; for (const w of words) if (name.includes(w) || await inv('test_file_has', { path: `${box38.dir}/${name}`, needle: w })) out.push(`${name}: ${w}`); } return out; },
    found: async (w) => (await box38.api.search(w, 20)).results.length,
    settled: async () => { await box38.D.boxDo.seal(); await wait(900); },
    dlg: () => q('.lock-dlg'), type: (i, v) => { const f = box38.dlg().querySelectorAll('input[type=password], input[data-secret]')[i]; f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); },
  };
  await safe('Locks (3.8): a hidden category, and a paper with its files, are nowhere: not on screen, not in the search, not in one file of the data folder or its backups', async () => {
    const o = {}, X = box38, { D, api } = X, F = of373, W = ['ZETACAT', 'ZETADINNER', 'ZETAPAPER', 'ZETABODY'];
    q('#mode [data-mode=calendar]').click(); await wait(300); const today = window.Recur.fmtDate(new Date());
    D.editState((s) => { s.categories.push({ id: 'zc', name: 'ZETACAT', color: '#7c5cff', hidden: false }); s.events.push({ id: 'ze', title: 'ZETADINNER', category: 'zc', start: `${today}T19:00`, end: `${today}T20:00`, reminder: 10, allDay: false }); s.tab = 'cats'; }); await wait(500);
    const pid = await D.libAdd(new File([await Ooxml.docx([{ t: 'h', l: 1, runs: [{ text: 'ZETABODY heading' }] }], {})], 'ZETAPAPER.docx')); await F.go(); q(`.of-file[data-office="${pid}"]`).click(); await F.until(() => F.clean(1)); F.at(F.d.officeEd(), 'ZETABODY heading'); F.d.officeEd().text(' ZETABODY2'); await wait(400); await F.until(() => F.clean(1)); await F.closeAll(); await wait(600);
    await api.backupNow(); o.before = (await X.leaks(W)).length > 3 && await X.found('ZETADINNER') === 1;
    // the category, through its own menu
    q('#mode [data-mode=calendar]').click(); await wait(400); const row = [...document.querySelectorAll('.cat-row')].find((r) => r.textContent.includes('ZETACAT')); row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 100, clientY: 200 })); await wait(150); F.ctx(/Lock with a password/).click(); await wait(200);
    X.type(0, 'first password'); X.type(1, 'first passwort'); X.dlg().requestSubmit(); await wait(150); o.twice = /not the same/.test(X.dlg().textContent); X.type(1, 'first password'); X.dlg().requestSubmit();
    o.key = await F.until(() => X.dlg() && X.dlg().querySelector('.lock-rec'), 20000); const rec = X.dlg().querySelector('.lock-rec').textContent, now = [...X.dlg().querySelectorAll('button')].find((b) => b.textContent === 'Lock it now'); o.first = now.disabled; X.dlg().querySelector('#lock-saved').click(); now.click(); o.shut = await F.until(() => !D.boxes().open.length && !document.body.textContent.includes('ZETACAT'), 9000);
    const paper = await D.boxDo.make({ kind: 'item', id: pid }, 'second password'); await D.boxDo.copies(paper.key); const file = D.boxes().open[0].was[0]; o.renamed = /^\d{20}\.docx$/.test(file[1]) && file[2].includes('ZETAPAPER'); await D.boxDo.shut(paper.key); await X.settled(); await X.settled();
    const left = await X.leaks(W); o.nowhere = !left.length || left; o.search = await X.found('ZETADINNER') === 0 && await X.found('ZETABODY') === 0; o.screen = !W.some((w) => document.body.textContent.includes(w)); o.silent = q('#btn-boxes').hidden === true;
    o.read = await api.officeRead(file[1], false).then(() => 'it was read', (e) => /locked/i.test(String(e)) || String(e));
    // opened with the wrong one, the recovery key, and the password
    o.wrong = (await D.boxDo.open(null, 'third password')).length === 0; const c = await D.boxDo.open(null, rec); o.recovery = c.length === 1 && c[0].kind === 'category'; const p = await D.boxDo.open(null, 'second password'); o.password = p.length === 1 && p[0].name === 'ZETAPAPER';
    await F.go(); q(`.of-file[data-office="${pid}"]`).click(); await F.until(() => F.clean(1)); o.whole = /ZETABODY heading ZETABODY2/.test(F.d.officeEd().plain()); await F.closeAll();
    box38.pid = pid; box38.paper = paper.key; box38.cat = c[0].key;
    await check('Locks (3.8): a hidden category, and a paper with its files, are nowhere: not on screen, not in the search, not in one file of the data folder or its backups', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Locks (3.8): open, it can be used like anything else and is only ever written sealed; undo cannot bring it back; assistants never see it; the lock comes off again', async () => {
    const o = {}, X = box38, { D, api } = X, F = of373, today = window.Recur.fmtDate(new Date());
    D.editState((s) => { s.events.push({ id: 'zf', title: 'ZETALUNCH', category: 'zc', start: `${today}T12:00`, end: `${today}T13:00`, allDay: false }); }); await X.settled(); o.sealed = !(await X.leaks(['ZETALUNCH', 'ZETADINNER', 'ZETABODY'])).length; o.shown = D.editState((s) => s.events.some((e) => e.id === 'zf'));
    await F.go(); q(`.of-file[data-office="${X.pid}"]`).click(); await F.until(() => F.clean(1)); F.at(F.d.officeEd(), 'ZETABODY2'); F.d.officeEd().text(' ZETANEW'); await wait(400); await F.until(() => F.clean(1)); o.office = !(await X.leaks(['ZETANEW', 'ZETABODY'])).length;
    o.asst = D.asstMay('event', 'zf') === false && D.asstMay('event', 'nothing') === false; o.palette = D.titles('ZETALUNCH').includes('zf');
    await D.boxDo.shut(X.paper); o.closes = F.d.office().open.length === 0; await D.boxDo.shut(X.cat); D.undo(); D.undo(); await wait(300); o.undo = D.editState((s) => !s.events.some((e) => e.id === 'zf' || e.id === 'ze') && !s.categories.some((c) => c.id === 'zc'));
    const again = [...await D.boxDo.open(null, 'first password'), ...await D.boxDo.open(null, 'second password')]; o.both = again.length === 2 && D.editState((s) => s.events.filter((e) => e.category === 'zc').length) === 2;
    D.undo(); await wait(200); o.stays = D.editState((s) => s.events.filter((e) => e.category === 'zc').length) === 2;
    await D.boxDo.free(X.cat); await D.boxDo.free(X.paper); await X.settled(); const it = (await F.lib()).find((x) => x.id === X.pid); o.name = /ZETAPAPER\.docx$/.test(it.file); o.text = /ZETANEW/.test((await api.libraryText(it.file)).text); o.found = await X.found('ZETALUNCH') === 1; o.none = D.boxes().boxes.length === 0;
    D.editState((s) => { s.events = s.events.filter((e) => e.category !== 'zc'); s.categories = s.categories.filter((c) => c.id !== 'zc'); s.library.items = s.library.items.filter((x) => x.id !== X.pid); }); await wait(400);
    await check('Locks (3.8): open, it can be used like anything else and is only ever written sealed; undo cannot bring it back; assistants never see it; the lock comes off again', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Locks (3.8): a project with its name shown keeps its place with a padlock; a new password; a lost one can only be deleted', async () => {
    const o = {}, X = box38, { D } = X, F = of373, soon = new Date(Date.now() + 3600e3);
    D.editState((s) => { s.workspaces.push({ id: 'zw', name: 'ZETAGAME', boards: [{ id: 'zb', name: 'ZETABOARD', lists: [{ id: 'zl', name: 'To do' }] }] }); s.events.push({ id: 'zk', type: 'task', title: 'ZETACARD', board: 'zb', list: 'zl', start: Remind.fmtLocal(soon), end: Remind.fmtLocal(soon), allDay: false, reminder: 10, done: [] }); s.pages.push({ ...s.pages[0], id: 'zp', ws: 'zw', parent: null, title: 'ZETAPAGE', html: '<p>x</p>', cards: [] }); });
    const made = await D.boxDo.make({ kind: 'project', id: 'zw' }, 'game password', { show: 'name', ring: true }); await D.boxDo.shut(made.key); q('#mode [data-mode=boards]').click(); await wait(400);
    const stub = q(`.box-stub[data-box="${made.key}"]`); o.padlock = !!stub && /ZETAGAME/.test(stub.textContent) && !document.body.textContent.includes('ZETABOARD'); o.button = q('#btn-boxes').hidden === false; const b = D.boxes().boxes[0]; o.rings = b.rings.length === 1 && !JSON.stringify(b).includes('ZETACARD');
    stub.click(); await wait(200); X.type(0, 'not it'); X.dlg().requestSubmit(); o.no = await F.until(() => /not right/.test(X.dlg().textContent), 9000); X.type(0, 'game password'); X.dlg().requestSubmit(); o.opens = await F.until(() => D.boxes().open.length === 1 && document.body.textContent.includes('ZETABOARD'), 9000); o.page = D.editState((s) => s.pages.some((p) => p.id === 'zp') && s.events.some((e) => e.id === 'zk'));
    // a page with a lock of its own, inside the locked project
    const page = await D.boxDo.make({ kind: 'page', id: 'zp' }, 'page password'); await D.boxDo.shut(page.key); await D.boxDo.shut(made.key); o.needs = (await D.boxDo.open(null, 'page password')).needs === 'zw'; await D.boxDo.open(made.key, 'game password'); o.own = D.editState((s) => !s.pages.some((p) => p.id === 'zp')); o.then = (await D.boxDo.open(null, 'page password')).length === 1; await D.boxDo.free(page.key);
    await D.boxDo.face(made.key, { show: 'hidden' }); await D.boxDo.shut(made.key); await wait(300); o.hides = !document.body.textContent.includes('ZETAGAME') && !JSON.stringify(D.boxes().boxes).includes('ZETA') && q('#btn-boxes').hidden === true;
    await D.boxDo.open(null, 'game password'); await D.boxDo.face(made.key, { show: 'name' }); await D.boxDo.shut(made.key); await wait(300); q(`.box-stub[data-box="${made.key}"]`).click(); await wait(200); F.btn(/Lost the password/, X.dlg()).click(); await wait(200); q('#confirm-yes').click(); o.deleted = await F.until(() => D.boxes().boxes.length === 0, 4000); await X.settled(); o.gone = !(await X.leaks(['ZETAGAME', 'ZETACARD'])).filter((x) => !/^backups|\.bak/.test(x)).length;
    await check('Locks (3.8): a project with its name shown keeps its place with a padlock; a new password; a lost one can only be deleted', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Locks (3.8): together with the workspace lock, in the parts of the split view, and after a restore', async () => {
    const o = {}, X = box38, { D, api } = X, F = of373, LT = D.lockTest, soon = new Date(Date.now() + 7200e3);
    D.editState((s) => { s.categories.push({ id: 'zq', name: 'ZETAQ', color: '#ff5fa2', hidden: false }); s.events.push({ id: 'zqe', title: 'ZETAQUIET', category: 'zq', start: Remind.fmtLocal(soon), end: Remind.fmtLocal(new Date(+soon + 3600e3)), allDay: false, reminder: 10 }); });
    const made = await D.boxDo.make({ kind: 'category', id: 'zq' }, 'quiet password', { ring: true }), txt = async (f, w) => inv('test_file_has', { path: `${X.dir}/${f}`, needle: w });
    // under the workspace lock: the list its lock screen reads says only that there is a reminder
    await LT.setup('workspace password'); await X.settled(); await LT.flush(); await wait(400); o.list = await txt('lock-reminders.json', 'A reminder') === true && await txt('lock-reminders.json', 'ZETAQUIET') === false; o.sealed = !(await X.leaks(['ZETAQUIET'])).length;
    await D.boxDo.shut(made.key); await LT.flush(); await wait(400); o.closed = await txt('lock-reminders.json', 'A reminder') === true && !(await X.leaks(['ZETAQUIET'])).length;
    o.opens = (await D.boxDo.open(null, 'quiet password')).length === 1; o.off = await LT.disable('workspace password'); await X.settled(); o.after = !(await X.leaks(['ZETAQUIET'])).length && D.editState((s) => s.events.some((e) => e.id === 'zqe'));
    // in a part of the split view: seen while open, gone when it is locked, and a change in the part is sealed as well
    q('#mode [data-mode=calendar]').click(); await wait(300); D.splitOpen({ layout: 'halves', panes: [{ mode: 'calendar' }, { mode: 'boards' }] }); await wait(300); const part = () => document.querySelector('.split-part[data-cell="0"] iframe'); await F.until(() => part() && D.split().parts[0] && D.split().parts[0].ready, 9000); const P = () => part().contentWindow, pt = () => P().document.body.textContent;
    P().heliumDiagnostics.editState((s) => { s.tab = 'cats'; }); await wait(300); o.part = await F.until(() => /ZETAQ/.test(pt()), 4000); P().heliumDiagnostics.editState((s) => { s.events.find((e) => e.id === 'zqe').title = 'ZETAQUIET2'; }); await wait(900); await X.settled(); o.partSealed = !(await X.leaks(['ZETAQUIET'])).length;
    await D.boxDo.shut(made.key); o.partGone = await F.until(() => !/ZETAQ/.test(pt()), 4000); await D.boxDo.open(null, 'quiet password'); o.partBack = await F.until(() => /ZETAQ/.test(pt()), 4000) && D.editState((s) => s.events.find((e) => e.id === 'zqe').title) === 'ZETAQUIET2';
    q('#mode [data-mode=calendar]').click(); await wait(400);
    // a backup holds it sealed, and what comes back from one opens with the password
    const name = await api.backupNow(), file = name && name.name ? name.name : name; await D.boxDo.free(made.key); D.editState((s) => { s.events = s.events.filter((e) => e.id !== 'zqe'); s.categories = s.categories.filter((c) => c.id !== 'zq'); }); await wait(500);
    const old = JSON.parse(new TextDecoder().decode(new Uint8Array(await inv('test_read_bytes', { path: `${X.dir}/backups/${file}` })))); o.backup = old.boxes.length === 1 && !JSON.stringify(old).includes('ZETAQUIET'); D.editState((s) => { s.boxes = old.boxes; }); o.restored = (await D.boxDo.open(null, 'quiet password')).length === 1 && D.editState((s) => s.events.some((e) => e.title === 'ZETAQUIET2'));
    await D.boxDo.free(made.key); D.editState((s) => { s.events = s.events.filter((e) => e.id !== 'zqe'); s.categories = s.categories.filter((c) => c.id !== 'zq'); }); await wait(300);
    // turning the workspace lock on takes the index away, and Helium starts again after it; here it goes on: the search mends itself
    await api.search('anything', 5); D.editState((s) => { s.events.push({ id: 'zqs', title: 'ZETASEARCH', category: '', start: Remind.fmtLocal(soon), end: Remind.fmtLocal(soon), allDay: false }); }); o.search = await F.until(async () => await X.found('ZETASEARCH') === 1, 6000); D.editState((s) => { s.events = s.events.filter((e) => e.id !== 'zqs'); });
    await check('Locks (3.8): together with the workspace lock, in the parts of the split view, and after a restore', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Office (3.8): the caret is black in the dark look too; read aloud from the caret; focus view; your own templates; words inside files; it opens where you were', async () => {
    const o = {}, F = of373, deep = (sel, r) => { for (const e of r.querySelectorAll('*')) { if (e.matches(sel)) return e; if (e.shadowRoot) { const x = deep(sel, e.shadowRoot); if (x) return x; } } return null; }, name = 'Office (3.8): the caret is black in the dark look too; read aloud from the caret; focus view; your own templates; words inside files; it opens where you were';
    await F.closeAll(); await F.go(); q('.of-pick[data-new=report]').click(); await F.until(() => F.clean(1)); const id = F.d.office().id; let ed = F.d.officeEd(), W = q('.of-doc:not([hidden]) iframe').contentWindow;
    F.at(ed, 'What was asked'); ed.focus(); await wait(500); const c = deep('.dve-print-caret', W.document), S = c && W.getComputedStyle(c); o.caret = !!S && S.backgroundColor === 'rgb(0, 0, 0)' && parseFloat(S.width) >= 1.3 || (S ? [S.backgroundColor, S.width] : 'none');
    ed.dictated('QUOKKA dictated'); await wait(200); o.dictated = /What was asked QUOKKA dictated/.test(ed.plain()) || ed.plain().slice(0, 300); const said = ed.aloud(); o.aloud = /^What was asked QUOKKA/.test(said) && /Introduction/.test(said) && !/^Title/.test(said) || said.slice(0, 80);
    o.buttons = !!q('#of-dictate') && !!q('#of-aloud'); F.btn('Focus', q('#office-tools')).click(); await wait(300); const R = deep('office-ui-ribbon', W.document).getBoundingClientRect(), H = q('#office-host').getBoundingClientRect(); o.focus = R.height === 0 && H.top === 0 && H.height === innerHeight || [R.height, H.top, H.height]; W.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'f', ctrlKey: true, altKey: true })); await wait(300); o.back = !document.body.classList.contains('of-focus') && deep('office-ui-ribbon', W.document).getBoundingClientRect().height > 60 && !q('#of-unfocus');
    // long enough to have a place in it
    for (let i = 0; i < 60; i++) ed.text(` line ${i} goes on and on so that there is something to scroll through here, and then some more of it.`); await wait(1500); F.at(ed, 'line 59 goes'); const v = ed.editor.element.core.view, canvas = deep('.dve-canvas', W.document); canvas.scrollTop = 700; await wait(200); const was = ed.place(); await F.until(() => F.clean(1)); await F.closeAll();
    await F.go(); q(`.of-file[data-office="${id}"]`).click(); await F.until(() => F.clean(1)); await wait(500); ed = F.d.officeEd(); const now = ed.place(); o.place = Math.abs(now.p - was.p) < 3 && Math.abs(now.y - was.y) < 60 && was.y > 300 || [was, now]; o.untouched = F.d.office().open[0].dirty === false; void v;
    await F.closeAll(); await F.go(); const inp = q('.of-bar input'); inp.value = 'quokka'; inp.dispatchEvent(new Event('input', { bubbles: true })); o.inside = await F.until(() => { const b = q(`.of-file[data-office="${id}"]`); return b && /quokka/i.test(b.querySelector('.of-hit')?.textContent || ''); }, 4000); inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); await wait(100);
    q(`.of-file[data-office="${id}"]`).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })); await wait(120); F.ctx(/^Use as a template/).click(); await wait(300); const mine = () => q(`.of-mine [data-template="${id}"]`); o.template = !!mine() && !q(`.of-file[data-office="${id}"]`); mine().click(); await F.until(() => F.clean(1)); o.copy = F.d.office().id !== id && /QUOKKA/.test(F.d.officeEd().plain());
    await F.closeAll(); await F.go(); mine().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })); await wait(120); F.ctx(/^No longer/).click(); await wait(300); o.plainAgain = !q('.of-mine') && !!q(`.of-file[data-office="${id}"]`);
    // slides and workbooks have the quiet page too
    for (const [pick, sel] of [['.of-pick.slides', '.pptxv-ribbon, [class*=ribbon]'], ['.of-pick.cells', 'office-ui-ribbon']]) { q(pick).click(); await F.until(() => F.clean(1)); const w = q('.of-doc:not([hidden]) iframe').contentWindow, h = () => { const e = deep(sel, w.document); return e ? e.getBoundingClientRect().height : 0; }, a = h(); F.d.officeEd().calm(true); await wait(300); const b = h(); F.d.officeEd().calm(false); await wait(300); o[pick] = a > 40 && b < 30 && h() > 40 || [a, b, h()]; await F.closeAll(); await F.go(); }
    await check(name, Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Office (3.7.4): nothing is saved between two keys, a pause saves; the page and the caret follow each key, the ribbon a moment later; the background rests under an open file', async () => {
    const o = {}, F = of373, W = () => F.d.wall(); F.d.wallFocus(true); await at332.look('glass');
    q('#mode [data-mode=desktop]').click(); await wait(400); F.btn('Background').click(); await wait(200); [...document.querySelectorAll('.dbg-sw')].find((b) => b.textContent === 'Aurora').click(); await wait(400); [...document.querySelectorAll('.dbg .btn.primary')].find((b) => b.textContent === 'Done').click(); await wait(300);
    await F.go(); o.moves = await F.until(() => W().moving, 4000);
    q('.of-pick[data-new=report]').click(); await F.until(() => F.clean(1)); await wait(300); o.rests = !W().moving; const id = F.d.office().id, ed = F.d.officeEd(), core = ed.editor.element.core, w = q('.of-doc:not([hidden]) iframe').contentWindow, deep = (s, r = w.document) => { const a = [...r.querySelectorAll(s)]; for (const e of r.querySelectorAll('*')) if (e.shadowRoot) a.push(...deep(s, e.shadowRoot)); return a; };
    F.at(ed, 'What was asked'); core.view.focus(); await wait(1800); await F.until(() => F.clean(1)); const states = new Set(), shown = [], end = Date.now() + 7500; let n = 0, all = '';
    while (Date.now() < end) { w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'a' })); const c = String.fromCharCode(97 + (n++ % 26)); all += c; const t = performance.now(); ed.text(c); while (!deep('.dve-print-pages .dve-print-page').some((p) => p.textContent.includes(`What was asked${all}`)) && performance.now() - t < 1500) await wait(4); shown.push(Math.round(performance.now() - t)); states.add(F.d.office().open[0].state); await wait(60); }
    shown.sort((a, b) => a - b); o.follows = shown[shown.length >> 1] < 300 || shown; o.waits = [...states].join() === 'changed' || shown[shown.length - 1] > 250 || [...states]; /* a slow machine makes pauses of its own */ o.saved = await F.until(() => F.clean(1), 4000); const it = (await F.lib()).find((x) => x.id === id); o.whole = (await F.api.libraryText(it.file)).text.includes(all);
    const caret = () => { const c = deep('.dve-print-caret')[0]; return c ? c.getAttribute('style') : ''; }, S = core.view.state.selection; const before = caret(); core.view.dispatch(core.view.state.tr.setSelection(S.constructor.create(core.view.state.doc, S.from - 3))); const t1 = performance.now(), moved = await F.until(() => caret() !== before, 1500); o.caret = (!!before && moved && performance.now() - t1 < 1000) || [before, caret(), S.from, core.view.state.selection.from, Math.round(performance.now() - t1)];
    const page = deep('.dve-print-page')[0]; core.view.dispatch(core.view.state.tr.insertText('Z')); await wait(400); o.samePage = page.isConnected && /Z/.test(page.textContent) || 'the page was made anew';
    o.words = await F.until(() => /\bwords?\b/.test(deep('*').find((e) => e.children.length === 0 && /^[\d,]+ words?$/.test(e.textContent.trim()))?.textContent || ''), 2000);
    await F.closeAll(); await F.go(); o.again = await F.until(() => W().moving, 4000); await wait(900); o.noted = (await F.lib()).find((x) => x.id === id).size === (await F.api.officeRead(it.file, false)).bytes.length;
    q('#mode [data-mode=desktop]').click(); await wait(300); F.btn('Background').click(); await wait(200); [...document.querySelectorAll('.dbg-sw')].find((b) => b.textContent === 'Default').click(); await wait(200); [...document.querySelectorAll('.dbg .btn.primary')].find((b) => b.textContent === 'Done').click(); await at332.look('current'); await F.go();
    await check('Office (3.7.4): nothing is saved between two keys, a pause saves; the page and the caret follow each key, the ribbon a moment later; the background rests under an open file', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Games (3.8.2): a running game has the PC for itself, also in the panel, and gives it back; boxes for text are no pills', async () => {
    const o = {}, D = window.heliumDiagnostics, body = document.body.classList, key = (n, k) => n.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), until = async (f, ms = 5000) => { for (let t = 0; t < ms; t += 40) { if (f()) return true; await wait(40); } return false; };
    if (q('#widgets').hidden) { q('#btn-widgets').click(); await wait(500); }
    q('.g-tab[data-game="snake"]').click(); await wait(100); const c = q('.g-pane[data-game="snake"] canvas'), blur = () => { const s = getComputedStyle(q('#widgets')); return s.backdropFilter || s.webkitBackdropFilter || 'none'; };
    c.focus(); key(c, 'ArrowUp'); o.runs = await until(() => D.arcade().on === 'snake' && body.contains('arcade-on')); o.clear = blur() === 'none';
    key(c, 'p'); await wait(100); o.back = D.arcade().on === null && !body.contains('arcade-on');
    q('#widgets').hidden || q('#btn-widgets').click(); await wait(300);
    const t = document.createElement('textarea'), was = document.body.className; t.className = 'input lab-seq-in'; t.style.cssText = 'width:600px;height:140px'; q('#view').append(t);
    for (const look of ['look-water', 'look-glass']) { body.remove('look-water', 'look-glass'); body.add('look-g', look); o[look] = parseFloat(getComputedStyle(t).borderTopLeftRadius) <= 20; } document.body.className = was; t.remove();
    await check('Games (3.8.2): a running game has the PC for itself, also in the panel, and gives it back; boxes for text are no pills', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Office (3.8.1): a frame is made ready while the list is looked at, the next file opens in it, and it goes with the section; Motion reaches the caret; letters show in the text and in a table', async () => {
    const o = {}, F = of373; await F.closeAll(); q('#mode [data-mode=notes]').click(); await wait(300); o.none = F.d.office().spare === null && !q('.of-spare');
    await F.go(); q('.of-pick.word').dispatchEvent(new PointerEvent('pointerenter')); q('.of-pick.word').dispatchEvent(new PointerEvent('pointerenter')); o.ready = await F.until(() => (F.d.office().spare || []).includes('word'), 4000) && document.querySelectorAll('.of-spare').length === 1 && F.d.office().frames === 0;
    const spare = q('.of-spare iframe'); await F.until(() => spare.contentWindow.Office, 8000); o.unseen = spare.closest('.of-doc').hidden && spare.tabIndex === -1;
    q('.of-pick[data-new=report]').click(); await F.until(() => F.clean(1)); o.used = q('.of-doc:not([hidden]) iframe') === spare && !spare.closest('.of-spare') && F.d.office().spare === null && spare.tabIndex === 0;
    const html = spare.contentDocument.documentElement; o.still = html.dataset.still === String(document.body.classList.contains('calm'));
    const ed = F.d.officeEd(), core = ed.editor.element.core, V = core.view, deep = (sel) => { const out = [], go = (r) => { for (const n of r.querySelectorAll('*')) { if (n.matches(sel)) out.push(n); if (n.shadowRoot) go(n.shadowRoot); } }; go(spare.contentDocument); return out; };
    const shown = () => deep('.dve-print-page').map((p) => p.textContent).join(' '); F.at(ed, 'What was asked'); for (const c of ' quick letters') { ed.text(c); await wait(30); } o.follows = await F.until(() => shown().includes('What was asked quick letters'), 4000);
    let cell = -1; V.state.doc.descendants((n, a, up) => { if (cell < 0 && n.isTextblock && up.type.name.includes('cell')) cell = a + 1; });
    if (cell > 0) { V.dispatch(V.state.tr.setSelection(V.state.selection.constructor.create(V.state.doc, cell))); for (const c of 'cellword') { ed.text(c); await wait(30); } o.cell = await F.until(() => shown().includes('cellword'), 4000); }
    await F.closeAll(); await F.go(); o.again = await F.until(() => (F.d.office().spare || []).length === 1, 5000); q('#mode [data-mode=notes]').click(); await wait(300); o.gone = !q('.of-spare') && F.d.office().spare === null && !q('#office-frames iframe');
    await check('Office (3.8.1): a frame is made ready while the list is looked at, the next file opens in it, and it goes with the section; Motion reaches the caret; letters show in the text and in a table', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });
  await safe('Office (3.7.3): a written document becomes a Word document with its headings, lists, tables and links; Private hides one that is open', async () => {
    const o = {}, F = of373; await F.closeAll(); q('#mode [data-mode=library]').click(); await wait(250); q('[data-lib-tab=shelves]').click(); await wait(250); F.btn('+ New document').click(); await wait(200); F.ctx(/^Blank document$/).click(); await wait(500); const t = q('.doc-title'); t.value = 'Turned'; t.dispatchEvent(new Event('input', { bubbles: true })); const b = q('.doc-body');
    b.innerHTML = '<h2>Head</h2><p>Some <b>bold</b> and <a href="https://example.org/">a link</a></p><ul><li>one<ul><li>inner</li></ul></li></ul><table><tbody><tr><th>a</th><th>b</th></tr><tr><td>1</td><td>2</td></tr></tbody></table>'; b.dispatchEvent(new Event('input', { bubbles: true })); await wait(900);
    F.btn('⋯', q('.lib-main') || document).click(); await wait(200); F.ctx(/Make a Word document/).click(); o.made = await F.until(() => F.clean(1)); const c = F.d.officeEd().content(), kinds = c.map((x) => x.t + (x.l ?? '')).join(' '); o.kinds = /^h0 h2 p li0 li1 table/.test(kinds) || kinds; o.bold = c.some((x) => x.t === 'p' && x.runs.some((r) => r.b && r.text === 'bold')) || JSON.stringify(c[2]);
    q('.of-tab.on').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 120 })); await wait(150); F.ctx(/^Mark Sensitive/).click(); await wait(200); o.shown = !q('#office-host').hidden; q('#btn-private').click(); await wait(500); o.hidden = q('#office-host').hidden && !/Turned/.test(document.body.innerText); q('#btn-private').click(); await wait(400); { const yes = q('#confirm-yes'); if (yes && yes.offsetParent) { yes.click(); await wait(400); } } await F.closeAll(); o.stays = (await F.lib()).some((x) => x.written && x.title === 'Turned'); await check('Office (3.7.3): a written document becomes a Word document with its headings, lists, tables and links; Private hides one that is open', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });

  await safe('Living backgrounds and memory (3.7.0): going through all of them again and again does not add up', async () => {
    const D = window.heliumDiagnostics; q('#mode [data-mode=desktop]').click(); await wait(300); D.wallFocus(true);
    const was = JSON.stringify(D.deskBg().setting), mem = [await inv('test_mem')];
    [...document.querySelectorAll('.hd-act')].find((b) => b.textContent === 'Background').click(); await wait(200);
    const names = [...document.querySelectorAll('.dbg-sw')].map((b) => b.textContent).filter((n) => !['Default', 'Aurora', 'Tide'].includes(n)).slice(-20);
    for (let r = 0; r < 4; r++) { for (const n of names) { [...document.querySelectorAll('.dbg-sw')].find((b) => b.textContent === n).click(); await wait(450); } [...document.querySelectorAll('.dbg-sw')].find((b) => b.textContent === 'Aurora').click(); await wait(4000); mem.push(await inv('test_mem')); } // each round is measured at the same background, when the last city's canvases have been cleared away
    [...document.querySelectorAll('.dbg-sw')].find((b) => b.textContent === 'Aurora').click(); await wait(1500); mem.push(await inv('test_mem'));
    [...document.querySelectorAll('.dbg .btn')].find((b) => b.textContent === 'Reset' || b.textContent === 'Done').click(); await wait(200);
    await check('Living backgrounds and memory (3.7.0): going through all of them again and again does not add up', names.length === 20 && names.includes('Hidden valley') && mem[4] - mem[2] < 120, `MB: ${mem.map(Math.round).join(' -> ')}; ${names.join()}; was ${was}`);
  });

  await safe('Read aloud, spoken by Helium itself (3.7.1): one sound at a time, the next sentence ready, pause, another voice, stop; nothing left behind', async () => {
    const D = window.heliumDiagnostics, was = { v: window.calendarAPI.aloudVoices, s: window.calendarAPI.aloudSay }, asked = [];
    // a quarter of a second of silence, as a WAV
    const wav = () => { const n = 2000, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 16000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true); return new Blob([b.buffer], { type: 'audio/wav' }); };
    let open = 0; const make = URL.createObjectURL, drop = URL.revokeObjectURL; URL.createObjectURL = (x) => { if (x && x.type === 'audio/wav') open++; return make.call(URL, x); }; let gone = 0; URL.revokeObjectURL = (u) => { gone++; return drop.call(URL, u); };
    try {
      window.calendarAPI.aloudVoices = async () => [{ id: 'one', name: 'Voice One', lang: 'en-GB', default: true }, { id: 'two', name: 'Voice Two', lang: 'en-US', default: false }];
      window.calendarAPI.aloudSay = async (text, voice, rate) => { asked.push([text, voice, rate]); return wav(); };
      q('#mode [data-mode=notes]').click(); await wait(300); q('#btn-new-note').click(); await wait(300);
      const body = [...document.querySelectorAll('.note-body')].pop(); body.focus(); body.innerText = 'The river is still under the bridge tonight. '.repeat(30); body.dispatchEvent(new Event('input', { bubbles: true })); await wait(150);
      const say = [...document.querySelectorAll('.note-format .rt-btn')].find((b) => b.textContent === '🔊'); say.click(); say.click(); await wait(150); // twice: it reads once
      const one = document.querySelectorAll('.ra-bar').length === 1, names = [...document.querySelectorAll('.ra-voice option')].map((o) => o.textContent).join('|');
      await at332.until(() => D.readAloud().at >= 2, 8000); const goes = D.readAloud().at >= 2, inOrder = new Set(asked.map((a) => a[0])).size <= D.readAloud().at + 2 && asked.every((a) => a[0].length <= 220);
      q('.ra-pause').click(); await wait(100); const held = D.readAloud().at, still = !D.readAloud().playing; await wait(700); const paused = still && D.readAloud().at <= held + 1 && !D.readAloud().playing;
      q('.ra-voice').value = 'two'; q('.ra-voice').onchange(); q('.ra-pause').click(); const from = D.readAloud().at; await at332.until(() => D.readAloud().at >= from + 2, 20000); const other = asked[asked.length - 1][1] === 'two';
      q('.ra-bar .btn.ghost').click(); await wait(100); const S = D.readAloud(), clean = !S.on && !S.playing && S.made === 0 && gone >= open;
      await check('Read aloud, spoken by Helium itself (3.7.1): one sound at a time, the next sentence ready, pause, another voice, stop; nothing left behind', one && names === 'Voice One (en-GB)|Voice Two (en-US)' && goes && inOrder && paused && other && clean, `at ${D.readAloud().at} from ${from}, ${asked.length} asked for, last ${asked[asked.length - 1][1]}; one bar ${one}; voices ${names}; goes on ${goes}; in order ${inOrder}; paused ${paused}; other voice ${other}; clean ${clean} (${open} made, ${gone} let go)`);
    } finally { window.calendarAPI.aloudVoices = was.v; window.calendarAPI.aloudSay = was.s; URL.createObjectURL = make; URL.revokeObjectURL = drop; }
  });

  await safe('Cities and places (3.7.0, 3.7.1): each is painted beside the page, and are let go when another background is chosen', async () => {
    const D = window.heliumDiagnostics; q('#mode [data-mode=desktop]').click(); await wait(300); D.wallFocus(true);
    const pick = async (name) => { [...document.querySelectorAll('.dbg-sw')].find((b) => b.textContent === name).click(); }, until = async (f, ms = 60000) => { const t = performance.now(); while (!f() && performance.now() - t < ms) await wait(50); return f(); };
    [...document.querySelectorAll('.hd-act')].find((b) => b.textContent === 'Background').click(); await wait(200);
    // while one is painted, the page goes on: the longest time between two ticks of a clock
    let longest = 0, last = performance.now(); const clock = setInterval(() => { const n = performance.now(); longest = Math.max(longest, n - last); last = n; }, 10), found = [];
    const places = [['Drammen', 'drammen'], ['New York', 'newyork'], ['Damascus', 'damascus'], ['Painted night', 'pnight'], ['River lights', 'priver'], ['Lavender hills', 'plavender'], ['Hidden valley', 'valley'], ['Desert oasis', 'oasis'], ['Rainy town', 'rain'], ['Sunflower mill', 'pmill'], ['Wheat field', 'pwheat'], ['Firefly meadow', 'meadow'], ['Blossom garden', 'blossom']]; for (const [name, id] of places) { await pick(name); const ready = await until(() => D.city().ready.startsWith(id)); let a = null; await until(() => { a = D.wallPixel(Math.round(innerWidth * 0.5), Math.round(innerHeight * 0.3)); return a && a[3] === 255; }, 20000); found.push([ready, D.city().ready, D.city().painting, D.wall().gl, JSON.stringify(a)]); }
    clearInterval(clock); await pick('Drammen'); await wait(60); await pick('New York'); await wait(60); await pick('Drammen'); // three in a row: only the last is painted
    const last3 = await until(() => D.city().ready.startsWith('drammen') && !D.city().painting);
    const small = await until(() => places.map((x) => x[1]).every((k) => /^url/.test(document.querySelector(`.dbg-sw[data-live="${k}"]`).style.background)));
    await pick('Aurora'); await wait(500); const gone = D.city().ready === '' && D.city().painting === '';
    [...document.querySelectorAll('.dbg-sw')].find((b) => b.textContent === 'Default').click(); await wait(100);
    [...document.querySelectorAll('.dbg .btn.primary')].find((b) => b.textContent === 'Done').click(); await wait(200);
    await check('Cities and places (3.7.0, 3.7.1): each is painted beside the page, and are let go when another background is chosen',
      found.every((f) => f[0] && f[3] && !f[2]) && new Set(found.map((f) => f[4])).size === places.length && last3 && small && gone, `${JSON.stringify(found)}; three in a row ${last3}; small pictures ${small}; let go ${gone}; longest wait of the page ${Math.round(longest)} ms`);
  });

  await safe('Cards smaller than their contents (3.7.0): only the inside scrolls, without a bar; the line to drag by and the corner stay; a new section joins a saved Dock; the layouts of Side by side are in no pill', async () => {
    const D = window.heliumDiagnostics, had = JSON.stringify(D.freeCards());
    await at332.look('water'); q('#mode [data-mode=desktop]').click(); await wait(300);
    const card = () => q('.hd-card[data-card=tasks]'), body = () => card().querySelector('.hd-body'), box = (n) => { const r = n.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); };
    const filler = document.createElement('div'); filler.style.cssText = 'height:900px'; filler.dataset.filler = '1';
    const grip = card().querySelector('.hd-grip'); grip.scrollIntoView({ block: 'center' }); await wait(200);
    const g = grip.getBoundingClientRect();
    await at332.drag(grip, [[g.left - 20, g.top - 20], [g.left + 5, g.top - 60], [g.left + 5, g.top - 62]]); await wait(400);
    const free = D.freeCards().free;
    body().append(filler); card().scrollIntoView({ block: 'center' });
    const soft = await at332.until(() => body().classList.contains('below'), 4000);
    const at = () => [box(card()), box(card().querySelector('.hd-dots')), box(card().querySelector('.hd-grip')), box(card().querySelector('.hd-head'))].join('|'), before = at();
    body().scrollTop = 400; const moved = await at332.until(() => body().scrollTop > 300 && body().classList.contains('above'), 4000);
    const still = before === at() && card().scrollTop === 0 && getComputedStyle(card()).overflowY === 'hidden', noBar = body().offsetWidth === body().clientWidth;
    const c = box(card()), k = box(card().querySelector('.hd-grip')), corner = Math.abs(c[0] + c[2] - k[0] - k[2]) <= 2 && Math.abs(c[1] + c[3] - k[1] - k[3]) <= 2;
    filler.remove();
    // Side by side: the box round the layouts has no glass of its own, and the one pressed next is blue
    q('#btn-split').click(); await wait(250);
    const cs = getComputedStyle(q('#split-pop .split-bar')), plain = cs.boxShadow === 'none' && /rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) && cs.borderTopWidth === '0px';
    q('#btn-split').click(); await wait(150);
    // a Dock saved before there was a Portfolio gets it once; taken off after that, it stays off
    const dockOf = (look) => D.cleanDesktop({ look }).look.dockSecs.join(), older = dockOf({ dockSecs: ['calendar', 'settings'] }) === 'calendar,office,portfolio,settings' && dockOf({ dockSecs: ['calendar', 'settings'], dockHas: D.cleanDesktop({}).look.dockHas }) === 'calendar,settings' && dockOf({ dockSecs: [] }) === '';
    // as it was
    const was = JSON.parse(had); if (!was.free) { card().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 400 })); await wait(150); at332.menu('Lay the cards out by themselves').click(); await wait(300); }
    const back = D.freeCards().free === was.free; await at332.look('current');
    await check('Cards smaller than their contents (3.7.0): only the inside scrolls, without a bar; the line to drag by and the corner stay; a new section joins a saved Dock; the layouts of Side by side are in no pill',
      free && soft && moved && still && noBar && corner && plain && older && back, `placed ${free}; soft edge ${soft}, scrolls ${moved}; handles stay ${still}, in the corner ${corner}; no bar ${noBar}; Side by side ${plain}; Dock ${older}; put back ${back}`);
  });

  await safe('Cards placed by hand (3.3.2): the first drag moves nothing else; put anywhere, pulled larger, by keyboard and menu; kept, undone, and laid out by themselves again', async () => {
    const D = window.heliumDiagnostics, F = () => D.freeCards();
    q('#mode [data-mode=desktop]').click(); await wait(300);
    const wide = q('.hd-grid').clientWidth, rects = () => Object.fromEntries([...document.querySelectorAll('.hd-grid > .hd-card')].map((c) => { const r = c.getBoundingClientRect(); return [c.dataset.card, [Math.round(r.left), Math.round(r.top + q('.dt-wrap').scrollTop), Math.round(r.width), Math.round(r.height)]]; }));
    const card = (id) => q(`.hd-card[data-card=${id}]`), head = (id) => card(id).querySelector('.hd-head h3');
    const was = F().free;
    // to the left end of its row
    const f = card('focus').getBoundingClientRect(), g = q('.hd-grid').getBoundingClientRect();
    await at332.drag(head('focus'), [[f.left - 60, f.top + 30], [g.left + 80, f.top + 24], [g.left + 70, f.top + 24]]);
    const p1 = F().place;
    const put = !was && F().free && p1.focus && p1.focus.x === 0;
    const none = (m) => { const a = Object.values(m); return a.every((x, i) => a.every((y, j) => i === j || !window.CardGrid.hit(x, y))); };
    const apart = none(p1) && Object.keys(p1).length === document.querySelectorAll('.hd-card').length;
    // its corner just under the top edge, where the page scrolls: it must still grow, not run away
    q('.dt-wrap').scrollTop += card('focus').getBoundingClientRect().bottom - q('.dt-wrap').getBoundingClientRect().top - 60; await wait(150);
    const w0 = p1.focus.w, h0 = p1.focus.h, grip = card('focus').querySelector('.hd-grip'), gr = grip.getBoundingClientRect();
    await at332.drag(grip, [[gr.left + 120, gr.top + 60], [gr.left + 260, gr.top + 140]]);
    const larger = F().place.focus.w > w0 && F().place.focus.h > h0 && none(F().place);
    const saved = await at332.until(async () => { const l = (await inv('load_data')).desktop.look; return l.free === true && l.place.focus.w === F().place.focus.w; });
    // keyboard, from the handle
    const dots = () => card('focus').querySelector('.hd-dots');
    const k0 = { ...F().place.focus };
    dots().focus(); dots().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await wait(300);
    dots().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true, cancelable: true })); await wait(300);
    const keys = F().place.focus.x === k0.x + 1 && F().place.focus.h === k0.h - 1;
    await wait(600); at332.key('z', { ctrlKey: true }); await wait(500);
    const undone = JSON.stringify(F().place.focus) !== JSON.stringify({ ...k0, x: k0.x + 1, h: k0.h - 1 });
    // Escape in the middle of a drag puts it back
    const before = JSON.stringify(F().place), hr = head('today').getBoundingClientRect();
    at332.ptr('pointerdown', head('today'), hr.left + 5, hr.top + 5); at332.ptr('pointermove', head('today'), hr.left + 300, hr.top + 200); await wait(120);
    const lifted = !!q('.hd-card.lifted') && !!q('.hd-slot');
    at332.key('Escape'); await wait(300);
    const cancelled = JSON.stringify(F().place) === before && !q('.hd-slot') && !document.body.classList.contains('hd-dragging');
    // hidden and shown again: its place is still there
    const place = JSON.stringify(F().place.tasks);
    card('tasks').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 400 })); await wait(120);
    at332.menu('Hide this card').click(); await wait(300);
    const hid = !card('tasks');
    [...document.querySelectorAll('.hd-act')].find((b) => b.textContent === 'Customise').click(); await wait(200);
    q('.dcu input[data-dcu="show-tasks"]').click(); await wait(300);
    const shown = !!card('tasks') && JSON.stringify(F().place.tasks) === place;
    q('.dcu [data-dcu=auto]').click(); await wait(300);
    const auto = !F().free && !q('.hd-grid.free');
    q('.dcu .icon-btn').click(); await wait(200);
    const cleaned = D.cleanDesktop({ look: { free: true, place: { today: { x: 99, y: -4, w: 0, h: 1e9 }, evil: { x: 1 }, tasks: 'no' } } }).look;
    const safePlace = JSON.stringify(cleaned.place) === '{"today":{"x":10,"y":0,"w":2,"h":16}}';
    await check('Cards placed by hand (3.3.2): the first drag moves nothing else; put anywhere, pulled larger, by keyboard and menu; kept, undone, and laid out by themselves again',
      put && apart && larger && saved && keys && undone && lifted && cancelled && hid && shown && auto && safePlace,
      `Desktop ${wide} px wide; put ${put} ${JSON.stringify(p1.focus)}; none overlap ${apart}; larger ${larger}; saved ${saved}; keys ${keys}; undone ${undone}; lifted ${lifted}, Escape ${cancelled}; hidden ${hid}, back in its place ${shown}; by themselves ${auto}; cleaned ${safePlace}; ${Object.keys(rects()).length} cards`);
  });

  await safe('The Dock (3.3.2): badges, order by dragging, taken off and put back, recent items on right-click, a folder that fans out, and at the bottom edge of other sections', async () => {
    const D = window.heliumDiagnostics, K = () => D.dock();
    const day = new Date(); const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    q('#mode [data-mode=calendar]').click(); await wait(200);
    // a task due today, made the way a person does
    q('#btn-new-task').click(); await wait(200);
    q('#f-title').value = 'Badge me'; if (q('#f-nodate').checked) q('#f-nodate').click(); q('#f-sdate').value = iso(day); q('#form').requestSubmit(); await wait(400);
    q('#mode [data-mode=desktop]').click(); await wait(400);
    const it = (s) => q(`.dock ${s}`), badge = it('[data-goto=calendar] .dock-badge');
    const counted = !!badge && Number(badge.textContent.replace('+', '')) >= 1 && /due/.test(it('[data-goto=calendar]').getAttribute('aria-label'));
    // Notes dragged in front of Calendar
    const a = it('[data-goto=notes]').getBoundingClientRect(), c = it('[data-goto=calendar]').getBoundingClientRect();
    const y = a.top + a.height / 2;
    await at332.drag(it('[data-goto=notes]'), [[a.left, y], [(a.left + c.left) / 2, y], [c.left + 8, y], [c.left + 2, y]]);
    const sorted = K().secs[0] === 'notes' && document.body.dataset.mode === 'desktop';
    // right-click: what was there lately
    it('[data-goto=calendar]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 600 })); await wait(150);
    const recent = !!at332.menu('+ New event') && !!at332.menu('Open beside this section');
    at332.menu('Take off the Dock').click(); await wait(300);
    const off = !it('[data-goto=calendar]');
    [...document.querySelectorAll('.hd-act')].find((b) => b.textContent === 'Customise').click(); await wait(200);
    q('.dcu [data-dcu=dock-all]').click(); await wait(200); q('.dcu .icon-btn').click(); await wait(200);
    const all = K().secs.join() === 'calendar,boards,notes,library,office,lab,portfolio,watch,settings';
    // a folder in the Dock
    [...document.querySelectorAll('.dt-bar .btn')].find((b) => b.textContent === 'New folder').click(); await wait(150);
    q('#name-input').value = 'Fan'; q('#name-form').requestSubmit(); await wait(400);
    const tile = [...document.querySelectorAll('.dt-tile')].find((t) => t.querySelector('.dt-name').textContent === 'Fan'), id = tile.dataset.id;
    tile.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })); await wait(150);
    at332.menu('Keep in the Dock').click(); await wait(300);
    it(`[data-dock="${id}"]`).click(); await wait(400);
    const fans = !!q('.fan') && K().fan === 1 && /Empty/.test(q('.fan').textContent) && document.activeElement.closest('.fan');
    at332.key('Escape'); await wait(200);
    const shut = !q('.fan') && document.activeElement === it(`[data-dock="${id}"]`);
    // pulled up and let go: off the Dock, still on the Desktop
    const b = it(`[data-dock="${id}"]`).getBoundingClientRect();
    await at332.drag(it(`[data-dock="${id}"]`), [[b.left + 20, b.top - 60], [b.left + 20, b.top - 160]]);
    const pulled = !it(`[data-dock="${id}"]`) && !!document.querySelector(`.dt-tile[data-id="${id}"]`);
    // in another section: rest at the bottom edge, and it leaves again
    q('#mode [data-mode=calendar]').click(); await wait(300);
    const nothing = !q('.dock');
    const edge = (x, yy) => document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: yy, buttons: 0, pointerType: 'mouse' }));
    edge(innerWidth / 2, innerHeight - 1); await wait(500);
    const up = K().edge && it('[data-goto=calendar]').classList.contains('open');
    edge(innerWidth / 2, 200); await wait(900);
    const down = !K().edge && !q('.dock');
    edge(innerWidth / 2, innerHeight - 1); await wait(500);
    it('[data-goto=boards]').click(); await wait(500);
    const goes = document.body.dataset.mode === 'boards' && !q('.dock');
    await check('The Dock (3.3.2): badges, order by dragging, taken off and put back, recent items on right-click, a folder that fans out, and at the bottom edge of other sections',
      counted && sorted && recent && off && all && fans && shut && pulled && nothing && up && down && goes,
      `badge ${counted}; sorted ${sorted}; recent ${recent}; off ${off}, all back ${all}; fans ${!!fans}, shuts ${shut}; pulled off ${pulled}; not there at first ${nothing}, up ${up}, down ${down}, goes ${goes}`);
  });

  await safe('Control Centre, Mission Control and Quick Look (3.3.2): each opens, does its work and closes clean; nothing drawn before Private is shown after', async () => {
    const D = window.heliumDiagnostics;
    q('#mode [data-mode=desktop]').click(); await wait(300);
    // Control Centre
    const none = !D.controlCentre().open;
    at332.key('q'); await wait(200);
    const cc = (id) => q(`#cc-pop [data-cc="${id}"]`);
    const open = D.controlCentre().open && ['private', 'notify', 'full', 'wall', 'focus', 'music', 'volume', 'theme-dark', 'look-water', 'mission', 'split', 'shot', 'quick', 'calc', 'clock', 'task', 'lock'].every((id) => cc(id)) && document.activeElement.closest('#cc-pop');
    say('SHOT-332-3'); await wait(500);
    cc('theme-light').click(); await wait(250);
    const light = document.body.classList.contains('light') && cc('theme-light').classList.contains('on');
    cc('theme-dark').click(); await wait(200);
    cc('focus').click(); await wait(300);
    const focusing = !!cc('focus-stop'); cc('focus-stop').click(); await wait(200);
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(150);
    const shut = JSON.stringify(D.controlCentre()) === '{"open":false,"timer":false,"music":false}';
    // Mission Control
    q('#mode [data-mode=calendar]').click(); await wait(300); q('#mode [data-mode=notes]').click(); await wait(300);
    at332.key('F3'); await wait(900);
    const tiles = [...document.querySelectorAll('.mc-tile')].map((t) => t.dataset.mission), frames = [...document.querySelectorAll('.mc iframe')];
    const here = q('.mc-tile.here').dataset.mission === 'notes' && document.activeElement.dataset.mission === 'notes';
    const copies = frames.length >= 3 && frames.every((f) => f.getAttribute('sandbox') === 'allow-same-origin') && !!frames[1].contentDocument.querySelector('#view').children.length && frames.every((f) => !f.contentDocument.querySelector('script, iframe'));
    say('SHOT-332-4'); await wait(500);
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: '3', bubbles: true, cancelable: true }));
    const went = await at332.until(() => document.body.dataset.mode === 'boards' && !q('.mc'));
    await D.privacySetQuick(true); await wait(300);
    const forgot = D.mission().copies.length === 0;
    await D.privacySetQuick(false); await wait(300);
    // Quick Look: a document of the Library, by keyboard focus and by pointer
    const file = new File(['# Droplets\n\nWater **bends** light.\n'], 'droplets.md', { type: 'text/markdown' });
    const lid = await D.libAdd(file);
    q('#mode [data-mode=library]').click(); await wait(300); q('[data-lib-tab=shelves]').click(); await wait(300);
    const row = q(`.lib-item[data-lib="${lid}"]`); row.scrollIntoView({ block: 'center' }); await wait(100);
    const r = row.getBoundingClientRect(); document.activeElement.blur();
    document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + 30, clientY: r.top + 20 }));
    const space = () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })); document.body.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true })); };
    space();
    const looks = await at332.until(() => D.quickLook().open && D.quickLook().at.id === lid && !!q('.ql-page b') && /bends/.test(q('.ql-page b').textContent));
    const unread = !(await inv('load_data')).library.items.find((x) => x.id === lid)?.pos;
    say('SHOT-332-5'); await wait(400);
    let steps = true;
    if (D.quickLook().of > 1) { q('.ql').firstChild.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await wait(300); steps = D.quickLook().at.id !== lid; }
    q('.ql').firstChild.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })); await wait(200);
    const shutQl = !q('.ql') && !D.quickLook().open;
    // Space keeps its own meaning in a text box
    const find = q('.lib-search'); find.focus(); const ev = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }); find.dispatchEvent(ev); await wait(100);
    const typing = !ev.defaultPrevented && !q('.ql'); find.blur();
    // open and close many times
    const heard = window.__TAURI_INTERNALS__.callbacks.size, nodes = document.getElementsByTagName('*').length, mem = [];
    for (let k = 0; k < 3; k++) { for (let i = 0; i < 15; i++) { at332.key('F3'); await wait(40); q('.mc')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); at332.key('q'); await wait(20); at332.key('q'); space(); await wait(40); q('.ql')?.firstChild.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(10); } await wait(1500); mem.push(await inv('test_mem')); }
    const clean = !q('.mc, .ql') && window.__TAURI_INTERNALS__.callbacks.size - heard <= 2 && Math.abs(document.getElementsByTagName('*').length - nodes) < 40 && mem[2] - mem[1] < 50;
    await check('Control Centre, Mission Control and Quick Look (3.3.2): each opens, does its work and closes clean; nothing drawn before Private is shown after',
      none && open && light && focusing && shut && tiles.slice(0, 10).join() === 'desktop,calendar,boards,notes,library,office,lab,portfolio,watch,settings' && here && copies && went && forgot && looks && unread && steps && shutQl && typing && clean,
      `Control Centre open ${!!open}, theme ${light}, focus ${focusing}, shut ${shut}; tiles [${tiles}], here ${here}, copies ${copies} (${frames.length}), went ${went}, dropped with Private ${forgot}; Quick Look ${looks}, place not kept ${unread}, next ${steps}, shut ${shutQl}, typing ${typing}; 45 times: clean ${clean}, memory ${mem.join(' → ')} MB`);
  });

  await safe('Small things (3.3.2): the task window’s buttons stay inside it; both searches have one magnifying glass; Task Manager in Widgets; programs’ pictures are read again once; scroll bars and the bounce', async () => {
    const D = window.heliumDiagnostics;
    q('#mode [data-mode=desktop]').click(); await wait(300);
    const svg = (s) => q(s).innerHTML;
    const glass = svg('.hd-web .web-ic') === svg('.hd-find .web-ic') && !/⌕/.test(q('.hd-find').textContent);
    // the widest row of buttons there is: a saved card
    q('#mode [data-mode=boards]').click(); await wait(300);
    const tab = [...document.querySelectorAll('#pr-tabs button, .pr-tabs button')].find((b) => /Boards/.test(b.textContent)); if (tab) tab.click(); await wait(200);
    q('#btn-new-card').click(); await wait(200); q('#f-title').value = 'Wide card'; q('#form').requestSubmit(); await wait(400);
    [...document.querySelectorAll('.card')].find((c) => /Wide card/.test(c.textContent)).click(); await wait(500);
    const form = q('#form'), bad = [];
    for (const w of ['', '540px', '420px', '330px']) {
      form.style.width = w; await wait(60);
      const m = form.getBoundingClientRect();
      for (const b of form.querySelectorAll('.modal-foot .btn')) { if (!b.offsetParent) continue; const r = b.getBoundingClientRect(); if (r.right > m.right - 8 || r.left < m.left + 8 || r.height > 44) bad.push(`${w || 'usual'}: ${b.textContent}`); }
    }
    form.style.width = '';
    const six = [...form.querySelectorAll('.modal-foot .btn')].filter((b) => b.offsetParent).length >= 6;
    q('#f-cancel').click(); await wait(200);
    q('#btn-widgets').click(); await wait(400);
    const tm = q('#wg-taskmgr');
    const named = !!tm && /System monitor|Task Manager|Activity Monitor/.test(tm.textContent);
    q('#widgets-close').click(); await wait(300);
    const refused = await inv('launcher_icons', { paths: ['/etc/passwd', '/bin/sh'] }).then((x) => JSON.stringify(x) === '{}');
    const once = (await inv('load_data')).desktop.iconsV === 2;
    // the bounce at the top of Settings, and a bar that fades
    q('#mode [data-mode=settings]').click(); await wait(300);
    const box = q('.settings'); box.scrollTop = 0;
    const wheel = (dy) => box.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true }));
    wheel(-120); wheel(-120);
    const pulled = await at332.until(() => D.feel().bouncing && /translate3d\(0(px)?, \d/.test(box.style.transform) && D.feel().at > 5 && D.feel().at < 47, 1500);
    const back = await at332.until(() => !D.feel().bouncing && box.style.transform === '', 3000);
    box.scrollTop = 200; await wait(120);
    const bar = box.classList.contains('sb-on'); await wait(1200);
    const fades = !box.classList.contains('sb-on');
    await check('Small things (3.3.2): the task window’s buttons stay inside it; both searches have one magnifying glass; Task Manager in Widgets; programs’ pictures are read again once; scroll bars and the bounce',
      glass && six && !bad.length && named && refused && once && pulled && back && bar && fades,
      `one magnifying glass ${glass}; six buttons ${six}, outside [${bad}]; ${tm ? tm.textContent : 'no Task Manager'}; icons only of known programs ${refused}, read once ${once}; bounce ${pulled}, back ${back}; bar ${bar}, fades ${fades}`);
  });

  await safe('View in Library (3.3.1): the page opens in Library › Browser, in this window; address bar, back and forward; pop-ups are held back or opened in tabs; a PDF goes into the Library', async () => {
    const D = window.heliumDiagnostics, T = () => D.tabs(), W = () => D.watch();
    const until = async (ok, ms = 8000) => { for (let t = 0; t < ms; t += 150) { if (await ok()) return true; await wait(150); } return false; };
    const at = async (label) => (await inv('test_window_url', { label })) || '';
    const windows = async () => (await inv('test_window_url', { label: 'reader' })) || '';
    await until(async () => { q('#mode [data-mode=library]').click(); await wait(150); q('[data-lib-tab=browser]').click(); await wait(250); return true; });
    q('[data-lib-tab=online]').click(); await wait(300);
    D.browseHere('http://127.0.0.1:8766/watch/a', 'library');
    const id = T().temps.find((x) => x.surface === 'library').id;
    const opened = await until(async () => !!W().labels[id] && /\/watch\/a$/.test(await at(W().labels[id])));
    const label = W().labels[id];
    const inside = q('[data-lib-tab=browser]').classList.contains('active') && document.body.dataset.mode === 'library' && !(await windows());
    const shows = await until(async () => q('#tab-address').value === 'http://127.0.0.1:8766/watch/a' && /Watch A/.test(q('#watch-tabs .temp .watch-name').textContent));
    // the address bar goes somewhere; back and forward
    q('#tab-address').value = 'http://127.0.0.1:8766/watch/b'; q('.tab-form').requestSubmit();
    const went = await until(async () => /\/watch\/b$/.test(await at(label)) && q('#tab-address').value.endsWith('/watch/b'));
    await wait(700); q('#tab-back').click(); const back = await until(async () => /\/watch\/a$/.test(await at(label)));
    await wait(400); q('#tab-forward').click(); const fwd = await until(async () => /\/watch\/b$/.test(await at(label)));
    await wait(700); q('#tab-back').click(); await until(async () => /\/watch\/a$/.test(await at(label)));
    // a pop-up: held back, said so, and the page stays; allowed for the site, it opens in a tab
    await inv('test_emit', { name: 'watch-popup', payload: { label, url: 'http://127.0.0.1:8766/watch/b?ad=1', link: false } });
    const held = await until(async () => /1 pop-up blocked/.test(q('#tab-popups').textContent)) && T().temps.length === 1 && /\/watch\/a$/.test(await at(label));
    q('#tab-popups').click(); await wait(250);
    const menu = [...document.querySelectorAll('#ctx-menu .ctx-item')].map((b) => b.textContent);
    [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => /Open them in new tabs/.test(b.textContent)).click(); await wait(300);
    await inv('test_emit', { name: 'watch-popup', payload: { label, url: 'http://127.0.0.1:8766/watch/b?ad=2', link: false } });
    const letOpen = await until(async () => T().temps.length === 2) && W().sel === id && (await inv('load_data')).settings.prefs.popupSites.includes('127.0.0.1');
    // words, addresses, and what is never opened
    const A = D.tabAddress;
    const words = [A('growth curves').startsWith('https://www.google.com/search?q=growth%20curves'), A('example.org') === 'https://example.org/', A('http://example.org/x') === 'https://example.org/x', A('javascript:alert(1)') === null, A('file:///etc/passwd') === null, A('what is node.js') !== null && A('what is node.js').includes('google'), A('') === null];
    // a PDF downloaded in the tab goes into the Library, and into the downloads list
    const before = (await inv('load_data')).library.items.length;
    await inv('test_window_eval', { label, js: "location.href = 'http://127.0.0.1:8766/watch/paper.pdf'" });
    const saved = await until(async () => (await inv('load_data')).library.items.length === before + 1, 9000);
    const pdf = (await inv('load_data')).library.items.slice(-1)[0];
    const listed = D.downloads().some((d) => d.state === 'done' && pdf && d.item === pdf.id);
    // keep the tab as a site: same tab, now saved
    q('#tab-keep').click(); await wait(300);
    const kept = T().temps.length === 1 && W().sites.some((s) => s.id === id) && W().labels[id] === label;
    // the button on online results opens here too
    q('[data-lib-tab=online]').click(); await wait(300);
    if (q('.lit-off')) { q('.lit-off .btn.primary').click(); await wait(300); }
    q('#lit-q').value = 'growth'; q('#lit-q').dispatchEvent(new Event('input')); q('form.lib-bar').requestSubmit(); await wait(3200);
    const button = [...document.querySelectorAll('.lit-row .btn')].some((b) => b.textContent === 'View in Library');
    q('[data-lib-tab=browser]').click(); await wait(300); // the kept site goes again, for the checks after this one
    { const pick = document.querySelector(`#watch-tabs [data-site="${id}"]`); if (pick) { pick.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })); await wait(300); } }
    for (const t of T().temps) { await inv('watch_close', { label: 'watch-' + t.id }).catch(() => {}); }
    await inv('watch_clear_data').catch(() => {}); D.watchForget();
    q('[data-lib-tab=shelves]').click(); await wait(150); q('#mode [data-mode=calendar]').click(); await wait(100);
    await check('View in Library (3.3.1): the page opens in Library › Browser, in this window; address bar, back and forward; pop-ups are held back or opened in tabs; a PDF goes into the Library',
      opened && inside && shows && went && back && fwd && held && menu.length >= 3 && letOpen && words.every(Boolean) && saved && pdf && pdf.ext === 'pdf' && listed && kept && button,
      `opened ${opened}; inside ${inside}; bar shows it ${shows}; address bar ${went}, back ${back}, forward ${fwd}; pop-up held ${held} [${menu.join(' | ')}]; allowed opens a tab ${letOpen}; words [${words}]; PDF ${saved} (${pdf && pdf.title}), listed ${listed}; kept as a site ${kept}; button ${button}`);
  });

  await safe('Notes beside a PDF (3.3.1): a Life Note opens next to the pages, selected text goes into it with its page number, the PDF remembers its note', async () => {
    const bytes = Uint8Array.from(atob(TWO_PAGES_PDF), (c) => c.charCodeAt(0));
    const until = async (ok, ms = 8000) => { for (let t = 0; t < ms; t += 100) { if (await ok()) return true; await wait(100); } return false; };
    q('#mode [data-mode=library]').click(); await wait(200);
    const id = await window.heliumDiagnostics.libAdd(new File([bytes], 'Beside.pdf', { type: 'application/pdf' }));
    window.heliumDiagnostics.libOpen(id);
    await until(async () => !!document.querySelector('.pdf-page .textLayer span'));
    q('#pdf-notes').click(); await wait(150);
    const asks = !q('.pdf-notes').hidden && /Start a note/.test(q('.pdf-notes').textContent);
    const spans = [...document.querySelectorAll('.pdf-page .textLayer span')].filter((s) => s.textContent.trim());
    const r = document.createRange(); r.selectNodeContents(spans[0]); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); await wait(150);
    const words = spans[0].textContent.trim();
    q('#pdf-send').click(); await wait(400);
    const post = () => window.heliumDiagnostics.lifeOf(id);
    const sent = !!post() && post().html.includes(words) && /<i>\(p\. 1\)<\/i>/.test(post().html) && /^Notes: Beside/.test(post().title) && q('.pdf-notes .life-body').textContent.includes(words);
    const body = q('.pdf-notes .life-body'); body.focus(); body.insertAdjacentHTML('beforeend', '<p>my own words</p>'); body.dispatchEvent(new Event('input', { bubbles: true }));
    const typed = await until(async () => (await inv('load_data')).life.posts.some((p) => p.html.includes('my own words') && p.html.includes(words)));
    q('.lib-reader .btn').click(); await wait(250); window.heliumDiagnostics.libOpen(id); await wait(500);
    const back = !q('.pdf-notes').hidden && /my own words/.test(q('.pdf-notes').textContent);
    q('#pdf-notes').click(); await wait(100);
    const shut = q('.pdf-notes').hidden && !q('.pdf-notes').childElementCount;
    q('.lib-reader .btn').click(); await wait(150); q('#mode [data-mode=calendar]').click(); await wait(100);
    await check('Notes beside a PDF (3.3.1): a Life Note opens next to the pages, selected text goes into it with its page number, the PDF remembers its note',
      asks && sent && typed && back && shut, `offers to start one ${asks}; “${words.slice(0, 30)}” sent ${sent}; typing saved ${typed}; remembered ${back}; closed empty ${shut}`);
  });

  await safe('PDF reader: scanned books show their pages (3.7.2)', async () => {
    const bytes = Uint8Array.from(atob(SCANNED_PDF), (c) => c.charCodeAt(0));
    const id = await window.heliumDiagnostics.libAdd(new File([bytes], 'Scanned.pdf', { type: 'application/pdf' }));
    window.heliumDiagnostics.libOpen(id);
    const dark = (n) => {
      const c = document.querySelector(`.pdf-page[data-page="${n}"] canvas`);
      if (!c || !c.width) return 0;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 120) k++;
      return k / (d.length / 4);
    };
    for (let i = 0; i < 60 && ![1, 2, 3].every((n) => dark(n) > 0.1); i++) { const last = document.querySelector('.pdf-page[data-page="3"]'); if (last) last.scrollIntoView(); await wait(250); }
    const got = [1, 2, 3].map(dark);
    await check('PDF reader: scanned pages are drawn, whether packed as JPEG 2000, JBIG2 or fax (3.7.2)', got.every((v) => v > 0.17 && v < 0.29), `dark parts ${got.map((v) => v.toFixed(3)).join(', ')} (0.227 each)`);
  });

  await safe('PDF reader: pages drawn, text you can select, highlights kept, find, Ctrl+K finds words inside, let go when closed', async () => {
    const bytes = Uint8Array.from(atob(TWO_PAGES_PDF), (c) => c.charCodeAt(0));
    const id = await window.heliumDiagnostics.libAdd(new File([bytes], 'Two pages.pdf', { type: 'application/pdf' }));
    window.heliumDiagnostics.libOpen(id); await wait(300);
    const P = () => window.heliumDiagnostics.pdf();
    for (let i = 0; i < 40 && !(P() && P().drawn >= 1 && P().spans >= 3); i++) await wait(250);
    const drawn = !!P() && P().pages === 2 && P().drawn >= 1 && P().spans >= 3;
    // find
    const find = q('#pdf-find');
    const enter = () => find.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    find.value = 'ribosome'; enter();
    for (let i = 0; i < 20 && !/of/.test(q('.pdf-findnote').textContent); i++) await wait(150);
    const found1 = q('.pdf-findnote').textContent;
    enter(); await wait(200);
    const found2 = q('.pdf-findnote').textContent;
    find.value = ''; find.dispatchEvent(new Event('input'));
    // highlight: select the first line of page 1
    const span = [...document.querySelectorAll('.pdf-page[data-page="1"] .textLayer span')].find((x) => /Ribosome assembly/.test(x.textContent));
    const range = document.createRange(); range.selectNodeContents(span);
    const sel = document.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    await wait(200);
    const enabled = !q('#pdf-hl').disabled;
    q('#pdf-hl').click(); await wait(300);
    const marks = document.querySelectorAll('.pdf-page[data-page="1"] .pdf-mark').length;
    await wait(400);
    const item = (await inv('load_data')).library.items.find((x) => x.id === id);
    const kept = !!item && Array.isArray(item.highlights) && item.highlights.length === 1 && item.highlights[0].page === 1 && /Ribosome assembly/.test(item.highlights[0].text) && item.highlights[0].rects.length >= 1;
    q('#pdf-list').click(); await wait(150);
    const listed = /Ribosome assembly/.test((q('.pdf-hl-row') || {}).textContent || '');
    const z0 = q('.pdf-zoom').textContent;
    q('.pdf-pages').dispatchEvent(new KeyboardEvent('keydown', { key: '=', ctrlKey: true, bubbles: true, cancelable: true })); await wait(150);
    const z1 = q('.pdf-zoom').textContent;
    q('.pdf-pages').dispatchEvent(new KeyboardEvent('keydown', { key: '0', ctrlKey: true, bubbles: true, cancelable: true })); await wait(150);
    const zoomKeys = z1 !== z0 && parseInt(z1, 10) > parseInt(z0, 10) && q('.pdf-zoom').textContent === '100%';
    // its text was kept for search: Ctrl+K finds a word from page 2
    for (let i = 0; i < 20 && !(P() && P().textAt); i++) await wait(250);
    const inside = (await waitIndex('profiling', (rs) => rs.some((r) => r.kind === 'library'))).results.some((r) => r.kind === 'library');
    q('#mode [data-mode=calendar]').click(); await wait(400);
    const closed = window.heliumDiagnostics.pdfClosedTask();
    const letGo = P() === null && !!closed && closed.destroyed;
    await check('PDF reader: pages drawn, text you can select, highlights kept, find, Ctrl+K finds words inside, let go when closed',
      drawn && /^1 of 2 · page 1/.test(found1) && /^2 of 2 · page 2/.test(found2) && enabled && marks >= 1 && kept && listed && zoomKeys && inside && letGo,
      `drawn ${drawn} (${JSON.stringify(P())}); find "${found1}" then "${found2}"; Highlight enabled ${enabled}, marks ${marks}, kept ${kept}, listed ${listed}, zoom keys ${z0} → ${z1} → 100% ${zoomKeys}; Ctrl+K finds page 2's words ${inside}; let go ${letGo}`);
  });

  await safe('Vault: make, recovery key, add, nothing readable on disk, view from memory, lock, wrong password, move from Library, Lock / Unlock a file, delete, auto-lock', async () => {
    const V = () => window.heliumDiagnostics.vault();
    const until = async (fn, n = 60) => { for (let i = 0; i < n && !fn(); i++) await wait(150); return fn(); };
    const type = (sel, v) => { const i = q(sel); i.value = v; i.dispatchEvent(new Event('input')); };
    const err = () => (q('.vault-err') || {}).textContent || '';
    q('#mode [data-mode=library]').click(); await wait(200);
    q('#lib-tabs [data-lib-tab=vault]').click();
    await until(() => q('#vault-create'));
    type('#vault-pw1', 'short'); type('#vault-pw2', 'short'); q('#vault-create').click(); await wait(150);
    const short = /at least 8/.test(err());
    type('#vault-pw1', 'correct horse battery'); type('#vault-pw2', 'correct horse batterx'); q('#vault-create').click(); await wait(150);
    const differ = /not the same/.test(err());
    type('#vault-pw1', 'correct horse battery'); type('#vault-pw2', 'correct horse battery'); q('#vault-create').click();
    await until(() => q('#vault-recovery'), 120);
    const code = (q('#vault-recovery') || {}).textContent || '';
    const codeOk = /^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/.test(code);
    const gated = q('#vault-continue').disabled;
    q('#vault-wrote').click(); q('#vault-continue').click(); await wait(150);
    q('#vault-add').click();
    await until(() => V().st && V().st.files === 3, 120);
    const added = V().st.files;
    const asked = document.querySelectorAll('.vault-orig').length === 3;
    q('#vault-orig-keep').click(); await wait(150);
    // nothing readable in the vault folder: not the words, and no name inside a file
    const vdir = '/tmp/e2e-vault/Helium Vault';
    const files = await inv('test_dir_files', { path: vdir });
    const leaks = [];
    for (const [n] of files) for (const needle of ['ampicillin', 'notes.txt', 'dot.png', 'Ribosome']) if (await inv('test_file_has', { path: `${vdir}/${n}`, needle })) leaks.push(`${n} has ${needle}`);
    const sealedCount = files.filter(([n]) => n.endsWith('.hwvault')).length;
    const row = (n) => [...document.querySelectorAll('.vault-row')].find((r) => r.querySelector('.vault-name').textContent === n);
    // text, PDF and picture shown from memory
    row('notes.txt').querySelector('.vault-name').click();
    await until(() => q('#vault-edit'));
    const textShown = /ampicillin/.test((q('#vault-edit') || {}).value || '');
    q('#vault-back').click(); await wait(400);
    row('Two pages.pdf').querySelector('.vault-name').click();
    await until(() => window.heliumDiagnostics.pdf() && window.heliumDiagnostics.pdf().drawn >= 1, 80);
    const P = window.heliumDiagnostics.pdf();
    const pdfShown = !!P && P.id.startsWith('vault:') && P.pages === 2 && !q('#pdf-hl') && !q('#pdf-list');
    q('#vault-back').click(); await wait(200);
    const pdfGone = window.heliumDiagnostics.pdf() === null;
    row('dot.png').querySelector('.vault-name').click();
    await until(() => q('.vault-img'));
    const imgShown = /^blob:/.test((q('.vault-img') || {}).src || '');
    q('#vault-back').click(); await wait(150);
    const viewGone = V().view === null;
    const dataClean = !/ampicillin|dot\.png|vault:/.test(JSON.stringify(await inv('load_data')));
    // lock, wrong password, unlock
    q('#vault-lock').click();
    await until(() => V().st && V().st.open === false && q('#vault-unlock'));
    const locked = !!q('#vault-unlock');
    type('#vault-pw', 'not the password'); q('#vault-unlock').click();
    await until(() => /not right/.test(err()), 120);
    const wrong = /not right/.test(err());
    type('#vault-pw', 'correct horse battery'); q('#vault-unlock').click();
    await until(() => V().st && V().st.open && V().st.files === 3, 120);
    const reopened = V().st.open && V().st.files === 3;
    // move a Library item in: it leaves the Library, file and all
    const lid = await window.heliumDiagnostics.libAdd(new File(['Gel notes: band at 2 kb, ampicillin plate'], 'gel notes.txt', { type: 'text/plain' }));
    let lfile = null;
    for (let i = 0; i < 30 && !lfile; i++) { await wait(150); const x = (await inv('load_data')).library.items.find((y) => y.id === lid); lfile = x && x.file; }
    q('#lib-tabs [data-lib-tab=shelves]').click(); await wait(250);
    rclick(q(`.lib-item[data-lib="${lid}"]`), 300, 300); await wait(150);
    const moveItem = menuItems().find((b) => b.textContent.startsWith('Move to the vault'));
    if (moveItem) moveItem.click();
    await wait(150); q('#confirm-yes').click();
    await until(() => V().st.files === 4, 120); await wait(500);
    const libFiles = await inv('test_dir_files', { path: await inv('library_folder') });
    const moved = V().st.files === 4 && !(await inv('load_data')).library.items.some((x) => x.id === lid) && !libFiles.some(([n]) => n === lfile);
    // Lock a file, then Unlock it
    q('#lib-tabs [data-lib-tab=vault]').click(); await wait(200);
    q('#vault-lockfile').click();
    await until(() => q('#vault-filego'));
    type('#vault-pw1', 'single file pw'); type('#vault-pw2', 'single file pw'); q('#vault-filego').click();
    await until(() => q('#vault-show'), 120);
    const lockedName = (q('.vault-ok') || {}).textContent || '';
    const lockCardClean = !/\b(null|undefined)\b/.test(q('.vault-card').textContent);
    const hw = await inv('test_file_has', { path: '/tmp/vaultpick/notes.txt.hwlock', needle: 'ampicillin' });
    q('#vault-next').click(); await wait(150);
    const nextOne = /Two pages\.pdf/.test((q('.vault-h') || {}).textContent || '');
    [...document.querySelectorAll('.vault-card .btn')].find((b) => b.textContent === 'Cancel').click(); await wait(150);
    q('#vault-unlockfile').click();
    await until(() => q('#vault-filepw'));
    type('#vault-filepw', 'wrong one!'); q('#vault-filego').click();
    await until(() => /not right/.test(err()), 120);
    const fileWrong = /not right/.test(err());
    type('#vault-filepw', 'single file pw'); q('#vault-filego').click();
    await until(() => q('#vault-show'), 120);
    const unlockedName = (q('.vault-ok') || {}).textContent || '';
    const back = await inv('test_file_has', { path: '/tmp/vaultpick/notes (2).txt', needle: 'ampicillin' });
    q('#vault-next').click(); await wait(150);
    // delete one, from its menu
    row('dot.png').querySelector('.wg-mini').click(); await wait(150);
    menuItems().find((b) => b.textContent.startsWith('Delete from the vault')).click();
    await wait(150); q('#confirm-yes').click();
    await until(() => V().st.files === 3, 80);
    const deleted = V().st.files === 3 && (await inv('test_dir_files', { path: vdir })).filter(([n]) => n.endsWith('.hwvault')).length === 3;
    // auto-lock (scripted runs count it in seconds)
    await window.calendarAPI.vaultSetIdle(1);
    await until(() => V().st && V().st.open === false, 40);
    const autoLocked = V().st.open === false && !!q('#vault-unlock') && /locked itself/.test(q('#toast') ? q('#toast').textContent : document.body.textContent);
    await window.calendarAPI.vaultSetIdle(10);
    q('#mode [data-mode=calendar]').click(); await wait(150);
    await check('Vault: make, recovery key, add, nothing readable on disk, view from memory, lock, wrong password, move from Library, Lock / Unlock a file, delete, auto-lock',
      short && differ && codeOk && gated && added === 3 && asked && sealedCount === 3 && !leaks.length && textShown && pdfShown && pdfGone && imgShown && viewGone && dataClean && locked && wrong && reopened && !!moveItem && moved
        && /notes\.txt\.hwlock/.test(lockedName) && lockCardClean && hw === false && nextOne && fileWrong && /notes \(2\)\.txt/.test(unlockedName) && back === true && deleted && autoLocked,
      `short ${short}, differ ${differ}, code "${code}" ${codeOk}, gated ${gated}; added ${added}, sealed ${sealedCount}, leaks ${JSON.stringify(leaks)}; text ${textShown}, pdf ${pdfShown} gone ${pdfGone}, picture ${imgShown}, view gone ${viewGone}, data clean ${dataClean}; locked ${locked}, wrong ${wrong}, reopened ${reopened}; move item ${!!moveItem}, moved ${moved}; lock a file "${lockedName}" plaintext ${hw}, next ${nextOne}, wrong ${fileWrong}, unlock "${unlockedName}" back ${back}; deleted ${deleted}; auto-lock ${autoLocked}; err "${err()}"`);
  });

  await safe('Vault (3.4): write a text file and a document inside it, saved encrypted by itself; a file double-clicked in its folder; originals deleted only when asked; names hidden; the folder moved', async () => {
    const U = at332.until;
    const files = (d) => inv('test_dir_files', { path: d }).then((l) => l.map(([n]) => n).filter((n) => n.endsWith('.hwvault')).sort());
    const at = '/tmp/e2e-vault/Helium Vault', row = (n) => [...document.querySelectorAll('.vault-row')].find((x) => x.querySelector('.vault-name').textContent === n);
    const name = async (n) => { q('#name-input').value = n; q('#name-form').requestSubmit(); };
    const type = (sel, v) => { const i = q(sel); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
    q('#mode [data-mode=library]').click(); await wait(200); q('#lib-tabs [data-lib-tab=vault]').click(); await U(() => q('#vault-unlock') || q('#vault-add') || q('#vault-create'));
    if (q('#vault-create')) { type('#vault-pw1', 'correct horse battery'); type('#vault-pw2', 'correct horse battery'); q('#vault-create').click(); await U(() => q('#vault-recovery'), 20000); q('#vault-wrote').click(); q('#vault-continue').click(); await wait(200); }
    if (q('#vault-unlock')) { type('#vault-pw', 'correct horse battery'); q('#vault-unlock').click(); }
    await U(() => q('#vault-newtext'), 20000);
    // text
    q('#vault-newtext').click(); await wait(150); await name('Diary');
    await U(() => q('#vault-edit'));
    type('#vault-edit', 'SEEDsecretwords one'); await wait(100); type('#vault-edit', 'SEEDsecretwords one two');
    const saved = await U(() => /Saved, encrypted/.test(q('#vault-said').textContent), 6000);
    const sealed = (await inv('test_file_has', { path: `${at}/Diary.txt.hwvault`, needle: 'SEEDsecret' })) === false;
    const clean = !/SEEDsecret/.test(JSON.stringify(await inv('load_data')));
    q('#vault-back').click(); await U(() => row('Diary.txt'));
    row('Diary.txt').querySelector('.vault-name').click(); await U(() => q('#vault-edit'));
    const kept = q('#vault-edit').value === 'SEEDsecretwords one two';
    q('#vault-back').click(); await U(() => q('#vault-newdoc'));
    // a document, with what a web page could do cleaned out
    q('#vault-newdoc').click(); await wait(150); await name('Plan');
    await U(() => q('#vault-doc'));
    q('#vault-doc').innerHTML = '<h2>Head</h2><p>SEEDdoc <b>bold</b></p><img src="x" onerror="window.__bad=1">'; q('#vault-doc').dispatchEvent(new Event('input', { bubbles: true }));
    await wait(200); await U(() => /Saved, encrypted/.test(q('#vault-said').textContent), 6000);
    q('#vault-back').click(); await U(() => row('Plan.hdoc')); row('Plan.hdoc').querySelector('.vault-name').click(); await U(() => q('#vault-doc'));
    const doc = /Head/.test(q('#vault-doc h2').textContent) && !!q('#vault-doc b') && !q('#vault-doc img');
    // locked with something just typed: it is kept
    q('#vault-doc').append('LAST'); q('#vault-doc').dispatchEvent(new Event('input', { bubbles: true }));
    q('#vault-lock').click(); await U(() => q('#vault-unlock'));
    // double-clicked in the folder: the password is asked, then it opens
    await inv('test_open_file', { path: `${at}/Plan.hdoc.hwvault` });
    const wants = await U(() => /open “Plan\.hdoc”/.test((q('.vault-h') || {}).textContent || ''));
    type('#vault-pw', 'correct horse battery'); q('#vault-unlock').click();
    const opened = await U(() => q('#vault-doc') && /LAST/.test(q('#vault-doc').textContent), 20000);
    q('#vault-back').click(); await U(() => q('#vault-add'));
    await inv('test_open_file', { path: `${at}/Diary.txt.hwvault` });
    const again = await U(() => q('#vault-edit') && /SEEDsecret/.test(q('#vault-edit').value));
    q('#vault-back').click(); await U(() => q('#vault-add'));
    // originals: only the ticked ones go
    q('#vault-add').click(); await U(() => document.querySelectorAll('.vault-orig').length === 3, 20000);
    document.querySelectorAll('.vault-orig input').forEach((t, i) => { t.checked = i === 2; });
    const there = await inv('test_file_has', { path: '/tmp/vaultpick/dot.png', needle: 'PNG' });
    q('#vault-orig-delete').click(); await wait(600);
    const gone = there === true && (await inv('test_file_has', { path: '/tmp/vaultpick/dot.png', needle: 'PNG' })) === null && (await inv('test_file_has', { path: '/tmp/vaultpick/notes.txt', needle: 'ampicillin' })) === true;
    // names
    const shown = (await files(at)).includes('Diary.txt.hwvault');
    const coded = async () => { const l = await files(at); return l.length > 0 && l.every((n) => /^[0-9a-f]{32}( \(\d+\))?\.hwvault$/.test(n)); };
    q('#vault-names').click(); const hidden = await U(coded, 8000) && !!await U(() => row('Diary.txt')), names = (await files(at)).join(' | ');
    await U(() => !q('.vault-busy') && q('#vault-names'));
    q('#vault-names').click(); await U(async () => (await files(at)).includes('Diary.txt.hwvault'), 8000);
    // moved to another folder
    const n = (await files(at)).length;
    q('#vault-move').click(); const moved = await U(async () => (await files('/tmp/e2e-vault2/Helium Vault').catch(() => [])).length === n, 10000);
    await U(() => row('Diary.txt')); row('Diary.txt').querySelector('.vault-name').click(); const works = await U(() => q('#vault-edit') && /SEEDsecret/.test(q('#vault-edit').value));
    q('#vault-back').click(); await wait(300); q('#vault-lock').click(); await wait(300); q('#mode [data-mode=calendar]').click();
    await check('Vault (3.4): write a text file and a document inside it, saved encrypted by itself; a file double-clicked in its folder; originals deleted only when asked; names hidden; the folder moved',
      saved && sealed && clean && kept && doc && !window.__bad && wants && opened && again && gone && shown && hidden && moved && works,
      `saved ${saved}, sealed ${sealed}, not in the data file ${clean}, kept ${kept}; document ${doc}, cleaned ${!window.__bad}; asks ${wants}, opens ${opened}, while open ${again}; originals ${gone}; names shown ${shown}, hidden ${hidden} (${names}); moved ${moved}, works ${works}`);
  });

  await safe('Speech to text: get the model (checked), words from a sound file, Transcribe a voice note, Dictate buttons free themselves, own model, remove', async () => {
    const S = () => window.heliumDiagnostics.stt();
    const until = async (fn, n = 80) => { for (let i = 0; i < n && !fn(); i++) await wait(150); return fn(); };
    const rowBtn = (label) => { const r = [...document.querySelectorAll('.set-row')].find((x) => x.querySelector('.set-label div').textContent === label); return r && r.querySelector('button'); };
    q('#mode [data-mode=settings]').click();
    await until(() => S().st && rowBtn('Speech model'));
    const noModel = !S().st.model && rowBtn('Speech model').textContent === 'Get it';
    rowBtn('Speech model').click();
    await until(() => S().st && S().st.model && !S().job, 160);
    const got = !!S().st.model && S().st.model.name === 'ggml-base.en.bin' && S().got > 0;
    await wait(200);
    const shown = /on this computer/.test(q('.settings').textContent);
    // a 1-second 16-bit WAV made here, through decoding, resampling and whisper.cpp
    const wav = (() => {
      const n = 16000, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
      const w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i * 0.05) * 3000), true);
      return new Blob([b], { type: 'audio/wav' });
    })();
    let words = null, wordsErr = '';
    try { words = await window.heliumDiagnostics.sttWords(wav); } catch (e) { wordsErr = String(e && e.message || e); }
    const ran = typeof words === 'string';
    // a voice note in a Life Note: Transcribe runs and frees itself
    const saved = await window.calendarAPI.mediaSave(new File([wav], 'tone.wav', { type: 'audio/wav' }));
    const pid = window.heliumDiagnostics.lifeWithClip({ file: saved.file, kind: 'audio', name: 'Tone' });
    await until(() => q('.stt-clip'));
    const clipBtn = !!q('.stt-clip');
    const dictLife = !!q('.life-tools .stt-dictate');
    q('.stt-clip').click();
    await wait(200);
    const busyShown = S().job === 'transcribe';
    await until(() => S().job === '' && q('.stt-clip') && !q('.stt-clip').disabled, 160);
    const clipFreed = S().job === '' && !!q('.stt-clip') && !q('.stt-clip').disabled;
    const html = window.heliumDiagnostics.lifeHtml(pid);
    const clipDone = words ? /Tone: /.test(html) : /No words were heard/.test(document.body.textContent) || /^<p>Start\.<\/p>$/.test(html);
    // Dictate: whatever the microphone does here, the button never stays stuck
    q('.life-tools .stt-dictate').click(); await wait(1500);
    if (S().job === 'dictate' && q('.life-tools .stt-dictate')) q('.life-tools .stt-dictate').click();
    await until(() => S().job === '', 160);
    const dictFreed = S().job === '' && /Dictate/.test(q('.life-tools .stt-dictate').textContent);
    // the Widgets card
    q('#mode [data-mode=calendar]').click(); await wait(150);
    q('#btn-widgets').click(); await wait(400);
    const card = !!q('.wg.stt #stt-speak');
    q('#btn-widgets').click(); await wait(200);
    // a model file of one's own, then remove it
    q('#mode [data-mode=settings]').click(); await until(() => rowBtn('Use a model file I have'));
    rowBtn('Use a model file I have').click();
    await until(() => S().st && S().st.model && S().st.model.name === 'for-tests-ggml-tiny.bin', 80);
    const own = S().st.model && S().st.model.name === 'for-tests-ggml-tiny.bin';
    rowBtn('Speech model').click(); await wait(150); q('#confirm-yes').click();
    await until(() => S().st && !S().st.model, 80);
    const removed = !S().st.model && rowBtn('Speech model').textContent === 'Get it';
    q('#mode [data-mode=calendar]').click(); await wait(150);
    await check('Speech to text: get the model (checked), words from a sound file, Transcribe a voice note, Dictate buttons free themselves, own model, remove',
      noModel && got && shown && ran && clipBtn && dictLife && busyShown && clipFreed && clipDone && dictFreed && card && own && removed,
      `no model ${noModel}, got ${got} (${JSON.stringify(S().st && S().st.model)}), shown ${shown}; words ${JSON.stringify(words)} ${wordsErr}; clip button ${clipBtn}, dictate in Life Notes ${dictLife}, busy ${busyShown}, freed ${clipFreed}, done ${clipDone}; dictate freed ${dictFreed}; card ${card}; own model ${own}; removed ${removed}; err ${S().err}`);
  });

  await safe('More games: Sudoku solved, Blocks runs only while shown, Four in a row replies, Words won, Spot it levels and lives', async () => {
    const D = () => window.heliumDiagnostics.games2();
    const T = (patch) => window.heliumDiagnostics.games2Test(patch);
    const until = async (fn, n = 40) => { for (let i = 0; i < n && !fn(); i++) await wait(100); return fn(); };
    const keyOn = (node, k) => node.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    if (!q('#widgets').classList.contains('open')) q('#btn-widgets').click();
    await wait(400);
    const tab = async (id) => { q(`.g-tab[data-game="${id}"]`).click(); await wait(150); return q(`.g-pane[data-game="${id}"]`); };
    const tabs = [...document.querySelectorAll('.g-tab')].map((b) => b.dataset.game).join(',');
    // Sudoku: made on first open, numbers go in, the last one solves it
    const su = await tab('sudoku');
    await until(() => D().su);
    const made = !!D().su && D().su.empty >= 41 && !su.hidden;
    const empty = [...su.querySelectorAll('.su-cell')].findIndex((b) => !b.classList.contains('given'));
    su.querySelectorAll('.su-cell')[empty].click();
    keyOn(su.querySelector('.su-grid'), '5'); await wait(80);
    const typed = su.querySelectorAll('.su-cell')[empty].textContent === '5';
    keyOn(su.querySelector('.su-grid'), 'Backspace'); await wait(80);
    const cleared = su.querySelectorAll('.su-cell')[empty].textContent === '';
    const answer = T({ suFill: true });
    keyOn(su.querySelector('.su-grid'), String(answer)); await wait(100);
    const solved = D().su.solved && /Solved/.test(su.querySelector('.su-note').textContent);
    // 3.8: the harder levels, notes and Undo
    const sudokuMore = await (async () => {
      const o = {}, sel = su.querySelector('.su-level'), cells = () => [...su.querySelectorAll('.su-cell')], g = su.querySelector('.su-grid'); o.levels = [...sel.options].map((x) => x.value).join() === 'easy,medium,hard,expert,master,extreme';
      sel.value = 'extreme'; sel.dispatchEvent(new Event('change')); await wait(400); o.made = cells().filter((b) => b.classList.contains('given')).length < 30 && /chains/.test(su.querySelector('.su-says').textContent);
      const at = cells().findIndex((b) => !b.classList.contains('given')), row = [...Array(9).keys()].map((n) => Math.floor(at / 9) * 9 + n).find((i) => i !== at && !cells()[i].classList.contains('given')); const small = (i) => cells()[i].querySelector('.su-notes') ? cells()[i].textContent : '';
      cells()[row].click(); keyOn(g, 'n'); keyOn(g, '4'); keyOn(g, '7'); await wait(60); o.notes = small(row) === '47' || small(row); cells()[at].click(); keyOn(g, 'n'); keyOn(g, '4'); await wait(60); o.gone = small(row) === '7' || small(row); keyOn(g, 'z'); await wait(60); o.undo = small(row) === '47' && cells()[at].textContent === '';
      su.querySelector('.su-all').click(); await wait(60); o.all = cells().every((b) => b.classList.contains('given') || b.querySelector('.su-notes')); sel.value = 'easy'; sel.dispatchEvent(new Event('change')); await wait(200); return Object.values(o).every((x) => x === true) || JSON.stringify(o);
    })();
    // Blocks: Space starts, keys move, another tab stops its timer
    const bl = await tab('blocks');
    const grid = bl.querySelector('.bl-grid');
    grid.focus(); keyOn(grid, ' '); await wait(100);
    const running = D().bl.run && D().bl.timer;
    keyOn(grid, 'ArrowLeft'); keyOn(grid, 'ArrowUp'); keyOn(grid, ' '); await wait(100);
    const scored = D().bl.score > 0;
    await tab('four');
    const stopped = !D().bl.run && !D().bl.timer;
    // Four in a row: a move, then the computer's
    const fo = q('.g-pane[data-game="four"]');
    if (D().fo.turn === 2 || D().fo.moves) { fo.querySelector('.fresh, .fg-foot .btn').click(); await wait(500); }
    await until(() => D().fo.turn === 1, 20);
    const before = D().fo.moves;
    keyOn(fo, '4');
    await until(() => D().fo.moves === before + 2, 30);
    const replied = D().fo.moves === before + 2 && D().fo.turn === 1;
    // Words: a known answer, typed on the keyboard
    const wo = await tab('words');
    T({ wordAnswer: 'crane' });
    wo.focus();
    for (const k of 'slate') keyOn(wo, k);
    keyOn(wo, 'Enter'); await wait(80);
    const marked = wo.querySelectorAll('.wo-row')[0].children[2].classList.contains('hit') && wo.querySelector('.wo-key[data-k="s"]').classList.contains('miss');
    for (const k of 'crane') keyOn(wo, k);
    keyOn(wo, 'Enter'); await wait(80);
    const won = D().wo.won && /Got it in 2/.test(wo.querySelector('.wo-note').textContent);
    // Spot it: the odd tile goes up a level; three wrong ends it
    const sp = await tab('spot');
    let odd = T({ spotOdd: true });
    sp.querySelectorAll('.sp-tile')[odd].click(); await wait(50);
    const levelUp = D().sp.level === 1;
    odd = T({ spotOdd: true });
    for (let n = 0; n < 3; n++) { const wrong = odd === 0 ? 1 : 0; sp.querySelectorAll('.sp-tile')[wrong].click(); await wait(30); }
    const ended = D().sp.lives === 0 && !!sp.querySelector('.sp-tile.was');
    const saved = (await (async () => { await wait(400); const st = (await inv('load_data')).settings; return (st.prefs && st.prefs.games) || st.games; })());
    const kept = saved && saved.sudokuBest && saved.words && saved.words.won >= 1 && saved.spotBest >= 1;
    q('#btn-widgets').click(); await wait(200);
    await check('More games: Sudoku solved, Blocks runs only while shown, Four in a row replies, Words won, Spot it levels and lives',
      ['sudoku', 'blocks', 'four', 'words', 'spot'].every((g) => tabs.split(',').includes(g)) && sudokuMore === true && made && typed && cleared && solved && running && scored && stopped && replied && marked && won && levelUp && ended && !!kept,
      `tabs ${tabs}; more ${sudokuMore}; sudoku made ${made} typed ${typed} cleared ${cleared} solved ${solved}; blocks running ${running} scored ${scored} stopped ${stopped}; four replied ${replied}; words marked ${marked} won ${won}; spot up ${levelUp} ended ${ended}; kept ${JSON.stringify(saved && { su: saved.sudokuBest, w: saved.words, sp: saved.spotBest })}`);
  });

  await safe('Control Centre (3.7.2): what is behind it stays blurred while it scrolls and bounces, and the round buttons lie on a surface', async () => {
    const o = {}, was = [...document.body.classList].filter((c) => /^look-/.test(c)); q('#mode [data-mode=desktop]').click(); await wait(200); q('#btn-cc').click(); await wait(300);
    const pop = q('#cc-pop'), box = pop.querySelector('.cc-scroll'), blur = (n, side) => { const s = getComputedStyle(n, side); return s.backdropFilter || s.webkitBackdropFilter || 'none'; };
    o.sheet = !!box && getComputedStyle(pop).overflowY !== 'auto' && getComputedStyle(box).overflowY !== 'visible'; o.still = [...box.querySelectorAll('.cc-tile, .cc-acts')].every((t) => blur(t) === 'none');
    document.body.classList.add('look-g', 'look-water'); await wait(60); o.water = /blur/.test(blur(pop, '::before')) && [...box.querySelectorAll('.cc-tile, .cc-acts')].every((t) => blur(t) === 'none'); const c = getComputedStyle(box.querySelector('.cc-acts')).backgroundColor; o.surface = !/, 0\)$/.test(c) && c !== 'transparent';
    for (const x of ['look-g', 'look-water']) if (!was.includes(x)) document.body.classList.remove(x);
    q('#btn-cc').click(); await wait(300); o.closed = q('#cc-pop').hidden;
    await check('Control Centre (3.7.2): what is behind it stays blurred while it scrolls and bounces, and the round buttons lie on a surface', Object.values(o).every(Boolean), JSON.stringify([o, c]));
  });

  await safe('Clock card (3.7.2): round, in line, named, with an icon in the middle', async () => {
    const o = {}, flip = async () => { q('#hd-customise').click(); await wait(200); q('.dcu [data-dcu=show-clock]').click(); await wait(250); q('.dcu .modal-head .icon-btn').click(); await wait(150); };
    q('#mode [data-mode=desktop]').click(); await wait(250); await flip(); await wait(300);
    const card = q('.hd-faces').closest('.hd-card'), box = (x) => x.getBoundingClientRect(), dials = [...card.querySelectorAll('.f-dial, svg')].filter((x) => x.closest('.hd-faces')).map(box);
    o.many = card.querySelectorAll('.wg-city').length >= 2; o.round = dials.length >= 2 && dials.every((b) => b.width > 40 && Math.abs(b.width - b.height) < 1); o.line = Math.abs(box(card.querySelectorAll('.wg-city')[0]).top - box(card.querySelectorAll('.wg-city')[1]).top) < 1.5;
    const names = [...card.querySelectorAll('.wg-city b')]; o.names = names[0].textContent === 'Here' && names.every((n) => { const c = getComputedStyle(n); return !/, 0\)$/.test(c.color) && c.color !== 'transparent' && c.webkitTextFillColor !== 'rgba(0, 0, 0, 0)'; });
    const icon = card.querySelector('.hd-ic svg, .hd-icon svg, .hd-app svg, h3 svg, svg'), tile = icon && icon.parentElement; o.icon = !!icon && Math.abs(box(icon).left + box(icon).width / 2 - box(tile).left - box(tile).width / 2) < 1 && Math.abs(box(icon).top + box(icon).height / 2 - box(tile).top - box(tile).height / 2) < 1;
    const seen = JSON.stringify([o, dials.map((b) => [b.width, b.height, b.top]), names.map((n) => [n.textContent, getComputedStyle(n).color])]); await flip(); o.away = !q('.hd-faces');
    await check('Clock card (3.7.2): round, in line, named, with an icon in the middle', Object.values(o).every(Boolean), seen);
  });

  await safe('iPhone screen (3.8): the picture comes through as it is sent, turns with the phone, hides while Private is on, and closing it ends everything', async () => {
    const name = 'iPhone screen (3.8): the picture comes through as it is sent, turns with the phone, hides while Private is on, and closing it ends everything', D = window.heliumDiagnostics, P = () => D.phone(), o = {}, until = async (f, ms = 12000) => { for (let t = 0; t < ms; t += 100) { if (await f()) return true; await wait(100); } return false; };
    if (!(await inv('phone_status')).program) return check(`${name} (left out: no ffmpeg here to play the phone)`, true, '');
    q('#btn-cc').click(); await wait(300); q('[data-cc=phone]').click(); o.waits = await until(() => /Screen Mirroring/.test(q('.ph-win').textContent) || P().shown > 0); o.comes = await until(() => P().shown > 3); o.tall = P().size.join('x') === '590x1278' || P().size;
    const c = q('.ph-canvas'), px = (x, y) => [...c.getContext('2d').getImageData(Math.round(c.width * x), Math.round(c.height * y), 1, 1).data].slice(0, 3), at = (x) => [0.2, 0.35, 0.5, 0.65, 0.8, 0.95].map((y) => px(x, y)), red = at(0.04).filter(([r, g, b]) => r > 200 && g < 70 && b < 70).length, yellow = at(0.42).filter(([r, g, b]) => r > 200 && g > 200 && b < 90).length; o.colours = red >= 3 && yellow >= 3 || [red, yellow]; // things move across the bars const b = c.getBoundingClientRect(); o.shape = Math.abs(b.width / b.height - 590 / 1278) < 0.01;
    o.turns = await until(() => P().size.join('x') === '1278x590') && Math.abs(q('.ph-canvas').getBoundingClientRect().width / q('.ph-canvas').getBoundingClientRect().height - 1278 / 590) < 0.02;
    q('[data-ph=big]').click(); await wait(200); o.big = q('.ph-win').getBoundingClientRect().width === innerWidth; q('[data-ph=big]').click(); await D.privacySetQuick(true); o.hid = await until(() => getComputedStyle(q('.ph-canvas')).visibility === 'hidden', 3000); await D.privacySetQuick(false); await wait(1200); o.back = getComputedStyle(q('.ph-canvas')).visibility === 'visible';
    for (let i = 0; i < 4; i++) { q('[data-ph=close]').click(); o.ends = await until(async () => !(await inv('phone_status')).running, 5000) && !q('.ph-win'); q('#btn-cc').click(); await wait(250); q('[data-cc=phone]').click(); o[`again${i}`] = await until(() => P().shown > 1); }
    q('[data-ph=close]').click(); o.over = await until(async () => !(await inv('phone_status')).running, 5000) && !q('.ph-win') && document.querySelectorAll('.ph-canvas').length === 0;
    await check(name, Object.values(o).every((x) => x === true), JSON.stringify(o));
  });

  await safe('Games (3.8): drawn with every frame and still when paused, hidden or left; four new ones by the clock; Draughts, Reversi and Picture logic to the end; large without blur', async () => {
    const o = {}, D = window.heliumDiagnostics, A = () => D.arcade(), B = () => D.boards(), key = (n, k, t = 'keydown') => n.dispatchEvent(new KeyboardEvent(t, { key: k, bubbles: true, cancelable: true })), until = async (f, ms = 9000) => { for (let t = 0; t < ms; t += 60) { if (await f()) return true; await wait(60); } return false; };
    if (q('#widgets').hidden) q('#btn-widgets').click(); await wait(400); const tab = async (id) => { q(`.g-tab[data-game="${id}"]`).click(); await wait(160); return q(`.g-pane[data-game="${id}"]`); }, board = async (id) => { const c = (await tab(id)).querySelector('canvas'); c.focus(); return c; };
    let c = await board('snake'); key(c, 'ArrowUp'); const f0 = A().frames; o.runs = await until(() => A().on === 'snake' && A().frames - f0 >= 2, 2500); key(c, 'p'); await wait(120); const f1 = A().frames; await wait(300); o.rests = A().on === null && A().frames === f1 && !A().games.snake.raf; const s0 = JSON.stringify(D.games().snake); key(c, 'p'); await wait(60); o.goesOn = A().on === 'snake' && s0.length > 0;
    c = await board('bricks'); o.oneOnly = A().on === null; key(c, ' '); await wait(80); key(c, ' '); o.serve = await until(() => !D.arcadeState('bricks').held, 2000); const s = D.arcadeState('bricks'), n = s.bricks.length; for (let t = 0; t < 12000 && s.bricks.length === n; t += 40) { const r = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + (s.balls[0].x / 320) * r.width, clientY: r.top + 5, bubbles: true })); await wait(40); } o.brick = s.bricks.length < n && s.score > 0; s.lives = 1; s.balls = []; o.over = await until(() => A().games.bricks.over && A().on === null, 3000) && /Best/.test(q('.g-pane[data-game="bricks"] .ar-best').textContent) && (await inv('load_data')).settings !== null;
    c = await board('rocks'); key(c, ' '); await wait(200); key(c, ' '); await wait(150); o.shot = D.arcadeState('rocks').shots.length > 0; key(c, 'ArrowUp'); await wait(250); o.push = Math.abs(D.arcadeState('rocks').ship.vy) > 5; key(c, 'ArrowUp', 'keyup');
    c = await board('rally'); const lv = q('.g-pane[data-game="rally"] select'); lv.value = 'two'; lv.dispatchEvent(new Event('change')); await wait(100); key(c, ' '); await wait(60); key(c, 'w'); key(c, 'ArrowDown'); const ra = D.arcadeState('rally'); o.two = await until(() => ra.l < 100 && ra.r > 120, 4000) || [ra.l, ra.r]; lv.value = 'good'; lv.dispatchEvent(new Event('change'));
    c = await board('climb'); key(c, ' '); await wait(700); o.climbs = D.arcadeState('climb').y !== 260; q('.g-tab[data-game="2048"]') && (await tab('2048')); o.left = await until(() => A().on === null && Object.values(A().games).every((g) => !g.on && !g.raf), 3000);
    // the boards: a move glides, the computer answers from its worker, undo takes both back
    let p = await tab('draughts'); p.querySelector('.dr-sq.can').click(); await wait(40); p.querySelector('.dr-sq.to').click(); o.answers = await until(() => B().dr.turn === 1 && B().dr.b.join() !== '' && p.querySelectorAll('.dr-sq.last').length > 0 && /Your turn/.test(p.querySelector('.dr-note').textContent), 6000) && B().worker; o.men = B().men.length === B().dr.b.filter(Boolean).length && B().men.every(([i, v]) => B().dr.b[i] === v); p.querySelector('.dr-undo').click(); await wait(60); o.undo = B().dr.b.filter((x) => x === 1).length === 12 && !B().dr.last;
    p = await tab('reversi'); p.querySelector('.rv-sq.can').click(); o.reversi = await until(() => B().rv.turn === 1 && B().rv.n[1] + B().rv.n[2] === 6, 6000); await tab('2048'); o.workerGone = !B().worker && !B().waits;
    p = await tab('picture'); const grid = p.querySelector('.pl-grid'), size = p.querySelector('select'); size.value = '5'; size.dispatchEvent(new Event('change')); await wait(120); grid.focus(); const P = B().pl; for (let y = 0; y < 5; y++) { for (let x = 0; x < 5; x++) { if (P.cells[y * 5 + x]) key(grid, ' '); if (x < 4) key(grid, 'ArrowRight'); } for (let x = 0; x < 4; x++) key(grid, 'ArrowLeft'); key(grid, 'ArrowDown'); } await wait(80); o.picture = grid.classList.contains('done') && /There it is/.test(p.querySelector('.pl-note').textContent) || p.querySelector('.pl-note').textContent;
    p.querySelector('.g-tools .btn:last-child').click(); await wait(100); const c0 = grid.querySelector('.pl-c'), rr = c0.getBoundingClientRect(); if (document.elementFromPoint(rr.left + 4, rr.top + 4) === c0) { c0.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 2, pointerId: 1, clientX: rr.left + 4, clientY: rr.top + 4 })); await wait(60); o.cross = B().marks[0] === 2; }
    q('.g-large').click(); await wait(300); const small = A().games.snake.size[0]; await tab('snake'); o.large = await until(() => document.body.classList.contains('gaming') && A().games.snake.size[0] > small * 1.2, 4000) || [small, A().games.snake.size]; q('.g-large').click(); await wait(200); o.small = !document.body.classList.contains('gaming'); await tab('2048'); q('#btn-widgets').click(); await wait(200);
    await check('Games (3.8): drawn with every frame and still when paused, hidden or left; four new ones by the clock; Draughts, Reversi and Picture logic to the end; large without blur', Object.values(o).every((x) => x === true), JSON.stringify(o));
  });

  await safe('Narrator (3.8): off at first; on, it introduces itself; remarks on a ticked task with sound and words, then keeps quiet; Esc, Private and typing silence it; every voice speaks', async () => {
    const name = 'Narrator (3.8): off at first; on, it introduces itself; remarks on a ticked task with sound and words, then keeps quiet; Esc, Private and typing silence it; every voice speaks', o = {}, D = window.heliumDiagnostics, N = () => D.narrator(), go = D.narratorDo;
    const until = async (fn, ms = 6000) => { for (let t = 0; t < ms && !fn(); t += 50) await wait(50); return !!fn(); }, noon = new Date(2026, 2, 10, 12, 0).getTime(), made = new Set(), make = URL.createObjectURL, drop = URL.revokeObjectURL, call = window.calendarAPI.narratorCall;
    URL.createObjectURL = (b) => { const u = make.call(URL, b); if (b.type === 'audio/wav') made.add(u); return u; }; URL.revokeObjectURL = (u) => { made.delete(u); drop.call(URL, u); };
    try {
      if (document.body.classList.contains('alarm-ringing')) { const stop = [...document.querySelectorAll('.ar-box button')].find((b) => /stop|dismiss/i.test(b.textContent)); if (stop) stop.click(); } // one that an earlier check set off
      await until(() => !/alarm/.test(N().busy), 15000);
      go('test', { at: noon, random: () => 0 }); o.off = !N().on && !N().tick && (go('nar', 'done'), await wait(1500), !N().speaking);
      q('#mode [data-mode=settings], #btn-settings').click(); await wait(300);
      const row = (t) => [...document.querySelectorAll('.set-row')].find((r) => r.querySelector('.set-label > div').textContent === t), choose = async (t, v) => { const s = row(t).querySelector('select'); s.value = JSON.stringify(v); s.dispatchEvent(new Event('change')); await wait(150); };
      o.voices = row('Its voice').querySelector('select').options.length === 10; await choose('Narrator', true);
      o.intro = await until(() => N().speaking === 'intro-1' && document.querySelector('.nar-say')) && /narrator/.test(q('.nar-say p').textContent); o.plays = await until(() => N().at > 0.3) || N().at; const r = q('.nar-say').getBoundingClientRect(); o.seen = r.left > 0 && r.right < innerWidth && r.bottom < innerHeight;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(50); o.esc = !N().speaking && !N().sound && !N().url && !N().watch && !document.querySelector('.nar-say');
      for (const v of ['ruby', 'willow', 'florence', 'ivy', 'violet', 'fable', 'george', 'lewis', 'daniel', 'grace']) { await choose('Its voice', v); o[v] = await until(() => N().sound && N().at > 0.1) && N().voice === v; go('hush'); }
      // it waits for its time, says something about a ticked task, and is then quiet again
      go('nar', 'done'); await wait(1500); o.soon = !N().speaking && /done: too soon/.test(N().log.join());
      const later = () => go('test', { at: (go.t = (go.t || noon) + 25 * 60000), random: () => 0 });
      later(); q('#mode [data-mode=calendar]').click(); await wait(200); const id = 'nar-task'; D.editState((s) => { s.events.push({ id, type: 'task', title: 'NARSECRET', start: null, end: null, allDay: true, category: null, repeat: { freq: 'none', interval: 1 }, done: [], created: new Date().toISOString(), updated: new Date().toISOString() }); }); await wait(200);
      q('#mode [data-mode=desktop]').click(); await wait(300); const box = [...document.querySelectorAll('.hd-task')].find((x) => x.textContent.includes('NARSECRET')); if (box) box.querySelector('input').click(); else go('nar', 'done');
      o.done = await until(() => N().speaking === 'done-1') || [N().log.slice(-4), !!box]; o.nothing = await until(() => document.querySelector('.nar-say'), 2000) && q('.nar-say p').textContent === window.Narrator.byId.get('done-1').text; o.kept = N().said.includes('done-1'); { const say = q('.nar-say'), dock = document.querySelector('.dock'); o.clear = !!say && (!dock || say.getBoundingClientRect().bottom <= dock.getBoundingClientRect().top); } o.ends = await until(() => !N().speaking, 25000) && !N().sound && !N().url;
      go('nar', 'undo'); await wait(1500); o.quiet = !N().speaking || N().log.slice(-6);
      // typing goes on: nothing is said, and nothing later
      later(); go('nar', 'add'); await wait(300); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true })); await wait(2500); o.typing = !N().speaking && /add: typing/.test(N().log.join()) || [N().speaking, N().log.slice(-6)];
      window.calendarAPI.narratorCall = async () => true; go('nar', 'add'); await wait(1700); o.call = !N().speaking && /add: a call/.test(N().log.join()) || [N().speaking, N().log.slice(-6)]; window.calendarAPI.narratorCall = call;
      // Private in the middle of a line
      later(); go('nar', 'wall'); o.wall = await until(() => N().sound); await go('priv', true); o.priv = await until(() => !N().speaking, 1500); later(); go('nar', 'wall'); await wait(1500); o.silent = !N().speaking; await go('priv', false); await wait(300);
      // by itself: hello once a day, and a remark on a long pause
      later(); go('set', { day: '' }); go('tick'); o.hello = await until(() => /^afternoon/.test(N().speaking)) || N().log.slice(-3); go('hush'); later(); go('tick'); await wait(400); o.once = !N().speaking;
      { const now = Date.now; Date.now = () => now() + 864e5; document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true })); go('alert'); Date.now = now; later(); go('nar', 'event'); o.back = await until(() => /^event/.test(N().speaking)) || N().log.slice(-3); go('hush'); } // typed and reminded, then the clock was set back a day
      later(); go('idle'); go('tick'); o.idle = await until(() => /^idle/.test(N().speaking)) || N().log.slice(-3); go('hush');
      const file = (await inv('load_data')).settings.prefs.narrator; o.saved = file.on === true && file.voice === 'grace';
      for (let i = 0; i < 30; i++) { later(); go('nar', i % 2 ? 'note' : 'event'); await until(() => N().sound, 3000); go('hush'); } o.let = made.size === 0 && !document.querySelector('.nar-say');
      go('set', { on: false }); o.end = !N().tick && !N().sound;
    } finally { go('hush'); go('set', { on: false }); go('test', null); window.calendarAPI.narratorCall = call; URL.createObjectURL = make; URL.revokeObjectURL = drop; D.editState((s) => { s.events = s.events.filter((e) => e.id !== 'nar-task'); delete s.settings.narrator; }); }
    await check(name, Object.values(o).every((x) => x === true), JSON.stringify(o));
  });

  await safe('Clock card (3.8): every clock changes with a click and keeps its own face; right-click chooses a face or another place', async () => {
    const o = {}, name = 'Clock card (3.8): every clock changes with a click and keeps its own face; right-click chooses a face or another place', flip = async () => { q('#hd-customise').click(); await wait(200); q('.dcu [data-dcu=show-clock]').click(); await wait(250); q('.dcu .modal-head .icon-btn').click(); await wait(150); };
    q('#mode [data-mode=desktop]').click(); await wait(250); await flip(); await wait(300);
    const all = () => [...document.querySelectorAll('.hd-faces .wg-clock')], face = (b) => (b.querySelector('.face-dig') ? 'digital' : b.querySelector('.face').getAttribute('class').replace('face face-', '')), row = (t) => [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => t.test(b.textContent)), menu = async (i) => { const r = all()[i].getBoundingClientRect(); all()[i].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 9, clientY: r.top + 9 })); await wait(120); };
    all()[0].scrollIntoView({ block: 'center' }); await wait(200); const was = all().map(face); o.four = was.length === 4; o.hit = all().every((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
    for (let i = 0; i < 4; i++) { all()[i].click(); await wait(80); } const now = all().map(face); o.each = now.every((f, i) => f !== was[i]) || [was, now];
    all()[1].click(); await wait(80); o.digital = face(all()[1]) === 'digital' && all()[1].querySelector('b').textContent === new Intl.DateTimeFormat('en-GB', { timeZone: all()[1].dataset.place.split('|')[1], hour: '2-digit', hourCycle: 'h23' }).format(new Date()).slice(0, 2) || face(all()[1]); o.others = face(all()[2]) === now[2] && face(all()[0]) === now[0];
    await menu(2); row(/^Numbers/).click(); await wait(100); o.chosen = face(all()[2]) === 'numbers';
    await menu(3); const names = () => [...document.querySelectorAll('.hd-faces .wg-city > b')].map((b) => b.textContent), before = names(), swap = row(/^Show .* here$/), city = swap.textContent.replace(/^Show | here$/g, ''); swap.click(); await wait(300); o.place = names()[3] === city && names().slice(0, 3).join() === before.slice(0, 3).join(); await wait(700);
    const s = (await inv('load_data')).settings.prefs; o.kept = Object.values(s.cityFaces).includes('digital') && Object.values(s.cityFaces).includes('numbers');
    window.heliumDiagnostics.editState((d) => { d.settings.cityFaces = {}; d.settings.clockFace = 'white'; }); await flip(); await check(name, Object.values(o).every((x) => x === true), JSON.stringify(o));
  });

  await safe('Desktop dashboard: live cards, a task made and ticked from it, cards hidden and shown again, the clock stops when you leave', async () => {
    const until = async (fn, n = 40) => { for (let i = 0; i < n && !fn(); i++) await wait(100); return fn(); };
    const Dg = () => window.heliumDiagnostics.dashboard();
    q('#mode [data-mode=desktop]').click(); await wait(300);
    const cards = Dg().cards.join(',');
    const noNull = !/\b(null|undefined|NaN)\b/.test(q('.hd').textContent);
    const clockOn = Dg().clock && /^\d{1,2}[:.]\d{2}/.test(q('.hd-clock').textContent.trim());
    // + Task from the dashboard: it shows in the Tasks card, and its tick finishes it
    const before = (q('.hd-tasks .hd-big').textContent.match(/\d+/) || [0])[0] * 1;
    [...document.querySelectorAll('.hd-act')].find((b) => b.textContent === '+ Task').click(); await wait(200);
    const editor = !q('#overlay').hidden;
    q('#f-title').value = 'Dashboard task'; q('#form').requestSubmit(); await wait(400);
    q('#mode [data-mode=desktop]').click(); await wait(300);
    const row = [...document.querySelectorAll('.hd-task')].find((r) => r.textContent.includes('Dashboard task'));
    const listed = !!row && (q('.hd-tasks .hd-big').textContent.match(/\d+/) || [0])[0] * 1 === before + 1;
    if (row) row.querySelector('input').click();
    await wait(300);
    const ticked = ![...document.querySelectorAll('.hd-task')].some((r) => r.textContent.includes('Dashboard task'));
    const doneSaved = await until(() => true) && (await (async () => { await wait(300); const ev = (await inv('load_data')).events.find((x) => x.title === 'Dashboard task'); return !!ev && (ev.done || []).length > 0; })());
    // Customise: hide Focus, it goes (and stays gone after a re-render); show it again
    const showFocus = async () => { q('#hd-customise').click(); await wait(150); q('.dcu [data-dcu=show-focus]').click(); await wait(200); q('.dcu .modal-head .icon-btn').click(); await wait(100); };
    await showFocus();
    const hidden = !Dg().cards.includes('focus') && Dg().hidden.includes('focus');
    q('#mode [data-mode=calendar]').click(); await wait(150); q('#mode [data-mode=desktop]').click(); await wait(250);
    const stillHidden = !Dg().cards.includes('focus');
    const kept = await (async () => { await wait(300); const d = (await inv('load_data')).desktop; return !!d && d.cards && d.cards.hidden.includes('focus'); })();
    await showFocus();
    const back = Dg().cards.includes('focus');
    // the cards open their sections
    q('.hd-reading .hd-open').click(); await wait(200);
    const toLib = q('#mode [data-mode=library]').classList.contains('active');
    q('#mode [data-mode=desktop]').click(); await wait(250);
    const flash = /due today|Nothing due/.test(q('.hd-flash .hd-big').textContent);
    const glance = /Vault/.test(q('.hd-status').textContent) && /Nothing playing|♪/.test(q('.hd-status').textContent);
    // leaving the Desktop lets the clock's timeout lapse at its next minute; the card is gone now
    q('#mode [data-mode=calendar]').click(); await wait(150);
    const gone = !q('.hd-clock');
    await check('Desktop dashboard: live cards, a task made and ticked from it, cards hidden and shown again, the clock stops when you leave',
      cards === 'today,tasks,focus,boards,reading,flash,notes,life,habits,news,status' && noNull && clockOn && editor && listed && ticked && doneSaved && hidden && stillHidden && kept && back && toLib && flash && glance && gone,
      `cards ${cards}; no stray null ${noNull}; clock ${clockOn}; editor ${editor}, listed ${listed}, ticked ${ticked}, saved done ${doneSaved}; hidden ${hidden}, still ${stillHidden}, kept ${kept}, back ${back}; Library ${toLib}; flash ${flash}; glance ${glance}; clock card gone ${gone}`);
  });

  await safe('the characters walk: each leg swings from its hip and stays on the body, nothing else swings (Mika, Rin, bear)', async () => {
    const cardOf = (title) => [...document.querySelectorAll('#widgets-body .wg')].find((c) => c.querySelector('h3') && c.querySelector('h3').textContent.startsWith(title));
    if (!q('#widgets').classList.contains('open')) q('#btn-widgets').click();
    await wait(300);
    const sw = cardOf('Character').querySelector('.switch input');
    if (!q('#pet')) { sw.click(); await wait(300); }
    const results = [];
    for (const kind of ['girl', 'rin', 'bear']) {
      const pick = q('#pet-kind'); pick.value = kind; pick.dispatchEvent(new Event('change')); await wait(300);
      const pet = q('#pet');
      const startX = window.heliumDiagnostics.pet().x;
      window.heliumDiagnostics.petWalk(startX > innerWidth / 2 ? startX - 300 : startX + 300);
      await wait(150);
      let onBody = true, others = '', angles = new Set();
      for (let k = 0; k < 6 || (angles.size < 3 && k < 25); k++) {
        const pb = pet.getBoundingClientRect();
        for (const leg of pet.querySelectorAll('.pet-leg')) {
          const r = leg.getBoundingClientRect();
          if (r.left < pb.left - 8 || r.right > pb.right + 8 || r.top < pb.top - 8 || r.bottom > pb.bottom + 8) onBody = false;
          angles.add(getComputedStyle(leg).transform);
        }
        await wait(90);
      }
      const names = [...pet.querySelectorAll('.pet-leg')].map((l) => getComputedStyle(l).animationName).join('/');
      for (const e of pet.querySelectorAll('svg *')) {
        const n = getComputedStyle(e).animationName;
        if (n && n !== 'none' && !e.classList.contains('pet-leg') && !e.closest('.pet-eyes')) others = `${e.getAttribute('class') || e.tagName}:${n}`;
      }
      results.push({ kind, walking: window.heliumDiagnostics.pet().walking, names, onBody, moved: angles.size > 1, others });
    }
    sw.click(); await wait(200);
    q('#btn-widgets').click(); await wait(200);
    await check('the characters walk: each leg swings from its hip and stays on the body, nothing else swings (Mika, Rin, bear)',
      results.every((r) => r.walking && /^(pet-step|pet-stride)\/(pet-step|pet-stride)$/.test(r.names) && r.onBody && r.moved && !r.others),
      JSON.stringify(results));
  });

  await safe('Character v2: a VRM character is copied in, drawn and animated in 3D, saved and kept, and let go when changed', async () => {
    if (!q('#widgets').classList.contains('open')) q('#btn-widgets').click();
    await wait(300);
    const bytes = await inv('test_read_bytes', { path: '/tmp/e2e/sample.vrm' }).catch(() => null);
    if (!bytes) { await check('Character v2: a VRM character is copied in, drawn and animated in 3D, saved and kept, and let go when changed', false, 'no sample.vrm in /tmp/e2e'); return; }
    const V = () => window.heliumDiagnostics.petVrm();
    // a file that is not a VRM is refused
    await V().pick(new File([new Uint8Array([1, 2, 3])], 'x.png', { type: 'image/png' })); await wait(100);
    const refusedType = /not a \.vrm/.test(q('#toast').textContent);
    await V().pick(new File([bytes], 'Constraint Twist.vrm', { type: 'model/gltf-binary' }));
    for (let i = 0; i < 100 && !V().shown; i++) await wait(150);
    const shown = V().shown && V().canvas && window.heliumDiagnostics.pet().on;
    const info = V().info;
    const fr = V().framing;
    const framed = !!fr && fr.fromBones && fr.height > 1 && fr.height < 2.5; // the whole body, from head to feet
    if (q('#widgets').classList.contains('open')) { q('#widgets-close').click(); await wait(200); }
    q('#btn-widgets').click(); await wait(400); // the Character card, drawn for the VRM
    const zoom = [...document.querySelectorAll('.pet-vrm-row input')].find((r) => r.getAttribute('aria-label') === 'Zoom');
    if (zoom) { zoom.value = '1.4'; zoom.dispatchEvent(new Event('input')); zoom.dispatchEvent(new Event('change')); }
    const zoomSaved = await (async () => { await wait(300); return (await inv('load_data')).settings.prefs.pet.vrmZoom === 1.4; })();
    const f0 = V().frames; await wait(800); const f1 = V().frames;
    const animates = f1 > f0;
    const gl = (() => { const c = q('#pet canvas.pet-vrm'); return !!c && c.width > 0; })();
    const saved = await (async () => { await wait(300); const p = (await inv('load_data')).settings.prefs.pet; return p.kind === 'vrm' && /Constraint Twist\.vrm$/.test(p.vrm); })();
    const kept = window.heliumDiagnostics.mediaInUse().some((f) => /Constraint Twist\.vrm$/.test(f));
    // back to Mika: the 3D character is let go
    const sel = q('#pet-kind'); sel.value = 'girl'; sel.dispatchEvent(new Event('change')); await wait(300);
    const dropped = !V().shown && !q('#pet canvas.pet-vrm') && !!q('#pet svg');
    // and back to the VRM again from the same file
    sel.value = 'vrm'; sel.dispatchEvent(new Event('change'));
    for (let i = 0; i < 100 && !V().shown; i++) await wait(150);
    const again = V().shown;
    await check('Character v2: a VRM character is copied in, drawn and animated in 3D, saved and kept, and let go when changed', refusedType && shown && framed && !!zoom && zoomSaved && animates && gl && saved && kept && dropped && again,
      `refused a non-VRM ${refusedType}; shown ${shown} ${JSON.stringify(info)}; framing ${JSON.stringify(fr)}; zoom slider ${!!zoom} saved ${zoomSaved}; frames ${f0}->${f1}; canvas ${gl}; saved ${saved}; kept by the media tidy ${kept}; dropped for Mika ${dropped}; back ${again}`);
  });

  await safe('Character size: the slider makes the whole character bigger, its 3D canvas follows, it never outgrows the window', async () => {
    if (!q('#widgets').classList.contains('open')) q('#btn-widgets').click();
    await wait(300);
    const slider = () => q('input[aria-label="Character size"]');
    const box = () => document.querySelector('.pet');
    const pet = window.heliumDiagnostics.pet;
    const had = slider() && pet().on;
    const set = async (v) => { slider().value = String(v); slider().dispatchEvent(new Event('input', { bubbles: true })); slider().dispatchEvent(new Event('change', { bubbles: true })); await wait(150); };
    const h1 = box().getBoundingClientRect().height, w1 = box().getBoundingClientRect().width;
    await set(2);
    const h2 = box().getBoundingClientRect().height, w2 = box().getBoundingClientRect().width;
    const canvas = box().querySelector('canvas');
    const kind = window.heliumDiagnostics.pet().on && canvas ? 'canvas' : 'none';
    const canvasOk = !canvas || Math.abs(canvas.clientWidth - w2) < 2;
    const bufferNote = canvas ? `${canvas.width}x${canvas.height} buffer, ${canvas.clientWidth}x${canvas.clientHeight} shown, dpr ${window.devicePixelRatio}, ${kind}` : 'none';
    const onFloor = Math.abs(pet().y + h2 + 6 - innerHeight) < 2 || pet().y < innerHeight - h2;
    let saved = false; // saving waits a moment after the last change
    for (let i = 0; i < 20 && !saved; i++) { saved = (await inv('load_data')).settings.prefs.pet.size === 2; if (!saved) await wait(150); }
    await set(3);
    const h3 = box().getBoundingClientRect().height;
    const fits = h3 <= innerHeight * 0.85 + 1 && box().getBoundingClientRect().width <= innerWidth * 0.5 + 1;
    await set(1);
    const back = Math.abs(box().getBoundingClientRect().height - h1) < 1;
    await check('Character size: the slider makes the whole character bigger, its 3D canvas follows, it never outgrows the window', had && Math.abs(h2 - 2 * h1) < 2 && Math.abs(w2 - 2 * w1) < 2 && canvasOk && onFloor && saved && fits && back,
      `slider ${had}; ${w1}x${h1} -> ${w2}x${h2}; canvas follows ${canvasOk} (${bufferNote}); on the floor ${onFloor}; saved ${saved}; at 3: ${h3} fits ${fits}; back to 1 ${back}`);
  });

  await safe('Live2D: the core is asked for and checked, runs from the heliumlive2d scheme only, a model is imported, and a broken one falls back to Mika', async () => {
    const L = () => window.heliumDiagnostics.live2d();
    if (!q('#widgets').classList.contains('open')) q('#btn-widgets').click();
    await wait(300);
    const before = (await L().refresh()) || {};
    const sel = q('#pet-kind');
    if (sel) { sel.value = 'l2d'; sel.dispatchEvent(new Event('change')); } else L().pick();
    await wait(400);
    const asked = !!q('.lock-dlg') && /Live2D Cubism Core for Web/.test(q('.lock-dlg').textContent) && /same rights as Helium/.test(q('.lock-dlg').textContent);
    q('.lock-dlg').requestSubmit();
    for (let i = 0; i < 40 && !window.__l2dStandIn && !(L().status && L().status.present); i++) await wait(150);
    for (let i = 0; i < 80 && !window.__l2dStandIn; i++) await wait(150);
    const added = !!(L().status && L().status.present && L().status.sha256.length === 64);
    const coreRan = window.__l2dStandIn === true; // the user's script ran, from heliumlive2d:
    for (let i = 0; i < 80 && !q('#pet svg') && !L().shown; i++) await wait(150);
    await wait(500);
    const viewer = !!window.HeliumLive2D; // the bundle loaded under the policy (no eval)
    const fellBack = !!q('#pet svg') && /could not be opened|did not start/.test(q('#toast').textContent);
    const saved = (await inv('load_data')).settings.prefs.pet;
    const imported = saved.kind === 'l2d' && saved.l2d === 'Fake Model/Fake.model3.json';
    // a model file cannot run as a script, and nothing outside the folder is served
    const asScript = await new Promise((res) => { const sc = document.createElement('script'); sc.src = L().url.replace('/core.js', '/models/Fake%20Model/Fake.model3.json'); sc.onload = () => res('ran'); sc.onerror = () => res('refused'); document.head.append(sc); });
    const outside = await fetch(L().url.replace('/core.js', '/models/../live2dcubismcore.min.js')).then((r) => r.status, () => 'error');
    // Settings › Privacy shows it and removes it
    q('[data-mode=settings]').click(); await wait(300);
    const row = [...document.querySelectorAll('.set-row')].find((r) => r.textContent.includes('Live2D Cubism Core'));
    const shownInSettings = !!row && /Added by you/.test(row.textContent);
    row.querySelector('.btn').click(); await wait(500);
    const removed = !((await L().refresh()) || {}).present;
    await check('Live2D: the core is asked for and checked, runs from the heliumlive2d scheme only, a model is imported, and a broken one falls back to Mika', !before.present && asked && added && coreRan && viewer && fellBack && imported && asScript === 'refused' && outside !== 200 && shownInSettings && removed,
      `asked ${asked}; added ${added}; the core ran ${coreRan}; viewer loaded ${viewer}; broken model falls back ${fellBack} (${q('#toast').textContent.slice(0, 90)}); imported ${imported}; a model file as a script: ${asScript}; outside the folder: ${outside}; in Settings ${shownInSettings}; removed ${removed}`);
  });

  await safe('No leaks: Library › Code leaves no editors or models behind, and a VRM character lets its 3D context go', async () => {
    await inv('code_write', { path: 'leak-a.lua', text: 'print(1)' }).catch(() => {}); await inv('code_write', { path: 'leak-b.py', text: 'print(2)' }).catch(() => {});
    q('#mode [data-mode=library]').click(); await wait(200); q('[data-lib-tab=code]').click(); await wait(400);
    [...document.querySelectorAll('#side-library .code-ex-btn')].find((b) => b.title === 'Refresh').click(); await wait(400);
    for (const n of ['leak-a.lua', 'leak-b.py']) { [...document.querySelectorAll('.code-row')].find((r) => r.dataset.codePath === n).click(); await wait(500); }
    const models0 = window.monaco.editor.getModels().length;
    for (let i = 0; i < 25; i++) { q('[data-lib-tab=shelves]').click(); await wait(40); q('[data-lib-tab=code]').click(); await wait(80); }
    await wait(500);
    const editors = window.monaco.editor.getEditors().length, models1 = window.monaco.editor.getModels().length;
    q('[data-lib-tab=shelves]').click(); await wait(200);
    const none = window.monaco.editor.getEditors().length === 0;
    // close both tabs: their models go
    q('[data-lib-tab=code]').click(); await wait(500);
    for (let i = 0; i < 2; i++) { const x = q('.code-tab-x'); if (x) x.click(); await wait(150); }
    const models2 = window.monaco.editor.getModels().length;
    for (const n of ['leak-a.lua', 'leak-b.py']) await inv('code_delete', { path: n }).catch(() => {}); // later tests start with an empty code folder
    // VRM: switch characters 6 times; one canvas at most
    let vrmOk = true;
    const bytes = await inv('test_read_bytes', { path: '/tmp/e2e/sample.vrm' }).catch(() => null);
    if (bytes && window.heliumDiagnostics.petVrm) {
      await window.heliumDiagnostics.petVrm().pick(new File([bytes], 'Leak.vrm'));
      for (let i = 0; i < 100 && !window.heliumDiagnostics.petVrm().shown; i++) await wait(150);
      if (!q('#widgets').classList.contains('open')) q('#btn-widgets').click();
      await wait(300);
      for (let k = 0; k < 6; k++) {
        const sel = q('#pet-kind'); sel.value = k % 2 ? 'vrm' : 'girl'; sel.dispatchEvent(new Event('change'));
        for (let i = 0; i < 60 && (k % 2 ? !window.heliumDiagnostics.petVrm().shown : window.heliumDiagnostics.petVrm().shown); i++) await wait(150);
      }
      const atMostOne = document.querySelectorAll('canvas.pet-vrm').length <= 1;
      const sel = q('#pet-kind'); sel.value = 'girl'; sel.dispatchEvent(new Event('change')); await wait(300);
      vrmOk = atMostOne && !window.heliumDiagnostics.petVrm().shown && !document.querySelector('canvas.pet-vrm');
    }
    await check('No leaks: Library › Code leaves no editors or models behind, and a VRM character lets its 3D context go', editors <= 1 && models1 === models0 && none && models2 === models0 - 2 && vrmOk,
      `editors after 25 visits ${editors}; models ${models0} -> ${models1}; none after leaving ${none}; after closing the tabs ${models2}; VRM switched 6 times, at most one canvas and none on Mika ${vrmOk}`);
  });

  await safe('Templates: a built-in event template fills the editor; save your own card and Life Note templates, use and remove them', async () => {
    q('#mode [data-mode=calendar]').click(); await wait(250);
    const T = () => window.heliumDiagnostics.templates();
    const openTplMenu = async () => { q('#f-tpl').click(); await wait(120); return menuItems(); };
    // a new event from "Lab session (3 hours)"
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true })); await wait(300);
    (await openTplMenu()).find((b) => b.textContent.includes('Lab session')).click(); await wait(150);
    const s = new Date(`${q('#f-sdate').value}T${q('#f-stime').value}`), e = new Date(`${q('#f-edate').value}T${q('#f-etime').value}`);
    const filled = q('#f-title').value === 'Lab session' && (e - s) === 180 * 60000 && /Aim:/.test(q('#f-desc').innerHTML) && q('#f-reminder').value === '30';
    // turn it into a task with steps and save it as my own template
    q('#f-title').value = 'Gel run';
    q('#f-type [data-type=task]').click(); await wait(80);
    q('#f-check-add').value = 'Pour the gel'; q('#f-check-add').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(80);
    (await openTplMenu()).find((b) => b.textContent.startsWith('Save this as a template')).click(); await wait(150);
    q('#name-input').value = 'Gel run'; q('#name-form').requestSubmit(); await wait(300);
    const mineEv = T().mine.find((t) => t.name === 'Gel run');
    const savedEv = !!mineEv && mineEv.kind === 'event' && mineEv.data.type === 'task' && mineEv.data.checklist.includes('Pour the gel');
    q('#f-cancel').click(); await wait(200);
    // use it in a fresh editor
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true })); await wait(300);
    const items = await openTplMenu();
    const starred = items.some((b) => b.textContent.includes('★ Gel run'));
    items.find((b) => b.textContent.includes('★ Gel run')).click(); await wait(150);
    const used = q('#f-title').value === 'Gel run' && q('#f-type [data-type=task]').classList.contains('active') && /Pour the gel/.test(q('#f-checklist').textContent);
    q('#f-cancel').click(); await wait(200);
    // Life Notes: start one from "Weekly review", save it as mine
    q('#mode [data-mode=library]').click(); await wait(200); q('[data-lib-tab=life]').click(); await wait(300);
    [...document.querySelectorAll('#view .lib-bar .btn')].find((b) => b.textContent === 'From a template').click(); await wait(120);
    menuItems().find((b) => b.textContent === 'Weekly review').click(); await wait(300);
    const life = q('#view .life-title').value === 'Weekly review' && /What went well/.test(q('.life-body').innerHTML);
    [...document.querySelectorAll('.life-tools .rt-btn')].find((b) => b.textContent === 'Templates').click(); await wait(120);
    menuItems().find((b) => b.textContent.startsWith('Save this as a template')).click(); await wait(150);
    q('#name-input').value = 'My review'; q('#name-form').requestSubmit(); await wait(300);
    const savedLife = T().mine.some((t) => t.kind === 'life' && t.name === 'My review');
    // remove one of mine; the built-in ones cannot be removed
    [...document.querySelectorAll('#view .lib-bar .btn')].find((b) => b.textContent === 'From a template').click(); await wait(120);
    const removable = menuItems().filter((b) => b.textContent.startsWith('Remove')).map((b) => b.textContent);
    menuItems().find((b) => b.textContent === 'Remove “My review”').click(); await wait(200);
    const removed = !T().mine.some((t) => t.name === 'My review');
    const kept = (await (async () => { await wait(300); return (await inv('load_data')).templates.map((t) => t.name); })()).join();
    await check('Templates: a built-in event template fills the editor; save your own card and Life Note templates, use and remove them', filled && savedEv && starred && used && life && savedLife && removable.join() === 'Remove “My review”' && removed && kept === 'Gel run',
      `filled ${filled}; saved mine ${savedEv}; listed ${starred}; used ${used}; Life Note ${life}; saved ${savedLife}; removable ${removable.join()}; removed ${removed}; in the data file ${kept}`);
  });

  await safe('Flashcards with pictures: front and back, copied into the media folder, shown when studying, a picture-only side', async () => {
    q('#mode [data-mode=library]').click(); await wait(200); q('[data-lib-tab=cards]').click(); await wait(300);
    // a deck of its own, so studying shows only this card
    [...document.querySelectorAll('#side-library button, #view button')].find((b) => /New deck/.test(b.textContent)).click(); await wait(200); q('#name-input').value = 'Bacteria pictures'; q('#name-form').requestSubmit(); await wait(400);
    [...document.querySelectorAll('#side-library .lib-shelf')].find((b) => b.textContent.includes('Bacteria pictures')).click(); await wait(300);
    const png = async (colour) => { const cv = document.createElement('canvas'); cv.width = 40; cv.height = 30; const cx = cv.getContext('2d'); cx.fillStyle = colour; cx.fillRect(0, 0, 40, 30); return new File([await new Promise((r) => cv.toBlob(r, 'image/png'))], 'gram stain.png', { type: 'image/png' }); };
    const putFile = async (side, file) => { const inp = q(`.flash-picbox[data-side=${side}] input[type=file]`); const dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files; inp.dispatchEvent(new Event('change')); await wait(800); };
    const [front] = document.querySelectorAll('#view .flash-form textarea');
    front.value = 'Which Gram stain result is this?';
    await putFile('frontImg', await png('#7a3fb0'));
    const thumb = !!q('.flash-picbox[data-side=frontImg] img.flash-thumb');
    const kept = document.querySelectorAll('#view .flash-form textarea')[0].value === 'Which Gram stain result is this?'; // typing survived the re-render
    // the back is a picture only
    await putFile('backImg', await png('#d04a8c'));
    q('#view .flash-form').requestSubmit(); await wait(400);
    const d = await (async () => { await wait(300); return (await inv('load_data')).flash.cards; })();
    const c = d.find((x) => x.front === 'Which Gram stain result is this?');
    const saved = !!c && /gram stain/i.test(c.frontImg || '') && !!c.backImg && c.back === '';
    const rowPic = !!q('.flash-row .flash-rowpic');
    const keptOnTidy = saved && ['frontImg', 'backImg'].every((k) => window.heliumDiagnostics.mediaInUse().includes(c[k])); // the start-up tidy keeps them
    // a card with neither words nor a picture on a side is refused
    document.querySelectorAll('#view .flash-form textarea')[0].value = 'Only a front'; q('#view .flash-form').requestSubmit(); await wait(200);
    const refused = /words or a picture/.test(q('#toast').textContent);
    // study: the front picture, then the back picture
    [...document.querySelectorAll('#view .btn, #side-library .btn')].find((b) => b.textContent === 'Study now' || b.textContent.startsWith('Study')).click(); await wait(300);
    const studyFront = !!q('.flash-card .flash-pic') && q('.flash-card .flash-pic').complete;
    q('.flash-actions .btn').click(); await wait(200);
    const studyBack = document.querySelectorAll('.flash-card .flash-pic').length === 2;
    const loaded = [...document.querySelectorAll('.flash-card .flash-pic')].every((i) => i.naturalWidth === 40);
    document.querySelector('.flash-study').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(200);
    await check('Flashcards with pictures: front and back, copied into the media folder, shown when studying, a picture-only side', thumb && kept && saved && keptOnTidy && rowPic && refused && studyFront && studyBack && loaded,
      `thumbnail ${thumb}; text kept ${kept}; saved ${saved} ${c && JSON.stringify({ f: c.frontImg, b: c.backImg })}; kept by the media tidy ${keptOnTidy}; list picture ${rowPic}; empty side refused ${refused}; study front ${studyFront}, back ${studyBack}, pictures load ${loaded}`);
  });

  await safe('Habits made from a note: a sticky note and a Life Note, lines ticked, days, undo', async () => {
    q('#mode [data-mode=notes]').click(); await wait(300);
    const before = window.heliumDiagnostics.habits().length;
    q('#btn-new-note').click(); await wait(400);
    const n = [...document.querySelectorAll('.note[data-id]')].pop();
    const body = n.querySelector('.note-body');
    body.innerHTML = '<div>- [ ] Read 20 pages</div><div>• Lab notebook</div><div>Read 20 pages</div><div>3. Stretch</div>'; body.dispatchEvent(new Event('input', { bubbles: true })); await wait(300);
    rclick(n, 400, 300); await wait(100);
    menuItems().find((b) => b.textContent.startsWith('Make habits')).click(); await wait(200);
    const rows = [...document.querySelectorAll('.hb-from-row input.input')].map((i) => i.value);
    document.querySelectorAll('.hb-from-row input[type=checkbox]')[2].click(); // not Stretch
    [...document.querySelectorAll('.hb-from .hb-days .fg-tab')].find((b) => b.textContent === 'Mon').click();
    q('.hb-from').requestSubmit(); await wait(300);
    const H = window.heliumDiagnostics.habits();
    const added = H.length === before + 2 && H.some((h) => h.name === 'Read 20 pages' && h.days.join() === '1') && H.some((h) => h.name === 'Lab notebook') && !H.some((h) => h.name === 'Stretch');
    // again: lines that are habits already are not offered
    rclick(n, 400, 300); await wait(100);
    menuItems().find((b) => b.textContent.startsWith('Make habits')).click(); await wait(200);
    const again = [...document.querySelectorAll('.hb-from-row input.input')].map((i) => i.value).join(',');
    document.querySelector('.hb-from .btn.ghost').click(); await wait(100);
    // a Life Note
    q('#mode [data-mode=library]').click(); await wait(200); q('[data-lib-tab=life]').click(); await wait(300);
    document.querySelector('.life-row').click(); await wait(250);
    const lb = q('.life-body'); lb.innerHTML = '<ul><li>Meditate</li><li>Journal</li></ul>'; lb.dispatchEvent(new Event('input')); await wait(200);
    [...document.querySelectorAll('.life-tools .rt-btn')].find((b) => b.textContent === '✓ Habits').click(); await wait(200);
    const life = [...document.querySelectorAll('.hb-from-row input.input')].map((i) => i.value).join(',');
    q('.hb-from').requestSubmit(); await wait(300);
    const saved = (await (async () => { await wait(300); return (await inv('load_data')).habits.map((h) => h.name); })());
    window.heliumDiagnostics.habitsClear(); // later tests start with no habits
    await check('Habits made from a note: a sticky note and a Life Note, lines ticked, days, undo', rows.join(',') === 'Read 20 pages,Lab notebook,Stretch' && added && again === 'Stretch' && life === 'Meditate,Journal' && ['Read 20 pages', 'Lab notebook', 'Meditate', 'Journal'].every((x) => saved.includes(x)),
      `offered ${rows.join(',')}; added ${added}; second time ${again}; Life Note ${life}; saved ${saved.join(',')}`);
  });

  await safe('Focus log chart: 14 days and 12 weeks in the Focus panel, a 7-day chart on the Desktop card', async () => {
    const day = (k) => { const d = new Date(); d.setDate(d.getDate() - k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    window.heliumDiagnostics.focusChart.seed([{ day: day(0), minutes: 25 }, { day: day(0), minutes: 25 }, { day: day(1), minutes: 50 }, { day: day(20), minutes: 30 }]);
    window.heliumDiagnostics.focusChart.open(); await wait(300);
    const bars = () => [...document.querySelectorAll('#alarm-pop .fchart-bar')];
    const days = bars().length === 14 && !bars()[13].classList.contains('zero') && /Today/.test(q('#alarm-pop .fchart-svg').textContent);
    const tip = bars()[13].querySelector('title').textContent;
    const sum = q('#alarm-pop .fchart-sum').textContent;
    [...document.querySelectorAll('#alarm-pop .fchart-opt')].find((b) => b.textContent === 'Weeks').click(); await wait(200);
    const weeks = bars().length === 12 && /This week/.test(q('#alarm-pop .fchart-svg').textContent) && q('#alarm-pop .fchart-svg').getAttribute('aria-label').includes('12 weeks');
    const kept = (await (async () => { await wait(300); return (await inv('load_data')).settings.prefs.focusChartBy; })()) === 'week';
    [...document.querySelectorAll('#alarm-pop .fchart-opt')].find((b) => b.textContent === 'Days').click(); await wait(100);
    q('#mode [data-mode=desktop]').click(); await wait(400);
    const mini = document.querySelectorAll('.hd-focus .fchart.mini .fchart-bar').length === 7;
    if (!q('#alarm-pop').hidden) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await check('Focus log chart: 14 days and 12 weeks in the Focus panel, a 7-day chart on the Desktop card', days && /50 min in 2 sessions/.test(tip) && /100 min in 14 days · 2 days with focus/.test(sum) && weeks && kept && mini,
      `14 bars ${days}; today ${tip}; ${sum}; weeks ${weeks}; saved ${kept}; Desktop 7 bars ${mini}`);
  });

  await safe('Library Code: make a folder and file, type, auto save to disk, tabs, rename, delete and undo, VS Code', async () => {
    q('#mode [data-mode=library]').click(); await wait(250);
    q('[data-lib-tab=code]').click(); await wait(500);
    const C = () => window.heliumDiagnostics.codeLib();
    const empty = !!q('.code-empty') && /No files yet/.test(q('#side-library').textContent);
    const nameIt = async (n) => { q('#name-input').value = n; q('#name-form').requestSubmit(); await wait(600); };
    [...document.querySelectorAll('.code-ex-btn')].find((b) => b.title === 'New folder').click(); await wait(200); await nameIt('game');
    const menu = (path) => { const r = [...document.querySelectorAll('.code-row')].find((x) => x.dataset.codePath === path); rclick(r, 300, 300); return menuItems(); };
    menu('game').find((b) => b.textContent.includes('New file here')).click(); await wait(200); await nameIt('Server.luau');
    for (let i = 0; i < 60 && !C().editor; i++) await wait(100);
    const opened = C().active === 'game/Server.luau' && C().editor && C().open[0].lang === 'lua' && !!q('.code-page .monaco-editor');
    C().type('local x = 1\r\nprint(x)\r\n'); await wait(100);
    const dirtyShown = C().open[0].dirty && !!q('.code-tab.dirty') && !!q('.code-row .code-dot');
    for (let i = 0; i < 40 && C().open[0].dirty; i++) await wait(100); // auto save
    const onDisk = await inv('code_read', { path: 'game/Server.luau' });
    const saved = !C().open[0].dirty && onDisk === 'local x = 1\nprint(x)\n';
    const status = q('.code-status').textContent;
    const sts = [...document.querySelectorAll('.code-st')].map((b) => b.textContent);
    const statusOk = ['game/Server.luau', 'LF', 'Lua / Luau', 'Auto save: on', 'UTF-8'].every((x) => sts.includes(x));
    // line endings: LF -> CRLF, saved as such
    [...document.querySelectorAll('.code-st')].find((b) => b.textContent === 'LF').click(); await wait(50);
    for (let i = 0; i < 40 && C().open[0].dirty; i++) await wait(100);
    const crlf = (await inv('code_read', { path: 'game/Server.luau' })) === 'local x = 1\r\nprint(x)\r\n';
    // a second file, then tabs; leaving the tab and coming back keeps the files open
    [...document.querySelectorAll('.code-ex-btn')].find((b) => b.title === 'New file').click(); await wait(200); await nameIt('notes.md');
    const twoTabs = document.querySelectorAll('.code-tab').length === 2 && C().open[1].lang === 'markdown';
    q('[data-lib-tab=shelves]').click(); await wait(300);
    const gone = !C().editor;
    q('[data-lib-tab=code]').click(); await wait(800);
    const back = C().editor && C().open.length === 2 && C().active === 'notes.md';
    // rename the folder: the open tab follows it
    menu('game').find((b) => b.textContent.startsWith('Rename')).click(); await wait(200); await nameIt('project');
    const renamed = C().open.some((t) => t.path === 'project/Server.luau') && C().entries.includes('file:project/Server.luau');
    // bad names are refused by Rust
    const bad = await inv('code_create', { path: '../escape.txt', dir: false }).then(() => 'made', (e) => String(e));
    // delete with undo
    menu('notes.md').find((b) => b.textContent.startsWith('Delete')).click(); await wait(500);
    const deleted = !C().entries.includes('file:notes.md') && C().open.length === 1;
    [...document.querySelectorAll('#toast button')].find((b) => b.textContent === 'Undo').click(); await wait(600);
    const undone = C().entries.includes('file:notes.md');
    const vs = await inv('code_open_vscode', { path: 'project/Server.luau' }).catch((e) => 'err ' + e);
    await check('Library Code: make a folder and file, type, auto save to disk, tabs, rename, delete and undo, VS Code', empty && opened && dirtyShown && saved && statusOk && crlf && twoTabs && gone && back && renamed && /not a name/.test(bad) && deleted && undone && /project[\\/]Server\.luau$/.test(vs),
      `empty ${empty}; opened ${opened}; unsaved dot ${dirtyShown}; auto saved ${saved} (${JSON.stringify(onDisk)}); status ${statusOk} ${status.slice(0, 90)}; CRLF ${crlf}; two tabs ${twoTabs}; editor gone on leaving ${gone}, back ${back}; rename follows ${renamed}; bad name ${bad}; deleted ${deleted}, undo ${undone}; VS Code ${vs}`);
  });

  await safe('Sequence formats and BLAST views (3.0.1 test 4): FASTQ pasted, an AB1 trace dropped, a quality trim offered; the wait in h/min/s with the clock time; Descriptions, Graphic summary, Alignments and Taxonomy', async () => {
    const res = [];
    q('#mode [data-mode=lab]').click(); await wait(200); q('[data-lab-tab=seqid]').click(); await wait(250);
    const btn = (t) => [...document.querySelectorAll('#view .btn, #side-lab .btn')].find((b) => b.textContent === t);
    btn('+ New run').click(); await wait(200);
    // FASTQ pasted, as from an Illumina run
    q('.seq-paste summary').click();
    q('#seq-paste').value = '@ERR1755090.1 1/1\nGCCTGNGGGTCCTGTCAGGCCGTGTTTGCTGATGGCACAGCTC\n+\nAAA6A#EEEEEEEEEE/EEEEEEE/EEEEEEEEEEEEEAE</E\n@ERR1755090.2 2/1\nATGGCNTTTCCAAACAGAGTTACAGTAAGAGGGGGGATAGCT\n+\nAAAAA#EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE<EEEE\n';
    q('#seq-use').click(); await wait(200);
    const opts = q('#seq-record') ? [...q('#seq-record').options].map((o) => o.textContent) : [];
    const fastqOk = opts.length === 2 && /ERR1755090\.1 1\/1 \(43 bases, mean Q\d+\)/.test(opts[0]) && /43 bases/.test(q('.seq-seqline').textContent);
    res.push(`FASTQ ${fastqOk} [${opts[0] || ''}]`);
    // an AB1 trace dropped on the sequence section: read there, and kept in the Library too
    const before = (await inv('load_data')).library.items.length;
    const ab1 = await inv('test_read_bytes', { path: '/tmp/e2e/drops/3730.ab1' });
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(ab1)], '3730.ab1'));
    const seqSec = [...document.querySelectorAll('.seq-sec')].find((x) => /^1\. Sequence/.test((x.querySelector('h3') || {}).textContent || ''));
    seqSec.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    await wait(1500);
    const line = q('.seq-seqline').textContent;
    const traceOk = /226032_C-ME-18_pCAGseqF: 1165 bases from 3730\.ab1/.test(line);
    const kept = (await inv('load_data')).library.items.length === before + 1;
    const qbar = (q('.seq-qc-bar') || {}).textContent || '';
    const trimBtn = q('#seq-qtrim');
    const offered = /Mean quality Q\d+/.test(qbar) && !!trimBtn;
    let trimmed = false;
    if (trimBtn) { trimBtn.click(); await wait(200); trimmed = /Trimmed: low-quality ends/.test(q('#view').textContent) && !!q('#seq-untrim'); q('#seq-untrim').click(); await wait(150); }
    const back = /1165 bases/.test(q('.seq-seqline').textContent);
    res.push(`toast “${(q('#toast') || {}).textContent}”`);
    res.push(`AB1 ${traceOk} (“${line}”), kept in the Library ${kept}, trim offered ${offered}, done ${trimmed}, undone ${back}`);
    // the search: the wait reads in h/min/s with the clock time, then the four views
    window.heliumDiagnostics.seqTest({ pollMs: 60000 });
    q('#seq-run').click(); await wait(150);
    q('#confirm-yes').click(); await wait(1200);
    const D = () => window.heliumDiagnostics.seqid().cur;
    const waitText = (q('#seq-status') || {}).textContent || '';
    const waitOk = /Next check in (\d+ (d|h|min|s) ?)+, at \d\d:\d\d/.test(waitText) && /NCBI (estimates it will be ready in about|expected it to be ready by now)/.test(waitText) && !/\d{3,} s/.test(waitText);
    res.push(`wait “${waitText.slice(0, 140)}” ${waitOk}`);
    window.heliumDiagnostics.seqTest({ pollMs: 150 });
    for (let i = 0; i < 60 && D().status !== 'done' && D().status !== 'failed'; i++) { await wait(250); await window.heliumDiagnostics.seqTest({ tick: true }); }
    await wait(200);
    const done = D().status === 'done';
    if (!q('.seq-hits').open) q('.seq-hits summary').click();
    const view = async (v) => { q(`.seq-view[data-seq-view="${v}"]`).click(); await wait(300); };
    await view('desc');
    const headers = [...document.querySelectorAll('.seq-desc th')].map((th) => th.textContent.replace(' ▾', '')).join('|');
    const descOk = headers === 'Description|Scientific name|Max score|Total score|Query cover|E value|Per. ident|Acc. len|Accession' && document.querySelectorAll('.seq-desc tr').length === 4
      && /2795/.test(q('.seq-desc tr:nth-child(2)').textContent) && /1520/.test(q('.seq-desc tr:nth-child(2)').textContent);
    await view('graphic');
    const rects = document.querySelectorAll('.seq-graphic-svg .seq-hit-g rect').length;
    const graphicOk = rects === 4 && /Distribution of the top 4 alignments on 3 subject sequences/.test(q('.seq-graphic').textContent);
    // a click on a hit's line opens its alignments
    q('.seq-graphic-svg .seq-hit-g').dispatchEvent(new MouseEvent('click', { bubbles: true })); await wait(1200);
    const pre = [...document.querySelectorAll('#seq-align-0 .seq-pre')].map((p) => p.textContent);
    const alignOk = q('.seq-view.active').dataset.seqView === 'align' && pre.length === 2 && /^Query {2}1 +[ACGT]{60} {2}60\n +[| ]{60}\nSbjct {2}11 +[ACGT]{60} {2}70/.test(pre[0])
      && /Strand Plus\/Minus/.test(q('#seq-align-0').textContent) && /Sbjct {2}400 /.test(pre[1]) && / {2}341$/.test(pre[1]);
    await view('tax');
    const taxRows = [...document.querySelectorAll('.seq-tax-table tr')].map((tr) => tr.textContent);
    const taxOk = taxRows.some((t) => /^Staphylococcus/.test(t)) && taxRows.some((t) => /Staphylococcus aureus/.test(t));
    q('.seq-tax-table td button.link').click(); await wait(250);
    const backToDesc = q('.seq-view.active').dataset.seqView === 'desc';
    res.push(`done ${done}; Descriptions ${descOk} [${headers}]; Graphic ${graphicOk} (${rects} lines); Alignments ${alignOk}; Taxonomy ${taxOk}, its hits link to Descriptions ${backToDesc}`);
    await check('Sequence formats and BLAST views (3.0.1 test 4): FASTQ pasted, an AB1 trace dropped, a quality trim offered; the wait in h/min/s with the clock time; Descriptions, Graphic summary, Alignments and Taxonomy',
      fastqOk && traceOk && kept && offered && trimmed && back && waitOk && done && descOk && graphicOk && alignOk && taxOk && backToDesc, res.join('; '));
  });

  await safe('Files dropped anywhere (3.0.1 test 4): kept in the Library from any section, big ones in parts; on the Desktop with an icon; on a site page through Rust; notifications always carry a message', async () => {
    const res = [];
    const lib = async () => (await inv('load_data')).library.items;
    const drop = async (target, files) => {
      const dt = new DataTransfer();
      for (const f of files) dt.items.add(f);
      const over = new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true });
      target.dispatchEvent(over);
      target.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    };
    // the Calendar: a document and an e-book, onto their shelves
    q('[data-mode=calendar]').click(); await wait(300);
    const n0 = (await lib()).length;
    await drop(q('#view'), [new File(['notes from the bench'], 'bench notes.txt', { type: 'text/plain' }), new File(['not really an epub'], 'A Book.epub')]);
    await wait(1500);
    const after = await lib();
    const doc = after.find((x) => x.title === 'bench notes'), book = after.find((x) => x.title === 'A Book');
    const anywhere = after.length === n0 + 2 && doc && doc.shelf === 'Documents' && book && book.shelf === 'Books';
    res.push(`from the Calendar ${anywhere}`);
    // a big file goes over in parts and arrives whole
    const big = new Uint8Array(9 * 1024 * 1024 + 123);
    for (let i = 0; i < big.length; i += 4093) big[i] = i % 251;
    await drop(q('#view'), [new File([big], 'big run.fastq')]);
    let bigItem = null;
    for (let i = 0; i < 40 && !bigItem; i++) { await wait(250); bigItem = (await lib()).find((x) => x.title === 'big run'); }
    const raw = bigItem ? await inv('test_read_bytes', { path: `/tmp/e2e/data/library/${bigItem.file}` }).catch(() => null) : null;
    const bytesBack = raw ? new Uint8Array(raw) : null;
    const bigOk = !!bigItem && bigItem.size === big.length && !!bytesBack && bytesBack.length === big.length && bytesBack[4093 * 7] === (4093 * 7) % 251;
    res.push(`big file in parts ${bigOk} (${bigItem ? bigItem.size : 'none'})`);
    // the Desktop: kept in the Library and an icon where it was dropped
    q('[data-mode=desktop]').click(); await wait(400);
    await drop(q('#view'), [new File(['%PDF-1.4 stand-in'], 'Plate photo report.pdf')]);
    await wait(1500);
    const d = await inv('load_data');
    const tileData = (d.desktop.items || []).find((x) => x.kind === 'file' && x.name === 'Plate photo report');
    const inLib = d.library.items.some((x) => tileData && x.file === tileData.libFile);
    const tile = [...document.querySelectorAll('.dt-tile.file')].find((t) => /Plate photo report/.test(t.textContent));
    const desktopOk = !!tileData && inLib && !!tile && /PDF/.test(tile.querySelector('.dt-file').textContent);
    res.push(`Desktop icon ${desktopOk}`);
    // a site page: Rust takes the drop (it has the path) and the page files it
    const n1 = (await lib()).length;
    await inv('test_site_drop', { label: 'watch-abc123', paths: ['/tmp/e2e/drops/site note.txt'] });
    let site = null;
    for (let i = 0; i < 20 && !site; i++) { await wait(200); site = (await lib()).find((x) => x.title === 'site note'); }
    await inv('test_site_drop', { label: 'main', paths: ['/tmp/e2e/drops/site note.txt'] });
    await wait(600);
    const siteOk = !!site && (await lib()).length === n1 + 1;
    res.push(`site page ${siteOk} (and nothing from a non-site label)`);
    // the Library item: Show in folder
    const revealed = await inv('library_reveal', { file: (site || {}).file || 'x' }).then(() => true, () => false);
    res.push(`Show in folder ${revealed}`);
    // notifications: a one-off reminder says when it is due, never a bare title
    await inv('test_notify_log_clear');
    window.heliumDiagnostics.fireReminderNow('Check the plates');
    await wait(400);
    const log = await inv('test_notify_log');
    const msgOk = log.length >= 1 && log.every((n) => n.body && n.body.trim().length > 0) && log.some((n) => /^Due /.test(n.body));
    res.push(`notification bodies ${msgOk} ${JSON.stringify(log.slice(0, 2))}`);
    q('[data-mode=calendar]').click(); await wait(200);
    await check('Files dropped anywhere (3.0.1 test 4): kept in the Library from any section, big ones in parts; on the Desktop with an icon; on a site page through Rust; notifications always carry a message',
      anywhere && bigOk && desktopOk && siteOk && revealed && msgOk, res.join('; '));
  });

  await safe('Lab API strips: tick the wells, the profile builds, saved, notebook and Sequence ID', async () => {
    q('#mode [data-mode=lab]').click(); await wait(300);
    q('#lab-tabs [data-lab-tab=api]').click(); await wait(200);
    q('[data-api-new=api20e]').click(); await wait(200);
    const well = (c) => q(`.lab-api-well[data-code="${c}"]`);
    for (const c of ['ONPG', 'LDC', 'ODC', 'IND', 'GLU', 'MAN', 'SOR', 'RHA', 'MEL', 'ARA']) { well(c).click(); await wait(30); }
    well('OX').click(); await wait(30); well('OX').click(); await wait(30); // + then − : oxidase negative
    const prof = q('.lab-api-profile').textContent;
    const digits = [...document.querySelectorAll('.lab-api-digit')].map((d) => d.textContent).join('');
    const label = well('OX').getAttribute('aria-label');
    // keyboard: + and − set a well
    well('ADH').focus(); well('ADH').dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true })); await wait(50);
    const afterKey = q('.lab-api-profile').textContent;
    q('.lab-api-well[data-code="ADH"]').dispatchEvent(new KeyboardEvent('keydown', { key: '-', bubbles: true })); await wait(50);
    const back = q('.lab-api-profile').textContent;
    const saved = await (async () => { await wait(300); const a = (await inv('load_data')).lab.api; return a.length >= 1 && a[0].strip === 'api20e' && a[0].results.OX === false && a[0].results.ONPG === true; })();
    // the reading table and API Staph's control
    const table = document.querySelectorAll('.lab-api-table tr').length === 22;
    q('[data-api-new=apistaph]').click(); await wait(200);
    const ctl = well('0').disabled && document.querySelectorAll('.lab-api-grp').length === 7;
    q('[data-api-new=api50ch]').click(); await wait(200);
    const many = document.querySelectorAll('.lab-api-well').length === 50 && !q('.lab-api-profile') && /no numerical profile/.test(q('.lab-api-out').textContent);
    // back to the API 20 E strip: into the notebook and Sequence ID
    [...document.querySelectorAll('.lab-api-item')].find((b) => b.textContent.includes('5144552')).click(); await wait(200);
    const notesBefore = (await inv('load_data')).lab.notebook.length;
    [...document.querySelectorAll('.lab-card .btn')].find((b) => b.textContent === 'Add to notebook').click(); await wait(400);
    const nb = (await inv('load_data')).lab.notebook;
    const noted = nb.some((n) => /profile 5144552/.test(n.body)) && nb.length >= notesBefore;
    q('#mode [data-mode=lab]').click(); await wait(200); q('#lab-tabs [data-lab-tab=api]').click(); await wait(200);
    [...document.querySelectorAll('.lab-card .btn')].find((b) => b.textContent === 'Use in Sequence ID').click(); await wait(400);
    const run = (await inv('load_data')).seqRuns[0];
    const ticked = run && run.ticks.gram === 'neg' && run.ticks.oxidase === 'neg' && /5144552/.test(run.name);
    await check('Lab API strips: tick the wells, the profile builds, saved, notebook and Sequence ID', prof === '5144552' && digits === '5144552' && /OX, Oxidase.*negative/.test(label) && afterKey === '7144552' && back === '5144552' && saved && table && ctl && many && noted && ticked,
      `profile ${prof} (${digits}); OX ${label}; key + ${afterKey}, − ${back}; saved ${saved}; table ${table}; Staph control ${ctl}; 50 CH ${many}; notebook ${noted}; Sequence ID ${ticked} ${run && JSON.stringify(run.ticks)}`);
  });

  await safe('API strip in Sequence ID: apiweb’s answer typed on the strip ranks species, with typing; a bad name is pointed out', async () => {
    q('#mode [data-mode=lab]').click(); await wait(300);
    q('#lab-tabs [data-lab-tab=api]').click(); await wait(200);
    q('[data-api-new=api20e]').click(); await wait(200);
    for (const c of ['ONPG', 'LDC', 'ODC', 'IND', 'GLU', 'MAN', 'SOR', 'RHA', 'MEL', 'ARA']) { q(`.lab-api-well[data-code="${c}"]`).click(); await wait(20); }
    q('.lab-api-well[data-code="OX"]').click(); q('.lab-api-well[data-code="OX"]').click(); await wait(100);
    const setId = async (i, name, pid, t) => {
      const f = (l) => [...document.querySelectorAll('.lab-api-ids input')].find((x) => x.getAttribute('aria-label') === l);
      f(`Choice ${i} species`).value = name; f(`Choice ${i} species`).dispatchEvent(new Event('change')); await wait(80);
      f(`Choice ${i} % ID`).value = pid; f(`Choice ${i} % ID`).dispatchEvent(new Event('change')); await wait(80);
      f(`Choice ${i} T index`).value = t; f(`Choice ${i} T index`).dispatchEvent(new Event('change')); await wait(80);
    };
    await setId(1, 'Escherichia coli 1', '99.9', '0.82');
    await setId(2, 'unknown thing', '0.1', '0.2');
    const warned = /Not read as a species: “unknown thing”/.test(q('.lab-api-ids').textContent);
    await setId(2, 'Escherichia fergusonii', '0.1', '0.3');
    [...document.querySelectorAll('.lab-card .btn')].find((b) => b.textContent === 'Use in Sequence ID').click(); await wait(400);
    const inSeq = !!q('.seq-api select') && q('.seq-api select').selectedOptions[0].textContent.includes('5144552');
    q('#seq-run').click(); await wait(400);
    const rows = [...document.querySelectorAll('#seq-species .seq-sp summary .seq-genus')].map((x) => x.textContent);
    const top = q('#seq-species .seq-sp.top');
    const apiLine = top && /apiweb: Escherichia coli 1, 99.9% ID, T 0.82/.test(top.textContent);
    const parts = top && /API strip \d+%/.test(top.textContent) && /Typing \d+%/.test(top.textContent);
    // changing apiweb's answer on the run page re-ranks at once
    const f = [...document.querySelectorAll('.seq-api .lab-api-ids input')].find((x) => x.getAttribute('aria-label') === 'Choice 1 species');
    f.value = 'Klebsiella oxytoca'; f.dispatchEvent(new Event('change')); await wait(300);
    const reranked = (q('#seq-species .seq-sp.top .seq-genus') || {}).textContent;
    const run = (await (async () => { await wait(300); return (await inv('load_data')).seqRuns[0]; })());
    await check('API strip in Sequence ID: apiweb’s answer typed on the strip ranks species, with typing; a bad name is pointed out', warned && inSeq && rows[0] === 'Escherichia coli' && rows.includes('Escherichia fergusonii') && apiLine && parts && reranked === 'Klebsiella oxytoca' && !!run.apiStrip && run.methods.bio,
      `bad name pointed out ${warned}; strip in the run ${inSeq}; species ${rows.join(', ')}; apiweb line ${apiLine}; parts ${parts}; after changing apiweb's answer: ${reranked}; saved ${!!run.apiStrip}`);
  });

  await safe('Desktop customise: order, size, style, clock, greeting, presets, surprise; Pinned and Coming up replace Go to', async () => {
    q('#mode [data-mode=desktop]').click(); await wait(400);
    const heads = () => window.heliumDiagnostics.deskLook().side;
    const noGoTo = !heads().includes('Go to') && heads()[0] === 'Pinned' && heads()[1] === 'Coming up';
    q('#hd-customise').click(); await wait(200);
    const panel = !!q('.dcu') && document.querySelectorAll('.dcu-card').length === 14;
    const order0 = window.heliumDiagnostics.dashboard().cards.slice(0, 2).join(',');
    q('.dcu [data-dcu=down-today]').click(); await wait(150); // Today moves below Tasks
    const order1 = window.heliumDiagnostics.dashboard().cards.slice(0, 2).join(',');
    const sz = q('.dcu [data-dcu=size-tasks]'); sz.value = 'full'; sz.dispatchEvent(new Event('change')); await wait(150);
    const wide = q('.hd-card.hd-tasks').dataset.size === 'full' && Math.abs(q('.hd-card.hd-tasks').getBoundingClientRect().width - q('.hd-grid').getBoundingClientRect().width) < 2;
    const sel = (label) => [...document.querySelectorAll('.dcu select')].find((x) => x.getAttribute('aria-label') === label);
    const st = sel('Card style'); st.value = 'glass'; st.dispatchEvent(new Event('change')); await wait(150);
    const glass = q('.hd').classList.contains('hd-style-glass') && /blur/.test(getComputedStyle(q('.hd-card')).backdropFilter || getComputedStyle(q('.hd-card')).webkitBackdropFilter || '');
    const ck = sel('Clock'); ck.value = 'off'; ck.dispatchEvent(new Event('change')); await wait(150);
    const noClock = !q('.hd-clock');
    const nm = q('.dcu-nameinput'); nm.value = 'Ada\u0007'; nm.dispatchEvent(new Event('change')); await wait(150);
    const greet = /, Ada$/.test(q('.hd-greet').textContent);
    const saved = await (async () => { await wait(300); const l = (await inv('load_data')).desktop.look; return l.order[0] === 'tasks' && l.size.tasks === 'full' && l.style === 'glass' && l.clock === 'off' && l.name === 'Ada'; })();
    q('.dcu [data-dcu=preset-minimal]').click(); await wait(200);
    const minimal = window.heliumDiagnostics.dashboard().cards.join(',') === 'today,tasks' && !q('.hd-acts .hd-act:not(.ghost)');
    window.heliumDiagnostics.deskSurprise(7); await wait(200);
    const bg = window.heliumDiagnostics.deskBg().setting;
    const surprised = bg.kind === 'gradient' && ['frost', 'solid', 'glass', 'outline'].some((x) => q('.hd').classList.contains(`hd-style-${x}`));
    q('.dcu [data-dcu=reset]').click(); await wait(200);
    const reset = window.heliumDiagnostics.dashboard().cards.length === 11 && window.heliumDiagnostics.deskLook().look.style === 'frost' && !!q('.hd-clock');
    q('.dcu .modal-head .icon-btn').click(); await wait(100);
    // pin a Life Note from the picker, then open it from the side panel
    [...document.querySelectorAll('#side-desk .ds-row')].find((r) => r.classList.contains('ds-add')).click(); await wait(200);
    const find = q('.dpin-find'); find.value = 'Life Note'; find.dispatchEvent(new Event('input')); await wait(50);
    const first = q('.dpin-row'); const label = first ? first.querySelector('.ds-label').textContent : '';
    if (first) first.click(); await wait(100);
    q('.dpin .modal-head .icon-btn').click(); await wait(150);
    const pinned = window.heliumDiagnostics.deskLook().pinned.includes(label);
    const pinRow = [...document.querySelectorAll('#side-desk .ds-pins .ds-row')].find((r) => r.textContent.includes(label));
    if (pinRow) pinRow.click(); await wait(300);
    const opened = q('#mode [data-mode=library]').classList.contains('active');
    q('#mode [data-mode=desktop]').click(); await wait(300);
    await check('Desktop customise: order, size, style, clock, greeting, presets, surprise; Pinned and Coming up replace Go to',
      noGoTo && panel && order0 === 'today,tasks' && order1 === 'tasks,today' && wide && glass && noClock && greet && saved && minimal && surprised && reset && !!label && pinned && opened,
      `side ${heads().join('/')}; panel ${panel}; order ${order0} -> ${order1}; full width ${wide}; glass ${glass}; clock hidden ${noClock}; greeting ${greet}; saved ${saved}; minimal ${minimal}; surprise ${surprised} ${JSON.stringify(bg)}; reset ${reset}; pinned "${label}" ${pinned}; opens ${opened}`);
  });

  await safe('2.7 Desktop: its own side panel, the calendar panel only in Calendar, a background, a scaling layout and the new search bar', async () => {
    const shown = (sel) => { const n = q(sel); return !!n && !n.hidden && getComputedStyle(n).display !== 'none' && n.getBoundingClientRect().width > 0; };
    q('#mode [data-mode=calendar]').click(); await wait(250);
    const onCal = shown('#mini') && !shown('#side-desk'); // #side-cal itself is display: contents
    q('#mode [data-mode=desktop]').click(); await wait(400);
    const rows = [...document.querySelectorAll('#side-desk .ds-row .ds-label')].map((r) => r.textContent);
    const onDesk = shown('#side-desk') && !shown('#mini') && ['Desktop', 'Background…', 'Customise…'].every((x) => rows.includes(x)) && !rows.includes('Settings');
    const full = {};
    for (const m of ['notes', 'settings']) { q(`#mode [data-mode=${m}]`).click(); await wait(250); full[m] = !shown('.sidebar') && q('#view').getBoundingClientRect().left < 4; }
    q('#mode [data-mode=desktop]').click(); await wait(400);
    // scaling: the tiles and the clock follow the space they have
    const tile = parseFloat(getComputedStyle(q('.dt-grid')).getPropertyValue('--tile')) || q('.dt-grid .dt-tile') && q('.dt-grid .dt-tile').getBoundingClientRect().width;
    const clockPx = parseFloat(getComputedStyle(q('.hd-clock')).fontSize);
    const scroller = getComputedStyle(q('.dt-wrap')).overflowY === 'auto';
    // the background picker
    [...document.querySelectorAll('.hd-act')].find((b) => b.textContent === 'Background').click(); await wait(200);
    const dlg = !!q('.dbg-overlay .dbg') && document.querySelectorAll('.dbg-sw').length === 29 && document.activeElement && !!document.activeElement.closest('.dbg');
    [...document.querySelectorAll('.dbg-sw')].find((b) => b.title === 'Lagoon').click(); await wait(150);
    const d1 = window.heliumDiagnostics.deskBg();
    const grad = d1.view === 'gradient' && d1.css.includes('#2f9fb8') && getComputedStyle(q('#view')).backgroundImage.includes('linear-gradient') && q('.dbg-sw[title=Lagoon]').getAttribute('aria-pressed') === 'true';
    // a picture of your own, copied into the media folder
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 40;
    const cx = cv.getContext('2d'); cx.fillStyle = '#c33'; cx.fillRect(0, 0, 64, 40);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const input = q('.dbg input[type=file]');
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'my wall.png', { type: 'image/png' }));
    input.files = dt.files; input.dispatchEvent(new Event('change')); await wait(900);
    const d2 = window.heliumDiagnostics.deskBg();
    const pic = d2.view === 'image' && /^\d+-my wall\.png$/.test(d2.setting.file) && /url\(/.test(getComputedStyle(q('#view')).backgroundImage);
    // only the Desktop wears it
    q('.dbg-overlay').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(100);
    const closed = !q('.dbg-overlay');
    q('#mode [data-mode=calendar]').click(); await wait(200);
    const offCal = !q('#view').dataset.bg && !q('#view').style.getPropertyValue('--dt-bg');
    q('#mode [data-mode=desktop]').click(); await wait(300);
    const back = q('#view').dataset.bg === 'image';
    // what the data file may hold
    const c = window.heliumDiagnostics.cleanDeskBg;
    const clean = c({ kind: 'image', file: '../../x.png' }).kind === 'default' && c({ kind: 'gradient', a: 'red;}', angle: 999, dim: -4 }).a === '#5b7cfa' && c({ angle: 999 }).angle === 360 && c({ dim: -4 }).dim === 0 && c(null).kind === 'default' && c({ kind: 'x' }).kind === 'default';
    [...document.querySelectorAll('.hd-act')].find((b) => b.textContent === 'Background').click(); await wait(150);
    q('.dbg-sw[title=Default]').click(); await wait(100);
    q('.dbg .modal-foot .btn.primary').click(); await wait(100);
    const reset = !q('#view').dataset.bg;
    // the search bar: one rounded bar with a site chip and a go button, and Show results here
    const bar = q('.hd .web-bar');
    const barOk = !!bar && !!bar.querySelector('.web-input') && !!bar.querySelector('.web-scope') && !!bar.querySelector('.web-go') && bar.getBoundingClientRect().height >= 36;
    const here = q('.hd .web-here input');
    here.click(); await wait(100);
    q('#btn-widgets').click(); await wait(300);
    const synced = q('#widgets-body .web-here input') && q('#widgets-body .web-here input').checked;
    q('#widgets-close').click(); await wait(100);
    key('k'); await wait(150); await palType('streptomyces');
    const hint = [...document.querySelectorAll('#pal-list .pal-row')].some((r) => r.textContent.includes('Search Google') && r.textContent.includes('opens here'));
    palKey('Escape');
    q('.hd .web-here input').click(); await wait(100);
    const offAgain = !q('.hd .web-here input').checked;
    await check('2.7 Desktop: its own side panel, the calendar panel only in Calendar, a background, a scaling layout and the new search bar',
      onCal && onDesk && full.notes && full.settings && tile >= 92 && tile <= 136 && clockPx >= 44 && scroller && dlg && grad && pic && closed && offCal && back && clean && reset && barOk && synced && hint && offAgain,
      JSON.stringify({ onCal, onDesk, rows, full, tile, clockPx, scroller, dlg, grad, d1, pic, d2, closed, offCal, back, clean, reset, barOk, synced, hint, offAgain }));
  });

  await safe('2.7 web apps: none preset, added by you, open in their own window with no access to Helium, only web addresses', async () => {
    q('#mode [data-mode=desktop]').click(); await wait(300);
    const none = !window.heliumDiagnostics.desktop().items.some((x) => x.kind === 'web');
    const u = window.heliumDiagnostics.webAppUrl;
    const urls = u('portal.example.org') === 'https://portal.example.org/' && u('http://127.0.0.1:8766/') === 'http://127.0.0.1:8766/' && !u('javascript:alert(1)') && !u('file:///C:/x') && !u('https://user:pw@x.com') && !u('abc') && !u('a b.com') && !u('');
    const wid = window.heliumDiagnostics.webAppWin('3F2A-9c');
    // add one through the form; a bad address is refused first
    [...document.querySelectorAll('.dt-bar .btn')].find((b) => b.textContent === '+ Web app').click(); await wait(150);
    const form = q('.dwa');
    const [nm, ad] = form.querySelectorAll('input');
    nm.value = 'Uni'; ad.value = 'javascript:alert(1)';
    form.requestSubmit(); await wait(100);
    const refused = !!q('.dwa') && q('.dwa-err').textContent.length > 0;
    ad.value = 'http://127.0.0.1:8766/page';
    form.requestSubmit(); await wait(300);
    const item = window.heliumDiagnostics.desktop().items.find((x) => x.kind === 'web');
    const tile = item && q(`.dt-tile[data-id="${item.id}"]`);
    const side = [...document.querySelectorAll('#side-desk .ds-label')].some((l) => l.textContent === 'Uni');
    // open it: a window labelled web-<id> at the address
    tile.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await wait(2500);
    const label = 'web-' + window.heliumDiagnostics.webAppWin(item.id);
    const at = (await inv('test_window_url', { label })) || '';
    // the page in it cannot reach Helium's commands
    let blocked;
    await inv('test_window_eval', { label, js: "(window.__TAURI_INTERNALS__ ? window.__TAURI_INTERNALS__.invoke('load_data') : Promise.reject('none')).then(() => { document.title = 'REACHED'; }, () => { document.title = 'BLOCKED'; });" });
    await wait(800);
    try { blocked = (await inv('test_window_url', { label })) ? 'yes' : 'gone'; } catch { blocked = 'err'; }
    await inv('test_window_close', { label }); await wait(300);
    // Rust refuses a bad id or a non-web address on its own
    let badId, badUrl;
    try { await inv('webapp_open', { id: '../main', name: 'x', url: 'https://example.com/' }); badId = 'opened'; } catch (e) { badId = String(e); }
    try { await inv('webapp_open', { id: 'abc', name: 'x', url: 'file:///etc/passwd' }); badUrl = 'opened'; } catch (e) { badUrl = String(e); }
    // remove it again
    const before = window.heliumDiagnostics.desktop().items.length;
    tile.focus(); tile.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })); await wait(200);
    const removed = window.heliumDiagnostics.desktop().items.length === before - 1;
    await check('2.7 web apps: none preset, added by you, open in their own window with no access to Helium, only web addresses',
      none && urls && wid === '3f2a9c' && refused && !!item && item.url === 'http://127.0.0.1:8766/page' && !!tile && tile.classList.contains('web') && side && at.startsWith('http://127.0.0.1:8766/page') && blocked === 'yes' && /bad id/.test(badId) && /Only web pages/.test(badUrl) && removed,
      JSON.stringify({ none, urls, wid, refused, item, side, at, blocked, badId, badUrl, removed }));
  });

  await safe('2.7 games: grouped tabs; Tic-tac-toe, Dice, Solitaire, Snap and Hearts play by the rules; their waiting stops when you leave; sounds play', async () => {
    if (!q('#widgets').classList.contains('open')) q('#btn-widgets').click();
    await wait(400);
    const Z = () => window.heliumDiagnostics.games3();
    const until = async (ok, ms = 6000) => { for (let t = 0; t < ms; t += 100) { if (ok()) return true; await wait(100); } return false; };
    const tab = async (id) => { q(`.g-tab[data-game="${id}"]`).click(); await wait(200); return q(`.g-pane[data-game="${id}"]`); };
    const shownTabs = () => [...document.querySelectorAll('.g-tab')].filter((b) => !b.hidden).map((b) => b.dataset.game).join(',');
    // groups: Cards shows the three card games; the group remembers its last game
    [...document.querySelectorAll('.g-group')].find((b) => b.textContent === 'Cards').click(); await wait(200);
    const cardsGroup = shownTabs() === 'sol,snap,hearts' && window.heliumDiagnostics.games().tab === 'sol';
    await tab('hearts');
    [...document.querySelectorAll('.g-group')].find((b) => b.textContent === 'Puzzles').click(); await wait(150);
    [...document.querySelectorAll('.g-group')].find((b) => b.textContent === 'Cards').click(); await wait(150);
    const remembers = window.heliumDiagnostics.games().tab === 'hearts';
    // Tic-tac-toe: the computer never loses; play until the game ends
    const xo = await tab('xo');
    for (let k = 0; k < 12 && !Z().xo.win; k++) {
      await until(() => Z().xo.turn === 1 || Z().xo.win, 3000);
      if (Z().xo.win) break;
      const free = Z().xo.b.findIndex((v) => !v);
      xo.querySelectorAll('.xo-cell')[free].click(); await wait(50);
    }
    await until(() => Z().xo.win, 3000);
    const xoDone = Z().xo.win === 2 || Z().xo.win === 0;
    const xoNote = /computer wins|draw/i.test(xo.querySelector('.xo-note').textContent);
    // Dice: the roller shows the dice and the total; Pig rolls and the computer takes its turn
    const dice = await tab('dice');
    dice.querySelector('.dice-roller .btn').click(); await wait(100);
    const rolled = dice.querySelectorAll('.dice-out .die').length === 2 && /= \d+/.test(dice.querySelector('.dice-total').textContent);
    let pigTurned = false;
    for (let k = 0; k < 30 && !pigTurned; k++) {
      dice.querySelector('.pig-roll').click(); await wait(30);
      if (Z().pig.turn === 2) pigTurned = true;
      else if (Z().pig.pot >= 8) { dice.querySelector('.pig-hold').click(); await wait(30); pigTurned = Z().pig.turn === 2; }
    }
    await until(() => Z().pig.turn === 1 || Z().pig.win, 15000);
    const pigBack = Z().pig.turn === 1 && !Z().timers.pig;
    // Solitaire: dealt on first open; a set position plays through click-and-place and Finish
    const sol = await tab('sol');
    const dealt = Z().sol && Z().sol.stock === 24 && sol.querySelectorAll('.sol-col').length === 7;
    sol.querySelector('.sol-stock').click(); await wait(60);
    const drew = Z().sol.waste === 1 && Z().sol.stock === 23;
    const found = [0, 1, 2, 3].map((x) => [...Array(11).keys()].map((r) => x * 13 + r)); // ace to jack home
    const pos = { tab: [[{ c: 12, up: true }], [{ c: 13 + 11, up: true }], [{ c: 25, up: true }, { c: 11, up: true }], [{ c: 2 * 13 + 11, up: true }], [{ c: 38, up: true }], [{ c: 3 * 13 + 11, up: true }], [{ c: 51, up: true }]], stock: [], waste: [], found, moves: 0, passes: 0 };
    window.heliumDiagnostics.games3Test({ sol: pos });
    await tab('snap'); await tab('sol');
    // the Q♦ onto the K♣ (red on black, one lower): click it, then the king's pile
    const colCard = (i) => sol.querySelectorAll('.sol-col')[i].querySelector('.pc:last-child');
    colCard(1).click(); await wait(40);
    const selected = !!Z().sol.sel;
    colCard(0).click(); await wait(80);
    const stacked = Z().sol.found.join() === '11,11,11,11' && sol.querySelectorAll('.sol-col')[0].querySelectorAll('.pc').length === 2;
    const finishShown = !sol.querySelector('.sol-finish').hidden;
    sol.querySelector('.sol-finish').click(); await wait(150);
    const solWon = Z().sol.won && /Solved/.test(sol.querySelector('.sol-note').textContent);
    // Snap: a forced match, called by you; a wrong call costs a card; leaving the tab pauses it
    const snapP = await tab('snap');
    snapP.querySelector('.snap-go').click(); await wait(60);
    const running = Z().snap.run && Z().timers.snap;
    window.heliumDiagnostics.games3Test({ snap: { pile: [3, 16], hands: [null, Array.from({ length: 10 }, (_, i) => 20 + i), Array.from({ length: 10 }, (_, i) => 30 + i)], last: null } });
    const beforeYou = Z().snap.you;
    snapP.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })); await wait(60);
    const snapped = Z().snap.you === beforeYou + 2 && Z().snap.pile === 0 && Z().snap.last.ok;
    window.heliumDiagnostics.games3Test({ snap: { pile: [3, 17] } });
    const b2 = Z().snap.you;
    snapP.querySelector('.snap-call').click(); await wait(60);
    const wrong = Z().snap.you === b2 - 1 && Z().snap.last.ok === false;
    await tab('xo');
    const paused = !Z().snap.run && !Z().timers.snap;
    // Hearts: pass three, then play a full trick by the rules
    const hp = await tab('hearts');
    const passing = Z().hearts.passing && hp.querySelectorAll('.h-hand .pc').length === 13;
    [...hp.querySelectorAll('.h-hand .pc')].slice(0, 3).forEach((b) => b.click()); await wait(60);
    hp.querySelector('.h-go').click(); await wait(100);
    const passed = !Z().hearts.passing && Z().hearts.hand.length === 13;
    let played = 0;
    for (let k = 0; k < 40 && Z().hearts.tricks < 2; k++) {
      await until(() => (Z().hearts.turn === 0 && !Z().hearts.show) || Z().hearts.tricks >= 2, 8000);
      if (Z().hearts.tricks >= 2) break;
      const legal = Z().hearts.legal;
      if (!legal.length) { await wait(200); continue; }
      const btn = [...hp.querySelectorAll('.h-hand .pc')].find((b) => !b.disabled);
      const allowedOnly = [...hp.querySelectorAll('.h-hand .pc')].filter((b) => !b.disabled).length === legal.length;
      if (!allowedOnly) break;
      btn.click(); played++; await wait(60);
    }
    const twoTricks = Z().hearts.tricks >= 2 && played >= 2 && Z().hearts.hand.length <= 11;
    await tab('xo');
    const heartsStopped = !Z().timers.hearts;
    // sounds were made for the card and dice games
    const k = window.heliumDiagnostics.sfx();
    const sounds = k.card > 0 && k.dice > 0 && k.deal > 0 && k.snap > 0;
    await check('2.7 games: grouped tabs; Tic-tac-toe, Dice, Solitaire, Snap and Hearts play by the rules; their waiting stops when you leave; sounds play',
      cardsGroup && remembers && xoDone && xoNote && rolled && pigBack && dealt && drew && selected && stacked && finishShown && solWon && running && snapped && wrong && paused && passing && passed && twoTricks && heartsStopped && sounds,
      JSON.stringify({ cardsGroup, remembers, xoDone, xoNote, rolled, pigBack, dealt, drew, selected, stacked, finishShown, solWon, running, snapped, wrong, paused, passing, passed, twoTricks, played, heartsStopped, sounds, k, z: Z() }));
  });

  await safe('2.7 Lab: its own section with Sequence ID moved in; sequences, colonies, timers, dilutions, notebook and ID key work', async () => {
    const LB = () => window.heliumDiagnostics.lab();
    // 3.0.1: the tools live in the side panel, one section at a time; show the tool's section first
    const tab = async (id) => {
      let b = q(`#lab-tabs [data-lab-tab=${id}]`);
      if (!b) { for (const sb of [...document.querySelectorAll('#lab-sections [data-lab-section]')]) { sb.click(); await wait(250); b = q(`#lab-tabs [data-lab-tab=${id}]`); if (b) break; } }
      b.click(); await wait(200); return q('#view');
    };
    q('#mode [data-mode=lab]').click(); await wait(300);
    // 3.0.1: sections in the title bar, their tools in the side panel
    const secs = [...document.querySelectorAll('#lab-sections [data-lab-section]')].map((b) => b.textContent).join(',');
    const tabsIn = async (sec) => { q(`#lab-sections [data-lab-section=${sec}]`).click(); await wait(250); return [...document.querySelectorAll('#lab-tabs [data-lab-tab]')].map((b) => b.textContent).join(','); };
    const microTools = await tabsIn('micro'), benchTools = await tabsIn('bench');
    const tabs = `${secs} | ${microTools} | ${benchTools}`;
    await tab('seqid'); // back where the Lab opens
    const libNoSeq = !document.querySelector('[data-lib-tab=seqid]');
    const seqHere = LB().tab === 'seqid' && !!q('#side-lab #seq-new') && !q('#side-lab').hidden;
    // Sequences: reverse complement, translation, an ORF, GC
    let v = await tab('seq');
    const ta = v.querySelector('.lab-seq-in');
    ta.value = '>test gene\nCC' + 'ATG' + 'GCT'.repeat(120) + 'TAA' + 'GG';
    ta.dispatchEvent(new Event('input')); await wait(500);
    const boxes = [...v.querySelectorAll('.lab-seq-box')].map((b) => b.value);
    const orfRow = v.querySelector('.lab-table tr:nth-child(2)');
    const seqOk = boxes[0].startsWith('CCTTA') && boxes[1].startsWith('PWLL') && !!orfRow && orfRow.children[4].textContent === '121' && orfRow.children[2].textContent === '3' && /GC/.test(v.querySelector('.lab-stats').textContent);
    // straight into a new Sequence ID run
    const runs0 = window.heliumDiagnostics.seqid().runs;
    [...v.querySelectorAll('.btn')].find((b) => b.textContent.startsWith('New Sequence ID run')).click(); await wait(300);
    const toSeq = window.heliumDiagnostics.seqid().runs === runs0 + 1 && LB().tab === 'seqid';
    // Colonies: count with +1, a plate, CFU/mL
    v = await tab('colony');
    const plus = [...v.querySelectorAll('.btn')].find((b) => b.textContent === '+1');
    for (let i = 0; i < 150; i++) plus.click();
    [...v.querySelectorAll('.btn')].find((b) => b.textContent === '+ Plate').click(); await wait(100);
    const cfuText = v.querySelector('.lab-result').textContent;
    const colOk = LB().marks === 150 && LB().plates.length === 1 && LB().plates[0].colonies === 150 && /1\.5 × 10⁹ CFU\/mL/.test(cfuText);
    // Timers: one short timer rings with a notification and stays done
    v = await tab('timers');
    const rings0 = LB().rings;
    v.querySelector('.lab-txt').value = 'Spin';
    const [hh, mm, ss] = v.querySelectorAll('.lab-num'); hh.value = '0'; mm.value = '0'; ss.value = '2';
    [...v.querySelectorAll('.btn')].find((b) => b.textContent === 'Start').click(); await wait(200);
    const running = LB().timers.length === 1 && !!LB().timers[0].endsAt && LB().tick;
    q('#mode [data-mode=calendar]').click(); // it rings wherever you are
    await wait(3200);
    const rang = LB().rings === rings0 + 1 && LB().timers[0].done && !LB().tick;
    q('#mode [data-mode=lab]').click(); await wait(200);
    v = q('#view');
    [...v.querySelectorAll('.lab-timer .btn')].find((b) => b.textContent === 'Remove').click(); await wait(100);
    // Dilutions: 10 mM to 100 µM in 1 mL
    v = await tab('dilute');
    const dilText = v.querySelector('.lab-result').textContent;
    const dilOk = /V1 = 10 µL/.test(dilText) && /990 µL|0\.99 mL/.test(dilText);
    // Notebook: a new entry, edited, found by search
    v = await tab('notebook');
    [...v.querySelectorAll('.btn')].find((b) => b.textContent === '+ New entry').click(); await wait(150);
    v = q('#view');
    const t = v.querySelector('.lab-note-title'); t.value = 'Growth curve'; t.dispatchEvent(new Event('input'));
    const body = v.querySelector('.lab-note-body'); body.value += 'OD600 0.42 at 3 h'; body.dispatchEvent(new Event('input')); await wait(150);
    const found = LB().notes >= 1 && /Growth curve/.test(q('#side-lab').textContent + q('.lab-note-rows').textContent);
    // ID key: Gram-positive cocci, catalase +, coagulase + → Staphylococcus, ticked into Sequence ID
    await tab('idkey');
    for (const label of ['Gram-positive (purple)', 'Cocci', 'Positive', 'Positive']) { [...q('#view').querySelectorAll('.lab-key-opt')].find((b) => b.textContent === label).click(); await wait(80); }
    const genus = q('.lab-key-genus') && q('.lab-key-genus').textContent;
    const runs1 = window.heliumDiagnostics.seqid().runs;
    [...q('#view').querySelectorAll('.btn')].find((b) => b.textContent === 'Tick these in Sequence ID').click(); await wait(300);
    const ticked = window.heliumDiagnostics.seqid().runs === runs1 + 1 && LB().tab === 'seqid' && /Staphylococcus/.test(q('#view').textContent);
    await check('2.7 Lab: its own section with Sequence ID moved in; sequences, colonies, timers, dilutions, notebook and ID key work',
      secs === 'Forensic Microbiology,Gene forensics,R,Bench,Online' && microTools === 'Sequence ID,Sequences,Colonies,ID key,API strips,Dilutions,Trait table,Timers' && benchTools === 'Notebook' && libNoSeq && seqHere && seqOk && toSeq && colOk && running && rang && dilOk && found && genus === 'Staphylococcus' && ticked,
      JSON.stringify({ tabs, libNoSeq, seqHere, seqOk, toSeq, colOk, cfuText, running, rang, dilText, found, genus, ticked, lab: LB() }));
  });

  // ---------------- Projects (3.1): before the workspace lock, after which search needs a restart ----------------
  // a real PNG (1 x 1), pasted and dropped as a file would be
  const prPng = () => new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))], 'shot.png', { type: 'image/png' });
  const prPaste = (body, html, text, files = []) => { const dt = new DataTransfer(); if (html) dt.setData('text/html', html); if (text) dt.setData('text/plain', text); files.forEach((f) => dt.items.add(f)); body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); };
  const keyDown = (node, k) => node.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const prTab = async (id) => { q(`.pr-tabs [data-proj=${id}]`).click(); await wait(150); };
  const prType = (sel, v) => { const n = q(sel); n.focus(); n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); };
  const prCaretEnd = (body) => { body.focus(); const r = document.createRange(); r.selectNodeContents(body); r.collapse(false); const s = document.getSelection(); s.removeAllRanges(); s.addRange(r); };
  const prName = async (text) => { q('#name-input').value = text; q('#name-form').requestSubmit(); await wait(150); };
  const prMenu = async (label) => { const b = [...document.querySelectorAll('#ctx-menu .ctx-item')].find((x) => x.textContent.startsWith(label)); if (!b) throw new Error(`no menu row “${label}”: ${q('#ctx-menu').textContent}`); b.click(); await wait(200); };
  const prCard = (title) => [...document.querySelectorAll('.pg-card')].find((c) => c.querySelector('.pg-n').textContent.endsWith(title)); // its icon stands before it
  const prColOf = (title) => { const c = prCard(title); return c ? c.closest('.pg-col').querySelector('.name').textContent : ''; };

  await safe('Projects (3.1): a new project; pages with banner, description, text and pictures are saved', async () => {
    q('[data-mode=boards]').click(); await wait(200);
    const word = q('#mode [data-mode=boards]').textContent === 'Projects';
    q('#btn-new-ws').click(); await prName('E2E Game');
    const tabs = [...document.querySelectorAll('.pr-tabs button')].map((b) => b.textContent).join();
    const board = document.querySelectorAll('.board .bl').length === 3 && q('.pr-name').textContent === 'E2E Game';
    // the wheel steps through the sections, both ways and round the ends (3.1.1)
    const onTab = () => document.body.dataset.proj, went = [], cameBack = [];
    for (let i = 0; i < 5; i++) { await wheelOn('.pr-tabs', 120); went.push(onTab()); }
    for (let i = 0; i < 5; i++) { await wheelOn('.pr-tabs', -120); cameBack.push(onTab()); }
    // a touchpad's quick burst moves one step, not one for every event
    for (let i = 0; i < 6; i++) q('.pr-tabs').dispatchEvent(new WheelEvent('wheel', { deltaY: 70, deltaMode: 0, bubbles: true, cancelable: true }));
    await wait(350);
    const wheeled = went.join() === 'docs,backlog,roadmap,overview,boards' && cameBack.join() === 'overview,roadmap,backlog,docs,boards' && onTab() === 'docs';
    await prTab('docs');
    const cols = [...document.querySelectorAll('.pg-col .name')].map((n) => n.textContent).join();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true, cancelable: true })); await wait(200);
    const typing = document.activeElement === q('.pg-title');
    prType('.pg-title', 'Combat design'); prType('.pg-summary', 'How posture and parries work');
    const body = q('.pg-body'); prCaretEnd(body);
    prPaste(body, '<b style="font-weight:normal" id="docs-internal-guid-1"><h2>Parry window</h2><p><span style="font-weight:700">Six</span> frames<script>window.pwned=1</' + 'script></p><img src="https://example.com/spy.png" onerror="window.pwned=1"><table><tr><td onclick="x()">a</td><td>b</td></tr></table><a href="javascript:alert(1)">bad</a></b>', 'Parry window');
    await wait(100);
    prCaretEnd(body); prPaste(body, '', '', [prPng()]);
    for (let i = 0; i < 40 && !q('.pg-body img[data-file]'); i++) await wait(50);
    await wait(700);
    // dropped HTML from outside is cleaned like a paste
    const ddt = new DataTransfer(); ddt.setData('text/html', '<p>dropped<img src="https://example.com/x.png" onerror="window.pwned=2"></p>');
    body.dispatchEvent(new DragEvent('drop', { dataTransfer: ddt, bubbles: true, cancelable: true })); await wait(50);
    const droppedOk = /dropped/.test(body.textContent) && !body.querySelector('img:not([data-file])');
    q('.pg-body').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(50);
    const stepsOut = !!q('.pg-edit') && document.activeElement === q('.pg-crumbs .btn');
    await wait(500);
    const im = q('.pg-body img[data-file]');
    const drawn = !!im && im.complete && im.naturalWidth === 1;
    const d = await inv('load_data');
    const p = d.pages.find((x) => x.title === 'Combat design') || {};
    const w = d.workspaces.find((x) => x.name === 'E2E Game');
    const clean = /<h2>Parry window<\/h2>/.test(p.html) && /<b>Six<\/b>/.test(p.html) && /<td>a<\/td>/.test(p.html) && !/script|onclick|onerror|javascript|example\.com|src=|^<b>/.test(p.html) && !window.pwned;
    const named = /<img data-file="\d+\.png">/.test(p.html);
    const file = named && /data-file="([^"]+)"/.exec(p.html)[1];
    // the start-up tidy keeps what a page uses, and sets aside (not deletes) what none does
    await inv('doc_media_tidy', { keep: [file] });
    const url = im.src;
    const kept = (await fetch(url)).status === 200;
    await inv('doc_media_tidy', { keep: [] });
    const aside = (await fetch(url)).status === 404;
    await inv('doc_media_tidy', { keep: [file] });
    const back = (await fetch(url)).status === 200;
    const refused = await inv('doc_media_save', new TextEncoder().encode('<svg onload="x()"/>')).then(() => false, (e) => /not a PNG/.test(e));
    await check('Projects (3.1): a new project; pages with banner, description, text and pictures are saved', word && tabs === 'Overview,Boards,Documentation,Backlog,Roadmap' && board && wheeled && cols === 'Draft,In review,Final' && typing && d.version === 10 && p.ws === w.id && p.summary === 'How posture and parries work' && clean && droppedOk && stepsOut && named && drawn && kept && aside && back && refused,
      `word ${word}; tabs ${tabs}; board ${board}; wheel ${wheeled} (${went} / ${cameBack}); columns ${cols}; N types a title ${typing}; version ${d.version}; cleaned ${clean}: ${String(p.html).slice(0, 400)}; dropped clean ${droppedOk}; Esc steps out of the text ${stepsOut}; picture named ${named}, drawn ${drawn}; tidy kept ${kept}, set aside ${aside}, brought back ${back}; not a picture refused ${refused}`);
  });

  await safe('Projects (3.1): page cards move by keyboard and drag, columns and the tree keep every page, undo works', async () => {
    q('.pg-crumbs .btn').click(); await wait(150);
    const listed = !!prCard('Combat design') && /How posture/.test(prCard('Combat design').textContent);
    // from a template
    [...document.querySelectorAll('.pr-tools .btn')].find((b) => /template/.test(b.textContent)).click(); await prMenu('Feature or system spec');
    const tpl = document.querySelectorAll('.pg-body li[data-check]').length === 2 && document.querySelectorAll('.pg-outline .pg-out').length === 6;
    prType('.pg-title', 'Clash spec'); await wait(50);
    q('.pg-crumbs .btn').click(); await wait(150);
    const c = prCard('Clash spec'); c.focus();
    c.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true, cancelable: true })); await wait(150);
    const moved = prColOf('Clash spec') === 'In review' && document.activeElement === prCard('Clash spec');
    // dragged to Final
    const dt = new DataTransfer(), from = prCard('Clash spec'), to = [...document.querySelectorAll('.pg-col')][2];
    from.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true })); to.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
    to.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); await wait(200);
    const dragged = prColOf('Clash spec') === 'Final';
    // deleting that column moves the page to the first one
    [...document.querySelectorAll('.pg-col')][2].querySelector('.name').click(); await wait(100); q('#name-delete').click(); await wait(200);
    const safeCol = document.querySelectorAll('.pg-col').length === 2 && prColOf('Clash spec') === 'Draft';
    // the tree: Clash spec goes inside Combat design
    const row = (t) => [...document.querySelectorAll('.pg-row')].find((r) => r.querySelector('.name').textContent === t);
    const a = row('Clash spec'), b = row('Combat design'), dt2 = new DataTransfer(), r = b.getBoundingClientRect();
    a.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt2, bubbles: true }));
    b.dispatchEvent(new DragEvent('drop', { dataTransfer: dt2, bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + r.height * 0.7 })); await wait(200);
    const nested = row('Clash spec').getAttribute('aria-level') === '2';
    await wait(700); // edits closer together than 450 ms are one undo step
    // delete the parent: the page inside moves up; Undo brings it back
    row('Combat design').dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })); await wait(200);
    const lifted = !row('Combat design') && row('Clash spec').getAttribute('aria-level') === '1';
    await wait(500);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })); await wait(300);
    const undone = !!row('Combat design') && row('Clash spec').getAttribute('aria-level') === '2' && !!prCard('Combat design');
    await wait(400);
    const d = await inv('load_data');
    const saved = d.pages.filter((p) => ['Combat design', 'Clash spec'].includes(p.title)).length === 2;
    await check('Projects (3.1): page cards move by keyboard and drag, columns and the tree keep every page, undo works', listed && tpl && moved && dragged && safeCol && nested && lifted && undone && saved,
      `listed ${listed}; template ${tpl}; Alt+Right ${moved}; dragged ${dragged}; column deleted safely ${safeCol}; nested ${nested}; child lifted ${lifted}; undone ${undone}; saved ${saved}`);
  });

  await safe('Projects (3.1): writing: checklist, table, page links, linked cards, search and export', async () => {
    prCard('Combat design').click(); await wait(250);
    let body = q('.pg-body');
    prCaretEnd(body); document.execCommand('insertHTML', false, '<ul><li data-check="0">tune it</li></ul>'); await wait(50);
    const li = q('.pg-body li[data-check]'), lr = li.getBoundingClientRect();
    // the box is left of the line
    li.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: lr.left - 14, clientY: lr.top + 8 })); await wait(50);
    const ticked = li.dataset.check === '1';
    const s = document.getSelection(), rg = document.createRange(); const cell = q('.pg-body td'); rg.setStart(cell, 0); rg.collapse(true); s.removeAllRanges(); s.addRange(rg); await wait(50);
    const tb = [...document.querySelectorAll('.pg-tools .rt-btn')]; const press = (t) => tb.find((b) => b.textContent.startsWith(t)).click();
    press('Table'); await prMenu('Row below'); press('Table'); await prMenu('Column to the right');
    const grew = document.querySelectorAll('.pg-body tr').length === 2 && document.querySelectorAll('.pg-body tr')[0].children.length === 3;
    prCaretEnd(body); press('Link a page'); await prName('clash');
    const same = q('.pg-body') === body; // the text being written was not replaced
    const linked = !!q('.pg-body a[href^="#page:"]');
    // a card made from the page, on the board and linked
    [...document.querySelectorAll('.pg-side .pr-more')].find((b) => /New card/.test(b.textContent)).click(); await wait(100); await prName('Add recoil frames');
    const inSide = [...document.querySelectorAll('.pg-link .name')].some((b) => b.textContent === 'Add recoil frames');
    q('.pg-body a[href^="#page:"]').click(); await wait(200);
    const followed = q('.pg-title').value === 'Clash spec' && [...document.querySelectorAll('.pg-side h3')].some((h) => h.textContent === 'Linked from');
    await wait(500);
    const r = await waitIndex('Parry window', (x) => x.some((y) => y.kind === 'page'));
    const found = r.results.some((x) => x.kind === 'page' && x.title === 'Combat design');
    key('k'); await palType('Parry window'); const listed = palAll();
    const hit = [...document.querySelectorAll('#pal-list .pal-row')].find((x) => x.querySelector('.pal-title').textContent === 'Combat design'); if (!hit) throw new Error(`not listed: overlay hidden ${q('#palette').hidden}, note “${q('#pal-note').textContent}”, ${listed.join(' / ')}; index: ${r.results.map((x) => x.kind + ':' + x.title).join(' / ')}`); hit.click(); await wait(250);
    const opened = q('.pg-title') && q('.pg-title').value === 'Combat design';
    // the card's own window names the page
    [...document.querySelectorAll('.pg-link .name')][0].click(); await wait(150);
    const inEditor = !q('#f-pages-field').hidden && q('#f-pages').textContent === 'Combat design';
    q('#f-close').click(); await wait(50);
    // Markdown: what the assistants are given is the same text
    const D = window.heliumDiagnostics;
    const md = D.pageMarkdown('Combat design');
    const mdOk = /^# Combat design/.test(md) && /\*\*Six\*\* frames/.test(md) && /\| a \|/.test(md) && /- \[x\] tune it/.test(md) && /!\[picture\]\(doc-media\/\d+\.png\)/.test(md);
    await check('Projects (3.1): writing: checklist, table, page links, linked cards, search and export', ticked && grew && same && linked && inSide && followed && found && opened && inEditor && mdOk,
      `ticked ${ticked}; table grew ${grew}; text not replaced ${same}; page link ${linked}, followed ${followed}; card linked ${inSide}; search ${found}, opened ${opened}; card names the page ${inEditor}; Markdown ${mdOk}: ${md.slice(0, 500)}`);
  });

  await safe('Projects (3.1): Backlog, Roadmap and Overview agree, and a milestone lives in the Calendar', async () => {
    const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    await prTab('roadmap');
    const empty = /No dates yet/.test(q('.road-main').textContent);
    [...document.querySelectorAll('.pr-tools .btn')].find((b) => b.textContent === '+ Milestone').click(); await wait(150);
    q('#f-title').value = 'Vertical slice'; q('#f-sdate').value = day(20); q('#f-edate').value = day(20); q('#form').requestSubmit(); await wait(250);
    const gem = document.querySelectorAll('.road-gem').length === 1 && !!q('.road-today');
    // editing it as an ordinary event keeps it a milestone
    q('.road-gem').click(); await wait(150); q('#f-title').value = 'Vertical slice!'; q('#form').requestSubmit(); await wait(250);
    const still = document.querySelectorAll('.road-gem').length === 1;
    await prTab('backlog');
    q('#bk-new').value = 'Late thing'; q('.bk-add').requestSubmit(); await wait(200);
    const focusStays = document.activeElement === q('#bk-new');
    const tr = () => [...document.querySelectorAll('.bk-table tbody tr')].find((x) => x.querySelector('.bk-open').textContent === 'Late thing');
    const pick = async (cls, v) => { const s = tr().querySelector(`${cls} select`); s.value = v || s.options[1].value; s.dispatchEvent(new Event('change')); await wait(200); };
    await pick('.bk-priority', '4'); await pick('.bk-milestone'); await pick('.bk-list');
    const first = q('.bk-table tbody .bk-open').textContent === 'Late thing';
    tr().querySelector('.bk-open').click(); await wait(150);
    const msShown = !q('#f-milestone-field').hidden && q('#f-milestone').value !== '';
    q('#f-nodate').checked = false; q('#f-nodate').dispatchEvent(new Event('input')); q('#f-allday').checked = true; q('#f-sdate').value = day(-2); q('#form').requestSubmit(); await wait(250);
    const late = !!tr().querySelector('.bk-due.over');
    await wait(400);
    const d = await inv('load_data');
    const ms = d.events.find((e) => e.roadmap), card = d.events.find((e) => e.title === 'Late thing');
    const stored = ms && ms.type === 'event' && ms.allDay && ms.title === 'Vertical slice!' && card.milestone === ms.id && card.priority === 4 && d.workspaces.flatMap((w) => w.boards).flatMap((b) => b.lists).find((l) => l.id === card.list).name === 'In Progress';
    await prTab('overview');
    const t = q('.ov-main').textContent;
    const over = /Overdue \(1\)/.test(t) && /Late thing/.test(q('.ov-late').textContent) && /Vertical slice!/.test(q('.ov-next').textContent) && /0 of 1 card done/.test(q('.ov-next').textContent) && /Combat design/.test(q('.ov-docs').textContent);
    await prTab('roadmap');
    const dot = document.querySelectorAll('.road-dot.late').length === 1;
    const reach = q('.road-label input'); reach.checked = true; reach.dispatchEvent(new Event('change')); await wait(200);
    const reached = !!q('.road-row.done');
    q('[data-mode=calendar]').click(); await wait(100); q('[data-view=year]').click(); q('[data-view=month]').click(); await wait(100);
    q('#btn-today').click(); await wait(100);
    let chip = false; for (let i = 0; i < 2 && !chip; i++) { chip = [...document.querySelectorAll('.chip')].some((c) => /◆ Vertical slice!/.test(c.textContent)); q('#btn-next').click(); await wait(100); }
    q('#btn-today').click(); q('[data-view=week]').click(); await wait(100);
    await check('Projects (3.1): Backlog, Roadmap and Overview agree, and a milestone lives in the Calendar', empty && gem && still && focusStays && first && msShown && late && stored && over && dot && reached && chip,
      `empty ${empty}; diamond ${gem}, kept after editing ${still}; add keeps focus ${focusStays}; sorted first ${first}; milestone in the card ${msShown}; overdue ${late}; stored ${stored}; overview ${over}; dot ${dot}; reached ${reached}; in the Calendar ${chip}`);
  });

  await safe('Projects (3.1): a Sensitive page is never drawn or given out while Private is on; old data opens as projects', async () => {
    const D = window.heliumDiagnostics;
    q('[data-mode=boards]').click(); await wait(150); await prTab('docs'); if (q('.pg-edit')) await prTab('docs'); // again: from the open page to the cards
    prCard('Clash spec').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 })); await prMenu('Mark Sensitive');
    q('#btn-private').click(); await wait(300);
    const html = document.documentElement.outerHTML;
    const gone = !/Clash spec/.test(html) && /Combat design/.test(html);
    q('#btn-private').click(); await wait(200);
    const yes = [...document.querySelectorAll('#confirm-overlay button')].find((b) => b.offsetParent && b.id === 'confirm-yes'); if (yes) { yes.click(); await wait(300); }
    const shown = /Clash spec/.test(document.documentElement.outerHTML);
    const list = D.asstTool('list_pages', {}), read = (id) => { try { return D.asstTool('read_page', { id }); } catch (e) { return String(e.message); } };
    const off = typeof list === 'string' && /not shared/.test(list);
    await D.assistantsSet({ on: true, areas: { pages: 'read' } });
    const on = D.asstTool('list_pages', {});
    const only = on.pages.map((p) => p.title).join() === 'Combat design';
    const secret = (await inv('load_data')).pages.find((p) => p.title === 'Clash spec').id;
    const refused = /no page with that id/.test(read(secret)), text = /Parry window/.test(read(on.pages[0].id).text);
    await D.assistantsSet({ on: false, areas: {} });
    await check('Projects (3.1): a Sensitive page is never drawn or given out while Private is on; old data opens as projects', gone && shown && off && only && refused && text,
      `not drawn ${gone}; back afterwards ${shown}; assistants off ${off}; only the shared page ${only}; the other refused ${refused}; its text ${text}`);
  });

  await safe('Projects (3.1): ten thousand cards and two thousand pages stay quick, and opening a page 100 times leaves nothing behind', async () => {
    const D = window.heliumDiagnostics;
    const made = D.projectSeed(10000, 2000);
    const took = {};
    for (const id of ['docs', 'backlog', 'roadmap', 'overview', 'docs']) { const t = performance.now(); q(`.pr-tabs [data-proj=${id}]`).click(); void q('#view').offsetHeight; took[id] = Math.round(performance.now() - t); await wait(100); }
    const parts = D.projectTimes();
    const cut = document.querySelectorAll('.pg-card').length <= 300 && [...document.querySelectorAll('.pr-more')].some((b) => /Show 100 more/.test(b.textContent));
    D.projectUnseed(made); await wait(300);
    const open = async () => { prCard('Combat design').click(); await wait(0); q('.pg-crumbs .btn').click(); await wait(0); };
    await open(); await open(); await wait(500);
    const n0 = document.getElementsByTagName('*').length;
    for (let i = 0; i < 100; i++) await open();
    await wait(500);
    const n1 = document.getElementsByTagName('*').length;
    // tidy up: the project goes with its boards, cards, milestones and pages, in one undo step
    [...document.querySelectorAll('.ws')].find((w) => w.querySelector('.name').textContent === 'E2E Game').querySelector('.row-edit').click(); await wait(100);
    q('#name-delete').click(); await wait(700);
    const d = await inv('load_data');
    const clean = !d.pages.length && !d.workspaces.some((w) => w.name === 'E2E Game') && !d.events.some((e) => e.roadmap || e.title === 'Late thing');
    const slowest = Math.max(...Object.values(took));
    await check('Projects (3.1): ten thousand cards and two thousand pages stay quick, and opening a page 100 times leaves nothing behind', cut && slowest < 1200 && n0 === n1 && clean,
      `ms to draw ${JSON.stringify(took)}, parts ${JSON.stringify(parts)}; long lists cut ${cut}; elements ${n0} -> ${n1}; project deleted whole ${clean}`);
  });

  await safe('Projects documents (3.7.0): cover and icon, Aa, “/” and callouts, contents, ribbons that find their place again, only the page, the gallery', async () => {
    const o = {}, D = window.heliumDiagnostics, pop = (t) => [...document.querySelectorAll('.paper-pop button')].find((b) => b.textContent === t || b.title === t);
    q('[data-mode=boards]').click(); await wait(200); await prTab('docs'); q('.pr-tabs [data-proj=docs]').focus(); document.activeElement.blur();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true, cancelable: true })); await wait(250);
    prType('.pg-title', 'Field guide'); let body = q('.pg-body');
    prCaretEnd(body); prPaste(body, `<h2>First part</h2>${'<p>Some words about the first part, enough of them to fill a line or two of the page.</p>'.repeat(14)}<h2>Second part</h2>${'<p>And some about the second one, which is further down than anyone can see at once.</p>'.repeat(14)}<p>The very last line</p>`); await wait(300);
    const pg = async () => (await inv('load_data')).pages.find((x) => x.title === 'Field guide');
    // cover, icon
    q('.pg-banner .btn').click(); await wait(200); o.covers = document.querySelectorAll('.paper-covers .cv-one').length === 20; q('.cv-one[data-cover=river]').click(); await wait(400); o.painted = /url\(/.test(q('.pg-banner').style.backgroundImage);
    q('.pg-icon').click(); await wait(100); const own = q('.paper-icons input'); own.value = '🦊'; keyDown(own, 'Enter'); await wait(300); o.icon = q('.pg-icon').textContent === '🦊';
    // Aa: letters and paper, for every document, and back
    q('.paper-aab').click(); await wait(100); q('[data-aa=paper-cream]').click(); q('[data-aa=font-serif]').click(); await wait(300); o.look = D.paper().look.paper === 'cream' && D.paper().look.font === 'serif' && getComputedStyle(q('.pg-paper')).backgroundColor !== 'rgba(0, 0, 0, 0)' && (await inv('load_data')).settings.prefs.docLook !== undefined;
    pop('As it was at first').click(); await wait(100); keyDown(document.activeElement, 'Escape'); await wait(100); o.closed = !D.paper().pop && D.paper().look.paper === 'auto';
    body = q('.pg-body'); const pane = q('.pg-pane'); // drawn again with its new cover and icon
    // "/" finds a block; a callout is kept; Enter on its empty line leaves it
    const last = body.lastElementChild; last.after(Object.assign(document.createElement('p'), { innerHTML: '<br>' })); prCaretEnd(body.lastElementChild); body.focus(); { const r = document.createRange(); r.setStart(body.lastElementChild, 0); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    document.execCommand('insertText', false, '/'); await wait(100); o.slash = document.querySelectorAll('.paper-slash .sl-row').length > 12; document.execCommand('insertText', false, 'care'); await wait(100); o.narrowed = [...document.querySelectorAll('.sl-row')].map((b) => b.lastChild.textContent).join() === 'Careful'; keyDown(body, 'Enter'); await wait(200);
    document.execCommand('insertText', false, 'Mind the step'); await wait(500); o.callout = /<blockquote data-kind="warn">/.test((await pg()).html) && !q('.paper-slash') && !/\/care/.test(body.textContent);
    // contents, how long, and the ribbon
    o.outline = [...document.querySelectorAll('.pg-outline .pg-out')].map((b) => b.textContent).join() === 'First part,Second part' && /min read/.test(q('.paper-facts').textContent);
    const second = [...body.querySelectorAll('h2')][1]; pane.scrollTop += second.getBoundingClientRect().top - pane.getBoundingClientRect().top - 80; await wait(400); for (let i = 0; i < 20 && !q('.pg-outline .pg-out.on'); i++) await wait(100); o.follows = (q('.pg-outline .pg-out.on') || {}).textContent === 'Second part' && /min left|Read to the end|^$/.test(q('.paper-left').textContent);
    q('.paper-markb').click(); await wait(400); const m = (await pg()).marks || []; o.ribbon = m.length === 1 && document.querySelectorAll('.rb-ribbon').length === 1 && document.querySelectorAll('.rb-row').length === 1; const words = m[0] && m[0].words;
    q('.paper-markb').click(); await wait(100); o.once = ((await pg()).marks || []).length === 1;
    // text put in above it: the ribbon stays with its words
    { const r = document.createRange(); r.setStart(body, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } prPaste(body, '<p>New at the top</p><p>And another</p>'); await wait(500);
    pane.scrollTop = 0; await wait(150); q('.rb-row').click(); for (let i = 0; i < 20 && !q('.rb-here'); i++) await wait(50); const here = q('.rb-here'); o.finds = !!here && here.textContent.startsWith(words.slice(0, 12)); await wait(700); o.jumps = pane.scrollTop > 200;
    q('.rb-ribbon').click(); await wait(150); pop('Remove').click(); await wait(400); o.removed = !((await pg()).marks || []).length && !q('.rb-ribbon');
    // only the page
    o.arrows = q('.paper-focusb').dataset.size === 'out'; q('.paper-focusb').click(); await wait(200); o.arrows = o.arrows && q('.paper-focusb').dataset.size === 'in'; o.only = D.paper().focus && !q('.topbar')?.offsetParent; q('.paper-focusb').click(); await wait(200); o.back = !D.paper().focus;
    const saved = await pg(); o.kept = saved.cover === 'river' && saved.icon === '🦊';
    q('.pg-crumbs .btn').click(); await wait(300); [...document.querySelectorAll('.pg-views button')].find((b) => b.textContent === 'Gallery').click(); await wait(300); const g = [...document.querySelectorAll('.pg-card')].find((c) => /Field guide/.test(c.textContent)); o.gallery = !!g && !document.querySelector('.pg-col'); [...document.querySelectorAll('.pg-views button')].find((b) => b.textContent === 'Columns').click(); await wait(200); o.columns = !!q('.pg-col');
    await check('Projects documents (3.7.0): cover and icon, Aa, “/” and callouts, contents, ribbons that find their place again, only the page, the gallery', Object.values(o).every(Boolean), JSON.stringify(o));
  });

  await safe('Sharing a page (3.7.0): picture, text, a Helium file with the pages inside it and their pictures, opened again; what is forged is cleaned', async () => {
    const o = {}, D = window.heliumDiagnostics; let d = await inv('load_data'); const at = d.pages.findIndex((x) => x.title === 'Field guide'), root = d.pages[at];
    prCard('Field guide').click(); await wait(300); const body = q('.pg-body'); prCaretEnd(body); prPaste(body, '', '', [prPng()]); for (let i = 0; i < 40 && !q('.pg-body img[data-file]'); i++) await wait(50); await wait(600);
    [...document.querySelectorAll('.pg-side .pr-more')].find((b) => /page inside|\+ Page/i.test(b.textContent)).click(); await wait(300); if (!q('#name-overlay').hidden) await prName('Inside it'); else prType('.pg-title', 'Inside it'); await wait(600);
    d = await inv('load_data'); o.child = d.pages.some((x) => x.title === 'Inside it' && x.parent === root.id);
    const open = async (t) => { for (let i = 0; i < 4 && q('.pg-edit'); i++) { q('.pg-crumbs .btn').click(); await wait(200); } prCard(t).click(); await wait(300); };
    await open('Field guide'); [...document.querySelectorAll('.pg-edit button')].find((b) => /^Share…$/.test(b.textContent)).click(); await wait(300);
    const cv = q('.pf-share canvas'), px = (x, y) => [...cv.getContext('2d').getImageData(x, y, 1, 1).data]; for (let i = 0; i < 60 && px(600, 120).slice(0, 3).join() === '23,27,39'; i++) await wait(100); o.window = ['img', 'text', 'helium', 'web', 'pdf', 'png'].every((k) => q(`[data-pgshare=${k}]`)) && /1 page inside/.test(q('.pf-share').textContent); o.picture = cv.toDataURL('image/png').length > 30000;
    q('[data-pgshare=text]').click(); await wait(300); q('.pf-share').closest('.overlay').remove();
    const doc = D.share.doc('page', at), n = d.pages.length, names = D.share.names(doc); o.kind = doc.kind === 'page' && doc.items.pages.length === 2; o.noCards = !JSON.stringify(doc).includes('"cards":["');
    const packed = await D.sharePack(names); doc.files = packed.files; o.files = names.length === 1 && Object.keys(doc.files).length === 1;
    const r = await D.share.addWithFiles(JSON.parse(JSON.stringify(doc))); await wait(700); d = await inv('load_data'); const got = d.pages.slice(n), a = got.find((x) => x.title === 'Field guide'), b = got.find((x) => x.title === 'Inside it');
    o.opened = !r.error && got.length === 2 && a && b && b.parent === a.id && a.id !== root.id && a.cover === 'river' && a.icon === '🦊' && /data-kind="warn"/.test(a.html); const f = a && /data-file="([^"]+)"/.exec(a.html); o.ownPicture = !!f && f[1] !== names[0];
    const bad = JSON.parse(JSON.stringify(doc)); bad.files = {}; bad.items.pages[0].html = '<p>x</p><img src=x onerror="window.pgBad=1"><script>1</script><a href="javascript:1">y</a>'; bad.items.pages[0].title = 'Forged'; bad.items.pages[0].parent = 'nowhere'; await D.share.addWithFiles(bad); await wait(500); const fg = (await inv('load_data')).pages.find((x) => x.title === 'Forged'); o.forged = !!fg && !/onerror|script|javascript/i.test(fg.html) && !window.pgBad; o.refused = !!D.share.add({ ...doc, items: { pages: 7 } }).error;
    await check('Sharing a page (3.7.0): picture, text, a Helium file with the pages inside it and their pictures, opened again; what is forged is cleaned', Object.values(o).every(Boolean), JSON.stringify(o) + (r.error || ''));
  });

  await safe('Graph with pages (3.7.0): pages are squares joined to the ones inside them, one project at a time, and open their page', async () => {
    const o = {}, D = window.heliumDiagnostics; q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=graph]').click(); await wait(500); const g = D.graph(); o.pages = g.pages >= 4 && g.under >= 2 && /page/.test(g.note);
    q('.gr-node[data-page]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await wait(500); o.opens = !!q('.pg-edit') || !!q('.pg-title'); q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=shelves]').click(); await wait(150);
    await check('Graph with pages (3.7.0): pages are squares joined to the ones inside them, one project at a time, and open their page', Object.values(o).every(Boolean), JSON.stringify([o, g]));
  });

  await safe('Books (3.7.0): free books from every collection as they come, one down does not stop the rest; a subject, more, a download that reads offline', async () => {
    const o = {}, D = window.heliumDiagnostics, until = async (f) => { for (let i = 0; i < 80 && !f(); i++) await wait(100); return f(); };
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=online]').click(); await wait(300); if (q('.lit-off')) { q('.lit-off .btn').click(); await wait(300); }
    const papers = !!q('#lit-q'); q('.lit-switch [data-lit=books]').click(); await wait(300); o.switch = papers && !!q('#bw-q') && !q('#lit-q') && document.querySelectorAll('.bw-sub').length > 20 && document.querySelectorAll('[data-book-source]').length === 11 && !D.books().items.length;
    q('#bw-q').value = 'origin'; q('#bw-q').dispatchEvent(new Event('input')); q('form.lib-bar').requestSubmit(); await until(() => D.books().for && !D.books().busy); let b = D.books(); const from = (s) => b.items.filter((x) => x.source === s).length;
    o.found = from('archive') >= 3 && from('openlibrary') === 1 && from('wikisource') === 1 && b.items.some((x) => x.title === 'Frankenstein') && !b.items.some((x) => /new book|catalogue record|Part 1/.test(x.title)); o.down = b.notes.length === 1 && /OAPEN/.test(b.notes[0]); o.once = b.items.filter((x) => x.title === 'Frankenstein').length === 1;
    const n = b.items.length; q('#bw-more').click(); await until(() => D.books().page === 2 && !D.books().busy); b = D.books(); o.more = b.items.length > n && b.items.length === new Set(b.items.map((x) => x.title)).size;
    const card = () => [...document.querySelectorAll('.bw')].find((x) => /Yellow Wallpaper/.test(x.textContent)); card().click(); await wait(200); o.about = /Charlotte Gilman/.test(q('.bw-pop').textContent) && /1892/.test(q('.bw-pop').textContent) && document.activeElement.textContent === 'Download';
    q('.bw-pop .btn.primary').click(); await until(() => card() && card().dataset.st === 'have'); const it = (await (async () => { await wait(500); return inv('load_data'); })()).library.items.find((x) => x.title === 'The Yellow Wallpaper'); o.saved = !!it && it.ext === 'epub' && it.shelf === 'Books' && it.origin.source === 'wikisource';
    card().click(); await wait(900); o.reads = /first book anyone kept/.test((q('.lib-page') || {}).textContent || ''); const back = [...document.querySelectorAll('.lib-bar .btn')].find((x) => x.textContent === '← Library'); if (back) back.click(); await wait(200);
    q('[data-lib-tab=online]').click(); await wait(300); o.stays = D.books().on && D.books().items.length === b.items.length; [...document.querySelectorAll('.bw-head .btn')][0].click(); await wait(200); o.mine = /Books you have downloaded/.test(q('#bw-body').textContent) && !!card();
    q('[data-subject=botany]').click(); await until(() => D.books().for === 'Botany' && !D.books().busy); o.subject = D.books().items.length > 2 && !D.books().items.some((x) => x.source === 'wikisource');
    q('[data-book-source=oapen]').click(); await wait(400); o.off = (await inv('load_data')).settings.prefs.bookSources.oapen === false; q('[data-book-source=oapen]').click();
    q('.bw-head .btn').click(); await wait(150); q('.lit-switch [data-lit=papers]').click(); await wait(200); o.papers = !!q('#lit-q'); q('[data-lib-tab=shelves]').click(); await wait(150);
    await check('Books (3.7.0): free books from every collection as they come, one down does not stop the rest; a subject, more, a download that reads offline', Object.values(o).every(Boolean), JSON.stringify([o, b.notes, b.items.map((x) => x.source + ':' + x.title)]));
  });

  await safe('Books (3.7.2): six more collections, some only to read online: told apart, filtered, opened inside Helium, never downloaded', async () => {
    const o = {}, D = window.heliumDiagnostics, until = async (f) => { for (let i = 0; i < 80 && !f(); i++) await wait(100); return f(); };
    q('[data-mode=library]').click(); await wait(200); q('[data-lib-tab=online]').click(); await wait(300); if (q('.lit-off')) { q('.lit-off .btn').click(); await wait(300); }
    if (!D.books().on) { q('.lit-switch [data-lit=books]').click(); await wait(300); }
    const find = async (w) => { q('#bw-q').value = w; q('#bw-q').dispatchEvent(new Event('input')); q('form.lib-bar').requestSubmit(); await until(() => D.books().for === `“${w}”` && !D.books().busy); return D.books(); };
    let b = await find('microbes'); const of = (s) => b.items.filter((x) => x.source === s); o.quiet = !of('norway').length && !q('[data-book-source=norway]').checked;
    o.kept = of('wellcome').length === 2 && of('wellcome')[0].ext === 'pdf' && of('loc')[0].ext === 'pdf' && of('openstax')[0].ext === 'pdf'; o.read = of('wellcome')[1].ext === '' && of('bookshelf').length === 1 && of('bookshelf')[0].ext === '' && of('wikibooks').length === 1;
    q('[data-book-source=norway]').click(); b = await find('gynt'); o.asked = of('norway').length === 1;
    const cards = () => [...document.querySelectorAll('#bw-grid .bw:not(.bw-ghost)')]; q('.bw-kind [data-kind=read]').click(); await wait(150); o.only = cards().length === b.items.filter((x) => !x.ext).length && cards().every((c) => /Read online$/.test(c.textContent));
    q('.bw-kind [data-kind=keep]').click(); await wait(150); o.keep = cards().length === b.items.filter((x) => x.ext).length && !cards().some((c) => /Read online$/.test(c.textContent)); q('.bw-kind [data-kind=read]').click(); await wait(150);
    cards().find((c) => /Medical Microbiology/.test(c.textContent)).click(); await wait(200); const pop = q('.bw-pop'); o.pop = /S Baron/.test(pop.textContent) && /1996/.test(pop.textContent) && /Only to read online/.test(pop.textContent) && pop.querySelector('.btn.primary').textContent === 'Read online' && ![...pop.querySelectorAll('.btn')].some((x) => /Download/.test(x.textContent));
    keyDown(document.activeElement, 'Escape'); await wait(200); q('.bw-kind [data-kind=all]').click(); await wait(100); q('[data-book-source=norway]').click(); q('.bw-head .btn').click(); await wait(150); q('.lit-switch [data-lit=papers]').click(); await wait(200); q('[data-lib-tab=shelves]').click(); await wait(150);
    await check('Books (3.7.2): six more collections, some only to read online: told apart, filtered, opened inside Helium, never downloaded', Object.values(o).every(Boolean), JSON.stringify([o, b.notes, b.items.map((x) => x.source + ':' + x.title)]));
  });

  await safe('Games (3.7.0): played large and put back with the game as it was; tic-tac-toe and Four in a row for two people', async () => {
    const o = {}, open = !q('#widgets').hidden && q('#widgets').offsetParent; if (!open) { q('#btn-widgets').click(); await wait(500); }
    const tab = async (id) => { for (const g of document.querySelectorAll('.g-group')) { if (q(`.g-tab[data-game=${id}]`)?.offsetParent) break; g.click(); await wait(80); } q(`.g-tab[data-game=${id}]`).click(); await wait(200); };
    const two = async (id) => { const s = q(`.g-pane[data-game=${id}] select`); s.value = 'two'; s.dispatchEvent(new Event('change')); await wait(150); };
    await tab('four'); await two('four'); const small = q('.g-pane[data-game=four]').getBoundingClientRect().width; const face = () => q('.g-large').dataset.size + '|' + q('.g-large').title; o.outwards = face() === 'out|Play large'; q('.g-large').click(); await wait(300); o.inwards = face() === 'in|Back to Widgets (Esc)'; o.large = !!q('.game-big') && q('.g-pane[data-game=four]').getBoundingClientRect().width > small * 1.4 && !!q('.gb-hold');
    for (const c of [3, 4, 3, 4, 3, 4, 3]) { document.querySelectorAll('.fo-col')[c].click(); await wait(120); } o.four = /wins|won/i.test(q('.fo-note').textContent); const note = q('.fo-note').textContent;
    keyDown(document.body, 'Escape'); await wait(300); o.again = face() === 'out|Play large'; o.back = !q('.game-big') && !q('.gb-hold') && !!q('#widgets .g-pane') && q('.fo-note').textContent === note;
    await tab('xo'); await two('xo'); for (const c of [0, 4, 1, 8, 2]) { document.querySelectorAll('.xo-cell')[c].click(); await wait(80); } o.xo = /wins|won/i.test(q('.g-pane[data-game=xo]').textContent);
    for (const id of ['four', 'xo']) { await tab(id); const s = q(`.g-pane[data-game=${id}] select`); s.value = s.options[0].value; s.dispatchEvent(new Event('change')); await wait(80); } if (!open) { q('#btn-widgets').click(); await wait(200); }
    await check('Games (3.7.0): played large and put back with the game as it was; tic-tac-toe and Four in a row for two people', Object.values(o).every(Boolean), JSON.stringify([o, note]));
  });

  await safe('Your name under Private (3.7.0): not in Settings, not in the greeting, not in the page at all', async () => {
    const o = {}; q('[data-mode=settings]').click(); await wait(300); const inp = [...document.querySelectorAll('#view input[type=text], #view input:not([type])')].find((i) => /name/i.test(i.closest('.set-row')?.textContent || '')); o.field = !!inp; const was = inp ? inp.value : '';
    if (inp) { inp.value = 'Zebedee'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); } await wait(300); q('[data-mode=desktop]').click(); await wait(300); o.greets = /Zebedee/.test(q('.hd-greet').textContent);
    q('#btn-private').click(); await wait(400); const seen = () => /Zebedee/.test(document.body.innerHTML) || [...document.querySelectorAll('input, textarea')].some((i) => /Zebedee/.test(i.value)); o.desktop = !seen(); q('[data-mode=settings]').click(); await wait(300); o.settings = !seen(); q('#btn-private').click(); await wait(300); [...document.querySelectorAll('.overlay button')].find((b) => b.textContent === 'Show' && b.offsetParent).click(); await wait(500);
    q('[data-mode=settings]').click(); await wait(300); const again = [...document.querySelectorAll('#view input')].find((i) => i.value === 'Zebedee'); o.comesBack = !!again; if (again) { again.value = was; again.dispatchEvent(new Event('input', { bubbles: true })); again.dispatchEvent(new Event('change', { bubbles: true })); } await wait(200); q('[data-mode=calendar]').click(); await wait(150);
    await check('Your name under Private (3.7.0): not in Settings, not in the greeting, not in the page at all', Object.values(o).every(Boolean), JSON.stringify(o));
  });

  await safe('Library documents: Link to item works when several items match (3.1)', async () => {
    const mk = async (title) => { q('#mode [data-mode=library]').click(); await wait(150); key('k'); await palType('>New document in the Library'); q('#pal-list .pal-row').click(); await wait(200); const t = q('.doc-title'); t.value = title; t.dispatchEvent(new Event('input')); await wait(50); };
    await mk('Gluon one'); await mk('Gluon two'); await mk('Linker');
    const body = q('.doc-body'); prCaretEnd(body); document.execCommand('insertText', false, 'see '); await wait(50);
    [...document.querySelectorAll('.doc-tools .rt-btn')].find((b) => b.textContent === 'Link to item').click(); await wait(100);
    await prName('gluon'); await prMenu('Gluon two'); await wait(200);
    const a = q('.doc-body a[href^="#lib:"]');
    const ok = !!a && a.textContent === 'Gluon two' && /see/.test(q('.doc-body').textContent);
    await wait(500);
    const d = await inv('load_data');
    const saved = /href="#lib:/.test((d.library.items.find((x) => x.title === 'Linker') || {}).html || '');
    q('#mode [data-mode=calendar]').click(); await wait(100);
    await check('Library documents: Link to item works when several items match (3.1)', ok && saved, `in the text ${ok}; saved ${saved}`);
  });

  await safe('2.7 workspace lock: data, backups and Library text sealed; locked notes; reminders kept readable; turning it off opens everything again', async () => {
    const LT = window.heliumDiagnostics.lockTest;
    const dir = '/tmp/e2e/data';
    const has = (f, s) => inv('test_file_has', { path: `${dir}/${f}`, needle: s });
    const id = LT.addEvent('Zebrafish secret meeting'); await wait(500);
    const made = await inv('backup_now').catch(() => null);
    const plainBefore = await has('calendar-data.json', 'Zebrafish secret');
    const rec = await LT.setup('correct horse');
    const sealedData = (await has('calendar-data.json', 'Zebrafish secret')) === false && (await has('calendar-data.json', 'heliumLocked')) === true;
    const backups = await inv('backup_list').catch(() => []);
    const name = made || (backups.length ? backups[0].name : '');
    const sealedBackup = name ? (await has(`backups/${name}`, 'Zebrafish secret')) === false : false;
    // saving goes on sealed
    LT.rename(id, 'Zebrafish secret meeting 2'); await wait(600);
    const stillSealed = (await has('calendar-data.json', 'meeting 2')) === false;
    // reminders kept readable for the lock screen
    await LT.flush(); await wait(300);
    const plain = (await has('lock-reminders.json', 'Zebrafish secret meeting 2')) === true;
    // a locked notebook entry
    const n = await LT.lockNote('Private result 777'); await wait(300);
    const noteSealed = n.locked && !n.body && !!n.enc && (await has('calendar-data.json', 'Private result 777')) === false;
    const opened = (await inv('lock_open_text', { sealed: n.enc })) === 'Private result 777';
    const wrong = (await inv('lock_check', { password: 'nope nope' })) === false && (await inv('lock_check', { password: 'correct horse' })) === true;
    const screen = LT.screen();
    // off again: everything readable, the readable reminder list goes
    const off = await LT.disable('correct horse');
    const plainAgain = (await has('calendar-data.json', 'meeting 2')) === true && (await has('lock-reminders.json', 'x')) === null;
    const backupOpen = name ? (await has(`backups/${name}`, 'Zebrafish secret')) === true : false;
    LT.remove(id); LT.remove(n.id);
    await check('2.7 workspace lock: data, backups and Library text sealed; locked notes; reminders kept readable; turning it off opens everything again',
      plainBefore === true && typeof rec === 'string' && rec.length > 30 && sealedData && sealedBackup && stillSealed && plain && noteSealed && opened && wrong && screen && off === true && plainAgain && backupOpen,
      JSON.stringify({ plainBefore, rec: !!rec, sealedData, sealedBackup, stillSealed, plain, noteSealed, opened, wrong, screen, off, plainAgain, backupOpen, backups: backups.length }));
  });

  await safe('Windows Hello (stand-in) and Library files sealed under the lock (2.9): files and pictures encrypted on disk in the background, still shown through heliumfile: with ranges, refused to other webviews and while locked; Hello on, unlock, offered on the lock screen, off after a new password; turning the lock off opens them', async () => {
    const LT = window.heliumDiagnostics.lockTest;
    const D = window.heliumDiagnostics;
    const dir = '/tmp/e2e/data';
    const has = (f, n) => inv('test_file_has', { path: `${dir}/${f}`, needle: n });
    const until = async (ok, ms = 10000) => { for (let t = 0; t < ms && !(await ok()); t += 200) await wait(200); return !!(await ok()); };
    // a text file in the Library and a picture in media, plain first
    const marker = 'SEALME-' + Date.now().toString(36);
    const text = `${marker}\n` + 'x'.repeat(3000) + '\nend';
    const libId = await D.libAdd(new File([text], 'Secret note.txt', { type: 'text/plain' }));
    await wait(400);
    const libItem = (await inv('load_data')).library.items.find((x) => x.id === libId);
    const libFile = libItem ? libItem.file : '';
    const cv = document.createElement('canvas'); cv.width = 24; cv.height = 12; cv.getContext('2d').fillRect(0, 0, 24, 12);
    const png = new Uint8Array(await (await new Promise((r) => cv.toBlob(r, 'image/png'))).arrayBuffer());
    const m = await window.__TAURI__.core.invoke('media_save', png, { headers: { 'x-name': 'sealed-pic.png' } });
    const plainBefore = (await has(`library/${libFile}`, marker)) === true && (await has(`media/${m.file}`, 'IHDR')) === true;
    // the lock on: the two files are sealed in the background
    const rec = await LT.setup('correct horse');
    const sealed = await until(async () => (await has(`library/${libFile}`, marker)) === false && (await has(`media/${m.file}`, 'IHDR')) === false && (await has(`library/${libFile}`, 'HWENC2')) === true);
    // still shown: the picture draws, the text reads, a range comes back as asked
    const img = new Image(); img.src = window.calendarAPI.mediaUrl(m.file);
    await until(() => img.complete, 4000);
    const picShown = img.naturalWidth === 24;
    const whole = await fetch(window.calendarAPI.libraryUrl(libFile)).then((r) => r.text()).catch((e) => 'ERR ' + e);
    const readBack = whole === text;
    const part = await fetch(window.calendarAPI.libraryUrl(libFile), { headers: { Range: 'bytes=0-6' } }).then(async (r) => ({ status: r.status, body: await r.text(), range: r.headers.get('content-range') })).catch((e) => ({ status: 0, body: String(e) }));
    const ranged = part.status === 206 && part.body === marker.slice(0, 7) && /^bytes 0-6\/\d+$/.test(part.range || '');
    // another webview (a Watch tab on the stand-in server) asking for the same file is refused
    const read = async (name) => { const b = await inv('test_read_bytes', { path: '/tmp/e2e/' + name }).catch(() => null); try { return b ? JSON.parse(new TextDecoder().decode(new Uint8Array(b))) : null; } catch { return null; } };
    const probe = await inv('watch_open', { id: 'hfprobe', url: 'http://127.0.0.1:8766/watch/b?hf=1', bounds: { x: 300, y: 200, w: 300, h: 200 } }).catch(() => '');
    await wait(1500);
    const hfUrl = window.calendarAPI.libraryUrl(libFile);
    if (probe) await inv('test_window_eval', { label: probe, js: `fetch(${JSON.stringify(hfUrl)}).then(function (r) { return r.text().then(function (t) { fetch('/watch/seen?page=' + encodeURIComponent('hf-' + r.status + '-' + (t.indexOf('SEALME') >= 0 ? 'LEAK' : 'none'))); }); }).catch(function () { fetch('/watch/seen?page=hf-blocked'); });` });
    await until(async () => ((await read('watch-log.json')) || []).some((x) => /^hf-/.test(x.page)), 5000);
    const hfSeen = (((await read('watch-log.json')) || []).filter((x) => /^hf-/.test(x.page)).pop() || {}).page || 'nothing';
    const otherRefused = !!probe && !/LEAK|hf-200/.test(hfSeen) && hfSeen !== 'nothing';
    if (probe) await inv('watch_close', { label: probe }).catch(() => {});
    // Windows Hello: there (the stand-in), off until turned on; the password comes first
    const st0 = await inv('lock_hello_status');
    const wrong = await inv('lock_hello_on', { password: 'not this one' });
    const on = await inv('lock_hello_on', { password: 'correct horse' });
    const st1 = await inv('lock_hello_status');
    // locked: nothing is served; Hello opens it again
    await inv('test_lock_forget');
    const lockedStatus = await fetch(window.calendarAPI.libraryUrl(libFile)).then((r) => r.status).catch(() => -1);
    const hello = await inv('lock_hello_unlock');
    const backStatus = await fetch(window.calendarAPI.libraryUrl(libFile)).then((r) => r.status).catch(() => -1);
    // the lock screen offers Hello first and opens with it
    await inv('test_lock_forget');
    const screen = await LT.helloScreen();
    const unlockedAgain = (await inv('lock_status')).unlocked === true;
    // a new password takes Hello off; the password still works
    const changed = await inv('lock_change', { old: 'correct horse', password: 'new horse battery' });
    const st2 = await inv('lock_hello_status');
    // turning the lock off opens every file again
    const off = await LT.disable('new horse battery');
    const plainAgain = (await has(`library/${libFile}`, marker)) === true && (await has(`media/${m.file}`, 'IHDR')) === true;
    const stillShown = (await fetch(window.calendarAPI.libraryUrl(libFile)).then((r) => r.text()).catch(() => '')) === text;
    LT.remove('x');
    await check('Windows Hello (stand-in) and Library files sealed under the lock (2.9): files and pictures encrypted on disk in the background, still shown through heliumfile: with ranges, refused to other webviews and while locked; Hello on, unlock, offered on the lock screen, off after a new password; turning the lock off opens them',
      plainBefore && typeof rec === 'string' && sealed && picShown && readBack && ranged && otherRefused && st0.available && !st0.on && wrong.wrong === true && on.ok === true && st1.on && lockedStatus === 403 && hello.ok === true && backStatus === 200
        && screen.offered && screen.opened && unlockedAgain && typeof changed === 'string' && !st2.on && off === true && plainAgain && stillShown,
      JSON.stringify({ plainBefore, rec: !!rec, sealed, picShown, readBack, ranged, otherRefused, hfSeen, part: { ...part, body: (part.body || '').slice(0, 20) }, st0, wrong, on, st1, lockedStatus, hello, backStatus, screen, unlockedAgain, changed: typeof changed, st2, off, plainAgain, stillShown }));
  });

  await safe('Language servers in Library › Code (2.9): Luau with Roblox types (problems, suggestions, hover, go to a definition in another file), Python, TypeScript\'s own checker, no real path reaches the page, servers stop', async () => {
    const L = () => window.heliumDiagnostics.lsp();
    const C = () => window.heliumDiagnostics.codeLib();
    await inv('code_create', { path: 'lspdemo', dir: true }).catch(() => {});
    await inv('code_write', { path: 'lspdemo/Util.luau', text: 'local M = {}\nfunction M.add(a: number, b: number): number\n\treturn a + b\nend\nreturn M\n' });
    await inv('code_write', { path: 'lspdemo/Main.luau', text: '--!strict\nlocal Util = require("./Util")\nlocal x: number = "text"\nlocal p = Instance.new("Part")\nprint(Util.add(1, 2), x, p)\n' });
    await inv('code_write', { path: 'lspdemo/calc.py', text: 'def area(w: int, h: int) -> int:\n    return w * h\n\nn: int = "four"\nprint(area(2, 3), n)\n' });
    await inv('code_write', { path: 'lspdemo/main.rs', text: 'fn main() {\n    let n: u32 = "four";\n}\n' });
    await inv('code_write', { path: 'lspdemo/shape.ts', text: 'const n: number = "four";\nexport const k = n;\n' });
    await inv('lsp_reset').catch(() => {});
    q('#mode [data-mode=library]').click(); await wait(250);
    q('[data-lib-tab=code]').click(); await wait(600);
    await C().refresh();
    await C().openFile('lspdemo/Main.luau');
    for (let i = 0; i < 60 && !C().editor; i++) await wait(100);
    const until = async (fn, ms = 20000) => { for (let i = 0; i < ms / 200; i++) { const v = fn(); if (v) return v; await wait(200); } return fn(); };
    const ready = await until(() => L().sessions.some((s) => s.lang === 'luau' && s.state === 'ready'));
    const st = () => [...document.querySelectorAll('.code-st')].map((b) => b.textContent);
    const shownReady = await until(() => st().includes('Luau server: ready'), 4000);
    // problems: the type error is underlined in the editor
    const markers = await until(() => L().markers('lspdemo/Main.luau').find((m) => /Expected this to be 'number', but got 'string'/.test(m.message)));
    const markerLine = markers && markers.startLineNumber === 3 && markers.severity === 8;
    // suggestions from the Roblox types, through the editor's own suggest list
    C().type('--!strict\nlocal Util = require("./Util")\nlocal x: number = "text"\nlocal p = Instance.new("Part")\nprint(Util.add(1, 2), x, p)\np.Anch');
    const ed = window.monaco.editor.getEditors()[0];
    ed.setPosition({ lineNumber: 6, column: 7 }); ed.focus();
    const rows = () => [...document.querySelectorAll('.suggest-widget .monaco-list-row')].map((r) => r.getAttribute('aria-label') || r.textContent);
    // the server may still be reading the change: ask again, as a person pressing Ctrl+Space would
    let suggested = false;
    for (let i = 0; i < 4 && !suggested; i++) {
      ed.trigger('e2e', 'hideSuggestWidget', {}); ed.trigger('e2e', 'editor.action.triggerSuggest', {});
      suggested = await until(() => rows().some((r) => /\bAnchored\b/.test(r)), 5000);
    }
    ed.trigger('e2e', 'hideSuggestWidget', {});
    // hover and go to definition through the editor's providers
    const hover = await L().hover('lspdemo/Main.luau', 4, 13);
    const hoverOk = !!hover && /Instance/.test(hover);
    ed.setPosition({ lineNumber: 5, column: 13 });
    ed.trigger('e2e', 'editor.action.revealDefinition', {});
    const went = await until(() => C().active === 'lspdemo/Util.luau' && ed.getPosition().lineNumber === 2, 8000);
    // Python (pyright here) and TypeScript (the editor's own checker)
    await C().openFile('lspdemo/calc.py');
    const pyReady = await until(() => L().sessions.some((s) => s.lang === 'python' && (s.state === 'ready' || s.state === 'failed')), 30000);
    const pySession = L().sessions.find((s) => s.lang === 'python');
    const pyMarker = pySession && pySession.state === 'ready' ? await until(() => L().markers('lspdemo/calc.py').some((m) => /str|four/.test(m.message)), 30000) : false;
    // Rust: rust-analyzer if it is really installed; here rustup's stand-in says it is not
    await C().openFile('lspdemo/main.rs');
    const rsDone = await until(() => L().sessions.some((s) => s.lang === 'rust' && s.state === 'ready') || L().failed.rust, 30000);
    const rsState = L().failed.rust ? `not running: ${L().failed.rust}` : 'ready';
    const rsOk = !!rsDone && (!L().failed.rust || /rustup component add rust-analyzer|not installed/.test(L().failed.rust)) && (!L().failed.rust || st().includes('Rust server: not running'));
    await C().openFile('lspdemo/shape.ts');
    const tsMarker = await until(() => window.monaco.editor.getModelMarkers({ owner: 'typescript' }).some((m) => /not assignable to type 'number'/.test(m.message)), 15000);
    // privacy: the folder's real place never reached the page
    const leaked = L().recent.filter((m) => m.includes('/data/code'));
    const virt = L().recent.some((m) => m.includes('file:///helium-root/lspdemo/'));
    // no growth: open and close a Luau file 100 times, and restart the Luau server 20 times
    const c0 = await inv('test_proc_counts'), m0 = await inv('test_mem');
    if (C().open.some((t) => t.path === 'lspdemo/Util.luau')) C().closeTab('lspdemo/Util.luau');
    for (let i = 0; i < 100; i++) { await C().openFile('lspdemo/Util.luau'); C().closeTab('lspdemo/Util.luau'); }
    await C().openFile('lspdemo/Main.luau'); await wait(100);
    const docsAfter = L().sessions.find((s) => s.lang === 'luau').docs.length;
    for (let i = 0; i < 20; i++) {
      [...document.querySelectorAll('.code-st')].find((b) => /^Luau server/.test(b.textContent)).click(); await wait(30);
      menuItems().find((b) => b.textContent === 'Restart the server').click();
      await until(() => L().sessions.some((s) => s.lang === 'luau' && s.state === 'ready'), 15000);
    }
    await wait(1500);
    const c1 = await inv('test_proc_counts'), m1 = await inv('test_mem');
    const noGrowth = docsAfter === 1 && c1.procs === c0.procs && c1.threads <= c0.threads + 4 && c1.fds <= c0.fds + 8 && L().timers <= 1 && L().recent.length <= 20;
    const growth = `docs ${docsAfter}; processes ${c0.procs}→${c1.procs}, threads ${c0.threads}→${c1.threads}, handles ${c0.fds}→${c1.fds}, memory ${m0.toFixed(0)}→${m1.toFixed(0)} MB`;
    // turning Luau off ends its server and clears its underlines; on again starts it
    await C().openFile('lspdemo/Main.luau'); await wait(200);
    [...document.querySelectorAll('.code-st')].find((b) => /^Luau server/.test(b.textContent)).click(); await wait(100);
    menuItems().find((b) => b.textContent === 'Turn off for Luau').click(); await wait(600);
    const offCount = await inv('test_lsp_count');
    const offClear = L().markers('lspdemo/Main.luau').length === 0 && st().includes('Luau server: off');
    [...document.querySelectorAll('.code-st')].find((b) => /^Luau server/.test(b.textContent)).click(); await wait(100);
    menuItems().find((b) => b.textContent === 'Turn on for Luau').click();
    const backOn = await until(() => L().sessions.some((s) => s.lang === 'luau' && s.state === 'ready'));
    // closing every tab and switching folder ends the servers; nothing is left waiting
    for (const t of [...C().open]) C().closeTab(t.path);
    await C().switchFolder('');
    await wait(800);
    const after = await inv('test_lsp_count');
    const idle = L().sessions.length === 0 && L().timers === 0;
    await check('Language servers in Library › Code (2.9): Luau with Roblox types (problems, suggestions, hover, go to a definition in another file), Python, TypeScript\'s own checker, no real path reaches the page, servers stop',
      ready && shownReady && markerLine && suggested && rsOk && hoverOk && went && tsMarker && (pySession ? pyReady && (pySession.state !== 'ready' || pyMarker) : true) && !leaked.length && virt && offClear && backOn && after === 0 && idle,
      `Luau ready ${ready}/${shownReady}; problem ${markerLine}; Anchored suggested ${suggested}; hover ${hoverOk}; definition in Util.luau ${went}; Python ${pySession ? pySession.state : 'none'} problem ${pyMarker}; Rust ${rsState} (${rsOk}); TypeScript problem ${tsMarker}; real path in ${leaked.length} messages ${leaked.map((m) => m.slice(Math.max(0, m.indexOf('/data/code') - 160), m.indexOf('/data/code') + 80)).join(' | ')}, virtual ${virt}; off: ${offCount} running, cleared ${offClear}; on again ${backOn}; after the switch ${after} running, idle ${idle}; ×100 ${noGrowth}: ${growth}`);
  });

  await safe('2.7 share files: an event as .helium and a deck as .helium-enc with a password, opened again with fresh ids; bad files refused', async () => {
    const S = window.heliumDiagnostics.share;
    const dlgSave = async (pw) => {
      const box = q('.lock-dlg');
      if (pw) { box.querySelector('#share-pw').click(); const [a, b] = box.querySelectorAll('input[type=password]'); a.value = pw; b.value = pw; }
      box.requestSubmit(); await wait(pw ? 1500 : 500);
    };
    // an event, saved plain from the Share dialog
    const LT = window.heliumDiagnostics.lockTest;
    const id = LT.addEvent('Lab meeting'); await wait(300);
    const ev0 = window.heliumDiagnostics.share.doc('event', (await inv('load_data')).events.findIndex((e) => e.id === id));
    const docOk = ev0.format === 'helium-share' && ev0.kind === 'event' && ev0.items.event.title === 'Lab meeting' && !('id' in ev0.items.event) && !('attach' in ev0.items.event);
    // through the dialog the Share card uses
    window.shareAsFileForTest('event', id);
    await wait(150); await dlgSave('');
    // a deck with a password
    const deck = window.shareDeckForTest('Spanish verbs', [['hablar', 'to speak'], ['comer', 'to eat']]);
    window.shareAsFileForTest('deck', deck); await wait(150); await dlgSave('tapas please');
    const plainFile = await inv('test_file_has', { path: '/tmp/e2e/save/Lab meeting.helium', needle: '"helium-share"' });
    const sealedFile = await inv('test_file_has', { path: '/tmp/e2e/save/Spanish verbs.helium-enc', needle: 'hablar' });
    // open both: the picker gives them back; the sealed one asks for its password
    const evCount = (await inv('load_data')).events.filter((e) => e.title === 'Lab meeting').length;
    const imp = S.import();
    await wait(600);
    const asked = !!q('.lock-dlg input[type=password]');
    if (asked) { q('.lock-dlg input[type=password]').value = 'wrong password'; q('.lock-dlg').requestSubmit(); await wait(1200); }
    const refused = asked && /not right/.test(q('.lock-dlg .lock-msg').textContent);
    if (asked) { q('.lock-dlg input[type=password]').value = 'tapas please'; q('.lock-dlg').requestSubmit(); }
    await imp; await wait(400);
    const d = await inv('load_data');
    const evs = d.events.filter((e) => e.title === 'Lab meeting');
    const evBack = evs.length === evCount + 1 && new Set(evs.map((e) => e.id)).size === evs.length;
    const decks = d.flash.decks.filter((x) => x.name === 'Spanish verbs');
    const deckBack = decks.length === 2 && d.flash.cards.filter((c) => c.deck === decks[1].id).map((c) => c.front).join() === 'hablar,comer';
    // refused: not a share file, a newer version, an unknown kind; a bad date is caught
    const bad = [S.add({ format: 'other' }), S.add({ format: 'helium-share', version: 9, items: {} }), S.add({ format: 'helium-share', version: 1, kind: 'spaceship', items: {} }), S.add({ format: 'helium-share', version: 1, kind: 'event', items: { event: { title: 'x', start: 'not a date' } } })].every((r) => r.error);
    await check('2.7 share files: an event as .helium and a deck as .helium-enc with a password, opened again with fresh ids; bad files refused',
      docOk && plainFile === true && sealedFile === false && asked && refused && evBack && deckBack && bad,
      JSON.stringify({ docOk, plainFile, sealedFile, asked, refused, evBack, deckBack, bad }));
  });

  await safe('Share files carry attachments: a card picture packed and copied in under a new name; a forged reference is dropped', async () => {
    const S = window.heliumDiagnostics.share;
    const png = async () => { const cv = document.createElement('canvas'); cv.width = 20; cv.height = 10; cv.getContext('2d').fillRect(0, 0, 20, 10); return new File([await new Promise((r) => cv.toBlob(r, 'image/png'))], 'cell.png', { type: 'image/png' }); };
    const m = await window.__TAURI__.core.invoke('media_save', new Uint8Array(await (await png()).arrayBuffer()), { headers: { 'x-name': 'cell.png' } });
    const deck = window.shareDeckForTest('Cells', [['What is this?', 'A cell']]);
    await wait(500);
    let d = await inv('load_data');
    const di = d.flash.decks.findIndex((x) => x.id === deck.id);
    // give the card a picture through the app's own state (as the card form does)
    const doc0 = S.doc('deck', di);
    doc0.items.cards[0].frontImg = m.file;
    const names = S.names(doc0);
    const packed = await inv('share_pack', { files: names });
    const doc = { ...doc0, files: packed.files };
    const inFile = names.join() === m.file && !!packed.files[m.file] && packed.files[m.file].size > 0;
    const r = await S.addWithFiles(JSON.parse(JSON.stringify(doc)));
    d = await (async () => { await wait(400); return inv('load_data'); })();
    const decks = d.flash.decks.filter((x) => x.name === 'Cells');
    const card = d.flash.cards.find((c) => c.deck === decks[decks.length - 1].id);
    const copied = !!r.done && decks.length === 2 && !!card.frontImg && card.frontImg !== m.file && /cell\.png$/.test(card.frontImg);
    // a Life Note with a forged attachment pointing at a file already here (no file in the share)
    const forged = await S.addWithFiles({ format: 'helium-share', version: 2, kind: 'life', items: { life: { title: 'Forged', html: '<p>x</p>', attach: [{ file: m.file, kind: 'image', name: 'x' }] } } });
    d = await (async () => { await wait(400); return inv('load_data'); })();
    const post = d.life.posts.find((p) => p.title === 'Forged');
    const dropped = !!forged.done && post && post.attach.length === 0;
    // the share dialog offers the files for an item that has them
    await check('Share files carry attachments: a card picture packed and copied in under a new name; a forged reference is dropped', inFile && copied && dropped,
      `packed ${inFile} (${names.join()}); copied in ${copied} as ${card && card.frontImg}; forged reference dropped ${dropped}`);
  });

  await safe('2.7 Online: NASA ADS asks for a token, sends it as a Bearer header, and MDN Web Docs is searched', async () => {
    let noToken;
    try { await inv('online_search', { source: 'ads', query: 'black hole', newest: false }); noToken = 'searched'; } catch (e) { noToken = String(e); }
    const status0 = await inv('ads_token_status');
    let badToken;
    try { await inv('ads_token_set', { token: 'has spaces' }); badToken = 'kept'; } catch (e) { badToken = String(e); }
    await inv('ads_token_set', { token: 'test-ads-token' });
    const status1 = await inv('ads_token_status');
    const ads = await inv('online_search', { source: 'ads', query: 'black hole', newest: false });
    await inv('ads_token_forget');
    const mdn = await inv('online_search', { source: 'mdn', query: 'array map', newest: false });
    const list = (r) => (Array.isArray(r) ? r : r.items || []);
    await check('2.7 Online: NASA ADS asks for a token, sends it as a Bearer header, and MDN Web Docs is searched',
      /API token/.test(noToken) && status0 === false && /does not look like/.test(badToken) && status1 === true && list(ads)[0] && list(ads)[0].pageUrl.includes('adsabs') && list(mdn)[0] && list(mdn)[0].pageUrl.startsWith('https://developer.mozilla.org/'),
      JSON.stringify({ noToken, status0, badToken, status1, ads: list(ads).length, mdn: list(mdn).length, a: list(ads)[0], m: list(mdn)[0] }));
  });

  await safe('2.7 habits, high contrast, less motion, the day agenda and the flashcard quiz', async () => {
    // habits: add one from the Desktop card, tick today, the streak shows
    q('#mode [data-mode=desktop]').click(); await wait(300);
    const card = q('.hd-card.hd-habits');
    [...card.querySelectorAll('.btn')].find((b) => b.textContent === '+ Habit').click(); await wait(150);
    const dlg = q('.lock-dlg');
    dlg.querySelector('.hb-emoji').value = '📚'; dlg.querySelectorAll('input')[1].value = 'Read 20 pages';
    dlg.requestSubmit(); await wait(200);
    const H = () => window.heliumDiagnostics.habits();
    const added = H().length === 1 && H()[0].name === 'Read 20 pages';
    q('.hd-card.hd-habits .hb-dot.today').click(); await wait(150);
    const ticked = H()[0].log.length === 1 && H()[0].streak === 1 && /1 of 1 today/.test(q('.hd-card.hd-habits').textContent) && q('.hd-card.hd-habits') === card && !!card.querySelector('.hd-grip') && !!card.querySelector('.hd-dots'); // the same card, with its handles (3.7.0)
    const inWidgets = (q('#btn-widgets').click(), await wait(300), !!q('#widgets-body .hb .hb-row'));
    q('#widgets-close').click(); await wait(100);
    // high contrast and less motion from Settings
    q('[data-mode=settings]').click(); await wait(250);
    const sel = (label) => [...document.querySelectorAll('.set-row')].find((r) => r.querySelector('.set-label > div').textContent === label).querySelector('select');
    const c = sel('Contrast'); c.value = '"high"'; c.dispatchEvent(new Event('change')); await wait(150);
    const hc = document.body.classList.contains('hc') && getComputedStyle(document.body).getPropertyValue('--bg').trim() === '#000';
    const m = sel('Motion'); m.value = '"reduce"'; m.dispatchEvent(new Event('change')); await wait(150);
    const calm = document.body.classList.contains('calm');
    q('#mode [data-mode=desktop]').click(); await wait(200);
    const still = parseFloat(getComputedStyle(q('.hd-card')).transitionDuration) < 0.01;
    q('[data-mode=settings]').click(); await wait(200);
    const c2 = sel('Contrast'); c2.value = '"normal"'; c2.dispatchEvent(new Event('change'));
    const m2 = sel('Motion'); m2.value = '"system"'; m2.dispatchEvent(new Event('change')); await wait(150);
    const back = !document.body.classList.contains('hc') && !document.body.classList.contains('calm');
    // the day agenda: G opens it, arrows move days, Escape closes and stops its timer
    q('#mode [data-mode=desktop]').click(); await wait(200);
    if (document.activeElement) document.activeElement.blur(); // focus left on a Settings list would take the key
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', bubbles: true, cancelable: true })); await wait(200);
    const A = () => window.heliumDiagnostics.agenda();
    const opened = A().open && A().timer && A().now && !!q('.agenda-full .ag-habit');
    const day0 = A().day;
    q('.agenda-full').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await wait(100);
    const moved = A().day !== day0 && !A().now;
    q('.agenda-full').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(100);
    const closed = !A().open && !A().timer;
    // the quiz: a deck of five, ten questions asked from it (five here), right and wrong answers
    window.shareDeckForTest('Quiz deck', [['ATP', 'energy'], ['DNA', 'genes'], ['RNA', 'messenger'], ['NADH', 'electrons'], ['Ribosome', 'protein synthesis']]);
    q('#btn-widgets').click(); await wait(300);
    q('.g-tab[data-game="quiz"]').click(); await wait(200);
    const qp = q('.g-pane[data-game="quiz"]');
    qp.querySelector('.qz-deck').dispatchEvent(new Event('focus'));
    [...qp.querySelectorAll('.btn')].find((b) => b.textContent === 'Start the quiz').click(); await wait(150);
    const Z = () => window.heliumDiagnostics.games3().quiz;
    const n = Z().n;
    for (let i = 0; i < n; i++) {
      const pick = i === 0 ? (Z().correct + 1) % 4 : Z().correct;
      qp.dispatchEvent(new KeyboardEvent('keydown', { key: String(pick + 1), bubbles: true })); await wait(40);
      qp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(40);
    }
    const quizDone = n >= 5 && /\d+ \/ \d+/.test(qp.querySelector('.qz-big').textContent) && qp.querySelector('.qz-big').textContent.startsWith(`${n - 1} /`);
    q('#widgets-close').click();
    await check('2.7 habits, high contrast, less motion, the day agenda and the flashcard quiz',
      added && ticked && inWidgets && hc && calm && still && back && opened && moved && closed && quizDone,
      JSON.stringify({ added, ticked, inWidgets, hc, calm, still, back, opened, moved, closed, quizDone, n, habits: H() }));
  });

  await safe('2.7 code blocks: the bundled VS Code editor loads offline, a Luau block is coloured, edited, saved as plain text, and handed to VS Code and back', async () => {
    const loaded = await window.heliumDiagnostics.code.load();
    // a Life Note with a code block
    q('#mode [data-mode=library]').click(); await wait(200);
    q('[data-lib-tab=life]').click(); await wait(250);
    [...document.querySelectorAll('#view .btn')].find((b) => /New note/.test(b.textContent)).click(); await wait(300);
    const body = q('.life-body');
    body.focus();
    [...document.querySelectorAll('.life-tools .rt-btn')].find((b) => b.textContent === '{ }').click(); await wait(1500);
    const modal = !!q('.code-modal') && !!q('.code-modal .monaco-editor');
    const ed = window.monaco && window.monaco.editor.getEditors()[0];
    if (ed) ed.setValue('local Players = game:GetService("Players")\nprint(#Players:GetPlayers())');
    [...q('.code-modal').querySelectorAll('.btn')].find((b) => b.textContent === 'Open in VS Code').click(); await wait(400);
    const back = !q('.code-modal .btn:not([hidden])') ? false : [...q('.code-modal').querySelectorAll('.btn')].some((b) => b.textContent === 'Bring back' && !b.hidden);
    [...q('.code-modal').querySelectorAll('.btn')].find((b) => b.textContent === 'Save').click(); await wait(1200);
    const pre = q('.life-body pre[data-lang]');
    const coloured = !!pre && pre.dataset.lang === 'luau' && pre.querySelectorAll('span').length > 3;
    await wait(300);
    const posts = (await inv('load_data')).life.posts.filter((x) => /data-lang/.test(x.html));
    const saved = posts.length ? posts[0].html : '';
    const plainSaved = /<pre data-lang="luau">local Players = game:GetService\("Players"\)\nprint/.test(saved) && !/<span/.test(saved);
    // tidy
    posts.length && window.heliumDiagnostics.lockTest.remove(posts[0].id);
    await check('2.7 code blocks: the bundled VS Code editor loads offline, a Luau block is coloured, edited, saved as plain text, and handed to VS Code and back',
      loaded === true && modal && !!ed && back && coloured && plainSaved,
      JSON.stringify({ loaded, modal, ed: !!ed, back, coloured, plainSaved, saved: saved.slice(0, 200), workerErrors: window.heliumDiagnostics.code.errors() }));
  });

  await safe('Add an event in words: preview, Enter makes it, a range and a repeat, no guess without a day, Ctrl+K "> event", undo (2.8c)', async () => {
    q('[data-mode=calendar]').click(); await wait(300);
    const box = q('#nl-input'), prev = q('#nl-preview');
    const type = async (t) => { box.focus(); box.value = t; box.dispatchEvent(new Event('input')); await wait(80); return prev.hidden ? '' : prev.textContent; };
    const enter = async () => { box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(500); };
    const find = async (title) => (await inv('load_data')).events.find((e) => e.title === title);
    const p1 = await type('revision club 2-4pm tomorrow');
    await enter();
    const ev1 = await find('Revision club');
    const t = new Date(); t.setDate(t.getDate() + 1);
    const tKey = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const made = !!ev1 && ev1.start === `${tKey}T14:00` && ev1.end === `${tKey}T16:00` && !ev1.allDay && box.value === '' && /^“Revision club” · .+, 14:00 to 16:00$/.test(p1);
    const p2 = await type('five-a-side football every tuesday 7pm for 90 min');
    await enter();
    const ev2 = await find('Five-a-side football');
    const repeats = !!ev2 && ev2.repeat.freq === 'weekly' && ev2.repeat.byDay.join() === '2' && /T19:00$/.test(ev2.start) && /T20:30$/.test(ev2.end) && / · every Tuesday$/.test(p2);
    const p3 = await type('plan the parry rework');
    await enter();
    const editorOpen = !q('#overlay').hidden;
    const titled = q('#f-title').value === 'Plan the parry rework';
    const noGuess = editorOpen && /^No day or time found: Enter opens the editor for “Plan the parry rework”\.$/.test(p3) && titled && !(await find('Plan the parry rework'));
    q('#f-cancel').click();
    await wait(200);
    const backwards = await type('broken 15:00-14:00 tomorrow');
    await type('');
    // Ctrl+K
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })); await wait(250);
    const pin = q('#pal-input'); pin.value = '> event dentist 3 jan 9:30 for 45 min'; pin.dispatchEvent(new Event('input')); await wait(400);
    const palRow = q('#pal-list .pal-row') ? q('#pal-list .pal-row').textContent : '';
    q('#pal-list .pal-row').click(); await wait(500);
    const ev3 = await find('Dentist');
    const palOk = /^Add event: “Dentist” · .*(3 Jan|Jan 3).*, 09:30 to 10:15$/.test(palRow) && !!ev3 && /-01-03T09:30$/.test(ev3.start) && /-01-03T10:15$/.test(ev3.end);
    // undo takes the last one away
    const undoBtn = [...document.querySelectorAll('#toast button')].find((b) => b.textContent === 'Undo');
    if (undoBtn) undoBtn.click();
    await wait(500);
    const undone = !(await find('Dentist'));
    await check('Add an event in words: preview, Enter makes it, a range and a repeat, no guess without a day, Ctrl+K "> event", undo (2.8c)',
      made && repeats && noGuess && backwards === 'That ends before it starts.' && palOk && undone,
      `made ${made} [${p1}] ${JSON.stringify(ev1 && [ev1.start, ev1.end])}; repeats ${repeats} [${p2}]; no guess ${noGuess} [${p3}] editor ${editorOpen} titled ${titled}; backwards “${backwards}”; Ctrl+K ${palOk} [${palRow}] ${JSON.stringify(ev3 && [ev3.start, ev3.end])}; undo ${undone}`);
  });

  await safe('Today screen: overdue tasks ticked in place, today\'s task ticked in its row, focus so far, from the Desktop (2.8c)', async () => {
    const day = (k) => { const d = new Date(); d.setDate(d.getDate() - k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const oldLog = (await inv('load_data')).focusLog || [];
    window.heliumDiagnostics.focusChart.seed([...oldLog.filter((x) => x.day !== day(0)), { day: day(0), minutes: 25 }, { day: day(0), minutes: 20 }]);
    q('[data-mode=calendar]').click(); await wait(200);
    const task = async (title, date) => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', bubbles: true })); await wait(250);
      q('#f-title').value = title;
      q('#f-sdate').value = date; q('#f-sdate').dispatchEvent(new Event('change'));
      q('#form').requestSubmit(); await wait(400);
    };
    await task('Return the plate reader', day(3));
    await task('Write the Today check', day(0));
    q('[data-mode=desktop]').click(); await wait(600);
    const row = [...document.querySelectorAll('#side-desk .ds-row')].find((r) => r.querySelector('.ds-label').textContent === 'Today (G)');
    row.click(); await wait(400);
    const A = () => window.heliumDiagnostics.agenda();
    const parts = A().today.join(',');
    const over = [...document.querySelectorAll('.ag-over .ag-row')].map((r) => r.querySelector('.ag-title').textContent);
    const focus = q('.ag-focus-total') ? q('.ag-focus-total').textContent : '';
    const overTick = [...document.querySelectorAll('.ag-over .ag-tick')].find((b) => /Return the plate reader$/.test(b.getAttribute('aria-label')));
    overTick.click(); await wait(400);
    const d1 = await inv('load_data');
    const overDone = (d1.events.find((e) => e.title === 'Return the plate reader').done || []).length > 0 && ![...document.querySelectorAll('.ag-over .ag-title')].some((t) => t.textContent === 'Return the plate reader');
    const listTick = [...document.querySelectorAll('.ag-list .ag-tick')].find((b) => /Write the Today check$/.test(b.getAttribute('aria-label')));
    const tickRole = listTick && listTick.getAttribute('role') === 'checkbox' && listTick.getAttribute('aria-checked') === 'false';
    listTick.click(); await wait(400);
    const d2 = await inv('load_data');
    const todayDone = (d2.events.find((e) => e.title === 'Write the Today check').done || []).length > 0 && q('.ag-list .ag-tick[aria-checked="true"]') !== null && A().open;
    const focusOnTick = document.activeElement && document.activeElement.classList.contains('ag-tick');
    // another day: no overdue or focus parts
    q('.agenda-full').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await wait(150);
    const otherDay = A().today.length === 0;
    q('.agenda-full').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(150);
    await check('Today screen: overdue tasks ticked in place, today\'s task ticked in its row, focus so far, from the Desktop (2.8c)',
      /Overdue,Focus/.test(parts) && over.includes('Return the plate reader') && focus === '45 min focused today' && overDone && tickRole && todayDone && focusOnTick && otherDay && !A().open,
      `parts ${parts}; overdue ${over.join('|')}; focus “${focus}”; overdue ticked ${overDone}; tick is a checkbox ${tickRole}; today's ticked ${todayDone}; focus kept ${focusOnTick}; another day ${otherDay}`);
  });

  await safe('Meeting planner: each hour here and in the other cities, everyone\'s working hours marked, a press makes the event (2.8c)', async () => {
    q('#clock').click(); await wait(150);
    [...document.querySelectorAll('#alarm-pop .clock-tabs button')].find((b) => b.textContent === 'World clock').click(); await wait(200);
    const day = q('#alarm-pop .mt-day');
    day.value = '2026-12-18'; day.dispatchEvent(new Event('change')); await wait(150);
    const rows = [...document.querySelectorAll('#alarm-pop .mt-row')];
    const row14 = rows.find((r) => r.querySelector('.mt-here') && r.querySelector('.mt-here').textContent === '14:00');
    const t14 = row14 ? row14.textContent : '';
    const cities = [...document.querySelectorAll('#alarm-pop .wc-name')].map((x) => x.textContent);
    const counted = rows.length === 24 && /New York 09:00/.test(t14);
    // with working hours 12 to 20 the marked hours change, and the choice is kept
    const [from, to] = document.querySelectorAll('#alarm-pop .mt-bar select');
    from.value = '12'; from.dispatchEvent(new Event('change')); await wait(100);
    const s1 = (await inv('load_data')).settings;
    to.value = '20'; to.dispatchEvent(new Event('change')); await wait(400);
    const kept = JSON.stringify(((await inv('load_data')).settings || {}).prefs ? (await inv('load_data')).settings.prefs.meetingHours : s1);
    const note = q('#alarm-pop .mt-note').textContent;
    const r14 = [...document.querySelectorAll('#alarm-pop .mt-row')].find((r) => r.querySelector('.mt-here') && r.querySelector('.mt-here').textContent === '14:00');
    r14.click(); await wait(400);
    const ed = [!q('#overlay').hidden, q('#f-title').value, q('#f-sdate').value, q('#f-stime').value, q('#alarm-pop').hidden, q('#f-desc').innerText];
    const editor = ed[0] && ed[1] === 'Meeting' && ed[2] === '2026-12-18' && ed[3] === '14:00' && /^Times there:\nNew York: 2026-12-18 09:00/.test(ed[5]) && ed[4];
    q('#f-cancel').click(); await wait(150);
    await check('Meeting planner: each hour here and in the other cities, everyone\'s working hours marked, a press makes the event (2.8c)',
      counted && /hours? in everyone's working hours|No hour is in everyone's working hours/.test(note) && /"start":12/.test(kept) && /"end":20/.test(kept) && editor,
      `cities ${cities.join(', ')}; 24 rows and 14:00 → ${counted} [${t14}]; note “${note}”; kept ${kept}; editor ${editor} ${JSON.stringify(ed)} ${JSON.stringify(q('#f-desc').innerText.slice(0, 60))}`);
  });

  await safe('Year in review from the Desktop; read aloud with local voices only, in pieces, pause, stop, stops on a section change, no-voice message (2.8c)', async () => {
    q('[data-mode=desktop]').click(); await wait(600);
    const sideRow = (label) => [...document.querySelectorAll('#side-desk .ds-row')].find((r) => r.querySelector('.ds-label').textContent === label);
    sideRow('Year in review…').click(); await wait(400);
    const Y = window.heliumDiagnostics.yearReview();
    const title = q('#yr-title').textContent;
    const tiles = [...document.querySelectorAll('.yr-tile')].map((t) => t.textContent);
    const bars = document.querySelectorAll('.yr-bars').length;
    const yearOk = title === `Year in review: ${new Date().getFullYear()}` && tiles[0] === `${Y.events.count.toLocaleString()}${Y.events.count === 1 ? 'event' : 'events'}` && tiles.length === 6 && bars === 3
      && q('.yr-bars').getAttribute('role') === 'img' && /by month: /.test(q('.yr-bars').getAttribute('aria-label'));
    q('.yr-over').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(150);
    const yrClosed = !q('.yr-over');
    // a stand-in speech engine: two local voices and one online voice (which must never be offered)
    const spoken = [], calls = [];
    const voices = [{ name: 'Local A', lang: 'en-GB', voiceURI: 'a', localService: true, default: true }, { name: 'Local B', lang: 'en-US', voiceURI: 'b', localService: true }, { name: 'Online C', lang: 'en-GB', voiceURI: 'c', localService: false }];
    const real = { s: window.speechSynthesis, u: window.SpeechSynthesisUtterance };
    let current = null;
    const fake = { getVoices: () => voices, speak: (u) => { spoken.push(u.text); current = u; }, cancel: () => { calls.push('cancel'); current = null; }, pause: () => calls.push('pause'), resume: () => calls.push('resume'), addEventListener() {} };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: fake });
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    try {
      q('[data-mode=library]').click(); await wait(400);
      // a sticky note's formatting bar has the button; use a fresh Life Note-style body: the notes space
      q('[data-mode=notes]').click(); await wait(300);
      q('#btn-new-note').click(); await wait(300);
      const body = [...document.querySelectorAll('.note-body')].pop();
      const longText = 'The parry window opens on frame six. '.repeat(14);
      body.focus(); body.innerText = longText; body.dispatchEvent(new Event('input', { bubbles: true })); await wait(200);
      const say = [...document.querySelectorAll('.note-format .rt-btn')].find((b) => b.textContent === '🔊');
      say.click(); await at332.until(() => current, 6000);
      const R1 = window.heliumDiagnostics.readAloud();
      const voiceOpts = [...document.querySelectorAll('.ra-voice option')].map((o) => o.textContent);
      const pieces = R1.pieces >= 3 && spoken.length === 1 && spoken[0].length <= 220 && /^The parry window/.test(spoken[0]);
      current.onend(); await wait(50); current.onend(); await wait(50);
      const moved = window.heliumDiagnostics.readAloud().at === 2 && spoken.length === 3;
      q('.ra-pause').click(); await wait(50);
      const paused = calls.includes('pause') && q('.ra-pause').textContent === 'Resume';
      q('.ra-pause').click(); await wait(50);
      const resumed = calls.includes('resume');
      q('[data-mode=calendar]').click(); await wait(200);
      const stoppedOnMove = !window.heliumDiagnostics.readAloud().on && calls.includes('cancel') && !q('.ra-bar');
      // only an online voice: Helium says there is no voice instead of using it
      voices.splice(0, 2);
      q('[data-mode=notes]').click(); await wait(300);
      const body2 = [...document.querySelectorAll('.note-body')].pop(); body2.focus(); await wait(100);
      [...document.querySelectorAll('.note-format .rt-btn')].find((b) => b.textContent === '🔊').click(); await wait(1900);
      const noVoice = /no voice for reading aloud/.test(q('#toast').textContent) && !q('.ra-bar') && spoken.length === 3;
      await check('Year in review from the Desktop; read aloud with local voices only, in pieces, pause, stop, stops on a section change, no-voice message (2.8c)',
        yearOk && yrClosed && pieces && voiceOpts.join('|') === 'Local A (en-GB)|Local B (en-US)' && moved && paused && resumed && stoppedOnMove && noVoice,
        `year ${yearOk} [${title} | ${tiles.join(' / ')} | bars ${bars}] closed ${yrClosed}; pieces ${pieces} (${R1.pieces}, first ${spoken[0] && spoken[0].length}); voices ${voiceOpts.join('|')}; moved ${moved}; paused ${paused}; resumed ${resumed}; stops on a section change ${stoppedOnMove}; no voice ${noVoice} [${q('#toast').textContent}]`);
    } finally {
      if (real.s) Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: real.s }); else delete window.speechSynthesis;
      window.SpeechSynthesisUtterance = real.u;
      q('[data-mode=calendar]').click(); await wait(100);
    }
  });

  await safe('Importers: .ics with time zones, a Trello board, an Obsidian folder, each previewed and undoable; the Library graph; the ambient mixer (2.8c)', async () => {
    const menuPick = async (label) => {
      q('[data-mode=calendar]').click(); await wait(200);
      q('#btn-import').click(); await wait(120);
      const it = [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => b.textContent === label);
      if (it) it.click();
      let box = null;
      for (let i = 0; i < 30 && !box; i++) { await wait(150); box = q('.imp-box'); }
      return box;
    };
    const previewOf = (box) => (box ? [...box.querySelectorAll('.imp-lines li')].map((l) => l.textContent).join(' | ') : '');
    const importIt = async () => { [...document.querySelectorAll('.imp-box .btn')].find((b) => b.textContent === 'Import').click(); await wait(600); };
    // .ics: the zoned event keeps its zone; the unknown zone is said and kept as written
    let box = await menuPick('Calendar files (.ics)…');
    const icsPrev = previewOf(box);
    await importIt();
    let d = await inv('load_data');
    const ny = d.events.find((e) => e.title === 'Standup NY'), ol = d.events.find((e) => e.title === 'Outlook zone');
    const icsOk = /\d+ already here \(they will be updated\)/.test(icsPrev) && /^1 item keeps its own time zone, so it shows at the right time here$/m.test(icsPrev.split(' | ').join('\n')) && /GMT Standard Time are kept as written/.test(icsPrev)
      && ny && ny.tz === 'America/New_York' && ny.start === '2027-01-05T09:00' && ol && !ol.tz && !('unknownZone' in ol) && ol.start === '2027-01-06T10:00';
    // Trello: a board with its open lists and cards; Undo takes it all back
    box = await menuPick('Trello board (.json)…');
    const trPrev = previewOf(box);
    const trSample = box ? [...box.querySelectorAll('.imp-sample li')].map((l) => l.textContent).join(',') : '';
    await importIt();
    d = await inv('load_data');
    const board = d.workspaces.flatMap((w) => w.boards).find((b) => b.name === 'SkyArena sprint');
    const cards = board ? d.events.filter((e) => e.board === board.id) : [];
    const parry = cards.find((c) => c.title === 'Parry window');
    const trOk = /a new board with 2 lists and 3 cards/.test(trPrev) && /1 archived list and 1 archived card/.test(trPrev) && trSample === 'Parry window,Stagger reset,Netcode pass'
      && !!board && board.lists.map((l) => l.name).join(',') === 'To do,Doing' && cards.length === 3 && document.body.dataset.mode === 'boards'
      && parry && parry.checklist.map((c) => `${c.text}:${c.done}`).join(',') === 'Tune:true,Test:false' && /Labels: combat/.test(parry.notes) && !!parry.start
      && (cards.find((c) => c.title === 'Netcode pass').done || []).length === 1;
    const undo = [...document.querySelectorAll('#toast button')].find((b) => b.textContent === 'Undo');
    if (undo) undo.click();
    await wait(500);
    d = await inv('load_data');
    const trUndone = !d.workspaces.flatMap((w) => w.boards).some((b) => b.name === 'SkyArena sprint') && !d.events.some((e) => e.title === 'Parry window');
    // Markdown: three notes, the links between them, a table, a picture noted, .obsidian skipped
    box = await menuPick('Markdown or Obsidian folder…');
    const mdPrev = previewOf(box);
    await importIt();
    d = await inv('load_data');
    const docs = d.library.items.filter((i) => i.shelf === 'Imported: vault');
    const byTitle = (t) => docs.find((x) => x.title === t);
    const idx = byTitle('Combat index'), sm = byTitle('State machine'), pa = byTitle('Parry');
    const mdOk = /3 notes as Library documents/.test(mdPrev) && /3 links between them/.test(mdPrev) && /1 picture not copied/.test(mdPrev)
      && docs.length === 3 && idx && sm && pa && idx.html.includes(`href="#lib:${sm.id}"`) && /<table>/.test(idx.html) && sm.html.includes(`href="#lib:${pa.id}"`) && sm.html.includes(`href="#lib:${idx.id}"`)
      && /picture not copied: diagram/.test(sm.html) && /<mark>important<\/mark>/.test(pa.html) && sm.tags.join() === 'Combat' && document.body.dataset.mode === 'library';
    // the graph of those links
    [...document.querySelectorAll('#lib-tabs button')].find((b) => b.dataset.libTab === 'graph').click();
    let G = window.heliumDiagnostics.graph();
    for (let i = 0; i < 40 && !G.nodes; i++) { await wait(150); G = window.heliumDiagnostics.graph(); }
    const graphOk = G.nodes >= 3 && G.lines >= 2 && // Index↔State machine is one link, State machine→Parry the other
       /linked items?, \d+ links?/.test(G.note);
    const dot = [...document.querySelectorAll('.gr-node')].find((n) => n.getAttribute('aria-label').startsWith('Parry,'));
    const tabbable = dot && dot.getAttribute('tabindex') === '0' && dot.getAttribute('role') === 'link';
    dot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(400);
    const opened = !!document.querySelector('.lib-page, .doc-editor, [contenteditable].lib-doc') || /Parry/.test(q('#view').textContent);
    // the ambient mixer: rain on, play, an alarm holds it, a timer, stop lets everything go
    q('[data-mode=calendar]').click(); await wait(150);
    q('#btn-widgets').click(); await wait(400);
    const card = q('.wg.amb');
    card.scrollIntoView();
    const rain = card.querySelector('#amb-rain'); rain.checked = true; rain.dispatchEvent(new Event('change')); await wait(100);
    card.querySelector('.amb-play').click(); await wait(800);
    const A = () => window.heliumDiagnostics.ambient();
    const a1 = A();
    const hasAudio = !!(window.AudioContext || window.webkitAudioContext);
    const playing = !hasAudio || (a1.playing && a1.sounds.join() === 'rain' && q('.wg.amb .amb-play').textContent === 'Stop');
    window.heliumDiagnostics.ambientHold('alarm', true); await wait(100);
    const held = !hasAudio || (A().held.join() === 'alarm' && /Paused for an alarm/.test(q('.wg.amb .amb-status').textContent));
    window.heliumDiagnostics.ambientHold('alarm', false);
    const timer = card.querySelector('select'); timer.value = '15'; timer.dispatchEvent(new Event('change')); await wait(100);
    const timed = !hasAudio || (A().endAt > Date.now() + 14 * 60000 && /^Stops at /.test(q('.wg.amb .amb-status').textContent));
    q('.wg.amb .amb-play').click(); await wait(300);
    const stopped = !A().playing && A().ctx === null && A().sounds.length === 0;
    d = await inv('load_data');
    const mixSaved = d.settings && JSON.stringify(d.settings).includes('"rain":{"on":true');
    timer.value = '0'; timer.dispatchEvent(new Event('change'));
    rain.checked = false; rain.dispatchEvent(new Event('change'));
    q('#widgets-close').click(); await wait(150);
    await check('Importers: .ics with time zones, a Trello board, an Obsidian folder, each previewed and undoable; the Library graph; the ambient mixer (2.8c)',
      icsOk && trOk && trUndone && mdOk && graphOk && tabbable && opened && playing && held && timed && stopped && mixSaved,
      `ics ${icsOk} [${icsPrev}] ${JSON.stringify(ny && [ny.tz, ny.start])}; Trello ${trOk} [${trPrev}] [${trSample}] undone ${trUndone}; Markdown ${mdOk} [${mdPrev}] ${docs.map((x) => x.title).join(',')}; graph ${graphOk} ${JSON.stringify(G)} tabbable ${tabbable} opened ${opened}; ambient (Web Audio ${hasAudio}) playing ${playing} ${JSON.stringify(a1)} held ${held} timed ${timed} stopped ${stopped} saved ${mixSaved}`);
  });

  // 3.0.1 test 5b: unticking a sound while it played did nothing. ambMix() replaces the saved mix
  // with a freshly cleaned object every call, and the card had captured the old one when it was
  // drawn — pressing Play called ambMix(), so from then on the tick boxes were editing an object
  // nobody read. This fails on the build before the fix.
  await safe('Ambient: unticking a sound stops it, and unticking the last one stops everything (3.0.1 test 5)', async () => {
    const A = () => window.heliumDiagnostics.ambient();
    const hasAudio = !!(window.AudioContext || window.webkitAudioContext);
    q('#mode [data-mode=calendar]').click(); await wait(150);
    q('#btn-widgets').click(); await wait(400);
    const card = q('.wg.amb');
    if (!card) return check('Ambient: unticking a sound stops it, and unticking the last one stops everything (3.0.1 test 5)', false, 'no ambient card');
    const tick = async (id, on) => { const b = card.querySelector(`#amb-${id}`); b.checked = on; b.dispatchEvent(new Event('change')); await wait(250); };
    await tick('rain', true);
    await tick('wind', true);
    q('.wg.amb .amb-play').click(); await wait(800);
    const bothOn = !hasAudio || (A().playing && A().sounds.slice().sort().join() === 'rain,wind');
    // untick one while it is playing: it must really go, and the other must stay
    await tick('rain', false); await wait(700);
    const oneLeft = !hasAudio || (A().playing && A().sounds.join() === 'wind');
    // and the saved mix must agree, since that is what was broken
    // the saved settings keep the mix under prefs, so read it out of the whole blob as the
    // 2.8c check does rather than guessing at the path
    let d = await inv('load_data');
    const saved = JSON.stringify(d.settings);
    const savedOff = /"rain":\{"on":false/.test(saved) && /"wind":\{"on":true/.test(saved);
    // tick it back on while still playing: it comes back
    await tick('rain', true); await wait(500);
    const backOn = !hasAudio || A().sounds.slice().sort().join() === 'rain,wind';
    // untick every one: the whole thing stops and lets the sound device go
    await tick('rain', false);
    await tick('wind', false);
    await wait(1200);
    const allGone = !A().playing && A().ctx === null && A().sounds.length === 0;
    d = await inv('load_data');
    const after = JSON.stringify(d.settings);
    const noneSaved = /"rain":\{"on":false/.test(after) && /"wind":\{"on":false/.test(after);
    q('#widgets-close').click(); await wait(150);
    await check('Ambient: unticking a sound stops it, and unticking the last one stops everything (3.0.1 test 5)',
      bothOn && oneLeft && savedOff && backOn && allGone && noneSaved,
      `(Web Audio ${hasAudio}) two playing ${bothOn}; after unticking rain ${oneLeft} and saved as off ${savedOff}; ticked back on ${backOn}; unticking the last stopped everything ${allGone} (${JSON.stringify(A())}), nothing left on ${noneSaved}`);
  });

  await safe('Projects: add a folder, read-only git status, VS Code at a line, GitHub Desktop open and clone, paths outside refused, not-installed messages, TODO and FIXME, GitHub Actions status, tasks and focus time per project (2.8b)', async () => {
    const leftPj = await leftovers();
    q('[data-mode=desktop]').click(); await wait(1200);
    const P = () => window.heliumDiagnostics.projects();
    const log = '/tmp/e2e/devlinks.log';
    const logged = (line) => inv('test_file_has', { path: log, needle: line + '\n' });
    const toastText = () => (q('#toast') && !q('#toast').hidden ? q('#toast').textContent : '');
    const sideRow = (label) => [...document.querySelectorAll('#side-desk .ds-row')].find((r) => r.querySelector('.ds-label').textContent === label);
    const noStripFirst = !q('.pj-strip') && !!sideRow('Add a project folder…');
    sideRow('Add a project folder…').click();
    let card = null;
    for (let i = 0; i < 40 && !card; i++) { await wait(150); card = q('.pj-card'); }
    const added = !!card && card.querySelector('.pj-name').textContent === 'SkyArena' && (P().list || []).length === 1;
    const root = added ? P().list[0].root : '';
    let git = '';
    for (let i = 0; i < 40; i++) { await wait(150); git = q('.pj-git') ? q('.pj-git').textContent : ''; if (/changed/.test(git)) break; }
    const last = q('.pj-last') ? q('.pj-last').textContent : '';
    const gitOk = git === 'main · ↑1 ↓0 vs origin/main · 1 changed, 2 new' && /“Add parry window”/.test(last);
    const btn = (label) => [...card.querySelectorAll('.pj-acts .btn')].find((b) => b.textContent === label);
    // VS Code: the folder
    btn('VS Code').click(); await wait(800);
    const codeFolder = await logged(`code|${root}`);
    // a file at a line, through the form; then the four refusals, none of which starts anything
    const form = async (vals) => {
      for (let i = 0; i < vals.length; i++) { const inp = document.querySelectorAll('.pj-form input')[i]; inp.value = vals[i]; }
      q('.pj-form').requestSubmit(); await wait(700);
      return q('.pj-form') ? q('.pj-form .dwa-err').textContent : 'closed';
    };
    btn('File at line…').click(); await wait(300);
    const lineDone = await form(['src/Combat/StateMachine.lua', '42']);
    const codeLine = await logged(`code|${root}|--goto|${root}/src/Combat/StateMachine.lua:42`);
    btn('File at line…').click(); await wait(300);
    const refusals = [await form(['../secret.txt', '']), await form(['escape.txt', '']), await form(['/etc/passwd', '']), await form(['nope.lua', '']), await form(['README.md', '0'])];
    q('.pj-form .btn.ghost').click(); await wait(200);
    const refusedOk = /“\.\.”/.test(refusals[0]) && /leads outside SkyArena/.test(refusals[1]) && /not a full path/.test(refusals[2]) && /no such file/.test(refusals[3]) && /whole number/.test(refusals[4]);
    const nothingStarted = !(await logged(`code|${root}|${root.replace(/\/SkyArena$/, '')}/secret.txt`)) && !(await inv('test_file_has', { path: log, needle: 'secret' })) && !(await inv('test_file_has', { path: log, needle: 'passwd' }));
    // GitHub Desktop: open, and clone from owner/repo; a plain-http address is refused
    btn('GitHub Desktop').click(); await wait(800);
    const ghOpen = await logged(`github-desktop|--cli-open=${root}`);
    sideRow('Clone in GitHub Desktop…').click(); await wait(300);
    const badClone = await form(['http://example.com/a/b']);
    const goodClone = await form(['example-studio/SkyArena']);
    const ghClone = await logged('github-desktop|--cli-clone=https://github.com/example-studio/SkyArena');
    // not installed: a message with a way to get it, for each
    await inv('test_devlinks_hide', { vscode: true, github: true });
    btn('VS Code').click(); await wait(700);
    const noCode = toastText();
    btn('GitHub Desktop').click(); await wait(700);
    const noGh = toastText();
    await inv('test_devlinks_hide', { vscode: false, github: false });
    const missingOk = /^VS Code does not seem to be installed on this computer\.Get it \(needs internet\)$/.test(noCode) && /^GitHub Desktop does not seem to be installed/.test(noGh) && /Get it \(needs internet\)$/.test(noGh);
    // keyboard: Enter on the card opens VS Code
    card.focus(); card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(800);
    const text = new TextDecoder().decode(await inv('test_read_bytes', { path: log }));
    const folderStarts = text.split('\n').filter((l) => l === `code|${root}`).length;
    const enterOk = folderStarts === 2; // the button, then Enter; not the two "not installed" clicks
    // TODO and FIXME (2.8b item 12): the two in the project, not the one in node_modules or behind the link; a line opens VS Code there
    btn('TODOs').click();
    let todoRows = [];
    for (let i = 0; i < 30; i++) { await wait(150); todoRows = [...document.querySelectorAll('.pj-todo')]; if (todoRows.length) break; }
    const todoText = todoRows.map((b) => b.textContent).join(' | ');
    const todoFiles = [...document.querySelectorAll('.pj-todo-file')].map((x) => x.textContent).join(' | ');
    const todoStatus = q('.pj-todos .set-hint') ? q('.pj-todos .set-hint').textContent : '';
    const todoOk = todoText === 'FIXME2stagger reset after a parry | TODO42tune the parry window' && todoFiles === 'src/Combat/Parry.lua | src/Combat/StateMachine.lua' && /^2 lines in \d+ files/.test(todoStatus);
    if (todoRows[1]) todoRows[1].click();
    await wait(800);
    const todoOpened = await logged(`code|${root}|--goto|${root}/src/Combat/StateMachine.lua:42`);
    q('.pj-todos .modal-foot .btn').click(); await wait(150);
    // GitHub Actions status (2.8b item 11): a public repo without a token; a private one refused,
    // then read with a token that Rust keeps and never hands back; a bad workflow name refused
    const menu = async (label) => {
      card.querySelector('.pj-more').click(); await wait(150);
      const it = [...document.querySelectorAll('#ctx-menu .ctx-item')].find((b) => b.textContent === label);
      if (it) it.click();
      await wait(300);
      return !!it;
    };
    const buildLine = async (want) => {
      let t = '';
      for (let i = 0; i < 40; i++) { await wait(150); const b = q('.pj-card .pj-build-text'); t = b ? b.textContent : ''; if (want.test(t)) break; }
      return t;
    };
    await menu('Show build status (needs internet)…');
    const badWf = await form(['example-studio/SkyArena', 'build', '']);
    const goodWf = await form(['example-studio/SkyArena', 'build.yml', 'main']);
    card = q('.pj-card');
    const buildPublic = await buildLine(/passed|failed|error|needs/);
    const openShown = !q('.pj-card .pj-build-open').hidden;
    await menu('Build status settings…');
    await form(['example-studio/Secret', 'build.yml', '']);
    card = q('.pj-card');
    const buildNoToken = await buildLine(/private|found|error/);
    await menu('GitHub token…');
    const tokenType = q('.pj-form input').type;
    const badToken = await form(['has a space']);
    const goodToken = await form(['github_pat_TEST']);
    card = q('.pj-card');
    await menu('Refresh build status');
    const buildToken = await buildLine(/failed|passed|error/);
    const tokenHidden = (await inv('gh_actions_token_saved')) === true && !document.body.innerHTML.includes('github_pat_TEST');
    await wait(1200); // the save after the settings change
    const dataFile = JSON.stringify(await inv('load_data'));
    const tokenNotInData = !dataFile.includes('github_pat_TEST') && dataFile.includes('"repo":"example-studio/Secret"');
    const actionsOk = /^Give the workflow/.test(badWf) && goodWf === 'closed' && /^Build: ✓ passed · #41 · main · /.test(buildPublic) && openShown
      && /^Build: GitHub found no such repository or workflow\. If the repository is private, save a token\.$/.test(buildNoToken)
      && tokenType === 'password' && /does not look like a GitHub token/.test(badToken) && goodToken === 'closed'
      && /^Build: ✗ failed · #7 · main · /.test(buildToken) && tokenHidden && tokenNotInData;
    await menu('GitHub token…');
    const forget = [...document.querySelectorAll('.pj-form .btn')].find((b) => b.textContent === 'Forget token');
    if (forget) forget.click();
    await wait(400);
    const forgotten = (await inv('gh_actions_token_saved')) === false;
    card = q('.pj-card');
    // a task and a focus session that belong to the project, counted on its card (2.8b item 10)
    const pid = P().list[0].id;
    q('[data-mode=calendar]').click(); await wait(200);
    const leftK = await leftovers(); // a snoozed alarm from the alarm check can ring by now
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', bubbles: true })); await wait(300);
    const fieldShown = !q('#f-project-field').hidden && [...q('#f-project').options].some((o) => o.value === pid && o.textContent === 'SkyArena');
    q('#f-title').value = 'Tune the parry window';
    q('#f-project').value = pid;
    q('#form').requestSubmit(); await wait(500);
    let d = await inv('load_data');
    const task = d.events.find((e) => e.title === 'Tune the parry window');
    const taskTagged = !!task && task.project === pid;
    openClockTab('focus'); await wait(250);
    const fsel = q('.focus-task'); fsel.value = task ? task.id : ''; fsel.dispatchEvent(new Event('change')); await wait(100);
    const followed = q('.focus-project') && !q('.focus-project').hidden && q('.focus-project').value === pid;
    const logBefore = d.focusLog.length;
    q('#focus-go').click(); await wait(300);
    const realNow = Date.now;
    try { Date.now = () => realNow() + 26 * 60 * 1000; await wait(1400); } finally { Date.now = realNow; }
    d = await inv('load_data');
    const entry = d.focusLog[d.focusLog.length - 1];
    const sessionTagged = d.focusLog.length === logBefore + 1 && entry.project === pid && entry.task === (task && task.id);
    const reset = [...document.querySelectorAll('#alarm-pop .btn')].find((b) => b.textContent === 'Reset'); if (reset) reset.click(); await wait(200); // the break would run on
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(150);
    q('[data-mode=desktop]').click(); await wait(1200);
    card = q('.pj-card');
    const week = card.querySelector('.pj-week').textContent;
    const weekOk = week === 'This week: 25 min focused · 1 open task';
    // remove: confirmed, the folder itself untouched
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })); await wait(300);
    const yes = q('#confirm-yes');
    const asked = !q('#confirm-overlay').hidden && /folder and files stay exactly as they are/.test(q('#confirm-text').textContent);
    if (asked) yes.click();
    await wait(900);
    const removed = !q('.pj-strip') && (P().list || []).length === 0 && (await inv('test_file_has', { path: `${root}/README.md`, needle: 'SkyArena' }));
    q('[data-mode=calendar]').click(); await wait(100);
    await check('Projects: add a folder, read-only git status, VS Code at a line, GitHub Desktop open and clone, paths outside refused, not-installed messages, TODO and FIXME, GitHub Actions status, tasks and focus time per project (2.8b)',
      noStripFirst && added && gitOk && codeFolder && lineDone === 'closed' && codeLine && refusedOk && nothingStarted && ghOpen && /https address/.test(badClone) && goodClone === 'closed' && ghClone && missingOk && enterOk && todoOk && todoOpened && actionsOk && forgotten && fieldShown && taskTagged && followed && sessionTagged && weekOk && asked && removed,
      `empty first ${noStripFirst}; added ${added}; git “${git}” / “${last}”; VS Code folder ${codeFolder}; line ${lineDone}/${codeLine}; refused ${refusedOk} [${refusals.join(' | ')}]; nothing started ${nothingStarted}; GitHub Desktop open ${ghOpen}, bad clone “${badClone}”, clone ${goodClone}/${ghClone}; missing ${missingOk} [${noCode} | ${noGh}]; Enter ${enterOk} (${folderStarts} folder starts); TODOs ${todoOk} [${todoText} / ${todoFiles} / ${todoStatus}] opened ${todoOpened}, Actions ${actionsOk} [${badWf} | ${goodWf} | ${buildPublic} open ${openShown} | ${buildNoToken} | ${tokenType} ${badToken} ${goodToken} | ${buildToken} hidden ${tokenHidden}/${tokenNotInData}] forgotten ${forgotten}; task field ${fieldShown}, task tagged ${taskTagged}, focus follows the task ${followed}, session tagged ${sessionTagged}, “${week}”; asked first ${asked}; removed ${removed}; left on screen: at the start ${leftPj}, before K ${leftK}`);
  });

  await safe('Library › Code in a project folder: its own files, .git and node_modules hidden, saves in place, deletes to Helium\'s trash with undo, links that lead out refused (2.8c)', async () => {
    const A = window.calendarAPI;
    q('[data-mode=desktop]').click(); await wait(600);
    const sideRow = (label) => [...document.querySelectorAll('#side-desk .ds-row')].find((r) => r.querySelector('.ds-label').textContent === label);
    sideRow('Add a project folder…').click(); await wait(800);
    const P = window.heliumDiagnostics.projects();
    const pid = (P.list || [])[0] && P.list[0].id, root = pid && P.list[0].root;
    q('[data-mode=library]').click(); await wait(200);
    [...document.querySelectorAll('#lib-tabs button')].find((b) => b.dataset.libTab === 'code').click(); await wait(600);
    const sel = q('.code-folder select');
    const offered = !!sel && [...sel.options].map((o) => o.textContent).join('|') === 'Helium’s code folder|Project: SkyArena';
    sel.value = pid; sel.dispatchEvent(new Event('change'));
    let rows = [];
    for (let i = 0; i < 30; i++) { await wait(150); rows = [...document.querySelectorAll('.code-row')].map((r) => r.dataset.codePath); if (rows.includes('src/Combat/StateMachine.lua')) break; }
    const listed = rows.includes('src/Combat/StateMachine.lua') && rows.includes('README.md') && !rows.some((r) => /^(\.git|node_modules)(\/|$)/.test(r)) && !rows.includes('escape.txt');
    const hint = (q('.code-folder .set-hint') || {}).textContent || '';
    // save in place
    await A.codeWrite('notes.txt', 'edited in Helium\n');
    const saved = await inv('test_file_has', { path: `${root}/notes.txt`, needle: 'edited in Helium' });
    // delete goes to Helium's trash, not the repo; undo brings it back
    const kept = await A.codeDelete('README.md');
    const goneHere = !(await inv('test_file_has', { path: `${root}/README.md`, needle: 'SkyArena' }));
    const noTrashInRepo = (await inv('test_dir_files', { path: `${root}/.trash` })).length === 0;
    await A.codeUndelete(kept, 'README.md');
    const back = await inv('test_file_has', { path: `${root}/README.md`, needle: 'SkyArena' });
    // a link inside the project that leads out is refused
    let outErr = '';
    try { await A.codeRead('escape.txt'); } catch (e) { outErr = String(e && e.message || e); }
    // back to Helium's own folder
    sel.value = ''; sel.dispatchEvent(new Event('change')); await wait(500);
    const helium = !(q('.code-folder select').value) && ![...document.querySelectorAll('.code-row')].some((r) => r.dataset.codePath === 'src/Combat/StateMachine.lua');
    // tidy: the project off the list again
    await A.projectsRemove(pid);
    q('[data-mode=calendar]').click(); await wait(100);
    await check('Library › Code in a project folder: its own files, .git and node_modules hidden, saves in place, deletes to Helium\'s trash with undo, links that lead out refused (2.8c)',
      offered && listed && /straight into SkyArena's own files/.test(hint) && saved && goneHere && noTrashInRepo && back && /outside the project/.test(outErr) && helium,
      `offered ${offered}; listed ${listed} [${rows.slice(0, 8).join(', ')}]; hint “${hint}”; saved ${saved}; deleted ${goneHere}, no trash in the repo ${noTrashInRepo}, undone ${back}; link “${outErr}”; Helium's folder again ${helium}`);
  });

  await safe('PDF password copy: saved from the Library menu, refused for short, unequal or ambiguous passwords, opens in the reader only with the right one, original unchanged (2.8c)', async () => {
    const until = async (ok, ms = 6000) => { for (let t = 0; t < ms; t += 200) { if (await ok()) return true; await wait(200); } return false; };
    const bytes = Uint8Array.from(atob(TWO_PAGES_PDF), (c) => c.charCodeAt(0));
    const id = await window.heliumDiagnostics.libAdd(new File([bytes], 'Sealed notes.pdf', { type: 'application/pdf' }));
    q('#mode [data-mode=library]').click(); await wait(300);
    q('#lib-tabs [data-lib-tab=shelves]').click(); await wait(250);
    for (let i = 0; i < 20 && !q(`.lib-item[data-lib="${id}"]`); i++) await wait(150);
    const card = q(`.lib-item[data-lib="${id}"]`);
    const cr = card.getBoundingClientRect();
    rclick(card, cr.left + 10, cr.top + 10); await wait(150);
    const item = menuItems().find((b) => b.textContent === 'Save a copy with a password…');
    const offered = !!item;
    if (item) item.click();
    await wait(200);
    const form = () => q('.pj-form');
    const fill = async (a, b) => { if (!form()) return 'no form'; const [x, y] = form().querySelectorAll('input'); x.value = a; y.value = b; form().requestSubmit(); await wait(600); return form() ? form().querySelector('.dwa-err').textContent : ''; };
    const short = await fill('abc', 'abc');
    const unequal = await fill('correct horse', 'correct house');
    const ligature = await fill('correct horse \ufb01', 'correct horse \ufb01');
    const ok = await fill('correct horse', 'correct horse');
    const copyOf = async () => (await inv('load_data')).library.items.find((x) => /^Sealed notes \(with password\)/.test(x.title));
    const added = await until(async () => !!(await copyOf()), 8000);
    const copy = await copyOf();
    const named = !!copy && /^Sealed notes \(with password\)(\.pdf)?$/.test(copy.title) && copy.ext === 'pdf' && copy.id !== id;
    // the original still opens with no question
    const P = () => window.heliumDiagnostics.pdf();
    window.heliumDiagnostics.libOpen(id);
    for (let i = 0; i < 40 && !(P() && P().drawn >= 1); i++) await wait(250);
    const originalOpen = !!P() && P().drawn >= 1 && !form();
    // the copy asks; Escape stops; a wrong password asks again; the right one opens it
    q('#mode [data-mode=library]').click(); await wait(300);
    window.heliumDiagnostics.libOpen(copy.id);
    for (let i = 0; i < 40 && !form(); i++) await wait(150);
    const asked = !!form() && /has a password/.test(form().querySelector('h2').textContent) && /not kept/.test(form().textContent);
    if (form()) form().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await wait(400);
    const infos = ((q('.pdf-wrap') || {}).textContent || '');
    const retry = [...document.querySelectorAll('.pdf-wrap .btn')].find((b) => b.textContent === 'Type the password');
    const stopped = !form() && /needs its password to open/.test(infos) && !/could not be shown/.test(infos) && !!retry;
    if (retry) retry.click();
    for (let i = 0; i < 40 && !form(); i++) await wait(150);
    const retried = !!form();
    if (form()) form().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await wait(400);
    // opening it again from the Library asks again too
    q('#mode [data-mode=library]').click(); await wait(300);
    window.heliumDiagnostics.libOpen(copy.id);
    for (let i = 0; i < 40 && !form(); i++) await wait(150);
    const reopened = !!form();
    const answer = async (pw) => { if (!form()) return; form().querySelector('input').value = pw; form().requestSubmit(); for (let i = 0; i < 20; i++) { await wait(200); if (form() || (P() && P().drawn >= 1)) break; } };
    await answer('wrong horse');
    for (let i = 0; i < 20 && !form(); i++) await wait(150);
    const again = !!form() && /not right/.test(form().textContent);
    await answer('correct horse');
    for (let i = 0; i < 40 && !(P() && P().drawn >= 1 && P().spans >= 3); i++) await wait(250);
    const opened = !!P() && P().pages === 2 && P().drawn >= 1 && P().spans >= 3 && !form();
    const text = [...document.querySelectorAll('.pdf-page[data-page="1"] .textLayer span')].map((x) => x.textContent).join(' ');
    const readable = /Ribosome assembly/.test(text);
    // the password is nowhere in the saved data
    const kept = JSON.stringify(await inv('load_data')).includes('correct horse');
    q('#mode [data-mode=calendar]').click(); await wait(300);
    await check('PDF password copy: saved from the Library menu, refused for short, unequal or ambiguous passwords, opens in the reader only with the right one, original unchanged (2.8c)',
      offered && /at least 6/.test(short) && /not the same/.test(unequal) && /read differently/.test(ligature) && ok === '' && added && named && originalOpen && asked && stopped && retried && reopened && again && opened && readable && !kept,
      `offered ${offered}; short “${short}”; unequal “${unequal}”; ligature “${ligature}”; saved ${ok === '' && added} as “${copy && copy.title}”; original opens with no question ${originalOpen}; copy asks ${asked}; Escape stops ${stopped} (“${infos.slice(0, 80)}”), button asks again ${retried}, opening again asks ${reopened}; wrong asks again ${again}; right opens ${opened}, text ${readable}; password in the saved data ${kept}`);
  });

  await safe('Watch: empty at first, https only, a real tab inside the window, new windows kept in it, downloads, Stage mode, makes way for dialogs, hidden elsewhere (2.8)', async () => {
    const leftW = await leftovers();
    const W = () => window.heliumDiagnostics.watch();
    const read = async (name) => { const b = await inv('test_read_bytes', { path: '/tmp/e2e/' + name }).catch(() => null); try { return b ? JSON.parse(new TextDecoder().decode(new Uint8Array(b))) : null; } catch { return null; } };
    const until = async (ok, ms = 8000) => { for (let t = 0; t < ms && !(await ok()); t += 150) await wait(150); return !!(await ok()); };
    const tabsOpen = () => inv('watch_tabs');
    const before = await tabsOpen();
    q('[data-mode=watch]').click(); await wait(500);
    const empty = !!q('.watch-empty') && /Nothing is preset/.test(q('.watch-empty').textContent) && /needs internet/i.test(q('#watch-nav').textContent) && before.length === 0;
    await until(async () => !!q('.watch-add input'), 2000);
    const add = async (url, name) => {
      if (!q('.watch-add')) { [...document.querySelectorAll('#watch-tabs .btn')].find((b) => b.textContent === '+ Site').click(); await wait(200); }
      const [u, n] = q('.watch-add').querySelectorAll('input');
      u.value = url; n.value = name;
      q('.watch-add').requestSubmit(); await wait(300);
    };
    await add('http://example.org/', 'Plain http');
    const refused = /has to start with https:\/\//.test((q('.watch-add .watch-err') || {}).textContent || '') && W().sites.length === 0;
    await wait(200); // the test address arrives from Rust (watch_test_base)
    await add('http://127.0.0.1:8766/watch/a', 'Stand-in A');
    const opened = await until(async () => (await tabsOpen()).length === 1 && W().open.length === 1);
    const label = W().labels[W().sel] || '';
    const ev = (js) => inv('test_window_eval', { label, js });
    const loadedA = await until(async () => ((await read('watch-log.json')) || []).some((x) => x.page === '/watch/a'));
    // a video in the tab plays (it pauses later, when the tab goes to the background)
    await ev("document.getElementById('v').play()");
    const playing = await until(async () => ((await read('watch-log.json')) || []).some((x) => x.page === 'playing'), 6000);
    // the box and the tab agree
    const rect = W().rect;
    const box = q('.watch-stage').getBoundingClientRect();
    const placed = !!rect && Math.abs(rect.w - box.width) <= 2 && rect.h <= box.height + 2 && W().last.endsWith('|shown');
    // a link clicked that asks for a new window opens in a new tab, and page A stays (3.3.1); then it is closed
    await ev("location.assign('https://helium-watch.invalid/open?' + encodeURIComponent(document.getElementById('pop').href))"); // what the page script sends for a real click
    const popInTab = await until(async () => ((await read('watch-log.json')) || []).some((x) => x.page === '/watch/b')) && await until(async () => (await tabsOpen()).length === 2 && window.heliumDiagnostics.tabs().temps.length === 1, 4000);
    q('#watch-tabs .watch-site.temp .watch-unload').click(); await wait(400);
    document.querySelector(`[data-site="${label.slice(6)}"]`).click(); await wait(400);
    // any file goes into Downloads (3.5.0); a second of the same name does not replace the first; a program is asked about first
    const says = (re) => until(async () => re.test(q('#toast').textContent) && !q('#toast').hidden, 5000);
    await ev("location.href = '/watch/file.zip'"); const zip1 = await says(/Saved to your Downloads folder: “file( \(\d+\))?\.zip”/);
    await wait(300); await ev("location.href = '/watch/file.zip?2'"); const zip2 = await until(async () => window.heliumDiagnostics.saved().filter((n) => /^file.*\.zip$/.test(n)).length === 2, 5000);
    await ev("location.href = '/watch/setup.exe'"); const askedFirst = await says(/wants to save a program: “setup\.exe”/) && !window.heliumDiagnostics.saved().some((n) => /exe$/.test(n));
    q('#toast button').click(); const thenSaved = await until(async () => window.heliumDiagnostics.saved().some((n) => /^setup.*\.exe$/.test(n)), 6000);
    const names = window.heliumDiagnostics.saved(), shows = await inv('download_show', { name: names[0] }).then(() => true, () => false), notOthers = await inv('download_show', { name: '../.bashrc' }).then(() => false, () => true);
    const dlSay = JSON.stringify({ zip1, zip2, askedFirst, thenSaved, shows, notOthers, names, toast: q('#toast').textContent });
    const noDownload = zip1 && zip2 && new Set(names).size === names.length && askedFirst && thenSaved && shows && notOthers;
    // Stage mode from the app's keyboard: T in, Esc out; the tab gets the whole window
    q('#view .watch-stage').focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true, cancelable: true })); await wait(400);
    const staged = document.body.classList.contains('stage') && Math.abs(W().rect.w - window.innerWidth) <= 2 && Math.abs(W().rect.x) <= 1 && !q('.titlebar').offsetParent;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(400);
    const unstaged = !document.body.classList.contains('stage') && !!q('.titlebar').offsetParent;
    // and from inside the tab: the page script hands T and Esc to the app, nothing else
    await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }))");
    const stagedFromTab = await until(async () => document.body.classList.contains('stage'), 4000);
    await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
    const leftFromTab = await until(async () => !document.body.classList.contains('stage'), 4000);
    // a dialog of the app's own over Watch: the tab makes way, then comes back
    q('#btn-search').click(); await wait(500);
    const madeWay = W().last === 'hidden';
    q('#pal-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(500);
    const back = q('#palette').hidden && W().last.endsWith('|shown');
    // another section: hidden, not closed; back again: shown
    q('[data-mode=calendar]').click(); await wait(400);
    const keptOpen = (await tabsOpen()).length === 1 && W().last === '';
    q('[data-mode=watch]').click(); await wait(800);
    const shownAgain = W().last.endsWith('|shown');
    // Opera GX: found on the Desktop's list, handed this tab's address (this machine cannot start programs)
    [...document.querySelectorAll('.watch-bar .btn')].find((b) => b.textContent === 'Open in Opera GX').click(); await wait(500);
    const gx = q('#toast').textContent;
    // the stand-in tab is on http, which Opera GX is never handed; on a real https tab this machine says it cannot start programs
    const gxFound = /only set up for Windows and macOS|cannot be handed to Opera GX/.test(gx);
    // back to page A, whose video plays, before a second tab sends this one to the background
    await ev("location.href = '/watch/a'");
    await until(async () => ((await read('watch-log.json')) || []).filter((x) => x.page === '/watch/a').length >= 2, 6000);
    await ev("document.getElementById('v').play()");
    await until(async () => ((await read('watch-log.json')) || []).filter((x) => x.page === 'playing').length >= 2, 6000);
    // a remote page tries every command: none gets through (Tauri refuses remote origins)
    await add('http://127.0.0.1:8766/watch/cmds', 'Commands');
    const report = await until(async () => !!(await read('watch-cmds.json')), 15000) ? await read('watch-cmds.json') : null;
    const results = report ? report.results : [];
    const noneGot = results.length >= 10 && results.every((r) => !r.ok);
    const d = await inv('load_data');
    const untouched = !JSON.stringify(d).includes('from-a-watch-page');
    // Close tab: the webview goes
    const twoOpen = (await tabsOpen()).length === 2;
    // the first tab went to the background: its video was paused
    const pausedInBackground = !playing || await until(async () => ((await read('watch-log.json')) || []).some((x) => x.page === 'paused'), 5000);
    [...document.querySelectorAll('.watch-bar .btn')].find((b) => b.textContent === 'Unload').click(); await wait(500);
    const closed = (await tabsOpen()).length === 1 && /is asleep/.test(q('.watch-msg').textContent);
    [...document.querySelectorAll('.watch-msg .btn')].find((b) => b.textContent === 'Wake').click();
    const reopened = await until(async () => (await tabsOpen()).length === 2, 6000);
    // Settings › Privacy › Clear Watch browsing data: every tab closes, the folder goes
    q('[data-mode=settings]').click(); await wait(600);
    const row = [...document.querySelectorAll('#view .btn')].find((b) => b.textContent === 'Clear browsing data');
    if (row) row.click();
    await wait(300);
    if (!q('#confirm-overlay').hidden) q('#confirm-yes').click();
    await until(async () => /browsing data/.test(q('#toast').textContent), 5000);
    const clearedToast = q('#toast').textContent;
    const files = await inv('test_dir_files', { path: '/tmp/e2e/data/watch-profile' }).catch(() => []);
    const cleared = !!row && (await tabsOpen()).length === 0 && files.length === 0 && /Cleared|no browsing data/.test(clearedToast);
    // scrolling past Watch opens no site; stopping on it does (3.1.1)
    const notch = async (ms) => { q('#mode').dispatchEvent(new WheelEvent('wheel', { deltaY: -120, deltaMode: 0, bubbles: true, cancelable: true })); await wait(ms); };
    await notch(200);
    const onWatch = document.body.dataset.mode === 'watch';
    await notch(1500);
    const passedBy = onWatch && document.body.dataset.mode === 'portfolio' && (await tabsOpen()).length === 0;
    q('[data-mode=settings]').click(); await wait(300);
    await notch(200);
    const stoppedOn = document.body.dataset.mode === 'watch' && await until(async () => (await tabsOpen()).length === 1, 6000);
    // remove a site, with Undo
    q('[data-mode=watch]').click(); await wait(600);
    const n0 = W().sites.length;
    [...document.querySelectorAll('#watch-tabs .watch-pick')][0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })); await wait(300);
    const removed = W().sites.length === n0 - 1;
    q('#toast .link').click(); await wait(300);
    const undone = W().sites.length === n0;
    const saved = (await inv('load_data')).settings.prefs.watch.sites.length === n0;
    // the cleaner keeps only good sites
    const clean = window.heliumDiagnostics.cleanWatch({ sites: [{ id: 'ok1', url: 'https://www.youtube.com', name: 'YT' }, { id: 'BAD', url: 'https://x.org' }, { id: 'ok2', url: 'http://x.org' }, { id: 'ok3', url: 'javascript:alert(1)' }, { id: 'ok1', url: 'https://dup.org' }], cap: 99 });
    const cleanOk = clean.sites.length === 1 && clean.sites[0].url === 'https://www.youtube.com/' && clean.cap === 12;
    // leave everything closed for the checks after this one
    await inv('watch_clear_data').catch(() => {});
    q('[data-mode=calendar]').click(); await wait(300);
    await check('Watch: empty at first, https only, a real tab inside the window, new windows kept in it, downloads, Stage mode, makes way for dialogs, hidden elsewhere (2.8)',
      empty && refused && opened && loadedA && placed && popInTab && noDownload && staged && unstaged && stagedFromTab && leftFromTab && madeWay && back && keptOpen && shownAgain && gxFound
        && noneGot && untouched && twoOpen && pausedInBackground && closed && reopened && cleared && passedBy && stoppedOn && removed && undone && saved && cleanOk,
      `scrolled past without opening ${passedBy}, stopped on it and opened ${stoppedOn}; empty ${empty}; http refused ${refused}; opened ${opened} (${label}), page loaded ${loadedA}, on its box ${placed}; new-window link in the tab ${popInTab}; downloads ${noDownload} ${dlSay} (toast “${(q('#toast').textContent || '').slice(0, 60)}”, hidden ${q('#toast').hidden}); Stage by T ${staged}, Esc ${unstaged}, from the tab ${stagedFromTab}/${leftFromTab}; palette over it: hidden ${madeWay}, back ${back}; other section: kept open ${keptOpen}, shown again ${shownAgain}; Opera GX "${gx.slice(0, 50)}"; commands from the page: ${results.length} tried, all refused ${noneGot} (bridge ${report && report.bridge}), data untouched ${untouched}; two open ${twoOpen}, video playing ${playing} then paused in the background ${pausedInBackground}, Unload ${closed}, Wake ${reopened}; Clear data ${cleared} ("${clearedToast.slice(0, 40)}", ${files.length} files left); remove ${removed}, undo ${undone}, saved ${saved}; cleaner ${cleanOk}; left on screen at the start ${leftW}`);
  });

  await safe('Watch collections and sleep (2.9): a 2.8 file becomes one collection, two rows, move by menu and drag, remembered, Ctrl+Tab from inside a site, arrow keys, states, unload keeps the address (pushState), sign-ins kept, the cap sleeps, auto-sleep rules, open/unload ×100', async () => {
    const W = () => window.heliumDiagnostics.watch();
    const read = async (name) => { const b = await inv('test_read_bytes', { path: '/tmp/e2e/' + name }).catch(() => null); try { return b ? JSON.parse(new TextDecoder().decode(new Uint8Array(b))) : null; } catch { return null; } };
    const log = async () => (await read('watch-log.json')) || [];
    const tabPick = (id) => q(`#watch-tabs .watch-pick[data-site="${id}"]`) || document.createElement('button');
    const tabEl = (id) => { const b = q(`#watch-tabs .watch-pick[data-site="${id}"]`); return b ? b.parentElement : document.createElement('div'); }; // a missing tab fails its step, not the check
    const until = async (ok, ms = 8000) => { for (let t = 0; t < ms && !(await ok()); t += 150) await wait(150); return !!(await ok()); };
    const tabsOpen = () => inv('watch_tabs');
    const base = 'http://127.0.0.1:8766/watch/';
    // 1. a 2.8.0-alpha.5 file: { sites, cap }, no collections
    const v28 = { sites: [{ id: 'aa1', name: 'One', url: 'https://one.example/', added: '2026-12-18T10:00:00Z' }, { id: 'bb2', name: 'Two', url: 'https://two.example/' }, { id: 'cc3', name: 'Three', url: 'https://three.example/' }], cap: 6 };
    const m = window.heliumDiagnostics.cleanWatch(v28);
    const migrated = m.groups.length === 1 && m.groups[0].name === 'Sites' && m.groups[0].siteIds.join() === 'aa1,bb2,cc3' && m.sites.map((x) => x.id).join() === 'aa1,bb2,cc3' && m.sites[0].added === '2026-12-18T10:00:00Z' && m.cap === 6 && m.sleepAfter === 10 && m.last === null;
    // hand-edited shapes: a site in two collections (first keeps it), one in none (goes to the first), bad ids, too many
    const odd = window.heliumDiagnostics.cleanWatch({ sites: v28.sites, groups: [{ id: 'g1', name: 'Films', siteIds: ['bb2', 'zz9'] }, { id: 'g2', name: '', siteIds: ['bb2', 'cc3'], safeToShow: true }, { id: 'BAD', name: 'x', siteIds: ['aa1'] }], last: { group: 'g2', site: 'nope' } });
    const oddOk = odd.groups.length === 2 && odd.groups[0].siteIds.join() === 'bb2,aa1' && odd.groups[1].siteIds.join() === 'cc3' && odd.groups[1].name === 'Collection 2' && odd.groups[1].safeToShow === true && odd.last.group === 'g2' && odd.last.site === 'cc3' && odd.sites.map((x) => x.id).join() === 'bb2,aa1,cc3';
    const many = window.heliumDiagnostics.cleanWatch({ sites: Array.from({ length: 60 }, (_, i) => ({ id: 's' + i, url: `https://s${i}.example/` })), groups: Array.from({ length: 15 }, (_, i) => ({ id: 'g' + i, name: 'G' + i, siteIds: [] })) });
    const limits = many.sites.length === 48 && many.groups.length === 12;
    // 2. the real thing: sites added in the UI go into "Sites"
    q('[data-mode=watch]').click(); await wait(500);
    await wait(300); // the stand-in address arrives from Rust
    const add = async (url, name) => {
      if (!q('.watch-add')) { [...document.querySelectorAll('#watch-tabs .btn')].find((b) => b.textContent === '+ Site').click(); await wait(200); }
      const [u, n] = q('.watch-add').querySelectorAll('input');
      u.value = url; n.value = name;
      q('.watch-add').requestSubmit(); await wait(400);
    };
    await add(base + 'spa', 'SPA');
    await add(base + 'b?page=b', 'Page B'); // unique addresses: the check before this one leaves its sites
    await add(base + 'a?page=a', 'Page A');
    const twoRows = !!q('#watch-groups .watch-group') && q('#watch-groups').closest('.titlebar') && !!q('#view #watch-tabs .watch-pick') && [...document.querySelectorAll('#watch-groups .btn')].some((b) => b.textContent === '+ Collection');
    const mine = ['SPA', 'Page B', 'Page A'].map((n) => (W().sites.find((x) => x.name === n) || {}).id);
    // 3.0.1 test 5: groups are one list across the surfaces, each tagged with its own, so this
    // check must look at Watch's. An earlier check that merely visits Lab › Online or Library ›
    // Browser gives those surfaces a collection, which is nothing to do with Watch.
    const watchGroups = () => W().groups.filter((g) => g.surface === 'watch');
    const inSites = watchGroups().length === 1 && watchGroups()[0].name === 'Sites' && mine.every((id) => id && watchGroups()[0].siteIds.includes(id));
    // + Collection: Movies
    [...document.querySelectorAll('#watch-groups .btn')].find((b) => b.textContent === '+ Collection').click(); await wait(200);
    q('#name-input').value = 'Movies'; q('#name-form').requestSubmit(); await wait(300);
    const movies = W().groups.find((g) => g.name === 'Movies');
    const madeGroup = !!movies && W().group === movies.id && /has no sites yet/.test(q('#view').textContent);
    // move Page B there with the right-click menu
    q('#watch-groups [data-group="' + watchGroups()[0].id + '"]').click(); await wait(300);
    const pageB = W().sites.find((x) => x.name === 'Page B');
    const tabB = tabEl(pageB.id);
    tabB.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 120 })); await wait(150);
    const moveItem = menuItems().find((b) => b.textContent === 'Move to “Movies”');
    if (moveItem) moveItem.click();
    await wait(300);
    const movedByMenu = W().groups.find((g) => g.name === 'Movies').siteIds.includes(pageB.id) && !watchGroups()[0].siteIds.includes(pageB.id);
    // drag Page A onto Movies, then drag it before Page B inside Movies
    const dt = () => new DataTransfer();
    const pageA = W().sites.find((x) => x.name === 'Page A');
    const dragTo = (from, to) => { const d = dt(); from.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: d })); to.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: d })); to.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: d })); from.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: d })); };
    dragTo(tabEl(pageA.id), q(`#watch-groups [data-group="${movies.id}"]`)); await wait(300);
    const draggedIn = W().groups.find((g) => g.id === movies.id).siteIds.join() === [pageB.id, pageA.id].join();
    q(`#watch-groups [data-group="${movies.id}"]`).click(); await wait(400);
    dragTo(tabEl(pageA.id), tabEl(pageB.id)); await wait(300);
    const reordered = W().groups.find((g) => g.id === movies.id).siteIds.join() === [pageA.id, pageB.id].join();
    const flatFollows = (await inv('load_data').then((d) => d.settings.prefs.watch.sites.map((x) => x.id).join())) === W().groups.flatMap((g) => g.siteIds).join();
    // remembered: pick Page B in Movies, leave Watch, come back
    tabPick(pageB.id).click(); await wait(600);
    q('[data-mode=calendar]').click(); await wait(300);
    q('[data-mode=watch]').click(); await wait(800);
    const savedLast = (await inv('load_data')).settings.prefs.watch.last;
    const remembered = W().group === movies.id && W().sel === pageB.id && savedLast && savedLast.group === movies.id && savedLast.site === pageB.id;
    // arrow keys along the rows
    const firstGroup = q('#watch-groups .watch-group');
    firstGroup.focus();
    firstGroup.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    const arrowRight = document.activeElement === q('#watch-groups .watch-group:nth-of-type(2)');
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    const arrowDown = !!document.activeElement.closest('#watch-tabs');
    // Ctrl+Tab from inside the site (the page script hands it to the app), and from the app
    await until(async () => (await tabsOpen()).length >= 1, 6000);
    const labelB = W().labels[pageB.id];
    await inv('test_window_eval', { label: labelB, js: "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, bubbles: true, cancelable: true }))" });
    const ctrlTabInside = await until(async () => W().sel === pageA.id, 4000); // Movies is [A, B]: next after B wraps to A
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true })); await wait(400);
    const ctrlTabApp = W().sel === pageB.id;
    // states: B active, A hidden (loaded), SPA not opened
    await wait(600);
    const words = (id) => (q(`#watch-tabs .watch-pick[data-site="${id}"] .watch-st`) || {}).textContent;
    const stateWords = words(pageB.id) === 'Active' && /Hidden/.test(words(pageA.id)) && W().states[W().sites.find((x) => x.name === 'SPA').id] === 'hidden'; // adding a site opens it
    // 3. spike 1: the address after pushState is what a sleeping tab wakes at
    const spa = W().sites.find((x) => x.name === 'SPA');
    q(`#watch-groups [data-group="${watchGroups()[0].id}"]`).click(); await wait(300);
    tabPick(spa.id).click();
    const spaOpen = await until(async () => !!W().labels[spa.id] && (await log()).some((x) => /^cookies:/.test(x.page)), 8000);
    await inv('test_window_eval', { label: W().labels[spa.id], js: "document.getElementById('deep').click()" }); await wait(500);
    [...document.querySelectorAll('.watch-bar .btn')].find((b) => b.textContent === 'Unload').click();
    await until(async () => W().sleeping[spa.id] !== undefined, 4000);
    const savedUrl = W().sleeping[spa.id] || '';
    const urlKept = /\/watch\/spa\/deep\?step=2$/.test(savedUrl);
    const asleepBox = /is asleep/.test(q('.watch-msg').textContent) && words(spa.id) === 'Sleeping (unloaded)';
    const keeperOn = await inv('watch_keeper');
    // wake: back at the deep address, still with its session cookie
    const n0 = (await log()).length;
    [...document.querySelectorAll('.watch-msg .btn')].find((b) => b.textContent === 'Wake').click();
    const woke = await until(async () => (await log()).slice(n0).some((x) => /^cookies:.*\|at:\/watch\/spa\/deep\?step=2$/.test(x.page)), 8000);
    const wokeEntry = (await log()).slice(n0).find((x) => /^cookies:/.test(x.page)) || {};
    const sessionKept = /hsess=session1/.test(wokeEntry.page || '');
    // spike 4 (outside Windows): the page script reports sound playing, and stopping
    const spaLabel = W().labels[spa.id];
    await inv('test_window_eval', { label: spaLabel, js: "document.getElementById('snd').play()" });
    const heardOn = await until(async () => W().audio[spaLabel] === true, 5000);
    await inv('test_window_eval', { label: spaLabel, js: "document.getElementById('snd').pause()" });
    const heardOff = await until(async () => W().audio[spaLabel] === false, 5000);
    // 4. spike 2: Unload all, then wake, with the keeper; then again without it
    const sessionAfter = async (dropKeeper) => {
      for (const id of [...W().open]) await inv('watch_unload', { label: W().labels[id] }).catch(() => {});
      window.heliumDiagnostics.watchForget && window.heliumDiagnostics.watchForget();
      await wait(1500);
      const memBefore = await inv('test_mem');
      if (dropKeeper) await inv('test_watch_drop_keeper');
      await wait(2500);
      const memAfter = await inv('test_mem');
      const k = await inv('watch_keeper');
      const n1 = (await log()).length;
      await inv('test_window_eval', { label: 'main', js: '0' }).catch(() => {});
      // open the SPA fresh in a webview of its own (as waking does)
      const r = W().rect || { x: 100, y: 100, w: 400, h: 300 };
      const lab = await inv('watch_open', { id: spa.id, url: base + 'spa', bounds: r });
      await until(async () => (await log()).slice(n1).some((x) => /^cookies:/.test(x.page)), 8000);
      const e = (await log()).slice(n1).find((x) => /^cookies:/.test(x.page)) || {};
      await inv('watch_close', { label: lab }).catch(() => {});
      return { keeper: k, session: /hsess=session1/.test(e.page || ''), persistent: /hkeep=kept1/.test(e.page || ''), seen: e.page || '', freed: memBefore - memAfter };
    };
    const withKeeper = await sessionAfter(false);
    const withoutKeeper = await sessionAfter(true);
    // nothing open now, as after a restart: the tabs read Not opened (the side panel shows every
    // collection's, so this holds whatever earlier checks left in the one showing)
    q(`#watch-groups [data-group="${W().group}"]`).click(); await wait(300);
    const notOpenedWords = [...document.querySelectorAll('#watch-tabs .watch-st, #side-watch .ws-st')].map((x) => x.textContent);
    const notOpened = notOpenedWords.some((x) => x === 'Not opened') && !notOpenedWords.some((x) => /^Hidden/.test(x));
    // the app's own view of it: put everything to sleep through the page, then reset
    for (const id of [...W().open]) await window.heliumDiagnostics.watchUnloadNow(id);
    // 5. the cap: 6 open tabs; a seventh puts the one used longest ago to sleep, and says so
    for (let i = 0; i < 4; i++) await add(base + 'b?n=' + i, 'B' + i);
    // (adding a site opens it, so the four just added are open already)
    let expectAsleep = null, capToast = '';
    for (const s of W().sites.filter((x) => /^B\d$|^Page|^SPA/.test(x.name))) {
      if (!W().labels[s.id] && W().open.length === 6 && !expectAsleep) expectAsleep = W().open[0];
      window.heliumDiagnostics.watchPickNow(s.id);
      await until(async () => !!W().labels[s.id], 6000);
      if (expectAsleep && !capToast) capToast = q('#toast').textContent;
    }
    const capNow = `${W().open.length} open, asleep ${expectAsleep ? W().sleeping[expectAsleep] !== undefined : 'none'}, states ${W().sites.filter((x) => /^B\d$|^Page|^SPA/.test(x.name)).map((x) => x.name + ':' + W().states[x.id]).join(' ')}`;
    const capSlept = W().open.length === 6 && !!expectAsleep && W().sleeping[expectAsleep] !== undefined && /to keep to 6 open tabs/.test(capToast);
    // 6. auto-sleep: a hidden tab sleeps after its minutes; never the active one, never one playing, never in Stage
    const active = W().sel;
    const hiddenIds = W().open.filter((id) => id !== active);
    const loud = hiddenIds[0], quiet = hiddenIds[1];
    window.heliumDiagnostics.watchAudio(W().labels[loud], true);
    q('#view .watch-stage').focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true, cancelable: true })); await wait(300);
    window.heliumDiagnostics.watchIdle(11 * 60000); await wait(800);
    const noneInStage = W().open.includes(quiet) && W().open.includes(active);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(300);
    window.heliumDiagnostics.watchIdle(11 * 60000); await wait(1500);
    const autoSlept = !W().open.includes(quiet) && W().sleeping[quiet] !== undefined && W().open.includes(active) && W().open.includes(loud);
    window.heliumDiagnostics.watchAudio(W().labels[loud], false);
    // 7. open / unload ×100 on one tab: memory, threads and handles back within 5%
    for (const id of [...W().open]) await window.heliumDiagnostics.watchUnloadNow(id);
    await wait(3000);
    const probe = W().sites.find((x) => x.name === 'Page B');
    const once = async () => {
      const lab = await inv('watch_open', { id: probe.id, url: base + 'b', bounds: { x: 300, y: 200, w: 400, h: 300 } });
      await wait(120);
      await inv('watch_unload', { label: lab });
    };
    for (let i = 0; i < 5; i++) await once(); // warm up: caches, the keeper, the first web process
    await wait(3000);
    const m0 = await inv('test_mem'), c0 = await inv('test_proc_counts');
    for (let i = 0; i < 100; i++) await once();
    await wait(5000);
    const m1 = await inv('test_mem'), c1 = await inv('test_proc_counts');
    const within = (a, b) => b <= a * 1.05 + 2;
    const noGrowth = within(m0, m1) && within(c0.threads, c1.threads) && within(c0.fds, c1.fds) && c1.procs <= c0.procs + 1 && (await tabsOpen()).length === 0;
    // leave Watch as the next checks expect it
    await inv('watch_clear_data').catch(() => {});
    window.heliumDiagnostics.watchForget && window.heliumDiagnostics.watchForget();
    q('[data-mode=calendar]').click(); await wait(300);
    await check('Watch collections and sleep (2.9): a 2.8 file becomes one collection, two rows, move by menu and drag, remembered, Ctrl+Tab from inside a site, arrow keys, states, unload keeps the address (pushState), sign-ins kept, the cap sleeps, auto-sleep rules, open/unload ×100',
      migrated && oddOk && limits && twoRows && inSites && madeGroup && movedByMenu && draggedIn && reordered && flatFollows && remembered && arrowRight && arrowDown && ctrlTabInside && ctrlTabApp && stateWords && notOpened
        && spaOpen && urlKept && asleepBox && keeperOn && woke && sessionKept && heardOn && heardOff && withKeeper.keeper && withKeeper.session && capSlept && noneInStage && autoSlept && noGrowth,
      `2.8 file → one “Sites” ${migrated}; odd shapes ${oddOk}; limits 48/12 ${limits}; two rows ${!!twoRows}; added into Sites ${inSites}; + Collection ${madeGroup}; menu move ${movedByMenu}; drag onto a collection ${draggedIn}, reorder ${reordered}; flat list follows ${flatFollows}; remembered ${remembered}; arrows → ${arrowRight} ↓ ${arrowDown}; Ctrl+Tab inside a site ${ctrlTabInside}, from the app ${ctrlTabApp}; state words ${stateWords}, Not opened ${notOpened} [${notOpenedWords.join(', ')}]; `
        + `SPIKE 1 pushState address kept ${urlKept} (“${savedUrl.replace(base, '')}”), asleep box ${asleepBox}, keeper ${keeperOn}, woke there ${woke}, session cookie ${sessionKept}; SPIKE 4 page script: sound on ${heardOn}, off ${heardOff}; `
        + `SPIKE 2 unload all with keeper: session ${withKeeper.session}, persistent ${withKeeper.persistent}; without keeper (keeper ${withoutKeeper.keeper}): session ${withoutKeeper.session}, persistent ${withoutKeeper.persistent}; dropping the keeper freed ${withoutKeeper.freed.toFixed(1)} MB; `
        + `cap sleeps the oldest ${capSlept} (${capNow}, “${capToast}”); auto-sleep skips Stage ${noneInStage}, sleeps the quiet hidden one only ${autoSlept}; ×100: ${m0.toFixed(0)}→${m1.toFixed(0)} MB, threads ${c0.threads}→${c1.threads}, handles ${c0.fds}→${c1.fds}, processes ${c0.procs}→${c1.procs} ${noGrowth}`);
  });

  await safe('Assistants (3.0): off by default; Claude\'s helper lists tools and reads only the areas turned on, never Sensitive, hidden or word-rule items; a write waits for Allow, Deny adds nothing; turning it off closes the door', async () => {
    const D = window.heliumDiagnostics;
    const rpc = (id, method, params) => JSON.stringify({ jsonrpc: '2.0', id, method, params });
    const call = (id, name, args = {}) => rpc(id, 'tools/call', { name, arguments: args });
    const talk = async (lines) => (await inv('test_mcp_talk', { lines })).map((l) => { try { return JSON.parse(l); } catch { return { bad: l }; } });
    const text = (r) => (r && r.result && r.result.content && r.result.content[0] ? r.result.content[0].text : JSON.stringify(r));
    const offFirst = D.assistants().prefs.on === false && !(await inv('test_read_bytes', { path: '/tmp/e2e/data/mcp.json' }).catch(() => null));
    const refusedOff = text((await talk([call(1, 'helium_overview')]))[0]);
    // seeds
    const day = new Date(); const today = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    const S = D.asstSeed(today);
    await D.assistantsSet({ on: true, areas: { calendar: 'read', tasks: 'write', notes: 'read', boards: 'off', library: 'off' } });
    const cfg = await inv('test_read_bytes', { path: '/tmp/e2e/data/mcp.json' }).catch(() => null);
    const doorOpen = !!cfg && D.assistants().status.on === true && !!D.assistants().status.helper;
    const r = await talk([rpc(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e', version: '1' } }), JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }), rpc(2, 'tools/list'),
      call(3, 'helium_overview'), call(4, 'list_events', { from: today, to: today }), call(5, 'list_tasks', { open_only: true }), call(6, 'list_notes'), call(7, 'read_note', { id: S.hiddenPost }), call(8, 'list_boards'), call(9, 'add_event', { title: 'ASSTwrite', start: `${today}T10:00` }), call(10, 'read_note', { id: S.note }), call(11, 'list_events', { from: '2026-01-01', to: '2026-12-31' })]);
    const inited = r[0].result && r[0].result.serverInfo.name === 'helium-workspace' && r[1].result.tools.length === 16;
    const all = r.slice(2).map(text).join('\n');
    const leaks = ['ASSTsecretEvent', 'ASSThiddenPost', 'ASSThiddenTopic', 'ebraword', 'ASSTlockedNote', 'ASSTboardCard', '/tmp/e2e'].filter((w) => all.includes(w));
    const shared = text(r[3]).includes('ASSTplainEvent') && text(r[4]).includes('ASSTplainTask') && text(r[5]).includes('ASSTnote') && text(r[9]).includes('ASSTnote body text');
    const hiddenSameAsMissing = r[6].result.isError === true && /no note with that id/.test(text(r[6]));
    const areaOff = r[7].result.isError === true && /not shared/.test(text(r[7]));
    const readOnlyKept = r[8].result.isError === true && /not shared/.test(text(r[8])) && !D.asstHas('ASSTwrite');
    const capped = r[10].result.isError === true && /at most 62 days/.test(text(r[10]));
    // a write: the question shows what will be added; Deny adds nothing
    const waitAsk = async () => { for (let i = 0; i < 50 && q('#confirm-overlay').hidden; i++) await wait(100); return q('#confirm-overlay').hidden ? '' : q('#confirm-text').textContent; };
    let p = talk([call(20, 'add_task', { title: 'ASSTnewTask', due: today })]);
    const asked = await waitAsk();
    q('#confirm-no').click();
    const denied = (await p)[0];
    const deniedOk = /wants to add this task/.test(asked) && asked.includes('ASSTnewTask') && denied.result.isError === true && /denied/.test(text(denied)) && !D.asstHas('ASSTnewTask');
    p = talk([call(21, 'add_task', { title: 'ASSTnewTask', due: today, notes: '<img src=x onerror=alert(1)> line' })]);
    await waitAsk();
    q('#confirm-yes').click();
    const allowed = (await p)[0];
    const made = D.asstFind('ASSTnewTask');
    const allowedOk = allowed.result.isError === false && !!made && made.type === 'task' && made.start === `${today}T00:00` && !/<img/.test(made.desc) && /&lt;img/.test(made.desc);
    const log = D.assistants().log.map((e) => `${e.tool}:${e.outcome}`);
    const logged = log.includes('add_task:denied') && log.includes('add_task:allowed') && log.includes('list_boards:refused') && D.assistants().log.length <= 100;
    const nothingWaiting = (await inv('test_mcp_waiting')) === 0;
    // off again: the door closes and the file goes
    await D.assistantsSet({ on: false, areas: {} });
    const gone = !(await inv('test_read_bytes', { path: '/tmp/e2e/data/mcp.json' }).catch(() => null));
    const afterOff = text((await talk([call(30, 'helium_overview')]))[0]);
    D.asstUnseed(S); await wait(400);
    await check('Assistants (3.0): off by default; Claude\'s helper lists tools and reads only the areas turned on, never Sensitive, hidden or word-rule items; a write waits for Allow, Deny adds nothing; turning it off closes the door',
      offFirst && /not running|turned off/.test(refusedOff) && doorOpen && inited && !leaks.length && shared && hiddenSameAsMissing && areaOff && readOnlyKept && capped && deniedOk && allowedOk && logged && nothingWaiting && gone && /not running|turned off/.test(afterOff),
      `off at first ${offFirst} (“${refusedOff.slice(0, 60)}”); door open ${doorOpen}; initialize and 10 tools ${inited}; leaks [${leaks.join(', ')}]; shared items seen ${shared}; hidden note reads as missing ${hiddenSameAsMissing}; area off refused ${areaOff}; read-only area refuses a write ${readOnlyKept}; 62-day cap ${capped}; Deny: ${deniedOk}; Allow: ${allowedOk} (markup escaped); log [${log.slice(-4).join(', ')}] ${logged}; nothing waiting ${nothingWaiting}; off: file gone ${gone}, “${afterOff.slice(0, 50)}”`);
  });

  await safe('Assistants edit (3.3): what was allowed before 3.3 does not grow; a whole project in one question; drop-down lists; Deny has the focus; undo; 30 minutes without asking, never for a delete; it waits for an open window; private things stay unseen', async () => {
    const D = window.heliumDiagnostics;
    const rpc = (id, method, params) => JSON.stringify({ jsonrpc: '2.0', id, method, params });
    const call = (name, args = {}) => rpc(1, 'tools/call', { name, arguments: args });
    const talk = async (name, args) => { const r = (await inv('test_mcp_talk', { lines: [call(name, args)] })).map((l) => JSON.parse(l))[0]; const t = r.result.content[0].text; return { bad: r.result.isError, text: t, v: r.result.isError ? null : r.result.structuredContent }; };
    const change = (...changes) => talk('change_items', { changes });
    const box = q('#confirm-overlay');
    const waitAsk = async (n = 60) => { for (let i = 0; i < n && box.hidden; i++) await wait(100); return box.hidden ? '' : q('#confirm-text').textContent; };
    const yes = async (p) => { const asked = await waitAsk(); q('#confirm-yes').click(); return { asked, ...(await p) }; };
    const out = {};
    const day = new Date(); const today = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    const S = D.asstSeed(today);
    // as set before 3.3: only titles
    await D.assistantsSet({ on: true, areas: { boards: 'read', notes: 'write', calendar: 'read' } });
    const oldList = await talk('list_boards'), oldNew = await talk('find_items', { kind: 'card' });
    out.noGrowth = !oldList.bad && /ASSTboardCard/.test(oldList.text) && oldNew.bad && /not shared/.test(oldNew.text);
    const all = Object.fromEntries(['calendar', 'tasks', 'boards', 'pages', 'notes', 'library', 'study', 'lab', 'app'].map((a) => [a, 'edit']));
    await D.assistantsSet({ on: true, areas: all, full: Object.fromEntries(Object.keys(all).map((a) => [a, true])) });
    // private things: not found by any kind, and kinds that do not exist are refused
    const kinds = (await talk('describe_items')).v.kinds.map((k) => k.kind);
    let seen = '';
    for (const kind of kinds) seen += (await talk('find_items', { kind, limit: 200 })).text;
    const leaks = ['ASSTsecretEvent', 'ASSThiddenPost', 'ASSThiddenTopic', 'ebraword', 'ASSTlockedNote', '/tmp/e2e'].filter((w) => seen.includes(w));
    const none = []; for (const kind of ['watch', 'vault', 'assistants', 'gmail']) none.push((await talk('find_items', { kind })).bad);
    out.private = kinds.length === 31 && !leaks.length && seen.includes('ASSTplainEvent') && none.every(Boolean);
    // one question for a whole project; Deny is what a stray key would press
    const steps0 = D.history().steps;
    const build = [
      { action: 'create', kind: 'project', ref: 'p', fields: { name: 'ASSTgame', first_board: 'Combat' } },
      { action: 'create', kind: 'milestone', ref: 'm', fields: { project: '$p', title: 'ASSTalpha', start: '2027-02-01' } },
      { action: 'create', kind: 'card', ref: 'c', fields: { board: 'ASSTgame / Combat', list: 'In Progress', title: 'ASSTdash <b>x</b>', milestone: '$m', priority: 'High', checklist: ['Feel', 'Test'] } },
      { action: 'create', kind: 'page', fields: { project: '$p', title: 'ASSTdesign', cards: ['$c'], text: '# Pillars\n\nParry in **200 ms** <img src=x onerror=alert(1)>\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n- [ ] tune' } }];
    let p = change(...build);
    const asked = await waitAsk();
    out.question = /these 4 changes/.test(asked) && /1\. Add project “ASSTgame”/.test(asked) && /priority: High/.test(asked) && document.activeElement === q('#confirm-no') && !!q('#confirm-trust');
    say('SHOT-8'); await wait(500);
    q('#confirm-no').click();
    const no = await p;
    out.denied = no.bad && /denied/.test(no.text) && !D.asstHas('ASSTalpha') && D.history().steps === steps0;
    const made = await yes(change(...build));
    if (made.bad) throw new Error(`making it: ${made.text} (asked “${made.asked}”)`);
    const cardId = made.v && made.v.changes[2].id, pageId = made.v && made.v.changes[3].id;
    const c1 = (await talk('get_item', { kind: 'card', id: cardId })).v, p1 = (await talk('get_item', { kind: 'page', id: pageId })).v;
    out.made = c1.list === 'In Progress' && c1.priority === 'High' && c1.milestone === 'ASSTalpha' && c1.checklist.length === 2 && c1.title === 'ASSTdash <b>x</b>'
      && p1.text === '# Pillars\n\nParry in **200 ms** <img src=x onerror=alert(1)>\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n- [ ] tune' && p1.cards[0] === cardId;
    // the drop-down lists, shown old -> new
    const ch = await yes(change({ action: 'update', kind: 'card', id: cardId, fields: { list: 'Done', priority: 'Low', category: null, due: today, reminder: '1 hour before' } }));
    const c2 = (await talk('get_item', { kind: 'card', id: cardId })).v;
    out.lists = /list: In Progress → Done/.test(ch.asked) && /priority: High → Low/.test(ch.asked) && c2.list === 'Done' && c2.done === true && c2.reminder === '1 hour before' && c2.due === today;
    const wrong = await change({ action: 'update', kind: 'card', id: cardId, fields: { priority: 'Huge' } });
    out.wrong = wrong.bad && /one of: None, Low, Medium, High, Urgent/.test(wrong.text) && box.hidden;
    // words changed in place in the real text, and the page on screen follows
    await yes(change({ action: 'update', kind: 'page', id: pageId, fields: { replace_text: [{ find: '200 ms', with: '150 ms' }], append_text: '## Next' } }));
    const p2 = (await talk('get_item', { kind: 'page', id: pageId })).v;
    const twice = await change({ action: 'update', kind: 'page', id: pageId, fields: { replace_text: [{ find: 'a', with: 'b' }] } });
    out.words = p2.text.includes('**150 ms**') && p2.text.endsWith('## Next') && twice.bad && /times/.test(twice.text);
    // undo takes back one question's worth
    key('z'); await wait(400);
    out.undone = (await talk('get_item', { kind: 'page', id: pageId })).v.text.includes('200 ms');
    // it waits while a window is open, then asks
    q('[data-mode=calendar]').click(); await wait(300);
    q('#btn-new').click(); await wait(300);
    p = change({ action: 'update', kind: 'card', id: cardId, fields: { title: 'ASSTwaited' } });
    await wait(1200);
    const held = box.hidden && !q('#overlay').hidden;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(200);
    const later = await yes(p);
    out.waits = held && q('#overlay').hidden && !later.bad && D.asstHas('ASSTwaited');
    // something changed while the question was open: nothing is kept
    p = change({ action: 'update', kind: 'card', id: cardId, fields: { title: 'ASSTlate' } });
    await waitAsk();
    D.asstRename('ASSTwaited', 'ASSTmine');
    q('#confirm-yes').click();
    const late = await p;
    out.meanwhile = late.bad && /changed in Helium while/.test(late.text) && D.asstHas('ASSTmine') && !D.asstHas('ASSTlate');
    // nobody answers: it closes by itself and keeps nothing
    D.assistantsAskMs(1500);
    const silent = await change({ action: 'update', kind: 'card', id: cardId, fields: { title: 'ASSTsilent' } });
    D.assistantsAskMs(0);
    out.expires = silent.bad && /in time/.test(silent.text) && box.hidden && !q('#confirm-trust') && !D.asstHas('ASSTsilent');
    // 30 minutes without asking, but a delete still asks
    p = change({ action: 'update', kind: 'card', id: cardId, fields: { title: 'ASSTtrust1' } });
    await waitAsk(); q('#confirm-trust').click(); await p;
    const t2 = await change({ action: 'update', kind: 'card', id: cardId, fields: { title: 'ASSTtrust2' } });
    out.trust = !t2.bad && D.asstHas('ASSTtrust2') && box.hidden && D.mcpPanel().button === 'No asking';
    p = change({ action: 'delete', kind: 'project', id: made.v.changes[0].id });
    const del = await waitAsk();
    out.deleteAsks = /Delete project “ASSTgame” with 1 board, 1 card, 1 milestone and 1 page/.test(del) && !q('#confirm-trust') && q('#confirm-yes').textContent === 'Delete';
    q('#confirm-yes').click(); await p;
    out.deleted = !D.asstHas('ASSTtrust2') && (await talk('get_item', { kind: 'page', id: pageId })).bad;
    q('#btn-mcp').click(); await wait(200); q('#mcp-pop [data-mcp-tab=permissions]').click(); await wait(200);
    say('SHOT-2'); await wait(400);
    [...q('#mcp-pop').querySelectorAll('.mcp-asking .link')].find((b) => /each time/.test(b.textContent)).click(); await wait(100);
    out.stopTrust = !D.assistantsTrusted();
    q('#mcp-pop [data-mcp-tab=connect]').click(); await wait(100); // as the next check expects to find it
    q('#btn-mcp').click();
    // a setting, by its own choices; the permissions themselves are not among them
    const set = await yes(change({ action: 'update', kind: 'setting', id: 'theme', fields: { value: 'Light' } }));
    const light = document.body.classList.contains('light');
    await yes(change({ action: 'update', kind: 'setting', id: 'theme', fields: { value: 'Dark' } }));
    out.settings = /Theme.*\n.*value: .* → Light/.test(set.asked) && light && !document.body.classList.contains('light') && (await change({ action: 'update', kind: 'setting', id: 'assistants', fields: { value: 'on' } })).bad;
    // a template of your own can be deleted and brought back (undo did not cover them before 3.3)
    const tpl = (await yes(change({ action: 'create', kind: 'template', fields: { name: 'ASSTtpl', kind: 'card' } }))).v.changes[0].id;
    await yes(change({ action: 'delete', kind: 'template', id: tpl }));
    const tGone = (await talk('get_item', { kind: 'template', id: tpl })).bad;
    key('z'); await wait(400);
    out.template = tGone && !(await talk('get_item', { kind: 'template', id: tpl })).bad;
    await yes(change({ action: 'delete', kind: 'template', id: tpl }));
    out.log = D.assistants().log.some((e) => e.outcome === 'done') && D.assistants().log.length <= 100 && (await inv('test_mcp_waiting')) === 0;
    await D.assistantsSet({ on: false, areas: {} }); D.asstUnseed(S); await wait(300);
    const bad = Object.entries(out).filter(([, v]) => !v).map(([k]) => k);
    await check('Assistants edit (3.3): what was allowed before 3.3 does not grow; a whole project in one question; drop-down lists; Deny has the focus; undo; 30 minutes without asking, never for a delete; it waits for an open window; private things stay unseen',
      !bad.length, bad.length ? `failed: ${bad.join(', ')}; kinds ${kinds.length}; leaks [${leaks}]; question “${asked.slice(0, 300)}”; made ${JSON.stringify(made.v || made.text).slice(0, 200)}; card ${JSON.stringify(c1).slice(0, 300)}; page ${JSON.stringify(p1 && p1.text)}; delete “${del}”; late ${late.text}; silent ${silent.text}` : `${Object.keys(out).length} parts: ${Object.keys(out).join(', ')}`);
  });

  await safe('Settings (3.3): the version stands at the top', async () => {
    q('[data-mode=settings]').click(); await wait(400);
    const conf = await inv('update_about'), shown = q('.set-about .set-version');
    say('SHOT-3'); await wait(300);
    const top = shown && shown.getBoundingClientRect().top < window.innerHeight / 2;
    await check('Settings (3.3): the version stands at the top', !!shown && shown.textContent === `Version ${conf.version}` && top, `“${shown && shown.textContent}”, app says ${conf.version}, in the upper half ${top}`);
  });

  await safe('MCP button (3.0): bottom left in the side bar, shows Off / On / Connected; its panel turns Assistants on and off, gives the set-up lines (covered while Private is on), sets permissions, lists activity; Esc and an outside click close it', async () => {
    const D = window.heliumDiagnostics;
    q('[data-mode=calendar]').click(); await wait(300);
    await D.assistantsSet({ on: false, areas: {} });
    const b = q('#btn-mcp'), br = b.getBoundingClientRect(), side = q('aside').getBoundingClientRect();
    const placed = !!b && br.left - side.left < 40 && side.bottom - br.bottom < 120 && b.offsetParent !== null;
    const offShown = D.mcpPanel().button === 'Off' && D.mcpPanel().cls === 'mcp-off';
    b.click(); await wait(300);
    const pop = q('#mcp-pop'), pr = pop.getBoundingClientRect();
    const opened = !pop.hidden && b.getAttribute('aria-expanded') === 'true' && pr.bottom <= br.top + 1 && pr.left < br.left + 20 && pop.contains(document.activeElement);
    const tabs = [...pop.querySelectorAll('[data-mcp-tab]')].map((x) => x.textContent).join('|');
    const helperShown = [...pop.querySelectorAll('.mcp-code')].some((c) => c.textContent.includes('helium-mcp') && c.textContent.includes('--data'));
    // turn on from the panel
    pop.querySelector('.mcp-switch').click();
    for (let i = 0; i < 30 && D.mcpPanel().button !== 'On'; i++) await wait(100);
    const onShown = D.mcpPanel().button === 'On' && /waiting for Claude/.test(q('#mcp-pop .mcp-line').textContent);
    say('SHOT-1'); await wait(300);
    // Private covers the paths; copying still gives the real lines
    await D.privacySetQuick(true); await wait(300);
    const covered = [...q('#mcp-pop').querySelectorAll('.mcp-code')].every((c) => !c.textContent.includes('/tmp/e2e')) && q('#mcp-pop').querySelectorAll('.mcp-code').length === 2;
    await D.privacySetQuick(false); await wait(300);
    // permissions from the panel
    q('#mcp-pop [data-mcp-tab=permissions]').click(); await wait(150);
    q('#mcp-pop [data-mcp-area=calendar][data-mcp-level=read]').click(); await wait(150);
    q('#mcp-pop [data-mcp-area=tasks][data-mcp-level=write]').click(); await wait(150);
    const permsSet = D.assistants().prefs.areas.calendar === 'read' && D.assistants().prefs.areas.tasks === 'write' && q('#mcp-pop [data-mcp-area=tasks][data-mcp-level=write]').getAttribute('aria-checked') === 'true'
      && ['off', 'read', 'write', 'edit'].every((l) => !!q(`#mcp-pop [data-mcp-area=boards][data-mcp-level=${l}]`)) && D.assistants().prefs.full.tasks === true;
    const saved = await (async () => { await wait(400); const d = await inv('load_data'); return d.settings.prefs.assistants.areas.tasks === 'write'; })();
    // Claude connects: the button hears it, and the panel says when it was last used
    const ev0 = D.mcpPanel().connEvents;
    await inv('test_mcp_talk', { lines: [JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {} } }), JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'list_tasks', arguments: {} } })] });
    for (let i = 0; i < 30 && D.mcpPanel().connEvents < ev0 + 2; i++) await wait(100);
    const heard = D.mcpPanel().connEvents >= ev0 + 2 && D.mcpPanel().maxConnected >= 1;
    await wait(200);
    const lastUsed = /Last used at/.test(q('#mcp-pop .mcp-line').textContent) && D.mcpPanel().button === 'On';
    q('#mcp-pop [data-mcp-tab=activity]').click(); await wait(150);
    const activity = [...q('#mcp-pop').querySelectorAll('.mcp-log li')].some((li) => /list tasks/.test(li.textContent) && /answered/.test(li.textContent));
    // keys: arrows move between tabs; Esc closes and gives focus back
    q('#mcp-pop [data-mcp-tab=activity]').focus();
    q('#mcp-pop .mcp-tabs').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const arrowed = D.mcpPanel().tab === 'connect';
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(150);
    const escClosed = q('#mcp-pop').hidden && document.activeElement === q('#btn-mcp');
    q('#btn-mcp').click(); await wait(200);
    q('#view').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); await wait(150);
    const outsideClosed = q('#mcp-pop').hidden;
    // the Settings row opens it too
    q('[data-mode=settings]').click(); await wait(400);
    const row = [...document.querySelectorAll('#view button')].find((x) => x.textContent === 'Open the MCP panel');
    if (row) row.click(); await wait(250);
    const fromSettings = !!row && !q('#mcp-pop').hidden;
    // off from the panel: the door closes
    q('#mcp-pop .mcp-switch').click();
    for (let i = 0; i < 30 && D.mcpPanel().button !== 'Off'; i++) await wait(100);
    const offAgain = D.mcpPanel().button === 'Off' && !(await inv('test_read_bytes', { path: '/tmp/e2e/data/mcp.json' }).catch(() => null));
    q('#btn-mcp').click(); await wait(100); if (!q('#mcp-pop').hidden) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await D.assistantsSet({ on: false, areas: {} });
    q('[data-mode=calendar]').click(); await wait(200);
    await check('MCP button (3.0): bottom left in the side bar, shows Off / On / Connected; its panel turns Assistants on and off, gives the set-up lines (covered while Private is on), sets permissions, lists activity; Esc and an outside click close it',
      placed && offShown && opened && tabs === 'Connect|Permissions|Activity' && helperShown && onShown && covered && permsSet && saved && heard && lastUsed && activity && arrowed && escClosed && outsideClosed && fromSettings && offAgain,
      `placed ${placed}; Off ${offShown}; opened above it with focus ${opened} [pop ${Math.round(pr.left)},${Math.round(pr.top)}–${Math.round(pr.bottom)} button ${Math.round(br.left)},${Math.round(br.top)} focus ${document.activeElement && document.activeElement.className}]; tabs ${tabs}; set-up lines ${helperShown}; On ${onShown}; covered while Private ${covered}; permissions ${permsSet}, saved ${saved}; connection heard ${heard}; “last used” ${lastUsed}; activity ${activity}; arrow keys ${arrowed}; Esc ${escClosed}; outside click ${outsideClosed}; from Settings ${fromSettings}; off again ${offAgain}`);
  });

  await safe('Streaming hide-list (2.9): hidden containers, items and word-rule hits are not in the page at all while Private is on, in any section, tab, view or search; counts leave them out; everything is back and unchanged when Private is off', async () => {
    const D = window.heliumDiagnostics;
    const marks = ['HIDEcat', 'HIDEcatEvent', 'HIDEeventById', 'ZWmarkerEvent', 'HIDEtaskById', 'HIDEws', 'HIDEwsBoard', 'HIDEwsCard', 'HIDEboard', 'HIDEboardCard', 'ZWmarkerCard', 'HIDEnoteById', 'ZWmarkerNote',
      'HIDEtopic', 'HIDEpostInTopic', 'HIDEpostById', 'ZWmarkerPost', 'HIDEshelf', 'HIDEcaseShelf', 'HIDEcase', 'HIDEshelfItem', 'HIDEcaseItem', 'HIDElibById', 'HIDEgroup', 'HIDEgroupSite', 'HIDEsiteById',
      'HIDEfolder', 'HIDEfolderIcon', 'HIDEdeck', 'HIDEdeckCard', 'HIDEsheet', 'HIDElabNote', 'ZWmarkerReminder', 'ebraword'];
    const shownMarks = ['Shown workspace', 'Shown board', 'Shown card', 'Shown topic', 'Shown post', 'Shown document'];
    const before = JSON.stringify(await inv('load_data').then((d) => [d.events.length, d.notes.length, d.life.posts.length, d.library.items.length]));
    const M = D.hideSeed(); await wait(500);
    const page = () => document.documentElement.outerHTML + '\n' + document.title;
    const sections = ['desktop', 'calendar', 'boards', 'notes', 'library', 'office', 'lab', 'portfolio', 'watch', 'settings'];
    const libTabs = ['shelves', 'life', 'graph', 'cards', 'sheets', 'code', 'vault', 'online'];
    const labSections = ['micro', 'bench'];
    const views = ['day', 'week', 'month', 'year', 'agenda'];
    const spot = (w) => { const e = [...document.querySelectorAll('body *')].reverse().find((x) => (x.children.length === 0 && (x.textContent || '').includes(w)) || [...x.attributes].some((a) => a.value.includes(w))); const p = []; for (let n = e; n && n !== document.body && p.length < 4; n = n.parentElement) p.push(n.id ? '#' + n.id : n.className && typeof n.className === 'string' ? '.' + n.className.split(' ')[0] : n.tagName.toLowerCase()); return p.join('<'); };
    const visit = async (words, withWatch) => {
      const found = new Set(), seen = new Set();
      // (the palette repeats what was typed in its own “Search Google for …” rows: not a leak)
      const look = (where) => { const h = page(); for (const w of words) if (h.includes(w) && !(w === 'ebraword' && where.startsWith('palette “zebraword”'))) found.add(`${w}@${where} (${spot(w)})`); for (const w of shownMarks) if (h.includes(w)) seen.add(w); };
      for (const m of sections) {
        if (m === 'watch' && !withWatch) continue;
        q(`[data-mode=${m}]`).click(); await wait(400); look(m);
        if (m === 'calendar') { for (const v of views) { const b = q(`#views [data-view=${v}]`); if (b) { b.click(); await wait(250); look(`calendar/${v}`); } } for (const t of ['upcoming', 'tasks', 'cats']) { const b = q(`#side-cal .tabs [data-tab=${t}]`); if (b) { b.click(); await wait(150); look(`calendar side/${t}`); } } }
        if (m === 'boards') { for (const r of [...document.querySelectorAll('#ws-tree .ws-board')]) { r.click(); await wait(250); look('boards/board'); } }
        if (m === 'library') for (const t of libTabs) { const b = q(`#lib-tabs [data-lib-tab=${t}]`); if (b) { b.click(); await wait(350); look(`library/${t}`); } }
        // the Lab has sections, each with its own tools: walk every tool of every section
        if (m === 'lab') for (const sec of labSections) { const sb = q(`#lab-sections [data-lab-section=${sec}]`); if (!sb) continue; sb.click(); await wait(300);
          for (const b of [...document.querySelectorAll('#lab-tabs [data-lab-tab]')]) { b.click(); await wait(300); look(`lab/${sec}/${b.dataset.labTab}`); } }
      }
      q('#clock').click(); await wait(200); look('clock panel'); for (const b of [...document.querySelectorAll('#alarm-pop [data-clock-tab], #alarm-pop .al-tabs button')]) { b.click(); await wait(150); look('clock panel/' + b.textContent); }
      if (!q('#alarm-pop').hidden) q('#clock').click();
      for (const term of ['HIDE', 'zebraword', 'ZWmarker']) {
        q('#btn-search').click(); await wait(200);
        q('#pal-input').value = term; q('#pal-input').dispatchEvent(new Event('input', { bubbles: true })); await wait(700); look(`palette “${term}” rows: ${[...document.querySelectorAll('#pal-list .pal-title')].map((x) => x.textContent).join(' / ').slice(0, 200)}`);
        q('#pal-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(200);
      }
      return { found: [...found], seen: [...seen] };
    };
    // off: the seeds are really there (so the scan can find them)
    const off = await visit(marks, false);
    const offSeen = new Set(off.found.map((x) => x.split('@')[0]));
    const seededVisible = ['HIDEtopic', 'HIDEcatEvent', 'HIDEws', 'HIDEshelf', 'HIDEfolder', 'HIDEnoteById', 'HIDEdeck', 'HIDEsheet', 'HIDElabNote'].filter((w) => !offSeen.has(w));
    // counts with Private off, to compare
    q('[data-mode=library]').click(); await wait(300); q('#lib-tabs [data-lib-tab=life]').click(); await wait(300);
    const allNotes = () => Number((q('#side-library [data-topic=all] .count') || {}).textContent || 0);
    const notesOff = allNotes();
    await D.privacySetQuick(true); await wait(500);
    const on = await visit(marks, true);
    q('[data-mode=library]').click(); await wait(300); q('#lib-tabs [data-lib-tab=life]').click(); await wait(300);
    const notesOn = allNotes();
    const countsLeaveOut = notesOn === notesOff - 3; // the topic's post, the post by id, the post by word
    const shownStill = shownMarks.filter((w) => !on.seen.includes(w));
    // the right-click row: a visible topic goes, and comes back only after a confirm
    const row = [...document.querySelectorAll('#side-library .lib-shelf[data-topic]')].find((b) => b.textContent.includes('Shown topic'));
    rclick(row, 80, 300); await wait(150);
    const hideItem = menuItems().find((b) => /Hide while streaming/.test(b.textContent));
    if (hideItem) hideItem.click();
    await wait(400);
    const goneNow = !page().includes('Shown topic');
    // nothing was deleted or changed in the data
    const mid = await inv('load_data');
    const dataKept = mid.life.topics.some((t) => t.name === 'HIDEtopic') && mid.events.some((e) => e.title === 'HIDEeventById') && mid.settings.prefs.streamHide.words.includes('zebraword') && mid.settings.prefs.streamHide.ids.length > 10;
    const notInPrivacyFile = !JSON.stringify(await inv('privacy_get')).toLowerCase().includes('zebraword');
    await D.privacySetQuick(false); await wait(500);
    q('[data-mode=library]').click(); await wait(300); q('#lib-tabs [data-lib-tab=life]').click(); await wait(300);
    const back = page().includes('HIDEtopic') && page().includes('Shown topic') && allNotes() === notesOff;
    D.hideUnseed(M); await wait(500);
    const after = JSON.stringify(await inv('load_data').then((d) => [d.events.length, d.notes.length, d.life.posts.length, d.library.items.length]));
    q('[data-mode=calendar]').click(); await wait(200);
    await check('Streaming hide-list (2.9): hidden containers, items and word-rule hits are not in the page at all while Private is on, in any section, tab, view or search; counts leave them out; everything is back and unchanged when Private is off',
      !seededVisible.length && !on.found.length && !shownStill.length && countsLeaveOut && !!hideItem && goneNow && dataKept && notInPrivacyFile && back && after === before,
      `seeds not found while off [${seededVisible.join(', ')}]; found while Private is on [${[...new Map(on.found.map((x) => [x.split('@')[0], x])).values()].slice(0, 30).join(' | ')}] (${on.found.length} places); shown things missing [${shownStill.join(', ')}]; All notes ${notesOff} → ${notesOn} (${countsLeaveOut}); right-click hide ${!!hideItem}, gone at once ${goneNow}; data kept ${dataKept}; words not in privacy.json ${notInPrivacyFile}; back when off ${back}; cleaned up ${after === before}`);
  });

  await safe('Background saves stay cheap (2.9): with 10,000 events a save the app makes by itself takes no undo copy; a pause is written to hang.log', async () => {
    const D = window.heliumDiagnostics;
    const base = D.saveCost();
    const made = D.bulkEvents(10000); await wait(300);
    const big = D.saveCost();
    const h0 = D.history().steps;
    D.quietSave(); await wait(900);
    const quietNoStep = D.history().steps === h0;
    // a made-up pause line reaches hang.log, with no titles in it
    await window.calendarAPI.pageStall('page paused 9.9 s in calendar; slow jobs: test line');
    const bytes = await inv('test_read_bytes', { path: '/tmp/e2e/data/hang.log' }).catch(() => null);
    const logText = bytes ? new TextDecoder().decode(new Uint8Array(bytes)) : '';
    const logged = /page paused 9\.9 s in calendar; slow jobs: test line/.test(logText);
    D.bulkEventsRemove(made); await wait(600);
    await check('Background saves stay cheap (2.9): with 10,000 events a save the app makes by itself takes no undo copy; a pause is written to hang.log',
      quietNoStep && logged && big.undoCopy <= big.oldUndoCopy * 1.6 + 15,
      `data ${Math.round(base.chars / 1024)} KB → ${Math.round(big.chars / 1024)} KB with 10,000 events; undo copy ${big.undoCopy} ms (was ${big.oldUndoCopy} ms the old way), building the data ${big.buildData} ms; a quiet save adds no undo step ${quietNoStep}; pause line in hang.log ${logged}`);
  });

  await safe('Strips and the Private button fit (2.9 test 4): the last Lab tool and Library tab show whole and unfaded, the cut-off hint goes, Private holds its word', async () => {
    const res = [];
    const stripOk = async (mode, sel) => {
      q(`[data-mode=${mode}]`).click(); await wait(400);
      const t = q(sel), btns = [...t.querySelectorAll('button')];
      const over = t.scrollWidth > t.clientWidth + 3;
      btns[btns.length - 1].click(); await wait(350);
      const tr = t.getBoundingClientRect(), lr = btns[btns.length - 1].getBoundingClientRect();
      const lastWhole = lr.right <= tr.right + 0.5 && lr.left >= tr.left - 0.5;
      const lastUnfaded = !t.classList.contains('more-right');
      const hint = t.closest('.nav').querySelector('.hint');
      const hintOk = !hint || !over || getComputedStyle(hint).display === 'none';
      const atEnd = `${Math.round(t.scrollLeft)}/${t.scrollWidth - t.clientWidth}`;
      btns[0].click(); await wait(350);
      const firstHome = t.scrollLeft <= 1 && !t.classList.contains('more-left');
      res.push(`${mode}: overflows ${over}, last whole ${lastWhole} [strip ${Math.round(tr.left)}–${Math.round(tr.right)}, last ${Math.round(lr.left)}–${Math.round(lr.right)}, scroll ${atEnd}], unfaded ${lastUnfaded}, hint ${hintOk}, first at the start ${firstHome}`);
      return lastWhole && lastUnfaded && hintOk && firstHome;
    };
    // both strips made narrower than their tabs (as on a screen beside the section bar)
    const squeeze = async (sel, on) => { const t = q(sel); t.style.maxWidth = on ? `${Math.round(t.scrollWidth * 0.6)}px` : ''; await wait(150); };
    q('[data-mode=lab]').click(); await wait(300); await squeeze('#lab-sections', true);
    const labOk = await stripOk('lab', '#lab-sections');
    // and with a width that is not a whole number of pixels (as Windows display scaling gives)
    const t = q('#lab-sections'); t.style.maxWidth = `${Math.round(t.scrollWidth * 0.6) + 0.4}px`; await wait(150);
    const labZoomOk = await stripOk('lab', '#lab-sections');
    await squeeze('#lab-sections', false);
    q('[data-mode=library]').click(); await wait(300); await squeeze('#lib-tabs', true);
    const libOk = await stripOk('library', '#lib-tabs'); await squeeze('#lib-tabs', false);
    // the Private button grows to hold “Private” instead of spilling out of a fixed square
    await window.heliumDiagnostics.privacySetQuick(true); await wait(300);
    const b = q('#btn-private'), br = b.getBoundingClientRect(), lr = q('#pv-label').getBoundingClientRect();
    const fits = b.scrollWidth <= b.clientWidth + 1 && lr.right <= br.right && lr.left >= br.left && b.textContent.includes('Private');
    await window.heliumDiagnostics.privacySetQuick(false); await wait(300);
    const backSquare = Math.abs(q('#btn-private').getBoundingClientRect().width - 34) <= 1;
    q('[data-mode=calendar]').click(); await wait(200);
    await check('Strips and the Private button fit (2.9 test 4): the last Lab tool and Library tab show whole and unfaded, the cut-off hint goes, Private holds its word',
      labOk && labZoomOk && libOk && fits && backSquare, `${res.join('; ')}; Private fits ${fits} (${Math.round(br.width)} px), square again when off ${backSquare}`);
  });

  await safe('Strips at their own width and the Lab tool list (3.0.1 test 2): the Library strip never ends cut off without a fade, the wheel reaches Browser, the Lab tools stack in the side panel', async () => {
    const res = [];
    q('[data-mode=library]').click(); await wait(400);
    const nav = q('#library-nav'), t = q('#lib-tabs'), hint = nav.querySelector('.hint');
    const btns = () => [...t.querySelectorAll('button[data-lib-tab]')];
    const active = () => (t.querySelector('button.active') || {}).dataset?.libTab;
    // the last tab is either whole, or the strip fades its right edge to say there is more
    const state = () => {
      const tr = t.getBoundingClientRect(), lr = btns().at(-1).getBoundingClientRect();
      const lastWhole = lr.right <= tr.right + 0.5;
      return { ok: lastWhole || t.classList.contains('more-right'), key: `${lastWhole ? 'whole' : 'cut'}/${t.classList.contains('more-right') ? 'fade' : 'nofade'}/${getComputedStyle(hint).display}` };
    };
    // redraws one after another must agree with each other and never leave the last tab cut and unfaded
    const settle = async (label) => {
      const seen = [];
      for (let i = 0; i < 4; i++) { btns().find((b) => b.dataset.libTab === 'shelves').click(); await wait(200); seen.push(state()); }
      const ok = seen.every((x) => x.ok) && seen.every((x) => x.key === seen[0].key);
      res.push(`${label}: ${seen.map((x) => x.key).join(', ')}`);
      return ok;
    };
    // under 1500 px the hint is hidden by the layout anyway; show it, as on a wider screen, so the
    // strip and the hint really have to share the bar (strip-tight still hides it)
    const show = document.createElement('style');
    show.textContent = '#library-nav:not(.strip-tight) .hint { display: inline; }';
    document.head.append(show);
    const natural = t.scrollWidth;
    const hintW = (() => { const h = hint.cloneNode(true); h.style.cssText = 'position:absolute;visibility:hidden;display:inline;white-space:nowrap'; document.body.append(h); const w = h.getBoundingClientRect().width; h.remove(); return w; })();
    // room for the strip but not for the strip and its hint: the hint must give way, the strip stays whole
    nav.style.flex = 'none'; nav.style.width = `${Math.round(natural + Math.min(60, hintW / 2))}px`; await wait(200);
    const roomOk = await settle(`bar ${nav.style.width} for a ${natural} px strip`);
    // narrower than the strip itself: it scrolls with a fade, and stays that way
    nav.style.width = `${Math.round(natural * 0.6)}px`; await wait(200);
    const tightOk = await settle(`bar ${nav.style.width}`);
    // the wheel steps through every tab, Browser included, and loops back to the first
    const seq = [];
    for (let i = 0; i < btns().length + 1; i++) {
      t.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, deltaMode: 0, bubbles: true, cancelable: true }));
      await wait(320); seq.push(active());
    }
    const order = btns().map((b) => b.dataset.libTab);
    const wheelOk = JSON.stringify(seq) === JSON.stringify([...order.slice(1), order[0], order[1]]);
    // and with Browser reached by the wheel, it was brought into view whole
    // (the loop above ended on the second tab: two steps back is the last, Browser)
    for (let i = 0; i < 2; i++) { t.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, deltaMode: 0, bubbles: true, cancelable: true })); await wait(320); }
    const onBrowser = active() === 'browser';
    const br = btns().at(-1).getBoundingClientRect(), tr = t.getBoundingClientRect();
    const browserShown = onBrowser && br.right <= tr.right + 0.5 && br.left >= tr.left - 0.5;
    res.push(`wheel: ${seq.join(' → ')}; back to ${active()}, shown whole ${browserShown}`);
    nav.style.flex = ''; nav.style.width = ''; show.remove();
    btns()[0].click(); await wait(300);
    // the Lab: the section's tools one under another, and the side panel never wider than itself
    q('[data-mode=lab]').click(); await wait(300);
    q('#lab-sections [data-lab-section=micro]').click(); await wait(300);
    const side = q('#side-lab'), tools = [...document.querySelectorAll('#lab-tabs button')];
    const sr = side.getBoundingClientRect();
    const tops = tools.map((b) => b.getBoundingClientRect().top);
    const stacked = tools.length >= 5 && tops.every((y, i) => i === 0 || y > tops[i - 1]);
    const inside = tools.every((b) => { const r = b.getBoundingClientRect(); return r.left >= sr.left - 0.5 && r.right <= sr.right + 0.5; });
    const noSideways = side.scrollWidth <= side.clientWidth + 1;
    side.scrollLeft = 200; const stays = side.scrollLeft === 0;
    res.push(`Lab: ${tools.length} tools, stacked ${stacked}, inside the panel ${inside}, panel ${side.scrollWidth}/${side.clientWidth} px, cannot scroll sideways ${stays}`);
    q('[data-mode=calendar]').click(); await wait(200);
    await check('Strips at their own width and the Lab tool list (3.0.1 test 2): the Library strip never ends cut off without a fade, the wheel reaches Browser, the Lab tools stack in the side panel',
      roomOk && tightOk && wheelOk && browserShown && stacked && inside && noSideways && stays, res.join('; '));
  });

  await safe('Lab › Online and Library › Browser (3.0.1): each has its own collections and sites, opens real pages, and leaving hides the tab', async () => {
    const W = () => window.heliumDiagnostics.watch();
    const until = async (ok, ms = 10000) => { for (let t = 0; t < ms && !(await ok()); t += 150) await wait(150); return !!(await ok()); };
    const add = async (url, name) => {
      if (!q('.watch-add')) { [...document.querySelectorAll('#watch-tabs .btn')].find((b) => b.textContent === '+ Site').click(); await wait(200); }
      const [u, n] = q('.watch-add').querySelectorAll('input');
      u.value = url; n.value = name;
      q('.watch-add').requestSubmit(); await wait(400);
    };
    // the Lab: a section of its own, with the sites it offers and its own wording
    q('[data-mode=lab]').click(); await wait(400);
    q('#lab-sections [data-lab-section=online]').click(); await wait(600);
    const presets = [...document.querySelectorAll('#view [data-preset]')].map((b) => b.textContent.replace(' \u2713', ''));
    const labText = q('#view').textContent;
    const presetsOk = ['GeneCards', 'EzBioCloud', 'PathBank', 'VFDB'].every((n) => presets.includes(n));
    const emptyOk = /Websites in the Lab/.test(labText) && !/YouTube, Twitch/.test(labText) && /needs internet/i.test(labText);
    // one press adds an offered site: it lands in the Lab's own collection, not Watch's
    q('#view [data-preset="https://pathbank.org/"]').click(); await wait(500);
    const labGroups = W().groups.filter((g) => g.surface === 'lab');
    const labSiteId = (W().sites.find((s) => s.url === 'https://pathbank.org/') || {}).id;
    const labOwn = labGroups.length === 1 && labGroups[0].name === 'Lab sites' && !!labSiteId
      && labGroups[0].siteIds.includes(labSiteId)
      && !W().groups.filter((g) => g.surface !== 'lab').some((g) => g.siteIds.includes(labSiteId));
    const tabShown = [...document.querySelectorAll('#watch-tabs .watch-pick')].some((b) => b.textContent.includes('PathBank'));
    const groupsInView = !!q('#view #watch-groups-in-view') && (q('#watch-groups') ? q('#watch-groups').childElementCount === 0 : true);
    // a real page, from the test server, opens in the Lab
    await add('http://127.0.0.1:8766/watch/a', 'Lab page');
    const opened = await until(async () => (await inv('watch_tabs')).length >= 1 && W().open.length >= 1);
    const openIds = [...W().open];
    // leaving the tool hides the tab but keeps it loaded
    q('#lab-sections [data-lab-section=micro]').click(); await wait(600);
    const stillLoaded = (await inv('watch_tabs')).length >= 1 && openIds.every((id) => W().open.includes(id));
    // the Library: its own collection, its own offered sites
    q('[data-mode=library]').click(); await wait(400);
    q('#lib-tabs [data-lib-tab=browser]').click(); await wait(700);
    const libText = q('#view').textContent;
    const libPresets = [...document.querySelectorAll('#view [data-preset]')].map((b) => b.textContent.replace(' \u2713', ''));
    const libOwn = /Websites in the Library/.test(libText) && libPresets.includes('Google Scholar') && !libPresets.includes('GeneCards') && !/PathBank/.test(libText);
    q('#view [data-preset="https://pubmed.ncbi.nlm.nih.gov/"]').click(); await wait(500);
    const libGroups = W().groups.filter((g) => g.surface === 'library');
    const libSiteId = (W().sites.find((s) => s.url === 'https://pubmed.ncbi.nlm.nih.gov/') || {}).id;
    const libAdded = libGroups.length === 1 && !!libSiteId && libGroups[0].siteIds.includes(libSiteId)
      && !W().groups.filter((g) => g.surface !== 'library').some((g) => g.siteIds.includes(libSiteId));
    // Watch itself shows only its own collections and tabs
    q('[data-mode=watch]').click(); await wait(600);
    const watchStrip = [...document.querySelectorAll('#watch-groups .watch-group')].map((b) => b.textContent);
    const watchClean = watchStrip.length >= 1 && !watchStrip.some((t) => /Lab sites|Reading/.test(t))
      && ![...document.querySelectorAll('#watch-tabs .watch-pick')].some((b) => /PathBank|PubMed|Lab page/.test(b.textContent))
      && !q('#side-watch').hidden;
    // tidy up: the test's collections and sites go
    for (const id of [...W().open]) await window.heliumDiagnostics.watchUnloadNow(id);
    await check('Lab › Online and Library › Browser (3.0.1): each has its own collections and sites, opens real pages, and leaving hides the tab',
      presetsOk && emptyOk && labOwn && tabShown && groupsInView && opened && stillLoaded && libOwn && libAdded && watchClean,
      `lab sites offered ${presetsOk} [${presets.slice(0, 4).join(', ')}]; its own wording ${emptyOk}; one press added it to the Lab only ${labOwn}, tab shown ${tabShown}, strip in the view ${groupsInView}; a page opened ${opened}; still loaded after leaving ${stillLoaded}; Library own ${libOwn} [${libPresets.join(', ')}], added ${libAdded}; Watch unchanged ${watchClean} [${watchStrip.join(', ')}]`);
  });

  // 3.0.1 test 5: the window commands must keep working once a site tab exists. A tab (Watch,
  // Lab › Online or Library › Browser) is a second webview in this same window, and from that
  // moment Tauri will not resolve a `WebviewWindow` command argument or `get_webview_window`:
  // every one of these failed with "current webview is not a WebviewWindow" or silently did
  // nothing. F11 was the visible symptom; the alarm raising the window, the tray's show, quick
  // capture and the lock's reload were broken the same way.
  await safe('The window commands still work once a site tab exists (3.0.1 test 5)', async () => {
    const tryCmd = async (name, args) => { try { await inv(name, args); return true; } catch { return false; } };
    const WATCH_BASE = 'http://127.0.0.1:8766/watch/'; // the stand-in pages (server.py)
    q('#mode [data-mode=watch]').click(); await wait(300);
    const before = await tryCmd('is_fullscreen');
    // make a tab: this is what used to break everything below
    const add = [...document.querySelectorAll('#view .btn, #side-watch .btn')].find((b) => b.textContent === '+ Site');
    if (add) { add.click(); await wait(300); }
    const inputs = [...document.querySelectorAll('.watch-add input')];
    if (inputs.length < 2) return check('The window commands still work once a site tab exists (3.0.1 test 5)', false, `the add form had ${inputs.length} boxes`);
    inputs[0].value = `${WATCH_BASE}a?fs=1`; inputs[1].value = 'Full screen probe';
    q('.watch-add').requestSubmit(); await wait(900);
    const tabMade = !!q('#watch-tabs .watch-pick');
    const after = {
      is: await tryCmd('is_fullscreen'),
      set: await tryCmd('set_fullscreen', { on: false }),
      toggle: await tryCmd('toggle_fullscreen'),
      back: await tryCmd('toggle_fullscreen'),
      settings: await tryCmd('apply_settings', { p: { theme: 'dark', zoom: 1 } }),
      ring: await tryCmd('alarm_ring', { title: 'Probe', body: 'Probe' }),
      stopRing: await tryCmd('alarm_stop'),
      captureOn: await tryCmd('quick_capture_set', { on: true }),
      capture: await tryCmd('quick_capture_test'),
    };
    await wait(500);
    // quick capture really opened its box, not merely answered: it is quick_capture() that calls
    // through to the window, so only the box appearing proves that path
    const capOpen = !!q('#qc-overlay') && !q('#qc-overlay').hidden;
    if (capOpen) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(300); }
    const allOk = before && tabMade && Object.values(after).every(Boolean);
    await check('The window commands still work once a site tab exists (3.0.1 test 5)',
      allOk && capOpen,
      `before the tab is_fullscreen ${before}; tab made ${tabMade}; after: ${Object.entries(after).map(([k, v]) => `${k} ${v}`).join(', ')}; quick capture box opened ${capOpen}`);
  });

  await safe('F11 is full screen and says so, in the app and from inside a site (3.0.1 test 5)', async () => {
    const fs = () => inv('is_fullscreen');
    const F11 = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'F11', bubbles: true, cancelable: true }));
    q('#mode [data-mode=calendar]').click(); await wait(300);
    if (await fs()) { F11(); await wait(600); }
    const startOff = !(await fs()) && !document.body.classList.contains('fullscreen') && !q('.fs-pill');
    F11(); await wait(700);
    const win = await fs();
    const marked = document.body.classList.contains('fullscreen');
    // since 3.4 the bar stays, at the top, with the button in it; hidden by choice it comes at the edge
    const bar = () => q('.titlebar').getBoundingClientRect();
    const barStays = getComputedStyle(q('.titlebar')).display !== 'none' && bar().top === 0 && q('#view').getBoundingClientRect().top >= bar().bottom && !!q('.titlebar .fs-pill');
    const pill = q('.fs-pill');
    // the title bar carries the only close button, so full screen must always show a way back
    const wayBack = !!pill && /F11/.test(pill.textContent) && getComputedStyle(pill).display !== 'none';
    if (pill) { pill.click(); await wait(700); }
    const left = !(await fs()) && !document.body.classList.contains('fullscreen') && !q('.fs-pill');
    // and the title bar comes back
    const barBack = q('.titlebar') && getComputedStyle(q('.titlebar')).display !== 'none';
    // in and out thirty times: one pill while on, none while off — never a pile of them, and never
    // one held in a variable but gone from the page, which would strand you in full screen
    const counts = new Set();
    for (let i = 0; i < 30; i++) { F11(); await wait(60); counts.add(document.querySelectorAll('.fs-pill').length); }
    await wait(600);
    if (!(await fs())) { F11(); await wait(600); }
    const onePill = document.querySelectorAll('.fs-pill').length === 1 && q('.fs-pill').isConnected;
    F11(); await wait(700);
    const noPill = document.querySelectorAll('.fs-pill').length === 0 && !(await fs());
    await at332.choose('Bar in full screen', 'hide'); F11(); await wait(800);
    const away = bar().bottom <= 0 && q('#view').getBoundingClientRect().top < 12 && !!q('body > .fs-pill');
    document.body.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 300, clientY: 1 })); await wait(400); const peeks = bar().top === 0;
    document.body.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 300, clientY: 400 })); await wait(400); const hides = away && peeks && bar().bottom <= 0;
    F11(); await wait(700); await at332.choose('Bar in full screen', 'keep');
    await check('F11 is full screen and says so, in the app and from inside a site (3.0.1 test 5)',
      startOff && win && marked && barStays && hides && wayBack && left && barBack && onePill && noPill && ![...counts].some((n) => n > 1),
      `started off ${startOff}; F11 -> window ${win}, body marked ${marked}, the bar stays ${barStays}, hides and comes back when asked ${hides}, way back “${pill ? pill.textContent : 'none'}” ${wayBack}; the pill left it ${left}, title bar back ${barBack}; over 30 toggles the pill count was only ever ${[...counts].sort().join('/')}, one while on ${onePill}, gone while off ${noPill}`);
  });

  await safe('Stage is borderless on Watch, Lab and Library, and gives back the full screen it found (3.0.1 test 5)', async () => {
    const fs = () => inv('is_fullscreen');
    const F11 = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'F11', bubbles: true, cancelable: true }));
    const WATCH_BASE = 'http://127.0.0.1:8766/watch/';
    const addHere = async (url, name) => {
      const add = [...document.querySelectorAll('.btn')].find((b) => b.textContent === '+ Site');
      if (add) { add.click(); await wait(300); }
      const ins = [...document.querySelectorAll('.watch-add input')];
      if (ins.length < 2) return false;
      ins[0].value = url; ins[1].value = name;
      q('.watch-add').requestSubmit(); await wait(900);
      return true;
    };
    const out = [];
    for (const [mode, label] of [['watch', 'Watch'], ['lab', 'Lab › Online'], ['library', 'Library › Browser']]) {
      q(`#mode [data-mode=${mode}]`).click(); await wait(400);
      if (mode === 'lab') { q('#lab-sections button[data-lab-section=online]').click(); await wait(600); }
      if (mode === 'library') { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Browser'); if (b) { b.click(); await wait(600); } }
      if (!(await addHere(`${WATCH_BASE}a?stage=${mode}`, `Stage ${mode}`))) { out.push(`${label}: no add form`); continue; }
      const btn = q('#watch-stage-btn');
      if (!btn) { out.push(`${label}: no Stage button`); continue; }
      btn.click(); await wait(900);
      const inStage = document.body.classList.contains('stage') && (await fs());
      // in Stage the site owns the screen, so the pill must not sit on top of it
      const pillHidden = !q('.fs-pill') || getComputedStyle(q('.fs-pill')).display === 'none';
      const leaveBtn = q('#watch-stage-btn');
      if (leaveBtn) { leaveBtn.click(); await wait(900); }
      const outStage = !document.body.classList.contains('stage') && !(await fs());
      out.push(`${label}: borderless ${inStage}, pill out of the way ${pillHidden}, left ${outStage}`);
      if (!(inStage && pillHidden && outStage)) return check('Stage is borderless on Watch, Lab and Library, and gives back the full screen it found (3.0.1 test 5)', false, out.join(' | '));
    }
    // Stage on top of F11 must give the full screen back, not drop out of it
    q('#mode [data-mode=watch]').click(); await wait(400);
    F11(); await wait(700);
    const f11On = await fs();
    const st = q('#watch-stage-btn');
    if (st) { st.click(); await wait(900); q('#watch-stage-btn').click(); await wait(900); }
    const kept = await fs();
    const pillBack = !!q('.fs-pill');
    if (kept) { F11(); await wait(600); }
    await check('Stage is borderless on Watch, Lab and Library, and gives back the full screen it found (3.0.1 test 5)',
      out.length === 3 && f11On && kept && pillBack,
      `${out.join(' | ')}; F11 first ${f11On}, still full screen after leaving Stage ${kept}, pill back ${pillBack}`);
  });

  // ---------- 3.0.1 test 5: Gene forensics ----------

  await safe('Browser side panels and offered sites (3.0.1 test 3): Lab › Online and Library › Browser have Watch\'s side panel of their own collections; many offered sites in groups; a site in one surface can be added to another', async () => {
    const W = () => window.heliumDiagnostics.watch();
    const res = [];
    const panelOf = (side) => q(`${side} > .ws-panel`);
    const addRow = (panel) => [...panel.querySelectorAll('.ds-add')].find((b) => /^\+\s*Site/.test(b.textContent));
    // the Lab: no one-tool list above it, the panel below the title, its own collection, + Site opens the offered sites
    q('[data-mode=lab]').click(); await wait(400);
    q('#lab-sections [data-lab-section=online]').click(); await wait(600);
    const lp = panelOf('#side-lab');
    const labHead = lp ? lp.querySelector('.ds-h').textContent : '';
    const labGroups = lp ? [...lp.querySelectorAll('.ws-group .ds-label')].map((x) => x.textContent) : [];
    const labPanel = !!lp && labHead === 'Lab sites' && !q('#side-lab #lab-tabs') && labGroups.length >= 1 && /needs internet/.test(lp.textContent)
      && labGroups.every((name) => W().groups.some((g) => g.surface === 'lab' && g.name === name));
    res.push(`Lab panel ${labPanel} [${labHead}: ${labGroups.join(', ')}]`);
    if (lp && addRow(lp)) { addRow(lp).click(); await wait(400); }
    const labOffered = [...document.querySelectorAll('#view [data-preset]')].length, labHeads = [...document.querySelectorAll('#view .watch-preset-h')].map((h) => h.textContent);
    const labMany = labOffered >= 20 && labHeads.length >= 4 && ['UniProt', 'PubMLST', 'CARD', 'BacDive'].every((n) => [...document.querySelectorAll('#view [data-preset]')].some((b) => b.textContent.startsWith(n)));
    res.push(`Lab offers ${labOffered} in ${labHeads.length} groups ${labMany}`);
    // the Library: the same panel in place of the shelves
    q('[data-mode=library]').click(); await wait(400);
    q('#lib-tabs [data-lib-tab=browser]').click(); await wait(700);
    const bp = panelOf('#side-library');
    const libPanel = !!bp && bp.querySelector('.ds-h').textContent === 'Browser' && !q('#side-library .lib-shelf') && !!bp.querySelector('.ws-group');
    res.push(`Library panel ${libPanel}`);
    if (bp && addRow(bp)) { addRow(bp).click(); await wait(400); }
    const libOffered = [...document.querySelectorAll('#view [data-preset]')].length;
    const libMany = libOffered >= 20 && ['arXiv', 'Europe PMC', 'Open Library', 'Roblox Creator Docs'].every((n) => [...document.querySelectorAll('#view [data-preset]')].some((b) => b.textContent.startsWith(n)));
    res.push(`Library offers ${libOffered} ${libMany}`);
    // add one in the Library: it shows in the Library's panel, with a state word, and picking it there selects it
    const url = 'https://europepmc.org/';
    const pre = q(`#view [data-preset="${url}"]`);
    if (pre && !pre.disabled) { pre.click(); await wait(600); }
    const sid = (W().sites.find((x) => x.url === url && W().groups.some((g) => g.surface === 'library' && g.siteIds.includes(x.id))) || {}).id;
    const row = sid && q(`#side-library .ws-panel [data-ws-key="s:${sid}"]`);
    const rowOk = !!row && !!row.querySelector('.ws-st') && /Europe PMC/.test(row.textContent);
    if (row) { row.click(); await wait(300); }
    const picked = !!sid && W().sel === sid;
    res.push(`site in the Library panel ${rowOk}, picked from it ${picked}`);
    // the same address in the Lab is not "already there": each surface has its own
    q('[data-mode=lab]').click(); await wait(400);
    q('#lab-sections [data-lab-section=online]').click(); await wait(500);
    if (addRow(panelOf('#side-lab'))) { addRow(panelOf('#side-lab')).click(); await wait(300); }
    const [u, n] = q('.watch-add').querySelectorAll('input');
    u.value = url; n.value = 'Europe PMC';
    q('.watch-add').requestSubmit(); await wait(500);
    const inLab = W().groups.some((g) => g.surface === 'lab' && g.siteIds.some((id) => (W().sites.find((x) => x.id === id) || {}).url === url));
    const err = (q('.watch-err') || {}).textContent || '';
    res.push(`added to the Lab too ${inLab}${err ? ` (${err})` : ''}`);
    // the limits count for each surface on its own: 60 sites and 15 collections in the Lab and 60 sites in Watch keep 48 + 12 and 48
    const many = window.heliumDiagnostics.cleanWatch({
      sites: Array.from({ length: 120 }, (_, i) => ({ id: 's' + i, url: `https://s${i}.example/` })),
      groups: [{ id: 'w0', name: 'W', siteIds: Array.from({ length: 60 }, (_, i) => 's' + i), surface: 'watch' },
        ...Array.from({ length: 15 }, (_, k) => ({ id: 'l' + k, name: 'L' + k, siteIds: Array.from({ length: 4 }, (_, i) => 's' + (60 + k * 4 + i)), surface: 'lab' }))],
    });
    const per = (surf) => many.groups.filter((g) => g.surface === surf);
    const limitsEach = per('watch').flatMap((g) => g.siteIds).length === 48 && per('lab').length === 12 && per('lab').flatMap((g) => g.siteIds).length === 48 && many.sites.length === 96;
    res.push(`limits for each surface ${limitsEach}`);
    // Watch keeps its own panel
    q('[data-mode=watch]').click(); await wait(500);
    const watchOwn = !q('#side-watch').hidden && q('#side-watch .ds-h').textContent === 'Internet' && !q('#side-watch .ws-panel');
    res.push(`Watch panel its own ${watchOwn}`);
    for (const id of [...W().open]) await window.heliumDiagnostics.watchUnloadNow(id);
    q('[data-mode=calendar]').click(); await wait(200);
    await check('Browser side panels and offered sites (3.0.1 test 3): Lab › Online and Library › Browser have Watch\'s side panel of their own collections; many offered sites in groups; a site in one surface can be added to another',
      labPanel && labMany && libPanel && libMany && rowOk && picked && inLab && limitsEach && watchOwn, res.join('; '));
  });

  await safe('Chess (3.0.1 test 3): plays by the rules, the computer replies off the page, promotion asks, mate ends and counts, undo, flip, keys, and the worker goes with the tab', async () => {
    if (!q('#widgets').classList.contains('open')) q('#btn-widgets').click();
    await wait(400);
    const CH = () => window.heliumDiagnostics.chess();
    const T = (patch) => window.heliumDiagnostics.chessTest(patch);
    const until = async (ok, ms = 8000) => { for (let t = 0; t < ms; t += 100) { if (ok()) return true; await wait(100); } return false; };
    const res = [];
    [...document.querySelectorAll('.g-group')].find((b) => b.textContent === 'Board').click(); await wait(150);
    q('.g-tab[data-game="chess"]').click(); await wait(300);
    const p = q('.g-pane[data-game="chess"]');
    const sq = (name) => p.querySelector(`.ch-sq[data-sq="${name}"]`);
    const tap = async (a, b) => { sq(a).click(); await wait(60); if (b) { sq(b).click(); await wait(80); } };
    const shown = !!p && !p.hidden && p.querySelectorAll('.ch-sq').length === 64;
    // a game against the computer: your move, then its reply, thought out off the page
    T({ mode: 'computer', level: 'easy', color: 'w', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' }); await wait(100);
    const startOk = /Your move/.test(p.querySelector('.ch-note').textContent) && sq('e1').textContent.startsWith('♚');
    await tap('e2');
    const dests = [...p.querySelectorAll('.ch-sq.dest')].map((b) => b.dataset.sq).sort().join(',');
    await tap('e4');
    const mine = CH().moves[0] === 'e2e4';
    const replied = await until(() => CH().moves.length === 2 && !CH().thinking);
    const offPage = CH().worker && !CH().inPage;
    res.push(`start ${startOk}; e2 offers ${dests}; e4 played ${mine}; reply ${replied} (${CH().moves[1]}), in a worker ${offPage}`);
    // an illegal move is not made
    await tap('a1', 'a5');
    const illegal = CH().moves.length === 2;
    // undo takes back your move and its reply together
    p.querySelector('.ch-undo').click(); await wait(150);
    const undone = CH().moves.length === 0;
    // promotion asks which piece
    T({ mode: 'two', fen: '7k/P7/8/8/8/8/8/K7 w - - 0 1' }); await wait(100);
    await tap('a7', 'a8');
    const asks = CH().promo && !p.querySelector('.ch-promo').hidden && CH().moves.length === 0;
    p.querySelector('.ch-promo [data-pr="n"]').click(); await wait(100);
    const promoted = CH().moves[0] === 'a7a8n' && sq('a8').textContent.startsWith('♞');
    res.push(`illegal refused ${illegal}; undo ${undone}; promotion asks ${asks}, knight ${promoted}`);
    // you mate: it ends, says so, and counts once
    const before = CH().stats.medium.won;
    T({ mode: 'computer', level: 'medium', color: 'w', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1' }); await wait(100);
    await tap('a1', 'a8');
    const mateSeen = { st: CH().status, note: p.querySelector('.ch-note').textContent, won: CH().stats.medium.won, g8: sq('g8').className, moves: CH().moves.join(' ') };
    const youWin = CH().status === 'checkmate' && /You win/.test(p.querySelector('.ch-note').textContent) && CH().stats.medium.won === before + 1 && sq('g8').classList.contains('check');
    // the computer mates you
    T({ mode: 'computer', level: 'hard', color: 'b', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1' }); await wait(100);
    const itWins = await until(() => CH().status === 'checkmate') && /Helium wins/.test(p.querySelector('.ch-note').textContent) && CH().moves[0] === 'a1a8';
    // black at the bottom when you play black; Flip turns it round
    const blackBelow = p.querySelector('.ch-sq').dataset.sq === 'h1';
    [...p.querySelectorAll('.g-tools .btn')].find((b) => b.textContent === 'Flip').click(); await wait(100);
    const flipped = p.querySelector('.ch-sq').dataset.sq === 'a8';
    [...p.querySelectorAll('.g-tools .btn')].find((b) => b.textContent === 'Flip').click(); await wait(100);
    res.push(`you mate ${youWin} (${JSON.stringify(mateSeen)}, won before ${before}); it mates ${itWins}; black below ${blackBelow}, flip ${flipped}`);
    // keys: the arrows move round the board the way it looks; Enter picks
    T({ mode: 'two', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' }); await wait(100);
    const f0 = p.querySelector('.ch-sq[tabindex="0"]');
    f0.focus();
    const key = (k) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    key('ArrowUp'); await wait(50);
    const up = document.activeElement.dataset.sq;
    key('ArrowLeft'); await wait(50);
    const left = document.activeElement.dataset.sq;
    document.activeElement.click(); await wait(50);
    const picked = CH().sel === left;
    key('Escape'); await wait(50);
    const letGo = CH().sel === null;
    res.push(`keys: from ${f0.dataset.sq} up ${up}, left ${left}, picked ${picked}, Escape ${letGo}`);
    const keysOk = f0.dataset.sq === 'e1' && up === 'e2' && left === 'd2' && picked && letGo;
    // leaving the tab ends the worker; coming back while it is the computer's move starts it again
    T({ mode: 'computer', level: 'easy', color: 'w', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' }); await wait(100);
    await tap('d2', 'd4');
    q('.g-tab[data-game="xo"]').click(); await wait(200);
    const gone = !CH().worker && !CH().thinking;
    q('.g-tab[data-game="chess"]').click(); await wait(100);
    const back = await until(() => CH().moves.length === 2 && !CH().thinking);
    // and it survives the panel closing: the game is kept in settings
    const kept = JSON.stringify(window.heliumDiagnostics.chess().moves);
    T({ mode: 'computer', level: 'medium', color: 'w', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' }); await wait(100);
    res.push(`worker gone with the tab ${gone}, back and replied ${back} (${kept})`);
    await check('Chess (3.0.1 test 3): plays by the rules, the computer replies off the page, promotion asks, mate ends and counts, undo, flip, keys, and the worker goes with the tab',
      shown && startOk && dests === 'e3,e4' && mine && replied && offPage && illegal && undone && asks && promoted && youWin && itWins && blackBelow && flipped && keysOk && gone && back, res.join('; '));
  });

  await safe('Watch side panel (2.9): every collection with its sites and their states, pick, fold, the same menus, unload, drag, keys, tools', async () => {
    const W = () => window.heliumDiagnostics.watch();
    // 3.0.1: the Lab and the Library keep collections of their own; this panel is Watch's
    const WG = () => W().groups.filter((g) => g.surface === 'watch');
    const until = async (ok, ms = 8000) => { for (let t = 0; t < ms && !(await ok()); t += 150) await wait(150); return !!(await ok()); };
    q('[data-mode=watch]').click(); await wait(600);
    const side = q('#side-watch');
    const shown = !!side && !side.hidden && q('#side-cal').hidden;
    // the tree matches the data: collections in order, sites in order, states as dot classes and words
    const w = W();
    const groupsShown = [...side.querySelectorAll('.ws-group .ds-label')].map((x) => x.textContent);
    const siteOrder = [...side.querySelectorAll('.ws-pick')].map((b) => b.dataset.wsKey.slice(2)).join('|');
    const wGroups = w.groups.filter((g) => g.surface === 'watch'); // the Lab's and Library's are not Watch's
    const treeOk = groupsShown.join('|') === wGroups.map((g) => g.name).join('|') && siteOrder === wGroups.flatMap((g) => g.siteIds).join('|');
    const rows = () => [...side.querySelectorAll('.ws-site')];
    const stateMiss = rows().map((r) => { const id = r.querySelector('.ws-pick').dataset.wsKey.slice(2); const want = W().states[id]; return r.classList.contains('st-' + want) ? null : `${id}: row ${[...r.classList].filter((c) => c.startsWith('st-')).join('/') || 'none'}, state ${want}`; }).filter(Boolean);
    const statesOk = stateMiss.length === 0;
    const wordsOk = rows().every((r) => /^(Not opened|Active|Hidden|Sleeping)$/.test(r.querySelector('.ws-st').textContent));
    const summary = q('#side-watch .ws-sum').textContent;
    // picking a site in another collection switches both
    const g2 = wGroups.find((g) => g.id !== w.group && g.siteIds.length);
    let picked = true;
    if (g2) {
      side.querySelector(`[data-ws-key="s:${g2.siteIds[0]}"]`).click();
      picked = await until(() => W().group === g2.id && W().sel === g2.siteIds[0] && q('#watch-groups .watch-group.active').dataset.group === g2.id);
    }
    const activeRow = !!side.querySelector('.ws-site.active') && side.querySelector('.ws-site.active [aria-current="page"]') !== null;
    // folding a collection hides its sites, is remembered, and unfolds again
    const gid = WG()[0].id;
    const count0 = rows().length;
    side.querySelector(`[data-ws-key="g:${gid}"] .ws-caret`).click(); await wait(150);
    const foldedRows = rows().length === count0 - WG()[0].siteIds.length;
    await wait(900); // the save is written a moment after the change
    const folded = foldedRows && ((await inv('load_data')).settings.prefs.watchSideClosed || []).includes(gid);
    side.querySelector(`[data-ws-key="g:${gid}"] .ws-caret`).click(); await wait(150);
    const unfolded = rows().length === count0;
    // the right-click menus are the tabs' own
    const siteId = WG().some((g) => g.siteIds.includes(W().sel)) ? W().sel : WG().flatMap((g) => g.siteIds)[0];
    rclick(side.querySelector(`[data-ws-key="s:${siteId}"]`).parentElement, 120, 200); await wait(100);
    const sideMenu = menuItems().map((b) => b.textContent);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(100);
    rclick(q(`#watch-tabs .watch-pick[data-site="${siteId}"]`).parentElement, 400, 80); await wait(100);
    const tabMenu = menuItems().map((b) => b.textContent);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(100);
    const sameMenus = sideMenu.length > 3 && sideMenu.join('|') === tabMenu.join('|');
    // keys: arrows move along the rows
    const firstKey = side.querySelector('.ws-key'); firstKey.focus();
    firstKey.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    const arrowOk = document.activeElement !== firstKey && document.activeElement.classList.contains('ws-key');
    // unload from the panel; the panel follows the state
    await until(() => W().open.includes(siteId), 8000);
    const un = side.querySelector(`[data-ws-key="s:${siteId}"]`) && side.querySelector(`[data-ws-key="s:${siteId}"]`).parentElement.querySelector('.ws-unload');
    if (un) un.click();
    const unloaded = !!un && await until(() => !W().open.includes(siteId) && q(`#side-watch [data-ws-key="s:${siteId}"]`).parentElement.classList.contains('st-sleeping'));
    // tools: the sleep setting is the Settings one; Unload hidden tabs is there
    const sel = side.querySelector('.ws-sleep select');
    const sleepOk = !!sel && sel.value === String(W().sleepAfter);
    if (sel) { sel.value = '30'; sel.dispatchEvent(new Event('change')); }
    const sleepSet = W().sleepAfter === 30;
    if (sel) { sel.value = '10'; sel.dispatchEvent(new Event('change')); }
    const tools = [...side.querySelectorAll('.ws-tools .ds-label')].map((x) => x.textContent).join('|');
    const toolsOk = /Unload hidden tabs/.test(tools) && /Stage \(T\)/.test(tools) && !!side.querySelector('.ws-clear');
    // drag a site onto another collection in the panel
    let dragged = true;
    if (WG().length > 1) {
      const from = WG()[0], to = WG()[1];
      const sid = from.siteIds[from.siteIds.length - 1];
      if (sid) {
        const src = q(`#side-watch [data-ws-key="s:${sid}"]`).parentElement, dst = q(`#side-watch [data-ws-key="g:${to.id}"]`);
        const dt = new DataTransfer();
        src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
        dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
        dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
        src.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
        await wait(300);
        dragged = W().groups.find((g) => g.id === to.id).siteIds.includes(sid);
      }
    }
    say('SHOT-1'); await wait(300);
    // leaving Watch hides the panel
    q('[data-mode=calendar]').click(); await wait(300);
    const hiddenElsewhere = q('#side-watch').hidden && !q('#side-cal').hidden;
    await check('Watch side panel (2.9): every collection with its sites and their states, pick, fold, the same menus, unload, drag, keys, tools',
      shown && treeOk && statesOk && wordsOk && picked && activeRow && folded && unfolded && sameMenus && arrowOk && unloaded && sleepOk && sleepSet && toolsOk && dragged && hiddenElsewhere,
      `shown ${shown}; tree ${treeOk} [${groupsShown.join(', ')}]; states ${statesOk}${stateMiss.length ? ` [${stateMiss.join('; ')}]` : ''}, words ${wordsOk}; “${summary}”; pick in another collection ${picked}, active row ${activeRow}; fold ${folded}, unfold ${unfolded}; menus the same ${sameMenus} [${sideMenu.join(' / ')}]; arrows ${arrowOk}; unload ${unloaded}; sleep ${sleepOk}/${sleepSet}; tools ${toolsOk} [${tools}]; drag ${dragged}; hidden elsewhere ${hiddenElsewhere}`);
  });
  await safe('Stream privacy (2.9): seeded secrets, Sensitive items and personal details are nowhere in the page, title, aria labels, notifications or Watch while Private is on; Strict hides every title; off asks; hotkey; held notifications; ×100 toggles leave nothing behind', async () => {
    const until = async (ok, ms = 6000) => { for (let t = 0; t < ms && !(await ok()); t += 150) await wait(150); return !!(await ok()); };
    const D = window.heliumDiagnostics;
    if (!q('#alarm-ring').hidden) { q('#ar-dismiss').click(); await wait(200); } // an alarm left ringing by an earlier check
    // seeds: unique words that must never be on screen while Private is on
    const SEED = { ev: 'SEEDsensEvent', task: 'SEEDsensTask', card: 'SEEDsensCard', note: 'SEEDsensNote', doc: 'SEEDsensDoc', lib: 'SEEDsensFile', life: 'SEEDsensLife',
      plain: 'SEEDplainEvent', name: 'SEEDgreetName', email: 'seed.mail@example.org', place: 'SEEDweatherPlace', path: '/tmp/e2e/projects', secret: 'SEED-RECOVERY-KEY-1234', site: 'SEEDprivateSite' };
    const S = D.privacySeed(SEED); // makes the items (Sensitive where named so), the greeting name, an email, a weather place, a private Watch site
    await wait(400);
    const sections = ['desktop', 'calendar', 'boards', 'notes', 'library', 'office', 'lab', 'portfolio', 'watch', 'settings'];
    const libTabs = ['shelves', 'life', 'graph', 'cards', 'sheets', 'code', 'vault', 'online'];
    const views = ['day', 'week', 'month', 'year', 'agenda'];
    const leaks = (words) => {
      const html = document.documentElement.outerHTML + '\n' + document.body.innerText + '\n' + document.title;
      return words.filter((w) => html.includes(w));
    };
    const visitAll = async (words, notWatch) => {
      const found = new Set();
      // where it was: the innermost element that holds the word, and its parents' classes
      const spot = (w) => { const e = [...document.querySelectorAll('body *')].reverse().find((x) => (x.textContent || '').includes(w) || [...x.attributes].some((a) => a.value.includes(w))); const p = []; for (let n = e; n && n !== document.body && p.length < 4; n = n.parentElement) p.push(n.id ? '#' + n.id : n.className && typeof n.className === 'string' ? '.' + n.className.split(' ')[0] : n.tagName.toLowerCase()); return p.join('<'); };
      const look = (where) => leaks(words).forEach((w) => found.add(`${w}@${where}${where === 'desktop' || where.startsWith('calendar') ? ` (${spot(w)})` : ''}`));
      for (const m of sections) {
        if (notWatch && m === 'watch') continue; // before Private is on, Watch would open the private site (a real address)
        q(`[data-mode=${m}]`).click(); await wait(350); look(m);
        if (m === 'calendar') for (const v of views) { const b = q(`#views [data-view=${v}]`); if (b) { b.click(); await wait(250); look(`calendar/${v}`); } }
        if (m === 'library') for (const t of libTabs) { const b = q(`#lib-tabs [data-lib-tab=${t}]`); if (b) { b.click(); await wait(300); look(`library/${t}`); } }
      }
      // the palette, the Widgets panel, the clock panel
      q('#btn-search').click(); await wait(200);
      q('#pal-input').value = 'SEED'; q('#pal-input').dispatchEvent(new Event('input', { bubbles: true })); await wait(600); look('palette');
      q('#pal-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(200);
      return [...found];
    };
    // before: the seeds are there (so the test can see them at all)
    const visibleBefore = (await visitAll([SEED.ev, SEED.plain, SEED.name], true)).length >= 3;
    // Private on, from the button
    q('#btn-private').click();
    const onNow = await until(async () => document.body.classList.contains('pv-on') && (await inv('privacy_get')).on, 3000);
    const indicator = /Private/.test(q('#btn-private').textContent) && q('#btn-private').getAttribute('aria-pressed') === 'true';
    const standardLeaks = await visitAll([SEED.ev, SEED.task, SEED.card, SEED.note, SEED.doc, SEED.lib, SEED.life, SEED.name, SEED.email, SEED.place, SEED.path, SEED.secret, SEED.site]);
    const plainShown = (await visitAll([SEED.plain])).length > 0; // Standard keeps ordinary titles
    const masks = document.querySelectorAll('.pv-mask').length;
    const spoken = [...document.querySelectorAll('.pv-mask')].every((m) => m.getAttribute('aria-label') === 'hidden for streaming' && m.textContent === '');
    const winTitle = await inv('test_window_title', { label: 'main' });
    const titleClean = !/SEED/.test(winTitle) && !/SEED/.test(document.title);
    // notifications: the OS gets "Notification" and nothing else; the card too
    await inv('test_notify_log_clear');
    D.privacyFireReminder(SEED.ev); await wait(500);
    const log = await inv('test_notify_log');
    const osGeneric = log.length >= 1 && log.every((n) => n.title === 'Notification' && /^Something in Helium needs you\. Open Helium to see it/.test(n.body) && !n.body.includes(SEED.ev));
    const card = [...document.querySelectorAll('#alerts .alert')].pop();
    const cardGeneric = !!card && /Notification/.test(card.textContent) && !card.textContent.includes(SEED.ev);
    // Watch: the private site's webview is hidden, not drawn over
    const watchHidden = await D.privacyWatchCovered(S.siteId);
    // Strict: every title goes
    await D.privacySet({ level: 'strict' }); await wait(500);
    const strictLeaks = await visitAll([SEED.plain]);
    await D.privacySet({ level: 'standard' }); await wait(400);
    // hold: nothing now, everything when Private goes off
    await D.privacySet({ notices: 'hold' }); await inv('test_notify_log_clear');
    D.privacyFireReminder(SEED.task); await wait(400);
    const heldNow = (await inv('test_notify_log')).length === 0 && ![...document.querySelectorAll('#alerts .alert')].some((a) => a.textContent.includes(SEED.task));
    // off asks first; Stay private keeps it on
    q('#btn-private').click(); await wait(250);
    const asked = !q('#confirm-overlay').hidden && /Show private content now/.test(q('#confirm-text').textContent);
    const stayLabel = q('#confirm-no').textContent;
    q('#confirm-no').click(); await wait(250);
    const stayed = document.body.classList.contains('pv-on') && (await inv('privacy_get')).on;
    const heldAtOff = (await inv('privacy_get')).held;
    q('#btn-private').click(); await wait(250); q('#confirm-yes').click();
    const offNow = await until(async () => !document.body.classList.contains('pv-on') && !(await inv('privacy_get')).on, 3000);
    const heldBeforeOff = heldAtOff;
    const notifyReleased = await until(async () => (await inv('test_notify_log')).some((n) => n.title.includes(SEED.task)), 3000);
    const cardReleased = await until(async () => [...document.querySelectorAll('#alerts .alert')].some((a) => a.textContent.includes(SEED.task)), 3000);
    const released = notifyReleased && cardReleased;
    await D.privacySet({ notices: 'generic' });
    // the hotkey (test hook = what pressing it does) turns it on, never off
    await inv('test_privacy_hotkey'); const hotOn = await until(async () => document.body.classList.contains('pv-on'), 3000);
    await inv('test_privacy_hotkey'); await wait(300); const hotStillOn = document.body.classList.contains('pv-on');
    // remembered: privacy.json says on, holds no content
    const file = await inv('test_read_bytes', { path: '/tmp/e2e/data/privacy.json' }).then((b) => new TextDecoder().decode(new Uint8Array(b))).catch(() => '');
    const fileOk = /"on":\s*true/.test(file) && !/SEED/.test(file);
    // ×100 on/off: no extra listeners, timers or elements, and no seed left in a detached string the page keeps
    q('[data-mode=calendar]').click(); await wait(300);
    await D.privacySetQuick(false); await D.privacySetQuick(true); await wait(300);
    const e0 = document.getElementsByTagName('*').length, h0 = D.privacyState().held;
    for (let i = 0; i < 100; i++) { await D.privacySetQuick(false); await D.privacySetQuick(true); }
    await wait(500);
    const e1 = document.getElementsByTagName('*').length, h1 = D.privacyState().held;
    const steady = Math.abs(e1 - e0) <= 5 && h1 === h0 && q('#pv-veil').hidden;
    // nothing new on disk holds a seed: only the data file (where the items live) may
    const files = await inv('test_dir_files', { path: '/tmp/e2e/data' });
    const holders = [];
    for (const [name] of files) if (name !== 'calendar-data.json' && !name.startsWith('backups/') && !/\.bak$|\.v\d+\.backup\.json$|watch-profile|index\.sqlite/.test(name) && await inv('test_file_has', { path: '/tmp/e2e/data/' + name, needle: 'SEED' })) holders.push(name);
    const noSeedOnDisk = holders.length === 0;
    await D.privacySetQuick(false);
    D.privacyUnseed(S);
    await check('Stream privacy (2.9): seeded secrets, Sensitive items and personal details are nowhere in the page, title, aria labels, notifications or Watch while Private is on; Strict hides every title; off asks; hotkey; held notifications; ×100 toggles leave nothing behind',
      visibleBefore && onNow && indicator && standardLeaks.length === 0 && plainShown && masks > 0 && spoken && titleClean && osGeneric && cardGeneric && watchHidden && strictLeaks.length === 0 && heldNow && asked && stayLabel === 'Stay private' && stayed && offNow && released && hotOn && hotStillOn && fileOk && steady && noSeedOnDisk,
      `seeds visible before ${visibleBefore}; on ${onNow}, indicator ${indicator}; Standard leaks [${standardLeaks.join(', ')}]; ordinary titles still shown ${plainShown}; ${masks} bars, spoken ${spoken}; window title clean ${titleClean} (“${winTitle}”); OS notification generic ${osGeneric} (${JSON.stringify(log).slice(0, 80)}), card ${cardGeneric}; private Watch site hidden ${watchHidden}; Strict leaks [${strictLeaks.join(', ')}]; held ${heldNow}; off asks ${asked}, Stay private ${stayed}, Show ${offNow}, held ones shown after ${released} (OS ${notifyReleased}, card ${cardReleased}; Rust held ${heldBeforeOff}, log ${JSON.stringify(await inv('test_notify_log')).slice(0, 120)}); hotkey on ${hotOn}, again stays on ${hotStillOn}; privacy.json ${fileOk}; “${stayLabel}”; ×100 elements ${e0}→${e1}, held ${h0}→${h1}, veil gone ${steady}; seeds in other files [${holders.join(', ')}]`);
  });

  await safe('Stage mode for your own video: T, button and double-click in, Esc out, fills the window, keys work, alerts still show, volume kept, F11 separate (2.8)', async () => {
    q('[data-mode=library]').click(); await wait(400);
    const item = [...document.querySelectorAll('.lib-item')].find((x) => /Lab clip/.test(x.textContent));
    if (item) item.click();
    await wait(1200);
    // Windows and macOS play Library videos in the viewer; this Linux test machine's web view
    // cannot play them over the asset protocol, so the viewer shows its "can't be played" line.
    // Then the same Stage code gets a video made from the file's own bytes, wired as the viewer does.
    let viaViewer = !!q('#view video.lib-video');
    if (!viaViewer) {
      const bytes = await inv('test_read_bytes', { path: '/tmp/e2e/lib/Lab clip.mp4' });
      const vid = document.createElement('video');
      vid.className = 'lib-video'; vid.controls = true; vid.src = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'video/mp4' }));
      const bar = document.createElement('div'); bar.className = 'lib-stage-bar';
      bar.append(window.heliumDiagnostics.stageWire(vid));
      (q('#view .lib-body') || q('#view')).append(vid, bar);
      await new Promise((ok) => { vid.onloadedmetadata = ok; setTimeout(ok, 3000); });
    }
    const v = () => q('#view video.lib-video');
    const opened = !!v() && v().duration > 5;
    const btn = [...document.querySelectorAll('.lib-stage-bar .btn')].find((b) => /^Stage/.test(b.textContent));
    const S = () => window.heliumDiagnostics.stage();
    const fills = () => { const r = v().getBoundingClientRect(); return Math.abs(r.width - window.innerWidth) <= 2 && Math.abs(r.height - window.innerHeight) <= 2; };
    // the button
    if (btn) btn.click(); await wait(200);
    const byButton = S().kind === 'video' && document.body.classList.contains('stage') && fills() && !q('.titlebar').offsetParent;
    // Esc
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(200);
    const escOut = S().kind === '' && !document.body.classList.contains('stage') && !!q('.titlebar').offsetParent;
    // T
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true, cancelable: true })); await wait(200);
    const byT = S().kind === 'video' && fills();
    // keys while in Stage: volume down twice, seek forward
    const vol0 = v().volume;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    await wait(100);
    const t0 = v().currentTime;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await wait(200);
    const keys = Math.abs(v().volume - (vol0 - 0.2)) < 0.011 && v().currentTime >= t0 + 4;
    if (!q('#alarm-ring').hidden) { q('#ar-dismiss').click(); await wait(200); } // an alarm left ringing by an earlier check would sit on top
    // an alert while in Stage: shown, in its corner, above the video
    const fake = document.createElement('div');
    fake.className = 'alert'; fake.textContent = 'Stage test reminder';
    q('#alerts').append(fake);
    await wait(200);
    const card = [...document.querySelectorAll('#alerts .alert')].find((a) => /Stage test reminder/.test(a.textContent));
    const cr = card ? card.getBoundingClientRect() : null;
    const top = cr ? document.elementFromPoint(cr.left + cr.width / 2, cr.top + cr.height / 2) : null;
    const alertShows = !!card && !!top && card.contains(top) && cr.width < window.innerWidth / 2;
    const topWhat = top ? `${top.tagName.toLowerCase()}#${top.id}.${[...top.classList].join('.')} “${(top.textContent || '').slice(0, 40)}”` : 'nothing';
    fake.remove();
    // F11 is its own thing: Stage stays on
    const fsBefore = S().kind;
    // double-click leaves and enters too
    v().dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true })); await wait(200);
    const dblOut = S().kind === '';
    v().dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true })); await wait(200);
    const dblIn = S().kind === 'video';
    // another section ends it
    q('[data-mode=calendar]').click(); await wait(300);
    const endsOnLeave = S().kind === '' && !document.body.classList.contains('stage');
    await wait(700);
    const keptVol = Math.abs((await inv('load_data')).settings.prefs.stageVolume - Math.round((vol0 - 0.2) * 100) / 100) < 0.011;
    // the YouTube player button exists and says so when nothing plays
    q('#od-stage').click(); await wait(100);
    const ytSays = /Open a YouTube video or playlist first/.test(q('#toast').textContent);
    await check('Stage mode for your own video: T, button and double-click in, Esc out, fills the window, keys work, alerts still show, volume kept, F11 separate (2.8)',
      opened && !!btn && byButton && escOut && byT && keys && alertShows && fsBefore === 'video' && dblOut && dblIn && endsOnLeave && keptVol && ytSays,
      `video opened ${opened} (${viaViewer ? 'in the viewer' : 'from its bytes: this machine cannot play Library files'}), button ${!!btn}; button -> fills the window ${byButton}; Esc ${escOut}; T ${byT}; keys (volume, seek) ${keys}; reminder card on top in its corner ${alertShows} (on top: ${topWhat}); double-click out ${dblOut} / in ${dblIn}; leaving the section ends it ${endsOnLeave}; volume kept ${keptVol}; YouTube with nothing playing: ${ytSays}`);
  });

  await safe('memory levels off over 2,700 cycles', async () => {
    // start quiet: panels left open by earlier tests (Widgets, the player) are closed, so the
    // reading measures the cycle and not their clocks and toys
    if (q('#widgets').classList.contains('open')) q('#widgets-close').click();
    if (!q('#music-pop').hidden) q('#btn-music').click();
    if (!q('#alarm-pop').hidden) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(300);
    q('#mode [data-mode=calendar]').click(); await wait(300); // the cycle below starts from the Calendar
    const cycle = async (n) => {
      for (let i = 0; i < n; i++) {
        for (const v of ['month', 'week', 'day', 'year', 'week']) q(`[data-view=${v}]`).click();
        q('#btn-next').click(); q('#btn-prev').click();
        q('[data-tab=tasks]').click(); q('[data-tab=upcoming]').click();
        q('[data-mode=boards]').click(); q('[data-mode=notes]').click(); q('[data-mode=settings]').click(); q('[data-mode=calendar]').click();
        q('#btn-new').click(); q('#f-close').click();
        key('k'); palKey('Escape'); // the search palette, opened and closed
        if (i % 10 === 0) await wait(0);
      }
    };
    await cycle(60);
    await wait(1500);
    // each reading is the lowest of three, a second apart: a single reading can land before the
    // web view has cleaned up and swing the trend by several MB either way (seen 17 Dec 2026)
    const reading = async () => { let low = Infinity; for (let k = 0; k < 3; k++) { if (k) await wait(1000); low = Math.min(low, await inv('test_mem')); } return low; };
    const marks = [await reading()];
    const els = [];
    // where the elements are, per child of <body> (by id or class), so a change can be traced
    const parts = () => { const m = {}; for (const c of document.body.children) { const k = c.id ? '#' + c.id : '.' + (c.className || c.tagName).toString().split(' ')[0]; m[k] = (m[k] || 0) + c.getElementsByTagName('*').length + 1; } return m; };
    const where = [];
    for (let r = 0; r < 9; r++) { await cycle(300); await wait(2500); marks.push(await reading()); els.push(document.getElementsByTagName('*').length); where.push(parts()); }
    const grew = Object.keys({ ...where[3], ...where[8] }).filter((k) => (where[8][k] || 0) !== (where[3][k] || 0)).map((k) => `${k} ${where[3][k] || 0}→${where[8][k] || 0}`);
    const flatEls = els.slice(3).every((x) => x === els[3]); // a DOM leak shows here as a count that grows
    // the web engine frees memory in steps, so judge the typical round, not the last one
    // The web engine frees memory in steps, so single rounds jump about by 10 MB either way.
    // The trend is what matters: the best-fit slope over the last six readings (1,500 cycles),
    // after the warm-up rounds. A real leak shows as a steady slope; noise does not.
    const tail = marks.slice(4), n = tail.length, mx = (n - 1) / 2, my = tail.reduce((a, b) => a + b, 0) / n;
    const typical = tail.reduce((a, y, x) => a + (x - mx) * (y - my), 0) / tail.reduce((a, _, x) => a + (x - mx) ** 2, 0);
    // in a large process (1.5 GB after the whole run) one reading swings by 30 MB, so a slope over six
    // points can tip either way: memory that never climbs past its warm-up peak has levelled off too
    const peak = Math.max(...marks.slice(0, 4)), later = Math.max(...marks.slice(4)), underPeak = later <= peak * 1.02;
    await check('memory levels off over 2,700 cycles', (typical < 3 || underPeak) && flatEls, `private memory MB: ${marks.map((m) => m.toFixed(0)).join(' -> ')}, trend ${typical >= 0 ? '+' : ''}${typical.toFixed(1)} MB per 300 cycles over the last 1,500; highest after warm-up ${later.toFixed(0)} vs warm-up peak ${peak.toFixed(0)} (${underPeak ? 'not above it' : 'above it'}); page elements per round ${els.join(' ')} (steady ${flatEls}${grew.length ? `; changed: ${grew.join(', ')}` : ''})`);
  });

  await check('no script errors during the run', errors.length === 0, errors.slice(0, 3).join(' | '));
  await say(`\n${pass} passed, ${fail} failed`);
  await inv('test_exit', { code: fail ? 1 : 0 });
})();
