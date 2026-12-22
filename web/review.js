// Year in review (2.8c item 19): counts for one calendar year, worked out from the data file
// alone. Nothing leaves the computer. Pure and unit-tested (test/review.test.js); the page draws it.
(function (root) {
  'use strict';

  const Recur = root.Recur || (typeof require === 'function' ? require('./recurrence.js') : null);
  const Habits = root.Habits || (typeof require === 'function' ? require('./habits.js') : null);
  const MAX_EVENT_HOURS = 24; // one occurrence never counts for more than a day
  const MAX_FOCUS = 600; // as Habits.focusTotals
  const TOP = 5;

  const inYear = (s, y) => typeof s === 'string' && s.slice(0, 4) === String(y);
  const month = (s) => Number(s.slice(5, 7)) - 1;
  const isTask = (e) => e && (e.type === 'task' || e.kind === 'task');
  const repeating = (e) => !!(e.repeat && e.repeat.freq && e.repeat.freq !== 'none');

  function year(data, y) {
    const out = {
      year: y,
      events: { count: 0, hours: 0, byMonth: Array(12).fill(0) },
      tasks: { done: 0, byMonth: Array(12).fill(0) },
      focus: { minutes: 0, sessions: 0, byMonth: Array(12).fill(0), byProject: {} },
      habits: [],
      library: 0,
      notes: { sticky: 0, life: 0 },
      categories: [],
      busiest: null,
    };
    const events = (data.events || []).filter((e) => e && e.start && !e.board);
    const from = new Date(y, 0, 1), to = new Date(y + 1, 0, 1);
    const perDay = new Map(), perCat = new Map();
    for (const o of Recur.allOccurrences(events.filter((e) => !isTask(e)), from, to)) {
      if (o.start < from) continue; // began the year before
      out.events.count++;
      out.events.byMonth[o.start.getMonth()]++;
      if (!o.ev.allDay) out.events.hours += Math.min(MAX_EVENT_HOURS, Math.max(0, (o.end - o.start) / 3600000));
      const k = Recur.fmtDate(o.start);
      perDay.set(k, (perDay.get(k) || 0) + 1);
      if (o.ev.category) perCat.set(o.ev.category, (perCat.get(o.ev.category) || 0) + 1);
    }
    out.events.hours = Math.round(out.events.hours * 10) / 10;
    for (const [day, n] of perDay) if (!out.busiest || n > out.busiest.count || (n === out.busiest.count && day < out.busiest.day)) out.busiest = { day, count: n };
    // tasks: a repeating one counts each day it was ticked; a one-off counts once, in the month it was due
    for (const t of (data.events || []).filter(isTask)) {
      const done = Array.isArray(t.done) ? t.done : [];
      if (repeating(t)) {
        for (const k of done) if (inYear(k, y)) { out.tasks.done++; out.tasks.byMonth[month(k)]++; }
      } else if (done.length) {
        const when = typeof t.start === 'string' ? t.start : typeof t.updated === 'string' ? t.updated : '';
        if (inYear(when, y)) { out.tasks.done++; out.tasks.byMonth[month(when)]++; }
      }
    }
    for (const x of data.focusLog || []) {
      if (!x || !inYear(x.day, y) || !(x.minutes > 0)) continue;
      const m = Math.min(MAX_FOCUS, x.minutes);
      out.focus.minutes += m;
      out.focus.sessions++;
      out.focus.byMonth[month(x.day)] += m;
      if (x.project) out.focus.byProject[x.project] = (out.focus.byProject[x.project] || 0) + m;
    }
    for (const h of data.habits || []) {
      if (!h || !Array.isArray(h.log)) continue;
      const log = h.log.filter((k) => inYear(k, y));
      if (!log.length) continue;
      const created = h.created && h.created > `${y}-01-01` ? h.created : `${y}-01-01`;
      out.habits.push({ name: h.name, emoji: h.emoji || '', days: log.length, best: Habits.best({ ...h, created, log }) });
    }
    out.habits.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
    out.library = ((data.library && data.library.items) || []).filter((i) => i && inYear(i.added, y)).length;
    out.notes.sticky = (data.notes || []).filter((n) => n && inYear(n.created, y)).length;
    out.notes.life = ((data.life && data.life.posts) || []).filter((p) => p && inYear(p.created, y)).length;
    const names = new Map((data.categories || []).map((c) => [c.id, c.name]));
    out.categories = [...perCat].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([id, count]) => ({ id, name: names.get(id) || '(a deleted category)', count }));
    return out;
  }

  /** The years that have anything in them, newest first. */
  function years(data) {
    const ys = new Set();
    const add = (s) => { if (typeof s === 'string' && /^\d{4}/.test(s)) ys.add(Number(s.slice(0, 4))); };
    for (const e of data.events || []) if (e) { add(e.start); if (Array.isArray(e.done)) e.done.forEach(add); }
    for (const x of data.focusLog || []) if (x) add(x.day);
    for (const h of data.habits || []) if (h && Array.isArray(h.log)) h.log.forEach(add);
    for (const i of (data.library && data.library.items) || []) if (i) add(i.added);
    for (const n of data.notes || []) if (n) add(n.created);
    return [...ys].filter((v) => v >= 1970 && v <= 9999).sort((a, b) => b - a);
  }

  const api = { year, years };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Review = api;
})(typeof window !== 'undefined' ? window : globalThis);
