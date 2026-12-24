  // ---------- Watch (2.8, collections and sleep in 2.9): sites you add yourself, each a real browser view ----------
  // Nothing is preset or suggested; the list starts empty. Each open tab is a child webview that
  // Rust lays over the .watch-stage box (watch.rs): its pages get no access to Helium, keep their
  // own browsing profile, and need internet. The page only says where the box is and which tab
  // shows; it never talks to the sites.
  //
  // A child webview is drawn above the page, so anything the page shows over Watch (a dialog,
  // a menu, the palette, Widgets) would be hidden under it: while one is open the tab is hidden,
  // and alerts and toasts get a strip at the bottom by shrinking the tab, not by covering it.
  //
  // 2.9: sites sit in collections (decision 030): row 1 of the strip is the collections (in the
  // top bar), row 2 the sites of the one picked. A tab is Not opened, Active, Hidden (Windows may
  // pause it), or Sleeping: its webview destroyed, its address kept here (in memory only) to wake
  // it at. Hitting the open-tab cap puts the tab used longest ago to sleep; auto-sleep does the
  // same after a while hidden, never to the tab showing, never in Stage mode, never while it plays.
  const WATCH_GROUP_WORD = 'Collection'; // the one place the word is set (lower case: groupWord())
  // 3.0.1 test 3: both limits are per surface (Watch, Lab › Online, Library › Browser), so sites
  // added in the Lab do not use up Watch's room. The open-tab cap below is still shared: it is the
  // memory limit.
  const WATCH_SITES_MAX = 48; // 12 collections × 4
  const WATCH_GROUPS_MAX = 12; // row 1 stays readable at 1280 px
  const WATCH_CAP_DEFAULT = 6; // open tabs; a guess until rows W3 of the test matrix measure it
  const WATCH_CAP_MAX = 12; // the same ceiling as watch.rs MAX_OPEN
  // 3.0.1: the same browser appears in three places, each with its own collections. Sign-ins,
  // cookies and the tab cap are shared (one browser profile, watch.rs), so signing in to NCBI in
  // the Lab also signs you in in Watch.
  const WATCH_SURFACES = [['watch', 'Internet', 'watch'], ['lab', 'Lab', 'lab'], ['library', 'Library', 'library']];
  // Sites offered on an empty Lab or Library browser: one press adds one. Nothing is preset;
  // none of these is contacted until you open it.
  // offered on an empty surface (and while adding), in small groups; one press adds a site to the
  // collection shown. Nothing is contacted until a site is opened.
  const WATCH_PRESETS = {
    lab: [
      ['Sequences and genomes', [
        ['NCBI', 'https://www.ncbi.nlm.nih.gov/', 'GenBank, Gene, Taxonomy, BLAST'],
        ['BLAST', 'https://blast.ncbi.nlm.nih.gov/Blast.cgi', 'NCBI BLAST on the web'],
        ['Ensembl', 'https://www.ensembl.org/', 'Genome browser and annotation for vertebrates'],
        ['BV-BRC', 'https://www.bv-brc.org/', 'Bacterial and viral genomes with analysis tools (the former PATRIC)'],
        ['SILVA', 'https://www.arb-silva.de/', 'Checked ribosomal RNA (16S/18S, 23S/28S) sequences'],
        ['GTDB', 'https://gtdb.ecogenomic.org/', 'Genome Taxonomy Database: bacteria and archaea placed by genome'],
      ]],
      // 3.0.1 test 5: Galaxy, the workflow platform. These are whole analysis servers rather than
      // look-up sites, so they get a group of their own; Europe is first because that is the
      // nearest one. A free account is needed to keep histories, as each tip says.
      ['Galaxy: run analyses in your browser', [
        ['Galaxy Europe', 'https://usegalaxy.eu/', 'The European Galaxy server: thousands of genomics tools and workflows, free account'],
        ['Galaxy annotation', 'https://annotation.usegalaxy.eu/', 'The European Galaxy set up for gene and genome annotation'],
        ['Galaxy US', 'https://usegalaxy.org/', 'The main Galaxy server, at the Texas Advanced Computing Center'],
        ['Galaxy Training', 'https://training.galaxyproject.org/', 'The Galaxy Training Network: step-by-step tutorials with the data to follow them'],
      ]],
      ['Identification, typing and resistance', [
        ['EzBioCloud', 'https://www.ezbiocloud.net/', '16S identification and bacterial taxonomy (sign in with your own account)'],
        ['PubMLST', 'https://pubmlst.org/', 'MLST and cgMLST typing schemes and isolate data'],
        ['CARD', 'https://card.mcmaster.ca/', 'Antibiotic resistance genes, with the Resistance Gene Identifier'],
        ['VFDB', 'https://www.mgc.ac.cn/VFs/main.htm', 'Virulence factors of bacterial pathogens'],
        ['EUCAST', 'https://www.eucast.org/', 'Antimicrobial susceptibility breakpoints and methods'],
      ]],
      ['Names, strains and traits', [
        ['LPSN', 'https://lpsn.dsmz.de/', 'Valid bacterial names'],
        ['BacDive', 'https://bacdive.dsmz.de/', 'Strain-level data: morphology, physiology, culture conditions'],
        ['ATCC', 'https://www.atcc.org/', 'Culture collection: reference strains and their details'],
      ]],
      ['Proteins, pathways and chemicals', [
        ['GeneCards', 'https://www.genecards.org/', 'Human genes: what each one does, where it is expressed, the diseases it is linked to'],
        ['UniProt', 'https://www.uniprot.org/', 'Protein sequences and what they do'],
        ['RCSB PDB', 'https://www.rcsb.org/', '3D structures of proteins and nucleic acids'],
        ['AlphaFold DB', 'https://alphafold.ebi.ac.uk/', 'Predicted protein structures'],
        ['KEGG', 'https://www.genome.jp/kegg/', 'Pathways, genomes and enzymes'],
        ['PathBank', 'https://pathbank.org/', 'Metabolic and signalling pathway maps'],
        ['PubChem', 'https://pubchem.ncbi.nlm.nih.gov/', 'Chemicals: structures, properties, safety'],
      ]],
      ['Papers and methods', [
        ['PubMed', 'https://pubmed.ncbi.nlm.nih.gov/', 'Papers'],
        ['BioStudies', 'https://www.ebi.ac.uk/biostudies/arrayexpress/studies', 'ArrayExpress: functional genomics studies at EMBL-EBI'],
        ['protocols.io', 'https://www.protocols.io/', 'Shared lab protocols, step by step'],
        ['Expasy', 'https://www.expasy.org/', 'The SIB bioinformatics resource portal'],
      ]],
    ],
    library: [
      ['Papers', [
        ['Google Scholar', 'https://scholar.google.com/', 'Papers and citations'],
        ['PubMed', 'https://pubmed.ncbi.nlm.nih.gov/', 'Papers'],
        ['Europe PMC', 'https://europepmc.org/', 'Life-science papers, many with free full text'],
        ['PubMed Central', 'https://www.ncbi.nlm.nih.gov/pmc/', 'Free full-text papers'],
        ['Semantic Scholar', 'https://www.semanticscholar.org/', 'Papers with AI summaries and citation links'],
        ['CORE', 'https://core.ac.uk/', 'Open-access research papers from repositories worldwide'],
        ['DOAJ', 'https://doaj.org/', 'Directory of Open Access Journals'],
      ]],
      ['Preprints', [
        ['arXiv', 'https://arxiv.org/', 'Physics, maths, computer science and more'],
        ['bioRxiv', 'https://www.biorxiv.org/', 'Biology preprints'],
        ['medRxiv', 'https://www.medrxiv.org/', 'Health-science preprints'],
      ]],
      ['Books', [
        ['Internet Archive', 'https://archive.org/', 'Books and recordings'],
        ['Project Gutenberg', 'https://www.gutenberg.org/', 'Books out of copyright'],
        ['Open Library', 'https://openlibrary.org/', 'Borrow and read books online'],
        ['Standard Ebooks', 'https://standardebooks.org/', 'Carefully made free editions of classics'],
        ['OpenStax', 'https://openstax.org/', 'Free university textbooks'],
        ['LibreTexts', 'https://libretexts.org/', 'Free textbooks for science and more'],
      ]],
      ['Reference and learning', [
        ['Galaxy Training', 'https://training.galaxyproject.org/', 'Hands-on bioinformatics tutorials, with the data to follow them'],
        ['Galaxy Europe', 'https://usegalaxy.eu/', 'The European Galaxy server: run the tutorials\u2019 tools on your own data (free account)'],
        ['Wikipedia', 'https://en.wikipedia.org/', 'The encyclopedia'],
        ['Stanford Encyclopedia of Philosophy', 'https://plato.stanford.edu/', 'Peer-reviewed entries on philosophy'],
        ['Khan Academy', 'https://www.khanacademy.org/', 'Lessons and practice'],
      ]],
      ['Code', [
        ['Roblox Creator Docs', 'https://create.roblox.com/docs', 'Roblox engine and Luau reference'],
        ['MDN Web Docs', 'https://developer.mozilla.org/', 'Web platform reference'],
        ['Rust docs', 'https://doc.rust-lang.org/', 'The Rust book and standard library'],
      ]],
    ],
  };
  const WATCH_SLEEP_CHOICES = [0, 5, 10, 30]; // minutes hidden before a tab sleeps; 0 = never
  const WATCH_SLEEP_DEFAULT = 10;
  const WATCH_SUSPEND_MS = 30000; // Windows: a tab hidden this long is paused (TrySuspend)
  const WATCH_IDLE_CHECK_MS = 15000; // how often hidden tabs are looked at (only while some are open)
  const WATCH_SYNC_MS = 300; // how often the box and overlays are checked while Watch shows
  const WATCH_GAP = 8; // pixels kept between a shrunk tab and an alert above it
  const WATCH_ID_RE = /^[a-z0-9]{1,24}$/;
  const groupWord = () => WATCH_GROUP_WORD.toLowerCase();
  const watchUI = {
    sel: null, group: null, open: [], label: {}, sleep: {}, hiddenSince: {}, suspended: new Set(), audio: {},
    stage: false, autoStage: false, fsBefore: null, timer: 0, idle: 0, last: '', resize: null, error: '', listening: false, adding: false,
    profileBytes: null, testBase: undefined, drag: null, noSuspend: false, rested: null,
    byWheel: false, settle: 0, // reached by the wheel; the timer that then opens the site
  };

  // a site as saved: https only, a short name, an id the label can be built from (watch.rs)
  function watchUrl(text) {
    let t = String(text || '').trim();
    if (!t) return null;
    // scripted test builds only: the local stand-in server (watch.rs test_base); null otherwise
    if (watchUI.testBase && t.startsWith(watchUI.testBase) && t.length <= 2000) return t;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
    try {
      const u = new URL(t);
      if (u.protocol !== 'https:' || !u.hostname || u.hostname === 'helium-watch.invalid' || u.username || u.password) return null;
      return u.href.length <= 2000 ? u.href : null;
    } catch { return null; }
  }
  // One reader for every shape (decision 030): 2.8 files (no groups), hand-edited ones, bad ids.
  // `sites` stays the flat list, written in collection order, so 2.8 still finds every site.
  function cleanWatch(w) {
    const byId = new Map();
    for (const s of (w && Array.isArray(w.sites) ? w.sites : []).slice(0, WATCH_SITES_MAX * WATCH_SURFACES.length)) {
      if (!s || typeof s.id !== 'string' || !WATCH_ID_RE.test(s.id) || byId.has(s.id)) continue;
      const url = watchUrl(s.url);
      if (!url) continue;
      const site = { id: s.id, name: String(s.name || '').trim().slice(0, 40) || new URL(url).hostname.replace(/^www\./, ''), url, added: typeof s.added === 'string' ? s.added.slice(0, 30) : '' };
      if (typeof s.private === 'boolean') site.private = s.private;
      byId.set(s.id, site);
    }
    const groups = [];
    const claimed = new Set();
    const gids = new Set();
    const perSurface = {};
    for (const g of (w && Array.isArray(w.groups) ? w.groups : [])) {
      if (!g || typeof g.id !== 'string' || !WATCH_ID_RE.test(g.id) || gids.has(g.id)) continue;
      const surf = WATCH_SURFACES.some(([x]) => x === g.surface) ? g.surface : 'watch';
      if ((perSurface[surf] || 0) >= WATCH_GROUPS_MAX) continue;
      perSurface[surf] = (perSurface[surf] || 0) + 1;
      gids.add(g.id);
      const siteIds = (Array.isArray(g.siteIds) ? g.siteIds : []).filter((id) => typeof id === 'string' && byId.has(id) && !claimed.has(id));
      siteIds.forEach((id) => claimed.add(id)); // a site in two collections: the first keeps it
      groups.push({ id: g.id, name: String(g.name || '').trim().slice(0, 40) || `${WATCH_GROUP_WORD} ${groups.length + 1}`, siteIds, safeToShow: g.safeToShow === true, surface: surf });
    }
    if (!groups.some((g) => g.surface === 'watch')) groups.push({ id: gids.has('sites') ? watchFreeId(gids) : 'sites', name: 'Sites', siteIds: [], safeToShow: false, surface: 'watch' });
    const home = groups.find((g) => g.surface === 'watch');
    for (const id of byId.keys()) if (!claimed.has(id)) home.siteIds.push(id); // in none: the first Watch collection
    // each surface keeps at most WATCH_SITES_MAX sites, the first ones in order; the rest go
    const kept = {};
    for (const g of groups) {
      kept[g.surface] = kept[g.surface] || 0;
      g.siteIds = g.siteIds.slice(0, Math.max(0, WATCH_SITES_MAX - kept[g.surface]));
      kept[g.surface] += g.siteIds.length;
    }
    const sites = groups.flatMap((g) => g.siteIds.map((id) => byId.get(id)));
    const cap = Number.isInteger(w && w.cap) ? Math.min(WATCH_CAP_MAX, Math.max(1, w.cap)) : WATCH_CAP_DEFAULT;
    const sleepAfter = WATCH_SLEEP_CHOICES.includes(w && w.sleepAfter) ? w.sleepAfter : WATCH_SLEEP_DEFAULT;
    const lg = w && w.last && groups.find((g) => g.id === w.last.group);
    const last = lg ? { group: lg.id, site: lg.siteIds.includes(w.last.site) ? w.last.site : (lg.siteIds[0] || null) } : null;
    return { sites, groups, cap, sleepAfter, last };
  }
  function watchFreeId(taken) { let id; do id = Math.random().toString(36).slice(2, 12).replace(/[^a-z0-9]/g, 'x'); while (taken.has(id)); return id; }
  function watchPrefs() {
    // state.settings is what the data file holds as settings.prefs
    const w = cleanWatch(state.settings.watch);
    state.settings.watch = w;
    return w;
  }
  // the surface being drawn now; set by Watch, Lab › Online and Library › Browser before drawing
  const watchSurface = () => watchUI.surface || 'watch';
  const watchGroupsOf = (surface) => watchPrefs().groups.filter((g) => g.surface === surface);
  const watchSite = (id) => watchPrefs().sites.find((s) => s.id === id) || tabTemp(id); // a saved site, or an open tab (60b-browser-bar.js)
  const watchGroup = (id) => watchPrefs().groups.find((g) => g.id === id) || null;
  const watchGroupOf = (siteId) => watchPrefs().groups.find((g) => g.siteIds.includes(siteId)) || null;
  const watchId = () => watchFreeId(new Set([...tabUI.temps.map((t) => t.id), ...watchPrefs().sites.map((s) => s.id), ...watchPrefs().groups.map((g) => g.id)]));
  const watchHas = () => !!(api && api.watchOpen);
  // what this surface holds now: the limits and the "already here" check count only its own
  const WATCH_HERE_NAME = { watch: 'Internet', lab: 'The Lab', library: 'The Library' };
  const watchHereName = () => WATCH_HERE_NAME[watchSurface()] || 'Internet';
  const watchSitesHere = (w) => w.groups.filter((g) => g.surface === watchSurface()).reduce((n, g) => n + g.siteIds.length, 0);
  const watchGroupsHere = (w) => w.groups.filter((g) => g.surface === watchSurface()).length;
  const watchUrlHere = (w, url) => w.groups.some((g) => g.surface === watchSurface() && g.siteIds.some((id) => (w.sites.find((x) => x.id === id) || {}).url === url));
  // edits go through here: the flat list follows collection order again, and it is saved
  function watchCommit(w) {
    const byId = new Map(w.sites.map((s) => [s.id, s]));
    w.sites = w.groups.flatMap((g) => g.siteIds.map((id) => byId.get(id)).filter(Boolean));
    state.settings.watch = cleanWatch(w);
    save();
  }
  const watchSnapshot = () => JSON.parse(JSON.stringify(watchPrefs()));
  function watchRemember() {
    if (tabTemp(watchUI.sel)) return; // an open tab is not written down
    const w = watchPrefs();
    const last = { group: watchUI.group, site: watchUI.sel };
    if (w.last && w.last.group === last.group && w.last.site === last.site) return;
    w.last = last;
    state.settings.watch = w;
    save();
  }

  // ----- tab states (dot plus words, never colour alone) -----
  function watchState(id) {
    if (watchUI.label[id]) {
      if (watchIsShown() && id === watchUI.sel && !watchUI.sleep[id]) return 'active';
      return watchUI.suspended.has(id) ? 'paused' : 'hidden';
    }
    return watchUI.sleep[id] !== undefined ? 'sleeping' : 'new';
  }
  const WATCH_STATE_WORDS = { new: 'Not opened', active: 'Active', hidden: 'Hidden (loaded)', paused: 'Hidden (paused)', sleeping: 'Sleeping (unloaded)' };
  // Stream privacy (2.9): a site is covered while Private is on unless it is marked not private,
  // or its collection is Safe to show. New sites are covered (missing `private` means covered).
  const watchCoveredSite = (id) => {
    if (!PV.on) return false;
    const s = watchSite(id), g = watchGroupOf(id);
    if (!s) return true;
    if (watchGoneSite(s)) return true; // on the streaming hide-list: hidden and muted like a covered one
    return !(g && g.safeToShow) && s.private !== false;
  };
  // the streaming hide-list (2.9.0-alpha.5): a collection, or a site (by id, name or address), not drawn at all
  const watchGoneGroup = (g) => !!g && pvGone(g.id, g.name);
  function watchGoneSite(s) { if (!PV.on || !s) return false; if (pvGone(s.id, s.name, s.url)) return true; return watchGoneGroup(watchGroupOf(s.id)); }
  const vWatchGroups = () => watchPrefs().groups.filter((g) => g.surface === watchSurface() && !watchGoneGroup(g));
  const vSiteIds = (g) => (g ? g.siteIds.filter((id) => !watchGoneSite(watchSite(id))) : []);
  const watchName = (s) => (s && watchCoveredSite(s.id) ? 'Private site' : (s ? s.name : ''));
  // the webview is a native surface above the page: covered means hidden for real, and muted
  function watchPrivacyApply() {
    for (const id of Object.keys(watchUI.label)) {
      const label = watchUI.label[id];
      const cover = watchCoveredSite(id);
      if (api.watchMute) api.watchMute(label, cover).catch(() => {});
      if (cover) api.watchShown(label, false).catch(() => {});
    }
    watchUI.last = '';
    if (watchIsShown()) renderWatch();
  }
  const watchIdFor = (label) => Object.keys(watchUI.label).find((id) => watchUI.label[id] === label) || null;

  // where the tab goes: the stage box, less a strip for any alert or toast showing over it
  function watchRect() {
    const box = $('#view .watch-stage');
    if (!box) return null;
    const r = box.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    let bottom = r.bottom;
    for (const a of document.querySelectorAll('#alerts .alert, #toast:not([hidden])')) {
      const ar = a.getBoundingClientRect();
      if (ar.width && ar.height && ar.top < bottom && ar.bottom > r.top && ar.left < r.right && ar.right > r.left) bottom = Math.min(bottom, ar.top - WATCH_GAP);
    }
    const h = Math.max(1, bottom - r.top);
    // in a part of a split view, the tab is placed in the whole window
    const at = PANE ? HOST.offset(PANE) : { x: 0, y: 0 };
    if (!at) return null;
    return { x: Math.round(r.left + at.x), y: Math.round(r.top + at.y), w: Math.round(r.width), h: Math.round(h) };
  }
  // something of the page's own is open over Watch, so the tab has to make way
  function watchCovered() {
    if (PANE && !HOST.offset(PANE)) return true; // the host shows something over the parts, or is moving them
    return !!document.querySelector('.overlay:not([hidden]), #palette:not([hidden]), #widgets:not([hidden]), .music-pop:not([hidden]), #split-pop:not([hidden]), #cc-pop:not([hidden]), .ql, #split-layer:not([hidden]), .ctx-menu:not([hidden]), dialog[open], #lock-screen:not([hidden])');
  }
  function watchHidden(id) {
    // a tab leaving the screen: hidden, its media paused, the clock started for pause and sleep
    const label = watchUI.label[id];
    if (!label) return;
    api.watchShown(label, false).catch(() => {});
    api.watchPause(label).catch(() => {});
    if (!watchUI.hiddenSince[id]) watchUI.hiddenSince[id] = Date.now();
  }

  // Opens the picked site's tab. When the wheel brought us here it waits, so that scrolling past
  // Watch to another section never goes online; watchLeave() stops the wait.
  const WATCH_SETTLE_MS = 400;
  function watchShowSoon(id) {
    clearTimeout(watchUI.settle);
    const show = () => { watchUI.settle = 0; watchShow(id).then(() => { watchUI.last = ''; watchSync(); }); };
    if (watchUI.byWheel || watchUI.settle) watchUI.settle = setTimeout(show, WATCH_SETTLE_MS);
    else requestAnimationFrame(show);
  }

  async function watchShow(id) {
    const site = watchSite(id);
    if (!site || !site.url || !watchHas() || watchCoveredSite(id)) return; // a covered site is never shown (fail closed)
    const rect = watchRect();
    if (!rect) { watchUI.wait = id; return; } // something covers this part of a split view: watchSync opens it after
    watchUI.wait = null;
    const cap = watchPrefs().cap;
    // over the cap: the tab used longest ago goes to sleep (not closed), and says so
    if (!watchUI.label[id] && watchUI.open.length >= cap) {
      const oldest = watchUI.open.find((x) => x !== id);
      if (oldest) {
        await watchUnload(oldest, true);
        const o = watchSite(oldest);
        toast(`Put “${o ? o.name : 'a tab'}” to sleep to keep to ${cap} open tabs.`, { label: 'Wake it', fn: () => watchPick(oldest) });
      }
    }
    const wake = watchUI.sleep[id];
    try {
      let label;
      try { label = await api.watchOpen(id, wake || site.url, rect); } catch (e) {
        if (!wake) throw e;
        label = await api.watchOpen(id, site.url, rect); // the saved address was refused: the site's own
      }
      delete watchUI.sleep[id];
      watchUI.label[id] = label;
      if (PANE) HOST.take(PANE, label); // another part that showed this site lets it go
      watchUI.open = [...watchUI.open.filter((x) => x !== id), id];
      delete watchUI.hiddenSince[id];
      watchUI.suspended.delete(id);
      watchUI.error = '';
      // left while the tab was opening: it must not end up on top of another section
      if (!watchIsShown() || !watchSite(id)) { watchHidden(id); watchIdleTimer(); return; }
      // the other tabs go to the background: hidden, and their videos and sounds paused
      for (const other of watchUI.open) if (other !== id) watchHidden(other);
      watchUI.last = JSON.stringify(rect) + '|shown';
      watchIdleTimer();
      renderWatchTabsIfShown();
      renderWatchSide(); // the cap may have slept another tab: its dot and word in the panel follow
      tabPaintBar();
    } catch (e) {
      watchUI.error = String(e && e.message || e);
      renderWatchIfShown();
    }
  }
  // Sleep: the webview goes (sound stops, its process can end); the tab, name and address stay.
  async function watchUnload(id, quiet) {
    const label = watchUI.label[id];
    if (!label) return false;
    const site = watchSite(id);
    delete watchUI.label[id];
    watchUI.open = watchUI.open.filter((x) => x !== id);
    delete watchUI.hiddenSince[id];
    delete watchUI.audio[label];
    watchUI.suspended.delete(id);
    let url = null;
    try { url = api.watchUnload ? await api.watchUnload(label) : (await api.watchClose(label), null); } catch { /* gone already */ }
    watchUI.sleep[id] = typeof url === 'string' && watchUrl(url) ? url : (site ? site.url : '');
    if (id === watchUI.sel) { watchUI.last = ''; watchUI.rested = id; } // its box says it is asleep, with Wake
    watchIdleTimer();
    renderWatchSide(); // asleep now: the panel says so, whoever asked for it
    if (!quiet) {
      toast(`“${site ? site.name : 'The tab'}” is asleep: its page and sound stopped. Its sign-in stays.`, { label: 'Wake', fn: () => watchPick(id) });
      renderWatchIfShown();
    }
    return true;
  }
  async function watchUnloadMany(ids, what) {
    let n = 0;
    for (const id of ids) if (await watchUnload(id, true)) n++;
    renderWatchIfShown();
    toast(n ? `Put ${n} ${n === 1 ? 'tab' : 'tabs'} to sleep (${what}).` : `Nothing to put to sleep (${what}).`);
  }
  const watchUnloadGroup = (gid) => { const g = watchGroup(gid); if (g) watchUnloadMany(g.siteIds.filter((id) => watchUI.label[id]), `${groupWord()} “${g.name}”`); };
  const watchUnloadOthers = (keep) => watchUnloadMany(watchUI.open.filter((id) => id !== keep), 'all but this one');

  // hidden tabs: Windows pauses them after a while, and they sleep after the chosen minutes
  function watchIdleTimer() {
    const need = watchUI.open.length > 0;
    if (need && !watchUI.idle) watchUI.idle = setInterval(watchIdleCheck, WATCH_IDLE_CHECK_MS);
    if (!need && watchUI.idle) { clearInterval(watchUI.idle); watchUI.idle = 0; }
  }
  function watchIdleCheck(now = Date.now()) {
    const after = watchPrefs().sleepAfter;
    for (const id of [...watchUI.open]) {
      const since = watchUI.hiddenSince[id];
      const label = watchUI.label[id];
      if (!since || !label || watchState(id) === 'active') continue;
      if (now - since >= WATCH_SUSPEND_MS && !watchUI.suspended.has(id) && !watchUI.audio[label] && api.watchSuspend && !watchUI.noSuspend) {
        watchUI.suspended.add(id); // asked once; an error (not Windows) stops asking for good
        api.watchSuspend(label).catch(() => { watchUI.noSuspend = true; watchUI.suspended.delete(id); });
      }
      if (after && now - since >= after * 60000 && !watchUI.stage && !watchUI.audio[label]) watchUnload(id, true).then(() => renderWatchTabsIfShown());
    }
  }

  // leaving Watch: every tab is hidden (not closed: its page and sign-in stay)
  function watchLeave() {
    clearTimeout(watchUI.settle);
    watchUI.settle = 0;
    clearInterval(watchUI.timer);
    watchUI.timer = 0;
    if (watchUI.resize) { watchUI.resize.disconnect(); watchUI.resize = null; }
    if (watchUI.stage) watchStage(false);
    watchUI.last = '';
    if (watchHas() && watchUI.open.length) {
      // only the tabs this page opened: another part of a split view may be showing its own
      for (const id of watchUI.open) api.watchShown(watchUI.label[id], false).catch(() => {});
      for (const id of watchUI.open) if (!watchUI.hiddenSince[id]) watchUI.hiddenSince[id] = Date.now();
    }
  }
  // keeps the tab on its box: after a resize, a sidebar change, an alert, a dialog
  function watchSync() {
    if (watchUI.wait && watchIsShown() && watchUI.wait === watchUI.sel && !watchUI.label[watchUI.sel] && watchRect()) { const id = watchUI.wait; watchUI.wait = null; watchShow(id); return; }
    if (!watchIsShown() || !watchUI.sel || !watchUI.label[watchUI.sel]) return;
    const label = watchUI.label[watchUI.sel];
    const covered = watchCovered() || document.hidden || watchCoveredSite(watchUI.sel);
    const rect = covered ? null : watchRect();
    const key = covered || !rect ? 'hidden' : JSON.stringify(rect) + '|shown';
    if (key === watchUI.last) return;
    watchUI.last = key;
    if (key === 'hidden') { api.watchShown(label, false).catch(() => {}); return; }
    api.watchBounds(label, rect).then(() => api.watchShown(label, true)).catch(() => {});
  }

  // ----- Stage mode for a site tab: the app's chrome hidden, the tab given the whole window -----
  // Works the same in Watch, Lab › Online and Library › Browser — watchIsShown() covers all three.
  // Whether the site's video then fills it is the site's business: we cannot restyle its player.
  //
  // 3.0.1 test 5: Stage also puts the *window* full screen, which is what makes it borderless
  // rather than merely chrome-less. Whether the window was already full screen before Stage is
  // remembered, so leaving Stage does not drop someone out of the full screen they chose with F11.
  function watchStage(on, auto = false) {
    on = !!on && watchIsShown() && !!watchUI.sel;
    const was = watchUI.stage;
    watchUI.stage = on;
    watchUI.autoStage = on && auto;
    document.body.classList.toggle('stage', on);
    document.body.classList.toggle('stage-watch', on);
    wallRun(); // nobody sees the wallpaper under Stage
    watchUI.last = '';
    if (PANE) HOST.full(PANE, on);
    if (on && !was) {
      // remember what to go back to, then fill the screen
      watchUI.fsBefore = appIsFullscreen();
      appFullscreen(true, true);
    } else if (!on && was && watchUI.fsBefore === false) {
      appFullscreen(false, true);
    }
    if (!on) watchUI.fsBefore = null;
    if (watchIsShown()) { renderWatchStageBar(); requestAnimationFrame(watchSync); }
  }
  const watchToggleStage = () => watchStage(!watchUI.stage);

  // picking a site: it shows (waking it if asleep), and Watch remembers it
  function watchPick(id) {
    const g = watchGroupOf(id);
    if (!g && !tabTemp(id)) return;
    if (g) watchUI.group = g.id;
    watchUI.sel = id;
    watchUI.adding = false;
    watchUI.rested = null; // picking a sleeping tab wakes it
    watchRemember();
    if (watchIsShown()) renderWatch();
  }
  // Ctrl+Tab / Ctrl+Shift+Tab: the next or previous site of this collection
  function watchCycle(dir) {
    const ids = tabRow();
    if (!ids.length) return;
    const i = ids.indexOf(watchUI.sel);
    watchPick(ids[(i + dir + ids.length) % ids.length]);
  }

  function watchListen() {
    if (watchUI.listening || !api || !api.onWatchKey) return;
    watchUI.listening = true;
    api.onWatchKey(({ key, label }) => {
      if (key === 'audio-on' || key === 'audio-off') { if (label) watchUI.audio[label] = key === 'audio-on'; return; }
      if (!watchIsShown() || !watchIdFor(label)) return;
      if (key === 't') watchToggleStage();
      else if (key === 'escape' && watchUI.stage) watchStage(false);
      else if (key === 'f11' && api.toggleFullscreen) api.toggleFullscreen().catch(() => {});
      else if (key === 'ctrltab') watchCycle(1);
      else if (key === 'ctrlshifttab') watchCycle(-1);
    });
    // the page's own fullscreen button (Windows): Stage mode follows it
    api.onWatchFullscreen(({ full, label }) => {
      if (!watchIsShown() || !watchIdFor(label)) return;
      if (full && !watchUI.stage) watchStage(true, true);
      else if (!full && watchUI.stage && watchUI.autoStage) watchStage(false);
    });
    if (api.onWatchPage) api.onWatchPage(tabPageNews);
    if (api.onWatchPopup) api.onWatchPopup(tabPopup);
    // what became of a file the page wanted to save (watch.rs, download_rule)
    api.onWatchDownload(({ url, label, library, file, ask, flood, failed }) => {
      if (label && !watchIdFor(label)) return; // another part of a split view asked for it
      const short = (n) => String(n).slice(0, 80);
      if (library) return void toast(`Saving “${short(library)}” to your Library…`);
      if (file) return void toast(`Downloading “${short(file)}”…`);
      if (flood) return void toast('This page tried to save many files at once. Helium stopped the rest.');
      if (failed) return void toast(`Could not save “${short(failed)}”: there is no folder for it.`);
      if (!ask) return undefined;
      // on Linux the event does not say which tab asked: it is the one on screen
      const tab = label || watchUI.label[watchUI.sel] || '';
      return void toast(`This page wants to save a program: “${short(ask)}”. Keep it only if you trust the site.`, { label: 'Save it', fn: async () => {
        const again = await api.watchDownloadAllow(tab, String(url), String(ask)).catch(() => false);
        if (!again) toast('Press the download on the page once more: it is allowed now.');
      } });
    });
    if (api.onWatchSuspended) api.onWatchSuspended(({ label, ok }) => {
      const id = watchIdFor(label);
      if (!id) return;
      if (!ok) watchUI.suspended.delete(id);
      renderWatchTabsIfShown();
    });
  }

  function watchAddDialog() {
    const box = el('form', 'watch-add');
    box.setAttribute('aria-label', 'Add a site');
    const url = el('input', 'plain-input');
    url.type = 'url'; url.placeholder = 'https://…'; url.required = true; url.maxLength = 2000; url.setAttribute('aria-label', 'Site address');
    const name = el('input', 'plain-input');
    name.placeholder = 'Name (optional)'; name.maxLength = 40; name.setAttribute('aria-label', 'Name');
    const go = el('button', 'btn', 'Add'); go.type = 'submit';
    const cancel = el('button', 'btn ghost', 'Cancel'); cancel.type = 'button';
    const err = el('div', 'set-hint watch-err'); err.setAttribute('role', 'alert');
    box.append(url, name, go, cancel, err);
    cancel.onclick = () => { watchUI.adding = false; renderWatch(); };
    box.onsubmit = (e) => {
      e.preventDefault();
      const w = watchPrefs();
      const u = watchUrl(url.value);
      if (!u) { err.textContent = 'A site has to start with https://'; return; }
      if (watchSitesHere(w) >= WATCH_SITES_MAX) { err.textContent = `${watchHereName()} holds ${WATCH_SITES_MAX} sites. Remove one first.`; return; }
      if (watchUrlHere(w, u)) { err.textContent = `That site is already in ${watchHereName().replace(/^The /, 'the ')}.`; return; }
      const site = { id: watchId(), name: name.value.trim().slice(0, 40) || new URL(u).hostname.replace(/^www\./, ''), url: u, added: new Date().toISOString() };
      const g = w.groups.find((x) => x.id === watchUI.group) || w.groups[0];
      w.sites.push(site);
      g.siteIds.push(site.id);
      watchUI.adding = false;
      watchUI.group = g.id;
      watchUI.sel = site.id;
      w.last = { group: g.id, site: site.id };
      watchCommit(w);
      renderWatch();
    };
    setTimeout(() => url.focus(), 0);
    return box;
  }

  function watchRemove(id) {
    const s = watchSite(id);
    if (!s) return;
    const before = watchSnapshot();
    if (watchUI.label[id]) { const label = watchUI.label[id]; delete watchUI.label[id]; watchUI.open = watchUI.open.filter((x) => x !== id); api.watchClose(label).catch(() => {}); }
    delete watchUI.sleep[id]; delete watchUI.hiddenSince[id]; watchUI.suspended.delete(id);
    const w = watchPrefs();
    const g = w.groups.find((x) => x.siteIds.includes(id));
    const at = g ? g.siteIds.indexOf(id) : -1;
    w.sites = w.sites.filter((x) => x.id !== id);
    if (g) g.siteIds = g.siteIds.filter((x) => x !== id);
    if (watchUI.sel === id) watchUI.sel = g ? (g.siteIds[Math.min(at, g.siteIds.length - 1)] || null) : null;
    watchCommit(w);
    watchIdleTimer();
    toast(`Removed “${s.name}” from your sites. Its sign-in stays in the browsing data until you clear it.`, { label: 'Undo', fn: () => { state.settings.watch = before; save(); renderWatchIfShown(); } });
    watchRemember();
    renderWatch();
  }
  function watchRename(kind, id) {
    const it = kind === 'group' ? watchGroup(id) : watchSite(id);
    if (!it) return;
    askName({ heading: kind === 'group' ? `Rename ${groupWord()}` : 'Rename site', name: it.name, maxLength: 40, onSave: (name) => {
      const n = String(name || '').trim().slice(0, 40);
      if (!n) return toast('A name cannot be empty.');
      const w = watchPrefs();
      const t = kind === 'group' ? w.groups.find((g) => g.id === id) : w.sites.find((x) => x.id === id);
      if (t) { t.name = n; watchCommit(w); renderWatchIfShown(); }
    } });
  }
  function watchMoveSite(siteId, gid, beforeId) {
    const w = watchPrefs();
    const to = w.groups.find((g) => g.id === gid);
    if (!to || siteId === beforeId) return;
    for (const g of w.groups) g.siteIds = g.siteIds.filter((x) => x !== siteId);
    const at = beforeId ? to.siteIds.indexOf(beforeId) : -1;
    to.siteIds.splice(at < 0 ? to.siteIds.length : at, 0, siteId);
    watchCommit(w);
    renderWatchIfShown();
  }
  function watchMoveGroup(gid, beforeId) {
    const w = watchPrefs();
    const g = w.groups.find((x) => x.id === gid);
    if (!g || gid === beforeId) return;
    w.groups = w.groups.filter((x) => x.id !== gid);
    const at = w.groups.findIndex((x) => x.id === beforeId);
    w.groups.splice(at < 0 ? w.groups.length : at, 0, g);
    watchCommit(w);
    renderWatchIfShown();
  }
  // one of the offered sites, into the collection showing now
  function watchAddPreset(name, url) {
    const w = watchPrefs();
    if (watchSitesHere(w) >= WATCH_SITES_MAX) return toast(`${watchHereName()} holds ${WATCH_SITES_MAX} sites. Remove one first.`);
    if (watchUrlHere(w, url)) return;
    const id = watchId(); // this rebuilds the prefs, so take the collection out of w afterwards
    const g = w.groups.find((x) => x.id === watchUI.group) || w.groups.find((x) => x.surface === watchSurface());
    if (!g) return;
    const site = { id, name, url, added: new Date().toISOString() };
    w.sites.push(site);
    g.siteIds.push(site.id);
    watchCommit(w);
    watchUI.adding = false;
    watchUI.sel = site.id;
    watchRemember();
    renderWatch();
  }
  function watchAddGroup() {
    const w = watchPrefs();
    if (watchGroupsHere(w) >= WATCH_GROUPS_MAX) return toast(`${watchHereName()} holds ${WATCH_GROUPS_MAX} ${groupWord()}s. Remove one first.`);
    askName({ heading: `New ${groupWord()}`, name: '', maxLength: 40, placeholder: 'Movies, Music, Study…', onSave: (name) => {
      const n = String(name || '').trim().slice(0, 40);
      if (!n) return toast('A name cannot be empty.');
      const w2 = watchPrefs();
      if (watchGroupsHere(w2) >= WATCH_GROUPS_MAX) return;
      const g = { id: watchId(), name: n, siteIds: [], safeToShow: false, surface: watchSurface() };
      w2.groups.push(g);
      watchCommit(w2);
      watchUI.group = g.id; watchUI.sel = null; watchUI.adding = false;
      watchRemember();
      renderWatchIfShown();
    } });
  }
  function watchRemoveGroup(gid) {
    const w = watchPrefs();
    const g = w.groups.find((x) => x.id === gid);
    if (!g) return;
    if (w.groups.length === 1) return toast(`Internet needs one ${groupWord()}. Rename this one instead.`);
    const before = watchSnapshot();
    const into = w.groups.find((x) => x.id !== gid);
    into.siteIds.push(...g.siteIds); // its sites are kept, in the next collection
    w.groups = w.groups.filter((x) => x.id !== gid);
    watchCommit(w);
    if (watchUI.group === gid) { watchUI.group = into.id; watchUI.sel = into.siteIds[0] || null; watchRemember(); }
    toast(`Removed the ${groupWord()} “${g.name}”. ${g.siteIds.length ? `Its ${g.siteIds.length} ${g.siteIds.length === 1 ? 'site moved' : 'sites moved'} to “${into.name}”.` : ''}`, { label: 'Undo', fn: () => { state.settings.watch = before; save(); renderWatchIfShown(); } });
    renderWatchIfShown();
  }

  // Stream privacy: which sites are covered while Private is on. Showing one while Private is on
  // asks first, since you may be live.
  function watchSetPrivate(id, priv) {
    const go = () => {
      const open = tabTemp(id);
      if (open) { open.private = priv; return watchPrivacyApply(); }
      const w = watchPrefs(); const t = w.sites.find((x) => x.id === id); if (!t) return; t.private = priv; watchCommit(w); watchPrivacyApply();
    };
    if (PV.on && !priv) return askConfirm('Show this site while Private is on? If you are live, everyone watching will see it.', 'Show it', go);
    go();
  }
  function watchSetSafe(gid, safe) {
    const go = () => { const w = watchPrefs(); const g = w.groups.find((x) => x.id === gid); if (!g) return; g.safeToShow = safe; watchCommit(w); watchPrivacyApply(); };
    if (PV.on && safe) return askConfirm(`Show every site in this ${groupWord()} while Private is on? If you are live, everyone watching will see them.`, 'Show them', go);
    go();
  }

  function renderWatchStageBar() {
    const b = $('#watch-stage-btn');
    if (b) { b.textContent = watchUI.stage ? 'Leave Stage (Esc)' : 'Stage (T)'; b.setAttribute('aria-pressed', String(watchUI.stage)); }
  }

  // ----- the two rows: collections (top bar) and the picked collection's sites -----
  // Arrow keys move along a row, ↑/↓ between rows, Home/End to the ends; one tab per row is in
  // the Tab order (roving tabindex).
  function watchRowKeys(e, row) {
    const btns = [...row.querySelectorAll('button:not(.watch-unload)')]; // the × buttons are reached with the mouse or the menu
    const i = btns.indexOf(document.activeElement);
    if (i < 0) return;
    let to = null;
    if (e.key === 'ArrowRight') to = btns[Math.min(btns.length - 1, i + 1)];
    else if (e.key === 'ArrowLeft') to = btns[Math.max(0, i - 1)];
    else if (e.key === 'Home') to = btns[0];
    else if (e.key === 'End') to = btns[btns.length - 1];
    else if (e.key === 'ArrowDown' && isGroupsRow(row)) to = $('#watch-tabs .watch-site.active .watch-pick') || $('#watch-tabs .watch-pick') || $('#watch-tabs button');
    else if (e.key === 'ArrowUp' && row.id === 'watch-tabs') to = $(GROUPS_ROW_ACTIVE) || $(GROUPS_ROW_FIRST);
    if (!to) return;
    e.preventDefault();
    to.focus();
    stripReveal(to.closest('.watch-site') || to);
  }
  // the collections row: Watch's own in the title bar, or the one drawn in the view in the Lab and
  // the Library (3.0.1). Both step collections, not tabs.
  const isGroupsRow = (row) => row.id === 'watch-groups' || row.id === 'watch-groups-in-view';
  const GROUPS_ROW_ACTIVE = '#watch-groups .watch-tab.active, #watch-groups-in-view .watch-tab.active';
  const GROUPS_ROW_FIRST = '#watch-groups button, #watch-groups-in-view button';
  function watchWireRow(row) {
    if (row.dataset.wired) return;
    row.dataset.wired = '1';
    row.addEventListener('keydown', (e) => watchRowKeys(e, row));
    row.addEventListener('scroll', () => libTabsEdges(row), { passive: true });
    // the wheel steps through every tab of the row, as the Library's strip does
    row.addEventListener('wheel', wheelStepper((dir) => {
      if (isGroupsRow(row)) {
        const gs = vWatchGroups();
        if (!gs.length) return;
        const i = gs.findIndex((g) => g.id === watchUI.group);
        const g = gs[(i + dir + gs.length) % gs.length];
        watchUI.group = g.id; watchUI.sel = g.siteIds.includes(watchUI.sel) ? watchUI.sel : (g.siteIds[0] || null);
        watchRemember();
        renderWatch();
      } else watchCycle(dir);
    }), { passive: false });
  }
  function watchDragProps(b, kind, id) {
    b.draggable = true;
    b.ondragstart = (e) => { watchUI.drag = { kind, id }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', `${kind}:${id}`); b.classList.add('dragging'); };
    b.ondragend = () => { watchUI.drag = null; b.classList.remove('dragging'); document.querySelectorAll('.drop-at').forEach((x) => x.classList.remove('drop-at')); };
    b.ondragover = (e) => {
      const d = watchUI.drag;
      if (!d || (d.kind === 'group' && kind !== 'group')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      b.classList.add('drop-at');
    };
    b.ondragleave = () => b.classList.remove('drop-at');
    b.ondrop = (e) => {
      e.preventDefault();
      b.classList.remove('drop-at');
      const d = watchUI.drag;
      watchUI.drag = null;
      if (!d) return;
      if (d.kind === 'group' && kind === 'group') watchMoveGroup(d.id, id);
      else if (d.kind === 'site' && kind === 'group') watchMoveSite(d.id, id, null); // onto a collection: moved there
      else if (d.kind === 'site' && kind === 'site') { const g = watchGroupOf(id); if (g) watchMoveSite(d.id, g.id, id); }
    };
  }
  // the right-click menus, shared by the top rows and the side panel
  function watchGroupMenu(gid) {
    const g = watchGroup(gid);
    if (!g) return [];
    const open = g.siteIds.filter((id) => watchUI.label[id]).length;
    return [
      { label: 'Rename…', fn: () => watchRename('group', g.id) },
      { label: g.safeToShow ? 'Not safe to show while streaming' : 'Safe to show while streaming', fn: () => watchSetSafe(g.id, !g.safeToShow) },
      { label: `Unload ${groupWord()}${open ? ` (${open} open)` : ''}`, disabled: !open, fn: () => watchUnloadGroup(g.id) },
      pvHideRow(g.id, renderWatchIfShown, `this ${groupWord()} and its sites`),
      null,
      { label: `Remove ${groupWord()}`, danger: true, fn: () => watchRemoveGroup(g.id) },
    ];
  }
  function watchSiteMenu(id) {
    const s = watchSite(id);
    if (!s) return [];
    const st = watchState(id);
    if (s.temp) {
      return [
        { label: 'Keep as a site', fn: () => tabKeep(id) },
        { label: 'Open in my browser', disabled: !tabUrl(id), fn: () => api.openExternal(tabUrl(id)).catch(() => toast('Could not open the page.')) },
        null,
        { label: 'Close tab', key: 'Del', fn: () => tabClose(id) },
        { label: 'Close the other open tabs', disabled: tabTemps().length < 2, fn: () => { for (const t of tabTemps()) if (t.id !== id) tabDrop(t.id); watchUI.sel = id; renderWatchIfShown(); } },
      ];
    }
    const here = watchGroupOf(id);
    const moves = vWatchGroups().filter((x) => !here || x.id !== here.id).map((x) => ({ label: `Move to “${x.name}”`, fn: () => watchMoveSite(id, x.id, null) }));
    return [
      watchUI.label[id] ? { label: 'Unload', fn: () => watchUnload(id) } : (st === 'sleeping' && { label: 'Wake', fn: () => watchPick(id) }),
      { label: 'Unload all except this', disabled: !watchUI.open.some((x) => x !== id), fn: () => watchUnloadOthers(id) },
      null,
      ...moves,
      moves.length && null,
      { label: s.private === false ? 'Cover while streaming' : 'Show while streaming', fn: () => watchSetPrivate(id, s.private !== false ? false : true) },
      { label: 'Rename…', fn: () => watchRename('site', id) },
      pvHideRow(id, renderWatchIfShown, 'this site'),
      { label: 'Remove this site', danger: true, fn: () => watchRemove(id) },
    ];
  }
  function renderWatchGroups(into) {
    const row = into || $('#watch-groups');
    if (!row) return;
    watchWireRow(row);
    const w = watchPrefs();
    row.replaceChildren();
    for (const g of vWatchGroups()) {
      const on = g.id === watchUI.group;
      const t = el('button', 'watch-tab watch-group' + (on ? ' active' : ''), g.name);
      t.type = 'button';
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      t.dataset.group = g.id;
      const n = g.siteIds.length;
      t.title = `${WATCH_GROUP_WORD} “${g.name}”: ${n} ${n === 1 ? 'site' : 'sites'}${g.safeToShow ? ' · safe to show while streaming' : ''}`;
      t.onclick = () => { watchUI.group = g.id; watchUI.adding = false; watchUI.sel = g.siteIds.includes(watchUI.sel) ? watchUI.sel : (g.siteIds[0] || null); watchRemember(); renderWatch(); };
      t.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, watchGroupMenu(g.id)); };
      watchDragProps(t, 'group', g.id);
      row.append(t);
    }
    const add = el('button', 'btn ghost wg-mini', `+ ${WATCH_GROUP_WORD}`);
    add.type = 'button'; add.tabIndex = -1;
    add.title = watchGroupsHere(w) >= WATCH_GROUPS_MAX ? `${watchHereName()} holds ${WATCH_GROUPS_MAX} ${groupWord()}s` : `Make a ${groupWord()} (Movies, Music, Study…)`;
    add.onclick = watchAddGroup;
    row.append(add);
    const on = row.querySelector('.watch-tab.active');
    if (on) stripReveal(on);
    libTabsEdges(row);
    return row;
  }
  function renderWatchTabs() {
    const row = el('div', 'views watch-row');
    row.id = 'watch-tabs';
    row.setAttribute('role', 'tablist');
    row.setAttribute('aria-label', 'Tabs');
    for (const id of tabRow()) {
      const s = watchSite(id);
      if (!s) continue;
      const st = watchState(id);
      const on = id === watchUI.sel;
      const t = el('div', 'watch-tab watch-site st-' + st + (s.temp ? ' temp' : '') + (on ? ' active' : '') + (watchUI.label[id] ? ' open' : ''));
      const pick = el('button', 'watch-pick');
      pick.type = 'button';
      pick.setAttribute('role', 'tab');
      pick.setAttribute('aria-selected', String(on));
      pick.tabIndex = on ? 0 : -1;
      pick.dataset.site = id;
      const dot = el('span', 'watch-dot');
      dot.setAttribute('aria-hidden', 'true');
      pick.append(dot, el('span', 'watch-name', watchName(s)), el('span', 'watch-st', WATCH_STATE_WORDS[st]));
      pick.title = watchCoveredSite(id) ? `Private site · ${WATCH_STATE_WORDS[st]}` : `${s.name} — ${s.url} · ${WATCH_STATE_WORDS[st]}`;
      pick.onclick = () => watchPick(id);
      pick.onkeydown = (e) => { if (e.key === 'Delete') { e.preventDefault(); if (s.temp) tabClose(id); else watchRemove(id); } };
      t.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, watchSiteMenu(id)); };
      t.append(pick);
      if (s.temp) {
        const x = el('button', 'watch-unload', '×');
        x.type = 'button'; x.tabIndex = -1; x.title = 'Close tab'; x.setAttribute('aria-label', `Close ${watchName(s)}`);
        x.onclick = (e) => { e.stopPropagation(); tabClose(id); };
        t.append(x);
      } else if (watchUI.label[id]) {
        // the Unload button: always shown on the active tab, on hover or focus on the others
        const un = el('button', 'watch-unload', '×');
        un.type = 'button'; un.tabIndex = -1;
        un.title = `Unload “${watchName(s)}”: its page and sound stop; the tab stays and wakes where it was`;
        un.setAttribute('aria-label', `Unload ${watchName(s)}`);
        un.onclick = (e) => { e.stopPropagation(); watchUnload(id); };
        t.append(un);
      }
      if (!s.temp) watchDragProps(t, 'site', id);
      row.append(t);
    }
    const fresh = el('button', 'btn ghost wg-mini', '+ New tab');
    fresh.type = 'button'; fresh.tabIndex = -1; fresh.id = 'tab-new';
    fresh.title = 'A new tab: type an address or words to search. Open tabs are not saved when Helium closes.';
    fresh.onclick = () => tabNew('');
    row.append(fresh);
    const add = el('button', 'btn ghost wg-mini', '+ Site');
    add.type = 'button'; add.tabIndex = -1;
    add.title = 'Keep a site here for next time (https only)';
    add.onclick = () => { watchUI.adding = true; renderWatch(); };
    row.append(add);
    watchWireRow(row);
    return row;
  }
  const watchIsShown = () => state.mode === 'watch' || (state.mode === 'lab' && labUI.tab === 'online') || (state.mode === 'library' && libUI.tab === 'browser');
  function renderWatchTabsIfShown() {
    if (!watchIsShown()) return;
    renderWatchSide();
    const old = $('#watch-tabs');
    if (!old) return;
    const left = old.scrollLeft;
    const fresh = renderWatchTabs();
    old.replaceWith(fresh);
    fresh.scrollLeft = left;
    libTabsEdges(fresh);
  }


  // ----- the side panel (2.9): every collection and its sites, with their states, and Watch's tools -----
  // Ownership: no timers or listeners of its own; it is drawn again with the tab row (state changes)
  // and with the view. Collapsed collections are remembered in settings.watchSideClosed.
  // 3.0.1 test 3: Lab › Online and Library › Browser get the same panel, of their own collections,
  // in their own side bar (below the Lab's tool list when its section has more than one tool).
  const WATCH_SIDE_FILTER_FROM = 9; // a filter box once there are this many sites
  const WATCH_SIDE_HOST = { watch: '#side-watch', lab: '#side-lab', library: '#side-library' };
  const WATCH_SIDE_TITLE = { watch: 'Internet', lab: 'Lab sites', library: 'Browser' };
  // where the panel goes now: nowhere unless this surface is the one on screen (the mode of the
  // same name, on its browser tab)
  function watchSideBox() {
    const surface = watchSurface();
    if (state.mode !== surface || !watchIsShown()) return null;
    const host = $(WATCH_SIDE_HOST[surface]);
    if (!host || surface === 'watch') return host;
    let box = host.querySelector(':scope > .ws-panel');
    if (!box) { box = el('div', 'ws-panel'); host.append(box); }
    return box;
  }
  function watchSideClosed() {
    const ids = new Set(watchPrefs().groups.map((g) => g.id));
    return new Set((Array.isArray(state.settings.watchSideClosed) ? state.settings.watchSideClosed : []).filter((id) => ids.has(id)));
  }
  function watchSideToggle(gid) {
    const c = watchSideClosed();
    if (c.has(gid)) c.delete(gid); else c.add(gid);
    state.settings.watchSideClosed = [...c];
    save();
    renderWatchSide();
  }
  // arrow keys move between the rows of the panel, as in a list
  function watchSideKeys(e) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const rows = [...e.currentTarget.querySelectorAll('.ws-key')];
    const i = rows.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
    rows[j].focus();
  }
  function renderWatchSide() {
    const side = watchSideBox();
    if (!side) return;
    const surface = watchSurface();
    const focused = document.activeElement && side.contains(document.activeElement) ? document.activeElement.dataset.wsKey : '';
    const w = watchPrefs();
    const closed = watchSideClosed();
    const filter = String(watchUI.sideFilter || '').trim().toLowerCase();
    side.replaceChildren();
    side.onkeydown = watchSideKeys;
    const head = el('section', 'ds-sec');
    const loaded = watchUI.open.length, asleep = Object.keys(watchUI.sleep).filter((id) => !watchUI.label[id] && watchSite(id) && !watchGoneSite(watchSite(id))).length;
    // the cap is shared by all three surfaces, so the count is too
    head.append(el('h4', 'ds-h', WATCH_SIDE_TITLE[surface]), el('p', 'ws-sum', `${loaded} of ${w.cap} loaded${asleep ? ` · ${asleep} asleep` : ''}${surface === 'watch' ? '' : ' · needs internet'}`));
    if (w.sites.length >= WATCH_SIDE_FILTER_FROM && !PV.on) {
      const f = el('input', 'ws-filter');
      f.type = 'search'; f.placeholder = 'Filter sites'; f.value = watchUI.sideFilter || '';
      f.setAttribute('aria-label', 'Filter sites by name');
      f.oninput = () => { watchUI.sideFilter = f.value; renderWatchSide(); const box = watchSideBox(), again = box && box.querySelector('.ws-filter'); if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); } };
      head.append(f);
    }
    side.append(head);
    const list = el('div', 'ws-list');
    list.setAttribute('role', 'tree');
    list.setAttribute('aria-label', `${WATCH_SIDE_TITLE[surface]} ${groupWord()}s and sites`);
    for (const g of vWatchGroups()) {
      const sites = vSiteIds(g).map(watchSite).filter(Boolean).filter((s) => !filter || watchName(s).toLowerCase().includes(filter));
      if (filter && !sites.length) continue;
      const open = filter || !closed.has(g.id);
      const on = g.id === watchUI.group;
      const gh = el('button', 'ds-row ws-group ws-key' + (on ? ' active' : ''));
      gh.type = 'button';
      gh.dataset.wsKey = `g:${g.id}`;
      gh.setAttribute('role', 'treeitem');
      gh.setAttribute('aria-expanded', String(!!open));
      const shownIds = vSiteIds(g), n = shownIds.length, live = shownIds.filter((id) => watchUI.label[id]).length;
      gh.append(el('span', 'ds-ic ws-caret', open ? '▾' : '▸'), el('span', 'ds-label', g.name), el('span', 'ds-count', live ? `${live}/${n}` : String(n)));
      gh.title = `${WATCH_GROUP_WORD} “${g.name}”: ${n} ${n === 1 ? 'site' : 'sites'}${live ? `, ${live} loaded` : ''}${g.safeToShow ? ' · safe to show while streaming' : ''}. Press the arrow to fold it; right-click for more.`;
      gh.onclick = (e) => {
        // the arrow folds; the name picks the collection (and unfolds it)
        if (e.target.classList.contains('ws-caret')) return watchSideToggle(g.id);
        if (closed.has(g.id)) { closed.delete(g.id); state.settings.watchSideClosed = [...closed]; save(); }
        watchUI.group = g.id; watchUI.adding = false;
        watchUI.sel = g.siteIds.includes(watchUI.sel) ? watchUI.sel : (g.siteIds[0] || null);
        watchRemember(); renderWatch();
      };
      gh.onkeydown = (e) => {
        if (e.key === 'ArrowRight' && !open) { e.preventDefault(); watchSideToggle(g.id); }
        else if (e.key === 'ArrowLeft' && open && !filter) { e.preventDefault(); watchSideToggle(g.id); }
      };
      gh.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, watchGroupMenu(g.id)); };
      watchDragProps(gh, 'group', g.id);
      list.append(gh);
      if (!open) continue;
      const box = el('div', 'ws-sites');
      box.setAttribute('role', 'group');
      for (const s of sites) {
        const id = s.id;
        const st = watchState(id);
        const row = el('div', `ws-site st-${st}` + (id === watchUI.sel && on ? ' active' : ''));
        const pick = el('button', 'ds-row ws-pick ws-key');
        pick.type = 'button';
        pick.dataset.wsKey = `s:${id}`;
        pick.setAttribute('role', 'treeitem');
        if (id === watchUI.sel && on) pick.setAttribute('aria-current', 'page');
        const dot = el('span', 'watch-dot'); dot.setAttribute('aria-hidden', 'true');
        const label = el('span', 'ds-label', watchName(s));
        const words = el('span', 'ws-st', WATCH_STATE_WORDS[st].replace(/ \(.*\)$/, ''));
        pick.append(dot, label);
        if (watchUI.label[id] && watchUI.audio[watchUI.label[id]]) { const au = el('span', 'ws-audio', '♪'); au.title = 'Playing sound'; au.setAttribute('aria-label', 'playing sound'); pick.append(au); }
        pick.append(words);
        pick.title = watchCoveredSite(id) ? `Private site · ${WATCH_STATE_WORDS[st]}` : `${s.name} — ${s.url} · ${WATCH_STATE_WORDS[st]}`;
        pick.onclick = () => { if (watchUI.group !== g.id) { watchUI.group = g.id; watchUI.adding = false; } watchPick(id); };
        pick.onkeydown = (e) => { if (e.key === 'Delete') { e.preventDefault(); watchRemove(id); } };
        row.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, watchSiteMenu(id)); };
        row.append(pick);
        if (watchUI.label[id]) {
          const un = el('button', 'watch-unload ws-unload', '×');
          un.type = 'button'; un.tabIndex = -1;
          un.title = `Unload “${watchName(s)}”: its page and sound stop; it wakes where it was`;
          un.setAttribute('aria-label', `Unload ${watchName(s)}`);
          un.onclick = (e) => { e.stopPropagation(); watchUnload(id); };
          row.append(un);
        }
        watchDragProps(row, 'site', id);
        box.append(row);
      }
      if (!sites.length && !filter) box.append(el('p', 'ws-none', `No sites yet: drag one here, or add one.`));
      list.append(box);
    }
    if (filter && !list.childElementCount) list.append(el('p', 'ws-none', 'No site has that name.'));
    side.append(list);
    const openTabs = tabSide();
    if (openTabs) side.append(openTabs);
    // adding
    const adds = el('div', 'ds-list');
    const addRow = (icon, text, tip, fn, disabled) => { const b = el('button', 'ds-row ds-add ws-key'); b.type = 'button'; b.dataset.wsKey = `a:${text}`; b.append(el('span', 'ds-ic', icon), el('span', 'ds-label', text)); b.title = tip; b.disabled = !!disabled; b.onclick = fn; return b; };
    const g = watchGroup(watchUI.group);
    adds.append(
      addRow('+', g && !watchGoneGroup(g) ? `Site in “${g.name}”` : 'Site', 'Add a site (https only)', () => { watchUI.adding = true; renderWatch(); }, watchSitesHere(w) >= WATCH_SITES_MAX),
      addRow('+', WATCH_GROUP_WORD, watchGroupsHere(w) >= WATCH_GROUPS_MAX ? `${watchHereName()} holds ${WATCH_GROUPS_MAX} ${groupWord()}s` : `Make a ${groupWord()} (Movies, Music, Study…)`, watchAddGroup, watchGroupsHere(w) >= WATCH_GROUPS_MAX));
    side.append(adds);
    // Watch's own tools
    const tools = el('section', 'ds-sec ws-tools');
    tools.append(el('h4', 'ds-h', 'Tabs'));
    const hiddenOpen = watchUI.open.filter((id) => id !== watchUI.sel);
    const tl = el('div', 'ds-list');
    tl.append(
      addRow('⏾', `Unload hidden tabs${hiddenOpen.length ? ` (${hiddenOpen.length})` : ''}`, 'Every loaded tab but the one showing goes to sleep: pages and sound stop, sign-ins stay', () => watchUnloadMany(hiddenOpen, 'hidden tabs'), !hiddenOpen.length),
      addRow('▣', 'Stage (T)', 'A cinema view: the tab gets the whole window (T; Esc to leave)', watchToggleStage, !(watchUI.sel && watchUI.label[watchUI.sel])));
    tools.append(tl);
    const sleep = watchSleepRow();
    const lab = el('label', 'ws-sleep');
    lab.append(el('span', null, 'Hidden tabs sleep'));
    lab.title = sleep.hint;
    const sel = el('select', 'lib-sort');
    // short words here; Settings › Privacy has the long ones
    for (const [v] of sleep.options) { const o = el('option', null, +v ? `${v} min` : 'Never'); o.value = String(v); sel.append(o); }
    sel.setAttribute('aria-label', 'Put hidden tabs to sleep after');
    sel.value = String(sleep.get());
    sel.title = sleep.hint;
    sel.onchange = () => { sleep.set(sel.value); watchIdleTimer(); };
    lab.append(sel);
    tools.append(lab);
    const clear = watchPrivacyRow();
    // the sign-ins and cookies are shared by Watch, the Lab and the Library, so clearing them is too
    const cb = el('button', 'link ws-clear', surface === 'watch' ? 'Clear browsing data…' : 'Clear browsing data (Internet, Lab, Library)…');
    cb.type = 'button'; cb.title = clear.hint;
    cb.onclick = clear.action;
    tools.append(cb);
    side.append(tools);
    if (focused) { const again = side.querySelector(`[data-ws-key="${CSS.escape(focused)}"]`); if (again) again.focus(); }
  }
  function renderWatchIfShown() { if (watchIsShown()) renderWatch(watchSurface()); }
  // Watch, Lab › Online and Library › Browser all draw with this: the surface says whose
  // collections are shown, and where the page is put.
  function renderWatch(surface = watchSurface()) {
    watchUI.surface = surface;
    if (surface === 'watch') document.title = 'Internet — Helium Workspace';
    watchListen();
    if (watchUI.testBase === undefined) {
      watchUI.testBase = null;
      if (api && api.watchTestBase) api.watchTestBase().then((b) => { watchUI.testBase = typeof b === 'string' ? b : null; }).catch(() => {});
    }
    const view = $('#view');
    let w = watchPrefs();
    // every surface keeps its own collections; the first one is made when it is first opened
    if (!watchGroupsOf(surface).length) {
      const names = { lab: 'Lab sites', library: 'Reading' };
      w.groups.push({ id: watchId(), name: names[surface] || 'Sites', siteIds: [], safeToShow: false, surface });
      watchCommit(w);
      w = watchPrefs();
    }
    const mine = watchGroupsOf(surface);
    const last = (watchUI.lastGroup || {})[surface] || (surface === 'watch' && w.last ? w.last.group : null);
    // what it opens on: the one picked now, else the last one used here, else the first
    if (!mine.some((g) => g.id === watchUI.group)) watchUI.group = (mine.some((g) => g.id === last) && last) || mine[0].id;
    // while Private is on, a collection or site on the streaming hide-list is never the one shown
    if (watchGoneGroup(watchGroup(watchUI.group))) { const vg = vWatchGroups()[0]; watchUI.group = vg ? vg.id : watchUI.group; }
    watchUI.lastGroup = { ...(watchUI.lastGroup || {}), [surface]: watchUI.group };
    const g = watchGroup(watchUI.group);
    const ids = vSiteIds(g);
    const temps = tabTemps(surface);
    if (watchUI.sel && !ids.includes(watchUI.sel) && !temps.some((t) => t.id === watchUI.sel)) watchUI.sel = null;
    if (!watchUI.sel && !watchUI.adding) watchUI.sel = (!PV.on && w.last && w.last.group === g.id && ids.includes(w.last.site) && w.last.site) || ids[0] || (temps[0] || {}).id || null;
    renderWatchGroups();
    renderWatchSide();
    if (surface !== 'watch') { const row = $('#watch-groups'); if (row) row.replaceChildren(); } // Watch's own strip is not this surface's
    const wrap = el('div', 'watch-wrap');
    if (surface !== 'watch') { const row = el('div', 'views watch-row watch-row-groups'); row.id = 'watch-groups-in-view'; renderWatchGroups(row); wrap.append(row); }
    if (!watchHas()) {
      wrap.append(el('p', 'set-hint', 'Internet is not in this build of Helium.'));
      view.replaceChildren(wrap);
      return;
    }
    // each surface has its own sites: the Lab's browser is empty until the Lab has one
    const here = watchGroupsOf(surface).flatMap((x) => x.siteIds);
    const what = { lab: 'the Lab', library: 'the Library' }[surface] || 'Internet';
    if (watchUI.adding || (!here.length && !temps.length)) {
      const intro = el('div', 'watch-empty');
      intro.append(...[el('h2', null, here.length ? (watchGoneGroup(g) ? 'Add a site' : `Add a site to “${g.name}”`) : (surface === 'watch' ? 'Internet' : `Websites in ${what}`)),
        el('p', 'set-hint', surface === 'watch'
          ? 'Add the sites you use (YouTube, Twitch, a lecture player, anything with an https address). Each opens inside Helium in its own tab, with its own sign-ins. Nothing is preset. This section needs internet; the rest of Helium does not.'
          : `Add the sites you use in ${what} (anything with an https address). Each opens inside Helium in its own tab and keeps its own sign-in, so you stay signed in between visits. Nothing is preset, and nothing is contacted until you open it. This needs internet; the rest of Helium does not.`),
        surface === 'watch' ? el('p', 'set-hint', 'Sites that use DRM (Netflix, Disney+, Prime Video and similar) may refuse to play here. That is their choice; Helium does not work around it.') : null,
        watchAddDialog(), here.length ? null : tabStart()].filter(Boolean));
      const presets = WATCH_PRESETS[surface];
      if (presets && !watchGoneGroup(g)) {
        const box = el('div', 'watch-presets');
        box.append(el('h3', 'lab-h', 'Or start with one of these'));
        for (const [heading, list] of presets) {
          const row = el('div', 'watch-preset-row');
          row.setAttribute('role', 'group');
          row.setAttribute('aria-label', heading);
          for (const [name, url, tip] of list) {
            const have = watchUrlHere(w, url);
            const b = el('button', 'btn ghost', have ? `${name} ✓` : name);
            b.type = 'button'; b.disabled = have; b.title = have ? `${name} is already in ${watchHereName().replace(/^The /, 'the ')}` : `${tip} — ${url}`;
            b.dataset.preset = url;
            b.onclick = () => watchAddPreset(name, url);
            row.append(b);
          }
          box.append(el('h4', 'watch-preset-h', heading), row);
        }
        box.append(el('p', 'set-hint', 'Each opens in its own tab here and keeps its own sign-in. Helium does not read these sites; it shows them.'));
        intro.append(box);
      }
      if (here.length || temps.length) wrap.append(renderWatchTabs());
      wrap.append(intro);
      view.replaceChildren(wrap);
      watchLeave();
      return;
    }
    const tabs = renderWatchTabs();
    if (!watchUI.sel) {
      // a collection with no sites yet
      const msg = el('div', 'watch-empty');
      msg.append(el('p', 'set-hint', watchGoneGroup(g) || (PV.on && g.siteIds.length) ? 'Nothing to show here while Private is on.' : `“${g.name}” has no sites yet. Add one with + Site, or drag a site onto this ${groupWord()}.`));
      wrap.append(tabs, msg);
      view.replaceChildren(wrap);
      watchLeave();
      return;
    }
    const site = watchSite(watchUI.sel);
    const bar = el('div', 'watch-bar');
    const stage = el('button', 'btn ghost wg-mini', 'Stage (T)');
    stage.id = 'watch-stage-btn'; stage.type = 'button'; stage.title = 'A cinema view: the app hides and the tab gets the whole window (T; Esc to leave)';
    stage.onclick = watchToggleStage;
    const unload = el('button', 'btn ghost wg-mini', 'Unload');
    unload.type = 'button'; unload.title = 'Put this tab to sleep: its page and sound stop, the tab stays and wakes where it was. Its sign-in stays.';
    unload.onclick = () => watchUnload(site.id);
    const gx = el('button', 'btn ghost wg-mini', 'Open in Opera GX');
    gx.type = 'button'; gx.title = 'Open the page this tab is on in Opera GX (Opera GX itself cannot be put inside another program)';
    gx.onclick = async () => {
      const label = watchUI.label[site.id];
      if (!label) return toast('Open the tab first.');
      try { await api.watchOpenInOperaGx(label); } catch (e) { toast(String(e && e.message || e)); }
    };
    const covered = watchCoveredSite(site.id);
    bar.append(tabBar(site, covered), el('span', 'watch-net', 'Needs internet'), stage, gx, unload);
    const box = el('div', 'watch-stage');
    box.setAttribute('aria-label', covered ? 'A private site, covered for streaming' : `${site.name}, a web page in Helium`);
    box.tabIndex = -1;
    const msg = el('div', 'watch-msg');
    const asleep = watchState(site.id) === 'sleeping' && watchUI.rested === site.id;
    if (!site.url && !covered) {
      msg.append(el('p', null, 'Type an address above, or words to search for.'));
    } else if (covered) {
      // not drawn over: the tab is not shown at all while Private is on (and is muted if loaded)
      msg.append(el('p', null, 'This site is covered while Private is on.'));
      const show = el('button', 'btn ghost', 'Show it while streaming…'); show.type = 'button';
      show.onclick = () => watchSetPrivate(site.id, false);
      msg.append(show);
    } else if (watchUI.error) {
      msg.append(el('p', null, watchUI.error));
      const again = el('button', 'btn', 'Try again'); again.type = 'button';
      again.onclick = () => { watchUI.error = ''; renderWatch(); };
      msg.append(again);
    } else if (asleep) {
      msg.append(el('p', null, `${watchName(site)} is asleep.`));
      const wake = el('button', 'btn', 'Wake'); wake.type = 'button';
      wake.onclick = () => watchPick(site.id);
      msg.append(wake);
    } else msg.append(el('p', 'set-hint', navigator.onLine === false ? 'You are offline: this page needs internet.' : `Opening ${watchName(site)}…`));
    box.append(msg);
    box.ondblclick = watchToggleStage;
    wrap.append(tabs, bar, box);
    view.replaceChildren(wrap);
    renderWatchStageBar();
    tabPaintBar();
    if (!watchUI.timer) watchUI.timer = setInterval(watchSync, WATCH_SYNC_MS);
    if (!watchUI.resize && typeof ResizeObserver === 'function') { watchUI.resize = new ResizeObserver(() => watchSync()); }
    if (watchUI.resize) { watchUI.resize.disconnect(); watchUI.resize.observe(box); }
    // picking a sleeping tab wakes it; the asleep box only shows for the one you unloaded
    if (covered || !site.url) { for (const id of watchUI.open) watchHidden(id); return; }
    if (!watchUI.error && !asleep) watchShowSoon(site.id);
    else if (asleep) for (const id of watchUI.open) watchHidden(id);
  }

  // T toggles and Esc leaves Stage mode while the app page itself has the keyboard; Ctrl+Tab
  // cycles sites (inside a site, the page script sends the same keys)
  document.addEventListener('keydown', (e) => {
    if (!watchIsShown() || e.defaultPrevented) return;
    const t = e.target;
    const typing = isTyping(t);
    if (e.key === 'Tab' && e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); watchCycle(e.shiftKey ? -1 : 1); return; }
    if (e.key === 'Escape' && watchUI.stage) { e.preventDefault(); e.stopImmediatePropagation(); watchStage(false); }
    else if ((e.key === 't' || e.key === 'T') && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && watchUI.sel && watchUI.label[watchUI.sel]) { e.preventDefault(); watchToggleStage(); }
  }, true);
  // a minimised (or hidden) window: the tab showing is hidden and its media paused
  document.addEventListener('visibilitychange', () => {
    if (!watchIsShown()) return;
    if (document.hidden && watchUI.sel && watchUI.label[watchUI.sel] && api.watchPause) api.watchPause(watchUI.label[watchUI.sel]).catch(() => {});
    watchUI.last = ''; watchSync();
  });

  // Settings › Privacy: how much Watch keeps, and clearing it
  const fmtBytes = (n) => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} bytes`;
  function watchPrivacyRow() {
    if (watchUI.profileBytes == null && api && api.watchProfileSize) {
      watchUI.profileBytes = -1; // asked; Settings redraws when the answer comes
      api.watchProfileSize().then((n) => { watchUI.profileBytes = n; if (state.mode === 'settings') render(); }).catch(() => { watchUI.profileBytes = 0; });
    }
    const n = watchUI.profileBytes;
    const held = n > 0 ? ` Holds ${fmtBytes(n)} now.` : n === 0 ? ' Nothing is kept now.' : '';
    return { label: 'Internet browsing data', hint: `Cookies, sign-ins and site storage from Internet, Lab and Library tabs, in their own folder, not in your Helium data (and not encrypted by the workspace lock).${held}`,
      button: 'Clear browsing data', action: () => askConfirm('Clear the browsing data? Every tab closes and you are signed out of every site. Your list of sites stays.', 'Clear', async () => {
        try {
          const freed = await api.watchClearData();
          for (const id of watchUI.open) { const s = watchSite(id); watchUI.sleep[id] = s ? s.url : ''; }
          watchUI.open = []; watchUI.label = {}; watchUI.hiddenSince = {}; watchUI.suspended.clear(); watchUI.audio = {}; watchUI.profileBytes = 0;
          tabUI.temps = []; tabUI.at = {}; tabUI.blocked = {}; // the open tabs are browsing too
          watchIdleTimer();
          toast(freed ? `Cleared ${fmtBytes(freed)} of browsing data.` : 'There was no browsing data to clear.');
        } catch (e) { toast(String(e && e.message || e)); watchUI.profileBytes = null; }
        render();
      }) };
  }
  // Settings › Watch: when hidden tabs go to sleep
  function watchSleepRow() {
    return { label: 'Internet: put hidden tabs to sleep', hint: 'A tab hidden this long is unloaded (its page and sound stop; it wakes where it was when you pick it). Never the tab showing, never in Stage mode, never one playing sound. Windows also pauses hidden tabs after 30 seconds.',
      options: WATCH_SLEEP_CHOICES.map((m) => [m, m ? `After ${m} minutes` : 'Never']), get: () => watchPrefs().sleepAfter,
      set: (v) => { const w2 = watchPrefs(); w2.sleepAfter = WATCH_SLEEP_CHOICES.includes(+v) ? +v : WATCH_SLEEP_DEFAULT; watchCommit(w2); } };
  }

  window.heliumDiagnostics.watch = () => ({
    sites: watchPrefs().sites.map((s) => ({ ...s })), groups: watchPrefs().groups.map((g) => ({ ...g, siteIds: [...g.siteIds] })), cap: watchPrefs().cap, sleepAfter: watchPrefs().sleepAfter,
    sel: watchUI.sel, group: watchUI.group, open: [...watchUI.open], sleeping: { ...watchUI.sleep }, labels: { ...watchUI.label },
    states: Object.fromEntries(watchPrefs().sites.map((s) => [s.id, watchState(s.id)])), hiddenSince: { ...watchUI.hiddenSince }, audio: { ...watchUI.audio },
    suspended: [...watchUI.suspended], idleTimer: !!watchUI.idle, stage: watchUI.stage, error: watchUI.error, last: watchUI.last, rect: watchRect(),
  });
  window.heliumDiagnostics.cleanWatch = (w) => cleanWatch(JSON.parse(JSON.stringify(w)));
  // the tests run the idle check with a clock of their own (time passing without waiting for it)
  window.heliumDiagnostics.watchIdle = (offsetMs) => watchIdleCheck(Date.now() + offsetMs);
  // the tests drive these directly (the same functions the buttons and menus call)
  window.heliumDiagnostics.watchUnloadNow = (id) => watchUnload(id, true);
  window.heliumDiagnostics.watchPickNow = (id) => watchPick(id);
  window.heliumDiagnostics.watchAudio = (label, on) => { watchUI.audio[label] = !!on; };
  // after a test closed webviews behind the page's back: forget every tab's state
  window.heliumDiagnostics.watchForget = () => { tabUI.temps = []; tabUI.at = {}; tabUI.blocked = {}; watchUI.label = {}; watchUI.open = []; watchUI.sleep = {}; watchUI.hiddenSince = {}; watchUI.suspended.clear(); watchUI.audio = {}; watchIdleTimer(); };
