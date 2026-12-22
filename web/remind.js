// Standalone reminders ("remind me at 5pm to call the dentist"): the date logic, kept free of
// the page so it can be unit-tested. A reminder's time is a local wall-clock time
// ('YYYY-MM-DDTHH:MM'), so "every day at 09:00" stays at 09:00 when the clocks change.
//
// When a wall-clock time does not exist (clocks go forward over it) the reminder fires at the
// first moment after the gap; when it happens twice (clocks go back) it fires on the first.
(function (root) {
  'use strict';

  const REPEATS = ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
  const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const DEFAULT_HOUR = 9; // "tomorrow" with no time means 09:00
  const EVENING_HOUR = 20; // "tonight"
  const AFTERNOON_UNTIL = 7; // "at 5" means 17:00, "at 8" means 08:00
  const UNIT_MS = { m: 60000, h: 3600000, d: 86400000, w: 604800000 };
  const MAX_AMOUNT = 10000; // "in 99999999 days" is a typo, not a plan

  const pad = (n) => String(n).padStart(2, '0');
  const fmtLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();

  // 'YYYY-MM-DDTHH:MM' -> parts, or null when it isn't a real date and time
  function parts(at) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(at || '');
    if (!m) return null;
    const [y, mo, d, h, mi] = m.slice(1).map(Number);
    if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo - 1) || h > 23 || mi > 59) return null;
    return { y, mo: mo - 1, d, h, mi };
  }

  // The occurrence of a repeating reminder that falls on a given calendar day/month/year, or
  // null when the pattern has none there. Month ends clamp: "the 31st" fires on the 30th (or
  // 28th/29th) in shorter months, and 29 February fires on the 28th in other years.
  function onDay(p, repeat, y, mo, d) {
    const day = new Date(y, mo, d, p.h, p.mi);
    const dow = new Date(y, mo, d).getDay();
    if (repeat === 'daily') return day;
    if (repeat === 'weekdays') return dow >= 1 && dow <= 5 ? day : null;
    if (repeat === 'weekly') return dow === new Date(p.y, p.mo, p.d).getDay() ? day : null;
    if (repeat === 'monthly') return d === Math.min(p.d, daysIn(y, mo)) ? day : null;
    if (repeat === 'yearly') return mo === p.mo && d === Math.min(p.d, daysIn(y, mo)) ? day : null;
    return null;
  }

  // How far to look for a neighbouring occurrence: the longest gap a pattern can have, in days.
  const REACH = { daily: 2, weekdays: 4, weekly: 8, monthly: 32, yearly: 367 };

  function scan(rem, fromMs, dir) {
    const p = parts(rem.at);
    if (!p) return null;
    const first = new Date(p.y, p.mo, p.d, p.h, p.mi);
    if (rem.repeat === 'none' || !REACH[rem.repeat]) {
      return dir > 0 ? (first.getTime() > fromMs ? first : null) : first.getTime() <= fromMs ? first : null;
    }
    const from = new Date(fromMs);
    for (let i = 0; i <= REACH[rem.repeat]; i++) {
      const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + dir * i);
      const occ = onDay(p, rem.repeat, day.getFullYear(), day.getMonth(), day.getDate());
      if (!occ || occ < first) continue;
      if (dir > 0 ? occ.getTime() > fromMs : occ.getTime() <= fromMs) return occ;
    }
    // looking forward from before the series starts
    return dir > 0 && first.getTime() > fromMs ? first : null;
  }

  // The next time the reminder is due strictly after `afterMs` (a Date), or null.
  const next = (rem, afterMs) => scan(rem, afterMs, 1);
  // The latest time it was due at or before `nowMs`, or null.
  const prev = (rem, nowMs) => scan(rem, nowMs, -1);
  // The occurrence to fire now: the latest one in (lastMs, nowMs], or null. Several missed
  // occurrences (the computer was off for a week) collapse into the latest one.
  function due(rem, lastMs, nowMs) {
    const occ = prev(rem, nowMs);
    return occ && occ.getTime() > lastMs ? occ : null;
  }

  // ---- reading what the user typed: "call mum at 5pm", "in 20 min stretch", "every weekday 8:30 standup"
  function clock(h, mi, ap) {
    h = Number(h); mi = Number(mi || 0);
    if (ap) {
      if (h < 1 || h > 12) return null;
      h = (h % 12) + (ap[0] === 'p' ? 12 : 0);
    }
    return h > 23 || mi > 59 ? null : { h, mi };
  }

  // Returns { text, at: Date | null, repeat }. `at` is null when no time could be read; the
  // caller then asks for one. Words that were understood are taken out of the text.
  function parse(input, now) {
    let s = ' ' + String(input || '').replace(/\s+/g, ' ').trim() + ' ';
    const take = (re, fn) => {
      const m = re.exec(s);
      if (!m) return false;
      if (fn(m) === false) return false;
      s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
      return true;
    };
    let repeat = 'none', date = null, time = null, rel = null, weekday = null;

    take(/ every (week ?day|working day)s? /i, () => { repeat = 'weekdays'; })
      || take(new RegExp(` every (${DAY_NAMES.join('|')})s? `, 'i'), (m) => { repeat = 'weekly'; weekday = DAY_NAMES.indexOf(m[1].toLowerCase()); })
      || take(/ (every day|daily|each day) /i, () => { repeat = 'daily'; })
      || take(/ (every week|weekly) /i, () => { repeat = 'weekly'; })
      || take(/ (every month|monthly) /i, () => { repeat = 'monthly'; })
      || take(/ (every year|yearly|annually) /i, () => { repeat = 'yearly'; });

    take(/ in (\d{1,5}|an?|half an) ?(m|mins?|minutes?|h|hrs?|hours?|d|days?|w|weeks?) /i, (m) => {
      const word = m[1].toLowerCase();
      const n = word === 'half an' ? 0.5 : /^an?$/.test(word) ? 1 : Number(word);
      if (!(n > 0) || n > MAX_AMOUNT) return false;
      rel = n * UNIT_MS[m[2][0].toLowerCase()];
    });

    take(/ (?:on )?(\d{4})-(\d{2})-(\d{2}) /, (m) => {
      const p = parts(`${m[1]}-${m[2]}-${m[3]}T00:00`);
      if (!p) return false;
      date = { y: p.y, mo: p.mo, d: p.d };
    }) || take(new RegExp(` (?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MONTH_NAMES.map((n) => n.slice(0, 3)).join('|')})[a-z]*(?: (\\d{4}))? `, 'i'), (m) => {
      const mo = MONTH_NAMES.findIndex((n) => n.startsWith(m[2].toLowerCase()));
      let y = m[3] ? Number(m[3]) : now.getFullYear();
      const d = Number(m[1]);
      if (d < 1 || d > daysIn(y, mo)) return false;
      // a date already gone this year means next year
      if (!m[3] && new Date(y, mo, d, 23, 59) < now) y++;
      date = { y, mo, d };
    }) || take(/ (today|tonight|tomorrow) /i, (m) => {
      const w = m[1].toLowerCase();
      const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (w === 'tomorrow' ? 1 : 0));
      date = { y: t.getFullYear(), mo: t.getMonth(), d: t.getDate() };
      if (w === 'tonight') time = { h: EVENING_HOUR, mi: 0 };
    }) || take(new RegExp(` (?:on |next )?(${DAY_NAMES.join('|')}) `, 'i'), (m) => { weekday = DAY_NAMES.indexOf(m[1].toLowerCase()); });

    take(/ (?:at |@ ?)?(\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a\.m\.|p\.m\.) /i, (m) => { const c = clock(m[1], m[2], m[3].toLowerCase()); if (!c) return false; time = c; })
      || take(/ (?:at |@ ?)?(\d{1,2}):(\d{2}) /, (m) => { const c = clock(m[1], m[2]); if (!c) return false; time = c; })
      // a bare "at 5" is read as the afternoon for 1 to 7; the preview shows what was understood
      || take(/ (?:at|@) ?(\d{1,2}) /, (m) => { const h = Number(m[1]); const c = clock(h >= 1 && h <= AFTERNOON_UNTIL ? h + 12 : h, 0); if (!c) return false; time = c; })
      || take(/ (?:at )?(noon|midday) /i, () => { time = { h: 12, mi: 0 }; })
      || take(/ (?:at )?midnight /i, () => { time = { h: 0, mi: 0 }; });

    let at = null;
    if (rel != null) {
      at = new Date(now.getTime() + rel);
      at.setSeconds(0, 0);
      if (at.getTime() <= now.getTime()) at = new Date(at.getTime() + 60000); // "in 1 min" late in the minute
    } else if (date || time || weekday != null) {
      const t = time || { h: DEFAULT_HOUR, mi: 0 };
      if (date) at = new Date(date.y, date.mo, date.d, t.h, t.mi);
      else {
        at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), t.h, t.mi);
        if (weekday != null) at = new Date(at.getFullYear(), at.getMonth(), at.getDate() + ((weekday - at.getDay() + 7) % 7), t.h, t.mi);
        // a time already gone today (or this weekday) means the next one
        if (at.getTime() <= now.getTime()) at = new Date(at.getFullYear(), at.getMonth(), at.getDate() + (weekday != null ? 7 : 1), t.h, t.mi);
      }
    } else if (repeat !== 'none') {
      at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, DEFAULT_HOUR, 0);
    }

    const text = s.replace(/^\s*(please )?(remind me|reminder)( that| to| about)?\b[:,]?/i, ' ').replace(/^\s*to\s+/i, ' ')
      .replace(/\s+(at|on|to)\s*$/i, ' ').replace(/\s+/g, ' ').trim();
    return { text, at, repeat };
  }

  const api = { REPEATS, fmtLocal, parts, next, prev, due, parse };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Remind = api;
})(typeof window !== 'undefined' ? window : globalThis);
