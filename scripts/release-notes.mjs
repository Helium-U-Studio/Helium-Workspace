// The text of a public release: how to open each download, then this version's CHANGELOG entry.
//   node scripts/release-notes.mjs 3.1.0 > notes.md
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ver = process.argv[2];
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const lines = readFileSync(join(root, 'CHANGELOG.md'), 'utf8').split(/\r?\n/);
const at = lines.findIndex((l) => l.startsWith(`## ${ver} `));
if (!ver || at < 0) { console.error(`release-notes: CHANGELOG.md has no entry for ${ver}`); process.exit(1); }
const end = lines.findIndex((l, i) => i > at && l.startsWith('## '));
const body = lines.slice(at + 1, end < 0 ? undefined : end).join('\n').trim();
console.log(`| Your computer | Download |
|---|---|
| Windows 10 or 11 | \`Helium-Workspace-${ver}-Windows.zip\` |
| Mac (Apple or Intel) | \`Helium-Workspace-${ver}-Mac.dmg\` |
| Linux, any | \`Helium-Workspace-${ver}-Linux.AppImage\` |
| Ubuntu or Debian | \`Helium-Workspace-${ver}-Linux.deb\` |

Your computer will warn you the first time, because this is a small studio without a paid certificate. How to open it is on the [front page](../../#opening-it-the-first-time).

${body}`);
