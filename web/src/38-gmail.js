  // ---------- Gmail new-mail alerts (Widgets › Gmail; needs internet; off until set up) ----------
  // Rust logs in to Gmail with an app password kept in Windows Credential Manager, opens the
  // inbox read-only and reads only the sender, subject and date of the newest unread mail.
  // This page never sees the password again after setup, and keeps no subjects in the data file:
  // only the address and the newest message number it has told you about.
  const GMAIL_EVERY_MS = 5 * 60 * 1000; // how often the inbox is checked while the app runs
  const GMAIL_SHOWN = 5; // unread messages listed in the card
  const GMAIL_WEB = 'https://mail.google.com/mail/u/0/#inbox';
  const GMAIL_HELP = 'https://myaccount.google.com/apppasswords';
  const gmail = { busy: false, summary: null, error: '', timer: 0, form: false };
  const gmailOn = () => !!state.settings.gmailOn && !!(api && api.mailCheck);

  async function gmailCheck(byHand) {
    if (!gmailOn() || gmail.busy) return;
    gmail.busy = true;
    if (byHand) paintWidgets();
    try {
      const r = await api.mailCheck();
      gmail.summary = r.summary;
      gmail.error = '';
      gmailTellNew(r.summary);
    } catch (e) {
      const m = String(e && e.message || e);
      gmail.error = m === 'offline' ? 'Offline: the last count is shown.' : m === 'not set up' ? '' : m;
      if (m === 'not set up') { state.settings.gmailOn = false; save(); }
    } finally {
      gmail.busy = false;
      if (!$('#widgets').hidden) paintWidgets();
    }
  }
  // a notification for mail newer than any told about before (not for the first check after setup)
  function gmailTellNew(summary) {
    const items = (summary && summary.items) || [];
    const top = items.reduce((m, x) => Math.max(m, Number(x.uid) || 0), 0);
    const last = Number(state.settings.gmailLast) || 0;
    if (top <= last) return;
    if (last > 0 && api) {
      const fresh = items.filter((x) => Number(x.uid) > last);
      const title = fresh.length === 1 ? `New mail from ${fresh[0].from || 'someone'}` : `${fresh.length} new emails`;
      api.notify({ title, body: fresh.slice(0, 3).map((x) => x.subject || '(no subject)').join('\n') });
    }
    state.settings.gmailLast = top;
    save({ quiet: true });
  }
  function gmailSchedule() {
    if (PANE) return paneAsk('gmailSchedule');
    clearInterval(gmail.timer);
    gmail.timer = 0;
    if (!gmailOn()) return;
    gmail.timer = setInterval(() => gmailCheck(false), GMAIL_EVERY_MS);
    gmailCheck(false);
  }
  function gmailForm(card) {
    const form = el('form', 'gm-form');
    const email = el('input', 'input');
    email.type = 'email'; email.placeholder = 'you@gmail.com'; email.autocomplete = 'username'; email.maxLength = 200;
    email.setAttribute('aria-label', 'Gmail address');
    email.value = PV.on ? '' : (state.settings.gmailEmail || ''); // Stream privacy: not prefilled while on
    const pw = secretInput('app-password', 'App password (16 letters)'); pw.maxLength = 40;
    pw.setAttribute('aria-label', 'Gmail app password');
    const go = el('button', 'btn primary', gmail.busy ? 'Checking…' : 'Connect');
    go.type = 'submit'; go.disabled = gmail.busy;
    const how = el('button', 'btn ghost wg-mini', 'How to get an app password');
    how.type = 'button';
    how.onclick = () => api && api.openExternal(GMAIL_HELP).catch(() => toast('Could not open the browser.'));
    const cancel = el('button', 'btn ghost wg-mini', 'Cancel');
    cancel.type = 'button';
    cancel.onclick = () => { gmail.form = false; paintWidgets(); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      gmail.busy = true; go.disabled = true; go.textContent = 'Checking…';
      try {
        const r = await api.mailSetup(email.value, pw.value);
        pw.value = '';
        state.settings.gmailEmail = r.email;
        state.settings.gmailOn = true;
        state.settings.gmailLast = 0;
        gmail.form = false; gmail.summary = r.summary; gmail.error = '';
        gmailTellNew(r.summary); // remembers the newest without a notification
        save();
        gmailSchedule();
        toast('Gmail connected.');
      } catch (err) {
        toast(String(err && err.message || err) === 'offline' ? 'Could not reach Gmail. Check the internet connection.' : String(err && err.message || err));
      } finally {
        gmail.busy = false;
        paintWidgets();
      }
    };
    form.append(email, pw, go, how, cancel,
      el('div', 'set-hint', 'Use an app password from your Google account (2-Step Verification must be on), not your normal password. It is kept in Windows Credential Manager. Only senders and subjects are read; nothing is marked as read.'));
    card.append(form);
  }
  function gmailCard() {
    const card = el('section', 'wg gmail');
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Gmail'), el('span', 'set-hint', 'needs internet'));
    card.append(head);
    if (!api || !api.mailCheck) { card.append(el('div', 'set-hint', 'Gmail alerts need the desktop app.')); return card; }
    if (!gmailOn()) {
      if (gmail.form) { gmailForm(card); return card; }
      const setup = el('button', 'btn', 'Set up');
      setup.id = 'gm-setup';
      setup.onclick = () => { if (api.platform !== 'win32' && api.platform !== 'linux') return toast('Gmail alerts are only available on Windows in this version.'); gmail.form = true; paintWidgets(); };
      card.append(el('div', 'set-hint', 'A count of unread mail and the newest senders and subjects, with a notification when new mail arrives. Nothing is contacted until you set it up.'), setup);
      return card;
    }
    const s = gmail.summary;
    // Stream privacy: the Gmail card shows nothing of your mail while Private is on
    if (PV.on) { card.append(el('div', 'gm-count', PV_BAR), el('div', 'set-hint', 'Hidden while Private is on.')); return card; }
    card.append(el('div', 'gm-count', s ? (s.unread ? `${s.unread} unread` : 'No unread mail') : gmail.busy ? 'Checking…' : '…'), el('div', 'set-hint', state.settings.gmailEmail || ''));
    for (const m of ((s && s.items) || []).slice(0, GMAIL_SHOWN)) {
      const r = el('button', 'wg-row wg-link gm-mail');
      r.append(el('b', 'gm-from', m.from || '(unknown sender)'), el('span', 'gm-subj', m.subject || '(no subject)'));
      r.title = m.date || '';
      r.onclick = () => api.openExternal(GMAIL_WEB).catch(() => toast('Could not open the browser.'));
      card.append(r);
    }
    if (gmail.error) card.append(el('div', 'set-hint gm-error', gmail.error));
    const bar = el('div', 'wg-row');
    const open = el('button', 'btn ghost wg-mini', 'Open Gmail');
    open.onclick = () => api.openExternal(GMAIL_WEB).catch(() => toast('Could not open the browser.'));
    const now = el('button', 'btn ghost wg-mini', gmail.busy ? 'Checking…' : 'Check now');
    now.id = 'gm-check'; now.disabled = gmail.busy;
    now.onclick = () => gmailCheck(true);
    const off = el('button', 'btn ghost wg-mini', 'Remove');
    off.id = 'gm-remove';
    off.title = 'Stop checking and delete the saved app password';
    off.onclick = () => askConfirm('Stop Gmail alerts and delete the saved app password from this computer?', 'Remove', async () => {
      try { await api.mailForget(); } catch { /* nothing saved */ }
      state.settings.gmailOn = false; state.settings.gmailLast = 0;
      gmail.summary = null; gmail.error = '';
      save(); gmailSchedule(); paintWidgets();
    });
    bar.append(open, now, off);
    card.append(bar);
    return card;
  }
