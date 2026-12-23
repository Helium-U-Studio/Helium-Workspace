// The things an assistant may read, add, change and delete (3.3, decision 048), one entry per kind:
// which area's permission it needs, its fields with what each may hold (the same choices as the
// drop-down lists in Helium), and what deleting it takes with it. Pure: it works on the draft of
// the data that assist.js hands it, never on the page, so Node can test every rule.
//
// Not here on purpose, so there is no way to ask for them: Watch, the Vault, the lock, Gmail,
// tokens and passwords, Stream privacy, the assistants' own permissions, program paths, code files, and
// anything that would make Helium go online.
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const T = node ? require('./assist-text.js') : root.AssistText;
  const Pages = node ? require('./pages.js') : root.Pages;
  const Srs = node ? require('./srs.js') : root.Srs;
  const Habits = node ? require('./habits.js') : root.Habits;
  const Sheet = node ? require('./sheet.js') : root.Sheet;
  const Remind = node ? require('./remind.js') : root.Remind;

  const MAX = { title: 200, name: 60, note: 80, post: 140, cards: 20000, checklist: 200, checkText: 500, tags: 12, tag: 40, topics: 200, categories: 200, cells: 20000, cellText: 2000, sheets: 100, charts: 6, decks: 100, flash: 10000, flashText: 2000, habits: 50, timers: 20, plates: 40, labNotes: 2000, labText: 200000, templates: 100, docTemplates: 50, itemNotes: 500, desktop: 300, cases: 60, shelves: 200, alarms: 200, reminders: 2000, music: 500, notes: 5000, skipped: 1000, days: 3700, about: 1000, limit: 999 };
  const PRIORITY = [[0, 'None'], [1, 'Low'], [2, 'Medium'], [3, 'High'], [4, 'Urgent']];
  const REPEAT = [['none', 'Does not repeat'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']];
  const REMIND = [[null, 'None'], [0, 'At the time'], [5, '5 minutes before'], [10, '10 minutes before'], [15, '15 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [120, '2 hours before'], [1440, '1 day before'], [10080, '1 week before']];
  const REMIND_REPEAT = [['none', 'Once'], ['daily', 'Every day'], ['weekdays', 'Every weekday'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['yearly', 'Every year']];
  const SNOOZE = [[5, '5 minutes'], [10, '10 minutes'], [15, '15 minutes'], [20, '20 minutes']];
  const CHARTS = [['bar', 'Bar'], ['line', 'Line'], ['scatter', 'Scatter'], ['growth', 'Growth curve']];
  const TPL_KINDS = [['event', 'Event or task'], ['card', 'Card'], ['life', 'Life Note']];
  const KEEP_SHELVES = ['Books', 'Journals & papers', 'Documents', 'Personal']; // the app's own: not renamed or deleted
  const DEFAULT_LISTS = ['To Do', 'In Progress', 'Done'];
  const TASK_MINUTES = 30;
  const TICKED = 'x'; // what `done` holds for something ticked with no date

  // ----- field makers: `t` is how a value is read (assist.js), the rest limits it -----
  const text = (max, o) => ({ t: 'text', max, ...o });
  const long = (max, o) => ({ t: 'long', max, ...o });
  const bool = (o) => ({ t: 'bool', ...o });
  const int = (min, max, o) => ({ t: 'int', min, max, ...o });
  const day = (o) => ({ t: 'day', ...o });
  const when = (o) => ({ t: 'when', ...o }); // a date, or a date and time
  const colour = (o) => ({ t: 'colour', ...o });
  const choice = (opts, o) => ({ t: 'choice', opts, ...o });
  const pick = (from, o) => ({ t: 'pick', from, ...o }); // one of the things that exist, by id or name
  const picks = (from, max, o) => ({ t: 'picks', from, max, ...o });
  const tags = (o) => ({ t: 'tags', max: MAX.tags, ...o });
  const weekdays = (o) => ({ t: 'weekdays', ...o });
  const days = (o) => ({ t: 'days', ...o });
  const refuse = (m) => { throw new Error(m); };

  // Rich text: read as Markdown; written whole, added to, or changed in place. `html` is the key it is kept in.
  function richFields(max, { pages = false, key = 'html', when: only } = {}) {
    const guard = (it) => { if (only && !only(it)) refuse('This one has no text of its own to change.'); };
    const put = (it, html, ctx) => { const h = ctx.clean(html, pages); if (h.length > max) refuse('That is more text than one item can hold.'); it[key] = h; };
    return {
      text: { t: 'rich', max: 200000, help: 'Markdown: headings, bold, ==highlight==, lists, [ ] ticks, tables, links, code. Replaces all the text (text sizes, fonts and underlining are lost; keep ![…](picture:N) lines to keep pictures).',
        get: (it, d, ctx) => (only && !only(it) ? undefined : ctx.markdown(it[key] || '', pages)),
        set: (it, v, d, ctx) => { guard(it); const pics = ctx.pictures(it[key] || '', pages); const r = T.toHtml(v, pics); if (r.used < pics.length) ctx.warn(`${pics.length - r.used} of its pictures ${pics.length - r.used === 1 ? 'is' : 'are'} not in the new text and will go`); put(it, r.html, ctx); } },
      append_text: { t: 'rich', max: 200000, only: 'write', help: 'Markdown added at the end; everything already there stays as it is.',
        set: (it, v, d, ctx) => { guard(it); put(it, (it[key] || '') + T.toHtml(v, []).html, ctx); } },
      replace_text: { t: 'swaps', only: 'write', help: 'A list of { "find", "with" }: changes those words where they stand and keeps all formatting. Each "find" must be in the text once.',
        set: (it, v, d, ctx) => { guard(it); let h = it[key] || ''; for (const s of v) h = ctx.swap(h, s.find, s.with, pages); put(it, h, ctx); } },
    };
  }

  // ----- times: local wall-clock text, worked out in UTC so a clock change never moves them -----
  const toMs = (s) => Date.parse(`${s}:00Z`);
  const fromMs = (ms) => new Date(ms).toISOString().slice(0, 16);
  const dayOf = (s) => s.slice(0, 10);
  const timed = (v) => v.length > 10;
  const addDays = (d, n) => dayOf(fromMs(toMs(`${d}T00:00`) + n * 86400000));
  const isTask = (e) => e.type === 'task';
  const repeats = (e) => !!(e.repeat && e.repeat.freq && e.repeat.freq !== 'none');
  const doneNow = (e) => !repeats(e) && (e.done || []).length > 0;
  const isDoneList = (l) => !!l && /^done$/i.test(String(l.name).trim());

  // start/end/all day/time zone, together, because each depends on the others
  function setWhen(ev, g, ctx) {
    const task = isTask(ev), start = task ? g.due : g.start;
    if (start === undefined && g.end === undefined && g.all_day === undefined && g.timezone === undefined) return;
    if (task && start === null) { // a task with no date: nothing to repeat or remind about
      Object.assign(ev, { start: null, end: null, allDay: true, repeat: { freq: 'none' }, reminder: null });
      delete ev.tz;
      return;
    }
    if (start === undefined && !ev.start) refuse('Give a due date first.');
    const was = ev.start ? { start: ev.start, end: ev.end || ev.start, all: !!ev.allDay } : null;
    const s = start === undefined ? was.start : start;
    let all = g.all_day !== undefined ? g.all_day : start !== undefined ? !timed(start) : g.end !== undefined && was.all && timed(g.end) ? false : was.all;
    if (!all && start !== undefined && !timed(start)) refuse('Give a time as well (YYYY-MM-DDTHH:MM), or make it all day.');
    if (!all && was && was.all && start === undefined) refuse('Give the start with its time (YYYY-MM-DDTHH:MM) to take it off all day.');
    if (all) {
      const from = dayOf(s);
      let to = from;
      if (!task) {
        if (g.end) to = dayOf(g.end);
        else if (was && was.all) to = addDays(from, Math.round((toMs(`${dayOf(was.end)}T00:00`) - toMs(`${dayOf(was.start)}T00:00`)) / 86400000));
      }
      if (to < from) refuse('The end is before the start.');
      Object.assign(ev, { start: `${from}T00:00`, end: `${to}T23:59`, allDay: true });
      delete ev.tz;
      return;
    }
    let end;
    if (task) end = fromMs(toMs(s) + TASK_MINUTES * 60000);
    else if (g.end) { if (!timed(g.end)) refuse('Give the end with its time (YYYY-MM-DDTHH:MM).'); end = g.end; }
    else end = fromMs(toMs(s) + (was && !was.all ? Math.max(60000, toMs(was.end) - toMs(was.start)) : ctx.eventMinutes * 60000));
    if (toMs(end) <= toMs(s)) refuse('The end has to be after the start.');
    Object.assign(ev, { start: s, end, allDay: false });
    if (g.timezone !== undefined) {
      if (!g.timezone) delete ev.tz;
      else if (!ctx.validZone(g.timezone)) refuse(`“${g.timezone}” is not a time zone name (use one like Europe/London).`);
      else ev.tz = g.timezone;
    }
  }
  function setRepeat(ev, g) {
    if (g.repeat === undefined && g.repeat_every === undefined && g.repeat_days === undefined && g.repeat_until === undefined) return;
    const was = repeats(ev), old = was ? ev.repeat : { freq: 'none' };
    const freq = g.repeat !== undefined ? g.repeat : old.freq;
    if (freq === 'none') {
      if (g.repeat === undefined) refuse('Set repeat first: it does not repeat now.');
      Object.assign(ev, { repeat: { freq: 'none' }, exceptions: [] });
    } else {
      if (!ev.start) refuse('Something with no date cannot repeat. Give a date first.');
      const byDay = freq !== 'weekly' ? null : g.repeat_days && g.repeat_days.length ? g.repeat_days : old.byDay && old.byDay.length ? old.byDay : [new Date(toMs(ev.start)).getUTCDay()];
      if (g.repeat_days && freq !== 'weekly') refuse('repeat_days only goes with a weekly repeat.');
      const until = g.repeat_until !== undefined ? g.repeat_until : old.until;
      if (until && until < dayOf(ev.start)) refuse('The repeat ends before it starts.');
      ev.repeat = { freq, interval: g.repeat_every !== undefined ? g.repeat_every : old.interval || 1, ...(byDay ? { byDay: [...byDay].sort() } : {}), ...(until ? { until } : {}) };
    }
    if (isTask(ev) && was !== repeats(ev)) ev.done = [];
  }

  // ----- boards -----
  const boardsOf = (d) => d.workspaces.flatMap((w) => w.boards.map((b) => ({ w, b })));
  const boardAt = (d, id) => boardsOf(d).find((x) => x.b.id === id) || null;
  const cardsIn = (d, board, list) => d.events.filter((e) => isTask(e) && e.board === board && e.list === list).sort((a, b) => (a.order || 0) - (b.order || 0));
  // the card into a list, at a place counted from 1 (none: the end); a list called Done ticks it
  function moveCard(d, ev, board, list, at) {
    const from = ev.board ? boardAt(d, ev.board) : null, was = from && from.b.lists.find((l) => l.id === ev.list);
    const changed = ev.board !== board.id || ev.list !== list.id;
    const rest = cardsIn(d, board.id, list.id).filter((c) => c !== ev);
    rest.splice(at ? Math.min(at - 1, rest.length) : rest.length, 0, ev);
    ev.board = board.id; ev.list = list.id;
    rest.forEach((c, i) => { c.order = i; });
    if (changed && !repeats(ev)) { if (isDoneList(list)) ev.done = (ev.done || []).length ? ev.done : [TICKED]; else if (isDoneList(was)) ev.done = []; }
  }
  function moveIn(list, it, at) { const i = list.indexOf(it); if (i >= 0) list.splice(i, 1); list.splice(at ? Math.min(at - 1, list.length) : list.length, 0, it); }

  // tasks and cards share everything but where they live
  function setTask(ev, g, d, ctx) {
    setWhen(ev, g, ctx);
    setRepeat(ev, g);
    if (g.board !== undefined || g.list !== undefined || g.position !== undefined) {
      if (g.board === null) {
        ctx.need('tasks');
        Object.assign(ev, { board: null, list: null, order: 0 });
        delete ev.milestone;
      } else {
        ctx.need('boards');
        const hit = g.board ? boardAt(d, g.board) : g.list ? boardsOf(d).find(({ b }) => b.lists.some((l) => l.id === g.list)) : boardAt(d, ev.board);
        if (!hit) refuse('It is not on a board: give the board or the list.');
        const same = hit.b.id === ev.board;
        const list = g.list ? hit.b.lists.find((l) => l.id === g.list) : same ? hit.b.lists.find((l) => l.id === ev.list) : hit.b.lists[0];
        if (!list) refuse(hit.b.lists.length ? 'That list is not on that board.' : 'That board has no lists yet: add one first.');
        moveCard(d, ev, hit.b, list, g.position);
        const ms = ev.milestone && d.events.find((e) => e.id === ev.milestone);
        if (ev.milestone && (!ms || ms.roadmap !== hit.w.id)) delete ev.milestone;
      }
    }
    if (g.milestone !== undefined) {
      if (!g.milestone) delete ev.milestone;
      else {
        const hit = ev.board && boardAt(d, ev.board), ms = d.events.find((e) => e.id === g.milestone);
        if (!hit || !ms || ms.roadmap !== hit.w.id) refuse('A card can only belong to a milestone of its own project.');
        ev.milestone = g.milestone;
      }
    }
    if (g.done_days !== undefined) { if (!repeats(ev)) refuse('done_days is for a repeating task; use done.'); ev.done = g.done_days; }
    if (g.done !== undefined) {
      if (repeats(ev)) refuse('A repeating task is ticked by day: use done_days.');
      if (g.done !== doneNow(ev)) {
        ev.done = g.done ? [ev.start ? dayOf(ev.start) : TICKED] : [];
        // a card follows its tick, as it does when the person ticks it
        const hit = ev.board && g.list === undefined && boardAt(d, ev.board);
        if (hit) {
          const here = hit.b.lists.find((l) => l.id === ev.list), to = g.done ? hit.b.lists.find(isDoneList) : isDoneList(here) ? hit.b.lists.find((l) => l.id === ev.prevList && !isDoneList(l)) || hit.b.lists.find((l) => !isDoneList(l)) : null;
          if (to && to !== here) { if (g.done) ev.prevList = ev.list; const ticks = ev.done; moveCard(d, ev, hit.b, to); ev.done = ticks; }
        }
      }
    }
  }
  const catList = (d, ctx) => d.categories.filter((c) => ctx.shared('category', c, d)).map((c) => ({ id: c.id, name: c.name }));
  const projList = (d, ctx) => d.workspaces.filter((w) => ctx.shared('project', w, d)).map((w) => ({ id: w.id, name: w.name }));
  const boardList = (d, ctx) => (ctx.can('boards', 'read') ? boardsOf(d).filter(({ b }) => ctx.shared('board', b, d)).map(({ w, b }) => ({ id: b.id, name: b.name, also: `${w.name} / ${b.name}` })) : []);
  const listList = (d, ctx, it, g) => (ctx.can('boards', 'read') ? boardsOf(d).filter(({ b }) => ctx.shared('board', b, d) && (!g || !(g.board || (it && it.board)) || b.id === (g.board || it.board))).flatMap(({ b }) => b.lists.map((l) => ({ id: l.id, name: l.name, also: `${b.name} / ${l.name}` }))) : []);
  const milestones = (d, ws) => d.events.filter((e) => e.roadmap && !isTask(e) && e.start && (!ws || e.roadmap === ws));
  const mileList = (d, ctx, it, g) => {
    if (!ctx.can('boards', 'read')) return [];
    const at = boardAt(d, (g && g.board) || (it && it.board));
    return milestones(d, at && at.w.id).filter((e) => ctx.shared('milestone', e, d)).map((e) => ({ id: e.id, name: e.title }));
  };
  const nameOf = (list, id) => (id ? (list.find((x) => x.id === id) || {}).name : undefined);

  const label = (it) => it.title || '(no title)';
  const newEv = (ctx, extra) => ({ id: ctx.uid(), title: '', start: null, end: null, allDay: true, color: null, category: null, repeat: { freq: 'none' }, reminder: null, notes: '', desc: '', attach: [], exceptions: [], created: ctx.now, updated: ctx.now, ...extra });
  const descOf = (() => { // an event keeps its text twice: rich, and plain for reminders and search
    const f = richFields(4 * 1024 * 1024, { key: 'desc' });
    for (const k of Object.keys(f)) { const set = f[k].set; f[k] = { ...f[k], set: (it, v, d, ctx) => { if (!it.desc && it.notes) it.desc = `<p>${T.esc(it.notes).replace(/\n/g, '<br>')}</p>`; set(it, v, d, ctx); it.notes = T.words(it.desc); } }; }
    const get = f.text.get;
    f.text.get = (it, d, ctx) => (it.desc ? get(it, d, ctx) : it.notes || '');
    return f;
  })();
  const repeatFields = {
    repeat: choice(REPEAT, { get: (e) => (e.repeat && e.repeat.freq) || 'none' }),
    repeat_every: int(1, 99, { help: '2 with weekly means every two weeks', get: (e) => (repeats(e) ? e.repeat.interval || 1 : undefined) }),
    repeat_days: weekdays({ help: 'Weekly only', get: (e) => (repeats(e) ? e.repeat.byDay : undefined) }),
    repeat_until: day({ clear: true, get: (e) => (repeats(e) ? e.repeat.until : undefined) }),
    skipped_days: days({ max: MAX.skipped, help: 'Days a repeating one is left out', late: true, get: (e) => (repeats(e) && (e.exceptions || []).length ? e.exceptions : undefined), set: (e, v) => { if (!repeats(e)) refuse('skipped_days is for something that repeats.'); e.exceptions = v; } }),
  };
  const lookFields = {
    category: pick(catList, { clear: true, get: (e, d, ctx) => nameOf(catList(d, ctx), e.category), set: (e, v) => { e.category = v; } }),
    colour: colour({ clear: true, help: 'None follows the category', get: (e) => e.color || undefined, set: (e, v) => { e.color = v; } }),
    reminder: choice(REMIND, { get: (e) => (e.reminder == null ? null : e.reminder), set: (e, v) => { if (v != null && !e.start) refuse('A reminder needs a date.'); e.reminder = v; }, late: true }),
  };
  const checklist = { t: 'checklist', max: MAX.checklist, help: 'The whole list, in order: [{ "text", "done" }]', get: (e) => ((e.checklist || []).length ? e.checklist.map((c) => ({ text: c.text, done: !!c.done })) : undefined),
    set: (e, v, d, ctx) => { const old = [...(e.checklist || [])]; e.checklist = v.map((c) => { const i = old.findIndex((o) => o.text === c.text); const o = i >= 0 ? old.splice(i, 1)[0] : { id: ctx.uid() }; return { ...o, text: c.text, done: c.done }; }); } };
  const attached = { t: 'int', only: 'read', help: 'How many pictures, videos and sounds are attached', get: (e) => (e.attach || []).length || undefined };
  const taskFields = {
    title: text(MAX.title, { need: true, set: (e, v) => { e.title = v; } }),
    due: when({ clear: true, help: 'YYYY-MM-DD, or with a time YYYY-MM-DDTHH:MM; none for no date', get: (e) => (e.start ? (e.allDay ? dayOf(e.start) : e.start) : undefined) }),
    done: bool({ get: (e) => (repeats(e) ? undefined : doneNow(e)) }),
    priority: choice(PRIORITY, { get: (e) => e.priority || 0, set: (e, v) => { e.priority = v; } }),
    ...lookFields,
    board: pick(boardList, { clear: true, help: 'None takes it off its board and makes it a plain task', get: (e, d, ctx) => (e.board ? nameOf(boardList(d, ctx), e.board) : undefined) }),
    list: pick(listList, { get: (e, d, ctx) => (e.board ? nameOf(listList(d, ctx, e, {}), e.list) : undefined) }),
    milestone: pick(mileList, { clear: true, get: (e, d, ctx) => (e.milestone ? nameOf(mileList(d, ctx, e, {}), e.milestone) : undefined) }),
    position: int(1, 100000, { help: 'Its place in the list, from 1', get: (e, d) => (e.board ? cardsIn(d, e.board, e.list).indexOf(e) + 1 : undefined) }),
    checklist,
    ...repeatFields,
    timezone: text(64, { clear: true, help: 'A name like Europe/London; only with a time', get: (e) => e.tz }),
    done_days: days({ max: MAX.days, help: 'A repeating task: the days it was done', get: (e) => (repeats(e) && (e.done || []).length ? e.done : undefined) }),
    attachments: attached,
    ...descOf,
  };
  const newTask = (d, ctx, extra) => { const e = newEv(ctx, { type: 'task', done: [], checklist: [], priority: 0, project: null, board: null, list: null, order: 0, reminder: null, ...extra }); d.events.push(e); return e; };
  const dropEv = (d, it) => {
    d.events = d.events.filter((e) => e !== it);
    if (it.roadmap) for (const e of d.events) if (e.milestone === it.id) delete e.milestone;
    for (const p of d.pages || []) if (p.cards && p.cards.includes(it.id)) p.cards = p.cards.filter((c) => c !== it.id);
  };
  const byNow = (it, ctx) => { it.updated = ctx.now; };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  // what goes with a thing, in words for the person, saying how many of them the assistant cannot see
  const along = (parts, hidden) => { const p = parts.filter(([n]) => n).map(([n, w]) => plural(n, w)); return p.length ? ` with ${p.length > 1 ? `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}` : p[0]}${hidden ? ` (${hidden} of them private: the assistant cannot see ${hidden === 1 ? 'it' : 'them'})` : ''}` : ''; };
  const hiddenIn = (ctx, d, pairs) => pairs.filter(([k, x]) => !ctx.shared(k, x, d)).length;
  const dupName = (list, name, not) => { if (list.some((x) => x !== not && x.name.toLowerCase() === name.toLowerCase())) refuse(`There is already one called “${name}”.`); };
  const full = (list, max, what) => { if (list.length >= max) refuse(`Helium holds up to ${max} ${what}.`); };

  const KINDS = {
    // ----- calendar -----
    event: { area: 'calendar', one: 'event', keys: ['events', 'pages'], brief: ['start', 'end', 'category'],
      rows: (d) => d.events.filter((e) => !isTask(e) && !e.roadmap), label, inside: (e) => [e.category], day: (e) => e.start,
      fields: { title: text(MAX.title, { need: true, set: (e, v) => { e.title = v; } }),
        start: when({ need: true, help: 'YYYY-MM-DDTHH:MM, or a date alone for all day', get: (e) => (e.start ? (e.allDay ? dayOf(e.start) : e.start) : undefined) }),
        end: when({ help: 'Left out: keeps its length, or the default length for a new one', get: (e) => (e.end ? (e.allDay ? dayOf(e.end) : e.end) : undefined) }),
        all_day: bool({ get: (e) => !!e.allDay }), timezone: taskFields.timezone, ...lookFields, ...repeatFields, attachments: attached, ...descOf },
      make: (d, g, ctx) => { const e = newEv(ctx, { type: 'event' }); e.reminder = g.start && ctx.eventReminder !== '' ? ctx.eventReminder : null; d.events.push(e); return e; },
      apply: (e, g, d, ctx) => { setWhen(e, g, ctx); setRepeat(e, g); byNow(e, ctx); }, drop: (d, it) => { dropEv(d, it); return repeats(it) ? ' and all its repeats' : ''; } },
    category: { area: 'calendar', also: ['tasks', 'boards'], one: 'category', keys: ['categories', 'events'], brief: ['colour', 'hidden'],
      rows: (d) => d.categories, label: (c) => c.name,
      fields: { name: text(MAX.name, { need: true, set: (c, v, d) => { dupName(d.categories, v, c); c.name = v; } }), colour: colour({ get: (c) => c.color, set: (c, v) => { c.color = v; } }), hidden: bool({ help: 'Hidden ones stay off the calendar', get: (c) => !!c.hidden, set: (c, v) => { c.hidden = v; } }) },
      make: (d, g, ctx) => { full(d.categories, MAX.categories, 'categories'); const c = { id: ctx.uid(), name: '', color: ctx.colours[d.categories.length % ctx.colours.length], hidden: false }; d.categories.push(c); return c; },
      drop: (d, c) => { d.categories = d.categories.filter((x) => x !== c); for (const e of d.events) if (e.category === c.id) { e.category = null; e.color = e.color || c.color; } return ' (its items are kept)'; } },
    reminder: { area: 'calendar', one: 'reminder', keys: ['reminders'], brief: ['at', 'repeat', 'done'],
      rows: (d) => d.reminders, label: (r) => r.text, day: (r) => r.at,
      fields: { text: text(200, { need: true, get: (r) => r.text, set: (r, v) => { r.text = v; } }), at: when({ need: true, timed: true, get: (r) => r.at, set: (r, v) => { if (!Remind.parts(v)) refuse('at has to be YYYY-MM-DDTHH:MM.'); r.at = v; } }),
        repeat: choice(REMIND_REPEAT, { get: (r) => r.repeat || 'none', set: (r, v) => { r.repeat = v; } }), done: bool({ get: (r) => !!r.done, set: (r, v) => { r.done = v; } }) },
      make: (d, g, ctx) => { full(d.reminders, MAX.reminders, 'reminders'); const r = { id: ctx.uid(), text: '', at: '', repeat: 'none', done: false, last: ctx.ms, snoozeUntil: null, created: ctx.now }; d.reminders.push(r); return r; },
      apply: (r, g, d, ctx) => { if (g.at !== undefined || g.repeat !== undefined) { r.last = ctx.ms; r.snoozeUntil = null; if (g.done === undefined) r.done = false; } }, drop: (d, r) => { d.reminders = d.reminders.filter((x) => x !== r); } },
    alarm: { area: 'calendar', one: 'alarm', keys: ['alarms'], brief: ['time', 'on', 'days'],
      rows: (d) => d.alarms, label: (a) => a.label || a.time,
      fields: { time: { t: 'time', need: true, get: (a) => a.time, set: (a, v) => { a.time = v; } }, label: text(60, { clear: true, get: (a) => a.label || undefined, set: (a, v) => { a.label = v || ''; } }),
        days: weekdays({ clear: true, help: 'None: rings once', get: (a) => (a.days || []), set: (a, v) => { a.days = v || []; } }), on: bool({ get: (a) => !!a.on, set: (a, v) => { a.on = v; } }), snooze: choice(SNOOZE, { get: (a) => a.snooze || 10, set: (a, v) => { a.snooze = v; } }) },
      make: (d, g, ctx) => { full(d.alarms, MAX.alarms, 'alarms'); const a = { id: ctx.uid(), time: '', label: '', days: [], snooze: 10, on: true, last: null }; d.alarms.push(a); return a; },
      apply: (a, g) => { if (g.time !== undefined || g.days !== undefined || g.on) a.last = null; }, drop: (d, a) => { d.alarms = d.alarms.filter((x) => x !== a); } },
    // ----- tasks -----
    task: { area: 'tasks', one: 'task', keys: ['events', 'pages'], brief: ['due', 'done', 'priority'],
      rows: (d) => d.events.filter((e) => isTask(e) && !e.board), label, inside: (e) => [e.category], day: (e) => e.start, fields: taskFields,
      make: (d, g, ctx) => newTask(d, ctx, { reminder: g.due && ctx.taskReminder !== '' ? ctx.taskReminder : null }), apply: (e, g, d, ctx) => { setTask(e, g, d, ctx); byNow(e, ctx); }, drop: (d, it) => { dropEv(d, it); } },
    // ----- projects -----
    project: { area: 'boards', one: 'project', keys: ['workspaces', 'events', 'pages'], brief: [],
      rows: (d) => d.workspaces, label: (w) => w.name,
      fields: { name: text(MAX.name, { need: true, set: (w, v) => { w.name = v; } }), about: long(MAX.about, { clear: true, get: (w) => w.about || undefined, set: (w, v) => { if (v) w.about = v; else delete w.about; } }),
        first_board: text(MAX.name, { only: 'create', clear: true, help: 'The board it starts with (left out: “Board”; none: no board)' }) },
      make: (d, g, ctx) => { const w = { id: ctx.uid(), name: '', boards: g.first_board === null ? [] : [{ id: ctx.uid(), name: g.first_board || 'Board', lists: DEFAULT_LISTS.map((n) => ({ id: ctx.uid(), name: n })) }] }; w.docColumns = Pages.cleanColumns(null, ctx.uid); d.workspaces.push(w); return w; },
      drop: (d, w, ctx) => {
        ctx.need('pages', 'edit', 'Deleting a project also deletes its documentation, so “Project documentation” has to allow editing too.');
        const ids = new Set(w.boards.map((b) => b.id)), evs = d.events.filter((e) => ids.has(e.board) || e.roadmap === w.id), pages = d.pages.filter((p) => p.ws === w.id);
        d.workspaces = d.workspaces.filter((x) => x !== w); d.events = d.events.filter((e) => !evs.includes(e)); d.pages = d.pages.filter((p) => p.ws !== w.id);
        return along([[ids.size, 'board'], [evs.filter(isTask).length, 'card'], [evs.filter((e) => !isTask(e)).length, 'milestone'], [pages.length, 'page']], hiddenIn(ctx, d, [...evs.map((e) => ['card', e]), ...pages.map((p) => ['page', p]), ...w.boards.map((b) => ['board', b])]));
      } },
    board: { area: 'boards', one: 'board', keys: ['workspaces', 'events'], brief: ['project', 'lists'],
      rows: (d) => boardsOf(d).map((x) => x.b), label: (b) => b.name, inside: (b, d) => [(boardAt(d, b.id) || { w: {} }).w.id],
      fields: { project: pick(projList, { need: true, get: (b, d) => (boardAt(d, b.id) || { w: {} }).w.name, set: (b, v, d) => { const now = boardAt(d, b.id), to = d.workspaces.find((w) => w.id === v); if (now && now.w === to) return; if (now) { now.w.boards = now.w.boards.filter((x) => x !== b); for (const e of d.events) if (e.board === b.id) delete e.milestone; } to.boards.push(b); } }),
        name: text(MAX.name, { need: true, set: (b, v) => { b.name = v; } }), lists: { t: 'names', max: 40, only: 'create', help: 'Its lists, by name (left out: To Do, In Progress, Done)', get: (b) => b.lists.map((l) => l.name) }, position: int(1, 1000, { get: (b, d) => { const x = boardAt(d, b.id); return x && x.w.boards.indexOf(b) + 1; }, set: (b, v, d) => moveIn(boardAt(d, b.id).w.boards, b, v) }) },
      make: (d, g, ctx) => ({ id: ctx.uid(), name: '', lists: (g.lists || DEFAULT_LISTS).map((n) => ({ id: ctx.uid(), name: n })) }),
      drop: (d, b, ctx) => { const { w } = boardAt(d, b.id), cards = d.events.filter((e) => e.board === b.id), hid = hiddenIn(ctx, d, cards.map((e) => ['card', e])); w.boards = w.boards.filter((x) => x !== b); d.events = d.events.filter((e) => e.board !== b.id); return along([[cards.length, 'card']], hid); } },
    list: { area: 'boards', one: 'list', keys: ['workspaces', 'events'], brief: ['board', 'limit'],
      rows: (d) => boardsOf(d).flatMap((x) => x.b.lists), label: (l) => l.name, inside: (l, d) => { const x = boardsOf(d).find(({ b }) => b.lists.includes(l)); return x ? [x.b.id, x.w.id] : []; },
      fields: { board: pick(boardList, { need: true, only: 'create', get: (l, d) => (boardsOf(d).find(({ b }) => b.lists.includes(l)) || { b: {} }).b.name, set: (l, v, d) => { boardAt(d, v).b.lists.push(l); } }), name: text(MAX.name, { need: true, set: (l, v) => { l.name = v; } }),
        limit: int(1, MAX.limit, { clear: true, help: 'How many cards it should hold at most', get: (l) => l.limit || undefined, set: (l, v) => { l.limit = v; } }), position: int(1, 1000, { get: (l, d) => { const x = boardsOf(d).find(({ b }) => b.lists.includes(l)); return x && x.b.lists.indexOf(l) + 1; }, set: (l, v, d) => moveIn(boardsOf(d).find(({ b }) => b.lists.includes(l)).b.lists, l, v) }) },
      make: (d, g, ctx) => ({ id: ctx.uid(), name: '' }),
      drop: (d, l, ctx) => { const { b } = boardsOf(d).find((x) => x.b.lists.includes(l)), cards = cardsIn(d, b.id, l.id), hid = hiddenIn(ctx, d, cards.map((e) => ['card', e])); b.lists = b.lists.filter((x) => x !== l); d.events = d.events.filter((e) => !cards.includes(e)); return along([[cards.length, 'card']], hid); } },
    card: { area: 'boards', one: 'card', keys: ['events', 'pages'], brief: ['list', 'due', 'done', 'priority'],
      rows: (d) => d.events.filter((e) => isTask(e) && e.board), label, inside: (e, d) => [e.board, e.list, e.milestone, e.category, (boardAt(d, e.board) || { w: {} }).w.id], day: (e) => e.start, fields: taskFields,
      make: (d, g, ctx) => { if (!g.board && !g.list) refuse('Say which board or list the card goes in.'); return newTask(d, ctx, { reminder: g.due && ctx.taskReminder !== '' ? ctx.taskReminder : null }); },
      apply: (e, g, d, ctx) => { setTask(e, g, d, ctx); byNow(e, ctx); }, drop: (d, it) => { dropEv(d, it); } },
    milestone: { area: 'boards', one: 'milestone', keys: ['events', 'pages'], brief: ['project', 'start', 'end', 'reached'],
      rows: (d) => milestones(d), label, inside: (e) => [e.roadmap], day: (e) => e.start,
      fields: { title: text(MAX.title, { need: true, set: (e, v) => { e.title = v; } }), project: pick(projList, { need: true, get: (e, d, ctx) => nameOf(projList(d, ctx), e.roadmap), set: (e, v, d) => { if (e.roadmap && e.roadmap !== v) for (const c of d.events) if (c.milestone === e.id) delete c.milestone; e.roadmap = v; } }),
        start: day({ need: true, get: (e) => dayOf(e.start) }), end: day({ help: 'A later day makes it a phase, drawn as a bar', get: (e) => dayOf(e.end || e.start) }), reached: bool({ get: (e) => !!e.reached, set: (e, v) => { if (v) e.reached = true; else delete e.reached; } }), colour: lookFields.colour, reminder: lookFields.reminder, ...descOf },
      make: (d, g, ctx) => { const e = newEv(ctx, { type: 'event' }); d.events.push(e); return e; }, apply: (e, g, d, ctx) => { if (g.start !== undefined || g.end !== undefined) setWhen(e, { start: g.start, end: g.end, all_day: true }, ctx); byNow(e, ctx); }, drop: (d, it) => { dropEv(d, it); return ' (its cards are kept)'; } },
    // ----- documentation -----
    page: { area: 'pages', one: 'documentation page', keys: ['pages', 'workspaces'], brief: ['project', 'column', 'parent'],
      rows: (d) => d.pages, label: (p) => p.title || 'Untitled page', inside: (p) => [p.ws, p.column, p.parent], text: (p) => `${p.summary} ${T.words(p.html)}`,
      fields: { title: text(MAX.title, { need: true, set: (p, v) => { p.title = v; } }), project: pick(projList, { need: true, only: 'create', get: (p, d, ctx) => nameOf(projList(d, ctx), p.ws) }), description: text(500, { clear: true, get: (p) => p.summary || undefined, set: (p, v) => { p.summary = v || ''; } }),
        column: pick((d, ctx, p, g) => { const w = d.workspaces.find((x) => x.id === ((g && g.project) || (p && p.ws))); return (w ? [w] : d.workspaces.filter((x) => ctx.shared('project', x, d))).flatMap((x) => (x.docColumns || []).map((c) => ({ id: c.id, name: c.name, also: `${x.name} / ${c.name}` }))); }, { get: (p, d) => nameOf((d.workspaces.find((w) => w.id === p.ws) || {}).docColumns || [], p.column) }),
        parent: pick((d, ctx, p, g) => d.pages.filter((x) => x !== p && (!((g && g.project) || (p && p.ws)) || x.ws === ((g && g.project) || p.ws)) && ctx.shared('page', x, d)).map((x) => ({ id: x.id, name: x.title || 'Untitled page' })), { clear: true, help: 'The page it is inside; none for the top', get: (p, d, ctx) => { const u = d.pages.find((x) => x.id === p.parent); return u && ctx.shared('page', u, d) ? u.title || 'Untitled page' : undefined; } }),
        cards: picks((d, ctx, p, g) => (ctx.can('boards', 'read') ? d.events.filter((e) => isTask(e) && e.board && ctx.shared('card', e, d) && (boardAt(d, e.board) || { w: {} }).w.id === (p ? p.ws : g && g.project)).map((e) => ({ id: e.id, name: e.title })) : []), Pages.CARDS_MAX || 200, { help: 'The cards linked to it', get: (p, d, ctx) => { const l = p.cards.filter((c) => { const e = d.events.find((x) => x.id === c); return e && ctx.shared('card', e, d); }); return l.length ? l : undefined; }, set: (p, v, d, ctx) => { const kept = p.cards.filter((c) => { const e = d.events.find((x) => x.id === c); return e && !ctx.shared('card', e, d); }); p.cards = [...new Set([...kept, ...v])]; } }),
        ...richFields(2 * 1024 * 1024, { pages: true }) },
      make: (d, g, ctx) => { const w = d.workspaces.find((x) => x.id === g.project); if (!w.docColumns || !w.docColumns.length) w.docColumns = Pages.cleanColumns(null, ctx.uid);
        const top = (list, k) => list.reduce((m, p) => Math.max(m, p[k] + 1), 0), col = w.docColumns[0].id;
        const p = { id: ctx.uid(), ws: w.id, parent: null, pos: top(d.pages.filter((x) => x.ws === w.id && !x.parent), 'pos'), column: col, order: top(Pages.inColumn(d.pages, w.id, col), 'order'), title: '', summary: '', banner: null, html: '', cards: [], created: ctx.now, updated: ctx.now }; d.pages.push(p); return p; },
      // the rules for the tree and the columns are the page's own (pages.js); they give new objects, so `swapIn` keeps the draft's
      apply: (p, g, d, ctx) => {
        const swapIn = (next) => { const by = new Map(next.map((x) => [x.id, x])); for (const x of d.pages) Object.assign(x, by.get(x.id)); };
        if (g.column) { const w = d.workspaces.find((x) => x.id === p.ws); if (!w.docColumns.some((c) => c.id === g.column)) refuse('That column is in another project.'); swapIn(Pages.toColumn(d.pages, p.id, g.column, null)); }
        if (g.parent !== undefined) { const next = Pages.nest(d.pages, p.id, g.parent, null); if (!next) refuse('A page cannot go inside itself, or inside a page of another project.'); swapIn(next); }
        byNow(p, ctx);
      },
      drop: (d, p) => { const n = Pages.withChildren(d.pages, p.id).size - 1; d.pages = Pages.removePage(d.pages, p.id); return n ? ' (the pages inside it move up)' : ''; } },
    page_column: { area: 'pages', one: 'documentation column', keys: ['pages', 'workspaces'], brief: ['project'],
      rows: (d) => d.workspaces.flatMap((w) => w.docColumns || []), label: (c) => c.name, inside: (c, d) => [(d.workspaces.find((w) => (w.docColumns || []).includes(c)) || {}).id],
      fields: { project: pick(projList, { need: true, only: 'create', get: (c, d) => (d.workspaces.find((w) => (w.docColumns || []).includes(c)) || {}).name, set: (c, v, d) => { const w = d.workspaces.find((x) => x.id === v); w.docColumns = w.docColumns || []; full(w.docColumns, Pages.COLUMNS_MAX || 30, 'columns in one project'); w.docColumns.push(c); } }), name: text(MAX.name, { need: true, set: (c, v) => { c.name = v; } }),
        position: int(1, 30, { get: (c, d) => { const w = d.workspaces.find((x) => (x.docColumns || []).includes(c)); return w && w.docColumns.indexOf(c) + 1; }, set: (c, v, d) => moveIn(d.workspaces.find((x) => (x.docColumns || []).includes(c)).docColumns, c, v) }) },
      make: (d, g, ctx) => ({ id: ctx.uid(), name: '' }),
      drop: (d, c) => { const w = d.workspaces.find((x) => (x.docColumns || []).includes(c)); if (w.docColumns.length < 2) refuse('A project keeps at least one documentation column.'); const r = Pages.removeColumn(d.pages, w.docColumns, w.id, c.id); d.pages = r.pages; w.docColumns = r.columns; return r.moved ? ` (its ${plural(r.moved, 'page')} move to “${r.columns[0].name}”)` : ''; } },
    // ----- notes -----
    sticky_note: { area: 'notes', one: 'sticky note', keys: ['notes', 'links'], brief: ['colour'],
      rows: (d) => d.notes.filter((n) => !n.kind), label: (n) => n.title || T.line(T.words(n.html), 60) || '(empty note)', text: (n) => T.words(n.html),
      fields: { title: text(MAX.note, { clear: true, get: (n) => n.title || undefined, set: (n, v) => { n.title = v || ''; } }), colour: colour({ get: (n) => n.color, set: (n, v) => { n.color = v; } }), ...richFields(4 * 1024 * 1024),
        x: int(-100000, 100000, { get: (n) => n.x, set: (n, v) => { n.x = v; } }), y: int(-100000, 100000, { get: (n) => n.y, set: (n, v) => { n.y = v; } }), width: int(140, 2000, { get: (n) => n.w, set: (n, v) => { n.w = v; } }), height: int(90, 2000, { get: (n) => n.h, set: (n, v) => { n.h = v; } }) },
      make: (d, g, ctx) => { full(d.notes, MAX.notes, 'things on the notes space'); const k = d.notes.length % 6, n = { id: ctx.uid(), title: '', html: '', color: ctx.noteColours[d.notes.length % ctx.noteColours.length], x: Math.round(ctx.centre.x - 120 + k * 24), y: Math.round(ctx.centre.y - 105 + k * 24), w: 240, h: 210, z: d.notes.reduce((m, x) => Math.max(m, x.z || 0), 0) + 1, created: ctx.now, updated: ctx.now }; d.notes.push(n); return n; },
      apply: (n, g, d, ctx) => byNow(n, ctx), drop: (d, n) => { d.notes = d.notes.filter((x) => x !== n); d.links = d.links.filter((l) => l.from !== n.id && l.to !== n.id); } },
    note_link: { area: 'notes', one: 'line between notes', keys: ['links', 'notes'], brief: ['from', 'to'],
      rows: (d) => d.links, label: () => 'a line between two notes',
      fields: (() => { const f = (k) => pick((d, ctx) => d.notes.filter((n) => ctx.shared('sticky_note', n, d)).map((n) => ({ id: n.id, name: KINDS.sticky_note.label(n) })), { need: true, only: 'create', get: (l, d) => { const n = d.notes.find((x) => x.id === l[k]); return n && KINDS.sticky_note.label(n); }, set: (l, v) => { l[k] = v; } }); return { from: f('from'), to: f('to') }; })(),
      make: (d, g, ctx) => { if (g.from === g.to) refuse('A note cannot be joined to itself.'); if (d.links.some((l) => (l.from === g.from && l.to === g.to) || (l.from === g.to && l.to === g.from))) refuse('Those two are joined already.'); const l = { id: ctx.uid(), from: '', to: '' }; d.links.push(l); return l; }, drop: (d, l) => { d.links = d.links.filter((x) => x !== l); } },
    life_note: { area: 'notes', one: 'Life Note', keys: ['life'], brief: ['topic', 'tags', 'pinned'],
      rows: (d) => d.life.posts, label: (p) => p.title || 'Untitled note', inside: (p) => [p.topic], text: (p) => `${(p.tags || []).join(' ')} ${T.words(p.html)}`,
      fields: { title: text(MAX.post, { need: true, set: (p, v) => { p.title = v; } }), topic: pick((d, ctx) => d.life.topics.filter((t) => ctx.shared('topic', t, d)).map((t) => ({ id: t.id, name: t.name })), { get: (p, d) => nameOf(d.life.topics, p.topic), set: (p, v) => { p.topic = v; } }), tags: tags({ get: (p) => ((p.tags || []).length ? p.tags : undefined), set: (p, v) => { p.tags = v; } }), pinned: bool({ get: (p) => !!p.pinned, set: (p, v) => { p.pinned = v; } }), ...richFields(4 * 1024 * 1024) },
      make: (d, g, ctx) => { let t = d.life.topics.find((x) => ctx.shared('topic', x, d)); if (!t) { t = { id: ctx.uid(), name: 'Notes', color: ctx.colours[0] }; d.life.topics.push(t); } const p = { id: ctx.uid(), topic: t.id, title: '', html: '', tags: [], pinned: false, created: ctx.now, updated: ctx.now }; d.life.posts.push(p); return p; },
      apply: (p, g, d, ctx) => byNow(p, ctx), drop: (d, p) => { d.life.posts = d.life.posts.filter((x) => x !== p); return (p.attach || []).length ? ` with ${plural(p.attach.length, 'recording')}` : ''; } },
    topic: { area: 'notes', one: 'Life Notes topic', keys: ['life'], brief: ['colour'],
      rows: (d) => d.life.topics, label: (t) => t.name,
      fields: { name: text(MAX.name, { need: true, set: (t, v, d) => { dupName(d.life.topics, v, t); t.name = v; } }), colour: colour({ get: (t) => t.color, set: (t, v) => { t.color = v; } }) },
      make: (d, g, ctx) => { full(d.life.topics, MAX.topics, 'topics'); const t = { id: ctx.uid(), name: '', color: ctx.colours[d.life.topics.length % ctx.colours.length] }; d.life.topics.push(t); return t; },
      drop: (d, t, ctx) => { const posts = d.life.posts.filter((p) => p.topic === t.id), hid = hiddenIn(ctx, d, posts.map((p) => ['life_note', p])); d.life.topics = d.life.topics.filter((x) => x !== t); d.life.posts = d.life.posts.filter((p) => p.topic !== t.id); return along([[posts.length, 'note']], hid); } },
    // ----- Library -----
    library_item: { area: 'library', one: 'Library item', keys: ['library', 'desktop'], brief: ['shelf', 'tags', 'type'],
      rows: (d) => d.library.items, label: (x) => x.title || 'Untitled', inside: (x) => [x.shelf], text: (x) => (x.tags || []).join(' '),
      fields: { title: text(MAX.title, { need: true, set: (x, v) => { x.title = v; } }), shelf: pick((d, ctx) => d.library.shelves.filter((s) => ctx.shared('shelf', s, d)).map((s) => ({ id: s, name: s })), { get: (x) => x.shelf, set: (x, v) => { x.shelf = v; } }), tags: tags({ get: (x) => ((x.tags || []).length ? x.tags : undefined), set: (x, v) => { x.tags = v; } }),
        type: { t: 'text', only: 'read', help: '“document” is one written in Helium: only those have text here. Files keep theirs to themselves', get: (x) => (x.written ? 'document' : x.ext || 'file') },
        notes: { t: 'names', only: 'read', help: 'Notes kept on it', get: (x) => ((x.notes || []).length ? x.notes.map((n) => (n.where ? `${n.where}: ${n.text}` : n.text)) : undefined) }, add_note: long(2000, { only: 'write', help: 'Adds one note to it', set: (x, v, d, ctx) => { const l = x.notes || []; full(l, MAX.itemNotes, 'notes on one item'); x.notes = [...l, { id: ctx.uid(), where: '', text: v, at: ctx.now }]; } }), ...richFields(4 * 1024 * 1024, { when: (x) => !!x.written }) },
      make: (d, g, ctx) => { const x = { id: ctx.uid(), file: '', written: true, title: '', html: '', ext: 'page', size: 0, shelf: d.library.shelves.includes('Documents') ? 'Documents' : d.library.shelves[0], tags: [], added: ctx.now, updated: ctx.now, pos: null }; d.library.items.push(x); return x; },
      apply: (x, g, d, ctx) => { if (x.written) byNow(x, ctx); }, drop: (d, x) => { d.library.items = d.library.items.filter((y) => y !== x); if (x.file) d.library.trash = [...(d.library.trash || []), x.file]; return x.file ? ' and its file (undo works until Helium is next started)' : ''; } },
    shelf: { area: 'library', one: 'shelf', keys: ['library'], brief: ['bookcase'],
      rows: (d) => d.library.shelves, id: (s) => s, label: (s) => s, names: true,
      fields: { name: text(MAX.name, { need: true, get: (s) => s }), bookcase: pick((d, ctx) => (d.library.cases || []).filter((c) => ctx.shared('bookcase', c, d)).map((c) => ({ id: c.id, name: c.name })), { clear: true, get: (s, d) => ((d.library.cases || []).find((c) => c.shelves.includes(s)) || {}).name }) },
      // a shelf is its name, so changing one is done here on the whole Library; gives back the name it has now
      write: (d, s, g) => {
        const L = d.library, name = g.name === undefined ? s : g.name;
        if (name !== s) {
          if (L.shelves.some((x) => x !== s && x.toLowerCase() === name.toLowerCase())) refuse(`There is already a shelf called “${name}”.`);
          if (s && KEEP_SHELVES.includes(s)) refuse(`“${s}” is one of Helium’s own shelves and keeps its name.`);
          if (s === null) { full(L.shelves, MAX.shelves, 'shelves'); L.shelves.push(name); } else { L.shelves = L.shelves.map((x) => (x === s ? name : x)); for (const x of L.items) if (x.shelf === s) x.shelf = name; for (const c of L.cases || []) c.shelves = c.shelves.map((x) => (x === s ? name : x)); }
        }
        if (g.bookcase !== undefined) { for (const c of L.cases || []) c.shelves = c.shelves.filter((x) => x !== name); const to = (L.cases || []).find((c) => c.id === g.bookcase); if (to) to.shelves.push(name); }
        return name;
      },
      drop: (d, s) => { if (KEEP_SHELVES.includes(s)) refuse(`“${s}” is one of Helium’s own shelves and stays.`); const L = d.library; L.shelves = L.shelves.filter((x) => x !== s); for (const x of L.items) if (x.shelf === s) x.shelf = 'Documents'; for (const c of L.cases || []) c.shelves = c.shelves.filter((x) => x !== s); return ' (its items move to Documents)'; } },
    bookcase: { area: 'library', one: 'bookcase', keys: ['library'], brief: ['shelves'],
      rows: (d) => d.library.cases || [], label: (c) => c.name,
      fields: { name: text(MAX.name, { need: true, set: (c, v, d) => { dupName(d.library.cases, v, c); c.name = v; } }), shelves: { t: 'names', only: 'read', help: 'Put a shelf in one through the shelf', get: (c, d, ctx) => c.shelves.filter((s) => ctx.shared('shelf', s, d)) } },
      make: (d, g, ctx) => { d.library.cases = d.library.cases || []; full(d.library.cases, MAX.cases, 'bookcases'); const c = { id: ctx.uid(), name: '', shelves: [] }; d.library.cases.push(c); return c; }, drop: (d, c) => { d.library.cases = d.library.cases.filter((x) => x !== c); return ' (its shelves are kept)'; } },
    document_template: { area: 'library', one: 'document template', keys: ['library'], brief: [],
      rows: (d) => d.library.templates || [], label: (t) => t.name,
      fields: { name: text(80, { need: true, set: (t, v) => { t.name = v; } }), ...richFields(4 * 1024 * 1024) },
      make: (d, g, ctx) => { d.library.templates = d.library.templates || []; full(d.library.templates, MAX.docTemplates, 'document templates'); const t = { id: ctx.uid(), name: '', html: '' }; d.library.templates.push(t); return t; }, drop: (d, t) => { d.library.templates = d.library.templates.filter((x) => x !== t); } },
    sheet: { area: 'library', one: 'sheet', keys: ['sheets'], brief: ['size'],
      rows: (d) => d.sheets, label: (s) => s.name,
      fields: { name: text(80, { need: true, set: (s, v) => { s.name = v; } }), size: { t: 'text', only: 'read', get: (s) => { const u = Sheet.used(s.cells); return `${u.cols} columns, ${u.rows} rows`; } },
        cells: { t: 'cells', help: 'Only the cells to change: { "A1": "Name", "B2": "=SUM(B3:B9)", "C4": null }. None empties a cell', get: (s) => s.cells, set: (s, v) => { for (const [k, x] of Object.entries(v)) { if (x === '') delete s.cells[k]; else s.cells[k] = x; } if (Object.keys(s.cells).length > MAX.cells) refuse(`A sheet holds up to ${MAX.cells} filled cells.`); } },
        results: { t: 'cells', only: 'read', help: 'What the formulas come to', get: (s) => { const out = {}, v = Sheet.evaluate(s.cells); for (const k of Object.keys(s.cells)) if (s.cells[k].startsWith('=')) out[k] = Sheet.show(v[k]); return Object.keys(out).length ? out : undefined; } },
        chart: { t: 'object', help: '{ "type", "from", "to", "title" }: the cells to draw, such as A1 to B9', shape: { type: choice(CHARTS), from: text(8), to: text(8), title: text(120) }, get: (s) => { const c = s.chart || {}; return c.from ? { type: c.type, from: c.from, to: c.to, title: c.title } : undefined; },
          set: (s, v) => { const c = { type: 'line', from: '', to: '', title: '', ...(s.chart || {}), ...v }; for (const k of ['from', 'to']) { if (c[k] && !Sheet.parseRef(c[k])) refuse(`“${c[k]}” is not a cell.`); c[k] = c[k].toUpperCase(); } s.charts = [...(s.charts || [])]; s.chartAt = Math.min(s.chartAt || 0, Math.max(0, s.charts.length - 1)); s.charts[s.chartAt] = c; s.chart = c; } } },
      make: (d, g, ctx) => { full(d.sheets, MAX.sheets, 'sheets'); const c = { type: 'line', from: '', to: '', title: '' }, s = { id: ctx.uid(), name: '', cells: {}, updated: ctx.now, charts: [c], chartAt: 0, chart: c }; d.sheets.push(s); return s; }, apply: (s, g, d, ctx) => byNow(s, ctx), drop: (d, s) => { d.sheets = d.sheets.filter((x) => x !== s); } },
    // ----- flashcards, habits, templates -----
    deck: { area: 'study', one: 'flashcard deck', keys: ['flash'], brief: ['cards'],
      rows: (d) => d.flash.decks, label: (x) => x.name,
      fields: { name: text(MAX.name, { need: true, set: (x, v, d) => { dupName(d.flash.decks, v, x); x.name = v; } }), cards: { t: 'int', only: 'read', get: (x, d) => d.flash.cards.filter((c) => c.deck === x.id).length } },
      make: (d, g, ctx) => { full(d.flash.decks, MAX.decks, 'decks'); const x = { id: ctx.uid(), name: '' }; d.flash.decks.push(x); return x; }, drop: (d, x, ctx) => { const mine = d.flash.cards.filter((c) => c.deck === x.id), hid = hiddenIn(ctx, d, mine.map((c) => ['flashcard', c])); d.flash.decks = d.flash.decks.filter((y) => y !== x); d.flash.cards = d.flash.cards.filter((c) => c.deck !== x.id); return along([[mine.length, 'card']], hid); } },
    flashcard: { area: 'study', one: 'flashcard', keys: ['flash'], brief: ['deck', 'back', 'due'],
      rows: (d) => d.flash.cards, label: (c) => T.line(c.front, 80), inside: (c) => [c.deck], text: (c) => c.back,
      fields: { deck: pick((d, ctx) => d.flash.decks.filter((x) => ctx.shared('deck', x, d)).map((x) => ({ id: x.id, name: x.name })), { need: true, get: (c, d) => nameOf(d.flash.decks, c.deck), set: (c, v) => { c.deck = v; } }), front: long(MAX.flashText, { need: true, get: (c) => c.front, set: (c, v) => { c.front = v; } }), back: long(MAX.flashText, { need: true, get: (c) => c.back, set: (c, v) => { c.back = v; } }), due: { t: 'day', only: 'read', get: (c) => c.due } },
      make: (d, g, ctx) => { full(d.flash.cards, MAX.flash, 'flashcards'); const c = { id: ctx.uid(), deck: '', front: '', back: '', ...Srs.fresh(ctx.today), created: ctx.now }; d.flash.cards.push(c); return c; }, drop: (d, c) => { d.flash.cards = d.flash.cards.filter((x) => x !== c); } },
    habit: { area: 'study', one: 'habit', keys: ['habits'], brief: ['days', 'streak'],
      rows: (d) => d.habits, label: (h) => h.name,
      fields: { name: text(MAX.name, { need: true, set: (h, v) => { h.name = v; } }), emoji: text(4, { clear: true, get: (h) => h.emoji || undefined, set: (h, v) => { h.emoji = [...(v || '')].slice(0, 2).join(''); } }), days: weekdays({ clear: true, help: 'None: every day', get: (h) => h.days || [], set: (h, v) => { h.days = [...(v || [])].sort(); } }),
        done_days: days({ max: MAX.days, help: 'All the days it was done', get: (h) => h.log, set: (h, v, d, ctx) => { if (v.some((k) => k > ctx.today)) refuse('A habit cannot be done on a day still to come.'); if (v.length && v[0] < h.created) h.created = v[0]; h.log = v; } }), mark_done: days({ max: 366, only: 'write', help: 'Days to tick, leaving the others', set: (h, v, d, ctx) => { if (v.some((k) => k > ctx.today)) refuse('A habit cannot be done on a day still to come.'); if (v.length && v[0] < h.created) h.created = v[0]; h.log = [...new Set([...h.log, ...v])].sort().slice(-MAX.days); } }), streak: { t: 'int', only: 'read', get: (h, d, ctx) => Habits.streak(h, ctx.today) } },
      make: (d, g, ctx) => { full(d.habits, MAX.habits, 'habits'); const h = { id: ctx.uid(), name: '', emoji: '', days: [], created: ctx.today, log: [] }; d.habits.push(h); return h; }, drop: (d, h) => { d.habits = d.habits.filter((x) => x !== h); return h.log.length ? ` with ${plural(h.log.length, 'day')} of history` : ''; } },
    template: { area: 'study', one: 'template', keys: ['templates'], brief: ['kind'],
      rows: (d) => d.templates, label: (t) => t.name,
      fields: (() => { const data = (k, f) => ({ ...f, get: (t) => (t.data[k] === '' || (Array.isArray(t.data[k]) && !t.data[k].length) ? undefined : t.data[k]), set: (t, v) => { t.data[k] = v; } });
        const rich = richFields(200000), key = (t) => (t.kind === 'life' ? 'html' : 'desc');
        const wrap = (f) => ({ ...f, ...(f.get ? { get: (t, d, ctx) => ctx.markdown(t.data[key(t)] || '', false) } : {}), set: (t, v, d, ctx) => { const x = { html: t.data[key(t)] || '' }; f.set(x, v, d, ctx); t.data[key(t)] = x.html; } });
        return { name: text(80, { need: true, set: (t, v) => { t.name = v; } }), kind: choice(TPL_KINDS, { need: true, only: 'create', get: (t) => t.kind }), title: data('title', text(MAX.post)), checklist: data('checklist', { t: 'names', max: 50 }), tags: data('tags', tags()), minutes: data('minutes', int(1, 20160, { help: 'How long, which makes it an event; left out, it is a task' })), priority: data('priority', choice(PRIORITY.slice(0, 4))), text: wrap(rich.text), append_text: wrap(rich.append_text) }; })(),
      make: (d, g, ctx) => { full(d.templates, MAX.templates, 'templates'); const t = { id: ctx.uid(), kind: g.kind, name: '', data: g.kind === 'life' ? { title: '', html: '', tags: [] } : { title: '', type: g.kind === 'card' || !g.minutes ? 'task' : 'event', allDay: !g.minutes, desc: '', checklist: [] } }; d.templates.push(t); return t; }, drop: (d, t) => { d.templates = d.templates.filter((x) => x !== t); } },
    // ----- the Lab -----
    lab_note: { area: 'lab', one: 'Lab notebook entry', keys: ['lab'], brief: ['date', 'tags'],
      rows: (d) => d.lab.notebook, label: (n) => n.title || 'Untitled', day: (n) => n.date, text: (n) => `${n.tags} ${n.body}`,
      fields: { title: text(MAX.title, { need: true, set: (n, v) => { n.title = v; } }), date: day({ get: (n) => n.date, set: (n, v) => { n.date = v; } }), tags: text(200, { clear: true, get: (n) => n.tags || undefined, set: (n, v) => { n.tags = v || ''; } }), text: long(MAX.labText, { clear: true, help: 'Plain text. Replaces all of it', get: (n) => n.body, set: (n, v) => { n.body = v || ''; } }), append_text: long(MAX.labText, { only: 'write', set: (n, v) => { n.body = `${n.body.replace(/\s+$/, '')}\n\n${v}\n`; if (n.body.length > MAX.labText) refuse('That is more than one entry can hold.'); } }) },
      make: (d, g, ctx) => { full(d.lab.notebook, MAX.labNotes, 'notebook entries'); const n = { id: ctx.uid(), title: '', date: ctx.today, tags: '', body: '', updated: ctx.ms, locked: false }; d.lab.notebook.unshift(n); return n; }, apply: (n, g, d, ctx) => { n.updated = ctx.ms; }, drop: (d, n) => { d.lab.notebook = d.lab.notebook.filter((x) => x !== n); } },
    lab_plate: { area: 'lab', one: 'plate', keys: ['lab'], brief: ['colonies', 'dilution', 'volume_ul'],
      rows: (d) => d.lab.plates, label: (p) => p.label || 'Plate',
      fields: { label: text(40, { need: true, get: (p) => p.label, set: (p, v) => { p.label = v; } }), colonies: int(0, 10000000, { clear: true, get: (p) => (p.colonies == null ? undefined : p.colonies), set: (p, v) => { p.colonies = v; } }), dilution: int(0, 12, { help: '6 means 10⁻⁶', get: (p) => p.exp, set: (p, v) => { p.exp = v; } }), volume_ul: { t: 'num', min: 0.1, max: 10000, get: (p) => p.volUl, set: (p, v) => { p.volUl = v; } } },
      make: (d, g, ctx) => { full(d.lab.plates, MAX.plates, 'plates'); const p = { id: ctx.uid(), label: '', colonies: null, exp: 6, volUl: 100 }; d.lab.plates.push(p); return p; }, drop: (d, p) => { d.lab.plates = d.lab.plates.filter((x) => x !== p); } },
    lab_timer: { area: 'lab', one: 'Lab timer', keys: ['lab'], brief: ['seconds', 'running'],
      rows: (d) => d.lab.timers, label: (t) => t.name,
      fields: { name: text(MAX.name, { need: true, set: (t, v) => { t.name = v; } }), seconds: int(1, 604800, { need: true, get: (t) => Math.round(t.ms / 1000), set: (t, v, d, ctx) => { t.ms = v * 1000; t.left = null; t.done = false; if (t.endsAt) t.endsAt = ctx.ms + t.ms; } }), running: bool({ get: (t) => !!t.endsAt && !t.done }) },
      make: (d, g, ctx) => { full(d.lab.timers, MAX.timers, 'timers'); const t = { id: ctx.uid(), name: '', ms: 60000, endsAt: null, left: null, done: false, doneAt: 0 }; if (g.running === undefined) g.running = true; d.lab.timers.push(t); return t; },
      apply: (t, g, d, ctx) => { if (g.running === undefined || g.running === (!!t.endsAt && !t.done)) return; if (g.running) { t.endsAt = ctx.ms + (t.done || t.left == null ? t.ms : t.left); t.left = null; t.done = false; } else { t.left = Math.max(0, t.endsAt - ctx.ms); t.endsAt = null; } }, drop: (d, t) => { d.lab.timers = d.lab.timers.filter((x) => x !== t); } },
    // ----- the Desktop, music links, settings -----
    desktop_icon: { area: 'app', one: 'Desktop icon', keys: ['desktop'], brief: ['type', 'folder'],
      rows: (d) => d.desktop.items, label: (x) => x.name, inside: (x) => [x.parent],
      fields: { name: text(80, { need: true, set: (x, v) => { x.name = v; } }), type: { t: 'text', only: 'read', help: 'Only folders can be added here: programs and web apps are added in Helium', get: (x) => ({ app: 'program', web: 'web app' }[x.kind] || x.kind) }, folder: pick((d, ctx, x) => d.desktop.items.filter((y) => y.kind === 'folder' && y !== x && ctx.shared('desktop_icon', y, d)).map((y) => ({ id: y.id, name: y.name })), { clear: true, get: (x, d) => nameOf(d.desktop.items, x.parent), set: (x, v) => { if (v && x.kind === 'folder') refuse('A folder cannot go inside another.'); x.parent = v; } }) },
      make: (d, g, ctx) => { full(d.desktop.items, MAX.desktop, 'icons'); const x = { id: ctx.uid(), kind: 'folder', name: '', parent: null }; d.desktop.items.push(x); return x; },
      drop: (d, x) => { d.desktop.items = d.desktop.items.filter((y) => y !== x); for (const y of d.desktop.items) if (y.parent === x.id) y.parent = null; return x.kind === 'folder' ? ' (its icons go back on the Desktop)' : ' from the Desktop (the program or file itself stays)'; } },
    music_link: { area: 'app', one: 'music link', keys: ['online'], brief: ['service'],
      rows: (d) => d.online, label: (m) => m.name,
      fields: { link: text(300, { need: true, only: 'create', help: 'A YouTube or Spotify link. Nothing plays or loads until the person presses it' }), name: text(80, { set: (m, v) => { m.name = v; } }), service: { t: 'text', only: 'read', get: (m) => m.kind } },
      make: (d, g, ctx) => { full(d.online, MAX.music, 'music links'); const m = ctx.parseMusic(g.link); if (!m) refuse('That is not a YouTube or Spotify link Helium can play.'); m.id = ctx.uid(); d.online.push(m); return m; }, drop: (d, m) => { d.online = d.online.filter((x) => x !== m); } },
    setting: { area: 'app', one: 'setting', keys: ['settings'], brief: ['value'], fixed: true, // the list and what each may be come from Settings itself (ctx.settings)
      rows: (d, ctx) => ctx.settings, id: (s) => s.key, label: (s) => s.label,
      fields: { value: { t: 'setting', help: 'One of the choices get_item shows for it', get: (s, d) => { const v = d.settings[s.key], o = (s.options || []).find(([x]) => x === v); return s.type === 'cities' ? (Array.isArray(v) ? v.map((c) => String(c).split('|')[0]) : []) : o ? o[1] : v; }, set: (s, v, d) => { d.settings[s.key] = v; } },
        choices: { t: 'names', only: 'read', get: (s) => (s.options ? s.options.map((o) => o[1]) : s.type === 'toggle' ? ['on', 'off'] : s.type === 'cities' ? s.cities.map((c) => c.name) : ['#rrggbb']) } } },
  };
  const AREAS = [['calendar', 'Calendar, reminders and alarms'], ['tasks', 'Tasks'], ['boards', 'Projects, boards and cards'], ['pages', 'Project documentation'], ['notes', 'Sticky notes and Life Notes'], ['library', 'Library and Sheets'], ['study', 'Flashcards, habits and templates'], ['lab', 'Lab notebook, plates and timers'], ['app', 'Desktop icons, music links and settings']];

  const api = { KINDS, AREAS, MAX, boardAt, boardsOf, isDoneList };
  if (node) module.exports = api;
  else root.AssistKinds = api;
})(typeof window !== 'undefined' ? window : globalThis);
