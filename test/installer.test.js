'use strict';
// 3.7.3: which files Helium offers to open, in three places that have to agree: office.rs, the
// Windows setup and the Mac bundle. Nowhere may it become the default program.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const known = [...read('src-tauri/src/office.rs').match(/const EXT: \[&str; \d+\] = \[([^\]]+)\]/)[1].matchAll(/"(\w+)"/g)].map((m) => m[1]).sort();

test('the Windows setup offers Helium for every kind of Office file, and takes nothing over', () => {
  const nsh = read('src-tauri/installer/hooks.nsh'), offered = [...nsh.matchAll(/!insertmacro \$\{DO\} "(\w+)" "(\w+)"/g)];
  assert.deepEqual(offered.map((m) => m[1]).sort(), known);
  for (const [, ext, kind] of offered) assert.equal(kind, /^d/.test(ext) ? 'Document' : /^p/.test(ext) ? 'Presentation' : 'Spreadsheet');
  for (const line of nsh.split('\n').filter((l) => /^\s*Write/.test(l) && l.includes('Classes\\.'))) assert.match(line, /OpenWithProgids"/);
  const gone = nsh.slice(nsh.indexOf('NSIS_HOOK_PREUNINSTALL'));
  assert.match(gone, /HELIUM_OFFER_NOT/); for (const k of ['Document', 'Presentation', 'Spreadsheet']) assert.ok(gone.includes(`HeliumWorkspace.${k}`));
});
test('the Mac bundle lists them as an alternate, and keeps the encrypted kinds', () => {
  const mac = JSON.parse(read('src-tauri/tauri.macos.conf.json')).bundle.fileAssociations, all = JSON.parse(read('src-tauri/tauri.conf.json')).bundle.fileAssociations;
  assert.deepEqual(mac.slice(0, all.length), all);
  const own = mac.slice(all.length); assert.deepEqual(own.flatMap((x) => x.ext).sort(), known); assert.ok(own.every((x) => x.rank === 'Alternate'));
});
