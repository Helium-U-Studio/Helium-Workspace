// Recurrence + date helpers. Pure functions: loaded by the renderer via <script>
// and by Node for tests via require().
(function (root) {
  'use strict';
  const DAY = 86400000;
  const MAX_ITER = 20000;

  const pad = (n) => String(n).padStart(2, '0');

  // Local wall-clock strings: "YYYY-MM-DDTHH:mm"
  // The same few thousand are asked for again and again (every view, every count), so they are kept
  const known = new Map(), KNOWN_MAX = 20000;
  function parse(s) {
    const was = known.get(s);
    if (was !== undefined) return new Date(was); // each asker gets a date of its own
    const [d, t = '00:00'] = s.split('T');
    const [y, m, dd] = d.split('-').map(Number);
    const [hh, mi] = t.split(':').map(Number);
    const at = new Date(y, m - 1, dd, hh || 0, mi || 0);
    if (known.size >= KNOWN_MAX) known.clear();
    known.set(s, at.getTime());
    return at;
  }
  const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmtTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const fmt = (d) => `${fmtDate(d)}T${fmtTime(d)}`;

  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  // Calendar-day arithmetic that keeps wall-clock time (DST safe)
  const addDays = (d, n) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
  const dayDiff = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
  const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  // Monday-based week start
  const startOfWeek = (d) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));

  // Infinite generator of occurrence start times, beginning at (or a little before) `from`.
  function* starts(ev, from) {
    const s = parse(ev.start);
    const r = ev.repeat || { freq: 'none' };
    const interval = Math.max(1, parseInt(r.interval, 10) || 1);

    switch (r.freq) {
      case 'daily': {
        let k = Math.max(0, Math.floor(dayDiff(s, from) / interval) - 1);
        for (;;) yield addDays(s, k++ * interval);
      }
      case 'weekly': {
        const days = r.byDay && r.byDay.length ? [...new Set(r.byDay)].sort((a, b) => a - b) : [s.getDay()];
        const weekStart = addDays(s, -s.getDay()); // Sunday of the first week, at the event's time
        let w = Math.max(0, Math.floor(dayDiff(weekStart, from) / 7 / interval) - 1);
        for (;;) {
          const base = addDays(weekStart, w++ * 7 * interval);
          for (const wd of days) {
            const d = addDays(base, wd);
            if (d >= s) yield d;
          }
        }
      }
      case 'monthly': {
        const day = s.getDate();
        const monthsAway = (from.getFullYear() - s.getFullYear()) * 12 + from.getMonth() - s.getMonth();
        let k = Math.max(0, Math.floor(monthsAway / interval) - 1);
        for (;;) {
          const tm = s.getMonth() + k++ * interval;
          const y = s.getFullYear() + Math.floor(tm / 12);
          const m = tm % 12;
          // Months without this day (e.g. the 31st) are skipped, like most calendars do
          if (day <= daysInMonth(y, m)) yield new Date(y, m, day, s.getHours(), s.getMinutes());
        }
      }
      case 'yearly': {
        let k = Math.max(0, Math.floor((from.getFullYear() - s.getFullYear()) / interval) - 1);
        for (;;) {
          const y = s.getFullYear() + k++ * interval;
          if (s.getDate() <= daysInMonth(y, s.getMonth()))
            yield new Date(y, s.getMonth(), s.getDate(), s.getHours(), s.getMinutes());
        }
      }
      default:
        yield s;
    }
  }

  // ---------- events pinned to a time zone ----------
  // An event with `tz` (an IANA name such as "America/New_York") keeps its start and end as
  // the clock time *in that zone*. Everything on screen works in real moments, so each
  // occurrence is turned into the moment it happens, which the views then show in local time.
  // Without `tz` an event "floats": 09:00 means 09:00 wherever the computer is, as before.
  const zoneFmt = new Map(); // tz -> formatter, or null when the name is not a zone this system knows
  function zoneFormatter(tz) {
    if (!zoneFmt.has(tz)) {
      let f = null;
      try {
        f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
      } catch { /* not a zone name */ }
      zoneFmt.set(tz, f);
    }
    return zoneFmt.get(tz);
  }
  const validZone = (tz) => typeof tz === 'string' && tz.length > 0 && tz.length <= 64 && !!zoneFormatter(tz);
  // The clock reading in `tz` at the moment `ms`, written as if it were UTC (so plain arithmetic works on it).
  function wallMs(tz, ms) {
    const p = {};
    for (const part of zoneFormatter(tz).formatToParts(new Date(ms))) p[part.type] = Number(part.value);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  }
  const offsetMs = (tz, ms) => wallMs(tz, ms) - Math.floor(ms / 60000) * 60000;
  // The moment a clock reading happens in `tz`. A reading the clocks skip (spring) is moved
  // forward by the size of the jump; a reading that happens twice (autumn) means the first time.
  function zoneToInstant(tz, y, mo, d, h, mi) {
    const wall = Date.UTC(y, mo, d, h, mi);
    const before = wall - offsetMs(tz, wall - DAY); // using the offset in force a day earlier
    const after = wall - offsetMs(tz, wall + DAY); // and the one in force a day later
    if (wallMs(tz, before) === wall) return before;
    if (wallMs(tz, after) === wall) return after;
    return before;
  }
  const fieldsOf = (text) => {
    const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(text || '');
    return m ? [Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0)] : null;
  };
  const isZoned = (ev) => !!(ev && ev.tz && !ev.allDay && fieldsOf(ev.start) && validZone(ev.tz));
  // When an item's own start / end happens, as a real moment (the first occurrence of a series).
  const startOf = (ev) => (isZoned(ev) ? new Date(zoneToInstant(ev.tz, ...fieldsOf(ev.start))) : parse(ev.start));
  const endOf = (ev) => (isZoned(ev) ? new Date(zoneToInstant(ev.tz, ...(fieldsOf(ev.end) || fieldsOf(ev.start)))) : parse(ev.end));
  // The text to store as an item's start or end for a real moment: its own zone's clock time.
  function fmtFor(ev, date) {
    if (!isZoned(ev)) return fmt(date);
    const w = new Date(wallMs(ev.tz, date.getTime()));
    return `${w.getUTCFullYear()}-${pad(w.getUTCMonth() + 1)}-${pad(w.getUTCDate())}T${pad(w.getUTCHours())}:${pad(w.getUTCMinutes())}`;
  }
  function zonedOccurrences(ev, rangeStart, rangeEnd) {
    const sf = fieldsOf(ev.start), ef = fieldsOf(ev.end) || sf;
    const wallLength = Math.max(0, Date.UTC(...ef) - Date.UTC(...sf));
    const day = ev.start.slice(0, 10);
    // The dates are worked out at midday, which no zone's clock change ever touches; the real
    // time of day is put back afterwards, in the event's own zone.
    const midday = { ...ev, start: `${day}T12:00`, end: `${day}T12:00` };
    const r = ev.repeat || {};
    const until = r.freq && r.freq !== 'none' && r.until ? addDays(parse(r.until), 1) : null;
    const skip = new Set(ev.exceptions || []);
    const out = [];
    let i = 0;
    for (const st of starts(midday, new Date(rangeStart - wallLength - 3 * DAY))) {
      if (++i > MAX_ITER || st.getTime() > rangeEnd.getTime() + 2 * DAY || (until && st >= until)) break;
      const key = fmtDate(st); // the date in the event's own zone: what "skip this one" remembers
      if (skip.has(key)) continue;
      const a = zoneToInstant(ev.tz, st.getFullYear(), st.getMonth(), st.getDate(), sf[3], sf[4]);
      const we = new Date(Date.UTC(st.getFullYear(), st.getMonth(), st.getDate(), sf[3], sf[4]) + wallLength);
      const b = Math.max(a, zoneToInstant(ev.tz, we.getUTCFullYear(), we.getUTCMonth(), we.getUTCDate(), we.getUTCHours(), we.getUTCMinutes()));
      const start = new Date(a), end = new Date(b);
      if (start < rangeEnd && (end > rangeStart || start >= rangeStart)) out.push({ ev, start, end, key: ev.id + '|' + key, day: key });
    }
    return out;
  }

  // All occurrences of one event that overlap [rangeStart, rangeEnd)
  function occurrences(ev, rangeStart, rangeEnd) {
    if (isZoned(ev)) return zonedOccurrences(ev, rangeStart, rangeEnd);
    const s = parse(ev.start);
    const dur = Math.max(0, parse(ev.end) - s);
    const r = ev.repeat || {};
    const skip = new Set(ev.exceptions || []);
    if (!r.freq || r.freq === 'none') { // most of them: one date, there or not
      const en = new Date(s.getTime() + dur);
      return s < rangeEnd && (en > rangeStart || s >= rangeStart) && !skip.has(fmtDate(s)) ? [{ ev, start: s, end: en, key: ev.id + '|' + fmtDate(s) }] : [];
    }
    const until = r.until ? addDays(parse(r.until), 1) : null;
    const out = [];
    let i = 0;
    for (const st of starts(ev, new Date(rangeStart - dur - DAY))) {
      if (++i > MAX_ITER || st >= rangeEnd || (until && st >= until)) break;
      const en = new Date(st.getTime() + dur);
      if ((en > rangeStart || st >= rangeStart) && !skip.has(fmtDate(st))) {
        out.push({ ev, start: st, end: en, key: ev.id + '|' + fmtDate(st) });
      }
    }
    return out;
  }

  function allOccurrences(events, rangeStart, rangeEnd) {
    const out = [];
    for (const ev of events) out.push(...occurrences(ev, rangeStart, rangeEnd));
    return out.sort((a, b) => (b.ev.allDay - a.ev.allDay) || (a.start - b.start) || (b.end - a.end));
  }

  // An event or task whose dates can be shown: a `start` that is not a date string is dropped
  // (the item becomes undated); a valid start with a missing or broken `end` gets end = start.
  // Data from a backup or an edited file could otherwise stop every view from drawing.
  const WHEN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;
  function repairWhen(ev) {
    const ok = (v) => typeof v === 'string' && WHEN.test(v) && !Number.isNaN(parse(v).getTime());
    if (!ok(ev.start)) {
      if (ev.start == null && ev.end == null) return ev;
      const rest = { ...ev };
      delete rest.start;
      delete rest.end;
      return rest;
    }
    return ok(ev.end) && parse(ev.end) >= parse(ev.start) ? ev : { ...ev, end: ev.start };
  }

  const api = {
    DAY, pad, parse, repairWhen, fmt, fmtDate, fmtTime, startOfDay, startOfWeek, addDays, dayDiff,
    daysInMonth, sameDay, occurrences, allOccurrences,
    validZone, isZoned, zoneToInstant, startOf, endOf, fmtFor,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Recur = api;
})(typeof window !== 'undefined' ? window : globalThis);
