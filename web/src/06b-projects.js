  // ---------- Projects (3.1): the section that was Boards, and what its five parts share ----------
  // A project is a workspace (decision 042): its boards are where they always were, and its
  // documentation is the pages whose `ws` is its id. The rules (tree, columns, sorting, dates)
  // are pure and tested in web/pages.js; these files draw them. Not to be confused with the code
  // folders of 62-projects.js, which are VS Code projects.
  // A milestone is an all-day event with `roadmap: <project id>`, so the Calendar, search, undo and
  // reminders have it for nothing; a card belongs to one through `milestone: <event id>`.
  const PG = window.Pages;
  const PR_TABS = [['overview', 'Overview'], ['boards', 'Boards'], ['docs', 'Documentation'], ['backlog', 'Backlog'], ['roadmap', 'Roadmap']];
  const PR_CHUNK = 100; // how many of a long list are drawn at first, and with each "Show more"
  const PR_ABOUT_MAX = 1000;

  // Pages and columns as stored, repaired. Called by load() once the projects are in place.
  function prLoad(data) {
    const raw = Array.isArray(data.pages) ? data.pages : [];
    state.workspaces = state.workspaces.filter((w) => w && typeof w.id === 'string');
    for (const w of state.workspaces) if (!Array.isArray(w.boards)) w.boards = [];
    // pages with no project left at all (a damaged file) get one, rather than being lost
    if (raw.length && !state.workspaces.length) state.workspaces.push({ id: uid(), name: 'Recovered pages', boards: [] });
    state.pages = PG.cleanPages(raw, new Map(state.workspaces.map((w) => [w.id, prColumns(w)])));
  }
  function prColumns(w) {
    if (!Array.isArray(w.docColumns) || !w.docColumns.length) w.docColumns = PG.cleanColumns(null, uid);
    return w.docColumns;
  }
  const prVisible = () => (PV.on ? state.workspaces.filter((w) => !pvGoneWs(w)) : state.workspaces);
  // the project on show: the one chosen, else the open board's, else the first
  function prNow() {
    const all = prVisible();
    return all.find((w) => w.id === state.projectId) || all.find((w) => w.boards.some((b) => b.id === state.boardId)) || all[0] || null;
  }
  // makes a board the one on show, without drawing
  function prShowBoard(id) {
    const hit = allBoards().find((x) => x.b.id === id);
    if (!hit) return false;
    state.boardId = id;
    state.projectId = hit.w.id;
    state.projTab = 'boards';
    return true;
  }
  function prOpenBoard(id) {
    if (!prShowBoard(id)) return;
    pgLeave();
    if (state.mode !== 'boards') return setMode('boards');
    save({ quiet: true });
    render();
  }
  function prOpen(w) {
    pgLeave();
    pgUI.open = null;
    state.projectId = w.id;
    if (!w.boards.some((b) => b.id === state.boardId) && w.boards.length) state.boardId = w.boards[0].id;
    save({ quiet: true });
    render({ resetScroll: true });
  }
  function prSection(id) {
    if (!PR_TABS.some(([t]) => t === id)) return;
    const w = prNow();
    if (w) state.projectId = w.id;
    pgLeave();
    if (id === 'docs' && state.projTab === 'docs') pgUI.open = null; // pressing it again goes back to the cards
    state.projTab = id;
    if (state.mode !== 'boards') return setMode('boards');
    save({ quiet: true });
    render({ resetScroll: true });
  }

  // every redraw of the section goes through here (00-core.js keepPlace: scroll and focus stay)
  function renderBoards() { return keepPlace(() => renderProjectNow(), $('#view')); }
  function renderProjectNow() {
    const tab = state.projTab, w = prNow();
    document.body.dataset.proj = tab;
    // the title bar's controls belong to a board; the other sections carry their own
    for (const n of $('#board-nav').children) if (n.id !== 'board-title' && n.id !== 'board-progress') n.hidden = tab !== 'boards';
    if (tab === 'boards' || !w) return renderBoardsNow();
    $('#board-progress').hidden = true;
    $('#board-title').textContent = ''; // the bar below names the project and the section
    document.title = `${w.name}: ${PR_TABS.find(([id]) => id === tab)[1]} — Helium Workspace`;
    renderWorkspaces(null);
    const root = tab === 'docs' ? pgSection(w) : tab === 'backlog' ? blSection(w) : tab === 'roadmap' ? rmSection(w) : ovSection(w);
    $('#view').replaceChildren(prBar(w), root);
    if (tab === 'docs') pgAfterDraw();
    if (tab === 'roadmap') rmAfterDraw();
  }
  // The wheel over the sections steps through them, as on every other strip. One stepper for good: the
  // bar is redrawn at each step, and a new stepper each time would forget how fast it may go.
  const prWheel = wheelStepper((dir) => {
    const i = PR_TABS.findIndex(([id]) => id === state.projTab);
    prSection(PR_TABS[(i + dir + PR_TABS.length) % PR_TABS.length][0]);
    stripReveal($('.pr-tabs .active')); // in a narrow window the strip scrolls
  });
  // the project's name and its sections, above whichever is open
  function prBar(w) {
    const bar = el('div', 'pr-bar');
    if (!w) return bar;
    const pick = el('button', 'pr-name', w.name);
    pick.title = 'Switch project';
    pick.setAttribute('aria-haspopup', 'menu');
    pick.onclick = () => {
      const r = pick.getBoundingClientRect();
      showMenu(r.left, r.bottom + 4, [...prVisible().map((x) => ({ label: `${x === w ? '✓ ' : '   '}${x.name}`, fn: () => prOpen(x) })), null, { label: 'New project…', fn: newWorkspace }]);
    };
    const tabs = el('div', 'views pr-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', `Sections of ${w.name}`);
    for (const [id, name] of PR_TABS) {
      const on = id === state.projTab;
      const b = el('button', on ? 'active' : '', name);
      b.dataset.proj = id;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      b.onclick = () => prSection(id);
      tabs.append(b);
    }
    tabs.addEventListener('wheel', prWheel, { passive: false }); // goes with the bar when it is redrawn
    tabs.onkeydown = (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const i = PR_TABS.findIndex(([id]) => id === state.projTab);
      prSection(PR_TABS[(i + step + PR_TABS.length) % PR_TABS.length][0]);
      const now = $('.pr-tabs .active');
      if (now) now.focus();
    };
    bar.append(pick, tabs);
    return bar;
  }
  // N: a new card, page or milestone, whichever this section is about
  function prNewKey() {
    if (state.projTab === 'docs') return pgNew();
    if (state.projTab === 'roadmap') return rmNew();
    if (state.projTab === 'backlog') { const i = $('.bk-add input'); if (i) i.focus(); return; }
    if (state.projTab !== 'boards') prSection('boards');
    $('#btn-new-card').click();
  }

  // ----- cards and milestones of one project, as plain rows for web/pages.js -----
  const prMilestones = (w) => vEvents().filter((e) => e.roadmap === w.id && !isTask(e) && e.start).map((e) => {
    const start = e.start.slice(0, 10), end = (e.end || e.start).slice(0, 10);
    return { id: e.id, ev: e, title: evT(e).replace(/^◆ /, ''), start, end: end < start ? start : end, done: e.reached === true };
  }).sort((a, b) => a.end.localeCompare(b.end) || a.start.localeCompare(b.start));
  function prRows(w) {
    return cached(`rows:${w.id}:${PV.on}:${PV.level}`, () => {
      const lists = new Map();
      for (const b of w.boards) if (!pvGoneBoard(b, w)) for (const l of b.lists) lists.set(`${b.id}/${l.id}`, { b, l });
      const names = new Map(prMilestones(w).map((m) => [m.id, m.title]));
      const out = [];
      for (const ev of vEvents()) {
        const at = ev.board && isTask(ev) ? lists.get(`${ev.board}/${ev.list}`) : null;
        if (!at) continue;
        const ms = names.has(ev.milestone) ? ev.milestone : '';
        out.push({ id: ev.id, ev, title: evT(ev), text: pvEvHidden(ev, 'body') ? '' : ev.notes || '', board: boardName(at.b), boardId: at.b.id, list: at.l.name, listId: at.l.id,
          done: isDoneEv(ev, '') || isDoneList(at.l), due: ev.start ? ev.start.slice(0, 10) : '', priority: ev.priority || 0, milestone: ms, milestoneName: ms ? names.get(ms) : '', updated: ev.updated || '' });
      }
      return out;
    });
  }
  const prToday = () => R.fmtDate(new Date());
  const prDay = (day) => { const d = R.parse(day); return `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() === new Date().getFullYear() ? '' : ` ${d.getFullYear()}`}`; };
  // how many days from today, in words
  function prWhen(day) {
    const n = PG.offset(prToday(), day);
    return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n < 0 ? `${-n} days ago` : `in ${n} days`;
  }
  function prMeter(done, total) {
    const p = total ? Math.round((done / total) * 100) : 0;
    const m = el('span', 'pr-meter');
    m.setAttribute('role', 'img');
    m.setAttribute('aria-label', `${done} of ${total} done`);
    const i = el('i');
    i.style.width = `${p}%`;
    m.append(i);
    return m;
  }
  // "Show 100 more" under a list that was cut; `key` remembers how far this one is open
  const prShown = new Map(); // key -> rows drawn; only sections looked at since the app started
  const prLimit = (key) => prShown.get(key) || PR_CHUNK;
  function prMore(key, total) {
    const n = prLimit(key);
    if (total <= n) return null;
    const b = el('button', 'pr-more', `Show ${Math.min(PR_CHUNK, total - n)} more (${total - n} left)`);
    b.onclick = () => {
      if (prShown.size > 200) prShown.clear();
      prShown.set(key, n + PR_CHUNK);
      renderBoards();
    };
    return b;
  }

  // ----- the editor window's Milestone and "In the documentation" -----
  function prFillMilestones(current) {
    const hit = allBoards().find((x) => x.b.id === f('board').value);
    const list = hit ? prMilestones(hit.w) : [];
    const sel = f('milestone');
    sel.replaceChildren(new Option('None', ''), ...list.map((m) => new Option(`${m.title} (${prDay(m.end)})`, m.id)));
    sel.value = list.some((m) => m.id === current) ? current : '';
    f('milestone-field').hidden = !list.length;
  }
  function pgFillLinks(ev) {
    const pages = ev ? pgOfCard(ev.id).filter((p) => !pvItemHidden(p)) : [];
    f('pages-field').hidden = !pages.length;
    f('pages').replaceChildren(...pages.map((p) => {
      const b = el('button', 'btn ghost', p.title || 'Untitled page');
      b.type = 'button';
      b.title = 'Save this and open the page';
      b.onclick = () => { $('#form').requestSubmit(); if (!state.editing) pgOpen(p.id); };
      return b;
    }));
  }
