// The inside of one open document, deck or workbook (web/office.html). The Office section (web/src/56-office.js)
// asks for everything through window.Office; bytes and files are made anew here, because an editor
// only knows the kinds of its own page.
const root = document.getElementById('page');
const own = (b) => new Uint8Array(b);
const asFile = (bytes, type, name) => new File([own(bytes)], name || 'picture', { type });
const said = new Set();

window.Office = {
  /** kind: 'word', 'slides' or 'cells'. Resolves with the editor once the file is shown. */
  async open(kind, bytes, o) {
    const fonts = (o.fonts || []).map((f) => ({ ...f, data: own(f.data) }));
    if (kind === 'word') {
      const { openWord } = await import('./vendor/office/word.js'), w = openWord(root, { ...o, fonts });
      await w.load(own(bytes));
      return { ...w, picture: (p, opt) => w.picture(asFile(p.data, p.type, p.name), opt), redraw: (m, p) => w.redraw(m, asFile(p.data, p.type, p.name)), pdf: (f) => w.pdf(f.map((x) => ({ ...x, data: own(x.data) }))) };
    }
    if (kind === 'cells') {
      if (o.print) window.heliumPrint = (html) => o.print(html);
      const { openCells } = await import('./vendor/office/cells.js'), c = openCells(root, o);
      await c.load(own(bytes), o.name);
      return c;
    }
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/office/slides.css';
    await new Promise((done) => { css.onload = css.onerror = done; document.head.prepend(css); });
    const { openSlides } = await import('./vendor/office/slides.js'), s = openSlides(root, { ...o, fonts, bytes: own(bytes) });
    await s.opened;
    return { ...s, picture: (p, opt) => s.picture(asFile(p.data, p.type, p.name), opt), redraw: (m, p) => s.redraw(m, asFile(p.data, p.type, p.name)) };
  },
  /** A workbook of before 2007 (.xls), as the bytes of an .xlsx file. */
  modern: async (bytes) => (await import('./vendor/office/cells.js')).modern(own(bytes)),
  look(theme, accent, ink) {
    const h = document.documentElement; h.dataset.theme = theme;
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
