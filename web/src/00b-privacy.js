  // ---------- Stream privacy (2.9, decision 031): censor, never blur ----------
  // While Private is on, censored things are not drawn at all: in their place goes PV_BAR, a
  // fixed run of solid blocks (so the length of what is hidden does not show), and in the DOM
  // el() turns it into an empty .pv-mask element whose accessible name is "hidden for streaming".
  // Every render path asks these helpers each time it draws, so anything drawn after the switch
  // turns on is censored from its first frame (fail closed). Rust keeps the switch
  // (privacy.json), masks OS notifications again on its side, and hides native windows.
  //
  // What each kind covers:
  //   secret    passwords, recovery keys, tokens, app passwords: always while on
  //   personal  my name in the greeting, email addresses, file paths, the weather place, Gmail
  //   sensitive an item marked Sensitive, and locked notes: always while on
  //   title     every title of events, tasks, notes, cards and files: only at the Strict level
  const PV_BAR = '\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588'; // ████████, always 8 long
  const PV_SPOKEN = 'hidden for streaming';
  const PV_TITLE = 'Helium Workspace'; // the window title while on
  const PV_GENERIC = 'Notification';
  const PV_HELD_MAX = 50; // in-app alert cards kept while on and holding; the oldest goes first
  const PV = { on: false, level: 'standard', notices: 'generic', hotkey: 'Ctrl+Shift+H', hideFromCapture: false, held: [] };
  const pvHides = (kind) => PV.on && (kind !== 'title' || PV.level === 'strict');
  // a string, censored when its kind is hidden now
  function pvText(text, kind = 'personal') { return pvHides(kind) ? PV_BAR : text; }
  // an item's own text: censored when Private is on and the item is Sensitive or locked, or at
  // Strict for its title. `part` is 'title' or 'body'.
  const pvItemHidden = (it, part = 'title') => PV.on && !!it && (it.sensitive === true || it.locked === true || boxHas(it.id) || (part === 'title' && PV.level === 'strict'));
  function pvItem(it, text, part = 'title') { return pvItemHidden(it, part) ? PV_BAR : text; }
  // an attribute (title=, aria-label=, placeholder): the words, not the blocks
  const pvAttr = (text, kind = 'personal') => (pvHides(kind) ? PV_SPOKEN : text);
  // a censor bar as an element
  function pvMask() {
    const m = document.createElement('span');
    m.className = 'pv-mask';
    m.setAttribute('role', 'img');
    m.setAttribute('aria-label', PV_SPOKEN);
    return m;
  }
  // el() hands its text here: plain text as before, or text with censor bars as elements
  function pvFill(node, text) {
    const s = String(text);
    if (!s.includes(PV_BAR)) { node.textContent = s; return; }
    node.replaceChildren();
    s.split(PV_BAR).forEach((part, i) => {
      if (i) node.append(pvMask());
      if (part) node.append(document.createTextNode(part));
    });
  }
  // rich text (a note, a document) that is hidden: one bar, no markup of the original
  function pvHtml(node) { node.replaceChildren(pvMask()); node.classList.add('pv-masked'); }

  // the window title can never carry a title while on, whoever sets it
  (() => {
    const d = Object.getOwnPropertyDescriptor(Document.prototype, 'title');
    if (!d || !d.set) return;
    let wanted = d.get.call(document);
    Object.defineProperty(document, 'title', {
      configurable: true,
      get: () => d.get.call(document),
      set: (v) => { wanted = String(v); d.set.call(document, PV.on ? PV_TITLE : wanted); },
    });
    PV.retitle = () => d.set.call(document, PV.on ? PV_TITLE : wanted);
  })();

  // ----- secret fields: one registry (a Node test fails on a password field made elsewhere) -----
  const PV_SECRETS = new Set(); // the kinds of secret field there are, for Settings and the tests
  // kind: 'password', 'recovery', 'token', 'app-password', 'pdf-password', 'share-password'
  function secretInput(kind, placeholder, cls = 'input') {
    PV_SECRETS.add(kind);
    const i = el('input', cls);
    // a recovery key is typed as text when nobody is watching; as dots while Private is on
    i.type = kind === 'recovery' && !PV.on ? 'text' : 'password';
    i.placeholder = placeholder;
    i.setAttribute('aria-label', placeholder);
    i.autocomplete = 'off';
    i.spellcheck = false;
    i.dataset.secret = kind;
    return i;
  }

  // ----- notifications: alert cards say only "Notification", or wait for Private to go off -----
  // A card's builder calls pvAlert(rebuild) first: true means "do not show it now".
  function pvAlert(rebuild) {
    if (!PV.on || PV.notices !== 'hold') return false;
    PV.held.push(rebuild);
    while (PV.held.length > PV_HELD_MAX) PV.held.shift();
    return true;
  }
  // the words on a card while on (its buttons stay)
  const pvCardText = (text) => (PV.on ? '' : text);
  const pvCardKind = (text) => (PV.on ? PV_GENERIC : text);

  // events, tasks and cards: Sensitive themselves, or a card on a Sensitive board
  function pvEvHidden(ev, part = 'title') {
    if (!PV.on || !ev) return false;
    if (pvItemHidden(ev, part)) return true;
    const b = ev.board ? findBoard(ev.board) : null;
    return !!(b && b.sensitive === true);
  }
  const evT = (ev, fallback = '') => (pvEvHidden(ev) ? PV_BAR : ((ev && ev.roadmap ? '◆ ' : '') + ((ev && ev.title) || fallback))); // ◆: a project milestone
  // a board's own name: hidden when the board is Sensitive (or at Strict)
  const boardName = (b) => (PV.on && b && (b.sensitive === true || PV.level === 'strict') ? PV_BAR : (b ? b.name : ''));

  // the "Sensitive" switch on a right-click menu: one or more items. Unmarking while Private is
  // on asks first, because it shows them at once.
  function pvSensitiveRow(items, redraw) {
    const list = (items || []).filter(Boolean);
    if (!list.length) return false;
    const all = list.every((x) => x.sensitive === true);
    const apply = () => { list.forEach((x) => { if (all) delete x.sensitive; else x.sensitive = true; }); save(); redraw(); };
    return { label: all ? 'Not sensitive' : 'Mark Sensitive (hidden while Private is on)', fn: () => (all && PV.on ? askConfirm('Show this while Private is on? If you are live, everyone watching will see it.', 'Show it', apply) : apply()) };
  }

  // ----- the hide-list (2.9.0-alpha.5): things not drawn at all while Private is on -----
  // A container or an item on it (by id), a Library shelf (by name), or anything whose title,
  // name or tag has a word from the word list at the start of a word ("bank" hides "Banking",
  // not "embankment"). Kept in settings.streamHide in the data file, which the workspace lock
  // seals; never in privacy.json (the words themselves give things away). Only render code asks;
  // saving, reminders and search indexing see everything, so nothing is lost or skipped.
  // the list applies while Private is on, and always inside pvAlways() (what an assistant may be given)
  let pvForce = 0;
  const pvHideActive = () => PV.on || pvForce > 0;
  function pvAlways(fn) { pvForce++; try { return fn(); } finally { pvForce--; } }
  const PV_HIDE_IDS_MAX = 2000;
  const PV_HIDE_WORDS_MAX = 50;
  const PV_HIDE_WORD_LEN = 40;
  const PV_HIDE_SHELVES_MAX = 100;
  function pvHideList() {
    const h = state.settings.streamHide;
    if (!h || typeof h !== 'object') return (state.settings.streamHide = { ids: [], shelves: [], words: [] });
    for (const k of ['ids', 'shelves', 'words']) if (!Array.isArray(h[k])) h[k] = [];
    return h;
  }
  // what the list says, cleaned: strings only, no repeats, within the limits
  function pvHideClean(h) {
    const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
    const uniq = (a, n, len) => [...new Set((Array.isArray(a) ? a : []).map((v) => str(v, len)).filter(Boolean))].slice(0, n);
    return { ids: uniq(h && h.ids, PV_HIDE_IDS_MAX, 80), shelves: uniq(h && h.shelves, PV_HIDE_SHELVES_MAX, 80), words: uniq(h && h.words && h.words.map((w) => (typeof w === 'string' ? w.toLowerCase() : w)), PV_HIDE_WORDS_MAX, PV_HIDE_WORD_LEN) };
  }
  // a compiled view of the list, rebuilt when the list changes
  let pvHideMemo = { key: '', ids: new Set(), shelves: new Set(), re: null };
  function pvHideNow() {
    const h = pvHideList();
    const key = `${h.ids.length}|${h.shelves.length}|${h.words.join('\u0001')}|${h.ids.slice(-3).join()}|${h.shelves.join('\u0001')}|${pvHideVer}`;
    if (pvHideMemo.key === key) return pvHideMemo;
    const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const words = h.words.filter(Boolean);
    pvHideMemo = { key, ids: new Set(h.ids), shelves: new Set(h.shelves), re: words.length ? new RegExp(`(^|[^\\p{L}\\p{N}])(${words.map(esc).join('|')})`, 'iu') : null };
    return pvHideMemo;
  }
  let pvHideVer = 0; // bumped on every change to the list
  // does a word rule hit any of these texts?
  const pvWordHit = (...texts) => { const m = pvHideNow(); return !!m.re && texts.some((t) => typeof t === 'string' && t && m.re.test(t)); };
  // the general test: an id on the list, or a word rule on any of the texts
  function pvGone(id, ...texts) {
    if (!pvHideActive()) return false;
    const m = pvHideNow();
    return (!!id && m.ids.has(id)) || (!!m.re && texts.some((t) => typeof t === 'string' && t && m.re.test(t)));
  }
  const pvTags = (x) => (Array.isArray(x && x.tags) ? x.tags.filter((t) => typeof t === 'string') : []);
  // the words of rich text (a sticky note, a Life Note, a document), for word rules; kept per
  // object until its html changes
  const pvPlainMemo = new WeakMap();
  function pvPlain(x) {
    const html = x && typeof x.html === 'string' ? x.html : '';
    if (!html) return '';
    const m = pvPlainMemo.get(x);
    if (m && m.html === html) return m.text;
    const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').slice(0, 200000);
    pvPlainMemo.set(x, { html, text });
    return text;
  }
  // what render code iterates over: the same arrays when nothing is hidden (Private off), else
  // filtered copies holding the same objects (so editing an item still edits it). Never push to,
  // splice or save these: they are for drawing.
  const vEvents = () => (PV.on ? state.events.filter((e) => !pvGoneEv(e)) : state.events);
  const vNotes = () => (PV.on ? state.notes.filter((n) => !pvGoneNote(n)) : state.notes);
  const vCats = () => (PV.on ? state.categories.filter((c) => !pvGoneCat(c)) : state.categories);
  const vTopics = () => (PV.on ? state.life.topics.filter((t) => !pvGoneTopic(t)) : state.life.topics);
  const vPosts = () => (PV.on ? state.life.posts.filter((p) => !pvGonePost(p)) : state.life.posts);
  const vLibItems = () => (PV.on ? state.library.items.filter((x) => !pvGoneLib(x)) : state.library.items);
  const vDecks = () => (PV.on ? state.flash.decks.filter((d) => !pvGoneDeck(d)) : state.flash.decks);
  const vDeskItems = () => (PV.on ? (state.desktop.items || []).filter((x) => !pvGoneDesk(x)) : (state.desktop.items || []));
  // the kinds, each with its containers
  const pvGoneCat = (c) => !!c && pvGone(c.id, c.name);
  const pvGoneBoard = (b, w) => !!b && (pvGone(b.id, b.name) || (!!w && pvGone(w.id, w.name)));
  const pvGoneWs = (w) => !!w && pvGone(w.id, w.name);
  function pvGoneEv(ev) {
    if (!pvHideActive() || !ev) return false;
    if (pvGone(ev.id, ev.title, ev.location, ...pvTags(ev))) return true;
    if (ev.category) { const c = state.categories.find((x) => x.id === ev.category); if (c && pvGoneCat(c)) return true; }
    if (ev.roadmap) { const w = state.workspaces.find((x) => x.id === ev.roadmap); if (w && pvGoneWs(w)) return true; }
    if (ev.board) { for (const w of state.workspaces) { const b = w.boards.find((x) => x.id === ev.board); if (b) return pvGoneBoard(b, w); } }
    if (ev.project && pvGone(ev.project)) return true;
    return false;
  }
  const vPages = () => (PV.on ? state.pages.filter((p) => !pvGonePage(p)) : state.pages);
  function pvGonePage(p) {
    if (!pvHideActive() || !p) return false;
    return pvGone(p.id, p.title, p.summary, pvPlain(p)) || pvGoneWs(state.workspaces.find((w) => w.id === p.ws));
  }
  const pvGoneNote = (n) => !!n && pvGone(n.id, n.title, n.name, ...pvTags(n), pvPlain(n));
  function pvGoneShelf(name) {
    if (!pvHideActive() || !name) return false;
    if (pvHideNow().shelves.has(name) || pvWordHit(name)) return true;
    const c = ((state.library && state.library.cases) || []).find((x) => Array.isArray(x.shelves) && x.shelves.includes(name));
    return !!c && pvGone(c.id, c.name);
  }
  const pvGoneCase = (c) => !!c && pvGone(c.id, c.name);
  function pvGoneLib(it) {
    if (!pvHideActive() || !it) return false;
    if (pvGone(it.id, it.title, ...pvTags(it), it.written ? pvPlain(it) : '')) return true;
    return !!it.shelf && pvGoneShelf(it.shelf); // its shelf, or the bookcase holding it
  }
  const pvGoneTopic = (t) => !!t && pvGone(t.id, t.name);
  function pvGonePost(p) {
    if (!pvHideActive() || !p) return false;
    if (pvGone(p.id, p.title, ...pvTags(p), pvPlain(p))) return true;
    const t = (state.life && state.life.topics || []).find((x) => x.id === p.topic);
    return !!t && pvGoneTopic(t);
  }
  const pvGoneDeck = (d) => !!d && pvGone(d.id, d.name);
  const pvGoneDesk = (it) => !!it && (pvGone(it.id, it.name) || (!!it.parent && pvGone(it.parent, ((state.desktop.items || []).find((x) => x.id === it.parent) || {}).name)));
  // the right-click row that puts something on the list or takes it off. Taking it off while
  // Private is on asks first: it would appear at once.
  function pvHideRow(id, redraw, what = 'this') {
    if (!id) return false;
    const h = pvHideList();
    const on = h.ids.includes(id);
    const apply = () => {
      if (on) h.ids = h.ids.filter((x) => x !== id);
      else { if (h.ids.length >= PV_HIDE_IDS_MAX) return toast(`The hide-list holds ${PV_HIDE_IDS_MAX} things.`); h.ids.push(id); }
      pvHideVer++;
      save();
      redraw();
      if (!on) toast(PV.on ? `Hidden while streaming. Turn Private off to see it again.` : `${what[0].toUpperCase()}${what.slice(1)} will not be drawn at all while Private is on.`, null, { safe: true });
    };
    return { label: on ? 'Show while streaming' : 'Hide while streaming (not drawn at all)', fn: () => (on && PV.on ? askConfirm('Show this while Private is on? If you are live, everyone watching will see it.', 'Show it', apply) : apply()) };
  }
  const pvShelfHideRow = (name, redraw) => {
    const h = pvHideList();
    const on = h.shelves.includes(name);
    const apply = () => { h.shelves = on ? h.shelves.filter((x) => x !== name) : [...h.shelves, name].slice(0, PV_HIDE_SHELVES_MAX); pvHideVer++; save(); redraw(); };
    return { label: on ? 'Show while streaming' : 'Hide while streaming (not drawn at all)', fn: () => (on && PV.on ? askConfirm('Show this shelf while Private is on? If you are live, everyone watching will see it.', 'Show it', apply) : apply()) };
  };
