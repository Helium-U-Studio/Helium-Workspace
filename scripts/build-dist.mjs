// Writes web-dist/, the page exactly as it is put inside the app (tauri.conf.json frontendDist).
//   node scripts/build-dist.mjs      (npm run build:web runs it after build-web.mjs)
//
// Why not web/ itself: every download carries these files, and anyone can unpack them. So the parts
// in web/src and the notes on how vendor bundles are made stay out, and Helium's own scripts and
// styles go in without comments, names or layout (decision 044). This makes the code hard to read,
// not secret: a page has to be readable by the web view that shows it. Nothing private belongs in it.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'web'), to = join(root, 'web-dist');
const OUT = new Set(['src', join('vendor', 'live2d', 'entry.js'), join('vendor', 'vrm', 'entry.js')]);

rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true, filter: (p) => !OUT.has(relative(from, p)) });
let before = 0, after = 0;
for (const name of readdirSync(to)) {
  const loader = /\.js$/.test(name) ? 'js' : /\.css$/.test(name) ? 'css' : '';
  if (!loader) continue; // vendor/ is minified already, with its licences beside it
  const file = join(to, name), text = readFileSync(file, 'utf8');
  // esnext: only shorten, never rewrite for older browsers
  const { code } = transformSync(text, { loader, minify: true, target: 'esnext', charset: 'utf8', legalComments: 'none' });
  writeFileSync(file, code);
  before += text.length; after += code.length;
}
// pages have comments too
for (const name of readdirSync(to).filter((n) => n.endsWith('.html'))) {
  const file = join(to, name);
  writeFileSync(file, readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->\s*/g, ''));
}
if (existsSync(join(to, 'src')) || !statSync(join(to, 'index.html')).size) { console.error('build-dist: web-dist is not right'); process.exit(1); }
console.log(`web-dist written: own code ${Math.round(before / 1024)} KB -> ${Math.round(after / 1024)} KB`);
