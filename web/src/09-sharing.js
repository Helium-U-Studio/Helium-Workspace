  // ---------- sharing ----------
  const fullDay = (d) => `${DOW_SHORT_JS[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
  function absWhen(ev, occ) {
    if (!ev.start) return 'No due date';
    const rep = isRepeating(ev) && occ && occ.start;
    const s = rep ? occ.start : R.startOf(ev);
    const e = rep ? occ.end : R.endOf(ev);
    if (isTask(ev)) return `Due ${fullDay(s)}${ev.allDay ? '' : ', ' + tm(s)}`;
    if (ev.allDay) {
      const last = new Date(e - 1);
      return R.sameDay(s, last) ? `${fullDay(s)} · All day` : `${fullDay(s)} – ${fullDay(last)}`;
    }
    return R.sameDay(s, new Date(e - 1))
      ? `${fullDay(s)}, ${tm(s)} – ${tm(e)}`
      : `${fullDay(s)} ${tm(s)} – ${fullDay(e)} ${tm(e)}`;
  }
  function repeatText(ev) {
    if (!isRepeating(ev)) return '';
    const r = ev.repeat, n = r.interval || 1;
    let t = n === 1 ? `Repeats ${r.freq}` : `Repeats every ${n} ${UNIT[r.freq]}s`;
    if (r.freq === 'weekly' && r.byDay && r.byDay.length) {
      t += ' on ' + [1, 2, 3, 4, 5, 6, 0].filter((d) => r.byDay.includes(d)).map((d) => DOW_SHORT_JS[d]).join(', ');
    }
    if (r.until) t += ` until ${fullDay(R.parse(r.until))}`;
    return t;
  }
  function shareText(ev, occ) {
    const lines = [`${isTask(ev) ? '☐' : '📅'} ${ev.title}`, absWhen(ev, occ)];
    if (repeatText(ev)) lines.push(repeatText(ev));
    const ck = (isTask(ev) && ev.checklist) || [];
    if (ev.notes) lines.push('', ev.notes);
    if (ck.length) lines.push('', ...ck.map((i) => `${i.done ? '☑' : '☐'} ${i.text}`));
    return lines.join('\n');
  }
  const safeName = (s) => (String(s).replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'calendar');
  const toIcs = (items, name) =>
    window.Ics.toICS(items, { name, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, catName: (e) => (catOf(e) || {}).name });

  // Draws the share card: a picture of the item that pastes straight into a chat
  function drawShareCard(cv, ev, occ) {
    const c = cv.getContext('2d');
    const W = cv.width, H = cv.height, font = '"Segoe UI", system-ui, -apple-system, sans-serif';
    const wrap = (text, maxW, maxLines) => {
      const out = [];
      let line = '';
      for (const word of String(text).split(/\s+/)) {
        const t = line ? line + ' ' + word : word;
        if (c.measureText(t).width <= maxW || !line) line = t;
        else { out.push(line); line = word; }
      }
      if (line) out.push(line);
      if (out.length > maxLines) {
        out.length = maxLines;
        out[maxLines - 1] += '…';
      }
      return out.map((l) => { while (c.measureText(l).width > maxW && l.length > 2) l = l.slice(0, -2) + '…'; return l; });
    };
    c.fillStyle = '#111318';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#1c2029';
    c.beginPath();
    c.roundRect(40, 40, W - 80, H - 80, 28);
    c.fill();
    c.fillStyle = colorOf(ev);
    c.beginPath();
    c.roundRect(40, 40, 18, H - 80, [28, 0, 0, 28]);
    c.fill();

    const x = 110, maxW = W - x - 90;
    let y = 128;
    const cat = catOf(ev);
    c.fillStyle = colorOf(ev);
    c.font = `600 28px ${font}`;
    c.fillText(`${isTask(ev) ? 'TASK' : 'EVENT'}${cat ? '  ·  ' + cat.name.toUpperCase() : ''}`, x, y);
    c.fillStyle = '#e7e9ef';
    c.font = `700 66px ${font}`;
    for (const l of wrap(ev.title, maxW, 2)) { y += 82; c.fillText(l, x, y); }
    c.font = `500 38px ${font}`;
    y += 74;
    c.fillText(wrap(absWhen(ev, occ), maxW, 1)[0], x, y);
    c.fillStyle = '#8a90a0';
    c.font = `400 30px ${font}`;
    if (repeatText(ev)) { y += 50; c.fillText(wrap('↻ ' + repeatText(ev), maxW, 1)[0], x, y); }
    if (ev.notes) {
      y += 22;
      for (const l of wrap(ev.notes.replace(/\s+/g, ' '), maxW, H - 150 - y > 80 ? 2 : 1)) { y += 42; if (y < H - 110) c.fillText(l, x, y); }
    }
    c.fillStyle = '#5c6272';
    c.font = `600 24px ${font}`;
    c.textAlign = 'right';
    c.fillText('Helium Workspace', W - 80, H - 76);
    c.textAlign = 'left';
    if (logo.complete && logo.naturalWidth) c.drawImage(logo, W - 80 - c.measureText('Helium Workspace').width - 52, H - 106, 40, 40);
  }

  const logo = new Image(); // studio logo, drawn on share cards
  logo.src = 'assets/logo.png';

  let shareCtx = null;
  function openShare(ev, occ) {
    shareCtx = { ev, occ };
    drawShareCard($('#share-canvas'), ev, occ);
    $('#share-overlay').hidden = false;
  }
  function closeShare() {
    $('#share-overlay').hidden = true;
    shareCtx = null;
  }
  async function shareAction(kind) {
    const { ev, occ } = shareCtx;
    if (kind === 'helium') { closeShare(); return shareAsFile('event', ev); }
    try {
      if (kind === 'text') {
        if (api) await api.copyText(shareText(ev, occ));
        else await navigator.clipboard.writeText(shareText(ev, occ));
        toast('Copied as text. Paste it into any chat.');
      } else if (kind === 'img') {
        if (!api) return toast('Copying images needs the desktop app.');
        await api.copyImage($('#share-canvas').toDataURL('image/png'));
        toast('Image copied. Paste it into iMessage, Discord or any chat.');
      } else if (!api) {
        toast('Saving files needs the desktop app.');
      } else if (kind === 'png') {
        if (await api.saveFile({ name: safeName(ev.title) + '.png', dataUrl: $('#share-canvas').toDataURL('image/png') })) toast('Image saved.');
      } else if (await api.saveFile({ name: safeName(ev.title) + '.ics', text: toIcs([ev], ev.title) })) {
        toast('Saved. Send the .ics file and it opens in any calendar app.');
      }
    } catch (e) {
      toast('Could not share: ' + e.message);
    }
  }

  async function shareCategory(name, items) {
    if (!items.length) return toast(`“${name}” has nothing in it to share yet.`);
    if (!api) return toast('Saving files needs the desktop app.');
    try {
      if (await api.saveFile({ name: safeName(name) + '.ics', text: toIcs(items, name) })) {
        toast(`Saved ${plural(items.length, 'item')}. Send the file to share the whole “${name}” calendar.`);
      }
    } catch (e) {
      toast('Could not save: ' + e.message);
    }
  }

  // Import .ics files (from a friend using this app, or from any other calendar).
  // Each file lands in its own "Shared: …" category so it can be hidden in one click.
  function importIcs(files) {
    const before = snapshot();
    let added = 0, updated = 0, catName = '';
    for (const file of files) {
      const { name, items } = window.Ics.fromICS(file.text);
      if (!items.length) continue;
      catName = `Shared: ${name || file.name}`.slice(0, 60);
      let cat = state.categories.find((c) => c.name === catName);
      if (!cat) {
        cat = { id: uid(), name: catName, color: COLORS[(state.categories.length + 2) % COLORS.length], hidden: false };
        state.categories.push(cat);
      }
      for (const it of items) {
        const old = it.uid && state.events.find((e) => e.uid === it.uid);
        const base = old || {
          id: uid(), color: null, reminder: null, created: new Date().toISOString(),
          ...(it.type === 'task' ? { checklist: [], board: null, list: null, order: 0 } : {}),
        };
        const rec = { ...base, ...it, desc: '', category: old ? old.category : cat.id, updated: new Date().toISOString() };
        // 2.8c: the file decides the time zone; one it no longer names is dropped, an unknown one is not stored
        if (!it.tz) delete rec.tz;
        delete rec.unknownZone;
        if (it.type === 'task') rec.done = it.done ? ['x'] : old && isRepeating(old) ? old.done || [] : [];
        else delete rec.done;
        if (old) { state.events = state.events.map((e) => (e.id === old.id ? rec : e)); updated++; }
        else { state.events.push(rec); added++; }
      }
    }
    if (!added && !updated) return toast('No events or tasks were found in that file.');
    state.tab = 'cats';
    save();
    render();
    undoable(`Imported ${plural(added, 'new item')}${updated ? `, updated ${updated}` : ''} into “${catName}”`, before);
  }

