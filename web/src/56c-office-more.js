  // ---------- Office: reading aloud, dictation, a quiet page, templates of your own, words inside files (3.8) ----------
  // Read aloud and dictation are the same offline ones as everywhere in Helium (65-read-aloud.js, 42-speech.js).
  // A template is an ordinary file of the Library with `template: true`: it is never opened for writing from the
  // row of templates, a copy of it is. `place` keeps where you were in a file: { p, y } in a document, { s } the slide or sheet.
  const OF_INSIDE_WAIT_MS = 250, OF_INSIDE_MIN = 2;

  function ofAloud(s) {
    if (ofUI.reading && ra.bar) { ofUI.reading = null; raStop(); return; }
    const text = s.ed && s.ed.aloud ? s.ed.aloud() : ''; if (!text) return void toast(s.kind === 'slides' ? 'There are no words on this slide.' : 'There is nothing to read from here on. Click where it should start.');
    ofUI.reading = s.id; raStart(text, s.kind === 'slides' ? 'This slide' : 'Reading the document');
  }
  /** Speak, and the words stand where the caret is. Pressed again: it stops and writes. */
  function ofDictate(s) {
    const b = $('#of-dictate') || el('button'), was = sttUI.job;
    dictateInto(s.box, b, (text) => { if (!s.closed && s.ed) { s.ed.dictated(text); s.ed.focus(); } });
    if (sttUI.job !== was && was !== 'dictate') ofUI.speaking = s.id;
  }
  /** Only the page: Helium's bars and the ribbon step aside until you press it again. */
  function ofFocus(on = !document.body.classList.contains('of-focus')) {
    const s = ofNow(); if (on && (!s || !s.ed)) return;
    document.body.classList.toggle('of-focus', on);
    for (const x of ofUI.open.values()) if (x.ed && x.ed.calm) x.ed.calm(on);
    let out = $('#of-unfocus');
    if (on && !out) { out = ofBtn('btn', 'Leave focus', 'Bring the ribbon and the bars back (Ctrl+Alt+F)', () => ofFocus(false)); out.id = 'of-unfocus'; $('#office-host').append(out); } else if (!on && out) out.remove();
    if (on) toast('Only the page. Ctrl + Alt + F, or the button at the top, brings everything back.');
    if (s && s.ed && s.ed.focus) s.ed.focus();
  }
  function ofMoreButtons(s) {
    const out = [];
    if (s.kind === 'word') { const live = sttUI.job === 'dictate' && ofUI.speaking === s.id, b = ofBtn(`btn ghost${live ? ' on' : ''}`, live ? '■ Stop dictating' : '🎙 Dictate', 'Speak and the words are written where the caret is, offline (Alt+`)', () => ofDictate(s)); b.id = 'of-dictate'; b.setAttribute('aria-pressed', String(live)); b.onmousedown = (e) => e.preventDefault(); out.push(b); }
    if (s.kind !== 'cells') { const b = ofBtn('btn ghost', '🔊', s.kind === 'slides' ? 'Read this slide and its notes aloud (Ctrl+Alt+Space)' : 'Read aloud from the caret, or what is selected (Ctrl+Alt+Space)', () => ofAloud(s)); b.id = 'of-aloud'; b.onmousedown = (e) => e.preventDefault(); out.push(b); }
    out.push(ofBtn('btn ghost', 'Focus', 'Only the page, without the ribbon and the bars (Ctrl+Alt+F)', () => ofFocus(true)));
    return out;
  }

  // ----- where you were -----
  function ofPlace(s) { const it = libItem(s.id); if (!it || !s.ed || !s.ed.place) return; try { it.place = s.ed.place(); } catch { /* it never got as far as showing the file */ } }

  // ----- templates of your own -----
  function ofTemplateRow(it) {
    return it.template ? { label: 'No longer a template', fn: () => { delete it.template; save(); render(); } }
      : { label: 'Use as a template', fn: () => { it.template = true; save(); render(); toast(`“${it.title}” is in Office › Your templates now. A press there starts a copy of it.`); } };
  }
  function ofTemplates() {
    const all = ofItems().filter((it) => it.template && !pvItemHidden(it)); if (!all.length) return [];
    const row = el('div', 'of-row of-mine');
    for (const it of all) {
      const b = ofBtn(`of-pick ${ofKind(it)}`, '', `A new file that starts as “${it.title}”`, async () => { b.disabled = true; try { await ofAdd(ofFree(it.title), it.ext, await ofBytes(it)); } catch (e) { toast(`Could not make it: ${ofSay(e)}`); } finally { b.disabled = false; } });
      const p = el('span', 'of-sheet own'); p.append(ofIcon(ofKind(it))); b.dataset.template = it.id; b.append(p, el('span', null, it.title)); b.oncontextmenu = (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [{ label: 'Change the template itself', fn: () => ofOpen(it.id) }, ofTemplateRow(it)]); }; row.append(b);
    }
    return [el('h3', 'lib-h', 'Your templates'), row];
  }

  // ----- words inside the files -----
  let ofInsideTimer = 0;
  function ofInside(text, then) {
    clearTimeout(ofInsideTimer); const q = text.trim(); if (q.length < OF_INSIDE_MIN || !api || !api.librarySearch) return;
    ofInsideTimer = setTimeout(async () => { try { const hits = await api.librarySearch(q); if (ofUI.q.trim() === q) { ofUI.inside = { q, hits: new Map(hits.map((h) => [h.file, h])) }; then(); } } catch { /* the names are still searched */ } }, OF_INSIDE_WAIT_MS);
  }
