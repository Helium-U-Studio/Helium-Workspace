// iCalendar (.ics) export and import, so items can be shared with any calendar app
// (Apple Calendar, Google Calendar, Outlook) or with another copy of this app.
// Pure functions: loaded by the renderer via <script> and by Node for tests.
(function (root) {
  'use strict';
  const R = typeof module === 'object' && module.exports ? require('./recurrence.js') : root.Recur;
  const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const FREQS = { DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly' };
  const p = R.pad;

  const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const unesc = (s) => String(s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  const dOnly = (d) => `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
  const dTime = (d) => `${dOnly(d)}T${p(d.getHours())}${p(d.getMinutes())}00`;
  const utc = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  function fold(line) {
    const out = [];
    while (line.length > 73) { out.push(line.slice(0, 73)); line = ' ' + line.slice(73); }
    out.push(line);
    return out.join('\r\n');
  }

  // opts: { name, tz, catName(ev) }
  function toICS(items, opts = {}) {
    const fileTzp = opts.tz ? `;TZID=${opts.tz}` : '';
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Calendar App//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    if (opts.name) L.push('X-WR-CALNAME:' + esc(opts.name));
    const stamp = utc(new Date());
    for (const ev of items) {
      const task = ev.type === 'task';
      const done = task && !(ev.repeat && ev.repeat.freq && ev.repeat.freq !== 'none') && (ev.done || []).length > 0;
      let desc = ev.notes || '';
      if (task && ev.checklist && ev.checklist.length) {
        desc += (desc ? '\n\n' : '') + ev.checklist.map((i) => `[${i.done ? 'x' : ' '}] ${i.text}`).join('\n');
      }
      const common = ['UID:' + (ev.uid || ev.id + '@calendar-app'), 'DTSTAMP:' + stamp];
      if (desc) common.push('DESCRIPTION:' + esc(desc));
      const cat = opts.catName && opts.catName(ev);
      if (cat) common.push('CATEGORIES:' + esc(cat));
      if (task) common.push('X-CALAPP-TYPE:TASK');

      if (!ev.start) {
        // undated task: only a to-do can represent it
        L.push('BEGIN:VTODO', ...common, 'SUMMARY:' + esc(ev.title));
        if (done) L.push('STATUS:COMPLETED');
        L.push('END:VTODO');
        continue;
      }
      const s = R.parse(ev.start), e = R.parse(ev.end);
      // an event pinned to a time zone goes out with that zone's name, so other calendars place it correctly
      const zoned = R.isZoned(ev);
      const tzp = zoned ? `;TZID=${ev.tz}` : fileTzp;
      // Dated tasks go out as events too: most calendar apps ignore to-dos in shared files.
      L.push('BEGIN:VEVENT', ...common, 'SUMMARY:' + esc((task ? (done ? 'Done: ' : 'Task: ') : '') + ev.title));
      if (ev.allDay) {
        L.push('DTSTART;VALUE=DATE:' + dOnly(s), 'DTEND;VALUE=DATE:' + dOnly(R.addDays(R.startOfDay(e), 1)));
      } else {
        L.push(`DTSTART${tzp}:${dTime(s)}`, `DTEND${tzp}:${dTime(e)}`);
      }
      const r = ev.repeat || {};
      if (r.freq && r.freq !== 'none') {
        let rule = `RRULE:FREQ=${r.freq.toUpperCase()};INTERVAL=${Math.max(1, parseInt(r.interval, 10) || 1)}`;
        if (r.freq === 'weekly' && r.byDay && r.byDay.length) rule += ';BYDAY=' + r.byDay.map((d) => DAYS[d]).join(',');
        if (r.until) {
          const u = R.parse(r.until);
          rule += ';UNTIL=' + (ev.allDay ? dOnly(u) : utc(zoned ? new Date(R.zoneToInstant(ev.tz, u.getFullYear(), u.getMonth(), u.getDate(), 23, 59) + 59000) : new Date(u.getFullYear(), u.getMonth(), u.getDate(), 23, 59, 59)));
        }
        L.push(rule);
        for (const k of ev.exceptions || []) {
          const d = R.parse(k);
          L.push(ev.allDay ? 'EXDATE;VALUE=DATE:' + dOnly(d) : `EXDATE${tzp}:${dOnly(d)}T${p(s.getHours())}${p(s.getMinutes())}00`);
        }
      }
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }

  function parseDate(value) {
    let m = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
    if (m) return { d: new Date(+m[1], +m[2] - 1, +m[3]), allDay: true };
    m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$/.exec(value);
    if (!m) return null;
    const a = [+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)];
    // Z = UTC, converted to this computer's time. Times with a named zone are kept as wall-clock times.
    return { d: m[7] ? new Date(Date.UTC(...a)) : new Date(...a), allDay: false };
  }

  // Returns { name, items } where items are partial records the app completes
  function fromICS(text) {
    const lines = String(text).replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
    const items = [];
    let name = '', cur = null;
    for (const line of lines) {
      const m = /^([A-Za-z0-9-]+)((?:;[^:]*)?):(.*)$/.exec(line);
      if (!m) continue;
      const key = m[1].toUpperCase(), val = m[3];
      if (key === 'BEGIN' && /^(VEVENT|VTODO)$/i.test(val)) { cur = { kind: val.toUpperCase(), ex: [] }; continue; }
      if (key === 'END' && cur && val.toUpperCase() === cur.kind) { const it = build(cur); if (it) items.push(it); cur = null; continue; }
      if (!cur) { if (key === 'X-WR-CALNAME') name = unesc(val); continue; }
      if (key === 'EXDATE') cur.ex.push(...val.split(','));
      else if (!(key in cur)) { cur[key] = val; if (m[2]) cur[`${key};`] = m[2]; } // the parameters, for TZID (2.8c)
    }
    return { name, items };
  }

  function build(c) {
    const task = c.kind === 'VTODO' || c['X-CALAPP-TYPE'] === 'TASK';
    let title = unesc(c.SUMMARY || '').trim() || '(No title)';
    let done = /^COMPLETED$/i.test(c.STATUS || '');
    if (c['X-CALAPP-TYPE'] === 'TASK') {
      if (/^Done: /.test(title)) { done = true; title = title.slice(6); }
      else title = title.replace(/^Task: /, '');
    }
    const item = { type: task ? 'task' : 'event', title, notes: unesc(c.DESCRIPTION || ''), uid: c.UID || null, done, repeat: { freq: 'none' }, exceptions: [] };
    const st = parseDate((task && c.DUE) || c.DTSTART || c.DUE || '');
    if (!st) {
      if (!task) return null; // an event without a start is unusable
      return { ...item, start: null, end: null, allDay: true };
    }
    const s = st.d;
    let e;
    if (task) {
      e = st.allDay ? new Date(s.getFullYear(), s.getMonth(), s.getDate(), 23, 59) : new Date(s.getTime() + 30 * 60000);
    } else {
      const en = parseDate(c.DTEND || '');
      if (st.allDay) {
        const lastDay = en && en.d > s ? R.addDays(en.d, -1) : s; // DTEND is exclusive for all-day events
        e = new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate(), 23, 59);
      } else {
        e = en && en.d > s ? en.d : new Date(s.getTime() + 60 * 60000);
      }
    }
    item.start = R.fmt(s);
    item.end = R.fmt(e);
    item.allDay = st.allDay;
    // 2.8c: a time with a named zone keeps that zone, so it shows at the right time here and moves
    // with that zone's clock changes. The wall-clock fields were read as written, so they stay.
    const tzid = tzidOf(c[(task && c.DUE) ? 'DUE;' : c.DTSTART ? 'DTSTART;' : 'DUE;']);
    if (tzid && !st.allDay && !/Z$/.test((task && c.DUE) || c.DTSTART || '')) {
      if (R.validZone(tzid)) {
        item.tz = tzid;
        const endTz = tzidOf(c['DTEND;']);
        // an end written in another zone (rare) is replaced by the same length in the start's zone
        if (!task && endTz && endTz !== tzid) item.end = R.fmt(new Date(s.getTime() + Math.max(0, e - s)));
      } else item.unknownZone = tzid;
    }

    if (c.RRULE) {
      const r = {};
      c.RRULE.split(';').forEach((kv) => { const [k, v] = kv.split('='); r[k.toUpperCase()] = v; });
      const freq = FREQS[(r.FREQ || '').toUpperCase()];
      if (freq) {
        item.repeat = { freq, interval: Math.max(1, parseInt(r.INTERVAL, 10) || 1) };
        if (freq === 'weekly' && r.BYDAY) {
          const days = r.BYDAY.split(',').map((d) => DAYS.indexOf(d.replace(/^[+-]?\d+/, '').toUpperCase())).filter((d) => d >= 0);
          if (days.length) item.repeat.byDay = [...new Set(days)].sort();
        }
        const u = r.UNTIL && parseDate(r.UNTIL);
        if (u) item.repeat.until = R.fmtDate(u.d);
        item.exceptions = c.ex.map((x) => parseDate(x.trim())).filter(Boolean).map((x) => R.fmtDate(x.d));
      }
    }
    return item;
  }

  // TZID from a property's parameters (";TZID=Europe/London;VALUE=DATE-TIME"); quotes allowed
  function tzidOf(params) {
    const m = /;TZID=("?)([^";:]+)\1/i.exec(params || '');
    return m ? m[2].trim() : '';
  }

  const api = { toICS, fromICS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Ics = api;
})(typeof window !== 'undefined' ? window : globalThis);
