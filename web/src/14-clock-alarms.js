  // ---------- the clock panel: Alarms · Reminders · Focus · Stopwatch · World clock ----------
  const CLOCK_TABS = [['alarms', 'Alarms'], ['reminders', 'Reminders'], ['focus', 'Focus'], ['stopwatch', 'Stopwatch'], ['world', 'World clock']];
  let clockTab = 'alarms';
  let swFrame = 0;

  function clockSwitch(pop) {
    const sw = el('div', 'views clock-tabs');
    for (const [id, label] of CLOCK_TABS) {
      const b = el('button', clockTab === id ? 'active' : '', label);
      b.onclick = () => { clockTab = id; alarmEdit = null; remindEdit = null; renderAlarms(); };
      sw.append(b);
    }
    // the wheel loops round these too
    sw.addEventListener('wheel', wheelStepper((dir) => {
      const ids = CLOCK_TABS.map((t) => t[0]);
      clockTab = ids[(((ids.indexOf(clockTab) + dir) % ids.length) + ids.length) % ids.length];
      alarmEdit = null;
      remindEdit = null;
      renderAlarms();
    }), { passive: false });
    pop.append(sw);
  }

  // ----- stopwatch (keeps going while the window is hidden; times come from the clock, not a counter)
  const SW = () => state.stopwatch;
  const swElapsed = () => SW().acc + (SW().running ? Date.now() - SW().start : 0);
  function fmtSw(ms, cs = true) {
    const t = Math.max(0, Math.floor(ms / 10));
    const c = t % 100, s = Math.floor(t / 100) % 60, m = Math.floor(t / 6000) % 60, h = Math.floor(t / 360000);
    const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
    return (h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`) + (cs ? `.${String(c).padStart(2, '0')}` : '');
  }
  function renderStopwatch(pop) {
    const box = el('div', 'sw');
    const disp = el('div', 'sw-time', fmtSw(swElapsed()));
    const row = el('div', 'sw-actions');
    const go = el('button', 'btn primary big', SW().running ? 'Stop' : swElapsed() ? 'Resume' : 'Start');
    go.onclick = () => {
      const w = SW();
      if (w.running) { w.acc += Date.now() - w.start; w.running = false; } else { w.start = Date.now(); w.running = true; }
      save(); renderAlarms(); paintClockAlarm();
    };
    const lap = el('button', 'btn big', SW().running ? 'Lap' : 'Reset');
    lap.disabled = !SW().running && !swElapsed();
    lap.onclick = () => {
      const w = SW();
      if (w.running) { const total = swElapsed(); const prev = w.laps.length ? w.laps[0].total : 0; w.laps.unshift({ total, lap: total - prev }); }
      else Object.assign(w, { running: false, start: 0, acc: 0, laps: [] });
      save(); renderAlarms(); paintClockAlarm();
    };
    row.append(lap, go);
    box.append(disp, row);
    if (SW().laps.length) {
      const laps = el('div', 'sw-laps');
      const best = Math.min(...SW().laps.map((l) => l.lap)), worst = Math.max(...SW().laps.map((l) => l.lap));
      SW().laps.forEach((l, i) => {
        const r = el('div', 'sw-lap' + (SW().laps.length > 2 && l.lap === best ? ' best' : SW().laps.length > 2 && l.lap === worst ? ' worst' : ''));
        r.append(el('span', null, `Lap ${SW().laps.length - i}`), el('span', null, fmtSw(l.lap)), el('span', 'set-hint', fmtSw(l.total)));
        laps.append(r);
      });
      box.append(laps);
    }
    pop.append(box);
    cancelAnimationFrame(swFrame);
    const tick = () => {
      if (!disp.isConnected) return;
      disp.textContent = fmtSw(swElapsed());
      if (SW().running) swFrame = requestAnimationFrame(tick);
    };
    if (SW().running) swFrame = requestAnimationFrame(tick);
  }

  // ----- world clock (offline: uses the time-zone rules built into the web view)
  const CITIES = [
    ['London', 'England, UK', 'Europe/London'], ['Manchester', 'England, UK', 'Europe/London'], ['Edinburgh', 'Scotland, UK', 'Europe/London'], ['Dublin', 'Ireland', 'Europe/Dublin'],
    ['Oslo', 'Norway', 'Europe/Oslo'], ['Bergen', 'Norway', 'Europe/Oslo'], ['Stockholm', 'Sweden', 'Europe/Stockholm'], ['Copenhagen', 'Denmark', 'Europe/Copenhagen'], ['Helsinki', 'Finland', 'Europe/Helsinki'], ['Reykjavik', 'Iceland', 'Atlantic/Reykjavik'],
    ['Paris', 'France', 'Europe/Paris'], ['Berlin', 'Germany', 'Europe/Berlin'], ['Amsterdam', 'Netherlands', 'Europe/Amsterdam'], ['Madrid', 'Spain', 'Europe/Madrid'], ['Lisbon', 'Portugal', 'Europe/Lisbon'], ['Rome', 'Italy', 'Europe/Rome'], ['Warsaw', 'Poland', 'Europe/Warsaw'], ['Athens', 'Greece', 'Europe/Athens'], ['Istanbul', 'Turkey', 'Europe/Istanbul'], ['Kyiv', 'Ukraine', 'Europe/Kyiv'],
    ['Moscow', 'Russia', 'Europe/Moscow'], ['Saint Petersburg', 'Russia', 'Europe/Moscow'], ['Kaliningrad', 'Russia', 'Europe/Kaliningrad'], ['Yekaterinburg', 'Russia', 'Asia/Yekaterinburg'], ['Novosibirsk', 'Russia', 'Asia/Novosibirsk'], ['Vladivostok', 'Russia', 'Asia/Vladivostok'],
    ['Mecca', 'Saudi Arabia', 'Asia/Riyadh'], ['Medina', 'Saudi Arabia', 'Asia/Riyadh'], ['Riyadh', 'Saudi Arabia', 'Asia/Riyadh'], ['Dubai', 'United Arab Emirates', 'Asia/Dubai'], ['Doha', 'Qatar', 'Asia/Qatar'], ['Kuwait City', 'Kuwait', 'Asia/Kuwait'], ['Tehran', 'Iran', 'Asia/Tehran'], ['Baghdad', 'Iraq', 'Asia/Baghdad'], ['Jerusalem', 'Israel', 'Asia/Jerusalem'], ['Amman', 'Jordan', 'Asia/Amman'], ['Beirut', 'Lebanon', 'Asia/Beirut'], ['Cairo', 'Egypt', 'Africa/Cairo'],
    ['Lagos', 'Nigeria', 'Africa/Lagos'], ['Nairobi', 'Kenya', 'Africa/Nairobi'], ['Johannesburg', 'South Africa', 'Africa/Johannesburg'], ['Casablanca', 'Morocco', 'Africa/Casablanca'], ['Accra', 'Ghana', 'Africa/Accra'],
    ['Karachi', 'Pakistan', 'Asia/Karachi'], ['Delhi', 'India', 'Asia/Kolkata'], ['Mumbai', 'India', 'Asia/Kolkata'], ['Dhaka', 'Bangladesh', 'Asia/Dhaka'], ['Kathmandu', 'Nepal', 'Asia/Kathmandu'],
    ['Bangkok', 'Thailand', 'Asia/Bangkok'], ['Jakarta', 'Indonesia', 'Asia/Jakarta'], ['Kuala Lumpur', 'Malaysia', 'Asia/Kuala_Lumpur'], ['Singapore', 'Singapore', 'Asia/Singapore'], ['Manila', 'Philippines', 'Asia/Manila'], ['Ho Chi Minh City', 'Vietnam', 'Asia/Ho_Chi_Minh'],
    ['Beijing', 'China', 'Asia/Shanghai'], ['Shanghai', 'China', 'Asia/Shanghai'], ['Hong Kong', 'China', 'Asia/Hong_Kong'], ['Taipei', 'Taiwan', 'Asia/Taipei'], ['Seoul', 'South Korea', 'Asia/Seoul'], ['Tokyo', 'Japan', 'Asia/Tokyo'],
    ['Sydney', 'Australia', 'Australia/Sydney'], ['Melbourne', 'Australia', 'Australia/Melbourne'], ['Perth', 'Australia', 'Australia/Perth'], ['Auckland', 'New Zealand', 'Pacific/Auckland'], ['Honolulu', 'Hawaii, USA', 'Pacific/Honolulu'],
    ['New York', 'USA', 'America/New_York'], ['Washington', 'USA', 'America/New_York'], ['Miami', 'USA', 'America/New_York'], ['Chicago', 'USA', 'America/Chicago'], ['Denver', 'USA', 'America/Denver'], ['Phoenix', 'USA', 'America/Phoenix'], ['Los Angeles', 'USA', 'America/Los_Angeles'], ['Anchorage', 'USA', 'America/Anchorage'],
    ['Toronto', 'Canada', 'America/Toronto'], ['Vancouver', 'Canada', 'America/Vancouver'], ['Mexico City', 'Mexico', 'America/Mexico_City'], ['São Paulo', 'Brazil', 'America/Sao_Paulo'], ['Buenos Aires', 'Argentina', 'America/Argentina/Buenos_Aires'], ['Bogotá', 'Colombia', 'America/Bogota'], ['Lima', 'Peru', 'America/Lima'], ['Santiago', 'Chile', 'America/Santiago'],
  ];
  const HERE = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const offsetFmt = new Map();
  // minutes ahead of UTC in a zone at a moment (summer time included)
  function tzOffset(tz, date = new Date()) {
    let f = offsetFmt.get(tz);
    if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }); offsetFmt.set(tz, f); }
    const name = (f.formatToParts(date).find((p) => p.type === 'timeZoneName') || {}).value || 'GMT';
    const m = name.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0)) : 0;
  }
  const changeCache = new Map();
  // the next time this zone's clocks go forward or back (within a year), found by searching
  function nextClockChange(tz) {
    const c = changeCache.get(tz);
    if (c !== undefined && (!c || c.at > Date.now())) return c;
    const now = Date.now(), here = tzOffset(tz, new Date(now));
    let lo = null;
    for (let d = 1; d <= 371; d += 7) if (tzOffset(tz, new Date(now + d * 864e5)) !== here) { lo = now + (d - 7) * 864e5; break; }
    let res = null;
    if (lo !== null) {
      let a = Math.max(now, lo), b = lo + 7 * 864e5;
      while (b - a > 60e3) { const mid = (a + b) / 2; if (tzOffset(tz, new Date(mid)) === here) a = mid; else b = mid; }
      const after = tzOffset(tz, new Date(b));
      res = { at: b, shift: after - here };
    }
    changeCache.set(tz, res);
    return res;
  }
  const hasSummerTime = (tz) => { const y = new Date().getFullYear(); return tzOffset(tz, new Date(y, 0, 15)) !== tzOffset(tz, new Date(y, 6, 15)); };
  const inSummerTime = (tz) => { const y = new Date().getFullYear(); return hasSummerTime(tz) && tzOffset(tz) === Math.max(tzOffset(tz, new Date(y, 0, 15)), tzOffset(tz, new Date(y, 6, 15))); };
  const fmtOffset = (min) => `UTC${min >= 0 ? '+' : '−'}${Math.floor(Math.abs(min) / 60)}${Math.abs(min) % 60 ? ':' + String(Math.abs(min) % 60).padStart(2, '0') : ''}`;
  function cityTime(tz, date = new Date()) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
  }
  function cityDayWord(tz) {
    const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    const there = f.format(new Date()), here = R.fmtDate(new Date());
    return there === here ? 'Today' : there > here ? 'Tomorrow' : 'Yesterday';
  }
  function diffText(tz) {
    const d = tzOffset(tz) - tzOffset(HERE);
    if (!d) return 'Same time as here';
    const h = Math.abs(d) / 60;
    return `${Number.isInteger(h) ? h : h.toFixed(1)} h ${d > 0 ? 'ahead' : 'behind'}`;
  }
  function worldCard(c, opts = {}) {
    const [name, country, tz] = c;
    const card = el('div', 'wc');
    const left = el('div', 'wc-left');
    left.append(el('div', 'wc-name', name), el('div', 'set-hint', `${country} · ${cityDayWord(tz)} · ${diffText(tz)}`));
    const dst = el('div', 'wc-dst');
    if (hasSummerTime(tz)) {
      const ch = nextClockChange(tz);
      dst.textContent = `${inSummerTime(tz) ? 'Summer time' : 'Winter time'} (${fmtOffset(tzOffset(tz))})` +
        (ch ? ` · clocks go ${ch.shift > 0 ? 'forward' : 'back'} ${Math.abs(ch.shift) / 60} h on ${new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'short' }).format(new Date(ch.at))}` : '');
    } else dst.textContent = `${fmtOffset(tzOffset(tz))} · no summer time`;
    left.append(dst);
    card.append(left, el('div', 'wc-time', cityTime(tz)));
    if (opts.onRemove) {
      const x = el('button', 'icon-btn wc-x', '✕');
      x.title = `Remove ${name}`;
      x.onclick = opts.onRemove;
      card.append(x);
    }
    return card;
  }
  const savedCities = () => (state.settings.worldClocks || []).map((k) => CITIES.find((c) => `${c[0]}|${c[2]}` === k)).filter(Boolean);
  function renderWorld(pop) {
    const list = el('div', 'wc-list');
    const here = CITIES.find((c) => c[2] === HERE) || ['Here', HERE.replace(/_/g, ' '), HERE];
    const mine = worldCard([`${here[0]} (here)`, here[1], HERE]);
    mine.classList.add('here');
    list.append(mine);
    for (const c of savedCities()) {
      list.append(worldCard(c, { onRemove: () => {
        const gone = `${c[0]}|${c[2]}`;
        state.settings.worldClocks = state.settings.worldClocks.filter((k) => k !== gone);
        if (state.settings.cityFaces) delete state.settings.cityFaces[gone]; // its clock face goes with it
        save(); renderAlarms();
      } }));
    }
    pop.append(list);
    const add = el('div', 'wc-add');
    const inp = el('input', 'plain-input');
    inp.placeholder = 'Add a city (e.g. Tokyo, Oslo, Mecca)';
    inp.setAttribute('list', 'wc-cities');
    const dl = el('datalist');
    dl.id = 'wc-cities';
    for (const c of CITIES) { const o = el('option'); o.value = `${c[0]}, ${c[1]}`; dl.append(o); }
    const pick = () => {
      const v = inp.value.trim().toLowerCase();
      if (!v) return;
      const c = CITIES.find((x) => `${x[0]}, ${x[1]}`.toLowerCase() === v) || CITIES.find((x) => x[0].toLowerCase() === v) || CITIES.find((x) => x[0].toLowerCase().startsWith(v));
      if (!c) return toast('That city isn’t in the list yet. Try a nearby big city.');
      const key = `${c[0]}|${c[2]}`;
      state.settings.worldClocks = [...new Set([...(state.settings.worldClocks || []), key])];
      save(); renderAlarms();
    };
    inp.addEventListener('change', pick);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); pick(); } });
    add.append(inp, dl);
    pop.append(add, el('div', 'set-hint wc-note', 'Works offline: times, summer and winter time come from the time-zone rules built into Windows.'));
    pop.append(meetingPlanner([[`${here[0]} (here)`, here[1], HERE], ...savedCities()]));
  }

  // ----- meeting-time planner (2.8c item 18): your day's hours, and what each is in the other cities
  const meetUI = { day: null };
  const MEET_START = [6, 7, 8, 9, 10, 11, 12], MEET_END = [14, 15, 16, 17, 18, 19, 20, 21, 22];
  function meetingPlanner(cities) {
    const box = el('section', 'mt-box');
    box.setAttribute('aria-label', 'Plan a meeting across time zones');
    box.append(el('h3', 'mt-h', 'Plan a meeting'));
    if (cities.length < 2) { box.append(el('p', 'set-hint', 'Add a city above to see which hours work for both of you.')); return box; }
    const hours = state.settings.meetingHours && MEET_START.includes(state.settings.meetingHours.start) && MEET_END.includes(state.settings.meetingHours.end) ? state.settings.meetingHours : { start: 9, end: 17 };
    const bar = el('div', 'mt-bar');
    const day = el('input', 'plain-input mt-day'); day.type = 'date'; day.value = meetUI.day || R.fmtDate(new Date()); day.setAttribute('aria-label', 'Day of the meeting');
    const sel = (opts, v, label) => { const s = el('select', 'al-snooze'); s.setAttribute('aria-label', label); for (const h of opts) s.append(new Option(`${String(h).padStart(2, '0')}:00`, String(h))); s.value = String(v); return s; };
    const from = sel(MEET_START, hours.start, 'Working hours start'), to = sel(MEET_END, hours.end, 'Working hours end');
    bar.append(day, el('span', 'set-hint', 'working hours'), from, el('span', 'set-hint', 'to'), to);
    const list = el('div', 'mt-list');
    list.setAttribute('role', 'list');
    const note = el('p', 'set-hint mt-note');
    const cityName = (tz) => (cities.find((c) => c[2] === tz) || [tz])[0].replace(' (here)', '');
    const paint = () => {
      meetUI.day = day.value;
      const zones = [...new Set(cities.map((c) => c[2]))];
      const sl = Meeting.slots(day.value, zones, Number(from.value), Number(to.value));
      list.replaceChildren();
      for (const s of sl) {
        if (s.skipped) { list.append(el('div', 'mt-row skipped', `${String(s.h).padStart(2, '0')}:00 · the clocks skip this hour here`)); continue; }
        const b = el('button', 'mt-row' + (s.all ? ' all' : ''));
        b.type = 'button';
        b.setAttribute('role', 'listitem');
        b.append(el('span', 'mt-here', `${String(s.h).padStart(2, '0')}:00`));
        for (const zz of s.zones) {
          if (zz.tz === HERE) continue;
          const c = el('span', 'mt-z' + (zz.working ? ' work' : ''), `${cityName(zz.tz)} ${String(zz.h).padStart(2, '0')}:${String(zz.mi).padStart(2, '0')}${zz.dayShift > 0 ? ' +1' : zz.dayShift < 0 ? ' −1' : ''}`);
          b.append(c);
        }
        b.title = s.all ? 'Working hours for everyone. Press to make an event at this time.' : 'Press to make an event at this time';
        b.onclick = () => {
          const lines = s.zones.filter((zz) => zz.tz !== HERE).map((zz) => `${cityName(zz.tz)}: ${zz.day} ${String(zz.h).padStart(2, '0')}:${String(zz.mi).padStart(2, '0')}`);
          openAlarms(false);
          openEditor(null, { type: 'event', start: s.at, end: new Date(s.at.getTime() + evLen()), allDay: false, title: 'Meeting', notes: `Times there:\n${lines.join('\n')}` });
        };
        list.append(b);
      }
      const n = sl.filter((s) => s.all).length;
      note.textContent = n ? `${n} hour${n === 1 ? '' : 's'} in everyone's working hours (highlighted). Press an hour to make an event.` : 'No hour is in everyone\'s working hours that day. Press any hour to make an event anyway.';
    };
    day.onchange = paint;
    const keep = () => { state.settings.meetingHours = { start: Number(from.value), end: Number(to.value) }; save(); paint(); };
    from.onchange = keep; to.onchange = keep;
    box.append(bar, note, list);
    paint();
    return box;
  }

  // ---------- alarms ----------
  // Click the clock (or press A) to set alarms. Each has a time, a label and either no days (rings
  // once) or the weekdays it repeats on. They ring while the app is open or sitting in the tray:
  // the window comes to the front with Snooze / Dismiss, and the chime is made by the Rust engine.
  const ALARM_DAYS = [1, 2, 3, 4, 5, 6, 0]; // Monday first
  const DAY_LETTER = { 0: 'S', 1: 'M', 2: 'T', 3: 'W', 4: 'T', 5: 'F', 6: 'S' };
  const DAY_SHORT = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' };
  let ringing = null; // { alarm, since }
  let snoozes = []; // { alarm, at }
  let alarmEdit = null; // the alarm being edited in the panel, or a fresh one

  const alarmAt = (a, day) => {
    const [h, m] = a.time.split(':').map(Number);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
  };
  const alarmRepeat = (a) => {
    const d = [...(a.days || [])].sort();
    if (!d.length) return 'Once';
    if (d.length === 7) return 'Every day';
    if (d.join() === '1,2,3,4,5') return 'Weekdays';
    if (d.join() === '0,6') return 'Weekends';
    return ALARM_DAYS.filter((x) => d.includes(x)).map((x) => DAY_SHORT[x]).join(', ');
  };
  // when an alarm next goes off (within the coming week)
  function nextRing(a, from = new Date()) {
    if (!a.on) return null;
    for (let i = 0; i < 8; i++) {
      const day = R.addDays(R.startOfDay(from), i);
      const at = alarmAt(a, day);
      if (at <= from) continue;
      if (a.days && a.days.length && !a.days.includes(at.getDay())) continue;
      return at;
    }
    return null;
  }
  function untilText(at) {
    const mins = Math.max(1, Math.round((at - Date.now()) / MIN));
    if (mins < 60) return `in ${mins} min`;
    const h = Math.floor(mins / 60), m = mins % 60;
    return h < 24 ? `in ${h} h${m ? ` ${m} min` : ''}` : `${DAY_SHORT[at.getDay()]} ${R.fmtTime(at)}`;
  }
  function soonestAlarm() {
    let best = null;
    for (const a of state.alarms) {
      const at = nextRing(a);
      if (at && (!best || at < best.at)) best = { a, at };
    }
    for (const s of snoozes) if (!best || s.at < best.at) best = { a: s.alarm, at: new Date(s.at), snoozed: true };
    return best;
  }
  function paintClockAlarm() {
    const box = $('#clock-alarm');
    if (!box) return;
    const next = soonestAlarm();
    box.hidden = !next;
    if (next) {
      $('#clock-alarm-time').textContent = R.fmtTime(next.at);
      $('#clock').title = `Next alarm: ${next.a.label || 'Alarm'}, ${untilText(next.at)}${next.snoozed ? ' (snoozed)' : ''} · click for alarms (A)`;
    } else $('#clock').title = 'Alarms (A)';
  }

  function checkAlarms() {
    const now = new Date();
    if (ringing) {
      if (now - ringing.since > 10 * MIN) stopRinging(); // gives up after 10 minutes
      return;
    }
    const due = snoozes.find((s) => s.at <= now);
    if (due) {
      snoozes = snoozes.filter((s) => s !== due);
      return ring(due.alarm);
    }
    for (const a of state.alarms) {
      if (!a.on) continue;
      const at = alarmAt(a, now);
      if (now < at) continue;
      if (a.days && a.days.length && !a.days.includes(at.getDay())) continue;
      const key = `${R.fmtDate(at)} ${a.time}`;
      if (a.last === key) continue;
      const late = now - at;
      if (late > 60 * MIN) continue; // long past (set after the time, or the app wasn't running)
      a.last = key;
      if (!a.days || !a.days.length) a.on = false; // a one-off alarm switches itself off
      save();
      if (late > 2 * MIN) {
        // the computer was asleep or the app was busy: say so rather than ringing late
        if (api) api.notify({ title: `Missed alarm: ${a.label || 'Alarm'}`, body: `It was set for ${a.time}.` });
        paintClockAlarm();
        continue;
      }
      return ring(a);
    }
  }

  function ring(a) {
    ringing = { alarm: a, since: new Date() };
    ambHold('alarm', true); // the ambient mix waits until the alarm is dismissed
    $('#ar-time').textContent = a.time;
    $('#ar-label').textContent = PV.on ? PV_GENERIC : (a.label || 'Alarm'); // Stream privacy: no label while on
    $('#ar-snooze').textContent = `Snooze ${a.snooze || 10} min`;
    $('#alarm-ring').hidden = false;
    document.body.classList.add('alarm-ringing');
    $('#ar-dismiss').focus();
    if (api) api.alarmRing(`⏰ ${a.label || 'Alarm'}`, `It’s ${a.time}. Open Helium Workspace to snooze or dismiss.`).catch(() => {});
    paintClockAlarm();
    if (!$('#alarm-pop').hidden) renderAlarms();
  }
  function stopRinging(snoozeMins) {
    if (!ringing) return;
    const a = ringing.alarm;
    ringing = null;
    ambHold('alarm', false);
    $('#alarm-ring').hidden = true;
    document.body.classList.remove('alarm-ringing');
    if (api) api.alarmStop().catch(() => {});
    if (snoozeMins) {
      snoozes.push({ alarm: a, at: Date.now() + snoozeMins * MIN });
      toast(`Snoozed until ${R.fmtTime(new Date(Date.now() + snoozeMins * MIN))}.`);
    }
    paintClockAlarm();
    if (!$('#alarm-pop').hidden) renderAlarms();
  }

  function openAlarms(show, tab) {
    if (PANE) return paneAsk('openAlarms', show, tab);
    if (tab) clockTab = tab;
    const pop = $('#alarm-pop');
    pop.hidden = show === undefined ? !pop.hidden : !show;
    if (!pop.hidden) {
      openMusic(false);
      const r = $('#clock').getBoundingClientRect();
      pop.style.top = `${r.bottom + 8}px`;
      pop.style.left = `${Math.max(8, Math.min(window.innerWidth - 400, r.right - 390))}px`;
      alarmEdit = null;
      remindEdit = null;
      renderAlarms();
    }
  }

  function renderAlarms() {
    const pop = $('#alarm-pop');
    pop.replaceChildren();
    clockSwitch(pop);
    if (clockTab === 'reminders') return renderReminders(pop);
    if (clockTab === 'focus') return renderFocus(pop);
    if (clockTab === 'stopwatch') return renderStopwatch(pop);
    if (clockTab === 'world') return renderWorld(pop);
    const head = el('div', 'mp-head');
    const now = el('div', 'mp-now');
    const next = soonestAlarm();
    now.append(el('div', 'mp-title', 'Alarms'), el('div', 'set-hint', next ? `Next: ${next.a.label || 'Alarm'} ${untilText(next.at)}${next.snoozed ? ' (snoozed)' : ''}` : 'Rings while Helium Workspace is open or in the tray'));
    head.append(now);
    pop.append(head);

    if (alarmEdit) return pop.append(alarmEditor());

    if (snoozes.length) {
      for (const s of snoozes) {
        const row = el('div', 'al-row snoozed');
        row.append(el('div', 'al-time', R.fmtTime(new Date(s.at))), el('div', 'al-info', `${s.alarm.label || 'Alarm'} · snoozed`));
        const x = el('button', 'icon-btn', '✕');
        x.title = 'Cancel the snooze';
        x.onclick = () => { snoozes = snoozes.filter((y) => y !== s); paintClockAlarm(); renderAlarms(); };
        row.append(x);
        pop.append(row);
      }
    }
    if (!state.alarms.length) pop.append(el('p', 'set-hint al-empty', 'No alarms yet.'));
    const sorted = state.alarms.filter((a) => !pvGone(a.id, a.label)).sort((a, b) => a.time.localeCompare(b.time)); // a word rule hides a label while Private is on
    for (const a of sorted) {
      const row = el('div', 'al-row' + (a.on ? '' : ' off'));
      const sw = el('input', 'al-switch');
      sw.type = 'checkbox';
      sw.checked = !!a.on;
      sw.title = a.on ? 'Turn off' : 'Turn on';
      sw.onchange = () => { a.on = sw.checked; save(); paintClockAlarm(); renderAlarms(); };
      const info = el('button', 'al-main');
      info.title = 'Edit';
      const when = a.on && nextRing(a);
      info.append(el('span', 'al-time', a.time), el('span', 'al-info', `${a.label || 'Alarm'} · ${alarmRepeat(a)}${when ? ' · ' + untilText(when) : ''}`));
      info.onclick = () => { alarmEdit = { ...a, days: [...(a.days || [])] }; renderAlarms(); };
      row.append(sw, info);
      pop.append(row);
    }
    const add = el('button', 'btn primary al-add', '+ Add alarm');
    add.onclick = () => {
      const t = new Date(Date.now() + 60 * MIN);
      alarmEdit = { id: null, time: `${String(t.getHours()).padStart(2, '0')}:00`, label: '', days: [], on: true, snooze: 10 };
      renderAlarms();
    };
    pop.append(add);
  }

  function alarmEditor() {
    const a = alarmEdit;
    const box = el('div', 'al-edit');
    const time = el('input', 'al-time-input');
    time.type = 'time';
    time.value = a.time;
    time.required = true;
    const label = el('input', 'plain-input');
    label.placeholder = 'Label (e.g. Wake up)';
    label.maxLength = 60;
    label.value = a.label || '';
    const days = el('div', 'al-days');
    for (const d of ALARM_DAYS) {
      const b = el('button', 'al-day' + (a.days.includes(d) ? ' on' : ''), DAY_LETTER[d]);
      b.type = 'button';
      b.title = DAY_SHORT[d];
      b.onclick = () => {
        a.days = a.days.includes(d) ? a.days.filter((x) => x !== d) : [...a.days, d];
        b.classList.toggle('on', a.days.includes(d));
        hint.textContent = a.days.length ? `Repeats: ${alarmRepeat(a)}` : 'No days picked: rings once';
      };
      days.append(b);
    }
    const hint = el('div', 'set-hint', a.days.length ? `Repeats: ${alarmRepeat(a)}` : 'No days picked: rings once');
    const snooze = el('select', 'al-snooze');
    for (const m of [5, 10, 15, 20]) snooze.append(new Option(`Snooze ${m} min`, String(m)));
    snooze.value = String(a.snooze || 10);
    const test = el('button', 'btn ghost', 'Test');
    test.type = 'button';
    test.title = 'Ring it now so you can hear it';
    test.onclick = () => ring({ ...a, time: time.value || a.time, label: label.value.trim() || 'Test alarm' });
    const foot = el('div', 'al-foot');
    const cancel = el('button', 'btn ghost', 'Cancel');
    cancel.onclick = () => { alarmEdit = null; renderAlarms(); };
    const saveBtn = el('button', 'btn primary', 'Save');
    saveBtn.onclick = () => {
      if (!/^\d{2}:\d{2}$/.test(time.value)) return toast('Pick a time for the alarm.');
      const data = { time: time.value, label: label.value.trim(), days: a.days, snooze: Number(snooze.value), on: true, last: null };
      if (a.id) Object.assign(state.alarms.find((x) => x.id === a.id) || {}, data);
      else state.alarms.push({ id: uid(), ...data });
      alarmEdit = null;
      save();
      paintClockAlarm();
      renderAlarms();
      const saved = soonestAlarm();
      if (saved) toast(`Alarm set for ${data.time}${data.days.length ? ` (${alarmRepeat(data)})` : ''}.`);
    };
    foot.append(test, el('div', 'spacer'));
    if (a.id) {
      const del = el('button', 'btn danger', 'Delete');
      del.onclick = () => {
        state.alarms = state.alarms.filter((x) => x.id !== a.id);
        snoozes = snoozes.filter((s) => s.alarm.id !== a.id);
        alarmEdit = null;
        save();
        paintClockAlarm();
        renderAlarms();
      };
      foot.append(del);
    }
    foot.append(cancel, saveBtn);
    box.append(time, label, days, hint, snooze, foot);
    setTimeout(() => time.focus(), 0);
    return box;
  }

  function wireAlarms() {
    $('#clock').onclick = (e) => { e.stopPropagation(); openAlarms(); };
    $('#clock').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAlarms(); } };
    document.addEventListener('mousedown', (e) => {
      if (!$('#alarm-pop').hidden && !e.target.closest('#alarm-pop, #clock')) openAlarms(false);
    });
    $('#ar-dismiss').onclick = () => stopRinging();
    $('#ar-snooze').onclick = () => stopRinging(ringing ? ringing.alarm.snooze || 10 : 10);
    // checked every second, even while the window is hidden in the tray
    setInterval(checkAlarms, 1000);
    setInterval(paintClockAlarm, 30000);
    paintClockAlarm();
  }

