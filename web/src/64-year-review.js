  // ---------- year in review (2.8c item 19) ----------
  // One page per year from the data file alone (web/review.js does the counting). Desktop side
  // panel › Year in review…, or Ctrl+K. Print uses the system's own print dialog.
  const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const yrUI = { over: null, year: null };

  function yrData() {
    // while Private is on, what is on the streaming hide-list is left out of the review too
    return { events: vEvents(), focusLog: state.focusLog, habits: state.habits, library: { items: vLibItems() }, notes: vNotes(), life: { topics: vTopics(), posts: vPosts() }, categories: vCats() };
  }
  const yrHours = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`; };

  function yrBars(label, values, fmt) {
    const box = el('div', 'yr-bars');
    box.setAttribute('role', 'img');
    const max = Math.max(1, ...values);
    box.setAttribute('aria-label', `${label} by month: ${values.map((v, i) => `${new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'short' })} ${fmt(v)}`).join(', ')}`);
    values.forEach((v, i) => {
      const col = el('div', 'yr-col');
      const bar = el('div', 'yr-bar');
      bar.style.height = `${Math.round((v / max) * 100)}%`;
      bar.title = `${new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'long' })}: ${fmt(v)}`;
      col.append(bar, el('span', 'yr-m', MONTH_LETTERS[i]));
      box.append(col);
    });
    const sec = el('section', 'yr-sec');
    sec.append(el('h3', null, label), box);
    return sec;
  }

  function yrPaint() {
    const box = yrUI.over && yrUI.over.querySelector('.yr-body');
    if (!box) return;
    const r = Review.year(yrData(), yrUI.year);
    yrUI.over.querySelector('#yr-title').textContent = `Year in review: ${r.year}`;
    box.replaceChildren();
    const tiles = el('div', 'yr-tiles');
    const tile = (n, what) => { const t = el('div', 'yr-tile'); t.append(el('div', 'yr-n', n), el('div', 'yr-what', what)); tiles.append(t); };
    tile(r.events.count.toLocaleString(), r.events.count === 1 ? 'event' : 'events');
    tile(`${Math.round(r.events.hours).toLocaleString()} h`, 'in timed events');
    tile(r.tasks.done.toLocaleString(), r.tasks.done === 1 ? 'task done' : 'tasks done');
    tile(yrHours(r.focus.minutes), `focused, in ${r.focus.sessions} sessions`);
    tile(r.library.toLocaleString(), 'added to the Library');
    tile((r.notes.sticky + r.notes.life).toLocaleString(), 'notes written');
    box.append(tiles);
    if (!r.events.count && !r.tasks.done && !r.focus.minutes && !r.library && !r.notes.sticky && !r.notes.life && !r.habits.length) {
      box.append(el('p', 'set-hint', `Nothing in ${r.year} yet.`));
      return;
    }
    const charts = el('div', 'yr-charts');
    charts.append(yrBars('Events', r.events.byMonth, (v) => String(v)), yrBars('Tasks done', r.tasks.byMonth, (v) => String(v)), yrBars('Focus', r.focus.byMonth, yrHours));
    box.append(charts);
    const lists = el('div', 'yr-lists');
    const list = (title, rows, empty) => {
      const s = el('section', 'yr-sec');
      s.append(el('h3', null, title));
      if (!rows.length) s.append(el('p', 'set-hint', empty));
      else { const ul = el('ul', 'yr-ul'); for (const t of rows) ul.append(el('li', null, t)); s.append(ul); }
      lists.append(s);
    };
    list('Habits', r.habits.slice(0, 8).map((h) => `${h.emoji ? h.emoji + ' ' : ''}${h.name}: ${h.days} day${h.days === 1 ? '' : 's'}, best run ${h.best}`), 'No habits ticked this year.');
    list('Busiest categories', r.categories.map((c) => `${c.name}: ${c.count} event${c.count === 1 ? '' : 's'}`), 'No events with a category.');
    const proj = Object.entries(r.focus.byProject).sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([id, m]) => `${((typeof pjUI !== 'undefined' && pjUI.list) || []).find((p) => p.id === id)?.name || 'A project not on this computer'}: ${yrHours(m)}`);
    list('Focus by project', proj, 'No focus time linked to a project.');
    if (r.busiest && r.busiest.count > 1) list('Busiest day', [`${R.parse(r.busiest.day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}: ${r.busiest.count} events`], ''); // one event a day is not a busiest day
    box.append(lists);
  }

  function yrOpen(year) {
    if (PANE) return paneAsk('yrOpen', year);
    const years = Review.years(yrData());
    const now = new Date().getFullYear();
    if (!years.includes(now)) years.unshift(now);
    yrUI.year = Number.isInteger(year) && years.includes(year) ? year : now;
    if (yrUI.over) yrUI.over.remove();
    const over = el('div', 'overlay yr-over');
    const box = el('div', 'modal yr-box');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'yr-title');
    const head = el('div', 'yr-head');
    const h = el('h2', null, 'Year in review'); h.id = 'yr-title';
    const pick = el('select', 'al-snooze yr-year');
    pick.setAttribute('aria-label', 'Year');
    for (const y of years) pick.append(new Option(String(y), String(y)));
    pick.value = String(yrUI.year);
    pick.onchange = () => { yrUI.year = Number(pick.value); yrPaint(); };
    const print = el('button', 'btn ghost', 'Print…'); print.type = 'button';
    print.onclick = () => { document.body.classList.add('printing-review'); try { window.print(); } finally { setTimeout(() => document.body.classList.remove('printing-review'), 500); } };
    const close = el('button', 'btn', 'Close'); close.type = 'button';
    head.append(h, pick, el('div', 'spacer'), print, close);
    box.append(head, el('p', 'set-hint', 'Counted on this computer from your own data; nothing is sent anywhere.'), el('div', 'yr-body'));
    over.append(box);
    const shut = () => { over.remove(); yrUI.over = null; };
    close.onclick = shut;
    over.addEventListener('mousedown', (e) => { if (e.target === over) shut(); });
    over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } });
    document.body.append(over);
    yrUI.over = over;
    yrPaint();
    pick.focus();
  }
  window.heliumDiagnostics.yearReview = (y) => Review.year(yrData(), y || new Date().getFullYear());
