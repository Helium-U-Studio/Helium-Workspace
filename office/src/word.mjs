// The document editor as Helium uses it: open bytes, get bytes, and the few things Helium adds
// (citations, a reference list, live pictures, equations, reading the content for slides).
// Everything that touches the inside of the editor is in this file, so a new version of it has one
// place to be checked against.
import { mountEditor } from 'docx-vanilla-viewer';
import { runToInlineNodes, inlineNodeRun, markGenerated } from 'ooxml-core/docx/ui';
import { closeHistory } from 'prosemirror-history';
import { latexToOmmlXml } from 'ooxml-core/math';
import { TextSelection, NodeSelection } from 'prosemirror-state';
import { Fragment } from 'prosemirror-model';

const CITE = 'ADDIN HELIUM_CITE ', LIST = 'ADDIN HELIUM_REFERENCES ';
/** A change that is Helium's own writing (numbers, the list), not one for a reviewer to accept. */
const unrecorded = (tr) => tr.setMeta('dve-unrecorded', true);
const gone = (node) => node.marks.some((m) => m.type.name === 'deletion');
const CITE_LIMIT = 60000; // characters of one citation's hidden details

const fieldRuns = (instr, result) => [
  { text: '', fieldChar: 'begin' }, { text: '', fieldCode: ` ${instr} ` }, { text: '', fieldChar: 'separate' },
  ...result.map((r) => ({ ...r, field: { instr } })), { text: '', fieldChar: 'end' },
];
const inline = (schema, runs) => runs.flatMap((r) => runToInlineNodes(r, schema));

/** Helium's own fields in the document, in order. A reference list can go over many paragraphs. */
function fieldsOf(doc) {
  const out = [], open = [];
  doc.descendants((node, pos, parent, index) => {
    if (node.type.name !== 'paragraph') return true;
    node.forEach((child, offset) => {
      const run = inlineNodeRun(child), at = pos + 1 + offset;
      if (!run) return;
      if (run.fieldChar === 'begin') open.push({ kept: 0, lost: 0, from: at, para: pos, parent, index, code: '', done: false });
      const top = open[open.length - 1];
      if (!top) return;
      if (run.fieldCode !== undefined && !top.done) top.code += run.fieldCode;
      if (top.done && child.isText) top[gone(child) ? 'lost' : 'kept']++;
      if (run.fieldChar === 'separate') { top.done = true; top.result = at + child.nodeSize; }
      if (run.fieldChar === 'end') {
        open.pop();
        const instr = top.code.trim(), kind = instr.startsWith(CITE.trim()) ? 'cite' : instr.startsWith(LIST.trim()) ? 'list' : '';
        if (kind && (top.kept || !top.lost)) out.push({ // one whose text a reviewer sees as taken out no longer counts
          kind, instr, from: top.from, resultFrom: top.result, resultTo: at, to: at + child.nodeSize, para: top.para, paraEnd: pos + node.nodeSize, endPara: pos });
      }
    });
    return false;
  });
  return out;
}
const dataOf = (instr) => { try { return JSON.parse(instr.slice(instr.indexOf('{'))); } catch { return null; } };
const headingLevel = (attrs, styles) => {
  const s = styles && styles[attrs.style], name = (s && s.name) || attrs.style || '';
  const m = /^heading\s*([1-9])$/i.exec(name) || /^Heading([1-9])$/.exec(attrs.style || '');
  if (m) return Number(m[1]);
  return /^title$/i.test(name) ? 0 : Number.isInteger(attrs.outlineLevel) && attrs.outlineLevel < 9 ? attrs.outlineLevel + 1 : -1;
};

// What Helium does not offer: macros, add-ins, accounts, sharing over a server, anything that asks the internet.
const LESS = ['online-video', 'signature-line', 'insert-screenshot', 'add-ins', 'get-add-ins', 'my-add-ins', 'insert-models', 'macros', 'translate', 'thesaurus'];
// The page stays paper, whatever the colours around it: what the editor draws in a header is quieter ink, not light on white.
const PAPER = '.dve-print-header, .dve-print-footer { color: #202124; }';
const CALM = ':host([data-calm]) :is(office-ui-title-bar, office-ui-ribbon, office-ui-status-bar) { display: none; }'; // Focus view (3.8)

export function openWord(host, o) {
  const options = {
    fileName: o.name, reviewAuthor: o.author || 'You', theme: o.dark ? 'dark' : 'light', themeColors: o.colors, readOnly: !!o.readOnly,
    ribbonAddIns: o.addIns || [], hiddenActions: LESS, storage: null, fonts: o.fonts || [],
    fileProviders: [], onlineVideoHosts: [], collaboration: null,
    customization: { allowExternalContent: false, headerFooterCues: true, capabilities: { share: false } },
    onDocumentChange: () => o.onChange && o.onChange(),
    onDirtyChange: (d) => o.onDirty && o.onDirty(d),
    onDocumentError: (e) => o.onError && o.onError(e),
    onDocumentWarning: (m) => o.onWarning && o.onWarning(m),
    onFileCommand: (e) => o.onFileCommand && o.onFileCommand(e),
    onSelectionChange: () => o.onSelection && o.onSelection(),
  };
  const editor = mountEditor(host, options);
  // An option that is left out of update() goes back to what it was without us, so all of them go along each time.
  const set = (x) => editor.update(Object.assign(options, x));
  const paper = document.createElement('style'); paper.textContent = PAPER + CALM; editor.element.shadowRoot.append(paper);
  const core = () => editor.element.core;
  const view = () => { const v = core() && core().view; if (!v) throw new Error('The document is not open yet.'); return v; };
  const styles = () => (core().model.paragraphStyles && core().model.paragraphStyles.styles) || {};
  const send = (tr) => { if (tr.docChanged) view().dispatch(closeHistory(tr)); };
  const styleId = (...names) => { const s = styles(); for (const n of names) for (const id of Object.keys(s)) if (id === n || (s[id].name || '').toLowerCase() === n.toLowerCase()) return id; return ''; };

  /** Where something new goes: after the selection, and never inside one of Helium's own fields. */
  function insertAt(tr) {
    const at = tr.selection.to, f = fieldsOf(tr.doc).find((x) => at > x.from && at < x.to);
    return f && f.kind === 'cite' ? f.to : at;
  }

  const api = {
    editor,
    async load(bytes) { await editor.load(bytes); if (editor.getView() !== 'print') editor.setView('print'); },
    async save() { return new Uint8Array(await (await editor.save()).arrayBuffer()); },
    markClean: () => editor.markClean(),
    setDark: (dark, colors) => set({ theme: dark ? 'dark' : 'light', themeColors: colors }),
    setName: (fileName) => set({ fileName }),
    setAddIns: (ribbonAddIns) => set({ ribbonAddIns }),
    setReadOnly: (readOnly) => set({ readOnly }),
    focus: () => view().focus(),
    pages: () => editor.getPageCount(),
    destroy: () => editor.destroy(),

    // ---- citations ----
    citations: () => fieldsOf(view().state.doc).filter((f) => f.kind === 'cite').map((f) => ({ ...(dataOf(f.instr) || { items: [] }), at: f.from })),
    /** The citation the caret is in or beside, with its details. */
    citationHere() {
      const { from, to } = view().state.selection, f = fieldsOf(view().state.doc).find((x) => x.kind === 'cite' && from >= x.from && to <= x.to);
      return f ? { at: f.from, ...(dataOf(f.instr) || { items: [] }) } : null;
    },
    hasList: () => fieldsOf(view().state.doc).some((f) => f.kind === 'list'),
    style: () => { const f = fieldsOf(view().state.doc).map((x) => dataOf(x.instr)).find((d) => d && d.style); return f ? f.style : ''; },
    /** Puts a citation at the caret (`at` null) or changes the one that begins at `at`. */
    cite(data, at = null) {
      const instr = CITE + JSON.stringify(data), v = view(), tr = v.state.tr;
      if (instr.length > CITE_LIMIT) throw new Error('Too many sources in one citation.');
      const old = at === null ? null : fieldsOf(tr.doc).find((f) => f.kind === 'cite' && f.from === at);
      const from = old ? old.from : insertAt(tr), $at = tr.doc.resolve(from);
      if (!$at.parent.isTextblock) throw new Error('Click in the text first, where the citation should go.');
      const before = old ? '' : $at.parent.textBetween(0, $at.parentOffset, '', ' ').slice(-1);
      const gap = before && !/[\s([]/.test(before) && data.style !== 'raised' ? [{ text: ' ' }] : [];
      const nodes = inline(v.state.schema, [...gap, ...fieldRuns(instr, [{ text: '…' }])]);
      tr.replaceWith(from, old ? old.to : from, nodes);
      const end = from + nodes.reduce((n, x) => n + x.nodeSize, 0);
      tr.setSelection(TextSelection.create(tr.doc, end));
      send(tr);
    },
    removeCitation(at) { const v = view(), f = fieldsOf(v.state.doc).find((x) => x.kind === 'cite' && x.from === at); if (f) send(v.state.tr.delete(f.from, f.to)); },
    /** Puts the reference list at the end of the document (or at the caret), with its heading. */
    addList(style, heading, here) {
      if (api.hasList()) return;
      const v = view(), { schema } = v.state, tr = v.state.tr, h = styleId('Heading1', 'heading 1'), P = schema.nodes.paragraph;
      const body = P.create({ style: styleId('Bibliography') }, inline(schema, fieldRuns(LIST + JSON.stringify({ v: 1, style }), [{ text: '…' }])));
      const nodes = [P.create({ style: h, ...(h ? {} : { outlineLevel: 0 }) }, inline(schema, [{ text: heading, ...(h ? {} : { bold: true }) }])), body];
      const at = here ? tr.doc.resolve(tr.selection.to).after(1) : tr.doc.content.size;
      tr.insert(at, Fragment.fromArray(here ? nodes : [...nodes, P.create()]));
      send(tr);
    },
    /**
     * Writes every citation and the list again from what `render(citations, style)` gives
     * (web/cite.js). Nothing is touched where the text is already right. Returns how many changed.
     */
    refresh(render, wanted) {
      const v = view(), { schema, doc } = v.state, fields = fieldsOf(doc), cites = fields.filter((f) => f.kind === 'cite');
      const data = cites.map((f) => dataOf(f.instr) || { items: [] }), style = wanted || api.style() || 'harvard', out = render(data, style);
      const tr = v.state.tr; let changed = 0;
      for (const f of [...fields].reverse()) {
        if (f.kind === 'cite') {
          const i = cites.indexOf(f), t = out.texts[i]; if (!t) continue;
          const instr = CITE + JSON.stringify({ ...data[i], style: out.style });
          const same = instr === f.instr && doc.textBetween(f.resultFrom, f.resultTo) === t.text;
          if (same) continue;
          const first = doc.nodeAt(f.resultFrom), had = (first && inlineNodeRun(first)) || {};
          const look = { ...had }; for (const k of ['text', 'field', 'fieldChar', 'fieldCode', 'verticalAlign']) delete look[k];
          const made = Fragment.fromArray(inline(schema, fieldRuns(instr, [{ ...look, text: t.text, ...(t.raised ? { verticalAlign: 'superscript' } : {}) }])));
          markGenerated(tr, made).replaceWith(f.from, f.to, made); // not a change to review: Helium wrote it
          changed++;
        } else {
          const instr = LIST + JSON.stringify({ v: 1, style: out.style }), $a = doc.resolve(f.para), $b = doc.resolve(f.endPara);
          if ($a.parent !== $b.parent) continue; // the list was cut by a table: leave it alone
          const first = doc.nodeAt(f.para), attrs = { ...first.attrs, id: '', hangingTwips: 567, indentLeftTwips: 567, indentStartTwips: null, firstLineTwips: null, tabStops: null, bookmarks: [] };
          const entries = out.list.length ? out.list : [{ runs: [{ text: 'Works you cite appear here.' }] }];
          const now = []; doc.nodesBetween(f.para, f.paraEnd, (n) => { if (n.type.name === 'paragraph') { now.push(n.textBetween(0, n.content.size, '', '')); return false; } return true; });
          const want = entries.map((e) => e.runs.map((r) => r.text).join(''));
          if (instr === f.instr && now.length === want.length && now.every((x, i) => x === want[i])) continue;
          const before = first.content.cut(0, f.from - f.para - 1), lastNode = doc.nodeAt(f.endPara), after = lastNode.content.cut(f.to - f.endPara - 1);
          const paras = entries.map((e, i) => {
            const runs = e.runs.flatMap((r) => r.text.split(/(\t)/).filter(Boolean).map((text) => ({ text, ...(r.i ? { italic: true } : {}), field: { instr } })));
            const shell = fieldRuns(instr, []);
            const all = [...(i === 0 ? shell.slice(0, 3) : []), ...runs, ...(i === entries.length - 1 ? shell.slice(3) : [])];
            let content = Fragment.fromArray(inline(schema, all));
            if (i === 0) content = before.append(content);
            if (i === entries.length - 1) content = content.append(after);
            return schema.nodes.paragraph.create(attrs, content);
          });
          markGenerated(tr, Fragment.fromArray(paras)).replaceWith(f.para, f.paraEnd, paras); changed++;
        }
      }
      if (changed) send(unrecorded(tr));
      return changed;
    },

    // ---- pictures that Helium can draw again ----
    /** Puts a picture at the caret. `mark` is kept in the file as the picture's title. */
    async picture(file, { mark = '', alt = '', width = 0 } = {}) {
      const before = new Set(); view().state.doc.descendants((n, p) => { if (n.type.name === 'image') before.add(n.attrs.partName); void p; });
      if (!(await core().inserts.insertPictureFile(file))) throw new Error('The picture could not be put there. Click in the text first.');
      const v = view(), tr = v.state.tr; let pos = -1;
      v.state.doc.descendants((n, p) => { if (n.type.name === 'image' && !before.has(n.attrs.partName)) pos = p; });
      if (pos < 0) return false;
      const n = v.state.doc.nodeAt(pos), k = width && n.attrs.widthPx > width ? width / n.attrs.widthPx : 1;
      send(tr.setNodeMarkup(pos, undefined, { ...n.attrs, title: mark || null, altText: alt || n.attrs.altText, widthPx: n.attrs.widthPx * k, heightPx: n.attrs.heightPx * k }));
      return true;
    },
    pictures(prefix) { const out = []; view().state.doc.descendants((n) => { if (n.type.name === 'image' && String(n.attrs.title || '').startsWith(prefix)) out.push({ mark: n.attrs.title, alt: n.attrs.altText || '', width: n.attrs.widthPx, height: n.attrs.heightPx }); }); return out; },
    pictureHere() { const s = view().state.selection; return s instanceof NodeSelection && s.node.type.name === 'image' ? { mark: s.node.attrs.title || '', alt: s.node.attrs.altText || '' } : null; },
    /** Draws the pictures with this mark again, each at the width it has now. */
    async redraw(mark, file) {
      const spots = []; view().state.doc.descendants((n, p) => { if (n.type.name === 'image' && n.attrs.title === mark) spots.push(p); });
      for (const pos of spots) {
        const v = view(), n = v.state.doc.nodeAt(pos); if (!n || n.type.name !== 'image') continue;
        const was = n.attrs;
        v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, pos)));
        await core().inserts.changePicture(file);
        const v2 = view(), m = v2.state.doc.nodeAt(pos); if (!m || m.type.name !== 'image') continue;
        const ratio = (m.attrs.heightPx / m.attrs.widthPx) || (was.heightPx / was.widthPx);
        send(v2.state.tr.setNodeMarkup(pos, undefined, { ...m.attrs, title: was.title, altText: was.altText, widthPx: was.widthPx, heightPx: was.widthPx * ratio }));
      }
      return spots.length;
    },

    /** An equation written in LaTeX, as a real Word equation. */
    equation(latex, display) {
      const omml = latexToOmmlXml(latex, !!display);
      if (!omml) throw new Error('That is not LaTeX Helium can read.');
      const v = view(), node = v.state.schema.nodes.equation.create({ omml, display: !!display });
      send(v.state.tr.replaceSelectionWith(node, false).scrollIntoView());
    },
    /** Words that were spoken, at the caret, with a space before them where one is missing. */
    dictated(t) {
      const v = view(), { $from } = v.state.selection, before = $from.parent.textBetween(0, $from.parentOffset, '', ' ').slice(-1);
      api.text((before && !/[\s([“‘"']/.test(before) ? ' ' : '') + t);
    },
    /** What Read aloud says: the selection, or everything from the paragraph the caret is in. Taken-out text is left out. */
    aloud() {
      const { doc, selection: s } = view().state, from = s.empty ? s.$from.start(s.$from.depth) : s.from, to = s.empty ? doc.content.size : s.to, out = [];
      doc.nodesBetween(from, to, (n, p) => {
        if (n.type.name === 'paragraph') { out.push('\n'); return true; }
        if (n.isText && !gone(n)) out.push(n.text.slice(Math.max(0, from - p), to - p)); else if (n.type.name === 'hardBreak') out.push('\n');
        return true;
      });
      return out.join('').trim();
    },
    /** Only the pages: no ribbon, title or status bar. */
    calm: (on) => { editor.element.toggleAttribute('data-calm', !!on); },
    /** Where you are in the document, and back to it another time. */
    place() { const c = editor.element.shadowRoot.querySelector('.dve-canvas'); return { p: view().state.selection.from, y: Math.round(c ? c.scrollTop : 0) }; },
    async backTo({ p = 0, y = 0 } = {}) {
      const v = view(), at = Math.max(0, Math.min(Number(p) || 0, v.state.doc.content.size)); if (at < 2) return;
      v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(at))));
      const c = editor.element.shadowRoot.querySelector('.dve-canvas'); for (let i = 0; c && i < 40 && c.scrollHeight < y + c.clientHeight; i++) await new Promise((r) => setTimeout(r, 50)); // the pages are still being laid out
      if (c) c.scrollTop = Number(y) || 0;
    },
    text(t) { const v = view(); send(v.state.tr.insertText(t, v.state.selection.from, v.state.selection.to)); },

    // ---- reading the document, for slides and for the Library ----
    content() {
      const out = [], S = styles(), bytes = (part) => { try { return core().imageMedia.lookup(part); } catch { return undefined; } };
      const runsOf = (p) => { const runs = []; p.forEach((c) => {
        const r = inlineNodeRun(c);
        if (c.type.name === 'equation') runs.push({ omml: c.attrs.omml, text: '' });
        else if (r && r.text && !r.hidden) runs.push({ text: r.text, ...(r.bold ? { b: true } : {}), ...(r.italic ? { i: true } : {}), ...(r.verticalAlign === 'superscript' ? { sup: true } : {}), ...(r.verticalAlign === 'subscript' ? { sub: true } : {}) });
        else if (c.type.name === 'hardBreak') runs.push({ text: '\n' });
      }); return runs; };
      const images = (p) => p.descendants((c) => { if (c.type.name === 'image' && c.attrs.partName) { const data = bytes(c.attrs.partName); if (data) out.push({ t: 'img', data, type: c.attrs.contentType, w: c.attrs.widthPx, h: c.attrs.heightPx, alt: c.attrs.altText || '', mark: c.attrs.title || '' }); } });
      view().state.doc.forEach((n) => {
        if (n.type.name === 'paragraph') {
          const l = headingLevel(n.attrs, S), runs = runsOf(n), text = runs.map((r) => r.text).join('').trim();
          const style = ((S[n.attrs.style] || {}).name || n.attrs.style || '').toLowerCase();
          if (text || runs.some((r) => r.omml)) out.push(l >= 0 ? { t: 'h', l, runs } : n.attrs.numId || /^list/.test(style) ? { t: 'li', l: n.attrs.ilvl || 0, o: /number/.test(style) || /^\d|^[a-z][.)]/i.test(n.attrs.listLabelText || ''), runs } : { t: 'p', style, runs });
          images(n);
        } else if (n.type.name === 'table') {
          const rows = []; n.forEach((row) => { const cells = []; row.forEach((c) => { const runs = []; c.descendants((p) => { if (p.type.name !== 'paragraph') return true; if (runs.length) runs.push({ text: '\n' }); runs.push(...runsOf(p)); return false; }); cells.push(runs); }); rows.push(cells); });
          out.push({ t: 'table', rows });
        }
      });
      return out;
    },
    outline: () => api.content().filter((b) => b.t === 'h').map((b) => ({ l: b.l, text: b.runs.map((r) => r.text).join('') })),
    plain: () => view().state.doc.textBetween(0, view().state.doc.content.size, '\n', (n) => (n.type.name === 'hardBreak' ? '\n' : n.type.name === 'equation' ? ' ' : '')),
    /** The names of the fonts the document asks for, for the PDF. */
    fonts() {
      const found = new Set(), add = (x) => { if (typeof x === 'string' && x) found.add(x); };
      JSON.stringify([core().model.paragraphStyles, core().model.characterStyles, core().model.theme, core().model.tableStyles], (k, v) => { if (/^(fontFamily|latin|major|minor|majorLatin|minorLatin|typeface)/i.test(k)) add(v); return v; });
      view().state.doc.descendants((n) => { for (const m of n.marks) for (const k of Object.keys(m.attrs)) if (/font_?family/i.test(k)) add(m.attrs[k]); });
      return [...found].slice(0, 60);
    },
    async pdf(fonts) { const out = await editor.element.exportPdf({ fonts }); return { bytes: out.bytes || out.data || out, notes: out }; },
  };
  return api;
}
