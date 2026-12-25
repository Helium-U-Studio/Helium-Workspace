# Releasing Helium

The source and the downloads are in one public repository, `Helium-U-Studio/Helium-Workspace` (decision 046).
GitHub builds all three systems and makes a draft release; a person looks at it and publishes it.

```mermaid
sequenceDiagram
  participant Y as You
  participant G as GitHub Actions
  participant R as Releases
  Y->>G: Run workflow, publish ticked
  G->>G: tests, then Windows, Mac and Linux builds
  G->>R: a DRAFT with the finished files (only you see it)
  Y->>R: look, then press Publish release
  R-->>R: the tag is made and anyone can download
```

## The update key (once)

Helium installs only updates signed with this project's key, so a release needs it (decision 047).

1. On GitHub: Settings › Secrets and variables › Actions › **New repository secret**.
2. Name: `TAURI_SIGNING_PRIVATE_KEY`. Value: everything in the private key file. If the key has a password, add it
   as `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
3. Keep the file somewhere safe as well, never in this repository. **If it is lost, installed copies cannot update
   themselves any more.** A new pair is made with `npx tauri signer generate -w <file>`, and its public half goes
   into `src-tauri/tauri.conf.json`; everyone then has to install that version by hand.

## Release

1. Set the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, and write its
   entry in `CHANGELOG.md` (it becomes the text of the release). If a dependency changed:
   `python3 scripts/third-party.py`, then the same with `--check`.
2. Commit and push.
3. Actions › **Release** › Run workflow. Tick **Put the files in a draft release** and leave the systems on *all*.
   The Mac job keeps a picture of the window (the run's page › Artifacts › `mac-window`): look at it.
4. When it is green: Releases › the draft › read it, then **Publish release**. From that moment every Helium that
   looks for updates finds it, so try the setup from the draft first.

The draft also holds `latest.json` and the `-Mac-update` file, which Helium reads to update itself. Leave them in.

A version with a dash (`3.2.0-alpha.1`) is marked as a pre-release, and the README's download link skips it.
Pushing a tag such as `v3.1.0` does step 3 as well; the tag must match the version.

**A trial:** the same with the box not ticked. The files are at the bottom of the run's page for 7 days. To
repeat one system that failed, pick only that system, or use Re-run failed jobs on the same run.

**"The job was not acquired by Runner":** GitHub had no free computer for it, so nothing of Helium's ran. Since
November 2026 this is common for Apple-chip Macs (`macos-latest`), so the Mac version is built on an Intel one
(`macos-26-intel`). It is still one app for both kinds of Mac. If that has none free either, pick the other one under
*Which of GitHub's Macs*. On the Intel one, the check that the app starts covers its Intel half only.

## Before every push

Everything here is public, for good: the files, the history, the names and emails on commits, and the build
logs. No personal detail, no private project's name, no password or key. When GitHub or GitHub Desktop
offers to add a licence, choose None: theirs puts the account's name in it.

## Signing

| System | Now | To remove the warning |
|---|---|---|
| Windows | unsigned on GitHub | a certificate from a recognised authority |
| Mac | ad-hoc signed, not notarised | the paid Apple Developer Program, then notarisation in this workflow |
| Linux | none needed | — |

## Building one yourself

- Windows, on Linux: `sh scripts/build-windows.sh` · on Windows: `npm ci`, then `npx tauri build --bundles nsis`
- Mac, on a Mac: `npx tauri build --target universal-apple-darwin --bundles app,dmg`
- Linux, on Ubuntu 22.04 or later: the packages listed in `release.yml`, then `npx tauri build --bundles deb,appimage`

Before each: `npm ci`, `node scripts/fetch-webr.mjs`, `sh scripts/fetch-luau-lsp.sh <system>` and `sh scripts/build-mcp-helper.sh <system>`.

## State

3.1.0 was built on GitHub and published on 22 Dec 2026. The Windows and Mac apps started there and stayed
open for 20 seconds; Linux was started by hand on Ubuntu 24.04 the day before. The Mac version was first
opened by a person on 23 Dec 2026: it works, with its top bar wrong, which 3.3.0 changes.
