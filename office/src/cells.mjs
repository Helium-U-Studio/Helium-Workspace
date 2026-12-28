// The workbook editor as Helium uses it: open bytes, get bytes, print, and hand a sheet over to
// Helium's own Sheets. Everything that touches the inside of the editor is in this file.
import { mountEditor, displayText, loadLegacyXls, saveWorkbook, forEachCell } from 'xlsx-vanilla-viewer';
import { buildPrintHtml } from '../node_modules/ooxml-ui/dist/chunk-LLWXNOB5.js'; // not offered by the package itself; build.mjs mends the same file

// What Helium does not offer: add-ins, accounts, sharing over a server, data from the internet. A password would
// make a file office.rs does not take back: the workspace lock and the Vault are for that.
const LESS_PAGES = { share: false }, LESS = ['home.add-ins', 'insert.get-add-ins', 'insert.my-add-ins', 'insert.forms', 'insert.3d-models', 'insert.screenshot', 'file.encrypt'];

export function openCells(host, o) {
  const options = {
    fileName: o.name, authorName: o.author || 'You', theme: o.dark ? 'dark' : 'light', readOnly: !!o.readOnly,
    ribbonAddIns: o.addIns || [], hiddenActions: LESS, storage: null, fileProviders: [], collaboration: null, googleFonts: false,
    customization: { allowExternalContent: false, capabilities: LESS_PAGES },
    onWorkbookChange: () => o.onChange && o.onChange(),
    onDirtyChange: (d) => o.onDirty && o.onDirty(d),
    onWorkbookError: (e) => { failed = e; if (o.onError) o.onError(e); },
    onWorkbookWarning: (m) => o.onWarning && o.onWarning(m),
    onFileCommand: (e) => o.onFileCommand && o.onFileCommand(e),
  };
  const editor = mountEditor(host, options);
  const calm = document.createElement('style'); calm.textContent = ':host([data-calm]) :is(office-ui-title-bar, office-ui-ribbon, office-ui-status-bar) { display: none; }'; editor.element.shadowRoot.append(calm); // Focus view (3.8)
  // An option that is left out of update() goes back to what it was without us, so all of them go along each time.
  const set = (x) => editor.update(Object.assign(options, x));
  let failed = null;
  const book = () => { const b = editor.element.workbook; if (!b) throw new Error('The workbook is not open yet.'); return b; };
  return {
    editor,
    async load(bytes, name) { failed = null; await editor.load(bytes, name); if (failed) throw failed; },
    async save() { return new Uint8Array(await (await editor.save()).arrayBuffer()); },
    markClean: () => editor.markClean(),
    setDark: (dark) => set({ theme: dark ? 'dark' : 'light' }),
    setName: (fileName) => set({ fileName }),
    calm: (on) => { editor.element.toggleAttribute('data-calm', !!on); },
    place: () => ({ s: editor.getActiveSheet() }),
    async backTo({ s = 0 } = {}) { if (s > 0 && s < book().sheets.length) editor.setActiveSheet(s); },
    destroy: () => editor.destroy(),
    /** The sheet in front, as text and formulas: { name, cells: { A1: { formula: '=B1*2', value: '4' } }, left } (`left`: cells over the limit). */
    sheet(most = 20000) {
      const b = book(), s = b.sheets[editor.getActiveSheet()], cells = {}; let n = 0, left = 0;
      forEachCell(s, (cell, row, column) => {
        const formula = cell.formula, v = cell.value; if (formula === undefined && (v === null || v === undefined || v === '')) return;
        if (n >= most) { left++; return; }
        cells[letters(column) + (row + 1)] = { ...(formula ? { formula: `=${String(formula).replace(/^=/, '')}` } : {}), value: typeof v === 'number' || typeof v === 'string' ? String(v) : displayText(b, cell) }; n++;
      });
      return { name: s.name, cells, left };
    },
    /** The sheet in front as a page to print: the pages the workbook itself asks for. */
    printable: (title) => buildPrintHtml(book(), editor.getActiveSheet(), title),
  };
}
const letters = (c) => { let s = ''; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/** A workbook of before 2007 (.xls) as an .xlsx file. */
export async function modern(bytes) { return new Uint8Array(await saveWorkbook(await loadLegacyXls(bytes), 'xlsx')); }
