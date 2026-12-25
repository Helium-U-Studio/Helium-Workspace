  // ---------- toast ----------
  let toastTimer;
  // While Stream privacy is on, names in “quotes”, addresses, folders and file names are covered
  // (cover.js) and the rest still says what happened; at Strict a toast says only "Notification".
  // { safe: true }: fixed app wording with nothing of yours in it, shown as it is.
  function toast(msg, action, opts) {
    const t = $('#toast');
    t.replaceChildren(el('span', null, !PV.on || (opts && opts.safe) ? msg : PV.level === 'strict' ? PV_GENERIC : Cover.message(msg)));
    if (action) {
      const b = el('button', 'link', action.label);
      b.style.marginLeft = '14px';
      b.style.color = 'var(--accent)';
      b.onclick = () => { action.fn(); t.hidden = true; };
      t.append(b);
    }
    t.classList.toggle('over-dock', !!document.querySelector('.dock')); // lies above the Dock
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 6000);
  }

  // ---------- mouse wheel ----------
  const px = (e, d) => (e.deltaMode === 1 ? d * 40 : e.deltaMode === 2 ? d * 400 : d); // lines/pages -> pixels
  const mainDelta = (e) => (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY);

  // Turns wheel movement into whole steps: one per mouse-wheel notch, and a calm rate on touchpads
  // free: the wheel's own scroll is left alone (a listener that may not stop it)
  function wheelStepper(onStep, free) {
    let acc = 0, lastEvent = 0, lastStep = 0;
    return (e) => {
      const d = px(e, mainDelta(e));
      if (!d) return;
      if (!free) e.preventDefault();
      const now = performance.now();
      if (now - lastEvent > 250) acc = 0;
      lastEvent = now;
      acc += d;
      if (Math.abs(acc) >= 60 && now - lastStep > 140) {
        onStep(Math.sign(acc));
        acc = 0;
        lastStep = now;
      }
    };
  }

  // can this element scroll further in the direction the wheel is going?
  const canScroll = (n, d) => (d > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0);

  let wheelMode = () => {}; // called at every redraw
  function wireWheel() {
    const opts = { passive: false };
    const calStep = wheelStepper((dir) => shift(dir));
    $('#cal-nav').addEventListener('wheel', calStep, opts);
    $('#mini').addEventListener('wheel', wheelStepper((dir) => shiftMini(dir)), opts);
    // the Day / Week / Month / Year switch: wheel down moves right, wheel up moves left
    // every switch loops round: past the last option comes the first again, and the other way
    const loopStep = (list, i, dir) => list[(((i + dir) % list.length) + list.length) % list.length];
    $('#mode').addEventListener('wheel', wheelStepper((dir) => {
      // the sections as the bar shows them, so a new one is never left out (Watch was, until 3.1.1)
      const modes = [...document.querySelectorAll('#mode button[data-mode]')].map((b) => b.dataset.mode);
      watchUI.byWheel = true; // Watch waits a moment before it opens a site, in case this only scrolls past
      setMode(loopStep(modes, Math.max(0, modes.indexOf(state.mode)), dir));
      watchUI.byWheel = false;
    }), opts);
    $('#views').addEventListener('wheel', wheelStepper((dir) => {
      setView(loopStep(VIEWS, Math.max(0, VIEWS.indexOf(state.view)), dir));
    }), opts);
    // Agenda / Tasks / Categories
    $('#side-cal .tabs').addEventListener('wheel', wheelStepper((dir) => {
      setTab(loopStep(TABS, Math.max(0, TABS.indexOf(state.tab)), dir));
    }), opts);

    const calFree = wheelStepper((dir) => shift(dir), true);
    const taken = (e) => {
      if (e.ctrlKey) return; // leave pinch / ctrl+wheel zoom alone
      // Boards: the wheel scrolls sideways through the lists, unless a list's own cards can still scroll
      if (state.mode === 'boards') {
        const board = e.target.closest('.board');
        if (!board) return;
        const cards = e.target.closest('.bl-cards');
        const vertical = !e.shiftKey && Math.abs(e.deltaY) >= Math.abs(e.deltaX);
        if (cards && vertical && canScroll(cards, e.deltaY)) return;
        if (board.scrollWidth <= board.clientWidth) return;
        const d = px(e, mainDelta(e));
        if (!d) return;
        e.preventDefault();
        board.scrollLeft += d;
        return;
      }
      // Calendar
      if (state.mode !== 'calendar') return;
      if (state.view === 'month') return calStep(e);
      if (state.view === 'year') {
        const year = e.target.closest('.year');
        if (year && !e.shiftKey && Math.abs(e.deltaY) >= Math.abs(e.deltaX) && canScroll(year, e.deltaY)) return;
        return calStep(e);
      }
    };
    // Day / week: the wheel scrolls the hours; over the day headers, sideways, or with Shift it changes week/day
    const left = (e) => { if (!e.ctrlKey && state.mode === 'calendar' && (e.target.closest('.tg-head') || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) calFree(e); };
    $('#view').addEventListener('wheel', left, { passive: true });
    // A listener that may stop the wheel makes the browser ask this page before every bit of
    // scrolling, whatever the page is busy with. So it is only there where the wheel is taken over
    // (Projects, Month and Year); everywhere else the browser scrolls by itself (3.6: until then it
    // was asked in every section, which is what made scrolling stutter).
    let on = false;
    wheelMode = () => {
      const want = state.mode === 'boards' || (state.mode === 'calendar' && (state.view === 'month' || state.view === 'year'));
      if (want === on) return;
      on = want;
      if (on) $('#view').addEventListener('wheel', taken, opts); else $('#view').removeEventListener('wheel', taken, opts);
      $('#view').removeEventListener('wheel', left); if (!on) $('#view').addEventListener('wheel', left, { passive: true });
    };
    wheelMode();
  }


  // ---------- colours ----------
  function inkFor(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#0f1115';
    const n = parseInt(m[1], 16);
    const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return lum > 0.55 ? '#0f1115' : '#ffffff';
  }
  // Colour swatches plus a rainbow one that opens a picker for any colour
  function paintSwatches(box, current, onPick, catColor) {
    box.replaceChildren();
    const cur = String(current || '').toLowerCase();
    for (const c of COLORS) {
      const b = el('button', c === cur ? 'on' : '');
      b.type = 'button';
      b.style.background = c;
      b.title = c === catColor ? 'Category colour' : c;
      b.onclick = () => onPick(c);
      box.append(b);
    }
    const custom = /^#[0-9a-f]{6}$/.test(cur) && !COLORS.includes(cur);
    const lab = el('label', 'swatch-custom' + (custom ? ' on' : ''));
    lab.title = 'Pick any colour';
    if (custom) lab.style.background = cur;
    const inp = el('input');
    inp.type = 'color';
    inp.value = /^#[0-9a-f]{6}$/.test(cur) ? cur : '#7c9cff';
    inp.addEventListener('change', () => onPick(inp.value.toLowerCase())); // 'change' fires once the picker closes
    lab.append(inp);
    box.append(lab);
  }

