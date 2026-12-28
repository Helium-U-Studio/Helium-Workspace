// The inside of one open document, deck or workbook (web/office.html). The Office section (web/src/56-office.js)
// asks for everything through window.Office; bytes and files are made anew here, because an editor
// only knows the kinds of its own page.
const root = document.getElementById('page');
const own = (b) => new Uint8Array(b);
const asFile = (bytes, type, name) => new File([own(bytes)], name || 'picture', { type });
const said = new Set();

// Reading an editor's program takes longer than reading most files. The section asks for it as soon as it knows which
// kind of file comes next (ready), often before the file is clicked (3.8.1).
let css = null;
const program = {
  word: () => import('./vendor/office/word.js'),
  cells: () => import('./vendor/office/cells.js'),
  slides: async () => {
    if (!css) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'vendor/office/slides.css'; css = new Promise((done) => { l.onload = l.onerror = done; document.head.prepend(l); }); }
    const [m] = await Promise.all([import('./vendor/office/slides.js'), css]); return m;
  },
};

window.Office = {
  /** Reads the program of one kind of file, without opening anything. */
  ready: async (kind) => { await program[kind](); },
  /** kind: 'word', 'slides' or 'cells'. Resolves with the editor once the file is shown. */
  async open(kind, bytes, o) {
    const fonts = (o.fonts || []).map((f) => ({ ...f, data: own(f.data) }));
    if (kind === 'word') {
      const { openWord } = await program.word(), w = openWord(root, { ...o, fonts });
      await w.load(own(bytes));
      return { ...w, picture: (p, opt) => w.picture(asFile(p.data, p.type, p.name), opt), redraw: (m, p) => w.redraw(m, asFile(p.data, p.type, p.name)), pdf: (f) => w.pdf(f.map((x) => ({ ...x, data: own(x.data) }))) };
    }
    if (kind === 'cells') {
      if (o.print) window.heliumPrint = (html) => o.print(html);
      const { openCells } = await program.cells(), c = openCells(root, o);
      await c.load(own(bytes), o.name);
      return c;
    }
    const { openSlides } = await program.slides(), s = openSlides(root, { ...o, fonts, bytes: own(bytes) });
    await s.opened;
    return { ...s, picture: (p, opt) => s.picture(asFile(p.data, p.type, p.name), opt), redraw: (m, p) => s.redraw(m, asFile(p.data, p.type, p.name)) };
  },
  /** A workbook of before 2007 (.xls), as the bytes of an .xlsx file. */
  modern: async (bytes) => (await program.cells()).modern(own(bytes)),
  look(theme, accent, ink, still) {
    const h = document.documentElement; h.dataset.theme = theme; h.dataset.still = String(!!still); // still: the caret jumps instead of gliding
    // on white the accent is letters and lines as well: darker, so that they can be read
    if (accent) h.style.setProperty('--accent', theme === 'light' ? `color-mix(in srgb, ${accent} 68%, #0b2a6b)` : accent);
    if (ink) h.style.setProperty('--accent-ink', theme === 'light' ? '#fff' : ink);
  },
  /** What went wrong in here, once each, for the diagnostics. */
  errors: () => [...said],
};
const note = (m) => { if (said.size < 50) said.add(String(m).slice(0, 300)); };
window.addEventListener('error', (e) => note(e.message));
window.addEventListener('unhandledrejection', (e) => note((e.reason && e.reason.message) || e.reason));
