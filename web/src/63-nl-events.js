  // ---------- natural-language events (2.8c item 15) ----------
  // "lunch with Sam friday 1pm" in the Calendar's Add an event box, or "> event …" in Ctrl+K.
  // Reading the words is web/nlevent.js (pure, tested); this file shows what was understood and
  // makes the event in the same shape the editor saves. With no date or time it opens the editor
  // with the words as the title instead of guessing.
  const NL_MAX = 200; // characters accepted in the box

  function nlRead(text) {
    return NLEvent.parse(String(text || '').slice(0, NL_MAX), new Date(), { defaultMinutes: evLen() / MIN });
  }

  const NL_REPEAT = { daily: 'every day', monthly: 'every month', yearly: 'every year' };
  function nlRepeatText(rep, start) {
    if (!rep || rep.freq === 'none') return '';
    if (rep.freq === 'weekly') return rep.byDay && rep.byDay.length === 5 && !rep.byDay.includes(0) && !rep.byDay.includes(6) ? 'every weekday' : `every ${start.toLocaleDateString(undefined, { weekday: 'long' })}`;
    return NL_REPEAT[rep.freq] || '';
  }

  // one line saying what Enter will do
  function nlSummary(r) {
    if (r.error === 'no-when') return r.title ? `No day or time found: Enter opens the editor for “${r.title}”.` : '';
    if (r.error === 'ends-first') return 'That ends before it starts.';
    const d = (x) => x.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(x.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
    let when;
    if (r.allDay) when = R.startOfDay(r.start).getTime() === R.startOfDay(r.end).getTime() ? `${d(r.start)}, all day` : `${d(r.start)} to ${d(r.end)}, all day`;
    else when = R.startOfDay(r.start).getTime() === R.startOfDay(r.end).getTime() ? `${d(r.start)}, ${tm(r.start)} to ${tm(r.end)}` : `${d(r.start)} ${tm(r.start)} to ${d(r.end)} ${tm(r.end)}`;
    const rep = nlRepeatText(r.repeat, r.start);
    return `“${r.title || '(No title)'}” · ${when}${rep ? ` · ${rep}` : ''}`;
  }

  // makes the event; returns true when it was made (false: the editor was opened, or nothing)
  function nlCreate(text) {
    const r = nlRead(text);
    if (r.error === 'ends-first') { toast('That ends before it starts.'); return false; }
    if (r.error) {
      if (!r.title) return false;
      openEditor(null, { ...defaultSlot(state.cursor, 'event'), title: r.title });
      return false;
    }
    const before = snapshot();
    const now = new Date().toISOString();
    const item = {
      id: uid(), type: 'event', title: r.title || '(No title)',
      start: R.fmt(r.start), end: R.fmt(r.end), allDay: r.allDay,
      color: null, category: null, repeat: r.repeat, reminder: null,
      notes: '', desc: '', attach: [], exceptions: [], created: now, updated: now,
    };
    state.events.push(item);
    save();
    state.cursor = R.startOfDay(r.start);
    render();
    undoable(`Added “${item.title}”`, before);
    return true;
  }

  function nlWire() {
    const input = $('#nl-input'), prev = $('#nl-preview');
    if (!input || input.dataset.wired) return;
    input.dataset.wired = '1';
    input.maxLength = NL_MAX;
    const paint = () => {
      const t = input.value.trim();
      prev.textContent = t ? nlSummary(nlRead(t)) : '';
      prev.hidden = !t;
    };
    input.addEventListener('input', paint);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        if (!input.value.trim()) return;
        const made = nlCreate(input.value);
        if (made) { input.value = ''; paint(); }
      } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); input.value = ''; paint(); input.blur(); }
    });
    paint();
  }
  window.heliumDiagnostics.nlRead = (text) => { const r = nlRead(text); return { ...r, start: r.start && R.fmt(r.start), end: r.end && R.fmt(r.end), summary: nlSummary(r) }; };
