// Meeting-time planner (2.8c item 18): for one day, the hour slots of this computer's own clock,
// and what each slot is in every other zone, with the slots that fall in working hours
// everywhere. Offline: it uses the time-zone rules built into the web view (Intl). Pure and
// unit-tested (test/meeting.test.js), so summer time changes can be checked.
(function (root) {
  'use strict';

  const fmts = new Map();
  function fmt(tz) {
    let f = fmts.get(tz);
    if (!f) {
      f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      fmts.set(tz, f);
    }
    return f;
  }

  /** The wall-clock date and time of an instant in a zone: { day: 'YYYY-MM-DD', h, mi }. */
  function wall(tz, date) {
    const p = {};
    for (const x of fmt(tz).formatToParts(date)) p[x.type] = x.value;
    return { day: `${p.year}-${p.month}-${p.day}`, h: Number(p.hour) % 24, mi: Number(p.minute) };
  }

  function validZone(tz) {
    try { fmt(tz); return true; } catch { return false; }
  }

  /**
   * Slots for `dayKey` ('YYYY-MM-DD') on this computer's clock, one per hour.
   * Each slot: { h, at (Date) | null, skipped, zones: [{ tz, day, h, mi, dayShift, working }], all }.
   * `skipped` marks the hour the clocks jump over (no such time here); `all` is true when the
   * slot is in working hours ([start, end) in each zone's own time) in every zone.
   */
  function slots(dayKey, zones, start = 9, end = 17) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey || '');
    if (!m) return [];
    const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
    const noon = new Date(y, mo, d, 12, 0);
    if (noon.getFullYear() !== y || noon.getMonth() !== mo || noon.getDate() !== d) return []; // not a real date
    const list = zones.filter(validZone);
    const out = [];
    for (let h = 0; h < 24; h++) {
      const at = new Date(y, mo, d, h, 0);
      const skipped = at.getHours() !== h || at.getDate() !== d;
      if (skipped) { out.push({ h, at: null, skipped: true, zones: [], all: false }); continue; }
      const zs = list.map((tz) => {
        const w = wall(tz, at);
        const shift = w.day === dayKey ? 0 : w.day > dayKey ? 1 : -1;
        const mins = w.h * 60 + w.mi;
        return { tz, day: w.day, h: w.h, mi: w.mi, dayShift: shift, working: mins >= start * 60 && mins < end * 60 };
      });
      out.push({ h, at, skipped: false, zones: zs, all: zs.length > 0 && zs.every((z) => z.working) });
    }
    return out;
  }

  const api = { slots, wall, validZone };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Meeting = api;
})(typeof window !== 'undefined' ? window : globalThis);
