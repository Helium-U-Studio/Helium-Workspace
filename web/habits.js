// Habit tracker rules (2.7): which days a habit is due, streaks and the recent rate.
// Pure: dates are 'YYYY-MM-DD' strings in local time, so Node can test it all.
(function (root) {
  'use strict';
  const pad = (n) => String(n).padStart(2, '0');
  const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); }; // noon: DST never moves the day
  const addDays = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return key(d); };
  const valid = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && key(parse(k)) === k;
  // due on this day? `days` lists weekdays (0 Sunday … 6 Saturday); none means every day.
  // Nothing is due before the habit was made.
  const due = (h, k) => k >= h.created && (!h.days || !h.days.length || h.days.includes(parse(k).getDay()));
  const done = (h, k) => h.logSet ? h.logSet.has(k) : h.log.includes(k);
  // the current streak: due days in a row that were done, going back from today. Today only
  // counts once it is done; an undone today does not break the streak yet.
  function streak(h, today, max = 3700) {
    const hh = { ...h, logSet: new Set(h.log) };
    let n = 0, k = today;
    if (due(hh, k) && !done(hh, k)) k = addDays(k, -1);
    for (let i = 0; i < max && k >= h.created; i++, k = addDays(k, -1)) {
      if (!due(hh, k)) continue;
      if (!done(hh, k)) break;
      n++;
    }
    return n;
  }
  // the longest run of due days done
  function best(h) {
    if (!h.log.length) return 0;
    const set = new Set(h.log), last = [...h.log].sort().pop();
    let run = 0, top = 0;
    for (let k = h.created, i = 0; k <= last && i < 3700; k = addDays(k, 1), i++) {
      if (!due(h, k)) continue;
      if (set.has(k)) { run++; top = Math.max(top, run); } else run = 0;
    }
    return top;
  }
  // share of due days done over the last `n` days (today included), 0..1, or null when none were due
  function rate(h, today, n = 30) {
    const set = new Set(h.log);
    let dueN = 0, doneN = 0;
    for (let i = 0, k = today; i < n; i++, k = addDays(k, -1)) {
      if (!due(h, k)) continue;
      dueN++;
      if (set.has(k)) doneN++;
    }
    return dueN ? doneN / dueN : null;
  }
  // tick or untick a day (only days the habit exists on, never the future)
  function toggle(h, k, today) {
    if (!valid(k) || k > today || k < h.created) return h;
    const log = h.log.includes(k) ? h.log.filter((x) => x !== k) : [...h.log, k].sort();
    return { ...h, log: log.slice(-3700) };
  }
  // The focus log (2.7 test 2) as totals for a chart: `n` buckets ending with the one holding
  // `today`. `by` 'day' gives one bucket a day; 'week' gives weeks starting on Monday. Each bucket
  // is { from: 'YYYY-MM-DD', minutes, sessions }; entries with a bad day or minutes are skipped.
  function focusTotals(log, today, n = 14, by = 'day') {
    let start = today;
    if (by === 'week') { const wd = (parse(today).getDay() + 6) % 7; start = addDays(today, -wd); }
    const step = by === 'week' ? 7 : 1;
    const out = [];
    for (let i = n - 1; i >= 0; i--) out.push({ from: addDays(start, -i * step), minutes: 0, sessions: 0 });
    const first = out[0].from, end = addDays(start, step); // end is past the last bucket
    for (const x of Array.isArray(log) ? log : []) {
      if (!x || !valid(x.day) || !(x.minutes > 0) || x.day < first || x.day >= end) continue;
      // the bucket: the last whose start is on or before the day
      let lo = 0, hi = out.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (out[mid].from <= x.day) lo = mid; else hi = mid - 1; }
      out[lo].minutes += Math.min(600, x.minutes);
      out[lo].sessions++;
    }
    return out;
  }

  // Focus time on one project (2.8b) in the week that holds `today`, the week starting on
  // `weekStart` (0 Sunday … 6 Saturday, the app's own setting). Only entries tagged with that
  // project count; minutes are capped like focusTotals'.
  function projectWeek(log, today, project, weekStart = 1) {
    const ws = Number.isInteger(weekStart) && weekStart >= 0 && weekStart <= 6 ? weekStart : 1;
    const from = addDays(today, -((parse(today).getDay() - ws + 7) % 7));
    const to = addDays(from, 7);
    let minutes = 0, sessions = 0;
    if (project) {
      for (const x of Array.isArray(log) ? log : []) {
        if (!x || x.project !== project || !valid(x.day) || !(x.minutes > 0) || x.day < from || x.day >= to) continue;
        minutes += Math.min(600, x.minutes);
        sessions++;
      }
    }
    return { from, minutes, sessions };
  }

  // Habit names from a note's text (2.7 test 2): one per line, with list marks, tick boxes and
  // numbering taken off ("- [ ] Read 20 pages", "☐ Walk", "2. Lab notebook" -> the words).
  // Lines that are too long to be a habit, headings ending in ":" and repeats are left out.
  function fromText(text, max = 20) {
    const out = [], seen = new Set();
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.replace(/^\s*(?:[-*•‣◦▪]+\s*)?(?:\[[ xX✓]?\]\s*)?(?:[☐☑✓✔□■]\s*)?(?:\d{1,3}[.)]\s+)?/u, '').trim();
      if (!line || line.length > 60 || /:$/.test(line)) continue;
      const k = line.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(line);
      if (out.length >= max) break;
    }
    return out;
  }

  const api = { key, addDays, valid, due, streak, best, rate, toggle, focusTotals, projectWeek, fromText };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Habits = api;
})(typeof self !== 'undefined' ? self : this);
