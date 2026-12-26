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
const out = join(here, '..', 'web', 'vendor', 'office');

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
];
const mended = new Set();
const mends = {
  name: 'mends',
  setup(b) {
    for (const re of new Map(MENDS.map((m) => [String(m[0]), m[0]])).values()) b.onLoad({ filter: re }, (a) => {
      let text = readFileSync(a.path, 'utf8');
      for (const [file, from, to] of MENDS) { if (!file.test(a.path)) continue; if (text.split(from).length !== 2) throw new Error(`office: a mend does not fit ${a.path} any more`); text = text.replace(from, () => to); mended.add(from); }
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
  bundle: true, format: 'esm', splitting: true, minify: true, legalComments: 'none',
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
