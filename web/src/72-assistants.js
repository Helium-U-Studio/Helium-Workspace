  // ---------- Assistants (3.0, decision 036): what Claude may read and add, through helium-mcp ----------
  // Rust keeps the door (mcp.rs) and checks the token and the lock; this part decides what is
  // shared. Off by default. Each area is off, read, read and add, or edit (3.3: change and delete
  // too). Never shared, whatever Private is: anything Sensitive, on the streaming hide-list, locked,
  // or in the Vault; secrets and file paths. Every write is shown to the person and happens only on
  // Allow, or without asking while a time they allowed runs; deleting asks every time.
  // Ownership: one event listener for the app's life; asstUI.asking is the one question on screen
  // (others wait in asstUI.queue, at most ASST_QUEUE_MAX); the log is the last ASST_LOG_MAX calls.
  const ASST_AREAS = window.AssistKinds.AREAS;
  const ASST_LEVELS = ['off', 'read', 'write', 'edit']; // each holds the ones before it
  const ASST_LEVEL_NAMES = [['off', 'Off', 'Not shared'], ['read', 'Read', 'Claude may read everything here that is not private'], ['write', 'Add', 'Claude may read, and ask to add; Helium shows it and waits for your Allow'], ['edit', 'Edit', 'Claude may read, and ask to add, change or delete; Helium shows what changes and waits for your Allow']];
  const ASST_ASK_MS = 110 * 1000; // a question answers itself with no before the door gives up on it (mcp.rs, ANSWER_TIMEOUT)
  const ASST_TRUST_MS = 30 * MIN; // “Allow for 30 minutes”
  const ASST_LOG_MAX = 100;
  const ASST_QUEUE_MAX = 5;
  const ASST_MAX_DAYS = 62;
  const ASST_MAX_ROWS = 300;
  const ASST_TEXT_MAX = 20000; // characters of one note given out
  const ASST_TITLE_MAX = 200;
  const ASST_NOTE_MAX = 5000; // characters of text an assistant may add
  const asstUI = { asking: null, queue: [], log: [], status: null, wired: false, trustUntil: 0, trustTimer: 0, askMs: ASST_ASK_MS }; // trustUntil: in memory only, so closing or locking Helium ends it
  function asstPrefs() {
    const a = state.settings.assistants;
    const ok = a && typeof a === 'object' ? a : {};
    const areas = {}, full = {};
    for (const [id] of ASST_AREAS) { const v = ok.areas && ok.areas[id]; areas[id] = ASST_LEVELS.includes(v) ? v : 'off'; if (ok.full && ok.full[id] === true) full[id] = true; }
    return (state.settings.assistants = { on: ok.on === true, areas, full });
  }
  const asstCan = (area, level = 'read') => { const p = asstPrefs(); return p.on && ASST_LEVELS.indexOf(p.areas[area]) >= ASST_LEVELS.indexOf(level); };
  // Before 3.3 an area gave out titles and times only. What was allowed then does not grow by
  // itself: the tools that read and edit everything work in an area once its level is picked in 3.3.
  const asstOpen = (area, level) => asstCan(area, level) && asstPrefs().full[area] === true;
  const asstOld = (p) => ASST_AREAS.filter(([id]) => p.areas[id] !== 'off' && !p.full[id]);
  const asstTrusted = () => asstUI.trustUntil > Date.now();
  function asstTrust(on) {
    clearTimeout(asstUI.trustTimer);
    asstUI.trustUntil = on ? Date.now() + ASST_TRUST_MS : 0;
    asstUI.trustTimer = on ? setTimeout(() => asstTrust(false), ASST_TRUST_MS) : 0;
    mcpPaint();
  }
  // may this be given out? (the hide-list is applied whether or not Private is on)
  const asstShare = {
    ev: (e) => !boxHas(e.id) && !e.sensitive && !e.locked && !pvAlways(() => pvGoneEv(e)) && !(e.board && (findBoard(e.board) || {}).sensitive),
    note: (n) => !boxHas(n.id) && !n.sensitive && !n.locked && !n.kind && !pvAlways(() => pvGoneNote(n)),
    post: (p) => !boxHas(p.id) && !p.sensitive && !p.locked && !pvAlways(() => pvGonePost(p)),
    page: (p) => !boxHas(p.id) && !p.sensitive && !p.locked && !pvAlways(() => pvGonePage(p)),
    lib: (x) => !boxHas(x.id) && !x.sensitive && !x.locked && !pvAlways(() => pvGoneLib(x)),
    board: (b, w) => !boxHas(b.id) && !boxHas(w && w.id) && !b.sensitive && !pvAlways(() => pvGoneBoard(b, w)),
  };
  const asstStr = (v, max) => (typeof v === 'string' ? [...v].filter((ch) => { const c = ch.charCodeAt(0); return c >= 32 || c === 9 || c === 10 || c === 13; }).join('').trim().slice(0, max) : '');
  const asstDay = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(R.parse(v).getTime()) ? v : null);
  const asstWhen = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) && !Number.isNaN(R.parse(v).getTime()) ? v : null);
  const asstEsc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const asstPara = (t) => t.split(/\n+/).map((l) => `<p>${asstEsc(l)}</p>`).join('');
  const asstNo = (area) => { throw new Error(`“${(ASST_AREAS.find((a) => a[0] === area) || [])[1] || area}” is not shared with assistants (Settings › Assistants in Helium).`); };

  // ----- the tools -----
  const ASST_TOOLS = {
    helium_overview() {
      const p = asstPrefs();
      const c = asstCtx(), d = asstDraft();
      const count = (id) => (asstOpen(id, 'read') ? Object.fromEntries(Object.entries(AssistKinds.KINDS).filter(([, k]) => k.area === id).map(([kind]) => [kind, Assist.find(c, d, { kind, limit: 1 }).total])) : undefined);
      const means = { read: 'read', write: 'read and add', edit: 'read, add, change and delete' };
      return { app: 'Helium Workspace', today: R.fmtDate(new Date()), areas: ASST_AREAS.map(([id, name]) => ({ area: id, name, access: p.areas[id] === 'off' ? 'off' : p.full[id] ? means[p.areas[id]] : 'only the list_ and add_ tools (the person has not yet opened this area to the newer tools: the MCP button in Helium › Permissions)', items: count(id) })),
        how: 'describe_items says what each kind of item holds; find_items and get_item read; change_items adds, changes and deletes.', asks: asstTrusted() ? 'The person lets you add and change without asking for now. Deleting still asks.' : 'The person is shown every change and allows or denies it.',
        note: 'Items the person marked private are not included in any answer.' };
    },
    list_events(a) {
      if (!asstCan('calendar')) asstNo('calendar');
      const from = asstDay(a.from), to = asstDay(a.to);
      if (!from || !to || to < from) throw new Error('Give from and to as YYYY-MM-DD, with to on or after from.');
      const s = R.parse(from), e = R.addDays(R.parse(to), 1);
      if ((e - s) / R.DAY > ASST_MAX_DAYS) throw new Error(`Ask for at most ${ASST_MAX_DAYS} days at a time.`);
      const occ = R.allOccurrences(state.events.filter((x) => x.start && !isTask(x) && asstShare.ev(x)), s, e).sort((x, y) => x.start - y.start);
      return { events: occ.slice(0, ASST_MAX_ROWS).map((o) => ({ id: o.ev.id, title: o.ev.title || '', start: R.fmt(o.start), end: R.fmt(o.end), all_day: !!o.ev.allDay, repeats: o.ev.repeat && o.ev.repeat.freq !== 'none' ? o.ev.repeat.freq : undefined, category: (catOf(o.ev) || {}).name, location: o.ev.location || undefined })), more: occ.length > ASST_MAX_ROWS };
    },
    list_tasks(a) {
      if (!asstCan('tasks')) asstNo('tasks');
      const all = state.events.filter((e) => isTask(e) && !e.board && asstShare.ev(e)).filter((e) => !a.open_only || isRepeating(e) || !(e.done || []).length);
      return { tasks: all.slice(0, ASST_MAX_ROWS).map((e) => ({ id: e.id, title: e.title || '', due: e.start ? e.start.slice(0, 10) : undefined, done: !isRepeating(e) && (e.done || []).length > 0, repeats: isRepeating(e) ? e.repeat.freq : undefined, priority: PRIO[e.priority || 0] || undefined })), more: all.length > ASST_MAX_ROWS };
    },
    list_boards() {
      if (!asstCan('boards')) asstNo('boards');
      let left = ASST_MAX_ROWS;
      return { boards: allBoards().filter(({ w, b }) => asstShare.board(b, w)).map(({ w, b }) => ({ workspace: w.name, project_id: w.id, board: b.name, board_id: b.id, lists: b.lists.map((l) => { const cards = cardsIn(b.id, l.id).filter(asstShare.ev).slice(0, Math.max(0, left)); left -= cards.length; return { list: l.name, list_id: l.id, cards: cards.map((c) => ({ id: c.id, title: c.title || '', due: c.start ? c.start.slice(0, 10) : undefined, done: isDoneEv(c, '') || isDoneList(l) })) }; }) })), more: left <= 0 };
    },
    list_pages(a) {
      if (!asstCan('pages')) asstNo('pages');
      const q = asstStr(a.query, 100).toLowerCase();
      const names = new Map(state.workspaces.map((w) => [w.id, w]));
      const shared = state.pages.filter(asstShare.page), ids = new Set(shared.map((p) => p.id));
      const rows = shared.filter((p) => !q || `${p.title}\n${p.summary}\n${pvPlain(p)}`.toLowerCase().includes(q));
      return { pages: rows.slice(0, ASST_MAX_ROWS).map((p) => { const w = names.get(p.ws); return { id: p.id, project: w && w.name, title: p.title || '', description: p.summary || undefined, column: w && (prColumns(w).find((c) => c.id === p.column) || {}).name, inside: p.parent && ids.has(p.parent) ? p.parent : undefined, updated: p.updated }; }), more: rows.length > ASST_MAX_ROWS };
    },
    read_page(a) {
      if (!asstCan('pages')) asstNo('pages');
      const id = asstStr(a.id, 80), p = state.pages.find((x) => x.id === id && asstShare.page(x));
      if (!p) throw new Error('There is no page with that id that is shared.'); // the same answer for hidden and missing
      const text = htmlToMd(p.html, { pages: true });
      return { id: p.id, title: p.title || '', description: p.summary || undefined, text: text.slice(0, ASST_TEXT_MAX), cut_short: text.length > ASST_TEXT_MAX };
    },
    list_notes(a) {
      if (!asstCan('notes')) asstNo('notes');
      const q = asstStr(a.query, 100).toLowerCase();
      const hit = (title, x) => !q || `${title}\n${pvPlain(x)}`.toLowerCase().includes(q);
      const rows = [
        ...state.notes.filter(asstShare.note).filter((n) => hit(n.title || '', n)).map((n) => ({ id: n.id, kind: 'sticky note', title: n.title || pvPlain(n).trim().slice(0, 60), updated: n.updated })),
        ...LIFE().posts.filter(asstShare.post).filter((p) => hit(p.title || '', p)).map((p) => ({ id: p.id, kind: 'life note', title: p.title || '', topic: (LIFE().topics.find((t) => t.id === p.topic) || {}).name, tags: p.tags && p.tags.length ? p.tags : undefined, updated: p.updated })),
      ];
      return { notes: rows.slice(0, ASST_MAX_ROWS), more: rows.length > ASST_MAX_ROWS };
    },
    read_note(a) {
      if (!asstCan('notes')) asstNo('notes');
      const id = asstStr(a.id, 80);
      const n = state.notes.find((x) => x.id === id && asstShare.note(x)) || LIFE().posts.find((x) => x.id === id && asstShare.post(x));
      if (!n) throw new Error('There is no note with that id that is shared.'); // the same answer for hidden and missing
      const text = pvPlain(n).replace(/[ \t]+/g, ' ').trim();
      return { id: n.id, title: n.title || '', text: text.slice(0, ASST_TEXT_MAX), cut_short: text.length > ASST_TEXT_MAX };
    },
    list_library(a) {
      if (!asstCan('library')) asstNo('library');
      const q = asstStr(a.query, 100).toLowerCase();
      const rows = LIB().items.filter(asstShare.lib).filter((x) => !pvAlways(() => pvGoneShelf(x.shelf))).filter((x) => !q || `${x.title}\n${(x.tags || []).join(' ')}`.toLowerCase().includes(q));
      return { items: rows.slice(0, ASST_MAX_ROWS).map((x) => ({ title: x.title || '', shelf: x.shelf, tags: x.tags && x.tags.length ? x.tags : undefined, kind: x.written ? 'document written in Helium' : (x.ext || 'file') })), more: rows.length > ASST_MAX_ROWS };
    },
    // ----- writes: validated first, then shown to the person -----
    add_event(a, who) {
      if (!asstCan('calendar', 'write')) asstNo('calendar');
      const title = asstStr(a.title, ASST_TITLE_MAX), start = asstWhen(a.start) || (asstDay(a.start) && `${a.start}T09:00`);
      if (!title || !start) throw new Error('Give a title, and start as YYYY-MM-DDTHH:MM.');
      const allDay = a.all_day === true;
      let end = asstWhen(a.end);
      if (!end || R.parse(end) <= R.parse(start)) end = R.fmt(new Date(R.parse(start).getTime() + 60 * MIN));
      const notes = asstStr(a.notes, ASST_NOTE_MAX);
      return asstAsk(who, `add this event to your calendar?\n\n“${title}”\n${allDay ? start.slice(0, 10) + ', all day' : `${start.replace('T', ' ')} to ${end.replace('T', ' ')}`}${notes ? `\n\nNotes: ${notes.slice(0, 300)}${notes.length > 300 ? '…' : ''}` : ''}`, 'Add event', () => {
        const now = new Date().toISOString();
        const ev = { id: uid(), type: 'event', title, start: allDay ? `${start.slice(0, 10)}T00:00` : start, end: allDay ? `${start.slice(0, 10)}T00:00` : end, allDay, category: null, repeat: { freq: 'none', interval: 1 }, reminder: null, desc: notes ? asstPara(notes) : '', exceptions: [], created: now, updated: now };
        const before = snapshot();
        state.events.push(ev); save(); render(); undoable('Added by an assistant', before);
        return { added: 'event', title, start: ev.start };
      });
    },
    add_task(a, who) {
      if (!asstCan('tasks', 'write')) asstNo('tasks');
      const title = asstStr(a.title, ASST_TITLE_MAX), due = a.due == null || a.due === '' ? null : asstDay(a.due);
      if (!title || (a.due && !due)) throw new Error('Give a title, and due (if any) as YYYY-MM-DD.');
      const notes = asstStr(a.notes, ASST_NOTE_MAX);
      return asstAsk(who, `add this task?\n\n“${title}”${due ? `\nDue ${due}` : ''}${notes ? `\n\nNotes: ${notes.slice(0, 300)}${notes.length > 300 ? '…' : ''}` : ''}`, 'Add task', () => {
        const now = new Date().toISOString();
        const ev = { id: uid(), type: 'task', title, start: due ? `${due}T00:00` : null, end: due ? `${due}T00:00` : null, allDay: true, category: null, repeat: { freq: 'none', interval: 1 }, reminder: null, desc: notes ? asstPara(notes) : '', exceptions: [], done: [], checklist: [], priority: 0, project: null, board: null, list: null, order: 0, created: now, updated: now };
        const before = snapshot();
        state.events.push(ev); save(); render(); undoable('Added by an assistant', before);
        return { added: 'task', title, due: due || undefined };
      });
    },
    add_note(a, who) {
      if (!asstCan('notes', 'write')) asstNo('notes');
      const title = asstStr(a.title, 140), text = asstStr(a.text, ASST_NOTE_MAX);
      if (!title || !text) throw new Error('Give a title and the text.');
      return asstAsk(who, `add this Life Note?\n\n“${title}”\n\n${text.slice(0, 400)}${text.length > 400 ? '…' : ''}`, 'Add note', () => {
        const now = new Date().toISOString();
        let topic = (vTopics()[0] || LIFE().topics[0] || {}).id;
        if (!topic) { const tp = { id: uid(), name: 'Notes', color: COLORS[0] }; LIFE().topics.push(tp); topic = tp.id; }
        const p = { id: uid(), topic, title, html: asstPara(text), tags: ['assistant'], pinned: false, created: now, updated: now };
        const before = snapshot();
        LIFE().posts.unshift(p); save(); if (state.mode === 'library') renderLibrary(); undoable('Added by an assistant', before);
        return { added: 'life note', title };
      });
    },
  };

  // ----- asking before a write: one question at a time, the rest wait their turn -----
  // A window with something half-filled in it (an event being edited) also makes it wait: the
  // question would cover it, and saving that window would write over what the assistant changed.
  const asstBusy = () => !!document.querySelector('.overlay:not([hidden])');
  function asstAsk(who, question, yes, doIt, { deletes = false, wide = false } = {}) {
    return new Promise((resolve, reject) => {
      const job = { who, question, yes, doIt, resolve, reject, deletes, wide, until: Date.now() + asstUI.askMs };
      if (asstUI.asking || asstUI.queue.length || asstBusy()) {
        if (asstUI.queue.length >= ASST_QUEUE_MAX) return reject(new Error('Helium has several questions waiting already. Try again in a moment.'));
        asstUI.queue.push(job);
        if (!asstUI.asking && !asstUI.retry) asstUI.retry = setTimeout(asstNextAsk, 1500);
        mcpPaint();
        return;
      }
      asstShowAsk(job);
    });
  }
  const asstRun = (job) => { try { job.resolve(job.doIt()); } catch (e) { job.reject(e); } };
  function asstShowAsk(job) {
    if (asstTrusted() && !job.deletes) { asstRun(job); return asstNextAsk(); } // they said yes for a while
    asstUI.asking = job;
    mcpPaint();
    let answered = false;
    const box = $('#confirm-overlay').querySelector('.modal'), text = $('#confirm-text'), no = $('#confirm-no');
    const more = el('button', 'btn ghost', 'Allow for 30 minutes');
    more.type = 'button'; more.id = 'confirm-trust';
    more.title = 'This, and everything Claude adds or changes in the next 30 minutes, without asking. Deleting still asks';
    const done = (fn) => {
      if (answered) return;
      answered = true;
      clearTimeout(timer); more.remove(); box.classList.remove('asst-ask', 'asst-wide'); text.removeAttribute('tabindex');
      asstUI.asking = null;
      fn(); asstNextAsk(); mcpPaint();
    };
    askConfirm(`An assistant (${job.who}) wants to ${job.question}`, job.yes, () => done(() => asstRun(job)), 'Deny');
    box.classList.add('asst-ask'); box.classList.toggle('asst-wide', job.wide);
    text.tabIndex = 0; text.scrollTop = 0; // a long list is read with the arrow keys
    const close = no.onclick;
    // Deny, Esc, or anything else that closes the question without Allow
    const refuse = (why) => { if (close) close(); done(() => job.reject(new Error(why))); };
    no.onclick = () => refuse('denied: the person pressed Deny in Helium.');
    const timer = setTimeout(() => { if (!answered) { refuse('The person did not answer in Helium in time, so nothing was changed.'); toast('Claude’s question closed by itself: nothing was changed.', null, { safe: true }); } }, Math.max(1000, job.until - Date.now()));
    if (!job.deletes) { more.onclick = () => { asstTrust(true); $('#confirm-yes').click(); }; $('#confirm-yes').before(more); }
    no.focus(); // a key pressed while typing elsewhere must never mean yes
    toast('An assistant is asking to change something.', null, { safe: true });
  }
  function asstNextAsk() {
    clearTimeout(asstUI.retry); asstUI.retry = 0;
    if (asstUI.asking) return;
    const now = Date.now();
    asstUI.queue = asstUI.queue.filter((j) => { if (j.until > now) return true; j.reject(new Error('Helium has a window open, so it could not ask the person in time. Nothing was changed.')); return false; });
    if (!asstUI.queue.length) { mcpPaint(); return; }
    if (asstBusy()) { asstUI.retry = setTimeout(asstNextAsk, 1500); return; }
    asstShowAsk(asstUI.queue.shift());
  }

  // ----- a call arrives -----
  async function asstCall(p) {
    const call = p && p.call, tool = p && p.tool, args = p && p.args && typeof p.args === 'object' ? p.args : {};
    const entry = { at: Date.now(), tool: String(tool).slice(0, 40), outcome: '' };
    let result, error;
    try {
      if (!asstPrefs().on) throw new Error('Assistants is turned off in Helium.');
      const fn = Object.prototype.hasOwnProperty.call(ASST_TOOLS, tool) ? ASST_TOOLS[tool] : null;
      if (!fn) throw new Error('Helium has no such tool.');
      const trusted = asstTrusted();
      result = await fn(args, 'Claude', entry);
      entry.outcome = !/^(add|change)_/.test(tool) ? 'answered' : trusted ? 'done' : 'allowed';
    } catch (e) {
      error = String(e && e.message || e).slice(0, 300);
      entry.outcome = /^denied/.test(error) ? 'denied' : 'refused';
    }
    asstUI.log.push(entry);
    if (asstUI.log.length > ASST_LOG_MAX) asstUI.log.shift();
    if (asstUI.status) asstUI.status.lastSeen = Date.now();
    mcpPaint();
    try { await api.mcpAnswer(call, error === undefined, error === undefined ? result : null, error || ''); } catch { /* the door closed meanwhile */ }
    if (state.mode === 'settings') render();
  }
  async function asstApply() {
    if (!asstPrefs().on && asstUI.trustUntil) asstTrust(false);
    if (!api || !api.mcpSet) return;
    try { asstUI.status = await api.mcpSet(asstPrefs().on); } catch (e) { asstUI.status = { on: false, error: String(e && e.message || e) }; }
    mcpPaint();
  }
  function wireAssistants() {
    if (asstUI.wired || !api || !api.onMcpCall) return;
    asstUI.wired = true;
    api.onMcpCall(asstCall);
    if (api.onMcpConn) api.onMcpConn((p) => { asstUI.connEvents = (asstUI.connEvents || 0) + 1; asstUI.maxConnected = Math.max(asstUI.maxConnected || 0, (p && p.connected) | 0); if (asstUI.status) { asstUI.status.connected = (p && p.connected) | 0; if (asstUI.status.connected) asstUI.status.lastSeen = Date.now(); } mcpPaint(); });
    wireMcpButton();
    asstApply();
  }

  // Settings › Assistants
  function asstSettingsRows() {
    const p = asstPrefs(), st = asstUI.status || {};
    const set = (fn) => { fn(state.settings.assistants); save(); asstApply().then(() => { if (state.mode === 'settings') render(); }); };
    const rows = [{ label: 'The MCP button', hint: 'The MCP button at the bottom left of the side bar shows whether Claude is connected and opens these controls, the set-up steps and what Claude asked for.', button: 'Open the MCP panel', action: () => mcpOpen(true) },
      { label: 'Let Claude connect', hint: p.on ? `On${st.error ? `, but: ${st.error}` : ''}. Claude can use only what is turned on below, through the helium-mcp program on this computer. Nothing listens beyond this computer; Claude's answers still go through Anthropic.` : 'Off. Nothing is shared and nothing listens. Turn it on to let Claude Desktop or Claude Code read (and, if you allow, add to and edit) parts of Helium.',
      options: [[false, 'Off'], [true, 'On']], get: () => asstPrefs().on, set: (v) => set((a) => { a.on = v === true; }) }];
    if (!p.on) return rows;
    for (const [id, name] of ASST_AREAS) rows.push({ key: `__asst_${id}`, label: name, hint: p.areas[id] !== 'off' && !p.full[id] ? 'As before 3.3: titles and dates only. Pick a level again to let Claude use everything here.' : 'Add and Edit ask you first: Helium shows what would change, and you press Allow or Deny.',
      options: [['off', 'Off'], ['read', 'Read'], ['write', 'Read and add'], ['edit', 'Read, add, change and delete']], get: () => asstPrefs().areas[id], set: (v) => set((a) => { a.areas[id] = v; a.full[id] = true; }) });
    rows.push({ label: 'Set up Claude', hint: st.helper ? 'Copies the lines to paste into Claude Desktop’s settings file (Settings › Developer › Edit Config), or for “claude mcp add” in Claude Code. Restart Claude afterwards.' : 'The helium-mcp program is missing from this copy of Helium.',
      button: 'Copy the set-up lines', action: () => {
        if (!st.helper) return toast('The helium-mcp program is missing from this copy of Helium.', null, { safe: true });
        const cfg = JSON.stringify({ mcpServers: { 'helium-workspace': { command: st.helper, args: ['--data', st.data] } } }, null, 2);
        (api.copyText ? api.copyText(cfg) : navigator.clipboard.writeText(cfg)).then(() => toast('Copied. Paste it into Claude’s config file, then restart Claude.', null, { safe: true })).catch(() => toast('Could not copy.', null, { safe: true }));
      } });
    const last = asstUI.log.slice(-5).reverse().map((e) => `${new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ${e.tool}: ${e.outcome}`).join(' · ');
    rows.push({ label: 'What Claude asked for', hint: `${asstUI.log.length ? `${asstUI.log.length} ${asstUI.log.length === 1 ? 'call' : 'calls'} since Helium started. Latest: ${last}.` : 'Nothing yet since Helium started.'} Never shared: anything Sensitive, on the streaming hide-list, locked, or in the Vault; passwords and file paths. While Helium is locked, Claude is told “locked”.` });
    rows.push({ label: 'ChatGPT', hint: 'Not in this version. ChatGPT only connects to servers on the internet, never to a program on this computer, so it needs a tunnel from the internet to this PC. That will be its own, clearly labelled “needs internet” switch.' });
    return rows;
  }
  window.heliumDiagnostics.assistants = () => ({ prefs: asstPrefs(), status: asstUI.status, log: asstUI.log.map((e) => ({ ...e })), asking: asstUI.asking ? asstUI.asking.question : null, queued: asstUI.queue.length });
  window.heliumDiagnostics.assistantsAskMs = (ms) => { asstUI.askMs = ms || ASST_ASK_MS; };
  window.heliumDiagnostics.assistantsTrusted = () => asstTrusted();
  window.heliumDiagnostics.assistantsSet = async (prefs) => { state.settings.assistants = prefs; asstPrefs(); save(); await asstApply(); return asstUI.status; };
  // items for the Assistants check: shared ones and ones that must never be given out
  window.heliumDiagnostics.asstSeed = (today) => {
    const now = new Date().toISOString(), made = { events: [], notes: [], posts: [], topics: [], ws: [] };
    const ev = (title, extra = {}) => { const e = { id: uid(), type: 'event', title, start: `${today}T12:00`, end: `${today}T13:00`, allDay: false, category: null, repeat: { freq: 'none', interval: 1 }, reminder: null, desc: '', exceptions: [], created: now, updated: now, ...extra }; state.events.push(e); made.events.push(e.id); return e; };
    const task = (title, extra = {}) => ev(title, { type: 'task', allDay: true, start: `${today}T00:00`, end: `${today}T00:00`, done: [], checklist: [], priority: 0, ...extra });
    ev('ASSTplainEvent'); ev('ASSTsecretEvent', { sensitive: true }); ev('Zebraword event');
    task('ASSTplainTask'); task('Zebraword task');
    const ws = { id: uid(), name: 'ASSTws', boards: [{ id: uid(), name: 'ASSTboard', lists: [{ id: uid(), name: 'To do' }] }] }; state.workspaces.push(ws); made.ws.push(ws.id);
    task('ASSTboardCard', { board: ws.boards[0].id, list: ws.boards[0].lists[0].id });
    const n = { id: uid(), x: 40, y: 400, w: 200, h: 120, z: 1, color: '#fde68a', title: 'ASSTnote', html: '<p>ASSTnote body text</p>' }; state.notes.push(n); made.notes.push(n.id); made.note = n.id;
    const ln = { id: uid(), x: 300, y: 400, w: 200, h: 120, z: 1, color: '#fde68a', title: 'ASSTlockedNote', html: '<p>x</p>', locked: true }; state.notes.push(ln); made.notes.push(ln.id);
    const tp = { id: uid(), name: 'ASSThiddenTopic', color: '#a3e635' }; LIFE().topics.push(tp); made.topics.push(tp.id);
    const post = { id: uid(), topic: tp.id, title: 'ASSThiddenPost', html: '<p>secret</p>', tags: [], pinned: false, created: now, updated: now }; LIFE().posts.push(post); made.posts.push(post.id); made.hiddenPost = post.id;
    const h = pvHideList(); made.before = JSON.parse(JSON.stringify(h)); h.ids.push(tp.id); h.words.push('zebraword'); pvHideVer++;
    save(); return made;
  };
  window.heliumDiagnostics.asstFind = (title) => { const e = state.events.find((x) => x.title === title); return e ? JSON.parse(JSON.stringify(e)) : null; };
  window.heliumDiagnostics.asstHas = (title) => state.events.some((x) => x.title === title);
  window.heliumDiagnostics.asstRename = (from, to) => { const e = state.events.find((x) => x.title === from); if (e) { e.title = to; save(); } };
  window.heliumDiagnostics.asstUnseed = (m) => {
    state.events = state.events.filter((e) => !m.events.includes(e.id) && !/^ASST/.test(e.title || '')); state.workspaces = state.workspaces.filter((w) => !m.ws.includes(w.id));
    state.notes = state.notes.filter((n) => !m.notes.includes(n.id)); LIFE().posts = LIFE().posts.filter((p) => !m.posts.includes(p.id)); LIFE().topics = LIFE().topics.filter((t) => !m.topics.includes(t.id));
    state.settings.streamHide = pvHideClean(m.before); pvHideVer++; save(); render();
  };

  // ----- the MCP button (bottom left of the side bar) and its panel, as in Roblox Studio -----
  // The button always shows the state: Off · On (waiting for Claude) · Connected · Asking (a
  // question waits for Allow / Deny). The panel holds the switch, the set-up steps with copy
  // buttons, the permissions per area and what Claude asked for. One document listener (outside
  // click and Esc) for the app's life; the panel is redrawn only while open.
  const MCP_TABS = [['connect', 'Connect'], ['permissions', 'Permissions'], ['activity', 'Activity']];
  const MCP_ACTIVITY_SHOWN = 30;
  const mcpUI = { tab: '', wired: false };
  function mcpState() {
    const p = asstPrefs(), st = asstUI.status || {};
    if (!p.on) return { cls: 'mcp-off', word: 'Off', line: 'Off. Nothing is shared and nothing listens.' };
    if (st.error) return { cls: 'mcp-err', word: 'Problem', line: st.error };
    if (asstUI.asking || asstUI.queue.length) return { cls: 'mcp-ask', word: 'Asking', line: 'Claude is waiting for your Allow or Deny.' };
    if (asstTrusted()) return { cls: 'mcp-live', word: 'No asking', line: `Claude may add and change without asking until ${tm(new Date(asstUI.trustUntil))}. Deleting still asks.` };
    if ((st.connected | 0) > 0) return { cls: 'mcp-live', word: 'Connected', line: `Claude is connected${st.connected > 1 ? ` (${st.connected} sessions)` : ''}.` };
    const seen = st.lastSeen ? ` Last used at ${new Date(st.lastSeen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : '';
    return { cls: 'mcp-on', word: 'On', line: `On, waiting for Claude.${seen}` };
  }
  function mcpPaint() {
    const b = $('#btn-mcp');
    if (!b) return;
    const s = mcpState();
    b.classList.remove('mcp-off', 'mcp-on', 'mcp-live', 'mcp-ask', 'mcp-err');
    b.classList.add(s.cls);
    b.querySelector('.mcp-state').textContent = s.word;
    b.title = `Assistants (MCP): ${s.line} Press to open.`;
    b.setAttribute('aria-label', `MCP, ${s.word}. Open the Assistants panel`);
    if (!$('#mcp-pop').hidden) renderMcpPanel();
  }
  function mcpOpen(show) {
    const pop = $('#mcp-pop'), b = $('#btn-mcp');
    const open = show === undefined ? pop.hidden : !!show;
    pop.hidden = !open;
    b.setAttribute('aria-expanded', String(open));
    if (!open) { if (pop.contains(document.activeElement)) b.focus(); return; }
    if (!mcpUI.tab) mcpUI.tab = asstPrefs().on && (asstUI.status || {}).lastSeen ? 'permissions' : 'connect';
    if (api && api.mcpStatus) api.mcpStatus().then((st) => { asstUI.status = { ...(asstUI.status || {}), ...st }; mcpPaint(); }).catch(() => {});
    mcpPlace();
    renderMcpPanel();
    const first = pop.querySelector('button, select, input');
    if (first) first.focus();
  }
  // above the button, at the left; inside the window whatever its size
  function mcpPlace() {
    const pop = $('#mcp-pop'), b = $('#btn-mcp');
    const r = b && b.offsetParent ? b.getBoundingClientRect() : { left: 12, top: window.innerHeight - 12 };
    pop.style.top = 'auto';
    pop.style.left = `${Math.max(8, Math.min(window.innerWidth - 400, r.left))}px`;
    pop.style.bottom = `${Math.max(8, window.innerHeight - r.top + 8)}px`;
  }
  function renderMcpPanel() {
    const pop = $('#mcp-pop');
    const p = asstPrefs(), st = asstUI.status || {}, s = mcpState();
    // a redraw (a status update, a connection) keeps the focus where it was
    const a = pop.contains(document.activeElement) ? document.activeElement : null;
    const keep = a ? { cls: a.className, text: a.textContent, area: a.dataset.mcpArea, level: a.dataset.mcpLevel, tab: a.dataset.mcpTab } : null;
    pop.replaceChildren();
    // head: what it is, how it stands, the switch
    const head = el('div', 'mp-head');
    const now = el('div', 'mp-now');
    const title = el('div', 'mp-title'); title.append(el('span', `mcp-dot ${s.cls}`), document.createTextNode(' Assistants · MCP'));
    const line = el('div', 'set-hint mcp-line', s.line); line.setAttribute('role', 'status'); line.setAttribute('aria-live', 'polite');
    now.append(title, line);
    const sw = el('button', p.on ? 'mcp-switch on' : 'mcp-switch', p.on ? 'Turn off' : 'Turn on');
    sw.type = 'button'; sw.setAttribute('aria-pressed', String(p.on));
    sw.title = p.on ? 'Stop listening: Claude can no longer reach Helium' : 'Let Claude reach Helium, with what Permissions allows';
    sw.onclick = () => { state.settings.assistants.on = !p.on; save(); asstApply().then(() => { if (state.mode === 'settings') render(); }); };
    head.append(now, sw);
    pop.append(head);
    // tabs
    const tabs = el('div', 'views clock-tabs mcp-tabs');
    tabs.setAttribute('role', 'tablist');
    for (const [id, label] of MCP_TABS) {
      const t = el('button', mcpUI.tab === id ? 'active' : '', label);
      t.type = 'button'; t.setAttribute('role', 'tab'); t.setAttribute('aria-selected', String(mcpUI.tab === id));
      t.dataset.mcpTab = id;
      t.onclick = () => { mcpUI.tab = id; renderMcpPanel(); const again = pop.querySelector(`[data-mcp-tab="${id}"]`); if (again) again.focus(); };
      tabs.append(t);
    }
    tabs.onkeydown = (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const ids = MCP_TABS.map((t) => t[0]), i = ids.indexOf(mcpUI.tab);
      mcpUI.tab = ids[(i + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length];
      renderMcpPanel(); const again = pop.querySelector(`[data-mcp-tab="${mcpUI.tab}"]`); if (again) again.focus();
    };
    pop.append(tabs);
    const body = el('div', 'mcp-body'); body.setAttribute('role', 'tabpanel');
    pop.append(body);
    if (mcpUI.tab === 'permissions') mcpPermissions(body, p);
    else if (mcpUI.tab === 'activity') mcpActivity(body);
    else mcpConnect(body, p, st);
    if (keep) {
      const same = [...pop.querySelectorAll('button')].find((x) => (keep.tab && x.dataset.mcpTab === keep.tab) || (keep.area && x.dataset.mcpArea === keep.area && x.dataset.mcpLevel === keep.level) || (!keep.tab && !keep.area && x.className.split(' ')[0] === keep.cls.split(' ')[0] && (x.classList.contains('mcp-switch') || x.textContent === keep.text)));
      if (same) same.focus();
    }
  }
  const mcpConfig = (st) => JSON.stringify({ mcpServers: { 'helium-workspace': { command: st.helper, args: ['--data', st.data] } } }, null, 2);
  const mcpCodeLine = (st) => `claude mcp add helium-workspace -- "${st.helper}" --data "${st.data}"`;
  function mcpCopy(text, what) {
    (api && api.copyText ? api.copyText(text) : navigator.clipboard.writeText(text))
      .then(() => toast(`Copied ${what}.`, null, { safe: true }))
      .catch(() => toast('Could not copy.', null, { safe: true }));
  }
  function mcpConnect(body, p, st) {
    const steps = el('ol', 'mcp-steps');
    const step = (head, ...parts) => { const li = el('li'); li.append(el('div', 'mcp-step-h', head), ...parts.filter(Boolean)); steps.append(li); };
    const code = (text) => { const c = el('pre', 'mcp-code'); c.textContent = pvText(text); return c; };
    const copyBtn = (label, text, what) => { const b = el('button', 'mcp-copy', label); b.type = 'button'; b.onclick = () => mcpCopy(text, what); return b; };
    step(p.on ? 'Assistants is on.' : 'Turn Assistants on (the button above).', el('p', 'set-hint', 'Helium then listens on this computer only, and only for the helium-mcp program that Claude starts.'));
    if (!st.helper) {
      step('The helium-mcp program is missing.', el('p', 'set-hint', 'It should be in the mcp folder beside Helium Workspace.exe (the zip) or in the install folder. Keep the zip\u2019s folder together, or reinstall.'));
    } else {
      step('Claude Desktop', el('p', 'set-hint', 'Settings \u203a Developer \u203a Edit Config. Paste this inside the outer { } (if there is already an "mcpServers" part, add only the "helium-workspace" entry to it), save, and restart Claude.'), code(mcpConfig(st)), copyBtn('Copy for Claude Desktop', mcpConfig(st), 'the Claude Desktop lines'));
      step('Or Claude Code', el('p', 'set-hint', 'Run this once in a terminal.'), code(mcpCodeLine(st)), copyBtn('Copy for Claude Code', mcpCodeLine(st), 'the Claude Code command'));
    }
    step('Choose what Claude may use', (() => { const b = el('button', 'link', 'Open Permissions'); b.type = 'button'; b.onclick = () => { mcpUI.tab = 'permissions'; renderMcpPanel(); }; return b; })());
    step('Ask Claude', el('p', 'set-hint', 'For example \u201cWhat\u2019s on my calendar this week?\u201d or \u201cAdd a task to tune the parry window on Friday\u201d. Helium must be running and unlocked; anything Claude adds or changes asks you first.'));
    body.append(steps, el('p', 'set-hint mcp-note', 'What Claude reads becomes part of your chat with Claude, so it goes to Anthropic. Helium itself sends nothing anywhere. ChatGPT is not supported yet: it can only connect to servers on the internet, not to a program on your computer.'));
  }
  function mcpPermissions(body, p) {
    const set = (ids, v) => { for (const id of ids) { state.settings.assistants.areas[id] = v; state.settings.assistants.full[id] = true; } asstPrefs(); save(); renderMcpPanel(); if (state.mode === 'settings') render(); };
    if (!p.on) body.append(el('p', 'set-hint', 'Assistants is off, so nothing below is shared now. You can set it up first.'));
    if (asstTrusted()) {
      const t = el('p', 'mcp-asking', `Claude may add and change without asking until ${tm(new Date(asstUI.trustUntil))}. Deleting still asks. `);
      const stop = el('button', 'link', 'Ask me each time again'); stop.type = 'button'; stop.onclick = () => asstTrust(false);
      t.append(stop); body.append(t);
    }
    if (asstOld(p).length) body.append(el('p', 'mcp-asking', 'New in 3.3: Claude can read and edit everything in an area, not only titles. Pick a level again below for the areas you want; until then they stay as they were.'));
    const every = ASST_LEVELS.find((v) => ASST_AREAS.every(([id]) => p.areas[id] === v && (v === 'off' || p.full[id])));
    for (const [id, name] of [['all', 'Everything below'], ...ASST_AREAS]) {
      const all = id === 'all', level = all ? every : p.areas[id], old = !all && level !== 'off' && !p.full[id];
      const row = el('div', all ? 'mcp-perm mcp-perm-all' : 'mcp-perm');
      const lab = el('div', 'mcp-perm-name', name);
      if (old) lab.append(el('div', 'set-hint', 'as before 3.3'));
      const seg = el('div', 'mcp-seg'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', name);
      for (const [v, t, what] of ASST_LEVEL_NAMES) {
        const b = el('button', level === v ? 'on' : '', t);
        b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(level === v));
        b.dataset.mcpArea = id; b.dataset.mcpLevel = v;
        b.title = what;
        b.onclick = () => set(all ? ASST_AREAS.map((x) => x[0]) : [id], v);
        seg.append(b);
      }
      row.append(lab, seg);
      body.append(row);
    }
    body.append(el('p', 'set-hint mcp-note', 'Never shared, whatever is turned on and whether or not Private is on: anything Sensitive, anything on the streaming hide-list, locked notes, the Vault, Internet, passwords and file paths. Claude cannot change these permissions either. What it adds, changes or deletes can be undone with Ctrl+Z, except settings and music links.'));
  }
  function mcpActivity(body) {
    if (asstUI.asking) body.append(el('p', 'mcp-asking', 'A question is waiting for your Allow or Deny.'));
    const log = asstUI.log.slice(-MCP_ACTIVITY_SHOWN).reverse();
    if (!log.length) { body.append(el('p', 'set-hint', 'Nothing yet since Helium started.')); return; }
    const words = { answered: 'answered', allowed: 'you allowed', done: 'done, no question', denied: 'you denied', refused: 'refused' };
    const list = el('ul', 'mcp-log');
    for (const e of log) {
      const li = el('li', `mcp-${e.outcome}`);
      li.append(el('span', 'mcp-time', new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })), el('span', 'mcp-tool', e.detail ? pvText(e.detail, 'title') : e.tool.replace(/_/g, ' ')), el('span', 'mcp-out', words[e.outcome] || e.outcome));
      list.append(li);
    }
    body.append(list, el('p', 'set-hint', `${asstUI.log.length} ${asstUI.log.length === 1 ? 'call' : 'calls'} since Helium started (the last ${ASST_LOG_MAX} are kept, in memory only).`));
  }
  function wireMcpButton() {
    if (mcpUI.wired) return;
    mcpUI.wired = true;
    const b = $('#btn-mcp');
    if (!b) return;
    b.onclick = (e) => { e.stopPropagation(); mcpOpen(); };
    document.addEventListener('mousedown', (e) => { if (!$('#mcp-pop').hidden && !e.target.closest('#mcp-pop, #btn-mcp, #confirm-overlay')) mcpOpen(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#mcp-pop').hidden && $('#confirm-overlay').hidden) { e.preventDefault(); e.stopPropagation(); mcpOpen(false); } }, true);
    window.addEventListener('resize', () => { if (!$('#mcp-pop').hidden) mcpPlace(); });
    mcpPaint();
  }
  window.heliumDiagnostics.mcpPanel = () => ({ connEvents: asstUI.connEvents || 0, maxConnected: asstUI.maxConnected || 0, open: !$('#mcp-pop').hidden, tab: mcpUI.tab, button: $('#btn-mcp').querySelector('.mcp-state').textContent, cls: [...$('#btn-mcp').classList].find((c) => c.startsWith('mcp-') && c !== 'mcp-btn') });
