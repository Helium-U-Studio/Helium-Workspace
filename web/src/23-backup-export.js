  // ---------- backups, restore and open-format export ----------
  // Scheduled copies are made by Rust after a save (see src-tauri/src/backup.rs). This is the
  // part you see: Back up now, the restore window, and Markdown / CSV / zip export.
  const BACKUP_KIND = { auto: 'Automatic', manual: 'Made by you', safety: 'Before a restore' };
  const stampName = () => R.fmtDate(new Date());

  async function backupNow() {
    if (!api || !api.backupNow) return toast('Backups need the desktop app.');
    try {
      await flushSave();
      const name = await api.backupNow();
      toast(name ? 'Backup made. Find it under Settings › Data › Restore.' : 'Nothing to back up yet.');
      if (!$('#restore-overlay').hidden) paintRestore();
    } catch (e) {
      toast('Could not back up: ' + (e && e.message || e));
    }
  }

  // After the data on disk was replaced: stop this page writing its old copy over it, and reload.
  function reloadAfterRestore() {
    readOnly = true;
    clearTimeout(saveTimer);
    saveTimer = 0;
    location.reload();
  }
  async function restoreWith(run) {
    try {
      await ofEnd(); // open documents are written and put away first
      await flushSave(); // so the safety copy holds the very latest changes
      readOnly = true; // nothing may be saved between the restore and the reload
      const ok = await run();
      if (ok === false) { readOnly = false; return; } // cancelled
      reloadAfterRestore();
    } catch (e) {
      readOnly = false;
      toast('Could not restore: ' + (e && e.message || e));
    }
  }
  const restoreBackup = (b) => askConfirm(`Replace everything with the backup from ${remindWhen(new Date(b.at))}? What you have now is kept as a “Before a restore” backup first.`, 'Restore',
    () => restoreWith(() => api.backupRestore(b.name)));
  const restoreFromFile = () => askConfirm('Pick a Helium Workspace backup file (.json). It replaces everything; what you have now is kept as a “Before a restore” backup first.', 'Choose file…',
    () => restoreWith(() => api.backupImport()));

  async function paintRestore() {
    const list = $('#restore-list');
    list.replaceChildren(el('p', 'set-hint', 'Loading…'));
    let items;
    try {
      items = await api.backupList();
    } catch (e) {
      return list.replaceChildren(el('p', 'set-hint', 'Could not read the backups folder: ' + (e && e.message || e)));
    }
    if ($('#restore-overlay').hidden) return;
    if (!items.length) return list.replaceChildren(el('p', 'set-hint', 'No backups yet. One is made automatically each day you change something (Settings › Data).'));
    list.replaceChildren();
    for (const b of items) {
      const row = el('div', 'rs-row');
      const info = el('div', 'rs-info');
      info.append(el('div', null, remindWhen(new Date(b.at))), el('div', 'set-hint', `${BACKUP_KIND[b.kind] || b.kind} · ${fmtSize(b.size)}`));
      const btn = el('button', 'btn', 'Restore');
      btn.setAttribute('aria-label', `Restore the backup from ${remindWhen(new Date(b.at))}`);
      btn.onclick = () => restoreBackup(b);
      row.append(info, btn);
      list.append(row);
    }
  }
  function openRestore(show = true) {
    if (!api || !api.backupList) return toast('Backups need the desktop app.');
    $('#restore-overlay').hidden = !show;
    if (show) { paintRestore(); $('#restore-close').focus(); }
  }

  // ----- export in open formats -----
  // The app's own rich text as Markdown. Only walks nodes it knows; anything else becomes text.
  // `pages`: a project page. Its pictures become links to their files (doc-media/, as in the full
  // export), headings keep their depth below `level`, and code, tables and checklists are written out.
  // `asst`: for an assistant that may write it back (72b-assist-edit.js): the same as for a page, with
  // pictures as numbered places, links inside Helium, and highlights, so that nothing is lost on the way.
  function htmlToMd(html, { pages = false, level = 1, asst = false } = {}) {
    let pics = 0;
    const root = document.createElement('template').content; // inert
    const box = document.createElement('div');
    root.append(box);
    box.innerHTML = sanitize(html || '', { pages });
    // code goes round the tidying below: its spaces and blank lines matter
    const kept = [];
    const keep = (s) => `\uE000${kept.push(s) - 1}\uE001`;
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent.replace(/\s+/g, ' ');
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const inner = () => [...node.childNodes].map(walk).join('');
      if (asst) {
        if (node.tagName === 'IMG') return ` ![picture](picture:${++pics}) `;
        if (node.tagName === 'MARK') { const t = inner().trim(); return t ? `==${t}==` : ''; }
        const to = node.tagName === 'A' ? node.getAttribute('href') || '' : '';
        if (/^#(page|lib):/.test(to)) return `[${inner().trim() || 'link'}](${to})`;
      }
      if (pages || asst) {
        const t = node.tagName;
        if (t === 'IMG') return `\n\n![${mdLine(node.getAttribute('alt')) || 'picture'}](doc-media/${node.dataset.file})\n\n`;
        if (/^H[1-4]$/.test(t)) return `\n\n${'#'.repeat(Math.min(6, level + Number(t[1])))} ${mdLine(inner())}\n\n`;
        if (t === 'PRE') { const code = codeTextOf(node); return `\n\n${keep(`\`\`\`${node.dataset.lang || ''}\n${code}\n\`\`\``)}\n\n`; }
        if (t === 'LI' && node.dataset.check) return `- [${node.dataset.check === '1' ? 'x' : ' '}] ${inner().trim()}\n`;
        if (t === 'HR') return '\n\n---\n\n';
        if (t === 'TABLE') {
          const rows = [...node.querySelectorAll('tr')].map((r) => [...r.children].map((c) => mdLine([...c.childNodes].map(walk).join('')).replace(/\|/g, '\\|')));
          const wide = Math.max(1, ...rows.map((r) => r.length));
          const line = (r) => `| ${Array.from({ length: wide }, (_, i) => r[i] || '').join(' | ')} |`;
          return rows.length ? `\n\n${line(rows[0])}\n|${' --- |'.repeat(wide)}\n${rows.slice(1).map(line).join('\n')}\n\n` : '';
        }
      }
      switch (node.tagName) {
        case 'B': case 'STRONG': { const t = inner().trim(); return t ? `**${t}**` : ''; }
        case 'I': case 'EM': { const t = inner().trim(); return t ? `*${t}*` : ''; }
        case 'S': case 'STRIKE': case 'DEL': { const t = inner().trim(); return t ? `~~${t}~~` : ''; }
        case 'A': { const t = inner().trim(), href = node.getAttribute('href') || ''; return /^https?:/i.test(href) ? `[${t || href}](${href})` : t; }
        case 'BR': return '\n';
        case 'IMG': return '(picture)';
        case 'LI': return `${node.parentElement && node.parentElement.tagName === 'OL' ? '1.' : '-'} ${inner().trim()}\n`;
        case 'UL': case 'OL': return `\n${inner()}\n`;
        case 'H1': case 'H2': case 'H3': case 'H4': return `\n\n#### ${inner().trim()}\n\n`;
        case 'BLOCKQUOTE': return `\n\n> ${node.dataset.kind ? `[!${{ tip: 'TIP', idea: 'IMPORTANT', warn: 'WARNING', danger: 'CAUTION' }[node.dataset.kind] || 'NOTE'}]\n> ` : ''}${inner().trim().replace(/\n/g, '\n> ')}\n\n`;
        case 'P': case 'DIV': return `\n${inner()}\n`;
        default: return inner();
      }
    };
    // lines never start with stray spaces (they would turn list items into nested ones)
    const text = walk(box).replace(/[ \t]+\n/g, '\n').replace(/^[ \t]+/gm, '').replace(/\n{3,}/g, '\n\n').trim();
    return text.replace(/\uE000(\d+)\uE001/g, (_, i) => kept[Number(i)] || '');
  }
  const mdLine = (t) => String(t || '').replace(/\s+/g, ' ').trim(); // headings and list items stay on one line

  function buildMarkdown() {
    const out = [`# Helium Workspace export`, '', `Exported ${stampName()}.`, ''];
    out.push('## Life Notes', '');
    for (const tp of LIFE().topics) {
      const posts = LIFE().posts.filter((p) => p.topic === tp.id);
      if (!posts.length) continue;
      out.push(`### ${mdLine(tp.name)}`, '');
      for (const p of posts) {
        out.push(`#### ${mdLine(p.title) || '(Untitled)'}`, '');
        if ((p.tags || []).length) out.push(`Tags: ${p.tags.map(mdLine).join(', ')}`, '');
        out.push(htmlToMd(p.html), '');
      }
    }
    if (state.pages.length) {
      out.push('## Project documentation', '');
      for (const w of state.workspaces) { const md = pgProjectMd(w, 4); if (md) out.push(`### ${mdLine(w.name)}`, '', md); }
    }
    out.push('## Sticky notes', '');
    for (const n of state.notes) {
      if (n.kind) continue; // pictures, videos and sound are files, not text
      const body = htmlToMd(n.html);
      if (!n.title && !body) continue;
      out.push(`### ${mdLine(n.title) || '(Untitled note)'}`, '', body, '');
    }
    out.push('## Tasks', '');
    for (const ev of state.events.filter(isTask)) {
      const done = isRepeating(ev) ? false : (ev.done || []).length > 0;
      out.push(`- [${done ? 'x' : ' '}] ${mdLine(ev.title)}${ev.start ? ` (due ${ev.start.replace('T', ' ')}${R.isZoned(ev) ? ' ' + ev.tz : ''})` : ''}`);
      for (const c of ev.checklist || []) out.push(`  - [${c.done ? 'x' : ' '}] ${mdLine(c.text)}`);
    }
    out.push('', '## Reminders', '');
    for (const r of state.reminders) out.push(`- [${r.done ? 'x' : ' '}] ${mdLine(r.text)} (${r.at.replace('T', ' ')}, ${REPEAT_LABEL[r.repeat] || 'Once'})`);
    return out.join('\n') + '\n';
  }

  function buildCsv() {
    const rows = [['Type', 'Title', 'Start', 'End', 'All day', 'Repeat', 'Category', 'Board', 'List', 'Done', 'Notes', 'Time zone']];
    for (const ev of state.events) {
      const board = ev.board ? findBoard(ev.board) : null;
      const list = board ? board.lists.find((l) => l.id === ev.list) : null;
      rows.push([ev.board ? 'card' : isTask(ev) ? 'task' : 'event', ev.title, ev.start || '', ev.end || '', ev.allDay ? 'yes' : 'no',
        isRepeating(ev) ? ev.repeat.freq : '', (catOf(ev) || {}).name || '', board ? board.name : '', list ? list.name : '',
        isTask(ev) ? (isRepeating(ev) ? `${(ev.done || []).length} times` : (ev.done || []).length ? 'yes' : 'no') : '', ev.notes || '', R.isZoned(ev) ? ev.tz : '']);
    }
    for (const r of state.reminders) rows.push(['reminder', r.text, r.at, '', 'no', r.repeat === 'none' ? '' : r.repeat, '', '', '', r.done ? 'yes' : 'no', '']);
    return Exporter.BOM + Exporter.csv(rows);
  }

  async function exportText(name, build) {
    if (!api) return toast('Saving files needs the desktop app.');
    try {
      if (await api.saveFile({ name, text: build() })) toast('Saved.');
    } catch (e) {
      toast('Could not save: ' + (e && e.message || e));
    }
  }
  const exportMarkdown = () => exportText(`Helium Workspace notes ${stampName()}.md`, buildMarkdown);
  const exportCsv = () => exportText(`Helium Workspace calendar and tasks ${stampName()}.csv`, buildCsv);
  async function exportEverything() {
    if (!api || !api.exportEverything) return toast('Saving files needs the desktop app.');
    try {
      for (const s of ofUI.open.values()) await ofSave(s);
      await flushSave();
      toast('Packing everything into a zip…');
      const count = await api.exportEverything(`Helium Workspace everything ${stampName()}.zip`);
      if (count != null) toast(`Saved ${count} file${count === 1 ? '' : 's'} into the zip.`);
    } catch (e) {
      toast('Could not export: ' + (e && e.message || e));
    }
  }

  function wireBackups() {
    $('#restore-close').onclick = () => openRestore(false);
    $('#restore-file').onclick = restoreFromFile;
    $('#restore-now').onclick = backupNow;
    $('#restore-overlay').addEventListener('mousedown', (e) => { if (e.target.id === 'restore-overlay') openRestore(false); });
  }
