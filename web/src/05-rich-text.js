  // ---------- rich text descriptions ----------
  const RT_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'H1', 'H2', 'H3', 'H4', 'P', 'DIV', 'BR', 'UL', 'OL', 'LI', 'IMG', 'BLOCKQUOTE', 'HR', 'PRE', 'CODE', 'FONT', 'A',
    // 2.8c: tables and highlights, from imported Markdown (and pasted tables); no attributes are kept on them
    'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'MARK']);
  // Text size and typeface are kept as <font size> / <font face>: the only two attributes that
  // survive, and only with these values. The faces are names of our own (styles.css maps each
  // to fonts already on the computer), so nothing typed or pasted can name an outside font.
  const RT_FACES = new Set(['hw-default', 'hw-serif', 'hw-mono', 'hw-casual', 'hw-hand']);
  const RT_SIZES = /^[1-7]$/;
  // A link is kept only when it is a plain web address. Returns the cleaned address, or ''.
  function safeLink(text) {
    let s = String(text || '').trim();
    if (!s || /\s/.test(s)) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s; // "example.org/page"
    try {
      const u = new URL(s);
      return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.') ? u.href : '';
    } catch { return ''; }
  }
  const RT_DROP = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|SVG|MATH|TEMPLATE)$/i;
  const RT_IMG = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
  // Keeps only simple formatting and embedded pictures; everything else is stripped
  // `pages` (a project page, 06d-page-editor.js): pictures are only the app's own files, named by
  // data-file with no address, and links may go to another page. Everywhere else a picture is
  // only the picture itself, as before.
  const RT_KINDS = new Set(['tip', 'note', 'idea', 'warn', 'danger']); // a quote that is a callout (05c-paper.js)
  const RT_SPREAD = new Set(['s', 'm']); // how wide a page's picture is; none: the full width
  function sanitize(html, { pages = false } = {}) {
    const t = document.createElement('template'); // inert: nothing in it runs or loads
    t.innerHTML = String(html || '');
    const walk = (node) => {
      for (const ch of [...node.childNodes]) {
        if (ch.nodeType === 3) continue;
        if (ch.nodeType !== 1 || RT_DROP.test(ch.tagName)) { ch.remove(); continue; }
        if (!RT_TAGS.has(ch.tagName)) { walk(ch); ch.replaceWith(...ch.childNodes); continue; }
        const src = ch.tagName === 'IMG' ? ch.getAttribute('src') || '' : '';
        const size = ch.tagName === 'FONT' ? ch.getAttribute('size') || '' : '';
        const face = ch.tagName === 'FONT' ? ch.getAttribute('face') || '' : '';
        // a link is either a web address or a link to another Library item (#lib:ID)
        const rawHref = ch.tagName === 'A' ? ch.getAttribute('href') || '' : '';
        const href = rawHref && (window.Refs.linkId(rawHref) || (pages && window.Pages.linkId(rawHref)) ? rawHref : safeLink(rawHref));
        const file = pages && ch.tagName === 'IMG' ? ch.getAttribute('data-file') || '' : '';
        const wide = file ? ch.getAttribute('data-size') || '' : '';
        const alt = file ? (ch.getAttribute('alt') || '').slice(0, 300) : '';
        const tickBox = ch.tagName === 'LI' ? ch.getAttribute('data-check') : null; // a checklist line: '0' or '1'
        const kind = ch.tagName === 'BLOCKQUOTE' ? ch.getAttribute('data-kind') || '' : '';
        const lang = ch.tagName === 'PRE' ? ch.getAttribute('data-lang') || '' : '';
        for (const at of [...ch.attributes]) ch.removeAttribute(at.name);
        // a code block (51-code.js): its language, and its text only (colouring is never kept)
        if (ch.tagName === 'PRE' && CODE_LANG_IDS.has(lang)) {
          const text = codeTextOf(ch);
          ch.setAttribute('data-lang', lang);
          ch.textContent = text;
          continue;
        }
        if (ch.tagName === 'FONT') {
          if (RT_SIZES.test(size)) ch.setAttribute('size', size);
          if (RT_FACES.has(face)) ch.setAttribute('face', face);
          if (!ch.attributes.length) { walk(ch); ch.replaceWith(...ch.childNodes); continue; } // a <font> that says nothing
        }
        if (ch.tagName === 'A') {
          if (!href) { walk(ch); ch.replaceWith(...ch.childNodes); continue; } // not a web address: keep the words, drop the link
          ch.setAttribute('href', href);
        }
        if (RT_KINDS.has(kind)) ch.setAttribute('data-kind', kind);
        if (tickBox === '0' || tickBox === '1') ch.setAttribute('data-check', tickBox);
        if (ch.tagName === 'IMG' && pages) {
          if (!window.Pages.fileOk(file)) { ch.remove(); continue; }
          ch.setAttribute('data-file', file);
          if (RT_SPREAD.has(wide)) ch.setAttribute('data-size', wide);
          if (alt) ch.setAttribute('alt', alt);
          continue;
        }
        if (ch.tagName === 'IMG') {
          if (!RT_IMG.test(src)) { ch.remove(); continue; }
          ch.setAttribute('src', src);
        }
        walk(ch);
      }
    };
    walk(t.content);
    return t.innerHTML;
  }
  const escapeHtml = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const descHtml = (ev) => (ev.desc ? sanitize(ev.desc) : escapeHtml(ev.notes).replace(/\n/g, '<br>'));
  const coverOf = (ev) => { const m = /<img src="(data:image\/[^"]+)"/.exec(ev.desc || ''); return m ? m[1] : null; };

  // Shrinks a picture so the data file stays small, and returns it as a data: URL
  async function shrinkImage(file) {
    const bmp = await createImageBitmap(file);
    try {
      const scale = Math.min(1, 1100 / bmp.width, 1100 / bmp.height);
      const small = file.size < 250 * 1024 && scale === 1;
      if (small && /^image\/(png|gif|webp|jpeg)$/.test(file.type)) {
        return await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
      }
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * scale);
      cv.height = Math.round(bmp.height * scale);
      const c = cv.getContext('2d');
      c.fillStyle = '#fff';
      c.fillRect(0, 0, cv.width, cv.height);
      c.drawImage(bmp, 0, 0, cv.width, cv.height);
      return cv.toDataURL('image/jpeg', 0.85);
    } finally {
      bmp.close();
    }
  }
  async function addImages(files) {
    for (const file of files) {
      if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) continue;
      try {
        const url = await shrinkImage(file);
        if (!state.editing) return;
        f('desc').focus();
        document.execCommand('insertImage', false, url);
      } catch (e) {
        toast('Could not add that image.');
      }
    }
  }
  function rtCommand(cmd) {
    if (cmd === 'table') { const b = $('#f-rt-bar [data-cmd=table]').getBoundingClientRect(); trackRtSelection(); return pgAt(f('desc'), 'td, th') ? showMenu(b.left, b.bottom + 4, rtTableRows(f('desc'))) : rtSize(f('desc'), b.left, b.bottom + 4); }
    f('desc').focus();
    if (cmd === 'image') return f('img-file').click();
    if (cmd === 'h3') return document.execCommand('formatBlock', false, document.queryCommandValue('formatBlock') === 'h3' ? 'div' : 'h3');
    document.execCommand(cmd, false, null);
  }


  // ----- the formatting controls shared by sticky notes and Life Notes -----
  const RT_STYLES = [['P', 'Normal text'], ['H1', 'Title'], ['H2', 'Heading'], ['H3', 'Subheading']];
  const RT_SIZE_OPTS = [['3', 'Normal size'], ['2', 'Small'], ['5', 'Large'], ['6', 'Huge']];
  const RT_FACE_OPTS = [['hw-default', 'Default font'], ['hw-serif', 'Serif'], ['hw-mono', 'Monospace'], ['hw-casual', 'Casual'], ['hw-hand', 'Handwriting']];
  const RT_BUTTONS = [['B', 'bold', null, 'Bold (Ctrl+B)'], ['I', 'italic', null, 'Italic (Ctrl+I)'], ['U', 'underline', null, 'Underline (Ctrl+U)'],
    ['• List', 'insertUnorderedList', null, 'Bullet list'], ['1. List', 'insertOrderedList', null, 'Numbered list'], ['❝', 'formatBlock', 'BLOCKQUOTE', 'Quote']];
  const RT_EDITABLE = '.note-body, .life-body, .doc-body, #f-desc';
  // Where the caret last was inside a note or Life Note. A drop-down takes the focus when it
  // opens, so the selection is put back from here before its choice is applied.
  let rtRange = null, rtBody = null;
  function trackRtSelection() {
    const sel = document.getSelection();
    if (!sel || !sel.rangeCount) return;
    const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
    const body = node && node.closest(RT_EDITABLE);
    if (body) { rtBody = body; rtRange = sel.getRangeAt(0).cloneRange(); }
  }
  function rtApply(body, cmd, arg) {
    if (!body || !body.isConnected) return;
    body.focus();
    if (rtBody === body && rtRange) {
      const sel = document.getSelection();
      sel.removeAllRanges();
      sel.addRange(rtRange);
    }
    document.execCommand(cmd, false, arg);
    body.dispatchEvent(new Event('input')); // saves through the body's own listener
  }
  // getBody: () => the editable element the controls act on (or null when there is none)
  function rtControls(getBody) {
    const out = [];
    const picker = (label, options, cmd) => {
      const s = el('select', 'rt-select');
      s.title = label;
      s.setAttribute('aria-label', label);
      for (const [value, text] of options) s.append(new Option(text, value));
      s.onchange = () => { rtApply(getBody(), cmd, s.value); s.selectedIndex = 0; };
      out.push(s);
    };
    picker('Text style', RT_STYLES, 'formatBlock');
    picker('Text size', RT_SIZE_OPTS, 'fontSize');
    picker('Font', RT_FACE_OPTS, 'fontName');
    for (const [label, cmd, arg, tip] of RT_BUTTONS) {
      const b = el('button', 'rt-btn', label);
      b.type = 'button';
      b.title = tip;
      b.setAttribute('aria-label', tip);
      b.onmousedown = (e) => e.preventDefault(); // keep the text selection
      b.onclick = () => rtApply(getBody(), cmd, arg);
      out.push(b);
    }
    out.push(rtTableButton(getBody)); // 05b-rt-tables.js
    // a code block in a language (2.7, 51-code.js)
    const code = el('button', 'rt-btn', '{ }');
    code.type = 'button';
    code.title = 'Code block: write code in a language, with the VS Code editor';
    code.setAttribute('aria-label', code.title);
    code.onmousedown = (e) => e.preventDefault();
    code.onclick = () => codeInsert(getBody());
    out.push(code);
    // read aloud (2.8c, 65-read-aloud.js): the selection in this text, or all of it
    const say = el('button', 'rt-btn', '🔊');
    say.type = 'button';
    say.title = 'Read aloud (the selection, or all of it)';
    say.setAttribute('aria-label', say.title);
    say.onmousedown = (e) => e.preventDefault();
    say.onclick = () => raStart(raFrom(getBody()), 'Reading aloud');
    out.push(say);
    return out;
  }
  // The bar that floats at the top of the notes space while a sticky note is being written in.
  function noteFormatBar(wall) {
    const bar = el('div', 'rt-bar note-format');
    bar.hidden = true;
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Text formatting');
    bar.append(...rtControls(() => (rtBody && rtBody.isConnected && rtBody.classList.contains('note-body') ? rtBody : null)));
    wall.addEventListener('focusin', (e) => { if (e.target.closest && e.target.closest('.note-body')) bar.hidden = false; });
    wall.addEventListener('focusout', (e) => {
      const to = e.relatedTarget;
      if (!(to && to.closest && to.closest('.note-format, .note-body'))) bar.hidden = true;
    });
    return bar;
  }
