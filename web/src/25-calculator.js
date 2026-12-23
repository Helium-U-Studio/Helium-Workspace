  // ---------- scientific calculator (C, and a card in the Widgets panel) ----------
  // The maths is in web/calc.js. This is the panel and the widget card. Both share one history,
  // one "ans" and one set of named values, and all of it is kept between sessions.
  const CALC_HISTORY = 50; // lines kept
  const CALC_VARS = 30; // named values kept
  const calc = { degrees: true, sci: false, pinned: false, ans: null, history: [], vars: {}, recall: -1 };
  const CALC_KEYS = [
    ['sin(', 'cos(', 'tan(', 'π', 'e', '⌫'],
    ['asin(', 'acos(', 'atan(', 'ln(', 'log(', 'AC'],
    ['√(', 'x²', 'xʸ', 'n!', '%', '('],
    ['7', '8', '9', '÷', 'mean(', ')'],
    ['4', '5', '6', '×', 'sd(', ','],
    ['1', '2', '3', '−', 'ans', 'EXP'],
    ['0', '.', '=', '+'],
  ];
  const CALC_INSERT = { 'x²': '^2', 'xʸ': '^', 'n!': '!', EXP: 'e' };
  const CALC_MORE = ['abs(', 'sqrt(', 'cbrt(', 'root(', 'exp(', 'log2(', 'logb(', 'sinh(', 'cosh(', 'tanh(', 'floor(', 'ceil(', 'round(', 'nCr(', 'nPr(', 'min(', 'max(', 'sum(', 'median(', 'var(', 'hypot(', 'deg(', 'rad(', ' mod '];

  const calcOpts = () => ({ degrees: calc.degrees, ans: calc.ans, vars: calc.vars });
  const calcShow = (v) => Calc.format(v, { sci: calc.sci, group: !calc.sci });
  // what is written to the data file (settings.calc); only plain finite numbers go in
  const calcSaved = () => ({ degrees: calc.degrees, sci: calc.sci, pinned: calc.pinned, history: calc.history.filter((h) => Number.isFinite(h.value)), vars: calc.vars });
  function calcLoad(saved) {
    if (!saved || typeof saved !== 'object') return;
    calc.degrees = saved.degrees !== false;
    calc.sci = !!saved.sci;
    calc.pinned = !!saved.pinned;
    calc.history = (Array.isArray(saved.history) ? saved.history : []).filter((h) => h && typeof h.text === 'string' && Number.isFinite(h.value)).slice(0, CALC_HISTORY).map((h) => ({ text: h.text.slice(0, 500), value: h.value }));
    calc.vars = {};
    for (const [k, v] of Object.entries(saved.vars && typeof saved.vars === 'object' ? saved.vars : {}).slice(0, CALC_VARS)) if (/^[a-z][a-z0-9]*$/.test(k) && Number.isFinite(v)) calc.vars[k] = v;
    calc.ans = calc.history.length ? calc.history[0].value : null;
  }

  // The answer to what is typed so far, or '' while it isn't a finished sum. Never throws.
  function calcPreview(text) {
    if (!text.trim()) return '';
    try { return calcShow(Calc.run(text, calcOpts()).value); } catch { return ''; }
  }
  // Works a line out for good: into the history, "ans" and (for "name = …") the named values.
  // Returns { ok, shown } or { ok: false, message }.
  function calcCommit(text) {
    text = text.trim();
    if (!text) return { ok: false, message: '' };
    try {
      const r = Calc.run(text, calcOpts());
      if (r.name) {
        if (!Number.isFinite(r.value)) return { ok: false, message: 'Only ordinary numbers can be given a name.' };
        if (!(r.name in calc.vars) && Object.keys(calc.vars).length >= CALC_VARS) return { ok: false, message: `You can keep ${CALC_VARS} named values. Remove one first.` };
        calc.vars[r.name] = r.value;
      }
      calc.ans = r.value;
      calc.history.unshift({ text, value: r.value });
      if (calc.history.length > CALC_HISTORY) calc.history.length = CALC_HISTORY;
      calc.recall = -1;
      save();
      return { ok: true, shown: calcShow(r.value) };
    } catch (e) {
      if (!(e instanceof Calc.CalcError)) console.error(e); // not one of the calculator's own messages: a bug worth seeing
      return { ok: false, message: e instanceof Calc.CalcError ? e.message : 'That couldn’t be calculated.' };
    }
  }
  async function calcCopy(value) {
    const plain = Calc.format(value, { sci: calc.sci }); // no thin spaces, so it pastes as a number
    try { if (api) await api.copyText(plain); else await navigator.clipboard.writeText(plain); toast(`Copied “${plain}”`); } catch { toast('Could not copy.'); }
  }
  // Behaviour shared by the panel's input and the widget's: live answer, Enter, history with
  // the arrow keys, and "ans" filled in when a line starts with an operator.
  function calcWireInput(input, out, onDone) {
    const preview = () => {
      const p = calcPreview(input.value);
      out.textContent = p ? `= ${p}` : '';
      out.classList.remove('bad');
      out.classList.toggle('dim', !!p);
    };
    input.addEventListener('input', () => { calc.recall = -1; preview(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const r = calcCommit(input.value);
        if (r.ok) { out.textContent = `= ${r.shown}`; out.classList.remove('bad', 'dim'); input.value = ''; onDone(); }
        else if (r.message) { out.textContent = r.message; out.classList.add('bad'); out.classList.remove('dim'); }
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (!calc.history.length) return;
        e.preventDefault();
        calc.recall = Math.max(-1, Math.min(calc.history.length - 1, calc.recall + (e.key === 'ArrowUp' ? 1 : -1)));
        input.value = calc.recall < 0 ? '' : calc.history[calc.recall].text;
        preview();
      } else if (!input.value && calc.ans !== null && ['+', '*', '/', '^', '×', '÷', '%', '!'].includes(e.key)) {
        // carrying on from the last answer: "× 2" straight after a result means "ans × 2"
        input.value = 'ans';
      }
    });
    return preview;
  }
  function calcType(text) {
    const input = $('#calc-input');
    const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
    if (!input.value && calc.ans !== null && /^[+×÷^!%]|^\^/.test(text)) { input.value = 'ans'; return calcType(text); }
    input.value = input.value.slice(0, a) + text + input.value.slice(b);
    input.focus();
    input.setSelectionRange(a + text.length, a + text.length);
    input.dispatchEvent(new Event('input'));
  }
  function calcKey(k) {
    const input = $('#calc-input');
    if (k === '=') return input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    if (k === 'AC') { input.value = ''; input.focus(); return input.dispatchEvent(new Event('input')); }
    if (k === '⌫') {
      const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
      const from = a === b ? Math.max(0, a - 1) : a;
      input.value = input.value.slice(0, from) + input.value.slice(b);
      input.focus();
      input.setSelectionRange(from, from);
      return input.dispatchEvent(new Event('input'));
    }
    calcType(CALC_INSERT[k] || k);
  }

  function paintCalcLists() {
    const vars = $('#calc-vars'), box = $('#calc-history');
    if (!vars || !box) return;
    vars.replaceChildren();
    for (const [name, value] of Object.entries(calc.vars)) {
      const chip = el('span', 'calc-var');
      const use = el('button', 'calc-var-use', `${name} = ${calcShow(value)}`);
      use.type = 'button';
      use.title = `Put ${name} into the sum`;
      use.onclick = () => calcType(name);
      const x = el('button', 'calc-var-x', '✕');
      x.type = 'button';
      x.setAttribute('aria-label', `Forget ${name}`);
      x.onclick = () => { delete calc.vars[name]; save(); paintCalcLists(); };
      chip.append(use, x);
      vars.append(chip);
    }
    box.replaceChildren();
    calc.history.forEach((h) => {
      const row = el('div', 'calc-row');
      const expr = el('button', 'calc-expr', h.text);
      expr.type = 'button';
      expr.title = 'Use this sum again';
      expr.onclick = () => { const i = $('#calc-input'); i.value = h.text; i.focus(); i.dispatchEvent(new Event('input')); };
      const res = el('button', 'calc-res', calcShow(h.value));
      res.type = 'button';
      res.title = 'Put this result into the sum (right-click copies it)';
      res.onclick = () => calcType(Calc.format(h.value));
      res.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); calcCopy(h.value); };
      row.append(expr, res);
      box.append(row);
    });
    $('#calc-clear').hidden = !calc.history.length;
  }

  function buildCalc(pop) {
    const head = el('div', 'mp-head');
    const title = el('div', 'mp-now');
    title.append(el('div', 'mp-title', 'Calculator'));
    const toggle = (id, text, tip, get, set) => {
      const b = el('button', 'btn ghost wg-mini', text());
      b.id = id;
      b.title = tip;
      b.setAttribute('aria-pressed', get() ? 'true' : 'false');
      b.onclick = () => { set(!get()); b.textContent = text(); b.setAttribute('aria-pressed', get() ? 'true' : 'false'); save(); paintCalcLists(); $('#calc-input').dispatchEvent(new Event('input')); $('#calc-input').focus(); };
      return b;
    };
    const mode = toggle('calc-mode', () => (calc.degrees ? 'DEG' : 'RAD'), 'Angles in degrees or radians', () => calc.degrees, (v) => { calc.degrees = v; });
    const sci = toggle('calc-sci', () => (calc.sci ? 'SCI' : 'NORM'), 'Show results normally, or always as ×10 to a power', () => calc.sci, (v) => { calc.sci = v; });
    const pin = toggle('calc-pin', () => (calc.pinned ? 'Pinned' : 'Pin'), 'Keep the calculator open while you work elsewhere', () => calc.pinned, (v) => { calc.pinned = v; });
    const x = el('button', 'icon-btn', '✕');
    x.setAttribute('aria-label', 'Close calculator');
    x.onclick = () => openCalc(false);
    head.append(title, mode, sci, pin, x);

    const input = el('input', 'plain-input calc-input');
    input.id = 'calc-input';
    input.placeholder = 'Type a sum, e.g. 2 sin(30) + √16';
    input.maxLength = 500;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-label', 'Calculation');
    const outRow = el('div', 'calc-out-row');
    const out = el('div', 'calc-out');
    out.id = 'calc-out';
    out.setAttribute('aria-live', 'polite');
    const copy = el('button', 'btn ghost wg-mini', 'Copy');
    copy.title = 'Copy the last result';
    copy.onclick = () => (calc.ans === null ? toast('Nothing to copy yet.') : calcCopy(calc.ans));
    outRow.append(out, copy);
    calcWireInput(input, out, paintCalcLists);
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); openCalc(false); } });

    const pickers = el('div', 'calc-pickers');
    const picker = (label, options) => {
      const s = el('select', 'rt-select');
      s.setAttribute('aria-label', label);
      s.append(new Option(label, ''));
      for (const [value, text] of options) s.append(new Option(text, value));
      s.onchange = () => { if (s.value) calcType(s.value); s.selectedIndex = 0; };
      pickers.append(s);
    };
    picker('More functions', CALC_MORE.map((f) => [f, f.trim().replace('(', '( )')]));
    picker('Constants', Calc.SCIENCE.map(([name, what]) => [name, `${what}`]));

    const keys = el('div', 'calc-keys');
    for (const k of CALC_KEYS.flat()) {
      const b = el('button', 'calc-key' + (/^[0-9.]$/.test(k) ? ' num' : k === '=' ? ' eq' : k === 'AC' || k === '⌫' ? ' del' : '') + (k === '0' ? ' zero' : ''), k);
      b.type = 'button';
      if (k === '⌫') b.setAttribute('aria-label', 'Delete');
      if (k === 'AC') b.setAttribute('aria-label', 'Clear the sum');
      b.onmousedown = (e) => e.preventDefault(); // keep the caret in the input
      b.onclick = () => calcKey(k);
      keys.append(b);
    }
    const vars = el('div', 'calc-vars');
    vars.id = 'calc-vars';
    const hist = el('div', 'calc-history');
    hist.id = 'calc-history';
    const foot = el('div', 'calc-foot');
    const clear = el('button', 'btn ghost wg-mini', 'Clear history');
    clear.id = 'calc-clear';
    clear.onclick = () => { calc.history = []; calc.recall = -1; save(); paintCalcLists(); };
    foot.append(el('span', 'set-hint', '↑ ↓ earlier sums · x = 5 names a value'), clear);
    pop.append(head, input, outRow, pickers, keys, vars, hist, foot);
  }
  function openCalc(show) {
    if (PANE) return paneAsk('openCalc', show);
    const pop = $('#calc-pop');
    pop.hidden = show === undefined ? !pop.hidden : !show;
    if (pop.hidden) return;
    openMusic(false);
    openAlarms(false);
    if (!pop.dataset.built) { pop.dataset.built = '1'; buildCalc(pop); }
    paintCalcLists();
    const r = $('#clock').getBoundingClientRect();
    pop.style.top = `${r.bottom + 8}px`;
    pop.style.left = `${Math.max(8, Math.min(window.innerWidth - 392, r.right - 380))}px`;
    $('#calc-input').focus();
  }
  // the small calculator in the Widgets panel: same history and "ans" as the full one
  function calcCard() {
    const card = el('section', 'wg wg-calc');
    const head = el('div', 'wg-head');
    const open = el('button', 'btn ghost wg-mini', 'Full calculator');
    open.title = 'All the buttons, functions and constants (C)';
    open.onclick = () => { closeWidgets(); openCalc(true); };
    head.append(el('h3', null, 'Calculator'), open);
    const input = el('input', 'plain-input calc-input');
    input.placeholder = 'Type a sum and press Enter';
    input.maxLength = 500;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-label', 'Quick calculation');
    const out = el('div', 'calc-out');
    out.setAttribute('aria-live', 'polite');
    const last = el('div', 'calc-mini-history');
    const paintLast = () => {
      last.replaceChildren();
      for (const h of calc.history.slice(0, 3)) {
        const row = el('button', 'calc-row calc-mini-row');
        row.type = 'button';
        row.title = 'Click to copy the result';
        row.append(el('span', 'calc-expr', h.text), el('b', null, calcShow(h.value)));
        row.onclick = () => calcCopy(h.value);
        last.append(row);
      }
    };
    calcWireInput(input, out, () => { paintLast(); if (!$('#calc-pop').hidden) paintCalcLists(); });
    paintLast();
    card.append(head, input, out, last);
    return card;
  }
  function wireCalc() {
    document.addEventListener('mousedown', (e) => {
      if (!$('#calc-pop').hidden && !calc.pinned && !e.target.closest('#calc-pop, #widgets, #palette, #ctx-menu')) openCalc(false);
    });
  }
