// Bundles the document, slide and workbook editors into web/vendor/office (3.7.3).
//
//   cd office && npm ci --ignore-scripts && npm run build
//
// The result is kept in the repository, so building Helium itself needs none of this. Versions are
// pinned by package-lock.json. Left out on purpose: running macros (a file from elsewhere must never
// run a program), the AI panel, the add-in runtime, working together over a server, 3D models, and the
// editors' other languages (Helium is in English).
import { build } from 'esbuild';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.HELIUM_OFFICE_OUT || join(here, '..', 'web', 'vendor', 'office');
/** A build for test/office-pages: readable, and every page that is patched is compared with one drawn in full. Never shipped. */
const CHECK = process.env.HELIUM_OFFICE_CHECK === '1', READABLE = CHECK || process.env.HELIUM_OFFICE_CHECK === 'readable';
if (READABLE && !process.env.HELIUM_OFFICE_OUT) throw new Error('office: a check build needs HELIUM_OFFICE_OUT');

/** What Helium does not ship. Each becomes an empty part that says so if anything asks for it. */
const LEFT_OUT = [
  /^ooxml-core\/automation(\/|$)/, /^ooxml-core\/vba\/(run|worker-source)$/,
  /^(ai|zod|three|y-websocket|y-webrtc|html2canvas)(\/|$)/, /\/ai-panel-[A-Z0-9]+\.js$/, /-locale-(fr|de|es|ja|ko|zh-CN)\.mjs$/, /^\.\/ai\/index\.mjs$/,
];
const leftOut = {
  name: 'left-out',
  setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => (LEFT_OUT.some((re) => re.test(a.path)) ? { path: a.path.replace(/\.m?js$/, ''), namespace: 'left-out', sideEffects: false } : null));
    b.onLoad({ filter: /.*/, namespace: 'left-out' }, () => ({
      loader: 'js',
      contents: `const no = () => { throw new Error('This part is not in Helium.'); };
        module.exports = new Proxy({}, { get: (_, k) => (k === 'then' || k === '__esModule' || typeof k === 'symbol' ? undefined : no), has: () => true });`,
    }));
  },
};

/** Small mends to the pinned versions, each looked for word by word: a build stops when one is not found. */
const MENDS = [
  // An empty title held one empty piece of text, which counted as written on, so its hint was never shown.
  [/ooxml-ui\/dist\/pptx\/chunk-CWE7MXGZ\.mjs$/, 'element.textSegments && element.textSegments.length > 0 ? true : !!element.text : false;', 'element.textSegments && element.textSegments.some((s) => (s.text && !s.bulletInfo) || s.equationXml || s.fieldType) ? true : !!element.text : false;'],
  // …and an empty box let a click fall through to the slide behind it, so an empty title could not be written in.
  [/ooxml-ui\/dist\/pptx\/chunk-CWE7MXGZ\.mjs$/, 'return isHollowShapeElement(element) || buildSilhouetteHitArea(element) !== void 0;', 'return !element.promptText && (isHollowShapeElement(element) || buildSilhouetteHitArea(element) !== void 0);'],
  // What was typed in an empty box landed before the box's own empty line, which then stayed as an empty paragraph.
  [/ooxml-ui\/dist\/pptx\/chunk-CWE7MXGZ\.mjs$/, 'if (!segments?.length)\n    return surface.textContent = initialText, surface;', 'if (!segments?.some((s) => s.text || s.bulletInfo || s.equationXml || s.fieldType || s.isLineBreak))\n    return surface.textContent = initialText, surface;'],
  // The boxes of a new slide did not take over the bullets of their layout; those of an opened file do.
  [/ooxml-core\/dist\/chunk-SRJTM3UV\.mjs$/, '...Object.keys(textStyle).length > 0 ? { textStyle } : {}\n    };\n    if (placeholderType2', '...Object.keys(textStyle).length > 0 ? { textStyle } : {},\n      ...resolver.firstBullet(defaults, textStyle)\n    };\n    if (placeholderType2'],
  [/ooxml-core\/dist\/chunk-SRJTM3UV\.mjs$/, 'applyLevelDefaults: (textStyle, level) => this.applyPlaceholderLevelDefaults(textStyle, level)\n      }\n    );\n    const sldLayout', 'applyLevelDefaults: (textStyle, level) => this.applyPlaceholderLevelDefaults(textStyle, level),\n        firstBullet: (defaults, style) => { const b = this.createBulletInfoFromLevelStyle(defaults && defaults.levelStyles && defaults.levelStyles[0], 0); return b && !b.none ? { textSegments: [{ text: b.char ? `${b.char} ` : this.formatAutoNumber(b.autoNumType, 1), style: { ...style }, bulletInfo: b }] } : {}; }\n      }\n    );\n    const sldLayout'],
  // The workbook editor prints through a frame of its own; Helium prints in one way everywhere (56-office.js).
  [/ooxml-ui\/dist\/chunk-LLWXNOB5\.js$/, 'function printHtml(doc, html, waitForFonts) {', 'function printHtml(doc, html, waitForFonts) {\n  if (globalThis.heliumPrint) return void globalThis.heliumPrint(html);'],
  // “Add slide” made a slide without a layout: no title to click, none of the deck's own look. slides.mjs says which comes next.
  [/pptx-vanilla-viewer\/dist\/index\.js$/, 'return {addSlide(){let n=t.get();if(!n.editable)return;', 'return {addSlide(){let n=t.get();if(!n.editable)return;const heliumNext=globalThis.heliumNextLayout?.(n);if(heliumNext)return this.insertSlideFromLayout(heliumNext.path,heliumNext.name);'],
  // --- 3.7.4: less work for each key and each step of a drag (src/calm.mjs) ---
  // A page is brought up to date in place; before, every page near the one in sight was drawn anew for each key.
  [/ooxml-ui\/dist\/chunk-UYILDS5N\.js$/, "import { pictureElement } from './chunk-AMJYQBNV.js';", "import { pictureElement } from './chunk-AMJYQBNV.js';\nimport { patchPage, decorateNow } from '../../../src/calm.mjs';"],
  [/ooxml-ui\/dist\/chunk-UYILDS5N\.js$/, 'existing ? window.update(pageIndex, draw) : window.add(sheet, draw);', `const heliumView = { page, of: result2.pages.length, media, labels, borders: options2.pageBorders?.[page.sectionIndex], decorate: (into, i) => options2.onPageRender?.(into, i) };
      if (!existing) { window.add(sheet, draw); window.pages[pageIndex].view = heliumView; }
      else if (patchPage(window, pageIndex, heliumView, { hits, block: renderBlock, line: renderLine, footnotes: footnoteArea, revised: revisedFloatAnchors, float: (float, m) => {
        const picture = printPicture(float, m, float.xPx, float.yPx);
        picture.classList.add('dve-print-float'), picture.dataset.blockId = float.blockId, picture.dataset.floatIndex = String(float.index), picture.dataset.originX = String(float.originXPx), picture.dataset.originY = String(float.originYPx), float.behindText && picture.classList.add('dve-print-float-behind'), float.revision && markRevisedDrawing(picture, float.revision.style), picture.style.left = \`\${float.xPx}px\`, picture.style.top = \`\${float.yPx}px\`;
        return picture;
      } }, draw)) window.pages[pageIndex].draw = draw;
      else window.update(pageIndex, draw);`],
  [/ooxml-ui\/dist\/chunk-UYILDS5N\.js$/, 'renderAll: () => window.all(),\n    pageSnapshot: (index) => window.snapshot(index),', 'renderAll: () => { decorateNow(window); window.all(); },\n    pageSnapshot: (index) => { decorateNow(window); return window.snapshot(index); },'],
  [/ooxml-ui\/dist\/chunk-KSA3W7OP\.js$/, 'holdLayout(value, page) {\n', 'holdLayout(value, page) {\n      value || heliumAnew();\n'],
  // A letter was shown 32 ms after its key at the earliest, however quick the layout.
  [/ooxml-ui\/dist\/chunk-KSA3W7OP\.js$/, 'pendingModel = null, latest && relayout(latest);\n      }, RELAYOUT_DELAY_MS));', 'pendingModel = null; if (latest) { const heliumAt = performance.now(); relayout(latest); heliumTook = performance.now() - heliumAt; }\n      }, heliumWait(heliumTook)));'],
  [/ooxml-ui\/dist\/chunk-KSA3W7OP\.js$/, 'var RELAYOUT_DELAY_MS = 32;', 'var heliumTook = 20;'],
  // What a header holds is worked out only when one is drawn.
  [/ooxml-ui\/dist\/chunk-KSA3W7OP\.js$/, 'onPageRender: createPageDecorator(', 'onPageRender: heliumLazy(() => createPageDecorator('],
  [/ooxml-ui\/dist\/chunk-KSA3W7OP\.js$/, 'storyOptions\n      ),\n      lineNumbers', 'storyOptions\n      )),\n      lineNumbers'],
  // A page is a world of its own: what changes in one is not worked out for the others. (Not content-visibility: it made scrolling late.)
  [/ooxml-ui\/dist\/chunk-DAV4VNWU\.js$/, '.dve-print-page {\n\tposition: relative;', '.dve-print-page {\n\tcontain: layout paint style;\n\tposition: relative;'],
  // The caret had the colour of the app's own letters: nearly white on the white page in the dark look (3.8). The page is
  // always paper, so the caret is always black, with a thin light edge that only shows where the text has a dark fill.
  [/ooxml-ui\/dist\/chunk-DAV4VNWU\.js$/, '.dve-print-caret {\n\tbackground: currentColor;', '.dve-print-caret {\n\tbackground: #000;\n\tbox-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.75);'],
  [/ooxml-ui\/dist\/chunk-DAV4VNWU\.js$/, 'width: `${caret ? 1 : rect.width / (scale || 1)}px`,', 'width: `${caret ? 1.5 / (scale || 1) : rect.width / (scale || 1)}px`,'],
  // The caret follows each key at once; the ribbon a moment after the last key, not between two of them.
  [/ooxml-ui\/dist\/chunk-DAV4VNWU\.js$/, 'this.refreshControls(), remote && leftOut.count > this.leftOutSeen', 'this.heliumFollow(docChanged), remote && leftOut.count > this.leftOutSeen'],
  [/ooxml-ui\/dist\/chunk-DAV4VNWU\.js$/, '    () => core.refreshControls(),\n    () => core.reviewDisplayMode,', '    () => core.heliumFollow(false),\n    () => core.reviewDisplayMode,'],
  [/ooxml-ui\/dist\/chunk-DAV4VNWU\.js$/, '  refreshControls() {\n    this.mailings?.state.preview', `  /** \`waits\`: the page is about to be laid out, and this is called again after it. */
  heliumFollow(waits) {
    const { printLayout, printEditing, printFloats } = this.shell;
    if (!(waits && this.pages.viewMode === 'print')) this.pages.viewMode === 'print' && (printLayout?.refreshCurrentPage(false), printEditing?.refresh(), printFloats?.refresh());
    (this.heliumControls ??= heliumCalm(() => { this.view && !this.view.isDestroyed && this.refreshControls(); }))();
  }
  refreshControls() {
    this.mailings?.state.preview`],
  // The ribbon of the slides was made anew, galleries and all, for each step of a drag.
  [/pptx-vanilla-viewer\/dist\/index\.js$/, 'let h=oc({store:o,getChrome:e.getChrome,', 'let h=((a)=>heliumCalm(oc(a),()=>a.store.get().interactionActive,300))({store:o,getChrome:e.getChrome,'],
  // …and so did the ribbon of a workbook for each cell the cursor went over.
  [/ooxml-ui\/dist\/xlsx\.js$/, 'ribbon.refresh(), titleBar.refresh(), ribbonActions.refresh()', '(core.heliumRibbon ??= heliumCalm(() => element.isConnected && ribbon.refresh()))(), titleBar.refresh(), ribbonActions.refresh()'],
  // --- 3.8.1 ---
  // A letter that leaves its paragraph in shape does not lay the document out again (src/shape.mjs).
  [/ooxml-core\/dist\/docx\/layout\/index\.mjs$/, '(input, sessionMeasure) => layoutDocumentIncremental(input, sessionMeasure, memory)', `(input, sessionMeasure) => heliumShaped(input, memory, {
    full: () => layoutDocumentIncremental(input, sessionMeasure, memory), anew: () => layoutDocument(input, sessionMeasure), same: sameBlock,
    paragraph: (p, width, note) => layoutParagraph(p, width, sessionMeasure, note),
    table: (t, width) => resolveTableAutofit(t, width, sessionMeasure),
    keys: () => { const out = []; for (let i = 0; i < input.sections.length; i++) { const s = input.sections[i], info = input.storyMargins ? getStoryMarginsInfo(input.storyMargins, i, s.page) : void 0; if (input.storyMargins && !info) return null; out.push(sectionContextKey(s, input, info)); } return out; }
  })`],
  // The page after a page break inside a paragraph was taken for the paragraph's first page: after some changes the paragraph stood there twice.
  [/ooxml-core\/dist\/docx\/layout\/index\.mjs$/, 'line.sourceStart === 0)', 'line.sourceStart === 0 && !seenTables.has(first4.blockId))'],
  [/ooxml-core\/dist\/docx\/layout\/index\.mjs$/, 'if (box.kind === "table") seenTables.add(box.blockId);', 'seenTables.add(box.blockId);'],
  // Without a footnote on these lines there is nothing to look for in them (it was done for each line of each paragraph after an Enter).
  [/ooxml-core\/dist\/docx\/layout\/index\.mjs$/, 'const notes = notesFor(lines);\n', 'const notes = notesFor(lines);\n    if (placement.footnotes && !notes.length) return cursor.holdFootnotes(paragraph.id, notes, bodyMinimum), notes;\n'],
  // Scrolling within a page changes nothing the bars, the caret or the page list show.
  [/ooxml-ui\/dist\/chunk-DAV4VNWU\.js$/, 'printLayout?.refreshCurrentPage(), printEditing?.refresh();\n    let status = printLayout?.pageStatus();', `printLayout?.refreshCurrentPage();
    let status = printLayout?.pageStatus();
    const heliumSeen = status && \`\${status.current} \${status.total} \${printLayout.layoutVersion()} \${this.locale}\`;
    if (heliumSeen && heliumSeen === this.heliumSeen) return;
    this.heliumSeen = heliumSeen, printEditing?.refresh();`],
  [/ooxml-ui\/dist\/chunk-DAV4VNWU\.js$/, 'relabelChrome(locale, active, ready) {\n', 'relabelChrome(locale, active, ready) {\n    const heliumLabels = `${locale} ${active} ${ready}`; if (heliumLabels === this.heliumLabels) return; this.heliumLabels = heliumLabels;\n'],
  // The caret glides along the line.
  [/ooxml-ui\/dist\/chunk-DAV4VNWU\.js$/, 'previousDoc = view.state.doc, previousHead = head, !view.composing)', 'previousDoc = view.state.doc, previousHead = head, empty && !dragging && heliumGlide(overlay, marker2), !view.composing)'],
  [/ooxml-ui\/dist\/pptx\/chunk-L5HF2MGK\.mjs$/, 'let binary = atob(payload), bytes = new Uint8Array(binary.length);\n      for (let i = 0; i < binary.length; i++)\n        bytes[i] = binary.charCodeAt(i);\n      return new Blob([bytes], { type: mime });', 'return new Blob([heliumBytes(dataUrl)], { type: mime });'],
  // Dragging wrote the same words and roles again with every move, and each time all panels were looked at anew.
  [/ooxml-ui\/dist\/pptx\/chunk-CWE7MXGZ\.mjs$/, 'records.every(insideStage) || syncEditorChromeState(root, writer);', 'records.every((r) => insideStage(r) || heliumMoot(r, CHROME_INSPECTOR)) || syncEditorChromeState(root, writer);'],
  [/ooxml-ui\/dist\/pptx\/chunk-CWE7MXGZ\.mjs$/, 'attributeFilter: WATCHED_ATTRIBUTES', 'attributeOldValue: true,\n    attributeFilter: WATCHED_ATTRIBUTES'],
  // Fonts inside a presentation were unpacked and made into files in one small part of the bundle, which is also what some
  // malware does: Windows Defender took that part for it. The unpacking is in src/calm.mjs now, with everything else.
  [/ooxml-ui\/dist\/pptx\/chunk-Q5IXLOH6\.mjs$/, 'let binary = atob(dataUrl.slice(commaIndex + 1)), bytes = new Uint8Array(binary.length);\n      for (let i = 0; i < binary.length; i++)\n        bytes[i] = binary.charCodeAt(i);\n      return bytes;', 'return heliumBytes(dataUrl);'],
  // A workbook is packed in small steps by the web view (src/pack.mjs), not in one go that stops everything.
  [/ooxml-core\/dist\/xlsx\/chunks\/chunk-OWPCTFNA\.mjs$/, 'return writeZipIncrementalSync(base, updates, deletes, {\n        level: 3,\n        ...this.compressedParts ? { compressedParts: this.compressedParts } : {}\n      });', 'return heliumPack(updates, { level: 3, ...this.compressedParts ? { compressedParts: this.compressedParts } : {} }).then((o) => writeZipIncrementalSync(base, updates, deletes, o));'],
  [/ooxml-core\/dist\/xlsx\/chunks\/chunk-OWPCTFNA\.mjs$/, 'return writeZipIncrementalSync(null, updates, void 0, {\n      level: 3,\n      ...this.compressedParts ? { compressedParts: this.compressedParts } : {}\n    });', 'return heliumPack(updates, { level: 3, ...this.compressedParts ? { compressedParts: this.compressedParts } : {} }).then((o) => writeZipIncrementalSync(null, updates, void 0, o));'],
  [/ooxml-core\/dist\/xlsx\/chunks\/chunk-6RGAT2YR\.mjs$/, 'const raw = typeof payload === "string" ? utf8Encode.encode(payload) : payload;\n    const crc = crc32(raw);', 'const ready = options.ready?.get(name), raw = ready ? ready.raw : typeof payload === "string" ? utf8Encode.encode(payload) : payload;\n    const crc = ready ? ready.crc : crc32(raw);'],
  [/ooxml-core\/dist\/xlsx\/chunks\/chunk-6RGAT2YR\.mjs$/, 'const reused = memo?.lookup(name, raw, crc, level);', 'const reused = ready ? ready.data : memo?.lookup(name, raw, crc, level);'],
];
const mended = new Set();
const mends = {
  name: 'mends',
  setup(b) {
    for (const re of new Map(MENDS.map((m) => [String(m[0]), m[0]])).values()) b.onLoad({ filter: re }, (a) => {
      let text = readFileSync(a.path, 'utf8');
      for (const [file, from, to] of MENDS) { if (!file.test(a.path)) continue; if (text.split(from).length !== 2) throw new Error(`office: a mend does not fit ${a.path} any more`); text = text.replace(from, () => to); mended.add(from); }
      if (/helium(Calm|Lazy|Wait|Anew|Glide|Bytes|Moot)\(/.test(text)) text = `import { calm as heliumCalm, lazy as heliumLazy, layoutWait as heliumWait, drawAnew as heliumAnew, glide as heliumGlide, dataBytes as heliumBytes, moot as heliumMoot } from ${JSON.stringify(join(here, 'src', 'calm.mjs'))};\n${text}`;
      if (text.includes('heliumPack(')) text = `import { pack as heliumPack } from ${JSON.stringify(join(here, 'src', 'pack.mjs'))};\n${text}`;
      if (text.includes('heliumShaped(')) text = `import { ${CHECK ? 'checkedShape' : 'shaped'} as heliumShaped } from ${JSON.stringify(join(here, 'src', CHECK ? 'check.mjs' : 'shape.mjs'))};\n${text}`;
      if (CHECK) text = text.replace("{ patchPage, decorateNow } from '../../../src/calm.mjs'", "{ checkedPatch as patchPage, decorateNow } from '../../../src/check.mjs'");
      return { contents: text, loader: 'js' };
    });
  },
};

// What the editors work out beside the page. They look for these by name, next to the parts in c/.
const WORKERS = ['parse-worker', 'clipboard-worker', 'mailings-recipient-worker', 'xlsx-open-worker', 'xlsx-picture-compress-worker'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const r = await build({
  absWorkingDir: here,
  entryPoints: { word: 'src/word.mjs', slides: 'src/slides.mjs', cells: 'src/cells.mjs', ...Object.fromEntries(WORKERS.map((n) => [`c/${n}`, `node_modules/ooxml-ui/dist/${n}.js`])) },
  bundle: true, format: 'esm', splitting: true, minify: !READABLE, keepNames: READABLE, legalComments: 'none',
  target: ['es2022', 'safari16.4'], chunkNames: 'c/[hash]', outdir: out,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [leftOut, mends], metafile: true, logLevel: 'warning',
});
if (mended.size !== MENDS.length) throw new Error('office: a mend was never used');
if (process.env.META) writeFileSync(process.env.META, JSON.stringify(r.metafile));

// The licences of every package that is in the bundle.
const used = new Set();
for (const i of Object.keys(r.metafile.inputs)) {
  const m = i.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)\//);
  if (m) used.add(m[1]);
}
const text = ['The document, slide and workbook editors in this folder are made of these packages, bundled by office/build.mjs.', ''];
for (const name of [...used].sort()) {
  const dir = join(here, 'node_modules', name), p = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  text.push('='.repeat(78), `${name} ${p.version} - ${p.license || 'see below'}`, '');
  for (const f of readdirSync(dir).filter((x) => /^(licen[cs]e|notice|third-party)/i.test(x) && statSync(join(dir, x)).isFile())) text.push(readFileSync(join(dir, f), 'utf8').trim(), '');
}
writeFileSync(join(out, 'LICENSES.txt'), `${text.join('\n')}\n`);
const css = join(here, 'node_modules', 'pptx-vanilla-viewer', 'dist', 'styles.css');
if (existsSync(css)) writeFileSync(join(out, 'slides.css'), readFileSync(css));
const files = readdirSync(join(out, 'c'));
let total = 0; for (const f of files) total += statSync(join(out, 'c', f)).size;
console.log(`office: ${files.length + 4} files, ${(total / 1e6).toFixed(1)} MB, ${used.size} packages`);
