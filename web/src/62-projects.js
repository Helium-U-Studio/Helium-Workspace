  // ---------- Projects (2.8b): your code folders, opened in VS Code or GitHub Desktop ----------
  // A project is a folder you picked in the system's own folder dialog. Rust keeps the list
  // (projects.rs) and checks every path; this page only ever sends a project's id and a path
  // inside it. Git status is read-only and offline (gitstatus.rs): no fetch, no credentials.
  // Shown on the Desktop, under its dashboard, when at least one project exists; the side panel
  // always offers "Add a project folder…".
  const PJ_STATUS_FRESH_MS = 30 * 1000; // a status this new is not read again on a repaint
  const PJ_REL_MAX = 1024; // the same limit as projects.rs MAX_REL_LEN
  const PJ_LINE_MAX = 10000000; // devlinks.rs MAX_LINE
  const pjUI = { list: null, loading: false, error: '', status: {}, build: {}, installed: null };

  const pjApi = () => (api && api.projectsList ? api : null);

  async function pjLoad(force) {
    const a = pjApi();
    if (!a || pjUI.loading || (pjUI.list && !force)) return;
    pjUI.loading = true;
    try {
      pjUI.list = await a.projectsList();
      pjUI.error = '';
      if (!pjUI.installed) pjUI.installed = await a.devlinksInstalled().catch(() => null);
    } catch (e) { pjUI.list = pjUI.list || []; pjUI.error = String(e && e.message || e); }
    pjUI.loading = false;
    if (state.mode === 'desktop') renderDesktop();
  }

  // what the page shows for a git status: one line, or why there is none
  function pjStatusText(s) {
    if (!s) return 'Reading git status…';
    if (s.error) return s.error;
    if (!s.repo) return 'Not a git repository.';
    if (s.bare) return 'A bare repository (no working files).';
    const parts = [];
    parts.push(s.detached ? 'detached HEAD' : (s.branch || 'no branch'));
    if (s.unborn) parts.push('no commits yet');
    if (s.upstream) parts.push(s.upstream.ahead || s.upstream.behind ? `↑${s.upstream.ahead} ↓${s.upstream.behind} vs ${s.upstream.name}` : `up to date with ${s.upstream.name}`);
    const dirty = [];
    if (s.conflicted) dirty.push(`${s.conflicted} in conflict`);
    if (s.staged) dirty.push(`${s.staged} staged`);
    if (s.changed) dirty.push(`${s.changed} changed`);
    if (s.untracked) dirty.push(`${s.untracked} new`);
    parts.push(dirty.length ? dirty.join(', ') : 'nothing changed');
    if (s.state) parts.push(s.state);
    return parts.join(' · ');
  }
  function pjAgo(sec) {
    const d = Math.max(0, Date.now() / 1000 - sec);
    if (d < 90) return 'just now';
    if (d < 5400) return `${Math.round(d / 60)} min ago`;
    if (d < 36 * 3600) return `${Math.round(d / 3600)} h ago`;
    if (d < 60 * 86400) return `${Math.round(d / 86400)} days ago`;
    return new Date(sec * 1000).toLocaleDateString();
  }

  async function pjStatus(p, force) {
    const a = pjApi();
    if (!a || !p.present) return;
    const old = pjUI.status[p.id];
    if (!force && old && (old.pending || Date.now() - old.at < PJ_STATUS_FRESH_MS)) return;
    pjUI.status[p.id] = { ...(old || {}), pending: true, at: Date.now() };
    let s;
    try { s = await a.projectGitStatus(p.id); } catch (e) { s = { error: String(e && e.message || e) }; }
    pjUI.status[p.id] = { ...s, pending: false, at: Date.now() };
    pjPaintStatus(p.id);
  }
  function pjPaintStatus(id) {
    const s = pjUI.status[id];
    for (const box of document.querySelectorAll(`.pj-git[data-id="${id}"]`)) {
      box.textContent = pjStatusText(s && !s.pending ? s : null);
      box.classList.toggle('bad', !!(s && s.error));
      const last = box.nextElementSibling;
      if (last && last.classList.contains('pj-last')) last.textContent = s && s.last ? `Last commit ${s.last.id}: “${s.last.summary}”, ${pjAgo(s.last.time)}` : '';
    }
  }

  // a <select> of projects for a task or a focus session (2.8b). A project that is no longer on
  // this computer's list keeps its option, so opening and saving a task never drops it silently.
  function pjFillSelect(sel, current, none = 'None') {
    if (!pjUI.list) pjLoad(false);
    sel.replaceChildren(new Option(none, ''));
    for (const p of vProjects()) sel.append(new Option(p.name, p.id));
    if (current && !(pjUI.list || []).some((p) => p.id === current)) sel.append(new Option('(a project not on this computer)', current));
    sel.value = current || '';
  }
  // "This week: 3 h 20 min focused · 4 open tasks"
  function pjWeekLine(p) {
    const w = Habits.projectWeek(state.focusLog, Srs.dayKey(new Date()), p.id, state.settings.weekStart);
    const open = vEvents().filter((e) => isTask(e) && e.project === p.id && !(e.done || []).length).length;
    const h = Math.floor(w.minutes / 60), m = w.minutes % 60;
    const time = w.minutes ? `${h ? `${h} h ` : ''}${m ? `${m} min` : ''}`.trim() + ' focused' : 'no focus time';
    return `This week: ${time} · ${open === 1 ? '1 open task' : `${open} open tasks`}`;
  }

  // a program call's answer: done, or "not installed" with a way to get it
  function pjAnswer(r, done) {
    if (r && r.missing) {
      toast(r.message, r.download && api.openExternal ? { label: 'Get it (needs internet)', fn: () => api.openExternal(r.download) } : undefined);
      return false;
    }
    if (done) toast(done);
    return true;
  }
  const pjErr = (e) => toast(String(e && e.message || e));

  async function pjAdd() {
    const a = pjApi();
    if (!a) return toast('Project folders need the desktop app.');
    try {
      const p = await a.projectsAdd();
      if (!p) return;
      await pjLoad(true);
      toast(`Added “${p.name}”.`);
    } catch (e) { pjErr(e); }
  }
  async function pjVscode(p, path, line) {
    try { pjAnswer(await api.projectOpenVscode(p.id, path, line), `Opening ${p.name} in VS Code…`); } catch (e) { pjErr(e); }
  }
  async function pjGithub(p) {
    try { pjAnswer(await api.projectOpenGithubDesktop(p.id), `Opening ${p.name} in GitHub Desktop…`); } catch (e) { pjErr(e); }
  }
  function pjRemove(p) {
    askConfirm(`Take ${p.name} off your projects? Its folder and files stay exactly as they are.`, 'Remove', async () => {
      try { await api.projectsRemove(p.id); delete pjUI.status[p.id]; delete pjUI.build[p.id]; if (state.settings.projectBuild) { delete state.settings.projectBuild[p.id]; save(); } await pjLoad(true); toast(`Removed “${p.name}” from your projects.`); } catch (e) { pjErr(e); }
    });
  }
  function pjRename(p) {
    askName({ heading: 'Rename project', name: p.name, maxLength: 60, onSave: async (name) => {
      try { await api.projectsRename(p.id, name); await pjLoad(true); } catch (e) { pjErr(e); }
    } });
  }

  // a small form in the usual modal: fields [{ label, placeholder, value, type, max }]
  function pjForm({ title, fields, note, ok, onOk, extra }) {
    const over = el('div', 'overlay');
    const form = el('form', 'modal small pj-form');
    form.setAttribute('role', 'dialog'); form.setAttribute('aria-modal', 'true'); form.setAttribute('aria-labelledby', 'pj-form-title');
    form.autocomplete = 'off';
    form.noValidate = true; // our own messages, in words, rather than the browser's bubble
    const h = el('h2', null, title); h.id = 'pj-form-title';
    const inputs = fields.map((f) => {
      // a secret field (a token, a PDF password) is made through the Stream privacy registry
      const i = f.type === 'password' ? secretInput(f.secret || 'password', f.placeholder || '', 'plain-input') : el('input', 'plain-input');
      if (f.type !== 'password') i.type = f.type || 'text';
      i.placeholder = f.placeholder || '';
      i.value = f.value || '';
      i.spellcheck = false;
      i.setAttribute('aria-label', f.label);
      if (f.type === 'password') i.autocomplete = 'off';
      if (f.max) { if (i.type === 'number') { i.min = '1'; i.max = String(f.max); } else i.maxLength = f.max; }
      return i;
    });
    const err = el('p', 'set-hint dwa-err'); err.setAttribute('aria-live', 'polite');
    const foot = el('div', 'modal-foot');
    const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button';
    const go = el('button', 'btn primary', ok); go.type = 'submit';
    const more = extra ? [el('button', 'btn ghost danger', extra.label)] : [];
    foot.append(...more, el('div', 'spacer'), cancel, go);
    form.append(h, ...inputs, ...(note ? [el('p', 'set-hint', note)] : []), err, foot);
    over.append(form);
    const close = () => over.remove();
    cancel.onclick = close;
    if (more[0]) more[0].onclick = async () => { await extra.fn(); close(); };
    over.addEventListener('mousedown', (e) => { if (e.target === over) close(); });
    over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
    form.onsubmit = async (e) => {
      e.preventDefault();
      go.disabled = true;
      const msg = await onOk(inputs.map((i) => i.value));
      go.disabled = false;
      if (msg) { err.textContent = msg; return; }
      close();
    };
    document.body.append(over);
    inputs[0].focus();
    return over;
  }

  function pjFileAtLine(p) {
    pjForm({
      title: `Open a file in ${p.name}`,
      fields: [{ label: 'File inside the project', placeholder: 'e.g. src/Combat/StateMachine.lua', max: PJ_REL_MAX }, { label: 'Line (optional)', placeholder: 'Line, e.g. 42', type: 'number', max: PJ_LINE_MAX }],
      note: `A path inside ${p.name}. Opens in VS Code with the project folder.`,
      ok: 'Open',
      onOk: async ([path, lineText]) => {
        const rel = path.trim();
        if (!rel) return 'Type the file’s path inside the project.';
        let line = null;
        if (lineText.trim()) {
          line = Number(lineText);
          if (!Number.isInteger(line) || line < 1 || line > PJ_LINE_MAX) return `A line is a whole number from 1 to ${PJ_LINE_MAX.toLocaleString()}.`;
        }
        try {
          const r = await api.projectOpenVscode(p.id, rel, line);
          pjAnswer(r, `Opening ${rel}${line ? ` at line ${line}` : ''} in VS Code…`);
          return '';
        } catch (e) { return String(e && e.message || e); }
      },
    });
  }

  function pjClone() {
    if (!pjApi()) return toast('This needs the desktop app.');
    pjForm({
      title: 'Clone in GitHub Desktop',
      fields: [{ label: 'Repository', placeholder: 'owner/repo or https://github.com/owner/repo', max: 2000 }],
      note: 'GitHub Desktop opens its own Clone window, where you choose the folder and sign in if it needs you to. Helium never sees your GitHub sign-in. Cloning needs internet.',
      ok: 'Open in GitHub Desktop',
      onOk: async ([url]) => {
        try { pjAnswer(await api.githubDesktopClone(url), 'Opening GitHub Desktop…'); return ''; } catch (e) { return String(e && e.message || e); }
      },
    });
  }

  // GitHub Actions status (2.8b item 11, ghactions.rs): opt-in per project, needs internet.
  // Read when the Desktop is shown, at most every 5 minutes, or on Refresh; never in the background.
  const PJ_BUILD_FRESH_MS = 5 * 60 * 1000;
  const pjBuildCfg = (id) => { const all = state.settings.projectBuild; return all && typeof all === 'object' && all[id] && typeof all[id].repo === 'string' ? all[id] : null; };
  function pjBuildText(b) {
    if (!b || b.pending) return 'Build: asking GitHub…';
    if (b.error) return b.error === 'offline' ? 'Build status needs internet: offline right now.' : `Build: ${b.error}`;
    const r = b.run;
    if (!r) return 'Build: this workflow has no runs yet.';
    const what = r.status !== 'completed'
      ? (r.status === 'in_progress' ? '● running' : `○ ${r.status || 'waiting'}`)
      : ({ success: '✓ passed', failure: '✗ failed', cancelled: '– cancelled', skipped: '– skipped', timed_out: '✗ timed out', action_required: '! needs action' }[r.conclusion] || r.conclusion || 'finished');
    const when = r.updated && !isNaN(Date.parse(r.updated)) ? pjAgo(Date.parse(r.updated) / 1000) : '';
    return ['Build: ' + what, r.number ? `#${r.number}` : '', r.branch || '', when].filter(Boolean).join(' · ');
  }
  async function pjBuild(p, force) {
    const cfg = pjBuildCfg(p.id);
    if (!cfg || !api.ghActionsStatus) return;
    const old = pjUI.build[p.id];
    if (!force && old && (old.pending || Date.now() - old.at < PJ_BUILD_FRESH_MS)) return pjPaintBuild(p.id);
    pjUI.build[p.id] = { ...(old || {}), pending: true, at: Date.now() };
    pjPaintBuild(p.id);
    let b;
    try { b = await api.ghActionsStatus(cfg.repo, cfg.workflow, cfg.branch || ''); } catch (e) { b = { error: String(e && e.message || e) }; }
    pjUI.build[p.id] = { ...b, pending: false, at: Date.now() };
    pjPaintBuild(p.id);
  }
  function pjPaintBuild(id) {
    const b = pjUI.build[id];
    for (const box of document.querySelectorAll(`.pj-build[data-id="${id}"]`)) {
      box.querySelector('.pj-build-text').textContent = pjBuildText(b);
      box.classList.toggle('bad', !!(b && (b.error || (b.run && ['failure', 'timed_out'].includes(b.run.conclusion)))));
      const open = box.querySelector('.pj-build-open');
      const url = b && b.run && b.run.url;
      open.hidden = !url;
      open.onclick = () => { if (url && api.openExternal) api.openExternal(url); };
    }
  }
  function pjBuildForm(p) {
    const cfg = pjBuildCfg(p.id) || {};
    pjForm({
      title: `Build status for ${p.name}`,
      fields: [
        { label: 'Repository on GitHub', placeholder: 'owner/name, e.g. example-studio/SkyArena', value: cfg.repo, max: 140 },
        { label: 'Workflow file', placeholder: 'e.g. build.yml (in .github/workflows)', value: cfg.workflow, max: 100 },
        { label: 'Branch (optional)', placeholder: 'Branch (optional), e.g. main', value: cfg.branch, max: 200 },
      ],
      note: 'Needs internet. Helium asks GitHub for the latest run of this one workflow when you open the Desktop (at most every 5 minutes) and shows it on the card. It cannot start or re-run anything. A private repository needs a token: ⋯ › GitHub token…',
      ok: 'Save',
      extra: pjBuildCfg(p.id) ? { label: 'Turn off', fn: () => { delete state.settings.projectBuild[p.id]; delete pjUI.build[p.id]; save(); renderDesktop(); } } : null,
      onOk: async ([repo, workflow, branch]) => {
        const cleaned = { repo: repo.trim(), workflow: workflow.trim(), branch: branch.trim() };
        // Rust checks all three; asking it once now gives a clear message before saving
        try { await api.ghActionsStatus(cleaned.repo, cleaned.workflow, cleaned.branch); } catch (e) {
          const m = String(e && e.message || e);
          if (m !== 'offline' && !/GitHub/.test(m)) return m; // a shape problem: say so and keep the box open
        }
        if (!state.settings.projectBuild || typeof state.settings.projectBuild !== 'object') state.settings.projectBuild = {};
        state.settings.projectBuild[p.id] = cleaned;
        delete pjUI.build[p.id];
        save();
        renderDesktop();
        return '';
      },
    });
  }
  async function pjTokenForm() {
    const saved = await api.ghActionsTokenSaved().catch(() => false);
    pjForm({
      title: 'GitHub token for build status',
      fields: [{ label: 'Token', placeholder: saved ? 'A token is saved. Paste a new one to replace it' : 'github_pat_…', type: 'password', secret: 'token', max: 255 }],
      note: 'Only for private repositories. Make a fine-grained token on GitHub with one permission, Actions: read, for just the repositories you want. Helium keeps it in Windows Credential Manager, never in its data file or backups, and sends it only to api.github.com.',
      ok: 'Save token',
      extra: saved ? { label: 'Forget token', fn: async () => { await api.ghActionsTokenForget(); pjUI.build = {}; toast('Token forgotten.'); renderDesktop(); } } : null,
      onOk: async ([t]) => {
        try { await api.ghActionsTokenSave(t); } catch (e) { return String(e && e.message || e); }
        pjUI.build = {};
        toast('Token saved in Credential Manager.');
        renderDesktop();
        return '';
      },
    });
  }

  // TODO and FIXME lines (todoscan.rs), in a modal; each line opens in VS Code at that line
  const PJ_STOPPED = { files: 'Stopped after 2,000 files (the limit).', results: 'Stopped at 500 lines (the limit).', bytes: 'Stopped after 64 MB of text (the limit).' };
  async function pjTodos(p) {
    const over = el('div', 'overlay');
    const box = el('div', 'modal pj-todos');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'pj-todos-title');
    const h = el('h2', null, `TODO and FIXME in ${p.name}`); h.id = 'pj-todos-title';
    const status = el('p', 'set-hint', 'Reading the project…'); status.setAttribute('aria-live', 'polite');
    const find = el('input', 'plain-input'); find.placeholder = 'Filter these lines'; find.setAttribute('aria-label', 'Filter these lines'); find.hidden = true;
    const list = el('div', 'pj-todo-list');
    const foot = el('div', 'modal-foot');
    const close = el('button', 'btn', 'Close'); close.type = 'button';
    foot.append(el('div', 'spacer'), close);
    box.append(h, status, find, list, foot);
    over.append(box);
    const shut = () => over.remove();
    close.onclick = shut;
    over.addEventListener('mousedown', (e) => { if (e.target === over) shut(); });
    over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } });
    document.body.append(over);
    close.focus();
    let r;
    try { r = await api.projectTodos(p.id); } catch (e) { status.textContent = String(e && e.message || e); status.classList.add('bad'); return; }
    const paint = () => {
      const q = find.value.trim().toLowerCase();
      const rows = r.items.filter((i) => !q || `${i.path} ${i.text} ${i.kind}`.toLowerCase().includes(q));
      list.replaceChildren();
      let last = '';
      for (const i of rows) {
        if (i.path !== last) { list.append(el('h3', 'pj-todo-file', i.path)); last = i.path; }
        const b = el('button', 'pj-todo');
        b.type = 'button';
        b.append(el('span', `pj-todo-kind ${i.kind.toLowerCase()}`, i.kind), el('span', 'pj-todo-line', String(i.line)), el('span', 'pj-todo-text', i.text || '(no note)'));
        b.title = `Open ${i.path} at line ${i.line} in VS Code`;
        b.onclick = () => pjVscode(p, i.path, i.line);
        list.append(b);
      }
      if (!rows.length) list.append(el('p', 'set-hint', r.items.length ? `No line matches “${find.value.trim()}”.` : 'No TODO or FIXME in this project.'));
    };
    const n = r.items.length;
    status.textContent = `${n === 1 ? '1 line' : `${n.toLocaleString()} lines`} in ${r.files.toLocaleString()} files (skipping .git, node_modules, target, links and binary files).${r.stopped ? ` ${PJ_STOPPED[r.stopped] || ''}` : ''}`;
    find.hidden = n < 2;
    find.oninput = paint;
    paint();
    (find.hidden ? close : find).focus();
  }

  // what is drawn: while Private is on, not a project on the streaming hide-list (by id or a word in its name)
  const vProjects = () => (pjUI.list || []).filter((p) => !pvGone(p.id, p.name));
  function pjMenu(p, x, y) {
    showMenu(x, y, [
      { label: 'Open in VS Code', fn: () => pjVscode(p) },
      { label: 'Open a file at a line…', fn: () => pjFileAtLine(p) },
      { label: 'Open in GitHub Desktop', fn: () => pjGithub(p) },
      { label: 'TODO and FIXME…', fn: () => pjTodos(p) },
      { label: pjBuildCfg(p.id) ? 'Build status settings…' : 'Show build status (needs internet)…', fn: () => pjBuildForm(p) },
      ...(pjBuildCfg(p.id) ? [{ label: 'Refresh build status', fn: () => pjBuild(p, true) }] : []),
      { label: 'GitHub token…', fn: () => pjTokenForm() },
      { label: 'Refresh git status', fn: () => pjStatus(p, true) },
      { label: 'Rename…', fn: () => pjRename(p) },
      pvHideRow(p.id, () => { if (state.mode === 'desktop') renderDesktop(); else render(); }, 'this project'),
      { label: 'Remove from projects…', fn: () => pjRemove(p) },
    ]);
  }

  function pjCard(p) {
    const card = el('article', 'pj-card');
    card.dataset.id = p.id;
    card.tabIndex = 0;
    card.setAttribute('aria-label', `${p.name}, project`);
    const head = el('div', 'pj-head');
    const name = el('h4', 'pj-name', p.name);
    const more = el('button', 'icon-btn pj-more', '⋯');
    more.title = 'More'; more.setAttribute('aria-label', `More for ${p.name}`);
    more.onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); pjMenu(p, r.left, r.bottom); };
    head.append(name, more);
    const path = el('div', 'pj-path', pvText(p.root)); // a path shows your user name
    path.title = pvAttr(p.root);
    card.append(head, path);
    if (!p.present) {
      card.classList.add('gone');
      card.append(el('p', 'pj-git bad', 'This folder is not there right now. If it is on another drive, connect it, then refresh.'));
    } else {
      const git = el('p', 'pj-git'); git.dataset.id = p.id; git.setAttribute('aria-live', 'polite');
      card.append(git, el('p', 'pj-last'));
    }
    card.append(el('p', 'pj-week', pjWeekLine(p)));
    if (pjBuildCfg(p.id)) {
      const b = el('div', 'pj-build'); b.dataset.id = p.id; b.setAttribute('aria-live', 'polite');
      const open = el('button', 'icon-btn pj-build-open', '↗'); open.title = 'Open this run on GitHub (needs internet)'; open.setAttribute('aria-label', 'Open this run on GitHub'); open.hidden = true;
      b.append(el('span', 'pj-build-text', pjBuildText(pjUI.build[p.id])), open);
      card.append(b);
    }
    const acts = el('div', 'pj-acts');
    const code = el('button', 'btn', 'VS Code');
    code.title = pjUI.installed && !pjUI.installed.vscode ? 'VS Code does not seem to be installed' : `Open ${p.name} in VS Code`;
    code.onclick = () => pjVscode(p);
    const file = el('button', 'btn ghost', 'File at line…');
    file.onclick = () => pjFileAtLine(p);
    const gh = el('button', 'btn', 'GitHub Desktop');
    gh.title = pjUI.installed && !pjUI.installed.githubDesktop ? 'GitHub Desktop does not seem to be installed' : `Open ${p.name} in GitHub Desktop`;
    gh.onclick = () => pjGithub(p);
    const todo = el('button', 'btn ghost', 'TODOs');
    todo.title = `TODO and FIXME lines in ${p.name}`;
    todo.onclick = () => pjTodos(p);
    for (const b of [code, file, gh, todo]) b.disabled = !p.present;
    acts.append(code, file, gh, todo);
    card.append(acts);
    card.oncontextmenu = (e) => { e.preventDefault(); pjMenu(p, e.clientX, e.clientY); };
    card.onkeydown = (e) => {
      if (e.target !== card) return;
      if (e.key === 'Enter' && p.present) { e.preventDefault(); pjVscode(p); }
      else if (e.key === 'Delete') { e.preventDefault(); pjRemove(p); }
      else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); const r = card.getBoundingClientRect(); pjMenu(p, r.left + 12, r.top + 24); }
    };
    return card;
  }

  // the strip under the Desktop's dashboard; nothing when there are no projects
  function projectsStrip() {
    pjLoad(false);
    const list = vProjects();
    if (!list.length && !pjUI.error) return document.createDocumentFragment();
    const box = el('section', 'pj-strip');
    box.setAttribute('aria-label', 'Projects');
    const head = el('div', 'pj-strip-head');
    const add = el('button', 'btn ghost', '+ Project folder'); add.onclick = pjAdd;
    const clone = el('button', 'btn ghost', 'Clone…'); clone.onclick = pjClone;
    clone.title = 'Clone a repository in GitHub Desktop';
    head.append(el('h3', null, 'Projects'), el('span', 'set-hint', 'read-only git status, offline'), el('div', 'spacer'), clone, add);
    box.append(head);
    if (pjUI.error) box.append(el('p', 'set-hint bad', pjUI.error));
    const grid = el('div', 'pj-grid');
    for (const p of list) grid.append(pjCard(p));
    box.append(grid);
    // statuses fill in after the strip is on the page
    setTimeout(() => { for (const p of list) { pjPaintStatus(p.id); pjStatus(p, false); if (p.present || pjBuildCfg(p.id)) pjBuild(p, false); } }, 0);
    return box;
  }

  // the Desktop side panel's section
  function pjSide(sec, row) {
    const list = el('div', 'ds-list');
    for (const p of vProjects()) {
      const r = row('⌘', p.name, () => (p.present ? pjVscode(p) : toast(`The folder of “${p.name}” is not there right now.`)));
      r.title = `${pvAttr(p.root)} · opens in VS Code · right-click for more`;
      r.oncontextmenu = (e) => { e.preventDefault(); pjMenu(p, e.clientX, e.clientY); };
      list.append(r);
    }
    const add = row('+', 'Add a project folder…', pjAdd);
    add.classList.add('ds-add');
    list.append(add, row('⎘', 'Clone in GitHub Desktop…', pjClone));
    return sec('Projects', list);
  }

  window.heliumDiagnostics.projects = () => ({ list: pjUI.list, status: JSON.parse(JSON.stringify(pjUI.status)), build: JSON.parse(JSON.stringify(pjUI.build)), installed: pjUI.installed, error: pjUI.error });
  window.heliumDiagnostics.pjStatusText = (s) => pjStatusText(s);
  window.heliumDiagnostics.pjWeekLine = (id) => { const p = (pjUI.list || []).find((x) => x.id === id); return p ? pjWeekLine(p) : null; };
