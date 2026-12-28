  // ---------- boards ----------
  function renderBoardsNow() {
    // while Private is on, a board on the streaming hide-list (or in a hidden workspace) is not
    // shown: the first one that may be is, and the saved choice is left as it was
    const proj = prNow();
    let board = currentBoard();
    if (proj && !proj.boards.includes(board)) board = proj.boards.find((x) => !pvGoneBoard(x, proj)) || null;
    if (board && PV.on) {
      const w = state.workspaces.find((x) => x.boards.includes(board));
      if (pvGoneBoard(board, w)) board = (proj ? proj.boards : []).find((x) => !pvGoneBoard(x, proj)) || null;
    }
    if (board && !PV.on) state.boardId = board.id;
    pvFill($('#board-title'), board ? boardName(board) : proj ? proj.name : 'Projects');
    const bCards = board ? vEvents().filter((e) => isTask(e) && e.board === board.id) : [];
    const bDone = bCards.filter((e) => isDoneEv(e, '')).length;
    $('#board-progress').hidden = !bCards.length;
    $('#board-progress').title = `${bDone} of ${bCards.length} cards done`;
    $('#board-progress-text').textContent = `${bDone}/${bCards.length} done`;
    $('#board-progress-bar').style.width = `${bCards.length ? Math.round((bDone / bCards.length) * 100) : 0}%`;
    document.title = `${board ? board.name : 'Projects'} — Helium Workspace`;
    renderWorkspaces(board);

    const view = $('#view');
    const old = view.querySelector('.board');
    const scrollX = old ? old.scrollLeft : 0;
    const root = el('div', 'board');

    if (!board) {
      const empty = el('div', 'board-empty');
      empty.append(el('div', null, proj ? 'This project has no boards yet.' : 'No projects yet.'));
      const b = el('button', 'btn primary', proj ? '+ New board' : '+ New project');
      b.onclick = () => (proj ? newBoard(proj) : newWorkspace());
      empty.append(b);
      root.append(empty);
      view.replaceChildren(prBar(proj), root);
      return;
    }

    const q = state.boardFilter.trim().toLowerCase();
    const now = new Date(), today = R.startOfDay(now);
    for (const list of board.lists) {
      const all = cardsIn(board.id, list.id);
      const cards = all.filter((ev) => {
        if (pvGoneEv(ev)) return false;
        if (state.boardHideDone && isDoneEv(ev, '')) return false;
        if (!q) return true;
        const cat = catOf(ev);
        return `${ev.title} ${ev.notes || ''} ${cat ? cat.name : ''}`.toLowerCase().includes(q);
      });

      if (state.boardSort === 'priority') cards.sort((a, b) => (b.priority || 0) - (a.priority || 0) || (a.order || 0) - (b.order || 0));
      else if (state.boardSort === 'due') cards.sort((a, b) => (a.start ? 0 : 1) - (b.start ? 0 : 1) || String(a.start).localeCompare(String(b.start)));

      const col = el('div', 'bl' + (list.collapsed ? ' collapsed' : ''));
      col.dataset.list = list.id;
      const head = el('div', 'bl-head');
      const name = el('span', 'name', list.name);
      name.title = 'Rename, set a card limit or delete';
      const edit = el('button', 'row-edit', '✎');
      edit.title = name.title;
      name.onclick = edit.onclick = () => editList(board, list);
      const count = el('span', 'count');
      if (cards.length !== all.length) { count.textContent = `${cards.length}/${all.length}`; count.title = `Showing ${cards.length} of ${all.length}`; }
      else if (list.limit) {
        count.textContent = `${all.length}/${list.limit}`;
        count.title = `Limit: ${list.limit} card${list.limit === 1 ? '' : 's'}`;
        if (all.length > list.limit) count.classList.add('over');
      } else count.textContent = all.length;
      const fold = el('button', 'row-edit', list.collapsed ? '›' : '‹');
      fold.title = list.collapsed ? 'Expand list' : 'Collapse list';
      fold.onclick = (e) => { e.stopPropagation(); list.collapsed = !list.collapsed; save(); renderBoards(); };
      head.append(name, count);
      if (isDoneList(list) && all.length && !list.collapsed) {
        const clear = el('button', 'row-edit clear', 'Clear');
        clear.title = 'Delete every card in this list';
        clear.onclick = () => {
          const before = snapshot();
          state.events = state.events.filter((e) => !(e.board === board.id && e.list === list.id));
          save();
          render();
          undoable(`Cleared ${plural(all.length, 'card')} from “${list.name}”`, before);
        };
        head.append(clear);
      }
      head.append(edit, fold);

      // drag a list by its header to reorder lists
      head.draggable = true;
      head.addEventListener('dragstart', (e) => {
        if (state.dragId) return;
        state.dragList = list.id;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', 'list:' + list.id);
        col.classList.add('dragging');
      });
      head.addEventListener('dragend', () => {
        state.dragList = null;
        col.classList.remove('dragging');
        document.querySelectorAll('.drop').forEach((n) => n.classList.remove('drop'));
      });
      col.addEventListener('dragover', (e) => {
        if (!state.dragList || state.dragList === list.id) return;
        e.preventDefault();
        col.classList.add('drop');
      });
      col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('drop'); });
      col.addEventListener('drop', (e) => {
        if (!state.dragList) return;
        e.preventDefault();
        const id = state.dragList;
        state.dragList = null;
        const r = col.getBoundingClientRect();
        moveList(board, id, list.id, e.clientX > r.left + r.width / 2);
      });
      if (list.collapsed) {
        col.title = `${list.name} (collapsed)`;
        col.append(head);
        root.append(col);
        continue;
      }

      const body = el('div', 'bl-cards');
      for (const ev of cards) body.append(cardNode(ev, now, today));

      const add = el('input', 'bl-add');
      add.placeholder = '+ Add a card';
      add.maxLength = 200;
      add.dataset.list = list.id;
      add.onkeydown = (e) => {
        if (e.key === 'Enter' && add.value.trim()) { e.preventDefault(); addCard(board, list, add.value.trim()); }
        else if (e.key === 'Escape') { add.value = ''; add.blur(); }
      };

      dropTarget(col, (id, e) => {
        const nodes = [...body.querySelectorAll('.card:not(.dragging)')];
        const next = nodes.find((n) => { const r = n.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
        moveCard(id, board, list.id, next ? next.dataset.id : null);
      });
      col.append(head, body, add);
      root.append(col);
    }
    const addList = el('button', 'bl-new', '+ Add list');
    addList.onclick = () => askName({ heading: 'New list', name: '', onSave: (n) => board.lists.push({ id: uid(), name: n }) });
    root.append(addList);

    view.replaceChildren(prBar(proj), root);
    root.scrollLeft = scrollX;
    if (state.focusList) {
      const inp = [...root.querySelectorAll('.bl-add')].find((i) => i.dataset.list === state.focusList);
      state.focusList = null;
      if (inp) inp.focus();
    }
  }

  function moveList(board, id, targetId, after) {
    const moving = board.lists.find((l) => l.id === id);
    if (!moving || id === targetId) return;
    const lists = board.lists.filter((l) => l.id !== id);
    let i = lists.findIndex((l) => l.id === targetId);
    if (after) i++;
    lists.splice(i, 0, moving);
    board.lists = lists;
    save();
    render();
  }

  function cardNode(ev, now, today) {
    const o = ev.start ? { ev, start: R.parse(ev.start), end: R.parse(ev.end), key: ev.id + '|' + ev.start.slice(0, 10) } : bare(ev);
    const done = isDone(o);
    const card = el('div', 'card' + (done ? ' done' : ''));
    card.dataset.id = ev.id;
    if (evSel.has(ev.id)) card.classList.add('picked');
    card.style.borderLeftColor = colorOf(ev);
    // the cover: the first attached picture, else the first picture in the description
    const files = Array.isArray(ev.attach) ? ev.attach.filter((a) => a && a.file) : [];
    const pic = files.find((a) => a.kind === 'image');
    const cover = pic && api ? api.mediaUrl(pic.file) : coverOf(ev);
    if (cover) { const im = el('img', 'cover'); im.src = cover; im.alt = ''; im.draggable = false; im.loading = 'lazy'; card.append(im); }
    else if (files.some((a) => a.kind === 'video')) card.append(el('div', 'cover cover-video', '▶ Video'));
    const top = el('div', 'top');
    const t = tick(o);
    t.style.color = colorOf(ev);
    top.append(t, el('span', 'n', evT(ev)));
    card.append(top);

    const meta = el('div', 'meta');
    if (ev.priority) meta.append(el('span', 'prio p' + ev.priority, PRIO[ev.priority]));
    if (o.start) {
      const late = !done && !isRepeating(ev) && (ev.allDay ? o.start < today : o.start < now);
      meta.append(el('span', late ? 'over' : null, whenText(o) + (isRepeating(ev) ? ' ↻' : '')));
    }
    const ck = ev.checklist || [];
    if (ck.length) meta.append(el('span', null, `☑ ${ck.filter((i) => i.done).length}/${ck.length}`));
    const cat = catOf(ev);
    if (cat) meta.append(el('span', null, cat.name));
    if (ev.notes) { const d = el('span', null, '≡'); d.title = 'Has a description'; meta.append(d); }
    const inPages = pgOfCard(ev.id).length;
    if (inPages) { const d = el('span', null, `▤ ${inPages}`); d.title = `In ${plural(inPages, 'documentation page')}`; meta.append(d); }
    if (files.length) { const a = el('span', null, `📎 ${files.length}`); a.title = `${files.length} attached file${files.length === 1 ? '' : 's'}`; meta.append(a); }
    if (meta.children.length) card.append(meta);

    card.onclick = () => openEditor(o);
    makeDraggable(card, ev.id);
    return card;
  }

  // makes the card at the end of a list and returns it; the caller saves and draws
  function prAddCard(board, list, title, extra = {}) {
    const cards = cardsIn(board.id, list.id);
    const card = {
      id: uid(), type: 'task', title, start: null, end: null, allDay: true, color: null, category: null,
      repeat: { freq: 'none' }, reminder: null, notes: '', exceptions: [], checklist: [],
      done: isDoneList(list) ? ['x'] : [],
      board: board.id, list: list.id, order: cards.length ? (cards[cards.length - 1].order || 0) + 1 : 0,
      created: new Date().toISOString(), updated: new Date().toISOString(), ...extra,
    };
    state.events.push(card);
    return card;
  }
  function addCard(board, list, title) {
    prAddCard(board, list, title);
    state.focusList = list.id;
    save();
    render();
  }

  // Put a card in a list, before the card with id beforeId (or at the end)
  function moveCard(id, board, listId, beforeId) {
    const ev = byId(id);
    const list = board.lists.find((l) => l.id === listId);
    if (!ev || !isTask(ev) || !list) return;
    const cards = cardsIn(board.id, listId).filter((c) => c.id !== id);
    const at = beforeId ? cards.findIndex((c) => c.id === beforeId) : -1;
    cards.splice(at < 0 ? cards.length : at, 0, ev);
    const order = new Map(cards.map((c, i) => [c.id, i]));
    const changedList = ev.list !== listId || ev.board !== board.id;
    const from = (findBoard(ev.board) || { lists: [] }).lists.find((l) => l.id === ev.list);
    state.events = state.events.map((x) => {
      if (!order.has(x.id)) return x;
      const n = { ...x, board: board.id, list: listId, order: order.get(x.id) };
      if (x.id === id && changedList && !isRepeating(x)) {
        // dropping into a list called "Done" ticks the card; dragging it back out unticks it
        if (isDoneList(list)) n.done = (x.done || []).length ? x.done : ['x'];
        else if (isDoneList(from)) n.done = [];
      }
      return n;
    });
    save();
    render();
    if (changedList && isDoneList(list)) nar('card');
  }

  function renderWorkspaces(active) {
    const root = $('#ws-tree');
    root.replaceChildren();
    for (const w of state.workspaces) {
      if (pvGoneWs(w)) continue; // on the streaming hide-list while Private is on
      const onShow = prNow() === w;
      const box = el('div', 'ws' + (onShow ? ' on' : ''));
      const head = el('div', 'ws-head');
      const edit = el('button', 'row-edit', '✎');
      edit.title = 'Rename or delete project';
      edit.onclick = () => editWorkspace(w);
      const add = el('button', 'row-edit', '+');
      add.title = 'New board';
      add.onclick = () => newBoard(w);
      const name = el('button', 'name', w.name);
      name.title = `Open ${w.name}`;
      if (onShow) name.setAttribute('aria-current', 'true');
      name.onclick = () => prOpen(w);
      head.append(name, edit, add);
      head.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [{ label: 'Rename or delete…', fn: () => editWorkspace(w) }, pvHideRow(w.id, render, 'this project, its boards and its pages'), boxRow(w.id)]); };
      box.append(head);
      if (!w.boards.length) box.append(el('div', 'ws-empty', 'No boards yet'));
      for (const b of w.boards) {
        if (pvGoneBoard(b, w)) continue;
        const row = el('div', 'ws-board' + (active && b.id === active.id && state.projTab === 'boards' ? ' active' : ''));
        row.dataset.board = b.id;
        const n = vEvents().filter((e) => isTask(e) && e.board === b.id && !isDoneEv(e, '')).length;
        const ed = el('button', 'row-edit', '✎');
        ed.title = 'Rename or delete board';
        ed.onclick = (e) => { e.stopPropagation(); editBoard(w, b); };
        row.append(el('span', 'name', boardName(b)), el('span', 'count', n || ''), ed);
        row.onclick = () => prOpenBoard(b.id);
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.onkeydown = (e) => { if (e.target === row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); prOpenBoard(b.id); } };
        row.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [{ label: 'Rename or delete…', fn: () => editBoard(w, b) }, pvSensitiveRow([b], render), pvHideRow(b.id, render, 'this board and its cards'), boxRow(b.id)]); };
        box.append(row);
      }
      box.append(...boxStubs(['board'], w.id), pgSideRow(w), ...boxStubs(['page'], w.id));
      if (onShow && state.projTab === 'docs') box.append(pgTree(w));
      root.append(box);
    }
    root.append(...boxStubs(['project']));
  }

  const cardCount = (boardIds) => state.events.filter((e) => boardIds.includes(e.board)).length;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  function newWorkspace() {
    askName({ heading: 'New project', name: '', placeholder: 'e.g. the name of your game', onSave: (name) => {
      const b = { id: uid(), name: 'Board', lists: DEFAULT_LISTS.map((n) => ({ id: uid(), name: n })) };
      const w = { id: uid(), name, boards: [b] };
      state.workspaces.push(w);
      state.projectId = w.id;
      state.boardId = b.id;
      pgUI.open = null;
    } });
  }
  function newBoard(w) {
    askName({
      heading: `New board in ${w.name}`, name: '',
      onSave: (name) => {
        const b = { id: uid(), name, lists: DEFAULT_LISTS.map((n) => ({ id: uid(), name: n })) };
        w.boards.push(b);
        state.boardId = b.id;
        state.projectId = w.id;
        state.projTab = 'boards';
      },
    });
  }
  function editWorkspace(w) {
    askName({
      heading: 'Edit project', name: w.name,
      onSave: (name) => { w.name = name; },
      onDelete: () => {
        const before = snapshot();
        const ids = w.boards.map((b) => b.id);
        const n = cardCount(ids);
        state.workspaces = state.workspaces.filter((x) => x.id !== w.id);
        state.events = state.events.filter((e) => !ids.includes(e.board) && e.roadmap !== w.id); // its cards and its milestones
        const pages = state.pages.filter((p) => p.ws === w.id).length;
        state.pages = state.pages.filter((p) => p.ws !== w.id);
        return { msg: `Deleted the project “${w.name}” with ${plural(ids.length, 'board')}, ${plural(n, 'card')} and ${plural(pages, 'page')}`, before };
      },
    });
  }
  function editBoard(w, b) {
    askName({
      heading: 'Edit board', name: b.name,
      onSave: (name) => { b.name = name; },
      onDelete: () => {
        const before = snapshot();
        const n = cardCount([b.id]);
        w.boards = w.boards.filter((x) => x.id !== b.id);
        state.events = state.events.filter((e) => e.board !== b.id);
        return { msg: `Deleted board “${b.name}” and ${plural(n, 'card')}`, before };
      },
    });
  }
  function editList(board, list) {
    askName({
      heading: 'Edit list', name: list.name, limit: list.limit || null,
      onSave: (name, _color, limit) => { list.name = name; list.limit = limit; },
      onDelete: () => {
        const before = snapshot();
        const n = cardsIn(board.id, list.id).length;
        board.lists = board.lists.filter((l) => l.id !== list.id);
        state.events = state.events.filter((e) => !(e.board === board.id && e.list === list.id));
        return { msg: `Deleted list “${list.name}” and ${plural(n, 'card')}`, before };
      },
    });
  }

