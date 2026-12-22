  // ---------- Projects › Overview and Backlog ----------
  // Overview: how the project stands today, worked out from its cards, milestones and pages each
  // time it is drawn (nothing here is stored, except the "About" text on the project itself).
  // Backlog: every card of every board in one table, to sort, filter and change in place.
  const OV_LIST = 6; // lines in each Overview card
  function ovSection(w) {
    const rows = prRows(w), ms = prMilestones(w), today = prToday(), s = PG.summary(rows, ms, today);
    const root = el('div', 'ov-main');
    const card = (name, cls, ...kids) => { const c = el('section', `ov-card ${cls}`); c.append(el('h3', null, name), ...kids.filter(Boolean)); return c; };
    const go = (label, fn) => { const b = el('button', 'link', label); b.onclick = fn; return b; };
    const none = (text) => el('div', 'set-hint', text);

    const about = el('textarea', 'ov-about');
    about.rows = 2;
    about.maxLength = PR_ABOUT_MAX;
    about.placeholder = 'What is this project, in a sentence or two?';
    about.setAttribute('aria-label', 'About this project');
    about.value = typeof w.about === 'string' ? w.about : '';
    about.oninput = () => { w.about = about.value; save(); };

    const top = el('div', 'ov-top');
    const big = el('div', 'ov-big');
    big.append(el('b', null, `${s.percent}%`), el('span', 'set-hint', `${s.done} of ${plural(s.total, 'card')} done`));
    top.append(big, prMeter(s.done, s.total));

    const line = (r, right, late) => {
      const b = el('button', 'ov-row');
      b.append(el('span', 'name', r.title), el('span', late ? 'over' : 'set-hint', right));
      b.onclick = () => openEditor(occOf(r.ev));
      return b;
    };
    const cut = (list, make, more) => { const d = el('div', 'ov-list'); d.append(...list.slice(0, OV_LIST).map(make)); if (list.length > OV_LIST) d.append(go(`${list.length - OV_LIST} more in the Backlog`, more)); return d; };
    const toBacklog = () => { Object.assign(blUI, { sort: 'due', dir: 'asc', hideDone: true, text: '', board: '', milestone: '' }); prSection('backlog'); };

    const next = s.next;
    const nextCard = card('Next milestone', 'ov-next');
    if (next) {
      const p = PG.progressOf(rows, next.id);
      const b = el('button', 'ov-ms', `◆ ${next.title}`);
      b.onclick = () => openEditor(occOf(next.ev));
      nextCard.append(b, el('div', 'set-hint', `${prDay(next.end)}, ${prWhen(next.end)}`), prMeter(p.done, p.total), el('div', 'set-hint', p.total ? `${p.done} of ${plural(p.total, 'card')} done` : 'No cards in it yet. Pick it on a card, or in the Backlog.'));
    } else nextCard.append(none('None ahead.'), go('Plan one on the Roadmap', () => prSection('roadmap')));
    for (const m of s.late.slice(0, 3)) { const b = el('button', 'ov-row'); b.append(el('span', 'name', `◆ ${m.title}`), el('span', 'over', `was due ${prWhen(m.end)}`)); b.onclick = () => openEditor(occOf(m.ev)); nextCard.append(b); }

    const boards = el('div', 'ov-list');
    for (const b of w.boards) {
      if (pvGoneBoard(b, w)) continue;
      const mine = rows.filter((r) => r.boardId === b.id), done = mine.filter((r) => r.done).length;
      const row = el('button', 'ov-row');
      row.append(el('span', 'name', boardName(b)), prMeter(done, mine.length), el('span', 'set-hint', `${done}/${mine.length}`));
      row.onclick = () => prOpenBoard(b.id);
      boards.append(row);
    }
    const pages = vPages().filter((p) => p.ws === w.id);
    const recent = [...pages].sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
    const docs = el('div', 'ov-list');
    for (const p of recent.slice(0, OV_LIST)) { const b = el('button', 'ov-row'); b.append(el('span', 'name', pgTitle(p)), el('span', 'set-hint', p.updated ? ago(p.updated) : '')); b.onclick = () => pgOpen(p.id); docs.append(b); }
    const byCol = prColumns(w).map((c) => `${pages.filter((p) => p.column === c.id).length} ${c.name}`).join(' · ');

    const grid = el('div', 'ov-grid');
    grid.append(
      card('Progress', 'ov-progress', top, about),
      nextCard,
      card(s.overdue.length ? `Overdue (${s.overdue.length})` : 'Overdue', 'ov-late', s.overdue.length ? cut(s.overdue, (r) => line(r, prWhen(r.due), true), toBacklog) : none('Nothing is late.')),
      card('Due in the next 7 days', 'ov-soon', s.soon.length ? cut(s.soon, (r) => line(r, prWhen(r.due)), toBacklog) : none('Nothing due this week.')),
      card('Boards', 'ov-boards', boards.children.length ? boards : none('No boards yet.')),
      card('Documentation', 'ov-docs', pages.length ? el('div', 'set-hint', byCol) : null, pages.length ? docs : none('No pages yet.'), go(pages.length ? 'All pages' : 'Write the first one', () => prSection('docs'))));
    root.append(grid);
    return root;
  }

  // ----- Backlog -----
  const blUI = { text: '', board: '', milestone: '', hideDone: true, sort: 'priority', dir: 'desc', into: '' }; // memory only
  const BL_HEADS = [['title', 'Card'], ['board', 'Board'], ['list', 'List'], ['priority', 'Priority'], ['milestone', 'Milestone'], ['due', 'Due']];
  function blSection(w) {
    const all = prRows(w), ms = prMilestones(w);
    const boards = w.boards.filter((b) => !pvGoneBoard(b, w));
    if (!boards.some((b) => b.id === blUI.board)) blUI.board = '';
    if (blUI.milestone && blUI.milestone !== 'none' && !ms.some((m) => m.id === blUI.milestone)) blUI.milestone = '';
    const rows = PG.sortRows(PG.filterRows(all, blUI), blUI.sort, blUI.dir);
    const root = el('div', 'bk-main');
    const bar = el('div', 'pr-tools');
    const pick = (label, options, key) => {
      const s = el('select', 'rt-select');
      s.setAttribute('aria-label', label);
      s.append(...options.map(([v, t]) => new Option(t, v)));
      s.value = blUI[key];
      s.onchange = () => { blUI[key] = s.value; renderBoards(); };
      return s;
    };
    const find = el('input', 'plain-input pr-find');
    find.id = 'bk-filter';
    find.type = 'search';
    find.placeholder = 'Filter cards…';
    find.setAttribute('aria-label', 'Filter cards by title, description, board or milestone');
    find.value = blUI.text;
    find.oninput = () => { blUI.text = find.value; renderBoards(); };
    const hide = el('label', 'check');
    const tickHide = el('input');
    tickHide.type = 'checkbox';
    tickHide.checked = blUI.hideDone;
    tickHide.onchange = () => { blUI.hideDone = tickHide.checked; renderBoards(); };
    hide.append(tickHide, document.createTextNode(' Hide done'));
    bar.append(find, pick('Board', [['', 'Every board'], ...boards.map((b) => [b.id, boardName(b)])], 'board'), pick('Milestone', [['', 'Any milestone'], ['none', 'No milestone'], ...ms.map((m) => [m.id, m.title])], 'milestone'), hide,
      el('span', 'set-hint', rows.length === all.length ? plural(all.length, 'card') : `${rows.length} of ${plural(all.length, 'card')}`));

    // a quick way in: type, choose the board, Enter
    const add = el('form', 'bk-add');
    const name = el('input', 'plain-input');
    name.id = 'bk-new';
    name.placeholder = '+ Add a card and press Enter';
    name.maxLength = 200;
    name.setAttribute('aria-label', 'New card');
    const into = el('select', 'rt-select');
    into.setAttribute('aria-label', 'Board for the new card');
    const targets = boards.filter((b) => b.lists.length);
    into.append(...targets.map((b) => new Option(`into ${boardName(b)} · ${b.lists[0].name}`, b.id)));
    into.value = targets.some((b) => b.id === blUI.into) ? blUI.into : (targets[0] || {}).id || '';
    into.onchange = () => { blUI.into = into.value; };
    add.onsubmit = (e) => {
      e.preventDefault();
      const b = targets.find((x) => x.id === into.value), title = name.value.trim();
      if (!title) return;
      if (!b) return toast('Add a board with a list first.');
      prAddCard(b, b.lists[0], title, blUI.milestone && blUI.milestone !== 'none' ? { milestone: blUI.milestone } : {});
      save(); render();
      const again = $('#bk-new');
      if (again) { again.value = ''; again.focus(); }
    };
    add.append(name, into);

    const wrap = el('div', 'bk-wrap');
    const table = el('table', 'bk-table');
    const head = el('tr');
    head.append(el('th', 'bk-tick'));
    for (const [key, label] of BL_HEADS) {
      const th = el('th', `bk-${key}`);
      const on = blUI.sort === key;
      th.setAttribute('aria-sort', on ? (blUI.dir === 'asc' ? 'ascending' : 'descending') : 'none');
      const b = el('button', null, `${label}${on ? (blUI.dir === 'asc' ? ' ▲' : ' ▼') : ''}`);
      b.dataset.key = `sort-${key}`;
      b.onclick = () => { if (on) blUI.dir = blUI.dir === 'asc' ? 'desc' : 'asc'; else { blUI.sort = key; blUI.dir = key === 'priority' ? 'desc' : 'asc'; } renderBoards(); };
      th.append(b);
      head.append(th);
    }
    const thead = el('thead'), body = el('tbody');
    thead.append(head);
    const key = `backlog:${w.id}`, today = prToday();
    // one field of one card: keeps every other field, and is one undo step
    const change = (ev, patch) => { state.events = state.events.map((x) => (x.id === ev.id ? { ...x, ...patch, updated: new Date().toISOString() } : x)); save(); render(); };
    const cellPick = (label, value, options, onPick) => {
      const s = el('select', 'bk-pick');
      s.setAttribute('aria-label', label);
      s.append(...options.map(([v, t]) => new Option(t, v)));
      s.value = value;
      s.onchange = () => onPick(s.value);
      return s;
    };
    for (const r of rows.slice(0, prLimit(key))) {
      const tr = el('tr', r.done ? 'done' : '');
      tr.dataset.key = `bk-${r.id}`;
      const o = occOf(r.ev), b = boards.find((x) => x.id === r.boardId);
      const td = (cls, ...kids) => { const c = el('td', cls); c.append(...kids); tr.append(c); };
      const t = tick(o);
      t.style.color = colorOf(r.ev);
      const open = el('button', 'bk-open', r.title);
      open.onclick = () => openEditor(o);
      const due = el('button', 'bk-due' + (r.due && r.due < today && !r.done ? ' over' : ''), r.due ? prDay(r.due) : 'Set…');
      due.title = r.due ? prWhen(r.due) : 'Open the card to give it a date';
      due.onclick = () => openEditor(o);
      td('bk-tick', t);
      td('bk-title', open);
      td('bk-board', r.board.includes(PV_BAR) ? pvMask() : document.createTextNode(r.board));
      td('bk-list', cellPick('List', r.listId, b.lists.map((l) => [l.id, l.name]), (v) => moveCard(r.id, b, v, null)));
      td('bk-priority', cellPick('Priority', String(r.priority), PRIO.map((p, i) => [String(i), p || 'None']), (v) => change(r.ev, { priority: Number(v) })));
      td('bk-milestone', ms.length ? cellPick('Milestone', r.milestone, [['', '—'], ...ms.map((m) => [m.id, m.title])], (v) => change(r.ev, { milestone: v || null })) : el('span', 'set-hint', '—'));
      td('bk-due', due);
      body.append(tr);
    }
    table.append(thead, body);
    wrap.append(table);
    if (!rows.length) wrap.append(el('div', 'pg-empty', all.length ? 'No card matches. Clear the filter or show done cards.' : 'No cards in this project yet.'));
    const more = prMore(key, rows.length);
    if (more) wrap.append(more);
    root.append(bar, add, wrap);
    return root;
  }
