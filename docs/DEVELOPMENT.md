# Building Helium Workspace

The Calendar app rebuilt on **Tauri + Rust**. It has the same look, the same splash screen and the same data as 1.x, with a much smaller and lighter app.

## What changed from 1.x (Electron)

| | 1.x Electron | 2.0 Rust |
|---|---|---|
| Engine | Bundled Chromium + Node | Rust core, uses the web view already in Windows (WebView2) / macOS (WebKit) |
| Download | ~110 MB zip | a few MB |
| Music | Web Audio in the page | Rust sound engine on its own thread; the page does no audio work |
| Saving, files, tray, notifications | Node | Rust |

Your events, tasks, boards, notes and songs carry over automatically. 2.0 reads the same `Calendar` data folder (`%APPDATA%\Calendar` on Windows).

Everything stays offline. The page may only talk to the app itself (a strict content security policy), navigation away from the app is blocked, and the music is generated on your computer.

## What's new in 2.1

- **Helium Workspace**: the app's new name. Data moves from the old `Calendar` folder to `Helium Workspace` automatically (if the old app is still running it keeps using the old folder, so nothing splits).
- **Widgets panel** (button on the right of the title bar, or W): weather, world clock, alarms and stopwatch, today and tomorrow, music. Click outside to close.
- **Weather**: off until you turn it on, because it's the only feature that uses the internet (Open-Meteo, no account). Offline it shows the last forecast it got; the rest of the app is unaffected.
- **Clock panel** (click the clock, or A): Alarms · Stopwatch · World clock. World clock times and summer/winter changes come from the time-zone rules built into the web view, so they work offline.
- **YouTube and Spotify** in the music player: paste playlist, album, track or video links; they play in a small dock. Online only. Spotify plays full songs once you sign in inside its player, otherwise 30-second previews; "Open in Spotify" hands it to the Spotify app.
- **Notes**: MP3 (and M4A, WAV, OGG, FLAC) on the space; hold still on empty space or Shift-drag to box-select; Ctrl/Shift+click to add; Ctrl+A selects all; drag one to move the group.
- **Shortcuts**: Del deletes the selected notes, or the task / event / card / board under the pointer (boards ask first); Ctrl+Z undo, Ctrl+Y redo.

## What's in 2.0

- **Alarms:** click the clock (or press A). One-off or chosen weekdays, snooze, a chime from the Rust sound engine that grows louder. Rings while the app is open or in the tray.
- **Notes space:** drag empty space (or middle-drag) to move around, Ctrl + wheel or the toolbar to zoom, Fit to see everything.
- **Pictures, videos and YouTube** on the space: from the toolbar, dropped in from your folders, or pasted (a screenshot or a YouTube link). They connect to notes like any other item. Files are copied into the `media` folder next to your data. YouTube only goes online when you press play.
- **Copy and paste:** point at a note, task, event or card. Ctrl + C copies it; Ctrl + V pastes a blank one in the same style; Ctrl + D pastes a full copy with its contents (or duplicates the item under the pointer).
- **Switches loop:** Day/Week/Month/Year, Calendar/Boards/Notes/Settings and Agenda/Tasks/Categories wrap round on the mouse wheel.
- **Diagnostics:** `crash.log` if it can't start, `hang.log` (with a stack snapshot of the window thread) if the window ever stops answering.

## What's new in 2.4
- Search everything with Ctrl/Cmd+K, including the text inside Library files, offline.
- Reminders typed in plain English, in the clock panel (R).
- Automatic backups, a Restore window, and export to zip, Markdown and CSV.

## Dependencies added in 2.4
| Crate | Why | Maintenance, licence, size, security |
|---|---|---|
| `rusqlite` 0.44 (`bundled`) | SQLite FTS5 for the search index | Actively maintained; MIT (SQLite itself is public domain); adds about 1.9 MB to the Windows exe (11.1 MB in 2.3.0, 13.0 MB in 2.4.0, SQLite plus the new code); compiles SQLite from C, so no system library is needed; `cargo audit` clean on the day of release |

## Dependencies added in 2.5
| Crate | Why | Maintenance, licence, size, security |
|---|---|---|
| `tauri-plugin-global-shortcut` 2 | the quick-capture hotkey (Ctrl + Alt + H) | Maintained by the Tauri team; MIT or Apache-2.0; used from Rust only, the page has no permission to register shortcuts |

## Projects (3.1)
Boards became **Projects**: boards, documentation (page cards with banners, a page tree, rich text with pictures, tables and checklists), a backlog, a roadmap and an overview. No new dependency. See docs/USER-GUIDE.md › Projects and docs/ARCHITECTURE.md › Projects.

The folders `web/vendor/`, `src-tauri/vendor/` and `src-tauri/lsp/globalTypes.PluginSecurity.d.luau` are part of the source: without them the app builds without its code editor, PDF reader and 3D characters, or not at all. `sh scripts/pack-source.sh <name>` makes the source zip and refuses if any is missing.

## Licence
MIT, © 2026 Helium U Studios: see `LICENSE` and decision 045. Bundled parts keep their own licences (`docs/licences`, and beside each folder in `web/vendor`).

## Downloads for everyone
How the Windows, Mac and Linux versions are built on GitHub and released: docs/RELEASING.md. The app carries `web-dist/`, made from `web/` by `npm run build:web` (decision 044); run it before `cargo build`. It uses `esbuild` 0.28.2 (MIT, build time only, pinned): it minifies Helium's own scripts and styles.

## Dependencies added in 2.6
| Crate | Why | Maintenance, licence, size, security |
|---|---|---|
| `argon2` 0.6.0 (no default features; `alloc`, `zeroize`) | turns the vault password into a key (Argon2id) | RustCrypto, actively maintained; MIT or Apache-2.0; pure Rust; brings `blake2`, `base64ct` and the RustCrypto `digest` stack; `cargo audit` clean |
| `aws-lc-rs` 1.20.0 | AES-256-GCM and random numbers for the vault | already in the build for TLS (rustls); now named directly; Apache-2.0 / ISC; AWS-maintained |
| `whisper-rs` 0.16.0 (whisper.cpp 1.8.3) | offline speech-to-text | Maintained; Unlicense (whisper.cpp MIT); built from source with CMake, about 3 MB in the exe; `whisper-rs-sys` is vendored in `src-tauri/vendor/` with three MinGW build fixes (PATCHES.md); its unsafe abort helper is not used (docs/SPEECH.md) |
| `zeroize` 1.9.2 | wipes keys and passwords from memory | already in the build; RustCrypto; MIT or Apache-2.0 |

## Dependencies added in 2.7
| Package | Why | Maintenance, licence, size, security |
|---|---|---|
| Monaco editor 0.58.0 (bundled in `web/vendor/monaco`, not an npm dependency of the build) | code blocks edited in the VS Code editor, offline | Microsoft, actively maintained; MIT (LICENSE and ThirdPartyNotices.txt alongside); 18 MB on disk, loaded only when a code block is first shown; workers loaded from the app's files under the existing CSP |

Added in 3.7.3 (decision 075):

| Package | Why | Maintenance, licence, size, security |
|---|---|---|
| docx-vanilla-viewer 2.13.0, pptx-vanilla-viewer 4.25.0, xlsx-vanilla-viewer 2.6.0 (with xlsx-core 2.2.1), ooxml-core and ooxml-ui 3.5.0, with ProseMirror, Yjs, JSZip and 47 small ones (bundled in `web/vendor/office` by `office/build.mjs`; not dependencies of the build) | the document, slide and spreadsheet editors | one maintainer, new in 2026, active; Apache-2.0 and MIT-like (all texts in `web/vendor/office/LICENSES.txt`); 33 MB on disk (12 MB packed), 6 to 10 MB loaded when a file is first opened; `npm audit`: 0 |
| `fontdb` 0.24.0 (Rust) | finds the installed fonts a document uses, for its PDF | MIT, maintained; small; reads font files only |

To make `web/vendor/office` again (only after a change in `office/`):

```sh
cd office
npm ci --ignore-scripts
npm audit
npm run build
```
Then run `node --test test/ooxml.test.js` and the in-app tests: `python3 test/e2e-harness/select.py "Office (3.7" && sh test/e2e-harness/run.sh /tmp/e2e-sel.js`. After a change to `office/src/calm.mjs` or a new version of the editors, also `test/office-pages/run.py` (docs/TESTING.md, "Office pages").

`HELIUM_OFFICE_CHECK=readable HELIUM_OFFICE_OUT=<folder>` builds the editors with their own names, for a profile in the developer tools; `HELIUM_OFFICE_CHECK=1` builds the ones that check every page. Neither can be written over the ones Helium ships.

Added in 2.7.0-alpha.2:

| Package | Why | Maintenance, licence, size, security |
|---|---|---|
| three.js 0.182.0 and @pixiv/three-vrm 3.6.1 (bundled as `web/vendor/vrm/helium-vrm.js` with esbuild; entry in `web/vendor/vrm/entry.js`) | VRM characters | both actively maintained, MIT (LICENSE.txt alongside); 720 KB, loaded only when a VRM character is shown; reads only the model you pick |
| `windows` 0.62.2 and `windows-core` 0.62.2 (Rust, Windows only) | process-loopback audio capture for the Discord re-route | Microsoft, maintained, MIT/Apache-2.0; already in the build through Tauri's WebView2 bindings and cpal, so no new code is downloaded; pinned to that version |

No other new Rust crates: the workspace lock and share files use the vault's `argon2` and `aws-lc-rs`; NASA ADS's token uses the Windows Credential Manager code Gmail already had. `cargo audit`: 0 vulnerabilities, 3 "unmaintained" warnings for `zbus_names`, `zvariant`, `zvariant_derive` (Linux-only, through Tauri's notifications; no fixed version yet).

## Dependencies added in 3.2
- `tauri-plugin-updater` 2.14.1, pinned (MIT or Apache-2.0; from the Tauri project): downloads, checks and installs updates (decision 047). It brings `minisign-verify` (the signature check), `tar`, and `rustls-platform-verifier` (the system's own list of trusted certificates).

## Dependencies added in 2.8
| Package | Why | Maintenance, licence, size, security |
|---|---|---|
| `webview2-com` =0.39.1 (Rust, Windows only, 2.8.0-alpha.2) | Watch tabs: the page's own fullscreen request and denying camera/microphone/location prompts | the same version Tauri's WebView2 code already builds; MIT; no new download |
| `git2` =0.21.0 with `vendored-libgit2`, no default features (2.8.0-alpha.3) | read-only git status of a project (decision 027, measured against `gix`) | rust-lang organisation, stable API; MIT/Apache-2.0, libgit2 GPLv2 with a linking exception (notice in `docs/licences/`, shipped in the zip); +1.23 MB on Windows; 7 crates; no https, ssh or credential features, and Helium calls no remote function |
| `lopdf` =0.48.0, no default features (2.8.0-alpha.5) | PDF password copies (decision 029) | MIT (J-F-Liu/lopdf); pure Rust, needs Rust 1.88+; AES-256 revision 6 encryption; no network; the test 5 exe is 3.2 MB larger than test 4's for all of 2.8c batches 1 to 3 together; lopdf's own share was not measured |
| `unicode-normalization` =0.1.26 (2.8.0-alpha.5) | refusing PDF passwords that readers would read differently | MIT/Apache-2.0, unicode-rs; already in the build through Tauri's URL crates, so no new code ships |

## Known limitations
See `docs/TROUBLESHOOTING.md`. In short: reminders need the app running, a PDF's words are
searchable once you have opened it in the reader, Windows and macOS builds are not launched during development here.

## Project layout

```
web/            the interface (HTML/CSS/JS)
  src/          app.js in 128 feature files (joined by scripts/build-web.mjs)
  bridge.js     connects the page to Rust (window.calendarAPI + CozyMusic)
  looks.css     the Glass and Water looks, after styles.css (3.4)
  wall.js       the living wallpapers' colours (pure, unit-tested)
  paper.js      covers, icons, bookmarks and the look of documents (pure, unit-tested)
  painted.js    the paintings: strokes by rule (pure, unit-tested)
  cities.js     Drammen, New York and Damascus: the painters, and where what passes by is; also the worker they run in (pure, unit-tested)
  places.js     the other places that worker paints: valley, oasis, meadow, garden, town and the painted ones (pure, unit-tested) (3.7.1)
  brushes.js    turns a painted picture into brush strokes, and the map they move by (pure, unit-tested) (3.7.1)
  markdown.js   the one Markdown reader (pure, unit-tested)
  books.css, paper.css  the Books page; the sheet documents lie on
  sky.js        the sky behind the weather (its rules are unit-tested) (3.5)
  stats.js      statistics (pure, unit-tested against R) (3.5)
  plot.js       29 kinds of graph as SVG (pure, unit-tested) (3.5)
  analyse.js    which test, and its answer in words (pure, unit-tested) (3.5)
  plate.js      plate reader files (pure, unit-tested) (3.5)
  rtalk.js      what R prints taken apart, statements, R Markdown (pure, unit-tested) (3.6)
  bytecode.js   reads bytecode listings and explains instructions (pure, unit-tested) (3.5)
  quotes.js     the line under the greeting (pure, unit-tested)
  remind.js     reminder dates and reading typed reminders (pure, unit-tested)
  export.js     CSV export helpers (pure, unit-tested)
  calc.js       calculator maths (pure, unit-tested)
  games2.js     rules for Sudoku, Blocks, Four in a row, Words, Spot it (pure, unit-tested)
  vendor/pdfjs/ pdf.js 6.5.438 for the PDF reader (Apache-2.0, see its LICENSE)
  srs.js        flashcard scheduling, SM-2 (pure, unit-tested)
  plfind.js     "Find in this playlist" matching (pure, unit-tested)
  habits.js     habits, focus totals and focus time per project (pure, unit-tested)
  nlevent.js    events typed in words (pure, unit-tested)
  meeting.js    meeting planner across time zones (pure, unit-tested)
  review.js     year in review counts (pure, unit-tested)
  speak.js      read-aloud text pieces (pure, unit-tested)
  importers.js  Trello and Markdown importers (pure, unit-tested)
  graph.js      Library graph and its layout (pure, unit-tested)
  ambient.js    ambient sounds, made in the app (pure, unit-tested)
  seqid.js      Sequence ID scoring: BLAST hits and ticked traits (pure, unit-tested)
  seqformats.js reading every sequence file format (pure, unit-tested against Biopython)
  traits.js     the built-in genus trait table (pure, unit-tested)
  genetools.js  restriction mapping, digests, primers, CRISPR guides, alignment and STR
                profiles (pure, unit-tested against Biopython)
  lab.js        the Lab's sums: dilutions, colony counts, ORFs, translation (pure, unit-tested)
  chess.js      chess rules and engine, also run as a Web Worker (pure, unit-tested)
src-tauri/
  src/main.rs   windows, splash, tray, saving, files, notifications, settings
  src/storage.rs  data file: load with recovery, migrate, atomic save
  src/search.rs   full-text index (SQLite FTS5) and its thread
  src/backup.rs   scheduled backups, restore, zip export
  src/books.rs    online library: free books from public collections
  src/office.rs the files of Office: checks, saving, originals, fonts (3.7.3)
  src/bookmore.rs six more of them, three only to read online (3.7.2)
  src/online.rs   online library: literature search and checked downloads (opt-in)
  src/library.rs  library files and text extraction
  src/vault.rs    the vault and locked files (encryption; see docs/VAULT.md)
  src/vaultdir.rs the .hwvault format and the vault's folder (3.4)
  src/vaultold.rs the vault's storage before 3.4, read once to move it (3.4)
  src/system.rs   Wi-Fi, Bluetooth, sound, brightness and the like (3.4)
  src/savefile.rs safe names for downloads, programs ask first (3.5)
  src/rbox.rs   the built-in R's address, packages and files (3.6)
  src/rproc.rs  the R on the computer: finding, asking, running (3.6)
  r/            helium.R (the helper in both), frame.html/.js (built-in), serve.R (on the computer);
                r/webr is fetched, not in the repository: node scripts/fetch-webr.mjs (3.6)
  src/bytecode.rs Python and Rust listings, compiled and never run (3.5)
  src/watch.rs    Internet's tabs: child webviews inside the main window (2.8)
  src/projects.rs project folders and the checks on every path the page sends (2.8b)
  src/devlinks.rs starting VS Code and GitHub Desktop, no shell (2.8b)
  src/gitstatus.rs read-only git status with libgit2 (2.8b)
  src/pdfpass.rs   a password-protected copy of a PDF (2.8c)
  src/todoscan.rs TODO and FIXME lines in a project, capped (2.8b)
  src/importfolder.rs reading a folder of Markdown notes for the importer (2.8c)
  src/ghactions.rs latest GitHub Actions run, needs internet, optional token (2.8b)
  src/stt.rs      offline speech-to-text with whisper.cpp (see docs/SPEECH.md)
  vendor/         whisper-rs-sys with MinGW build fixes
  src/audio.rs  music player thread (stations + your own songs), via rodio
  src/synth.rs  the stations: lo-fi, late-night lo-fi, lo-fi & rain, jazz café lo-fi, seaside lo-fi, lo-fi hip hop, rain, storm,
                forest, night forest, wind, fire
test/e2e.js     scripted check that runs inside the real app (build with --features e2e)
test/e2e-harness/  how to run it: fixtures, stand-in services, run and select scripts (docs/TESTING.md)
.github/workflows/build.yml     checks every push
.github/workflows/release.yml   builds Windows, Mac and Linux and makes a draft release
```

## Build, test, lint

You need Node 20+ and Rust (https://rustup.rs).

```
npm install
node scripts/fetch-webr.mjs            # webR, the built-in R (needs internet once; 47 MB)
sh scripts/fetch-luau-lsp.sh windows   # or macos / linux: the Luau language server (needs internet once)
sh scripts/build-mcp-helper.sh windows # or macos / linux: helium-mcp, the program Claude starts (3.0)
npm run build:web   # join web/src/*.js into web/app.js
npm run lint        # frontend
npm run clippy      # Rust
npm test            # JS and Rust unit tests
npx tauri dev       # run it
npx tauri build     # installer for the computer you're on
```

Docs: `docs/ARCHITECTURE.md`, `docs/DATA.md`, `docs/TESTING.md`, `docs/USER-GUIDE.md`, `docs/TROUBLESHOOTING.md`, `docs/decisions/`, `CHANGELOG.md`.

## Signing

The Windows exe and installer are signed as **Helium U Studios** with the studio's self-signed certificate, by `scripts/sign-helium.sh` during `scripts/build-windows.sh`. The certificate and its password live in `~/.helium-signing/` on the build machine, never in the project. The one used up to 2.7 test 7 was lost with its build session; `scripts/make-signing-cert.sh` made the current one (18 Dec 2026). Windows still shows SmartScreen for new publishers: press **More info → Run anyway**. Only a paid code-signing certificate removes that screen.
