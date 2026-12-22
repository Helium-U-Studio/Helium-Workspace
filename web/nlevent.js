// Natural-language events (2.8c item 15): "lunch with Sam friday 1pm", "revision 2-4pm tomorrow",
// "dentist 3 jan 9:30 for 45 min", "trip 3 jan to 6 jan", "football every tuesday 7pm".
// Pure and unit-tested (test/nlevent.test.js). The date and time words are read by the reminder
// parser (remind.js), so both understand the same phrases; this file adds what only events have:
// an end (a time range, "for 45 min", a range of days) and "all day".
//
// Returns { title, start, end, allDay, repeat, error }. `error` is 'no-when' when no date or
// time was found (the page then opens the full editor instead of guessing) or 'ends-first'.
(function (root) {
  'use strict';

  const Remind = root.Remind || (typeof require === 'function' ? require('./remind.js') : null);
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MON = `(${MONTHS.join('|')})[a-z]*`;
  const ORD = '(?:st|nd|rd|th)?';
  const TO = '(?:-|–|to|until|till)';
  const AFTERNOON_UNTIL = 7; // a bare "from 1 to 3" is the afternoon, as "at 5" is in remind.js
  const NIGHT_FROM = 18; // "10pm-2am" or "22:00-01:00" end the next day; other backwards ranges are refused
  const NIGHT_UNTIL = 6;
  const MAX_MINUTES = 7 * 24 * 60;

  const monthIndex = (w) => MONTHS.indexOf(w.slice(0, 3).toLowerCase());
  const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();

  function to24(h, mi, ap) {
    h = Number(h); mi = Number(mi || 0);
    if (!(h >= 0 && h <= 23) || !(mi >= 0 && mi <= 59)) return null;
    if (ap) {
      if (h < 1 || h > 12) return null;
      const pm = /^p/i.test(ap);
      h = (h % 12) + (pm ? 12 : 0);
    }
    return { h, mi };
  }

  // "2-4pm", "11-1pm", "1pm to 3pm", "13:00-15:30", "from 1 to 3"
  function timeRange(m) {
    const [, from, h1, m1, a1, h2, m2, a2] = m;
    if (!a1 && !a2 && m1 == null && m2 == null && !from) return null; // "3-6" alone could be anything
    let s, e;
    if (a2 && !a1) {
      e = to24(h2, m2, a2);
      s = to24(h1, m1, a2);
      const other = /^p/i.test(a2) ? 'am' : 'pm';
      if (s && e && s.h * 60 + s.mi >= e.h * 60 + e.mi) s = to24(h1, m1, other); // "11-1pm" is 11 am
    } else if (a1 && !a2) {
      s = to24(h1, m1, a1);
      e = to24(h2, m2, a1);
      if (s && e && s.h * 60 + s.mi >= e.h * 60 + e.mi) e = to24(h2, m2, /^p/i.test(a1) ? 'am' : 'pm');
    } else if (a1 && a2) {
      s = to24(h1, m1, a1); e = to24(h2, m2, a2);
    } else {
      const bare = (h) => (m1 == null && m2 == null && Number(h) >= 1 && Number(h) <= AFTERNOON_UNTIL ? Number(h) + 12 : Number(h));
      s = to24(bare(h1), m1); e = to24(bare(h2), m2);
    }
    return s && e ? { s, e } : null;
  }

  function hasClock(text) {
    return /\d[:.]\d{2}\b/.test(text) || /\d ?(am|pm|a\.m\.|p\.m\.)/i.test(text) || /(^| )(at|@) ?\d/i.test(text)
      || /\b(noon|midday|midnight|tonight)\b/i.test(text) || /\bin (\d+|an?|half an) ?(m|mins?|minutes?|h|hrs?|hours?)\b/i.test(text);
  }

  const REPEAT = {
    none: () => ({ freq: 'none' }),
    daily: () => ({ freq: 'daily', interval: 1 }),
    weekdays: () => ({ freq: 'weekly', interval: 1, byDay: [1, 2, 3, 4, 5] }),
    weekly: (d) => ({ freq: 'weekly', interval: 1, byDay: [d.getDay()] }),
    monthly: () => ({ freq: 'monthly', interval: 1 }),
    yearly: () => ({ freq: 'yearly', interval: 1 }),
  };

  function parse(input, now, opts = {}) {
    const minutes = Number.isFinite(opts.defaultMinutes) && opts.defaultMinutes > 0 ? opts.defaultMinutes : 60;
    let s = ' ' + String(input || '').replace(/\s+/g, ' ').trim() + ' ';
    const take = (re, fn) => {
      const m = re.exec(s);
      if (!m) return false;
      const keep = fn(m);
      if (keep === false) return false;
      s = s.slice(0, m.index) + (typeof keep === 'string' ? keep : ' ') + s.slice(m.index + m[0].length);
      return true;
    };
    let allDay = false, endDay = null, range = null, dur = null;

    take(/ all[ -]?day /i, () => { allDay = true; });

    // a range of days: "3 jan to 6 jan", "30 dec - 2 jan 2027", "3-6 jan", "from 3 to 6 jan"
    take(new RegExp(` (?:from )?(\\d{1,2})${ORD} (?:of )?${MON}(?: (\\d{4}))? ${TO} (\\d{1,2})${ORD} (?:of )?${MON}(?: (\\d{4}))? `, 'i'), (m) => {
      endDay = { d: Number(m[4]), mo: monthIndex(m[5]), y: m[6] ? Number(m[6]) : null };
      allDay = true;
      return ` ${m[1]} ${m[2]}${m[3] ? ' ' + m[3] : m[6] ? ' ' + m[6] : ''} `;
    }) || take(new RegExp(` (?:from )?(\\d{1,2})${ORD} ?${TO} ?(\\d{1,2})${ORD} (?:of )?${MON}(?: (\\d{4}))? `, 'i'), (m) => {
      endDay = { d: Number(m[2]), mo: monthIndex(m[3]), y: m[4] ? Number(m[4]) : null };
      allDay = true;
      return ` ${m[1]} ${m[3]}${m[4] ? ' ' + m[4] : ''} `;
    });

    // a range of times, given to the reminder parser as its start ("at 14:00")
    take(/ (from )?(\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a\.m\.|p\.m\.)? ?(?:-|–|to|until|till) ?(\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a\.m\.|p\.m\.)? /i, (m) => {
      const r = timeRange(m);
      if (!r) return false;
      range = r;
      return ` at ${String(r.s.h).padStart(2, '0')}:${String(r.s.mi).padStart(2, '0')} `;
    });

    // "for 45 min", "for 2 hours", "for an hour", "for 1.5 h", "for 1h30", "for 2 hours 15 minutes"
    take(/ for (\d+)h ?(\d{1,2}) ?(?:m|mins?|minutes?)? /i, (m) => { dur = Number(m[1]) * 60 + Number(m[2]); })
      || take(/ for (\d+(?:\.\d+)?|an?|one|half an) ?(hours?|hrs?|h|minutes?|mins?|m)(?: (?:and )?(\d{1,2}) ?(?:minutes?|mins?|m))? /i, (m) => {
        const w = m[1].toLowerCase();
        const n = w === 'half an' ? 0.5 : /^(an?|one)$/.test(w) ? 1 : Number(w);
        dur = Math.round(/^h/i.test(m[2]) ? n * 60 + Number(m[3] || 0) : n);
      });
    if (dur != null && !(dur > 0 && dur <= MAX_MINUTES)) dur = null;

    const clockGiven = range != null || hasClock(s);
    const r = Remind.parse(s.trim(), now);
    let title = r.text.replace(/\s+(from|for)$/i, '').trim();
    title = title ? title[0].toUpperCase() + title.slice(1) : '';
    if (!r.at) return { title, start: null, end: null, allDay: false, repeat: REPEAT.none(), error: 'no-when' };

    if (allDay || !clockGiven) {
      const start = new Date(r.at.getFullYear(), r.at.getMonth(), r.at.getDate(), 0, 0);
      let last = start;
      if (endDay && endDay.mo >= 0) {
        let y = endDay.y || start.getFullYear();
        if (endDay.d < 1 || endDay.d > daysIn(y, endDay.mo)) return { title, start: null, end: null, allDay: true, repeat: REPEAT.none(), error: 'no-when' };
        last = new Date(y, endDay.mo, endDay.d, 0, 0);
        if (last < start && !endDay.y) { y++; last = new Date(y, endDay.mo, endDay.d, 0, 0); } // "30 dec to 2 jan"
        if (last < start) return { title, start, end: null, allDay: true, repeat: REPEAT.none(), error: 'ends-first' };
      }
      const end = new Date(last.getFullYear(), last.getMonth(), last.getDate(), 23, 59);
      return { title, start, end, allDay: true, repeat: (REPEAT[r.repeat] || REPEAT.none)(start), error: null };
    }

    const start = r.at;
    let end;
    if (range) {
      end = new Date(start.getFullYear(), start.getMonth(), start.getDate(), range.e.h, range.e.mi);
      if (end <= start) {
        if (start.getHours() >= NIGHT_FROM && range.e.h <= NIGHT_UNTIL) end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1, range.e.h, range.e.mi);
        else return { title, start, end: null, allDay: false, repeat: REPEAT.none(), error: 'ends-first' };
      }
    } else {
      end = new Date(start.getTime() + (dur || minutes) * 60000); // elapsed time, right across the clocks changing
    }
    return { title, start, end, allDay: false, repeat: (REPEAT[r.repeat] || REPEAT.none)(start), error: null };
  }

  const api = { parse, timeRange, hasClock };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NLEvent = api;
})(typeof window !== 'undefined' ? window : globalThis);
