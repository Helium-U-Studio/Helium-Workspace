  // ---------- notes beside a PDF (3.3.1) ----------
  // A Life Note open next to the pages: pick one or start one, write in it, and send the text you
  // select (or a highlight) into it with its page number. Which note goes with which PDF is kept on
  // the Library item (`noteId`). Locked and covered notes are not offered: they open in Life Notes.
  // The column is part of the reader's element, so closing the PDF lets it go too.
  const pdfNotePosts = () => vPosts().filter((x) => !x.locked && !pvItemHidden(x, 'body')).sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
  const pdfNotePost = (it) => pdfNotePosts().find((x) => x.id === it.noteId) || null;
  function pdfNoteNew(it) {
    const topic = lifeUI.topic !== 'all' && LIFE().topics.some((t) => t.id === lifeUI.topic) ? lifeUI.topic : (LIFE().topics[0] || {}).id;
    if (!topic) { toast('Make a topic in Life Notes first.'); return null; }
    const now = new Date().toISOString();
    const post = { id: uid(), topic, title: `Notes: ${it.title}`.slice(0, 140), html: '', tags: ['reading'], pinned: false, created: now, updated: now };
    LIFE().posts.push(post);
    it.noteId = post.id;
    save();
    return post;
  }
  function pdfNoteOpen(p, on) {
    p.notes.hidden = !on;
    p.notesBtn.classList.toggle('on', on);
    p.notesBtn.setAttribute('aria-pressed', String(on));
    if (state.settings.pdfNotes !== on) { state.settings.pdfNotes = on; save({ quiet: true }); }
    if (on) pdfNotePaint(p); else p.notes.replaceChildren();
  }
  function pdfNotePaint(p) {
    const it = p.it, box = p.notes, post = pdfNotePost(it);
    box.replaceChildren();
    const head = el('div', 'pdf-notes-head');
    const pick = el('select', 'lib-sort');
    pick.setAttribute('aria-label', 'Which Life Note is beside this PDF');
    pick.append(new Option('Choose a Life Note…', ''));
    for (const x of pdfNotePosts().slice(0, 300)) pick.append(new Option(pvItem(x, x.title || 'Untitled note'), x.id));
    pick.value = post ? post.id : '';
    pick.onchange = () => { if (pick.value) it.noteId = pick.value; else delete it.noteId; save(); pdfNotePaint(p); };
    const fresh = el('button', 'btn ghost wg-mini', '+ New'); fresh.type = 'button'; fresh.title = 'A new Life Note for this PDF';
    fresh.onclick = () => { if (pdfNoteNew(it)) { pdfNotePaint(p); const b = box.querySelector('.life-body'); if (b) b.focus(); } };
    const x = el('button', 'icon-btn', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Close the notes'); x.onclick = () => pdfNoteOpen(p, false);
    head.append(pick, fresh, x);
    box.append(head);
    if (!post) {
      const none = el('div', 'pdf-notes-none');
      const go = el('button', 'btn primary', 'Start a note for this PDF'); go.type = 'button'; go.onclick = fresh.onclick;
      none.append(el('p', null, 'Write while you read. Select text in the PDF and press “To notes” to bring it here with its page number.'), go);
      box.append(none);
      return;
    }
    const touch = () => { post.updated = new Date().toISOString(); save(); };
    const title = el('input', 'life-title'); title.value = post.title; title.maxLength = 140; title.placeholder = 'Title'; title.setAttribute('aria-label', 'Title of the note');
    title.oninput = () => { post.title = title.value; touch(); const o = pick.selectedOptions[0]; if (o) o.textContent = title.value || 'Untitled note'; };
    const body = el('div', 'life-body');
    body.contentEditable = 'true';
    body.setAttribute('aria-label', 'The note');
    body.dataset.placeholder = 'Your notes…';
    body.innerHTML = sanitize(post.html);
    body.addEventListener('input', () => { post.html = sanitize(body.innerHTML); touch(); });
    body.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
    // a page number in the note goes to that page of this PDF
    body.addEventListener('click', (e) => { const m = e.target.closest && e.target.closest('i') && /\(p\. (\d{1,5})\)/.exec(e.target.closest('i').textContent); if (m) pdfGoTo(p, Number(m[1])); });
    const tools = el('div', 'rt-bar life-tools');
    tools.append(...rtControls(() => body), dictateButton(() => body));
    box.append(title, tools, body);
  }
  // Puts a passage at the end of the note, with its page; starts a note when there is none
  function pdfNoteSend(p, text, page, words) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 4000);
    if (!clean) return toast('Select some text in the PDF first.');
    const post = pdfNotePost(p.it) || pdfNoteNew(p.it);
    if (!post) return undefined;
    const before = post.html;
    post.html = sanitize(`${before && !/^(<p><br><\/p>|\s)*$/.test(before) ? before : ''}<p>“${escH(clean)}” <i>(p. ${page})</i></p>${words ? `<p>${escH(words)}</p>` : ''}<p><br></p>`);
    post.updated = new Date().toISOString();
    save();
    if (p.notes.hidden) pdfNoteOpen(p, true); else pdfNotePaint(p);
    const body = p.notes.querySelector('.life-body');
    if (body) body.scrollTop = body.scrollHeight;
    toast('Added to your note.', { label: 'Undo', fn: () => { post.html = before; save(); if (!p.notes.hidden) pdfNotePaint(p); } });
    return undefined;
  }
  // the two buttons and the column, added to the reader as it is built (40-pdf.js)
  function pdfNoteWire(p, pages) {
    const btn = el('button', 'btn ghost wg-mini', 'Notes beside'); btn.id = 'pdf-notes'; btn.type = 'button';
    btn.title = 'A Life Note next to the pages';
    btn.onclick = () => pdfNoteOpen(p, p.notes.hidden);
    const send = el('button', 'btn ghost wg-mini', 'To notes'); send.id = 'pdf-send'; send.type = 'button'; send.disabled = true;
    send.title = 'Add the selected text to the note, with its page number';
    send.onmousedown = (e) => e.preventDefault(); // keep the selection
    send.onclick = () => {
      const s = document.getSelection();
      const at = s && s.rangeCount ? (s.getRangeAt(0).startContainer.parentElement || pages).closest('.pdf-page') : null;
      pdfNoteSend(p, s ? s.toString() : '', at ? Number(at.dataset.page) : pdfPageAt(p));
    };
    p.notesBtn = btn; p.sendBtn = send;
    p.notes = el('aside', 'pdf-notes'); p.notes.hidden = true; p.notes.setAttribute('aria-label', 'Notes beside the PDF');
    return [btn, send];
  }
  window.heliumDiagnostics.lifeOf = (id) => { const it = libItem(id); const p = it && LIFE().posts.find((x) => x.id === it.noteId); return p ? { title: p.title, html: p.html } : null; };
