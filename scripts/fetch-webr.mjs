// Fetches webR, the R that Lab › R runs without anything installed (3.6.0), into src-tauri/r/webr/.
// Needs internet once; a copy already there from the right package is kept. Before a build:
//
//   node scripts/fetch-webr.mjs
//
// Pinned to one version and checked by its SHA-512 from npm, so a build never takes an unexpected
// program. webR is GPL-3 (docs/licences/webR-LICENSE.txt); what is not needed to run it is left out.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '0.6.1';
const URL_ = `https://registry.npmjs.org/webr/-/webr-${VERSION}.tgz`;
const SHA512 = 'dOyIK2ul4zbtrbylcfSdgS8uC7vygr6f4uUbCVJaqpKaPlSNo2cr+cjjI1RgzrS5GSiwAmrmVSI++M8fTnQupg==';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src-tauri', 'r', 'webr');
const STAMP = join(OUT, '.package-sha512');
// webR's own app, its tests, builds for other places and maps for debuggers
const LEFT_OUT = /^(repl|tests|webR)(\/|$)|\.(map|cjs|mjs|d\.ts)$/;

if (existsSync(join(OUT, 'R.wasm')) && existsSync(STAMP) && readFileSync(STAMP, 'utf8').trim() === SHA512) {
  console.log(`webR ${VERSION} is already in ${OUT}`);
  process.exit(0);
}
const file = process.env.WEBR_TGZ ? readFileSync(process.env.WEBR_TGZ) : await (async () => {
  for (let tries = 1; ; tries++) {
    try {
      const r = await fetch(URL_);
      if (!r.ok) throw new Error(`the registry answered ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (tries === 3) { console.error(`fetch-webr: ${e.message || e}`); process.exit(1); }
      await new Promise((go) => setTimeout(go, 3000 * tries));
    }
  }
})();
const got = createHash('sha512').update(file).digest('base64');
if (got !== SHA512) { console.error(`fetch-webr: checksum ${got}, expected ${SHA512}; not used`); process.exit(1); }
const tmp = mkdtempSync(join(tmpdir(), 'webr-'));
try {
  writeFileSync(join(tmp, 'webr.tgz'), file);
  // run inside the folder: GNU tar on Windows takes "C:" in a path for the name of a computer
  execFileSync('tar', ['-xzf', 'webr.tgz'], { cwd: tmp, stdio: 'inherit' });
  const dist = join(tmp, 'package', 'dist');
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  cpSync(dist, OUT, { recursive: true, filter: (from) => !LEFT_OUT.test(from.slice(dist.length + 1).replaceAll('\\', '/')) });
  writeFileSync(STAMP, `${SHA512}\n`);
} finally { rmSync(tmp, { recursive: true, force: true }); }
console.log(`webR ${VERSION} is in ${OUT}`);
