  // ---------- the browser bar (3.3.1): address, back, forward, reload, new tabs, pop-ups ----------
  // Shared by Internet, Lab › Online and Library › Browser. The bar only asks: the tab itself is a
  // native view (watch.rs) that this page cannot read. What it knows of a tab (address, title,
  // loading) comes from Rust as `watch-page` events.
  //
  // Two kinds of tab: a saved site (settings.watch.sites) and an open tab. An open tab is one you
  // made with + or from a link; it lives in memory only, so nothing you browse is written down.
  const TAB_MAX = 10; // open tabs per surface; one more closes the one opened first
  const TAB_POPUP_GAP_MS = 1500; // where pop-ups are allowed, at most one new tab this often
  const TAB_POPUP_HOSTS_MAX = 100; // sites that may open pop-ups
  const TAB_BLOCKED_KEEP = 8; // blocked addresses kept per tab, for "Open"
  const tabUI = { temps: [], at: {}, blocked: {}, lastPopup: 0 };

  const tabTemp = (id) => tabUI.temps.find((t) => t.id === id) || null;
  const tabTemps = (surface = watchSurface()) => tabUI.temps.filter((t) => t.surface === surface);
  // where the tab is now: what it last told us, else the address it wakes at, else its own
  const tabUrl = (id) => (tabUI.at[id] || {}).url || watchUI.sleep[id] || (watchSite(id) || {}).url || '';
  const tabHost = (id) => { try { return new URL(tabUrl(id)).hostname.replace(/^www\./, ''); } catch { return ''; } };
  // a page that is a file the Library keeps, by its address
  const tabPdf = (url) => { try { const p = new URL(url).pathname; return /\.pdf$/i.test(p) || /\/pdf(\/|$)/i.test(p); } catch { return false; } };

  // An address, or words to search for, as a web address. null when it is neither.
  function tabAddress(text) {
    const t = String(text || '').trim();
    if (!t) return null;
    const looks = /^https?:\/\//i.test(t) || (!/\s/.test(t) && /^[^/?#]+\.[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i.test(t));
    if (looks || (watchUI.testBase && t.startsWith(watchUI.testBase))) { const u = watchUrl(t.replace(/^http:\/\/(?!127\.0\.0\.1)/i, 'https://')); if (u) return u; }
    if (/^[a-z][a-z0-9+.-]*:\S/i.test(t) && !/\s/.test(t) && !/^[^:]+:\d/.test(t)) return null; // file:, javascript: and the like
    const scope = searchScopes()[0];
    return scope ? scope.url(t.slice(0, 500)) : gq(t.slice(0, 500));
  }

  // Opens a tab on a surface and shows it. `url` empty: a new tab with only the address bar.
  function tabNew(url, opts = {}) {
    const surface = opts.surface || watchSurface();
    const mine = tabTemps(surface);
    if (mine.length >= TAB_MAX) { const old = mine.find((t) => t.id !== watchUI.sel) || mine[0]; tabDrop(old.id); }
    const t = { id: watchId(), name: opts.name || 'New tab', url: url || '', surface, temp: true, added: '' };
    tabUI.temps.push(t);
    if (opts.behind) { renderWatchTabsIfShown(); return t; }
    watchUI.adding = false;
    watchUI.rested = null;
    watchUI.error = '';
    watchUI.sel = t.id;
    if (watchIsShown()) renderWatch(surface);
    if (!url) setTimeout(() => { const a = $('#tab-address'); if (a) a.focus(); }, 0);
    return t;
  }
  function tabDrop(id) {
    const label = watchUI.label[id];
    if (label) api.watchClose(label).catch(() => {});
    delete watchUI.label[id]; delete watchUI.sleep[id]; delete watchUI.hiddenSince[id]; delete tabUI.at[id]; delete tabUI.blocked[id];
    if (label) delete watchUI.audio[label];
    watchUI.open = watchUI.open.filter((x) => x !== id);
    watchUI.suspended.delete(id);
    tabUI.temps = tabUI.temps.filter((t) => t.id !== id);
    watchIdleTimer();
  }
  function tabClose(id) {
    const list = tabRow();
    const i = list.indexOf(id);
    tabDrop(id);
    if (watchUI.sel === id) { watchUI.sel = list[i + 1] || list[i - 1] || null; watchUI.last = ''; }
    renderWatchIfShown();
  }
  // the ids along the tab row: the collection's sites, then the open tabs
  const tabRow = () => [...vSiteIds(watchGroup(watchUI.group)), ...tabTemps().map((t) => t.id)];

  // An open tab kept as a site in the collection showing
  function tabKeep(id) {
    const t = tabTemp(id);
    const url = watchUrl(tabUrl(id));
    if (!t || !url) return toast('Open a page in this tab first.');
    const w = watchPrefs();
    if (watchSitesHere(w) >= WATCH_SITES_MAX) return toast(`${watchHereName()} holds ${WATCH_SITES_MAX} sites. Remove one first.`);
    if (watchUrlHere(w, url)) return toast('That address is already one of your sites.');
    const g = w.groups.find((x) => x.id === watchUI.group) || w.groups.find((x) => x.surface === watchSurface());
    // the same id, so the page that is open stays open as it is
    w.sites.push({ id, name: t.name.slice(0, 40), url, added: new Date().toISOString() });
    g.siteIds.push(id);
    tabUI.temps = tabUI.temps.filter((x) => x.id !== id);
    watchCommit(w);
    toast(`Saved “${t.name}” in “${g.name}”.`);
    renderWatchIfShown();
  }

  // Goes to an address (or searches) in the tab showing
  async function tabGo(text) {
    const id = watchUI.sel;
    const url = tabAddress(text);
    if (!url) return toast(String(text || '').trim() ? 'That address cannot be opened here. Web pages start with https://' : 'Type an address or words to search for.');
    if (!id) return void tabNew(url);
    const t = tabTemp(id);
    const label = watchUI.label[id];
    if (t && !t.url) { t.url = url; watchUI.error = ''; return renderWatchIfShown(); }
    if (!label) { watchUI.sleep[id] = url; watchUI.rested = null; watchUI.error = ''; return renderWatchIfShown(); }
    try { await api.watchGo(label, url); tabUI.at[id] = { ...(tabUI.at[id] || {}), url, loading: true }; tabPaintBar(); }
    catch (e) { toast(String(e && e.message || e)); }
  }
  function tabStep(what) {
    const label = watchUI.label[watchUI.sel];
    if (!label) return toast('Open the tab first.');
    api.watchStep(label, what).catch((e) => toast(String(e && e.message || e)));
  }

  // ----- pop-ups -----
  const tabPopupHosts = () => (Array.isArray(state.settings.popupSites) ? state.settings.popupSites : []).filter((h) => typeof h === 'string' && /^[a-z0-9.-]{1,120}$/.test(h)).slice(0, TAB_POPUP_HOSTS_MAX);
  function tabPopupsAllowed(host, on) {
    const had = tabPopupHosts().filter((h) => h !== host);
    state.settings.popupSites = on && host ? [...had, host].slice(-TAB_POPUP_HOSTS_MAX) : had;
    save();
  }
  function tabPopup({ label, url, link }) {
    const id = watchIdFor(label);
    const safe = watchUrl(url);
    if (!id || !safe) return;
    const t = tabTemp(id), g = watchGroupOf(id);
    const surface = t ? t.surface : (g ? g.surface : watchSurface());
    const shown = watchIsShown() && watchUI.sel === id;
    if (link) return void tabNew(safe, { surface, behind: !shown });
    if (tabPopupHosts().includes(tabHost(id))) {
      const now = Date.now();
      if (now - tabUI.lastPopup < TAB_POPUP_GAP_MS) return;
      tabUI.lastPopup = now;
      return void tabNew(safe, { surface, behind: true });
    }
    // blocked: the page stays where it is, and the bar says so
    const list = (tabUI.blocked[id] || []).filter((u) => u !== safe);
    list.push(safe);
    tabUI.blocked[id] = list.slice(-TAB_BLOCKED_KEEP);
    if (shown) tabPaintBar();
  }
  function tabPopupMenu(e, id) {
    const host = tabHost(id);
    const on = tabPopupHosts().includes(host);
    const list = tabUI.blocked[id] || [];
    const r = e.currentTarget.getBoundingClientRect();
    const short = (u) => { try { const x = new URL(u); return (x.hostname.replace(/^www\./, '') + x.pathname).slice(0, 60); } catch { return u.slice(0, 60); } };
    showMenu(r.left, r.bottom + 4, [
      { label: `${on ? '  ' : '✓'} Block pop-ups on ${host || 'this site'}`, fn: () => { tabPopupsAllowed(host, false); tabPaintBar(); } },
      { label: `${on ? '✓' : '  '} Open them in new tabs`, disabled: !host, fn: () => { tabPopupsAllowed(host, true); delete tabUI.blocked[id]; tabPaintBar(); } },
      list.length && null,
      ...[...list].reverse().map((u) => ({ label: `Open ${short(u)}`, fn: () => { tabUI.blocked[id] = list.filter((x) => x !== u); tabNew(u); } })),
    ]);
  }

  // ----- the bar -----
  const TAB_ICONS = {
    back: 'M15 5l-7 7 7 7', forward: 'M9 5l7 7-7 7', reload: 'M20 12a8 8 0 1 1-2.6-5.9M20 4v4.5h-4.5',
    star: 'M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z', down: 'M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14', book: 'M6 4h9l4 4v12H6zM15 4v4h4M12 11v6m0 0l-2.5-2.5M12 17l2.5-2.5',
  };
  function tabIcon(name) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', TAB_ICONS[name]);
    s.append(p);
    return s;
  }
  function tabBar(site, covered) {
    const bar = el('div', 'tab-bar');
    bar.id = 'tab-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Browser');
    const btn = (icon, id, tip, fn) => { const b = el('button', 'tab-btn'); b.type = 'button'; b.id = id; b.title = tip; b.setAttribute('aria-label', tip); b.append(tabIcon(icon)); b.onclick = fn; return b; };
    const form = el('form', 'tab-form');
    const input = el('input', 'tab-address');
    input.id = 'tab-address'; input.type = 'text'; input.maxLength = 2000; input.spellcheck = false; input.autocomplete = 'off';
    input.placeholder = covered ? 'Private site (covered while Private is on)' : 'Search or type an address';
    input.setAttribute('aria-label', 'Address, or words to search for');
    input.disabled = covered;
    input.onfocus = () => input.select();
    input.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); input.value = tabUrl(site.id); input.blur(); } };
    form.onsubmit = (e) => { e.preventDefault(); const v = input.value; input.blur(); tabGo(v); };
    form.append(input);
    const pop = el('button', 'btn ghost wg-mini tab-pop'); pop.type = 'button'; pop.id = 'tab-popups';
    pop.onclick = (e) => tabPopupMenu(e, site.id);
    const pdf = btn('book', 'tab-pdf', 'Save this PDF into your Library', () => tabSavePdf(site.id));
    const keep = btn('star', 'tab-keep', 'Keep this page as one of your sites', () => tabKeep(site.id));
    const dl = btn('down', 'tab-downloads', 'Downloads', () => dlOpen());
    bar.append(btn('back', 'tab-back', 'Back', () => tabStep('back')), btn('forward', 'tab-forward', 'Forward', () => tabStep('forward')),
      btn('reload', 'tab-reload', 'Reload', () => tabStep('reload')), form, pop, pdf, keep, dl);
    return bar;
  }
  // the parts of the bar that change while a page loads, painted in place so typing is not disturbed
  function tabPaintBar() {
    const bar = $('#tab-bar'), id = watchUI.sel;
    if (!bar || !id) return;
    const covered = watchCoveredSite(id);
    const at = tabUI.at[id] || {}, url = covered ? '' : tabUrl(id);
    const input = $('#tab-address');
    if (input && document.activeElement !== input && input.value !== url) input.value = url;
    bar.classList.toggle('loading', !!at.loading && !covered);
    const n = (tabUI.blocked[id] || []).length;
    const allowed = tabPopupHosts().includes(tabHost(id));
    const pop = $('#tab-popups');
    pop.textContent = covered ? 'Pop-ups' : n ? `${n} pop-up${n === 1 ? '' : 's'} blocked` : allowed ? 'Pop-ups: in tabs' : 'Pop-ups: blocked';
    pop.classList.toggle('on', n > 0 && !covered);
    pop.disabled = covered || !tabHost(id);
    pop.title = 'Choose what happens when this site opens a pop-up';
    $('#tab-pdf').hidden = covered || !tabPdf(url);
    $('#tab-keep').hidden = !tabTemp(id) || covered;
    for (const b of ['#tab-back', '#tab-forward', '#tab-reload']) $(b).disabled = !watchUI.label[id];
    dlBadge();
  }
  function tabPageNews({ label, url, title, loading }) {
    const id = watchIdFor(label);
    if (!id) return;
    const at = tabUI.at[id] || (tabUI.at[id] = {});
    const moved = typeof url === 'string' && url && at.url && new URL(url).origin !== originOf(at.url);
    if (typeof url === 'string' && watchUrl(url)) at.url = url;
    if (typeof loading === 'boolean') at.loading = loading;
    if (loading && moved) delete tabUI.blocked[id]; // another site: its own pop-ups from here on
    const t = tabTemp(id);
    if (t && typeof title === 'string' && title.trim()) { t.name = title.trim().slice(0, 40); if (t.name !== at.name) { at.name = t.name; renderWatchTabsIfShown(); } }
    if (id === watchUI.sel) tabPaintBar();
  }
  const originOf = (u) => { try { return new URL(u).origin; } catch { return ''; } };
  function tabSavePdf(id) {
    const url = tabUrl(id);
    const name = (tabTemp(id) || {}).name || decodeURIComponent((url.split('/').pop() || 'Paper').replace(/\.pdf.*$/i, '')).replace(/[-_]+/g, ' ');
    dlStart({ url, ext: 'pdf', title: name, shelf: 'Journals & papers', page: url });
  }

  // Shows a web page inside Helium: "View in Library", a web search with "Show results here".
  // `surface`: where it belongs ('library' or 'watch').
  function browseHere(url, surface = 'watch', name) {
    const u = watchUrl(String(url || '').replace(/^http:\/\/(?!127\.0\.0\.1)/i, 'https://'));
    if (!u) return toast('That page cannot be shown here.');
    if (!watchHas()) return api ? api.openExternal(u).catch(() => toast('Could not open the page.')) : toast('This needs the desktop app.');
    // a tab already on that address is shown again rather than opened twice
    const had = tabTemps(surface).find((t) => t.url === u || tabUrl(t.id) === u);
    watchUI.surface = surface;
    if (!had) tabNew(u, { surface, name: name ? String(name).slice(0, 40) : new URL(u).hostname.replace(/^www\./, ''), behind: true });
    watchUI.sel = had ? had.id : tabUI.temps[tabUI.temps.length - 1].id;
    watchUI.adding = false; watchUI.rested = null; watchUI.error = '';
    if (surface === 'library') { libUI.tab = 'browser'; libUI.open = null; }
    if (state.mode === surface) render({ resetScroll: true }); else setMode(surface);
  }
  // on a surface with no sites yet: one box to go anywhere, so a site need not be added first
  function tabStart() {
    const form = el('form', 'tab-start');
    const input = el('input', 'plain-input');
    input.id = 'tab-start'; input.type = 'text'; input.maxLength = 2000; input.spellcheck = false; input.autocomplete = 'off';
    input.placeholder = 'Or just search, or type an address';
    input.setAttribute('aria-label', 'Search, or type an address');
    const go = el('button', 'btn', 'Go'); go.type = 'submit';
    form.append(input, go);
    form.onsubmit = (e) => {
      e.preventDefault();
      const url = tabAddress(input.value);
      if (!url) return toast('Type an address or words to search for.');
      tabNew(url);
    };
    return form;
  }
  // the open tabs in the side panel, under the collections
  function tabSide() {
    const temps = tabTemps();
    if (!temps.length) return null;
    const box = el('section', 'ds-sec');
    box.id = 'tab-side';
    box.append(el('h4', 'ds-h', 'Open tabs'));
    for (const t of temps) {
      const st = watchState(t.id);
      const row = el('div', `ws-site st-${st}` + (t.id === watchUI.sel ? ' active' : ''));
      const pick = el('button', 'ds-row ws-pick ws-key');
      pick.type = 'button'; pick.dataset.wsKey = `s:${t.id}`;
      const dot = el('span', 'watch-dot'); dot.setAttribute('aria-hidden', 'true');
      pick.append(dot, el('span', 'ds-label', watchName(t)), el('span', 'ws-st', WATCH_STATE_WORDS[st].replace(/ \(.*\)$/, '')));
      pick.onclick = () => watchPick(t.id);
      pick.onkeydown = (e) => { if (e.key === 'Delete') { e.preventDefault(); tabClose(t.id); } };
      row.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, watchSiteMenu(t.id)); };
      const x = el('button', 'watch-unload ws-unload', '×');
      x.type = 'button'; x.tabIndex = -1; x.title = 'Close tab'; x.setAttribute('aria-label', `Close ${watchName(t)}`);
      x.onclick = (e) => { e.stopPropagation(); tabClose(t.id); };
      row.append(pick, x);
      box.append(row);
    }
    return box;
  }
  window.heliumDiagnostics.tabs = () => ({ temps: tabUI.temps.map((t) => ({ ...t })), at: JSON.parse(JSON.stringify(tabUI.at)), blocked: JSON.parse(JSON.stringify(tabUI.blocked)), popupSites: tabPopupHosts() });
  window.heliumDiagnostics.tabAddress = (t) => tabAddress(t);
  window.heliumDiagnostics.browseHere = (u, s) => browseHere(u, s);
