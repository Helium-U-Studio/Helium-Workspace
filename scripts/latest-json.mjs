// Signs the finished downloads and writes release/latest.json, which Helium reads to update itself
// (src-tauri/src/updates.rs, decision 047). Used by release.yml once every system is built:
//
//   TAURI_SIGNING_PRIVATE_KEY=… node scripts/latest-json.mjs <owner/repo> <notes.md>
//
// Each signature names the version, and is checked here against the public key built into the app, so
// a wrong key stops the release instead of leaving everyone with updates that are refused.
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const [repo, notesFile] = process.argv.slice(2);
if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '') || !notesFile) throw new Error('give owner/repo and the notes file');
if (!process.env.TAURI_SIGNING_PRIVATE_KEY) throw new Error('TAURI_SIGNING_PRIVATE_KEY is not set (docs/RELEASING.md)');
const conf = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'));
const version = conf.version;
// what each system's copy of Helium downloads; the .deb updates through the package system instead
const FILES = [
  [`Helium-Workspace-${version}-Windows.zip`, ['windows-x86_64']],
  [`Helium-Workspace-${version}-Mac-update.tar.gz`, ['darwin-aarch64', 'darwin-x86_64']],
  [`Helium-Workspace-${version}-Linux.AppImage`, ['linux-x86_64']],
];

// a minisign file is base64 of: a comment line, base64(algorithm 2, key id 8, data), then for a
// signature a trusted comment and base64(a signature over the data's signature and that comment)
const lines = (b64) => Buffer.from(b64, 'base64').toString('utf8').split('\n');
const key = Buffer.from(lines(conf.plugins.updater.pubkey)[1], 'base64');
const ed25519 = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), key.subarray(10)]), format: 'der', type: 'spki' });
function check(file, sig) {
  const [, body, comment, global] = lines(sig);
  const s = Buffer.from(body, 'base64');
  const trusted = comment.replace(/^trusted comment: /, '').replace(/\r$/, '');
  if (!s.subarray(2, 10).equals(key.subarray(2, 10))) throw new Error(`${file}: signed with a different key than the one in tauri.conf.json`);
  const hash = createHash('blake2b512').update(readFileSync(`release/${file}`)).digest();
  if (!verify(null, hash, ed25519, s.subarray(10))) throw new Error(`${file}: the signature does not match the file`);
  if (!verify(null, Buffer.concat([s.subarray(10), Buffer.from(trusted)]), ed25519, Buffer.from(global, 'base64'))) throw new Error(`${file}: the signature's comment does not match`);
  if (!trusted.split('\t').includes(`version:${version}`)) throw new Error(`${file}: not signed for ${version}`);
}

const platforms = {};
for (const [file, systems] of FILES) {
  if (!existsSync(`release/${file}`)) throw new Error(`release/${file} is missing`);
  execFileSync('npx', ['tauri', 'signer', 'sign', '--app-version', version, `release/${file}`], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD || '' } });
  const signature = readFileSync(`release/${file}.sig`, 'utf8').trim();
  rmSync(`release/${file}.sig`); // it travels inside latest.json
  check(file, signature);
  for (const s of systems) platforms[s] = { signature, url: `https://github.com/${repo}/releases/download/v${version}/${file}` };
}
writeFileSync('release/latest.json', JSON.stringify({ version, notes: readFileSync(notesFile, 'utf8').trim(), pub_date: new Date().toISOString(), platforms }, null, 2) + '\n');
console.log(`release/latest.json: ${version}, ${Object.keys(platforms).join(', ')}`);
