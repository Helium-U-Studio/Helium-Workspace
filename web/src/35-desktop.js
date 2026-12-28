  // ---------- the Desktop: your programs as icons, with folders ----------
  // The page keeps the icons and folders (state.desktop). Starting a program is Rust's job,
  // and Rust only starts paths it found itself or that you picked in the system file dialog
  // (see launcher.rs), so nothing here can start anything else.
  const HD_LATER = ['clock', 'controls', 'mixer']; // cards added in 3.4: off until chosen
  const DESKTOP_MAX = 300; // icons and folders together
  const DESKTOP_ICON_MAX = 200 * 1024; // characters of one icon picture
  const DESKTOP_DEFAULTS = [
    ['Roblox Studio', /^roblox studio$/i], ['VS Code', /^(visual studio code|vs ?code)$/i], ['Claude', /^claude$/i],
    ['ChatGPT', /^chatgpt$/i], ['Minecraft', /^minecraft( launcher)?$/i], ['Steam', /^steam$/i],
    ['Epic Games', /^epic games( launcher)?$/i], ['GitHub Desktop', /^github desktop$/i], ['Discord', /^discord$/i],
    // 2.8: Opera GX cannot be embedded in another program, so it gets a tile like any other
    // (its Start Menu shortcut is called "Opera GX Browser")
    ['Opera GX', /^opera gx( browser)?$/i],
  ];
  // the defaults a Desktop seeded before 2.8 was offered; anything after them is offered once more
  const DESKTOP_DEFAULTS_BEFORE_28 = 9;
  const DESKTOP_OFFERED_MAX = 40;
  const DESKTOP_TILE_COLOURS = ['#5b7cfa', '#4cc38a', '#f2994a', '#bb6bd9', '#e5484d', '#2f9fb8', '#c9a24a'];
  const deskUI = { folder: null, sel: null, found: null, finding: false, panel: false, filter: '', drag: null };

  const validIcon = (s) => typeof s === 'string' && s.length <= DESKTOP_ICON_MAX && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(s);
  // what the data file may hold for the Desktop; anything else is dropped
  function cleanDesktop(d) {
    const raw = d && Array.isArray(d.items) ? d.items : [];
    const items = [];
    const ids = new Set();
    for (const x of raw.slice(0, DESKTOP_MAX)) {
      if (!x || typeof x.id !== 'string' || x.id.length > 64 || ids.has(x.id) || !['app', 'folder', 'web', 'file'].includes(x.kind)) continue;
      // 3.0.1 test 4: a file dropped on the Desktop; the file itself is in the Library
      if (x.kind === 'file' && !(typeof x.libFile === 'string' && /^[^./\\][^/\\]{0,250}$/.test(x.libFile) && !x.libFile.includes('..'))) continue;
      if (x.kind === 'app' && (typeof x.path !== 'string' || !x.path || x.path.length > 1000)) continue;
      if (x.kind === 'web' && !webAppUrl(x.url)) continue;
      ids.add(x.id);
      items.push({ id: x.id, kind: x.kind, name: String(x.name || (x.kind === 'folder' ? 'Folder' : x.kind === 'web' ? 'Web app' : 'Program')).slice(0, 80),
        ...(x.kind === 'app' ? { path: x.path, icon: validIcon(x.icon) ? x.icon : '' } : {}),
        ...(x.kind === 'web' ? { url: webAppUrl(x.url) } : {}),
        ...(x.kind === 'file' ? { libFile: x.libFile, ext: String(x.ext || '').slice(0, 12) } : {}), parent: typeof x.parent === 'string' ? x.parent : null,
        // 3.3.1: an icon you chose, and whether it is kept in the Dock
        ...(cleanDeskFace(x.face) ? { face: cleanDeskFace(x.face) } : {}), ...(x.dock === true ? { dock: true } : {}),
        // 3.3.2: a folder in the Dock that always opens as a grid
        ...(x.kind === 'folder' && x.fan === 'grid' ? { fan: 'grid' } : {}) });
    }
    // an item whose folder has gone (or a folder inside a folder) goes back on the Desktop
    const folders = new Set(items.filter((x) => x.kind === 'folder').map((x) => x.id));
    for (const x of items) if (x.parent && (!folders.has(x.parent) || x.kind === 'folder')) x.parent = null;
    // which dashboard cards are hidden (44-dashboard.js)
    const hidden = d && d.cards && Array.isArray(d.cards.hidden) ? d.cards.hidden.filter((x) => typeof x === 'string' && x.length <= 20).slice(0, 30) : [];
    // how the dashboard looks and the side panel's pins (52-desk-custom.js)
    // which of the usual programs were already offered (2.8): each is put on the Desktop at most
    // once, so one you removed never comes back. A Desktop seeded before 2.8 had the first nine.
    const seeded = !!(d && d.seeded);
    const labels = DESKTOP_DEFAULTS.map(([l]) => l);
    const offered = d && Array.isArray(d.offered)
      ? [...new Set(d.offered.filter((x) => typeof x === 'string' && labels.includes(x)))].slice(0, DESKTOP_OFFERED_MAX)
      : seeded ? labels.slice(0, DESKTOP_DEFAULTS_BEFORE_28) : [];
    // 3.3.2: which way the programs' pictures were read (44b-desk-dock.js); older ones are read again
    const iconsV = d && Number.isInteger(d.iconsV) ? d.iconsV : 0;
    return { items, seeded, offered, ...(iconsV ? { iconsV } : {}), cards: { hidden: d && d.cards && d.cards.v >= 1 ? hidden : [...new Set([...hidden, ...HD_LATER])], v: 1 }, look: cleanDeskLook(d && d.look), pins: cleanDeskPins(d && d.pins) };
  }
  const deskItems = () => state.desktop.items;
  const deskIn = (folder) => vDeskItems().filter((x) => x.parent === folder); // what is drawn: not what the streaming hide-list hides
  const deskFolder = (id) => deskItems().find((x) => x.id === id && x.kind === 'folder') || null;
  const deskHas = (path) => deskItems().some((x) => x.kind === 'app' && x.path === path);
  function deskAdd(found, parent = null) {
    if (deskItems().length >= DESKTOP_MAX) { toast(`That is ${DESKTOP_MAX} icons. Remove some first.`); return null; }
    if (deskHas(found.path)) return null;
    const it = { id: uid(), kind: 'app', name: String(found.name || 'Program').slice(0, 80), path: found.path, icon: validIcon(found.icon) ? found.icon : '', parent };
    deskItems().push(it);
    return it;
  }

  async function deskFind() {
    if (!api || !api.launcherScan) return [];
    deskUI.finding = true;
    try { deskUI.found = await api.launcherScan(); } catch (e) { deskUI.found = []; toast('Could not look for programs: ' + (e && e.message || e)); }
    deskUI.finding = false;
    return deskUI.found;
  }
  // the usual programs not offered yet: all of them on the first visit, a new one after an update
  const deskUnoffered = () => DESKTOP_DEFAULTS.filter(([label]) => !(state.desktop.offered || []).includes(label));
  // puts the usual programs on the Desktop when they are installed, each one once ever
  async function deskSeed() {
    const todo = deskUnoffered();
    if (!todo.length || deskUI.finding || !api || !api.launcherScan) return;
    const found = await deskFind();
    // one that is not here is not mentioned: nobody has to have these, and + Program adds anything
    for (const [, re] of todo) {
      const hit = found.find((f) => re.test(f.name));
      if (hit && !deskItems().some((x) => x.kind === 'app' && x.path === hit.path)) deskAdd(hit);
    }
    state.desktop.seeded = true;
    state.desktop.offered = [...new Set([...(state.desktop.offered || []), ...todo.map(([l]) => l)])];
    save();
    if (state.mode === 'desktop') renderDesktop();
  }

  // ---------- web apps (2.7): your own sites, each in its own Helium window ----------
  // None come preset: you add the ones you use (a university portal, say). Each opens in a
  // window with no access to Helium's data (reader.rs), and needs internet.
  // a web address, cleaned: "example.org" becomes "https://example.org/"; anything but http(s) is refused
  function webAppUrl(text) {
    let s = String(text || '').trim();
    if (!s || s.length > 2000 || /\s/.test(s)) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
    let u;
    try { u = new URL(s); } catch { return ''; }
    if (!['http:', 'https:'].includes(u.protocol) || !u.hostname || u.username || u.password) return '';
    if (!u.hostname.includes('.') && u.hostname !== 'localhost' && !/^\[[0-9a-f:]+\]$/i.test(u.hostname)) return '';
    return u.href;
  }
  // the window id Rust accepts: 1 to 24 lowercase letters and digits
  const webAppWin = (it) => (it.id.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) || 'app');
  const webHost = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
  function deskWebForm(it) {
    const over = el('div', 'overlay');
    const form = el('form', 'modal small dwa');
    form.setAttribute('role', 'dialog'); form.setAttribute('aria-modal', 'true'); form.setAttribute('aria-labelledby', 'dwa-title');
    form.autocomplete = 'off';
    const h = el('h2', null, it ? 'Edit web app' : 'Add a web app'); h.id = 'dwa-title';
    const name = el('input', 'plain-input'); name.maxLength = 80; name.placeholder = 'Name, e.g. School portal'; name.value = it ? it.name : ''; name.setAttribute('aria-label', 'Name');
    const addr = el('input', 'plain-input'); addr.maxLength = 2000; addr.placeholder = 'Address, e.g. portal.example.org'; addr.value = it ? it.url : ''; addr.setAttribute('aria-label', 'Web address');
    addr.spellcheck = false;
    const note = el('p', 'set-hint', 'Opens in its own Helium window, not your browser. Needs internet. Sign-ins are remembered on this computer. The site cannot see anything in Helium.');
    const err = el('p', 'set-hint dwa-err'); err.setAttribute('aria-live', 'polite');
    const foot = el('div', 'modal-foot');
    const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button';
    const ok = el('button', 'btn primary', it ? 'Save' : 'Add'); ok.type = 'submit';
    foot.append(el('div', 'spacer'), cancel, ok);
    form.append(h, name, addr, note, err, foot);
    over.append(form);
    const close = () => over.remove();
    cancel.onclick = close;
    over.addEventListener('mousedown', (e) => { if (e.target === over) close(); });
    over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
    form.onsubmit = (e) => {
      e.preventDefault();
      const url = webAppUrl(addr.value);
      if (!url) { err.textContent = 'That is not a web address. Use something like portal.example.org or https://…'; addr.focus(); return; }
      const label = name.value.trim() || webHost(url) || 'Web app';
      if (it) { it.name = label.slice(0, 80); it.url = url; }
      else {
        if (deskItems().length >= DESKTOP_MAX) { err.textContent = `That is ${DESKTOP_MAX} icons. Remove some first.`; return; }
        deskItems().push({ id: uid(), kind: 'web', name: label.slice(0, 80), url, parent: deskUI.folder });
      }
      save(); close(); renderDesktop();
    };
    document.body.append(over);
    name.focus();
  }

  const deskLibItem = (it) => LIB().items.find((x) => x.file === it.libFile) || null;
  async function deskOpen(it) {
    if (it.kind === 'folder') { deskUI.folder = it.id; deskUI.sel = null; return renderDesktop(); }
    if (it.kind === 'file') {
      if (!deskLibItem(it)) return toast(`“${it.name}” is no longer in your Library.`);
      try { await api.libraryOpen(it.libFile); } catch (e) { toast(`Could not open it: ${String(e && e.message || e)}`); }
      return;
    }
    if (it.kind === 'web') {
      if (!api || !api.webappOpen) return toast('Web apps need the desktop app.');
      try { await api.webappOpen(webAppWin(it), it.name, it.url); } catch (e) { toast(`“${it.name}” could not open: ${String(e && e.message || e)}`); }
      return;
    }
    if (!api || !api.launcherOpen) return toast('Starting programs needs the desktop app.');
    try { await api.launcherOpen(it.path); toast(`Starting “${it.name}”…`); petReact('Have fun!'); } catch (e) { toast(String(e && e.message || e)); }
  }
  async function deskPick() {
    if (!api || !api.launcherPick) return toast('This needs the desktop app.');
    try {
      const got = await api.launcherPick();
      if (!got) return;
      if (deskHas(got.path)) return toast('That program is already on the Desktop.');
      if (deskAdd(got, deskUI.folder)) { save(); renderDesktop(); }
    } catch (e) { toast(String(e && e.message || e)); }
  }
  function deskNewFolder() {
    askName({ heading: 'New folder', name: 'New folder', maxLength: 60, onSave: (name) => {
      if (deskItems().length >= DESKTOP_MAX) return toast(`That is ${DESKTOP_MAX} icons. Remove some first.`);
      deskItems().push({ id: uid(), kind: 'folder', name: name.trim() || 'Folder', parent: null });
      save(); renderDesktop();
    } });
  }
  function deskRemove(it) {
    const before = snapshot();
    const gone = new Set([it.id]);
    state.desktop.items = deskItems().filter((x) => !gone.has(x.id)).map((x) => (x.parent === it.id ? { ...x, parent: null } : x)); // a folder's icons go back on the Desktop
    if (deskUI.sel === it.id) deskUI.sel = null;
    save();
    renderDesktop();
    undoable(`Removed “${it.name}” from the Desktop. ${it.kind === 'file' ? 'The file stays in your Library.' : 'The program itself is not touched.'}`, before);
  }
  function deskMove(id, parent, beforeId) {
    const items = deskItems(), at = items.findIndex((x) => x.id === id);
    if (at < 0) return;
    const [it] = items.splice(at, 1);
    if (!(it.kind === 'folder' && parent)) it.parent = parent; // folders stay on the Desktop: no folders in folders
    const to = beforeId ? items.findIndex((x) => x.id === beforeId) : -1;
    items.splice(to < 0 ? items.length : to, 0, it);
    save();
    renderDesktop();
  }
  function deskMenu(it, x, y) {
    const folders = vDeskItems().filter((f) => f.kind === 'folder' && f.id !== it.id);
    showMenu(x, y, [
      { label: it.kind === 'folder' ? 'Open folder' : it.kind === 'web' || it.kind === 'file' ? 'Open' : 'Start', fn: () => deskOpen(it) },
      it.kind === 'file' && deskLibItem(it) ? { label: 'Show in the Library', fn: () => dropShow([deskLibItem(it)]) } : false,
      it.kind === 'file' && deskLibItem(it) ? { label: 'Show in folder', fn: () => api.libraryReveal(it.libFile).catch((e) => toast('Could not show it: ' + (e && e.message || e))) } : false,
      it.kind === 'web' ? { label: 'Open in my browser', fn: () => api && api.openExternal(it.url).catch(() => toast('Could not open the browser.')) } : false,
      it.kind === 'web' ? { label: 'Edit name and address…', fn: () => deskWebForm(it) } : false,
      { label: 'Change icon…', fn: () => deskFaceForm(it) },
      deskLook().dock && (deskDockItems().some((d) => d.id === it.id) ? { label: 'Take off the Dock', fn: () => deskDockKeep(it, false) } : { label: 'Keep in the Dock', fn: () => deskDockKeep(it, true) }),
      it.kind === 'folder' && deskIn(it.id).length <= FAN_MAX && { label: it.fan === 'grid' ? 'Fan out from the Dock' : 'Open as a grid from the Dock', fn: () => { if (it.fan === 'grid') delete it.fan; else it.fan = 'grid'; save(); } },
      (it.kind === 'file' || it.kind === 'folder') && { label: 'Quick Look', key: 'Space', fn: () => qlOpen({ kind: 'desk', id: it.id }) },
      { label: 'Rename', fn: () => askName({ heading: 'Rename', name: it.name, maxLength: 80, onSave: (n) => { it.name = n.trim() || it.name; save(); renderDesktop(); } }) },
      it.kind !== 'folder' && it.parent ? { label: 'Move to the Desktop', fn: () => deskMove(it.id, null) } : false,
      ...(it.kind !== 'folder' ? folders.filter((f) => f.id !== it.parent).map((f) => ({ label: `Move to “${f.name}”`, fn: () => deskMove(it.id, f.id) })) : []),
      pvHideRow(it.id, () => { if (PV.on && deskUI.folder === it.id) deskUI.folder = null; renderDesktop(); }, it.kind === 'folder' ? 'this folder and its icons' : 'this icon'),
      null,
      { label: it.kind === 'folder' ? 'Remove folder (keeps its icons)' : 'Remove from the Desktop', danger: true, fn: () => deskRemove(it) },
    ]);
  }

  function deskTile(it) {
    const tile = el('button', 'dt-tile' + (deskUI.sel === it.id ? ' sel' : '') + (it.kind === 'folder' ? ' folder' : ''));
    tile.type = 'button';
    tile.dataset.id = it.id;
    tile.draggable = true;
    tile.title = it.kind === 'folder' ? `${it.name} (folder)` : it.kind === 'web' ? `${it.name}\n${webHost(it.url)} · needs internet\nDouble-click to open` : it.kind === 'file' ? `${it.name}${it.ext ? `.${it.ext}` : ''}\nKept in your Library · double-click to open` : `${it.name}\nDouble-click to start`;
    if (it.kind === 'web') tile.classList.add('web');
    if (it.kind === 'file') tile.classList.add('file');
    const pic = deskFace(it); // yours if you chose one (44b-desk-dock.js)
    tile.append(pic, el('span', 'dt-name', it.name));
    tile.onclick = () => { deskUI.sel = it.id; document.querySelectorAll('.dt-tile.sel').forEach((t) => t.classList.remove('sel')); tile.classList.add('sel'); };
    tile.ondblclick = () => deskOpen(it);
    tile.onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); deskOpen(it); }
      else if (e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); deskRemove(it); }
      else if (e.key === 'F2') { e.preventDefault(); askName({ heading: 'Rename', name: it.name, maxLength: 80, onSave: (n) => { it.name = n.trim() || it.name; save(); renderDesktop(); } }); }
    };
    tile.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); deskMenu(it, e.clientX, e.clientY); };
    tile.ondragstart = (e) => { deskUI.drag = it.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it.id); };
    tile.ondragend = () => { deskUI.drag = null; document.querySelectorAll('.dt-tile.over').forEach((t) => t.classList.remove('over')); };
    tile.ondragover = (e) => {
      if (deskUI.drag && deskUI.drag !== it.id) { e.preventDefault(); tile.classList.add('over'); }
      else if (!deskUI.drag && it.kind === 'folder' && hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; tile.classList.add('over'); }
    };
    tile.ondragleave = () => tile.classList.remove('over');
    tile.ondrop = (e) => {
      // 3.0.1 test 4: files from outside dropped on a folder go into it (and the Library)
      if (!deskUI.drag && hasFiles(e)) {
        if (it.kind !== 'folder') return; // elsewhere: the folder shown (dropAnywhere)
        e.preventDefault(); e.stopPropagation(); tile.classList.remove('over');
        const { files, folders } = droppedFiles(e);
        dropToLibrary(files, { folders, desktop: it.id });
        return;
      }
      e.preventDefault(); e.stopPropagation();
      const id = deskUI.drag; deskUI.drag = null;
      if (!id || id === it.id) return;
      // dropped on a folder: into it; dropped on an icon: placed just before it
      if (it.kind === 'folder' && deskItems().find((x) => x.id === id).kind !== 'folder') deskMove(id, it.id);
      else deskMove(id, it.parent, it.id);
    };
    return tile;
  }

  function deskPanel() {
    const box = el('div', 'dt-panel');
    const head = el('div', 'lib-bar');
    const search = el('input', 'plain-input lib-search');
    search.type = 'search';
    search.placeholder = 'Filter the programs on this computer';
    search.value = deskUI.filter;
    const again = el('button', 'btn ghost', deskUI.finding ? 'Looking…' : 'Look again');
    again.disabled = deskUI.finding;
    again.onclick = async () => { await deskFind(); renderDesktop(); };
    const close = el('button', 'btn ghost', 'Done');
    close.onclick = () => { deskUI.panel = false; renderDesktop(); };
    head.append(search, again, close);
    const list = el('div', 'dt-found');
    const paint = () => {
      list.replaceChildren();
      const q = deskUI.filter.trim().toLowerCase();
      const rows = (deskUI.found || []).filter((f) => !q || f.name.toLowerCase().includes(q));
      if (!rows.length) list.append(el('p', 'set-hint', deskUI.found ? 'Nothing found. Use + Program to pick one yourself.' : 'Looking…'));
      for (const f of rows) {
        const row = el('div', 'dt-row');
        const pic = el('span', 'dt-icon small');
        if (validIcon(f.icon)) { const img = el('img'); img.src = f.icon; img.alt = ''; pic.append(img); } else { pic.classList.add('dt-letter'); pic.textContent = (f.name[0] || '?').toUpperCase(); }
        const add = el('button', 'btn ghost wg-mini', deskHas(f.path) ? 'On the Desktop' : 'Add');
        add.disabled = deskHas(f.path);
        add.onclick = () => { if (deskAdd(f, deskUI.folder)) { save(); add.textContent = 'On the Desktop'; add.disabled = true; renderDesktopGrid(); } };
        row.append(pic, el('span', 'dt-row-name', f.name), add);
        list.append(row);
      }
    };
    search.oninput = () => { deskUI.filter = search.value; paint(); };
    box.append(head, list);
    paint();
    if (!deskUI.found && !deskUI.finding) deskFind().then(paint);
    return box;
  }

  function renderDesktopGrid() {
    const grid = $('#view .dt-grid');
    if (!grid) return;
    grid.replaceChildren(...deskIn(deskUI.folder).map(deskTile));
    if (!grid.children.length) grid.append(el('div', 'dt-empty', deskUI.folder ? 'This folder is empty. Drag icons onto it from the Desktop.' : 'No programs yet. Press + Program, or Programs on this PC.'));
  }
  // The top of the Desktop, the app's main page: a web search box, one tile per section,
  // and what is next today. Everything here only reads state; nothing is fetched.
  // the dashboard above the icons is deskDash() in 44-dashboard.js
  // a redraw keeps the page where it was and the control you pressed in focus (00-core.js)
  function renderDesktop() {
    return keepPlace(() => renderDesktopNow(), $('#view'));
  }
  function renderDesktopNow() {
    if (deskUI.folder && (!deskFolder(deskUI.folder) || pvGoneDesk(deskFolder(deskUI.folder)))) deskUI.folder = null;
    const view = $('#view');
    const wrap = el('div', 'dt-wrap');
    const bar = el('div', 'lib-bar dt-bar');
    const crumb = el('div', 'dt-crumb');
    const home = el('button', 'link', 'Desktop');
    home.onclick = () => { deskUI.folder = null; renderDesktop(); };
    // dropping an icon on "Desktop" takes it out of its folder
    home.ondragover = (e) => { if (deskUI.drag) e.preventDefault(); };
    home.ondrop = (e) => { if (!deskUI.drag) return; e.preventDefault(); const id = deskUI.drag; deskUI.drag = null; deskMove(id, null); };
    crumb.append(home);
    if (deskUI.folder) crumb.append(el('span', 'set-hint', '›'), el('b', null, deskFolder(deskUI.folder).name));
    const add = el('button', 'btn primary', '+ Program');
    add.title = 'Pick a program or shortcut on this computer';
    add.onclick = deskPick;
    const browse = el('button', 'btn', 'Programs on this PC');
    browse.onclick = () => { deskUI.panel = !deskUI.panel; renderDesktop(); };
    const folder = el('button', 'btn ghost', 'New folder');
    folder.onclick = deskNewFolder;
    const web = el('button', 'btn ghost', '+ Web app');
    web.title = 'Add a site you use, like your work or school portal, to open in its own window';
    web.onclick = () => deskWebForm();
    bar.append(crumb, browse, folder, web, add);
    wrap.append(bar);
    if (!deskUI.folder) wrap.append(deskDash());
    if (deskUI.panel) wrap.append(deskPanel());
    const grid = el('div', 'dt-grid');
    grid.setAttribute('role', 'list');
    grid.oncontextmenu = (e) => {
      if (e.target !== grid) return;
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [{ label: 'Add a program…', fn: deskPick }, { label: 'Programs on this PC', fn: () => { deskUI.panel = true; renderDesktop(); } }, { label: 'Add a web app…', fn: () => deskWebForm() }, { label: 'New folder', fn: deskNewFolder }]);
    };
    grid.onclick = (e) => { if (e.target === grid) { deskUI.sel = null; grid.querySelectorAll('.dt-tile.sel').forEach((t) => t.classList.remove('sel')); } };
    wrap.append(grid);
    fanClose();
    const dock = deskLook().dockHide ? null : deskDock();
    if (dock || dockEdge.el) dockEdgeHide();
    wrap.classList.toggle('with-dock', !!dock);
    view.replaceChildren(...[wrap, dock].filter(Boolean));
    renderDesktopGrid();
    renderDeskSide();
    applyDeskBg();
    if (deskUnoffered().length) deskSeed();
  }
  // cleanDesktop is pure: the in-app test feeds it a Desktop saved by 2.7
  window.heliumDiagnostics.cleanDesktop = (d) => cleanDesktop(JSON.parse(JSON.stringify(d)));
  window.heliumDiagnostics.desktop = () => ({ items: deskItems().map((x) => ({ ...x, icon: x.icon ? 'png' : '' })), seeded: state.desktop.seeded, offered: [...(state.desktop.offered || [])], found: deskUI.found ? deskUI.found.length : null, folder: deskUI.folder });

  // ---------- the Desktop's side panel (2.7) ----------
  // What you pinned, what is coming up, a Desktop folder (or drop an icon on it), and the Desktop's
  // own actions. ("Go to" a section was here until 2.7 test 2: it repeated the bar at the top.)
  function renderDeskSide() {
    const side = $('#side-desk');
    if (!side) return;
    const sec = (title, ...kids) => { const s = el('section', 'ds-sec'); s.append(el('h4', 'ds-h', title), ...kids); return s; };
    const row = (icon, label, fn, extra) => {
      const b = el('button', 'ds-row');
      b.type = 'button';
      b.append(el('span', 'ds-ic', icon), el('span', 'ds-label', label));
      if (extra != null) b.append(el('span', 'ds-count', String(extra)));
      b.onclick = fn;
      return b;
    };
    const folders = el('div', 'ds-list');
    const all = row('⌂', 'Desktop', () => { deskUI.folder = null; renderDesktop(); }, deskIn(null).length);
    all.classList.toggle('active', !deskUI.folder);
    all.ondragover = (e) => { if (deskUI.drag) e.preventDefault(); };
    all.ondrop = (e) => { if (!deskUI.drag) return; e.preventDefault(); const id = deskUI.drag; deskUI.drag = null; deskMove(id, null); };
    folders.append(all);
    for (const f of vDeskItems().filter((x) => x.kind === 'folder')) {
      const r = row('📁', f.name, () => { deskUI.folder = f.id; deskUI.sel = null; renderDesktop(); }, deskIn(f.id).length);
      r.classList.toggle('active', deskUI.folder === f.id);
      r.ondragover = (e) => { if (deskUI.drag && deskUI.drag !== f.id) { e.preventDefault(); r.classList.add('over'); } };
      r.ondragleave = () => r.classList.remove('over');
      r.ondrop = (e) => { if (!deskUI.drag) return; e.preventDefault(); r.classList.remove('over'); const id = deskUI.drag; deskUI.drag = null; if (id !== f.id) deskMove(id, f.id); };
      folders.append(r);
    }
    const acts = el('div', 'ds-list');
    acts.append(
      row('☀', 'Today (G)', () => agendaOpen()),
      row('▦', 'Year in review…', () => yrOpen()),
      row('+', 'Add a program…', deskPick),
      row('⌕', 'Programs on this PC', () => { deskUI.panel = true; renderDesktop(); }),
      row('🌐', 'Add a web app…', () => deskWebForm()),
      row('▭', 'New folder', deskNewFolder),
      row('◐', 'Background…', () => openDeskBg()),
      row('✎', 'Customise…', () => openDeskCustomise()),
    );
    const webs = vDeskItems().filter((x) => x.kind === 'web');
    const webList = el('div', 'ds-list');
    for (const w of webs) { const r = row('🌐', w.name, () => deskOpen(w)); r.title = `${webHost(w.url)} · needs internet`; webList.append(r); }
    side.replaceChildren(deskSidePinned(sec, row), deskSideNext(sec, row), sec('Folders', folders), ...(webs.length ? [sec('Web apps', webList)] : []), pjSide(sec, row), sec('This Desktop', acts));
  }

  // ---------- Desktop background (2.7): a gradient or your own picture ----------
  // Kept in settings.deskBg. A picture is copied into the media folder (so it is local, backed
  // up, and locked with the workspace) and shown through the asset protocol the CSP allows.
  const DESK_BG_PRESETS = [
    ['Helium', '#5b7cfa', '#bb6bd9', 135], ['Dusk', '#f2994a', '#bb6bd9', 160], ['Lagoon', '#2f9fb8', '#4cc38a', 135],
    ['Midnight', '#0f1729', '#3a2a5c', 180], ['Ember', '#e5484d', '#f2c14a', 120], ['Forest', '#1f5135', '#6aa84f', 150],
  ];
  const DESK_BLUR_MAX = 60; // px
  const DESK_BG_MAX_BYTES = 25 * 1024 * 1024;
  const DESK_BG_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  // a GIF, or a WebP or PNG with more than one frame: it says so near its start
  async function deskMoves(blob) {
    const head = String.fromCharCode(...new Uint8Array(await blob.slice(0, 4096).arrayBuffer()));
    return head.startsWith('GIF8') || (head.startsWith('RIFF') && head.slice(0, 64).includes('ANIM')) || head.includes('acTL');
  }
  // can this computer play it? Asked before it becomes the background
  const VIDEO_TRY_MS = 8000;
  function deskPlays(url) {
    return new Promise((done) => {
      const v = document.createElement('video');
      const end = (ok) => { clearTimeout(timer); v.onloadeddata = v.onerror = null; v.removeAttribute('src'); v.load(); done(ok); };
      const timer = setTimeout(() => end(false), VIDEO_TRY_MS);
      v.muted = true; v.preload = 'auto'; v.onloadeddata = () => end(v.videoWidth > 0); v.onerror = () => end(false);
      v.src = url;
    });
  }
  const bgHex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
  const bgNum = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
  // what settings.deskBg may hold; anything else falls back to the default look
  function cleanDeskBg(b) {
    const o = b && typeof b === 'object' ? b : {};
    const kind = ['default', 'gradient', 'image', 'video', 'live'].includes(o.kind) ? o.kind : 'default';
    const file = typeof o.file === 'string' && /^[\w .()-]{1,240}$/.test(o.file) && !o.file.includes('..') ? o.file : '';
    return { kind: (kind === 'image' || kind === 'video') && !file ? 'default' : kind, a: bgHex(o.a, '#5b7cfa'), b: bgHex(o.b, '#bb6bd9'), angle: bgNum(o.angle, 0, 360, 135), file, dim: bgNum(o.dim, 0, 80, 25), blur: bgNum(o.blur, 0, DESK_BLUR_MAX, 0), anim: kind === 'image' && (o.anim === true || /\.gif$/i.test(file)), live: Wall.known(o.live), day: o.day !== false };
  }
  // the CSS background for it, or '' for the default look. A living wallpaper is drawn behind the
  // page (76-looks.js), so the view itself has none
  function deskBgCss(bg) {
    const veil = (p) => `linear-gradient(color-mix(in srgb, var(--bg) calc(${p}% * var(--veil, 1)), transparent), color-mix(in srgb, var(--bg) calc(${p}% * var(--veil, 1)), transparent))`;
    if (bg.kind === 'live' || bg.kind === 'video') return 'none';
    if (bg.kind === 'gradient') return `${veil(bg.dim)}, linear-gradient(${bg.angle}deg, ${bg.a}, ${bg.b})`;
    if (bg.kind === 'image' && api && api.mediaUrl) {
      const url = api.mediaUrl(bg.file);
      if (!url) return '';
      return `${veil(bg.dim)}, url("${url.replace(/["\\\n]/g, '')}") center / cover no-repeat, var(--bg)`;
    }
    return '';
  }
  function applyDeskBg() {
    const v = $('#view');
    if (!v) return;
    wallApply();
    const bg = cleanDeskBg(state.settings.deskBg);
    const css = document.body.dataset.mode === 'desktop' ? deskBgCss(bg) : '';
    if (!css) { delete v.dataset.bg; v.style.removeProperty('--dt-bg'); return; }
    v.dataset.bg = bg.kind;
    v.style.setProperty('--dt-bg', css);
  }
  function setDeskBg(patch) {
    state.settings.deskBg = cleanDeskBg({ ...cleanDeskBg(state.settings.deskBg), ...patch });
    save();
    applyDeskBg(); nar('wall'); nar('wall');
  }
  // the media folder may only be read once Rust has said where it is
  if (api && api.mediaReady) api.mediaReady.then(applyDeskBg).catch(() => {});

  let deskBgBox = null;
  function openDeskBg() {
    if (deskBgBox) { deskBgBox.querySelector('button').focus(); return; }
    const over = el('div', 'overlay dbg-overlay');
    const box = el('div', 'modal dbg');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'dbg-title');
    const head = el('div', 'modal-head');
    const h = el('h2', null, 'Desktop background'); h.id = 'dbg-title';
    const x = el('button', 'icon-btn', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Close');
    head.append(h, x);
    const body = el('div', 'dbg-body');
    let drawing = false; // the small pictures of the living ones
    const close = () => { over.remove(); deskBgBox = null; };
    x.onclick = close;
    over.addEventListener('mousedown', (e) => { if (e.target === over) close(); });
    over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
    const paint = () => {
      const bg = cleanDeskBg(state.settings.deskBg);
      body.replaceChildren();
      const swatches = el('div', 'dbg-swatches');
      const sw = (label, css, on, fn, live) => {
        const b = el('button', 'dbg-sw' + (on ? ' on' : ''));
        b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.setAttribute('aria-pressed', String(on));
        b.style.background = css; if (live) b.dataset.live = live;
        b.append(el('span', null, label));
        b.onclick = () => { fn(); paint(); };
        swatches.append(b);
      };
      sw('Default', 'var(--panel-2)', bg.kind === 'default', () => setDeskBg({ kind: 'default' }));
      for (const [name, a, b, angle] of DESK_BG_PRESETS) sw(name, `linear-gradient(${angle}deg, ${a}, ${b})`, bg.kind === 'gradient' && bg.a === a && bg.b === b && bg.angle === angle, () => setDeskBg({ kind: 'gradient', a, b, angle }));
      // living wallpapers: drawn by Helium, so they need no internet (76-looks.js)
      const living = el('div', 'dbg-swatches');
      const still = swatches.children.length;
      for (const [id] of Wall.LIVE) sw(Wall.nameOf(id, wallLight()), wallThumb(id) ? `url("${wallThumb(id)}") center / cover` : Wall.css(id, 22), bg.kind === 'live' && bg.live === id, () => setDeskBg({ kind: 'live', live: id }), id);
      if (!drawing) { drawing = true; const light = wallLight(); wallThumbsDraw((id, url) => { const b = body.querySelector(`.dbg-sw[data-live="${id}"]`); if (b && light === wallLight()) b.style.background = `url("${url}") center / cover`; }, () => over.isConnected); }
      living.append(...[...swatches.children].slice(still));
      const liveHead = el('h3', 'dcu-h', 'Living');
      const dayRow = el('div', 'dbg-own');
      dayRow.append(el('span', 'set-label', 'Follow the time of day'), switchCtl(bg.day, (v) => { setDeskBg({ day: v }); paint(); }), el('span', 'set-hint', calmMotion() ? 'Standing still, because less motion is on.' : 'Light in the morning, dark at night.'));
      const about = el('p', 'set-hint dbg-about'), tell = () => { if (!about.isConnected) { clearInterval(ticking); return; } about.textContent = wallAbout(); }, ticking = setInterval(tell, 1000);
      // your own two colours and angle
      const own = el('div', 'dbg-own');
      const colour = (key, label) => { const i = el('input'); i.type = 'color'; i.value = bg[key]; i.setAttribute('aria-label', label); i.oninput = () => setDeskBg({ kind: 'gradient', [key]: i.value }); i.onchange = paint; return i; };
      const ang = el('input'); ang.type = 'range'; ang.min = '0'; ang.max = '360'; ang.step = '5'; ang.value = String(bg.angle); ang.setAttribute('aria-label', 'Gradient angle');
      ang.oninput = () => setDeskBg({ kind: 'gradient', angle: Number(ang.value) });
      own.append(el('span', 'set-label', 'Your gradient'), colour('a', 'First colour'), colour('b', 'Second colour'), ang);
      // a picture of your own
      const pic = el('div', 'dbg-own');
      const file = el('input'); file.type = 'file'; file.accept = DESK_BG_TYPES.join(','); file.hidden = true;
      const choose = el('button', 'btn', bg.kind === 'image' ? 'Change picture…' : 'Choose a picture…'); choose.type = 'button';
      choose.onclick = () => file.click();
      const note = el('span', 'set-hint', bg.kind === 'image' ? 'Your picture is the background.' : bg.kind === 'video' ? 'Your video is the background. It plays without sound.' : 'PNG, JPEG, WebP or GIF up to 25 MB, or an MP4 or WebM video up to 1 GB. It is copied into Helium’s own folder.');
      note.setAttribute('aria-live', 'polite');
      file.onchange = async () => {
        const f = file.files && file.files[0];
        file.value = '';
        if (!f) return;
        if (!DESK_BG_TYPES.includes(f.type)) { note.textContent = 'That is not a PNG, JPEG, WebP or GIF picture.'; return; }
        if (f.size > DESK_BG_MAX_BYTES) { note.textContent = 'That picture is over 25 MB. Pick a smaller one.'; return; }
        if (!api || !api.mediaSave) { note.textContent = 'This needs the desktop app.'; return; }
        note.textContent = 'Copying…';
        try {
          const r = await api.mediaSave(f);
          if (!r || r.kind !== 'image') { note.textContent = 'Helium could not use that picture.'; return; }
          setDeskBg({ kind: 'image', file: r.file, anim: await deskMoves(f) });
          paint();
        } catch (err) { console.warn('desktop background', err); note.textContent = 'Could not copy the picture.'; }
      };
      const film = el('button', 'btn', bg.kind === 'video' ? 'Change video…' : 'Choose a video…'); film.type = 'button'; film.dataset.dbg = 'video';
      film.onclick = async () => {
        if (!api || !api.mediaAdd) { note.textContent = 'This needs the desktop app.'; return; }
        film.disabled = true;
        try {
          const got = (await api.mediaAdd()).items[0];
          if (!got) return;
          if (got.kind === 'image') setDeskBg({ kind: 'image', file: got.file, anim: await fetch(api.mediaUrl(got.file)).then((r) => r.blob()).then(deskMoves) });
          else if (got.kind !== 'video') { note.textContent = 'That is not a video.'; return; } else {
            note.textContent = 'Trying it…';
            if (!await deskPlays(api.mediaUrl(got.file))) { note.textContent = 'This computer cannot play that video here. MP4 (H.264) and WebM work.'; return; }
            setDeskBg({ kind: 'video', file: got.file });
          }
          paint();
        } catch (err) { console.warn('desktop background', err); note.textContent = 'Could not copy the video.'; } finally { film.disabled = false; }
      };
      pic.append(el('span', 'set-label', 'Your own'), choose, film, file, note);
      // how much the background is softened so text stays readable
      const dimRow = el('div', 'dbg-own');
      const dim = el('input'); dim.type = 'range'; dim.min = '0'; dim.max = '80'; dim.step = '5'; dim.value = String(bg.dim); dim.setAttribute('aria-label', 'Soften the background');
      dim.oninput = () => setDeskBg({ dim: Number(dim.value) });
      dim.disabled = bg.kind === 'default';
      dimRow.append(el('span', 'set-label', 'Soften'), dim);
      const slide = (label, key, max, value, set, hint, off) => {
        const row = el('div', 'dbg-own'), r = el('input'), says = el('span', 'dbg-num', value ? String(value) : 'Off');
        r.type = 'range'; r.min = '0'; r.max = String(max); r.step = '1'; r.value = String(value); r.disabled = !!off; r.dataset.dbg = key; r.setAttribute('aria-label', label);
        r.oninput = () => { const v = Number(r.value); says.textContent = v ? String(v) : 'Off'; set(v); };
        row.append(el('span', 'set-label', label), r, says, el('span', 'set-hint', hint));
        return row;
      };
      const plain = bg.kind === 'default' || bg.kind === 'gradient';
      const blurRow = slide('Blur', 'blur', DESK_BLUR_MAX, bg.blur, (v) => setDeskBg({ blur: v }), plain ? 'For pictures, videos and the living backgrounds.' : 'Of the background itself. Off shows every detail.', plain);
      const glassRow = lookNow() === 'current' ? null : slide('Behind glass', 'glass', 100, Number.isFinite(state.settings.glassBlur) ? state.settings.glassBlur : { clear: 23, balanced: 50, frosted: 75 }[lookClear()], (v) => { state.settings.glassBlur = v; save(); lookApply(); }, 'How blurred the background is behind cards, bars and menus. Off: it shows through clearly.');
      body.append(el('h3', 'dcu-h', 'Still'), swatches, liveHead, living, ...(bg.kind === 'live' ? [dayRow, about] : []), own, pic, blurRow, ...(glassRow ? [glassRow] : []), dimRow);
    };
    paint();
    const foot = el('div', 'modal-foot');
    const done = el('button', 'btn primary', 'Done'); done.type = 'button'; done.onclick = close;
    foot.append(el('div', 'spacer'), done);
    box.append(head, body, foot);
    over.append(box);
    document.body.append(over);
    deskBgBox = over;
    body.querySelector('button').focus();
  }
  window.heliumDiagnostics.cleanDeskBg = cleanDeskBg;
  window.heliumDiagnostics.webAppUrl = webAppUrl;
  window.heliumDiagnostics.webAppWin = (id) => webAppWin({ id });
  window.heliumDiagnostics.deskBg = () => ({ setting: cleanDeskBg(state.settings.deskBg), view: $('#view').dataset.bg || '', css: $('#view').style.getPropertyValue('--dt-bg') });
