# 047: Helium updates itself from its GitHub releases

Date: 2026-12-22 (3.2.0)

## Context
A new version meant finding the releases page, downloading a file and running the setup. The owner asked for
updates "like most programs do". Helium is offline first, has no server of its own, and is not signed with a
certificate that Windows or macOS recognises, so neither system would notice a swapped download.

## Decision
- `tauri-plugin-updater` 2.14.1 (Tauri's own, MIT or Apache-2.0, maintained with Tauri), driven only from Rust
  (`updates.rs`). The page has no permission to call the plugin itself.
- Every release carries `latest.json`: the version, its notes, and for each system an address and a signature.
- A download is used only if it was signed with the owner's key **for exactly that version**
  (`requireSignedVersion`). The public key is in `tauri.conf.json`. The private key is a GitHub secret, given to
  one step of `release.yml` that runs after the builds, so no build script ever sees it.
- Looking online is a choice: asked once, off until answered, at most once a day. The button always works.
- Before anything is installed the page saves, and a safety backup is made. Without the backup nothing is installed.

## Alternatives considered
- Only a "new version" notice with a link: simpler, but leaves the work to the person.
- A download checked against `SHA256SUMS.txt`: anyone who could change the download could change the sums too.
- Updating without asking: goes online unasked, and closes the app under someone's hands.
- The .deb through `pkexec`: a program asking for the administrator password; the package system does that better.

## Consequences
- **The private key must not be lost.** Without it, every installed copy refuses new versions and people have to
  download by hand once more. It must not leak either: with it and the GitHub account, someone could ship an update.
- Versions before 3.2.0 cannot update themselves.
- A Windows copy run from a folder, and a Mac copy run from the .dmg, are told what to do instead.
