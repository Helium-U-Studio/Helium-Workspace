  // ---------- a chart of the focus log (2.7 test 2) ----------
  // Bars of focus minutes per day (the last 14) or per week (the last 12, weeks from Monday),
  // from state.focusLog via Habits.focusTotals. Drawn as an SVG with a text summary for screen
  // readers and a title on each bar; nothing is kept but the choice of days or weeks.
  const FOCUS_CHART = { day: { n: 14, label: 'Days' }, week: { n: 12, label: 'Weeks' } };
  // svgEl is the notes space's (12-notes-space.js)
  function focusChart({ by = state.settings.focusChartBy === 'week' ? 'week' : 'day', mini = false, onChange } = {}) {
    const n = mini ? 7 : FOCUS_CHART[by].n;
    const today = Habits.key(new Date());
    const data = Habits.focusTotals(state.focusLog, today, n, mini ? 'day' : by);
    const box = el('div', 'fchart' + (mini ? ' mini' : ''));
    const max = Math.max(...data.map((d) => d.minutes), mini ? 25 : 30);
    const W = mini ? 160 : 300, H = mini ? 34 : 110, gap = mini ? 3 : 4, top = mini ? 2 : 14, bottom = mini ? 0 : 16;
    const bw = (W - gap * (n - 1)) / n;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'fchart-svg', role: 'img', preserveAspectRatio: 'none' });
    const total = data.reduce((s, d) => s + d.minutes, 0);
    const name = (d) => (by === 'week' && !mini ? `week of ${new Date(`${d.from}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : new Date(`${d.from}T12:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }));
    svg.setAttribute('aria-label', `Focus minutes, ${mini ? 'the last 7 days' : by === 'week' ? 'the last 12 weeks' : 'the last 14 days'}: ${data.map((d) => `${name(d)} ${d.minutes}`).join(', ')}`);
    data.forEach((d, i) => {
      const h = d.minutes ? Math.max(2, ((H - top - bottom) * d.minutes) / max) : 1;
      const x = i * (bw + gap), y = H - bottom - h;
      const r = svgEl('rect', { x: x.toFixed(1), y: y.toFixed(1), width: bw.toFixed(1), height: h.toFixed(1), rx: Math.min(3, bw / 3), class: 'fchart-bar' + (d.minutes ? '' : ' zero') + (i === n - 1 ? ' now' : '') });
      const t = svgEl('title', {}); t.textContent = `${name(d)}: ${d.minutes} min${d.sessions ? ` in ${plural(d.sessions, 'session')}` : ''}`;
      r.append(t);
      svg.append(r);
      if (!mini && d.minutes && d.minutes === Math.max(...data.map((x) => x.minutes))) {
        const lab = svgEl('text', { x: (x + bw / 2).toFixed(1), y: Math.max(10, y - 3).toFixed(1), class: 'fchart-val', 'text-anchor': 'middle' }); lab.textContent = String(d.minutes); svg.append(lab);
      }
      // a label under the first, the middle and the last bar
      if (!mini && (i === 0 || i === n - 1 || i === Math.floor(n / 2))) {
        const lab = svgEl('text', { x: (x + bw / 2).toFixed(1), y: H - 3, class: 'fchart-lab', 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' });
        lab.textContent = i === n - 1 ? (by === 'week' ? 'This week' : 'Today') : new Date(`${d.from}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
        svg.append(lab);
      }
    });
    if (!mini) {
      const head = el('div', 'fchart-head');
      head.append(el('span', 'fchart-title', 'Focus log'));
      const seg = el('div', 'fchart-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Show by');
      for (const k of ['day', 'week']) {
        const b = el('button', 'fchart-opt' + (k === by ? ' on' : ''), FOCUS_CHART[k].label);
        b.type = 'button'; b.setAttribute('aria-pressed', String(k === by));
        b.onclick = () => { state.settings.focusChartBy = k; save(); if (onChange) onChange(); };
        seg.append(b);
      }
      head.append(seg);
      box.append(head);
    }
    box.append(svg);
    if (!mini) {
      const active = data.filter((d) => d.minutes).length;
      box.append(el('div', 'set-hint fchart-sum', total ? `${total} min in ${by === 'week' ? '12 weeks' : '14 days'} · ${active} ${by === 'week' ? (active === 1 ? 'week' : 'weeks') : active === 1 ? 'day' : 'days'} with focus · ${Math.round(total / n)} min a ${by} on average` : 'No focus sessions in this time yet. Finished sessions show here.'));
    }
    return box;
  }
  window.heliumDiagnostics.mediaInUse = () => mediaInUse(state.settings);
  window.heliumDiagnostics.focusChart = { seed: (log) => { state.focusLog = log; }, open: () => openAlarms(true, 'focus') };
