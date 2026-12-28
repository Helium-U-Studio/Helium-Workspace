  // ---------- clocks and small square widgets (3.4) ----------
  // Two side by side, like on a Mac. The hands of a clock are moved by the style sheet: each turns
  // round once in its own time and starts part of the way (a negative delay), so a clock needs no
  // timer and stays right for as long as it is shown.
  const FACES = [['white', 'White'], ['black', 'Black'], ['numbers', 'Numbers'], ['lines', 'Lines'], ['clear', 'Clear'], ['digital', 'Digital']];
  const faceNow = () => (FACES.some(([k]) => k === state.settings.clockFace) ? state.settings.clockFace : 'white');
  const SVG = (tag, at, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) n.setAttribute(k, at[k]); n.append(...kids); return n; };

  /** A clock face as a picture, for the time in zone `tz` (this computer's when left out). */
  function clockFace(face, tz) {
    const now = new Date();
    const [h, m, s] = (() => {
      if (!tz) return [now.getHours(), now.getMinutes(), now.getSeconds()];
      const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }).formatToParts(now);
      return ['hour', 'minute', 'second'].map((k) => Number((p.find((x) => x.type === k) || {}).value) || 0);
    })();
    const sec = s + now.getMilliseconds() / 1000;
    const g = SVG('svg', { viewBox: '0 0 200 200', class: `face face-${face}`, role: 'img', 'aria-label': `${R.pad(h)}:${R.pad(m)}` });
    g.append(SVG('circle', { cx: 100, cy: 100, r: 97, class: 'f-dial' }));
    const at = (deg, r) => [100 + r * Math.sin(deg * Math.PI / 180), 100 - r * Math.cos(deg * Math.PI / 180)].map((x) => x.toFixed(2));
    for (let i = 0; i < 60; i++) {
      const hour = i % 5 === 0;
      if (face === 'numbers' && hour) continue;
      const [x1, y1] = at(i * 6, 92), [x2, y2] = at(i * 6, hour ? (face === 'lines' ? 74 : 82) : 87);
      g.append(SVG('line', { x1, y1, x2, y2, class: hour ? 'f-hour' : 'f-min' }));
    }
    if (face !== 'lines' && face !== 'clear') for (let i = 1; i <= 12; i++) { const [x, y] = at(i * 30, face === 'numbers' ? 78 : 67); g.append(SVG('text', { x, y, class: 'f-num', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, String(i))); }
    const hand = (cls, y1, y2, period, done) => { const l = SVG('g', { class: `f-hand ${cls}` }, SVG('line', { x1: 100, y1, x2: 100, y2 })); l.style.animationDuration = `${period}s`; l.style.animationDelay = `${-done.toFixed(2)}s`; return l; };
    g.append(hand('f-h', 100, 52, 43200, (h % 12) * 3600 + m * 60 + sec), hand('f-m', 100, 22, 3600, m * 60 + sec), SVG('circle', { cx: 100, cy: 100, r: 6, class: 'f-hub' }), hand('f-s', 118, 14, 60, sec), SVG('circle', { cx: 100, cy: 100, r: 3.4, class: 'f-pin' }));
    return g;
  }
  function digitalFace(tz) {
    const n = el('div', 'face-dig'), h12 = state.settings.h12, b = el('b'), m = el('b', 'dim'), d = el('span');
    n.append(b, m, d);
    // one timeout to the next minute, for as long as it is on screen
    const paint = () => {
      const now = new Date(), p = new Intl.DateTimeFormat('en-GB', { ...(tz ? { timeZone: tz } : {}), hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now), at = (k) => Number((p.find((x) => x.type === k) || {}).value) || 0, h = at('hour');
      b.textContent = R.pad(h12 ? h % 12 || 12 : h); m.textContent = R.pad(at('minute')); d.textContent = now.toLocaleDateString(undefined, { ...(tz ? { timeZone: tz } : {}), weekday: 'long' });
      setTimeout(() => { if (n.isConnected) paint(); }, 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50);
    };
    paint();
    return n;
  }
  /**
   * One clock: a press shows the next face, a right-click all of them. Each clock keeps its own face:
   * settings.clockFace for the time here, settings.cityFaces[place] for the others.
   * `place` is a key of settings.worldClocks ("Oslo|Europe/Oslo"), left out for the time here.
   */
  function clockWidget(place) {
    const [name, tz] = place ? place.split('|') : ['Clock'], f = place ? cityFace(place) : faceNow();
    const b = el('button', 'wg wg-sq wg-clock');
    b.type = 'button'; if (place) b.dataset.place = place; else b.dataset.wg = 'clock';
    b.title = `${FACES.find(([k]) => k === f)[1]} · click for another face, right-click to choose`; b.setAttribute('aria-label', `${name}, ${b.title}`);
    b.append(f === 'digital' ? digitalFace(tz) : clockFace(f, tz));
    const show = (face) => {
      if (place) state.settings.cityFaces = { ...(state.settings.cityFaces || {}), [place]: face }; else state.settings.clockFace = face;
      save(); const again = clockWidget(place); b.replaceWith(again); again.focus(); if (state.mode === 'desktop' && !$('#widgets').hidden) renderDesktop();
    };
    b.onclick = () => show(FACES[(FACES.findIndex(([k]) => k === f) + 1) % FACES.length][0]);
    b.oncontextmenu = (e) => {
      if (b.inert || widgetEdit) return;
      e.preventDefault(); e.stopPropagation();
      const at = b.getBoundingClientRect(), all = state.settings.worldClocks || [], i = all.indexOf(place);
      // the places that are saved but not shown change places with this one
      const others = i < 0 ? [] : all.slice(CARD_CITIES).map((k) => ({ label: `Show ${k.split('|')[0]} here`, fn: () => { state.settings.worldClocks = all.map((x) => (x === place ? k : x === k ? place : x)); save(); renderDesktop(); } }));
      showMenu(e.clientX || at.left + 20, e.clientY || at.top + 20, [...FACES.map(([k, label]) => ({ label: `${label}${k === f ? '  ✓' : ''}`, fn: () => show(k) })), null, ...others, { label: 'Add or remove places…', fn: () => { closeWidgets(); openAlarms(true, 'world'); } }]);
    };
    return b;
  }
  const CARD_CITIES = 3; // places beside the time here on the Desktop's card
  const cityFace = (place) => { const f = (state.settings.cityFaces || {})[place]; return FACES.some(([k]) => k === f) ? f : 'lines'; };
  // day of the week, a big number, and what is on
  function dayWidget() {
    const b = el('button', 'wg wg-sq wg-day'), now = new Date();
    b.type = 'button'; b.dataset.wg = 'day'; b.title = 'Open the calendar';
    const n = R.allOccurrences(vEvents().filter((e) => e.start && !e.board), R.startOfDay(now), R.addDays(R.startOfDay(now), 1)).filter((o) => !isDone(o) && (o.ev.allDay || o.end > now)).sort((x, y) => x.start - y.start);
    const list = el('span', 'wg-day-list');
    for (const o of n.slice(0, 2)) { const r = el('span', 'wg-day-ev', evT(o.ev)); r.style.setProperty('--c', colorOf(o.ev)); list.append(r); }
    if (!n.length) list.append(el('span', 'set-hint', 'Nothing left today'));
    b.append(el('span', 'wg-day-w', now.toLocaleDateString(undefined, { weekday: 'long' })), el('b', 'wg-day-n', String(now.getDate())), list);
    b.onclick = () => { closeWidgets(); setMode('calendar'); };
    return b;
  }
  // the month, today marked
  function monthWidget() {
    const b = el('button', 'wg wg-sq wg-month'), now = new Date(), y = now.getFullYear(), m = now.getMonth();
    b.type = 'button'; b.dataset.wg = 'month'; b.title = 'Open the month';
    b.append(el('span', 'wg-month-n', now.toLocaleDateString(undefined, { month: 'long' })));
    const grid = el('span', 'wg-month-g'), first = (new Date(y, m, 1).getDay() - state.settings.weekStart + 7) % 7, days = new Date(y, m + 1, 0).getDate();
    for (let i = 0; i < 7; i++) grid.append(el('i', null, new Date(2024, 0, 7 + ((state.settings.weekStart + i) % 7)).toLocaleDateString(undefined, { weekday: 'narrow' })));
    for (let i = 0; i < first; i++) grid.append(el('span'));
    for (let d = 1; d <= days; d++) grid.append(el('span', d === now.getDate() ? 'on' : '', String(d)));
    b.append(grid);
    b.onclick = () => { closeWidgets(); setMode('calendar'); state.view = 'month'; render(); };
    return b;
  }
  // how long until the next thing, with a ring that fills over the last hours
  const NEXT_RING_H = 6;
  function nextWidget() {
    const b = el('button', 'wg wg-sq wg-next'), now = new Date();
    b.type = 'button'; b.dataset.wg = 'next';
    const o = R.allOccurrences(vEvents().filter((e) => e.start && !e.board && !e.allDay), now, R.addDays(now, 7)).filter((x) => !isDone(x) && x.start > now).sort((x, y) => x.start - y.start)[0];
    if (!o) { b.append(el('span', 'wg-next-h', 'Next up'), el('b', null, 'Nothing'), el('span', 'set-hint', 'in the next 7 days')); b.onclick = () => { closeWidgets(); openEditor(null, { type: 'event' }); }; b.title = 'Add an event'; return b; }
    const min = Math.max(1, Math.round((o.start - now) / 60000)), h = Math.floor(min / 60), d = Math.floor(h / 24);
    const ring = el('span', 'sys-dial'); ring.style.setProperty('--p', String(Math.max(3, Math.round(100 - Math.min(1, min / (NEXT_RING_H * 60)) * 100)))); ring.style.setProperty('--col', colorOf(o.ev));
    ring.append(el('b', null, d ? `${d} d` : h ? `${h}:${R.pad(min % 60)}` : String(min)), el('small', null, d ? '' : h ? 'hours' : 'min'));
    b.append(ring, el('span', 'wg-next-t', evT(o.ev)));
    b.title = `${evT(o.ev)}, ${whenText(o)}`;
    b.onclick = () => { closeWidgets(); openEditor(o); };
    return b;
  }
  // the day as three rings: tasks due today that are done, minutes of focus, habits
  const DAY_FOCUS_MIN = 60; // the focus ring is full at an hour
  function dayRings() {
    const from = R.startOfDay(new Date()), due = R.allOccurrences(vEvents().filter((e) => e.type === 'task' && e.start), from, R.addDays(from, 1));
    const habits = state.habits.filter((h) => Habits.due(h, habitToday())), kept = habits.filter((h) => h.log.includes(habitToday())).length, min = focusToday().minutes;
    return [['Tasks', '#ff375f', due.filter(isDone).length, due.length, ''], ['Focus', '#30d158', min, DAY_FOCUS_MIN, 'm'], ['Habits', '#0a84ff', kept, habits.length, '']];
  }
  function progressWidget() {
    const b = el('button', 'wg wg-sq wg-prog'), all = dayRings(), svg = SVG('svg', { viewBox: '0 0 100 100', class: 'prog', 'aria-hidden': 'true' }), foot = el('span', 'prog-foot');
    b.type = 'button'; b.dataset.wg = 'progress';
    all.forEach(([label, col, n, of, unit], i) => {
      const r = 43 - i * 13, round = 2 * Math.PI * r, part = of ? Math.min(1, n / of) : 0, at = { cx: 50, cy: 50, r, fill: 'none', stroke: col, 'stroke-width': 10.5 };
      svg.append(SVG('circle', { ...at, 'stroke-opacity': 0.2 }));
      if (part) svg.append(SVG('circle', { ...at, 'stroke-linecap': 'round', 'stroke-dasharray': `${(round * part).toFixed(1)} ${round.toFixed(1)}`, transform: 'rotate(-90 50 50)' }));
      const t = el('span', 'prog-one'); t.style.setProperty('--col', col);
      t.append(el('b', null, unit ? `${n}${unit}` : of ? `${n}/${of}` : '–'), el('span', null, label));
      foot.append(t);
    });
    b.append(svg, foot);
    const [t, f, h] = all;
    b.title = 'Open Today'; b.setAttribute('aria-label', `Your day: ${t[3] ? `${t[2]} of ${t[3]} tasks done` : 'no tasks due'}, ${f[2]} minutes of focus, ${h[3] ? `${h[2]} of ${h[3]} habits kept` : 'no habits today'}`);
    b.onclick = () => { closeWidgets(); agendaOpen(); };
    return b;
  }
  // up to four places at once, light where it is day and dark where it is night
  function worldFaces() {
    const cities = savedCities().slice(0, 4);
    if (!cities.length) return null;
    const card = el('button', 'wg wg-world'); card.type = 'button'; card.dataset.wg = 'world'; card.title = 'World clock';
    for (const [name, , tz] of cities) {
      const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
      const c = el('span', 'wg-city');
      c.append(clockFace(hour >= 6 && hour < 18 ? 'white' : 'black', tz), el('b', null, name), el('span', 'set-hint', diffText(tz).replace(' as here', '')));
      card.append(c);
    }
    card.onclick = () => { closeWidgets(); openAlarms(true, 'world'); };
    return card;
  }
  const sysCard = (part, title) => { const c = el('section', `wg${part === 'rings' ? ' wg-sq wg-rings' : ''}`); c.dataset.wg = part; if (part !== 'rings') { const h = el('div', 'wg-head'); h.append(el('h3', null, title)); c.append(h); } c.append(sysBox(part)); return c; };

  // ----- which widgets show, and in what order (settings.widgets: [id, …]; those left out are off) -----
  const WIDGETS = [
    ['clock', 'Clock', () => clockWidget()], ['day', 'Today’s date', dayWidget], ['controls', 'Controls: Wi-Fi, sound, brightness', () => sysCard('controls', 'Controls')], ['weather', 'Weather', () => weatherCard()], ['mixer', 'Sound mixer', () => sysCard('mixer', 'Sound mixer')],
    ['month', 'Month', monthWidget], ['next', 'Next up', nextWidget], ['rings', 'Battery and computer', () => sysCard('rings', '')], ['progress', 'Your day: tasks, focus, habits', progressWidget], ['world', 'World clock', () => worldFaces() || worldCardSmall()],
    ['search', 'Web search', () => webSearchCard()], ['self', 'Note to self', () => noteToSelfCard()], ['habits', 'Habits', () => habitsCard()], ['reminders', 'Reminders', () => remindersCard()], ['calc', 'Calculator', () => calcCard()],
    ['news', 'News', () => newsCard()], ['gmail', 'Gmail', () => gmailCard()], ['stt', 'Dictation', () => sttCard()], ['fidget', 'Fidget', () => fidgetCard()], ['pet', 'Pet', () => petCard()], ['games', 'Games', () => gamesCard()], ['ambient', 'Ambient sounds', () => ambientCard()],
    ['tools', 'Tools', () => toolsCard()], ['clocktools', 'Alarms and stopwatch', () => clockToolsCard()], ['today', 'Today & tomorrow', () => todayCard()], ['music', 'Music', () => musicCard()],
  ];
  // 3.4.1: a list you chose yourself gets the new widget beside the computer's, and the weather
  // above the mixer, once. After that it is as you leave it.
  const WIDGETS_V = 2;
  function widgetsUpgrade(list, v) {
    if (!Array.isArray(list) || v >= WIDGETS_V) return list;
    const out = [...list], rings = out.indexOf('rings');
    if (rings >= 0 && !out.includes('progress')) out.splice(rings + 1, 0, 'progress');
    const w = out.indexOf('weather'), m = out.indexOf('mixer');
    if (m >= 0 && w > m) { out.splice(w, 1); out.splice(m, 0, 'weather'); }
    return out;
  }
  window.heliumDiagnostics.widgetsUpgrade = widgetsUpgrade;
  const widgetIds = () => {
    if (!(state.settings.widgetsV >= WIDGETS_V)) { state.settings.widgets = widgetsUpgrade(state.settings.widgets, state.settings.widgetsV || 0); state.settings.widgetsV = WIDGETS_V; }
    const s = state.settings.widgets, all = WIDGETS.map(([id]) => id); return Array.isArray(s) ? s.filter((id, i) => all.includes(id) && s.indexOf(id) === i) : all; };
  let widgetEdit = false;
  function widgetList() {
    const ids = widgetIds(), out = [];
    for (const id of ids) {
      const [, name, make] = WIDGETS.find((w) => w[0] === id);
      let c;
      try { c = make(); } catch (e) { console.error('widget', id, e); c = el('section', 'wg'); c.append(el('p', 'set-hint', `${name} could not be shown.`)); }
      if (c) { c.dataset.wg = c.dataset.wg || id; c.inert = false; out.push(c); } // some cards are kept from one drawing to the next, and Edit makes them inert
    }
    return out;
  }
  function wireFaces() {
    const b = $('#widgets-edit');
    if (b) b.onclick = () => { widgetEdit = !widgetEdit; b.textContent = widgetEdit ? 'Done' : 'Edit'; b.setAttribute('aria-pressed', String(widgetEdit)); $('#widgets').classList.toggle('editing', widgetEdit); paintWidgets(); if (widgetEdit) $('#widgets-body').scrollTop = 0; };
    wireWidgetEdit();
  }
