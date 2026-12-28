  // ---------- tasks: complete / uncomplete ----------
  function toggleDone(o) {
    if (!isDone(o)) petReact('Nice one!'); // about to be ticked
    const before = snapshot();
    const k = o.start ? R.fmtDate(o.start) : 'x';
    let nowDone = false;
    state.events = state.events.map((x) => {
      if (x.id !== o.ev.id) return x;
      if (isRepeating(x)) {
        const set = new Set(x.done || []);
        if (set.has(k)) set.delete(k);
        else { set.add(k); nowDone = true; }
        return { ...x, done: [...set] };
      }
      nowDone = !(x.done || []).length;
      const n = { ...x, done: nowDone ? [k] : [] };
      // A card follows its tick: into the board's "Done" list, and back to where it came from when unticked
      const board = x.board && findBoard(x.board);
      if (board) {
        const here = board.lists.find((l) => l.id === x.list);
        const doneList = board.lists.find(isDoneList);
        let to = null;
        if (nowDone && doneList && !isDoneList(here)) { to = doneList; n.prevList = x.list; }
        else if (!nowDone && isDoneList(here)) {
          to = board.lists.find((l) => l.id === x.prevList && !isDoneList(l)) || board.lists.find((l) => !isDoneList(l)) || null;
        }
        if (to) {
          n.list = to.id;
          n.order = cardsIn(board.id, to.id).reduce((m, c) => Math.max(m, (c.order || 0) + 1), 0);
        }
      }
      return n;
    });
    save();
    render();
    if (nowDone) {
      nar('done');
      removeAlert(o.key);
      undoable(`Completed “${o.ev.title}”`, before);
    }
  }

