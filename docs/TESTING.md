# Testing and release

## Commands

| What | Command | Expected |
|---|---|---|
| Format | `npm run fmt -- --check` | no output |
| Rust lint | `npm run clippy` | `Finished`, no warnings |
| Frontend lint | `npm run lint` | `web/app.js is up to date`, no ESLint output |
| Rust unit tests | `cargo test --features e2e` (in `src-tauri`) | `106 passed; 0 failed; 1 ignored` |
| JS unit tests | `npm run test:js` | `pass 76`, `fail 0` (eighteen files, `test/*.test.js`) |
| Search timing | `cargo test --release ten_thousand -- --nocapture` (in `src-tauri`) | prints build, re-sync and slowest-query times for 10,000 items |
| Dependency audit | `cargo audit` (in `src-tauri`), `npm audit` | no vulnerabilities |
| In-app test | `cd src-tauri && cargo build --features e2e && cd .. && sh test/e2e-harness/run.sh` | 127 checks, about 25 minutes. See "2.8 additions" for the last full run |
| A few in-app checks | `python3 test/e2e-harness/select.py "words from the names" && sh test/e2e-harness/run.sh /tmp/e2e-sel.js` | the chosen checks, plus the title-bar ones and "no script errors" |

The in-app test drives the real window (Linux, under `xvfb-run`). Everything it needs lives in
`test/e2e-harness/` (since 2.8; before that it lived outside the project and was lost when a
session ended):

| File | What it does |
|---|---|
| `run.sh` | Kills any run left behind, makes the fixtures, starts both stand-ins (and refuses to go on if either did not start), sets every `CAL_TEST_*` variable, runs the app with a fresh data folder, and prints each PASS/FAIL line and the counts. Output: `/tmp/e2e-run.log`; the stand-ins' requests: `/tmp/e2e-server.log` (a path it has no answer for is logged as `MISSING`). |
| `fixtures.py` | Makes every file the checks pick or open, in `/tmp/e2e` (and `/tmp/vaultpick`, which the vault check names). The VRM sample (pixiv's `VRM1_Constraint_Twist_Sample.vrm`) and whisper.cpp's `for-tests-ggml-tiny.bin` are downloaded once from GitHub into `~/.cache/helium-e2e`. |
| `server.py` | Plain-HTTP stand-in on port 8766 for every online service: Europe PMC, arXiv (`failme` makes it fail), Gutenberg, PubMed, Crossref, DOAJ, Open Library, INSPIRE, NASA ADS (checks the Bearer token), MDN, Stack Overflow, the DevForum, Unpaywall, downloads, the reader pages, the weather, news feeds, NCBI BLAST and Taxonomy, the speech model, YouTube's playlist page and its follow-up pages, and oEmbed titles. Standard library only. |
| `imap.py` | Plain-TCP IMAP stand-in on port 8767 for the Gmail check (one account, three unread messages). |
| `select.py` | Writes `/tmp/e2e-sel.js` holding only the checks whose names contain the words given, with all the helper code between checks kept. |

Rules that keep the checks honest: each stand-in answers the same whatever the search words, so a
check can name exact titles; the YouTube stand-in pages are the shape of the real ones, read by the
same `ytlist.js`; the direct (Rust-only) playlist read is deliberately not stood in, so the reader
window is what is tested; playlists the checks do not name answer slowly with no list in them, so the
player checks run while a whole-list read is still going, as they always have. After changing anything
under `web/`, rebuild the binary before a run: the front end is built into it.

Its memory check closes any open panels, runs 2,700 view switches from the Calendar, and takes ten readings (each the lowest of three a second apart). It passes when the page's element count is the same in every round after the warm-up (a DOM leak shows there first) and memory has levelled off: the best-fit trend over the last 1,500 switches adds under 3 MB per 300, or no later reading rises above the warm-up peak by more than 2%. (Since 2.7.0-alpha.3: after the whole run the process holds 1.5 GB and one reading swings by about 30 MB, which tipped the six-point slope either way.) The separate YouTube player is switched off at the start of the run and on only in its own test.

`test/remind.test.js` and `test/zones.test.js` set `TZ=Europe/London` themselves, so the daylight-saving cases run the same on
any machine. The reminder check in the in-app test moves `Date.now()` forward instead of waiting.

## Leak checks

1. In-app memory check above (process private memory, Linux).
2. Manual, Windows: open Task Manager → Details, add the Handles and Threads columns. Switch between all sections 100 times, open and close the Widgets and clock panels 50 times, play and stop music 20 times. Memory may step up and settle; handles and threads must return to their starting counts.
3. Leave it running one hour with music playing; memory should not climb steadily.
4. Search: open and close the palette (Ctrl+K, Esc) 100 times, typing a query each time. Threads must stay at their starting count (one `search-index` thread for the life of the app); handles may rise by a few while a query runs and must come back.
5. Drawing and attachments: open and close a card with a video 30 times, and draw and clear 200 strokes; memory settles and handles return to their starting count.
6. Voice: record and discard 20 times; the Windows microphone-in-use icon goes away after each, and handles return to their starting count.
7. Capture: take 10 screenshots and 5 short recordings; after each, the system's "sharing" indicator goes away and handles return to their starting count.
8. Separate player: play and stop a YouTube playlist 20 times with the Helium Player window on; one extra process (and its web view) stays, and its memory settles. Quitting Helium ends it.
9. Undo: in the developer console, `heliumDiagnostics.history()` reports steps and characters held; `steps` never exceeds 80 and `chars` never exceeds `maxChars`.

## Manual smoke test

1. Start the app: splash, then the main window within 2 seconds.
2. Create an event, a task, a card, a note; restart; all four are still there.
3. Ctrl+Z after deleting each; it returns.
4. Library: add a PDF, an EPUB and a FASTA file; open each; search for a word inside the EPUB.
5. Set an alarm one minute ahead; it rings with the window in the tray.
6. Press R, type `test in 1 min`, Enter. Close the window to the tray. A notification arrives within about a minute; the card has Done and Snooze.
7. Press Ctrl+K, type a word from inside a Library text file; it is listed under Library; Enter opens it.
8. Settings → Data → Back up now, add an event, Restore… → Restore the backup: the app reloads without the event, and the list now has a "Before a restore" copy.
9. Settings → Data → Export everything: the zip opens and holds `calendar-data.json` and your library files.
10. Notes: pick the pen, draw; pick the box tool, drag; erase one stroke; Ctrl+Z. Click into a note, set Title and a font.
11. Open a card, add a picture and a video; the card shows the picture as its cover; the video plays in the opened card.
12. Press C; `2 sin(30) + √16` gives 5.
13. Library: + New document, write a title and text, add a picture and a link; find a word from it with Ctrl+K.
14. Library: + New bookcase, right-click a shelf → Move to bookcase; click the bookcase.
15. Notes: ● Voice, speak, Stop and save; the clip appears on the space and plays. This is the only real test of the microphone: it cannot be run on the build machine.
16. Library → Flashcards: new deck, two cards, Study, answer with 3 and 4; both show a later due day.
17. Clock → Focus: Start focus, close the window to the tray; the notification arrives when the time is up.
18. Library → Online: turn it on, search `antibiotic resistance`; results from PubMed, arXiv and Gutenberg appear with labels. Download a Free download item and open it from the Library with the internet off. This is the first run against the live services.
19. Settings → App → Open PowerShell, then Open as administrator (Windows asks first).
20. Disconnect the internet: everything except weather, YouTube and Spotify still works, search and reminders included.

### Added in 2.5.0-alpha.4 (do these on Windows; none can be run on the build machine)
1. Music → add a YouTube playlist link → it plays; the panel lists the songs with titles within a few seconds. Click the fourth song: it plays. ⏭ and ⏮ move by one. Repeat → "Repeat this song": the song restarts at its end. Shuffle on: ⏭ jumps to a random song. Auto next off: playback stops at the end of the song.
2. Add a Spotify playlist link: the Spotify player shows the playlist and the note under it says the controls are inside the player.
3. Library → Online → tick only "PubMed (direct)" and search "phage therapy": results with journals and years. Repeat for Crossref, DOAJ and Open Library. On a Crossref result press **Find a free copy**, give an email, press again: the label changes or a message says none is known.
4. Calendar → New event → Time zone "New York time", 09:00 → the hint shows your local time and the event appears at that local time.
5. With another program in front, press Ctrl + Alt + H: the window appears with the box. Type "in 2 min test", Enter: the window goes back, and the reminder fires two minutes later.
6. Close the app to the tray and repeat step 5.

## Release checklist

1. All commands above pass.
2. Bump the version in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`; update CHANGELOG.
3. Windows: `scripts/build-windows.sh` (on Linux; it sets the whisper.cpp build options, see docs/SPEECH.md, and needs the `rust-src` component and the `x86_64-pc-windows-gnu` target) or `npx tauri build --bundles nsis` on Windows with `GGML_NATIVE=OFF`; the build signs the exe and installer through `scripts/sign-helium.sh` (certificate in `~/.helium-signing/`, never in the project; `scripts/make-signing-cert.sh` makes a new one only when the old one is gone); sign `WebView2Loader.dll` the same way; check `objdump -p` lists only Windows' own DLLs; zip the folder (never ship a bare .exe).
4. Mac: push to GitHub; the `Build Helium Workspace` workflow produces the .dmg.
5. Tag `vX.Y.Z`.

## 2.7 additions
- In-app tests (test/e2e.js) for the Desktop panel and background, web apps, the new games, the Lab, the workspace lock, share files, ADS and MDN (against the stand-in server, `/ads` checks the Bearer token), habits, contrast, motion, the day agenda, the quiz and code blocks.
- Node tests: `test/games3.test.js`, `test/lab.test.js`, `test/habits.test.js` (run habits under two time zones: `TZ=Europe/London` and `TZ=America/New_York`).
- Rust tests: `lock.rs` (on, lock, unlock, recovery, change, off; damaged and foreign files), `share.rs`, storage with the lock on, ADS and MDN parsers.
- The harness ignores Monaco's own "Canceled" promise rejections when an editor closes (the app does too).

## 2.8 additions
- The in-app test setup is in the project: `test/e2e-harness/` (see the table above).
- In-app check "Find in this playlist" (2.8 item 3): searching mid-read and across all 400 songs, case and accents ignored, real positions kept, the no-match line and its Clear button, focus, caret and text kept through the panel's repaints, a result past song 200 playing and the list coming back, markup shown as text, and Esc.
- Node test `test/plfind.test.js`: folding (case, accents, ß, full-width letters, spaces), positions and order kept, untitled rows, the cap, bad input, the query length, and regex characters taken as plain text.
- The screen-capture check's stand-in screen takes a fresh stream from its canvas when WebKitGTK 2.52 has ended the first one (that version ends it as soon as a copy is stopped).
- `cargo check --features watch-spike` and `cargo clippy --features watch-spike --all-targets -- -D warnings` compile the Watch spike (src-tauri/src/watch_spike.rs). It is never in a release build.
- **Open:** "built-in screen capture…" failed in all three full runs on 18 Dec and passed in both runs on its own. Late in a full run (the process holds about 1.5 GB) the screenshot is not saved or the stream is not let go within the check's 2.5 s. Not yet known whether the app or the stand-in screen is slow; to find out, run it after the half of the suite before it. "reminders: typed the way you say it…" failed once in three full runs (a card left by an earlier check had no Done button) and passed in the others.
- **2.8.0-alpha.2 (Watch, Stage mode):** the app is built with Tauri's `unstable` feature (feature `watch`, on by default). A full run with it on (18 Dec, before the Stage check was added): `124 passed, 1 failed` (the screen-capture check above). New checks: "Desktop: Opera GX…", "Watch: …" and "Stage mode for your own video…". The Watch check uses stand-in pages under `/watch/` (server.py), allowed in test builds only by `CAL_TEST_WATCH_LOCAL`: it opens a real child webview, checks it sits on its box, keeps new-window links in the tab, refuses a download, goes into and out of Stage from the app and from inside the page, hides under the palette, stays open in another section, pauses a background tab's video, closes and reopens, clears the browsing data, and has a page try 15 of Helium's commands (all refused; nothing reaches the data file).
- **Linux test machine limit:** WebKitGTK here cannot play a video from the Library over Tauri's asset protocol (the viewer shows "This file can't be played here"; the same file plays in a Watch tab over http). The Stage check then gives the Stage code a video made from the file's bytes, wired exactly as the viewer wires its own. Library video playback itself is checked on Windows by hand.
- Not checked here, by hand on Windows and macOS: rows W1 to W15 and Y1 (drawing, memory per tab and the cap, focus, DRM, the site's own fullscreen button, Discord shares), the 6-tab cap's "closed the oldest" toast, and Stage for the YouTube player with a real video.
- **Full run on 2.8.0-alpha.2 (18 Dec, with Watch and Stage):** `125 passed, 1 failed`: only the screen-capture check above. The memory check levelled off over 2,700 cycles (last 1,500: +13.2 MB per 300 cycles, highest after warm-up 1533 MB against a warm-up peak of 1534 MB).
- **2.8.0-alpha.3 (Projects):** new in-app check "Projects: …". Fixtures (fixtures.py `projects()`): a git repo `SkyArena` one commit ahead of a local bare upstream, with one changed and two new files (one of them a link to a file outside the project), and two stand-in programs (`/tmp/e2e/bin/code`, `/tmp/e2e/bin/github-desktop`) that write the arguments they were started with to `/tmp/e2e/devlinks.log`; `CAL_TEST_PICK_PROJECT`, `CAL_TEST_VSCODE` and `CAL_TEST_GHDESKTOP` point at them. The test hook `test_devlinks_hide` makes either program look uninstalled. The check adds the folder through the picker, reads the git status line, opens the folder and a file at line 42 (checking the exact argument list), tries `..`, the escaping link, a full path, a missing file and line 0 (none starts anything), opens and clones in GitHub Desktop, refuses an http clone address, shows both not-installed messages, makes a task and a focus session for the project and reads "This week: 25 min focused · 1 open task", uses Enter on the card, and removes the project after asking (its folder untouched). New Rust tests: projects.rs 8 (one per refusal), devlinks.rs 5 (including a stand-in program proving arguments are not run by a shell), gitstatus.rs 5 (not a repo and no search upwards, no commits, ahead/behind and counts, detached, reading changes nothing under .git), storage.rs 1 (version 8 with and without project fields). Node: `projectWeek` in test/habits.test.js.
- Not checked here, by hand on Windows and macOS: rows D1 to D6 of the test matrix (VS Code and GitHub Desktop really opening, the registry lookup, not-installed on a clean PC, the escaping-link refusal with an NTFS junction, git status on SkyArena and on a 10,000-file repo).
- **Full run on 2.8.0-alpha.3 (18 Dec, with Projects):** `126 passed, 1 failed`: only the screen-capture check. Memory levelled off over 2,700 cycles (last 1,500: +1.2 MB per 300 cycles; highest after warm-up 1534 MB against a warm-up peak of 1592 MB).
- **2.8.0-alpha.4:** the Projects check also lists TODO and FIXME (the two in SkyArena, not the one in `node_modules`), opens one at its line, and reads build status from a GitHub stand-in (`server.py` `/github/repos/…`, which also checks the Accept and API-version headers): public without a token, a private repository refused without one, then read with `github_pat_TEST`, a token with a space refused, and the token never in the page or the data file. New Rust tests: todoscan.rs 5, ghactions.rs 3.
- **2.8.0-alpha.5:** new in-app checks: “Add an event in words…”, “Today screen…”, “Meeting planner…”, and “Year in review… read aloud…” (with a stand-in speech engine that has two local voices and one online voice, since this machine has none). New Node tests: nlevent (9, run in Europe/London: month ends, the leap day, both 2026 clock changes), meeting (4: New York changing three weeks before London, the skipped hour on 29 March, Kolkata's half hour), review (3), speak (3). Not checked here: real voices (Windows and Mac), printing, the weather line on Today (needs a weather fetch).
- **2.8.0-alpha.5, batch 2:** new in-app check “Importers: …” (fixtures: `Standup.ics` with a New York and an unknown Outlook zone, `SkyArena board.json`, and a `vault/` folder of three linked notes with `.obsidian`). The old “importing a calendar file” check now presses Import in the preview. New tests: importers (5), graph (5, including the layout in slices equal to all at once), ambient (3), ics (a named zone kept), importfolder.rs (3). The memory check now names the part of the page whose element count changed, after one full run (126/131) showed a one-time rise of 27 elements late in the run that did not come back when the check was run with the new ones (16/16).

## PDF passwords, checked with other readers (2.8.0-alpha.5)
`pdfpass.rs` is unit-tested, but a PDF only counts as protected if other readers agree. On Linux with qpdf, poppler-utils and pypdf:
```
cd src-tauri && cargo test --features e2e pdfpass -- --ignored   # writes /tmp/helium-pdfpass-{plain,ascii,accents}.pdf
qpdf --show-encryption --password='correct horse' /tmp/helium-pdfpass-ascii.pdf   # R = 6, "Supplied password is user password"
qpdf --check --password='correct horse' /tmp/helium-pdfpass-ascii.pdf             # no warnings
pdftotext -upw 'correct horse' /tmp/helium-pdfpass-ascii.pdf -                     # Parry window frames six to eleven
pdftotext /tmp/helium-pdfpass-ascii.pdf -                                          # Incorrect password
python3 -I -c "import pypdf; r=pypdf.PdfReader('/tmp/helium-pdfpass-accents.pdf'); print(r.decrypt('pässwörd Ünïcode'))"   # 1
grep -ac 'Parry window' /tmp/helium-pdfpass-ascii.pdf                              # 0: the text is not in the file as plain text
```
Results on 18 Dec 2026: all as shown. On a Windows PC: open a copy in Edge and Adobe Reader (row in the test 5 list).

Full run on 18 Dec, evening (2.8.0-alpha.5 with items 24 and 26): 132 of 134. Screen capture as always; "Stage mode for your own video" failed once on its reminder-card step and passed alone right after (timing, not reproduced).

## 2.9 additions
- "Watch collections and sleep (2.9)": the 2.8 → collections reader (a 2.8.0-alpha.5 `watch` object, hand-edited shapes, the 48/12 limits), the two rows, moving by menu and by drag, the remembered collection and site, arrow keys, Ctrl+Tab from inside a site and from the app, the state words, the four unload spikes, the cap putting the oldest to sleep, auto-sleep's rules (driven through `heliumDiagnostics.watchIdle(ms)`, a clock offset, so it needs no waiting), and open / unload ×100 (`test_mem` and `test_proc_counts`: memory, threads, file handles and processes within 5%).
- The stand-in server has `/watch/spa` (pushState, a session cookie and a persistent cookie, a sound) for the spikes.
- A Windows lint of the whole app is now part of each Watch change: `scripts/build-windows.sh` settings with `cargo clippy --release --target x86_64-pc-windows-gnu -Zbuild-std=std,panic_abort -- -D warnings` (the WebView2 calls only compile there).
- "Stream privacy (2.9)": seeds unique words into Sensitive events, tasks, a card, a sticky note, a document, a Library file and a Life Note, plus the greeting name, an email address, a weather place and a private Watch site; turns Private on with the button; visits every section, every calendar view, every Library tab and Ctrl+K, and checks that no seed is in `document.documentElement.outerHTML`, `document.body.innerText` or `document.title`, nor in the native window title (`test_window_title`) or any OS notification payload (`test_notify_log`); that the private Watch site is never shown and reads "Private site"; that Strict hides an ordinary title; holding notifications and releasing them on Off; that Off asks (Show / Stay private); that the hotkey turns it on and never off (`test_privacy_hotkey`); that `privacy.json` holds no content; and ×100 off/on leaves the element count, held list and veil as they were, with no seed in any file but the data file.
- `test/privacy-secrets.test.js` (in `npm run test:js`) fails when a password, recovery-key or token field is made anywhere but `secretInput()`.
- "Windows Hello (stand-in) and Library files sealed under the lock (2.9)": `CAL_TEST_HELLO` (run.sh) stands in for Windows Hello on Linux. A Library text file and a media picture are plain, then sealed in the background after the lock goes on (no plain bytes left on disk); the picture still draws and the text reads through `heliumfile:`, a range comes back 206 with `Content-Range`; a Watch tab asking for the same address is refused; Hello needs the password first, unlocks after the key is forgotten (`test_lock_forget`), is offered first on the lock screen and opens it; a new password turns Hello off; turning the lock off opens the files again. `lockfiles.rs` unit tests cover every piece edge, a changed or cut file, the locked refusal, path checks and on/off; `lock.rs` tests the third key copy.
- "Language servers in Library › Code (2.9)": needs `sh scripts/fetch-luau-lsp.sh linux` once (run.sh then sets `CAL_TEST_LUAU_LSP`). Luau: ready, a `--!strict` type error underlined on its line, `Anchored` in the editor's own suggest list for a Part, hover, F12 into another file through `require("./Util")`; Python (pyright, when installed) underlines a str-for-int; Rust says how to install rust-analyzer when it is rustup's stand-in; TypeScript's own checker underlines; none of the last 20 server messages holds the real folder; turning Luau off and on; no growth over 100 open/close and 20 restarts (processes, threads and handles equal); 0 servers after the folder switch.
- `lsp::tests::a_real_luau_server_round_trip` (Rust) runs the fetched Linux luau-lsp when it is there and skips otherwise.
- "Watch side panel (2.9)": the tree matches the collections and sites in order, states as dot classes and words, picking a site in another collection switches both rows, fold remembered and unfold, the side and tab right-click menus are the same, arrows move along it, × unloads (the row turns Sleeping), the sleep select is the Settings value and sets it, the tools are there, a drag onto another collection moves a site, hidden in other sections.
- "Streaming hide-list (2.9)" (3.0.0-alpha.1): `hideSeed` makes one of every kind (hidden by container, by id, by the word rule "zebraword"); with Private on the check walks every section, calendar view and side tab, each board, every Library tab, the Lab notebook, the clock panel and three Ctrl+K searches, and fails if any seed word is anywhere in the page (text or attributes). Also: counts leave hidden things out, the right-click row hides at once, the data file still holds everything, the words are not in `privacy.json`, and all is back when Private is off.
- "Strips and the Private button fit": strips squeezed to 60 % (and to a fractional width); the last and first tabs whole and unfaded; the hint gone; the Private button holds its word.
- "Background saves stay cheap": 10,000 events (3.8 MB of data): the undo copy took 56 ms and building the data 27 ms here, so saving is not what pauses the app at that size; a quiet save adds no undo step; a pause line reaches hang.log.
- "Assistants (3.0)": needs `sh scripts/build-mcp-helper.sh linux` once (run.sh sets `CAL_TEST_MCP_HELPER` from `mcp-helper/target/release`; build it with `(cd mcp-helper && cargo build --release)`). The check starts the real helper as Claude would and sends MCP lines: off by default and no `mcp.json`; initialize and 10 tools; reads return the shared seeds and none of the Sensitive, hide-listed, word-rule, locked, board (area off) or path strings; a hidden note by id reads as missing; a write to a read-only area is refused; Deny adds nothing, Allow adds the task with markup escaped; the log; nothing left waiting; off removes the file. Unit tests: `cargo test mcp` (the door) and `(cd mcp-helper && cargo test)` (the helper).
- "MCP button (3.0)" (3.0.0-alpha.3): the button is at the bottom left of the side bar and reads Off; the panel opens above it with the focus inside; three tabs; the set-up lines name helium-mcp and --data; Turn on → On; Private covers the paths; permissions set from the panel are saved; a real helium-mcp connection sends `mcp-conn` events and the line says “Last used at”; Activity lists the call; arrows move between tabs; Esc (focus back on the button) and an outside click close it; Settings opens it; Turn off closes the door.
- "Lab › Online and Library › Browser (3.0.1)": each surface gets its own collections (`surface` on each collection) and its own sites; the offered sites add in one press; a real page from the stand-in opens in the Lab; leaving the tool hides the tab and keeps it loaded; Watch still shows only its own. Two of its sites (pathbank.org, pubmed.ncbi.nlm.nih.gov) will not load in a sandbox without network, which is expected and does not fail the check.
- "Sequence ID quality control (3.0.1)": a 1,200-base clean read says nothing; 350 bases warns; 6% ambiguous warns with the count; 27F plus reverse-complemented 1492R gives the warning and a "Trim the primers (1242 → 1200 bases)" button; trimming, Undo and what the run keeps are all checked.
- "Lab trait table (3.0.1)": 41 built-ins listed; a bad genus name refused; a genus added by hand, given traits (one value, two values, Variable, intrinsic resistance) and saved to `settings.prefs.traitTable`; it then ranks first against matching ticks; a built-in changed and put back; the filter; export through Rust.
- "Sequence ID chimera check (3.0.1)" and "Sequence ID second marker gene (3.0.1)": the stand-in BLAST server answers with *Pseudomonas* instead of *Staphylococcus* when the query holds `ALT_MARKER` (`TTTTTTTTTTTT`, `test/e2e-harness/server.py`), which is how two halves of one read, or a marker gene and the 16S read, are made to disagree. Both tests drive the clock with `heliumDiagnostics.seqTest({ tick: true })`.
- `node test/calibration.test.js`: the Sequence ID calibration harness. It reports genus and species top-1 and top-3 accuracy from `test/fixtures/calibration.json`, which is empty until the department supplies isolates with a known answer; with no cases it logs that and passes. It asserts no accuracy threshold on purpose.
- "reminders: typed the way you say it…" counts only cards whose kind is "Reminder" or "Missed reminder" (3.0.1). Saving the first reminder also raises the "Start Helium Workspace with Windows?" prompt as an alert card, which is another feature's and would otherwise be counted, and whether it is still on screen depends on which checks ran before. Each step now acts on the reminder's own card rather than whichever alert happens to be first.
- "Strips at their own width and the Lab tool list (3.0.1 test 2)": shows the Library hint as on a screen over 1500 px, then gives the bar room for the strip but not the strip and the hint, and redraws four times: the last tab must be whole (or the strip faded) and all four redraws must agree. Then a bar at 60 % of the strip: cut, faded, hint gone, the same four times. Then the wheel over the strip, one step per event, must visit every tab in order including Browser and loop back, and Browser reached by the wheel must be whole. Then the Lab's Forensic Microbiology tools must stack (each below the last), sit inside the side panel, and the panel must not scroll sideways. On the 3.0.1-alpha.1 front end this check fails exactly as in the owner's recordings (`cut/nofade/block`; the wheel goes online → shelves; Lab panel 605 px of content in 231 px); on 3.0.1-alpha.2 it passes.
- "Browser side panels and offered sites (3.0.1 test 3)": Lab › Online has the Watch side panel (title "Lab sites", its own collections, "needs internet") and no one-tool list; + Site there offers at least 20 sites in at least four groups; Library › Browser has the panel titled "Browser" in place of the shelves; a site added in the Library shows in its panel with a state word and is picked from it; the same address can then be added in the Lab; Watch keeps its own panel.
- "Chess (3.0.1 test 3)": from the start position e2 offers e3 and e4; e4 is played and the computer replies from a worker (`worker` true, `inPage` false); an illegal move is refused; Undo takes both moves back; a pawn reaching the eighth rank asks, and the knight is made; your mate ends the game, says so, marks the king and counts one win once; the computer finds its own mate in one; black is at the bottom when you play black and Flip turns it; the arrow keys follow the board; leaving the tab ends the worker and coming back resumes the computer's turn. `test/chess.test.js` checks the rules against the published perft totals for five positions.
- "Sequence formats and BLAST views (3.0.1 test 4)": FASTQ pasted lists both reads with length and mean quality; a real AB1 trace (Biopython's 3730.ab1) dropped on the Sequence section is read there (1165 bases, its sample name) and kept in the Library; the quality trim is offered, done and undone; while waiting the status reads `Next check in … s, at HH:MM` with NCBI's estimate and no bare count of seconds; when done, Descriptions has NCBI's nine columns (total score 2795 and length 1520 from the stand-in's two-HSP hit), the Graphic summary draws 4 lines for 3 subjects, clicking a line opens Alignments with `Query  1 …  60` / `Sbjct  11 …  70` rows and a Plus/Minus second HSP (400 → 341), and Taxonomy's hit counts lead back to Descriptions.
- "Files dropped anywhere (3.0.1 test 4)": a .txt and an .epub dropped on the Calendar land on Documents and Books; a 9 MB file goes over in parts and its bytes are checked on disk; a PDF dropped on the Desktop gets a `file` icon and a Library item; `test_site_drop` with a `watch-…` label imports a file by path (a `main` label does nothing); `library_reveal` answers; a one-off reminder's notification body says "Due …".
## 3.0.1 test 5 (3.0.1-alpha.5)

- **Full run (20 Dec, 3.0.1-alpha.5):** `157 passed, 3 failed`. All three passed when re-run
  together on their own, and two of the three were test code, not app code:
  - "built-in screen capture…" — the known flake recorded above; passed alone.
  - "2.7 Lab: its own section…" — its expected section list was
    `Forensic Microbiology,Bench,Online` and the new Gene forensics section is now between the
    first two. Expectation updated.
  - "Watch collections and sleep (2.9)…" — it asserted `W().groups.length === 1` and
    `W().groups[0]`, but collections are one list across the surfaces, each tagged with its own.
    The new Galaxy check merely visits Lab › Online and Library › Browser, which gives those
    surfaces a collection, so Watch's was no longer the only one or the first. The check now
    filters by `surface === 'watch'`, which is what it always meant.
  - The memory check levelled off: over the last 1,500 of 2,700 cycles the trend was **−51.1 MB**
    per 300, the highest after warm-up (2113 MB) stayed under the warm-up peak (2117 MB), and the
    page's element count was steady at 2,957 every round.
- **Numbers:** 193 JS tests, 162 Rust tests (2 ignored), 160 in-app checks.
- `test/genetools.test.js` (31 tests): the restriction positions of all 36 enzymes on linear and
  circular sequences, the melting temperatures across seven lengths and five GC levels, and the
  global alignment scores of twelve mutated pairs all agree with **Biopython** to the digit —
  `Bio.Restriction`, `Bio.SeqUtils.MeltingTemp` with `nn_table=DNA_NN3` and `saltcorr=5`, and
  `Bio.Align.PairwiseAligner` on the same scoring. The reference values are in
  `test/fixtures/genetools-biopython.json`, written by `test/fixtures/make-genetools-biopython.py`.
  Also: ambiguity codes in a recognition site, a site on the reverse strand, fragments summing to
  the sequence, a circular sequence cut once giving one fragment, single cutters and non-cutters
  being exclusive, local alignment finding a buried shared stretch, the alignment cap refusing
  rather than filling memory, guide positions that read back correctly on both strands, each
  nuclease's own PAM and length, poly-T and repeat penalties, primer pairs that are really in the
  sequence, microvariant alleles, one differing locus excluding, amelogenin never counting as a
  locus, mixtures and their contributor floor, and a match probability that stays `null` until
  frequencies are supplied.
  - Two faults were found by writing these tests: `tmNN` used Owczarzy's salt correction and a
    concentration term four times too large (52 °C for the M13 primer is right; 69 °C was not), and
    `sexOf`, `mixture`, `compare` and `rmp` threw on a malformed argument instead of answering.
- `test/traits.test.js` (8 tests): every genus has the core traits, every value is one the editor
  offers, Gram stain agrees with the vancomycin/daptomycin/aztreonam/colistin rules and oxygen with
  the metronidazole/aminoglycoside ones, the classic separable pairs stay separable, and merge,
  originOf and reset behave.
- New in-app checks: "Lab trait table (3.0.1 test 5)…", "Lab: the Gene forensics section…",
  "Lab: primers come back matched in Tm…", "Lab: STR profiles are compared locus by locus…",
  "Lab and Library: the Galaxy servers…", "Sequence ID: the NCBI connection check…".
- **The NCBI connection check is only checked against the stand-in here.** `blast.ncbi.nlm.nih.gov`
  and `eutils.ncbi.nlm.nih.gov` are both refused from this build machine (HTTP 403 at its proxy),
  so a real end-to-end BLAST has never been run from here, in this build or any before it. That is
  the reason the button exists: it runs the real thing on the machine the app is installed on and
  reports each step. Against the stand-in all four steps pass. It is checked for real by hand.
- Writing that check found two faults in it: it matched lower-case status words where
  `parse_status` answers in upper case (so a perfectly healthy WAITING read as a failure), and the
  stand-in server had no taxon 562, so the taxonomy step failed for want of test data rather than
  for any fault in the app. Both fixed.
- Not checked here, by hand on Windows: rows 8.1 to 8.6 (the Galaxy sites really opening and
  keeping a sign-in) and 10.4, L.1 to L.5 of the test-5 checklist (memory and handle counts in Task
  Manager).

## 3.0.1 test 5b (3.0.1-alpha.6): the ambient sounds

- `test/ambient.test.js` grew from 3 tests to 10. The ones worth knowing:
  - **nothing a sound is built from ever clips**: every layer's peak is inside ±1, and no run of
    three samples sits flat at the peak, which is what a clipped peak looks like. Hard clipping was
    most of why these sounded harsh.
  - **a ringing burst has a pitch in it**: measured by zero-crossing rate against a plain burst, so
    "it sounds like water rather than a tick" is a number rather than an opinion.
  - **the swell gathers slowly and breaks quickly**, no two waves the same length, and the rise
    takes longer than the fall — the test finds the peaks and compares the gaps.
  - `normalize` keeps the ratios between samples; `softLimit` only ever turns a signal down.
- New in-app check: "Ambient: unticking a sound stops it, and unticking the last one stops
  everything (3.0.1 test 5)". It **fails on alpha.5**: it plays two sounds, unticks one and checks
  that one really goes and the other stays, that the saved mix agrees, that ticking it back on
  brings it back, and that unticking the last one stops the mixer and closes the audio context.
  The existing 2.8c check never unticked anything while playing, which is why this got through.
- **What cannot be checked here:** whether they actually sound good. `node
  scripts/ambient-preview.mjs dist/ambient-preview 15` renders each sound to a .wav for listening.
  What was measured from those files instead: spectral centroid (rain 4.0 kHz, wind 1.3 kHz, fire
  0.8 kHz, white 6.0 kHz), stereo correlation (0.00 on every one — fully wide, where it used to be
  mono), and the level swing over time (waves 15.9 dB, which is a real swell; white 0.2 dB, which
  is right for white noise). The listening is by hand.

## 3.0.1 test 5b (3.0.1-alpha.6): full screen

- New in-app checks: "The window commands still work once a site tab exists (3.0.1 test 5)",
  "F11 is full screen and says so…", "Stage is borderless on Watch, Lab and Library…".
- **The first of those is the regression test for decision 040** and it fails on alpha.5: it makes
  a site tab, then calls `is_fullscreen`, `set_fullscreen`, `toggle_fullscreen` twice,
  `apply_settings` (theme and zoom), `alarm_ring`, `alarm_stop` and `quick_capture_test`, and
  checks the quick capture box really opened rather than the command merely answering. Before the
  fix every one of them failed once the tab existed.
- The F11 check also toggles in and out **30 times** and asserts the "Leave full screen" pill is
  never there more than once, is in the document while full screen is on, and is gone when it is
  off. That is the leak check for the one node this change adds.
- The Stage check runs on all three surfaces and then puts Stage on top of an F11 full screen, to
  prove leaving Stage gives back the full screen it found rather than switching it off.
- **Three of these checks had to be moved** to run after "Watch: empty at first…" and
  "Lab › Online and Library › Browser (3.0.1)…", because they add sites and those checks want the
  surfaces empty. Running them earlier broke both, and also the Galaxy check, whose offered-sites
  block only shows on an empty surface — that one now presses **+ Site** first, which shows the
  block either way and makes it independent of order.
- **Not checkable here:** whether Windows really covers the taskbar for a window built with
  `decorations(false)`. The Linux build shows the state flipping and the page following it. The Windows side is by hand.

- `test/seqformats.test.js`: every sample in `test/fixtures/seqformats/` (12 formats Biopython wrote, two AB1 traces and a SnapGene file from Biopython's own tests) reads exactly as Biopython reads it, qualities included; FASTQ edge cases (wrapped, a quality line starting with @, a damaged read), SAM flags, GFF3, SCF v2 and v3 built byte by byte, gzip, trimming, the record cap, and 3,000 random inputs that must not throw.

## 3.1 test 1 (3.1.0-alpha.1): Projects
Run on 21 Dec 2026, on Linux:
- `npm run lint`: clean. `npm run test:js`: 212 passed (12 new in `test/pages.test.js`, also run with `TZ=America/New_York`).
- `cargo fmt --check`, `cargo clippy --features e2e --all-targets -- -D warnings`: clean. `cargo test --features e2e`: 169 passed, 2 ignored. New: `docmedia.rs` (5), the 8 to 9 migration, page pictures sealed and opened with the workspace lock, pages in search.
- In-app suite: **170 of 171**. The one that fails is "built-in screen capture", as in every full run (2.8 additions, above). New checks: "Projects (3.1): …" (6) and "Library documents: Link to item works when several items match", which fails without its fix.
- Drawing with 10,000 cards and 2,000 pages: 20 to 68 ms a section when run alone, 73 to 108 ms at the end of a full run (budget 100 ms).
- Leaks: opening and closing a page 100 times leaves the element count the same; memory level over 2,700 cycles.
- The front end was also run in Chromium (headless, Windows user agent, Helium's own content policy, a stand-in for Rust) with real keys, mouse drags and clipboard: typing, checklists, table keys, a 3000 px picture pasted, a Google Docs paste with undo and redo, both drags, and typing in a 205,000-character page (6 ms at worst). That run is not in the project.
- Built for Windows with MinGW and packed; the front end read back out of the exe equals `web/`. **Not run on Windows or macOS.**

To check for growth by hand: Task Manager › Helium Workspace, note the memory, open and close a page with pictures 100 times, wait a minute, compare.

## 3.1.1: the wheel over the bars

- "switches loop round on the wheel" now compares every stop with the buttons the top bar shows, both ways, so a
  new section cannot be left out. It failed on 3.1.0 (Watch was skipped).
- "Watch: empty at first…": scrolling past Watch opens no tab; stopping on it opens one.
- "Projects (3.1): a new project…": the wheel over the sections, both ways, and a touchpad's burst is one step.

## 3.2: updates

- `cargo test updates`: which copies can update themselves, where downloads may come from, what the next start is told.
- In the app, "Updates (3.2)": against a stand-in release (`test/e2e-harness/server.py`), with files signed by a
  throw-away key (`test/fixtures/update`). It goes through no new version, a broken answer, an address outside
  the project, no download for this system, another key, an old version passed off as new, a signature without a
  version, changed bytes, and a good update that replaces a stand-in program.
- `scripts/latest-json.mjs` checks each signature against the public key in `tauri.conf.json` before a release is made.
- By hand, on Windows and on a Mac, with two real releases: Settings › Updates in the older one, then Update, then
  Restart and update. Expect Helium to close, open by itself, and say "Helium is now …", with everything in place.
  Once with Claude connected to Helium, so that `helium-mcp.exe` is running.

## 3.3: Claude edits, and the top bar

- `node --test test/assist.test.js` (15): Markdown to rich text; every drop-down list of a card; dates over a year
  end, a leap year and the clock change; a project made in one list; writing; private things; permissions; one
  mistake stopping the list; every kind added, changed and deleted; the data only its kind names being touched.
- In the app, "Assistants edit (3.3)": the real helper, as Claude starts it. What was allowed before 3.3 does not
  grow; Deny keeps nothing; old values to new; undo; waiting for a window; a change made while the question is
  open; no answer; 30 minutes without asking and a delete that still asks. "Assistants (3.0)" now counts 16 tools.
- "title bar (3.3)": every pair of controls in the top bar, in seven sections, at five widths (800 to 1600), with
  the Mac layout and without. It fails on 3.2.0. "Settings (3.3)": the version at the top is the app's own.
- By hand: connect Claude, set **Everything below** to Edit, ask for a project with a board and a page, press Allow,
  look at it, press Ctrl+Z. Ask Claude to change a card's priority and list. Ask it to delete the project.
- By hand on a Mac: the red, yellow and green buttons are level with **Desktop**; nothing in the top bar lies over
  anything else, in the Calendar and in the Library; the same after full screen. The Release workflow keeps a
  picture of the window under Artifacts, `mac-window`.
- Growth over time: ask for 100 changes in a row, or open and close the MCP panel 100 times, and watch the memory
  in Task Manager. `heliumDiagnostics.assistants()` shows nothing waiting and at most 100 lines in the log.
- Run on 23 Dec 2026, on Linux: 227 JS tests, 173 Rust tests (2 ignored) and 3 helper tests passed; in the app
  175 of 176 (the one that fails is "built-in screen capture", as before). 100 changes among 10,000 cards are worked
  out in about 70 ms in Node. **Not run on Windows or macOS.** The Mac layout was drawn on Linux; the place of the
  Mac's own window buttons was not seen.

## 3.3.1: split view, Internet, downloads, the Desktop
- `npm run test:js`: `test/cover.test.js` (what a message may say while Private is on; it also reads every message in the
  source and fails on a name that is not in curly quotes) and `test/splits.test.js` (layouts, dividers, edges, saved ones).
- `cargo test`: `a_pmc_article_is_fetched_from_pmcs_own_copy_first`, `a_stopped_download_is_remembered_once`,
  `only_the_top_page_ever_navigates_to_signal`, `a_clicked_link_is_read_back_and_checked`,
  `papers_and_books_are_named_for_the_library`, `a_download_is_written_in_our_folder_whatever_it_is_called`, and the new
  station in `every_station_makes_clean_sound` and `voices_do_not_pile_up`.
- In the app: "Online downloads (3.3.1)" (the stand-in answers 404 for Europe PMC's links, as in 2026, and for the newest
  cloud version), "Small fixes (3.3.1)", "Split view (3.3.1)", "Desktop (3.3.1)", "View in Library (3.3.1)" and "Notes
  beside a PDF (3.3.1)". The pop-up events are sent by `test_emit`, because a real one needs a real click.
- Growth over time: "Split view" opens and closes a split 32 times and counts Tauri's listeners; they must not grow. A longer
  run by hand (140 times) went from 567 to 613 MB with the listeners flat at 14. Before the fix found by this check it went
  from 605 to 914 MB in 180.
- By hand on Windows: play a video that is inside a frame (an embedded player) in Internet: it keeps playing with sound. A
  site that opens an advert keeps its page. Drag a section to each side, each corner and onto a box. Put Internet beside
  Notes and resize: the page follows. Type `wrac` in Library › Code. Download a PubMed Central paper.
- Run on 23 Dec 2026, on Linux: 236 JS tests, 179 Rust tests (2 ignored) and 3 helper tests passed; in the app 180 of 181
  (the one that fails is "built-in screen capture", as before). The Windows code was linted from Linux
  (`cargo clippy --target x86_64-pc-windows-gnu`) and is clean. **Not run on Windows or macOS.**

## 3.3.2: looks, living wallpapers, cards, the Dock, Control Centre, Mission Control, Quick Look
- `npm run test:js`: `test/cardgrid.test.js` (400 mixed moves and sizes, nothing overlaps) and `test/wall.test.js` (colours at
  every hour, no jump at midnight).
- `cargo test launcher`: icons halved, cut out of an empty picture, clear edges not darkened, read only for known programs.
- In the app: six checks with "(3.3.2)" in their names. `python3 test/e2e-harness/select.py "3.3.2"` picks them.
- `heliumDiagnostics.wall()` says what is drawn and how often; `wallPixel(x, y)` reads one pixel; `wallFocus(false)` plays the
  part of another window in front.
- Growth over time: "Living wallpapers" opens and closes the canvas 36 times and "Control Centre…" the three panels 45 times.
  By hand: open and close the Desktop with a living wallpaper 135 times; memory levels off (775 MB in the debug build on Linux).
  In Chrome's own counters (Performance.getMetrics) page parts, listeners and documents stay exactly the same over 150 rounds.
- By hand on Windows:
  1. Start Helium: the programs' icons are sharp and have no arrow.
  2. Open a saved card: all six buttons are inside the window.
  3. Settings › Appearance › Look: pick Glass, then Water. Press a card: it ripples and stops. Task Manager shows no graphics
     use a few seconds later.
  4. Background › Tide: it moves. Scroll, press things, open Control Centre, click another program: it never stops (3.4.2).
  5. Drag a card and pull its corner. Restart: it is where you left it.
  6. In Calendar, rest the pointer at the bottom edge: the Dock comes up. Press F3, then Q.
  7. Point at a PDF in the Library and press Space.
  8. Widgets › Tools › Task Manager opens Windows' own.
- Run on 23 Dec 2026, on Linux: 248 JS tests, 184 Rust tests (2 ignored) and 3 helper tests passed; in the app 186 of 187 (the
  one that fails is "built-in screen capture", as before). The whole suite passed its old limit of 40 minutes (now 70), so
  the last check was run on its own with the 3.3.2 ones. The looks and the panels were also opened in Chrome 158, the engine
  WebView2 is built on, and looked at. The icon code was run under Wine on two programs (sharp, 128 pixels); Wine cannot read a
  shortcut's icon either way, so shortcuts are untested. The Windows code was linted from Linux and is clean.
  **Not run on Windows or macOS.**

## 3.4.0: the vault's folder, looks down to the controls, the computer's switches
- `npm run test:js`: `test/looks.test.js` (every surface in `styles.css` belongs to a group in `looks.css`; knobs are round) and
  `test/quotes.test.js` (each line has a name, none comes back before all have been shown).
- `cargo test vault`: format, tampering, a stopped write, renamed and copied files, another vault's file, names hidden and shown,
  moved to another folder and back when one file fails, originals, the move from version 1 (stopped half-way and run again).
  `cargo test system`: reading what `networksetup`, `osascript` and `pmset` print, percentages.
- In the app: six checks with "(3.4)" in their names, and "F11 is full screen…". `python3 test/e2e-harness/select.py "(3.4)"`
  picks them. `CAL_TEST_SYSTEM` gives a stand-in computer whose switches can be pressed.
- `heliumDiagnostics.system()` says whether the computer is being asked; `systemFeed(status, apps)` shows made-up values.
- By hand on Windows (none of this can be run on the build machine):
  1. Unlock the vault from 3.3.2. A message says the files have moved. Open two of them. **Documents › Helium Vault** has them.
  2. Lock it and close Helium. Double-click a file in that folder: Helium starts, asks for the password and shows it.
  3. New document: type, press Lock at once, unlock, open it: the words are there.
  4. Add a file you do not need. Keep the original the first time; add another and delete it. It is not in the Recycle Bin.
  5. ⋯ › Open in its usual program on a Word file. Change and save it, close Word, lock. Unlock: the change is there.
  6. Control Centre: volume, mute, microphone, a program in the mixer, brightness, dark mode. Then Wi-Fi, Bluetooth, and
     airplane mode on and off, with something other than a Bluetooth mouse.
  7. Settings › Look: Glass, then Water. Open a task, a menu in it, Settings, Notes' drawing tools and a documentation page.
  8. F11 in each look: the bar stays. Settings › App › Bar in full screen › Hidden: touch the top edge.
  9. Drag an empty part of Settings, a board and the notes space. Shift + drag selects.
- Growth over time: in Chrome's own counters, page parts, listeners and documents stay the same (within 2 of 4,908 parts) over
  135 rounds of Control Centre, Widgets, its editor and the quote, and over 135 changes of look in three sections with full screen.
- Run on 23 Dec 2026, on Linux: 252 JS tests and 206 Rust tests (2 ignored) passed. In the app 190 of 191: 186 in one run of
  the whole suite; four failures there (three old checks that expected the old behaviour, and two small faults they found in
  Customise and Widgets) were corrected and those checks run again. The one left is "built-in screen capture", as before.
  Memory levelled off over 2,700 cycles (−3.3 MB per 300; highest after warm-up 2448 MB, warm-up peak 2396 MB).
  The Windows code was linted from Linux and is clean. The Mac code of `system.rs` was type-checked on Linux; the Mac lines in
  `main.rs` were only read. The looks were looked at in Chrome in every section and window, dark and light.
  **Not run on Windows or macOS: no switch has been pressed on a real computer, and no file double-clicked.**

## 3.4.1: smoothness, backgrounds
- `npm run test:js`: `test/wall.test.js` also checks the light theme's colours; `test/looks.test.js` the switches.
- In the app: three checks with "(3.4.1)" in their names. `heliumDiagnostics.wallOff()` is how far a drawn card is from its words
  (0), `feel()` where the bounce is, `wall()` what is drawn, at which size (`size`) and step (`level`; 0 is the best).
- By hand on Windows:
  1. Look: Water. Scroll the Desktop past its end again and again, by wheel and by dragging: the cards stay under their words, and
     nothing slides over the top bar. The same in Glass.
  2. Background: each of the five living ones. Stars and edges are sharp. Blur and Behind glass at Off, then higher.
  3. The same in the light theme. Night sky is now Above the clouds.
  4. Choose a video (MP4). It plays without sound, stops when another window is in front, and goes on when Helium is.
  5. Settings: press switches near the top and further down: each one glides.
  6. Widgets: the weather is above the mixer, Your day is beside the computer's rings.
  7. Task Manager: the graphics use with a living background, and with a still one.
- Growth over time: in Chrome's own counters, page parts, listeners and documents are the same after 87 rounds of look, background,
  switch and bounce.
- Run on 24 Dec 2026, on Linux without a graphics card: 253 JS tests passed; in the app 193 of 194 in one run (the one that
  fails is "built-in screen capture", as before). Memory levelled off over 2,700 cycles (+1.7 MB per 300). No Rust code changed;
  the release build starts in an empty home. Videos and GIFs as background were tried in Chrome 158, not in the app.
  **Not run on Windows or macOS.**

## 3.4.2: the background never stops, charts of sheets

- In the app: "The background keeps moving (3.4.2)" measures how much of the time that goes by the background moves on during each
  thing you can do. On 3.4.1's code it fails: 23% while scrolling, 0% while pressing.
- Milliseconds per frame, drawn by the processor (no graphics card), Aurora at 1600 × 900, 3.4.1 → 3.4.2: scrolling in Water 17 → 22,
  in Glass 17 → 19, in Helium 28 → 30. It is the price of drawing during a scroll. A graphics card does this work itself; it has not
  been measured on Windows.
- By hand: pick each living background in turn. Scroll, bounce at the end, press and drag a card, open Widgets, Control Centre and a
  window, press F3, click another program that does not cover Helium. The background never stands still. Minimise Helium: Task
  Manager shows its graphics use fall to nothing.
- Charts: `test/sheet.test.js` (what is drawn: empty cells, headings, the bottom axis, rows as series, log steps) and in the app
  "Sheet charts (3.4.2)". By hand: type a block of numbers in a new sheet, watch the chart draw itself, point at it, select more
  cells than you filled and press Chart this: no empty names, and the line reaches the right side.

## 3.7.0: documents, books, sharing, scenes, games

- `test/folio.test.js`: what leaves in a shared portfolio, what an odd or damaged one becomes, its text.
- `test/paper.test.js`, `test/painted.test.js`, `test/markdown.test.js`, `test/pages.test.js`, `test/graph.test.js`: covers and marks, that a painting is the same every
  time and stays inside its picture, Markdown (tables, lists, hostile input), what leaves and arrives with a page, pages in the graph.
- `cargo test --bin calendar books`: what each collection sends becomes books, and only free ones; words cannot carry query language. The samples of the Archive,
  Wikisource and Gutenberg's feed are cut from real answers of 25 December 2026; those of OAPEN and Open Library follow their documentation.
- `cargo test --bin calendar synth`: both new stations are clean and as loud as the others, voices do not pile up, and an owl is heard: a
  clear note between 660 and 820 Hz at least six times over the wind.
- **In the app**: "Projects documents (3.7.0)", "Sharing a page (3.7.0)", "Graph with pages (3.7.0)", "Books (3.7.0)" (against stand-ins, one of which is down), "Games (3.7.0)", "Your name under Private (3.7.0)", "Sharing a portfolio (3.7.0)", "Cards smaller than their contents (3.7.0)", and the older "Living wallpapers" and
  "Backgrounds" with the new scenes. The habits check looks that a ticked habit keeps its card.
- **Leaks**: open Desktop › Background and close it 100 times, then change the living background 50 times: `heliumDiagnostics.wall()` must
  not grow, and Task Manager's GPU memory must level off.

By hand, on Windows and on a Mac:
1. Desktop › Background: the window opens at once and its small pictures fill in. Choose each of the new ones, in the dark and the light theme.
2. Make a Desktop card with a long list (Sound mixer) small by its corner. Scroll in it: the line at the top and the corner stay. Scroll the page while you hold the card: it stays at the pointer.
3. Portfolio › Share… › Copy image, and paste it in a chat. Then Helium file…, and open that file on another computer with Helium 3.7.0.
4. Music › Lo-fi hip hop and Night forest, two minutes each, with headphones.
5. Library › Online › Books, with internet: search *darwin*. Books appear from several collections. Download one EPUB and one PDF, turn the internet off, and open both.
6. Projects › Documentation: open a page, change cover and icon, press Aa and choose Cream, type / on an empty line, press 🔖, scroll away and press the bookmark in the list.
7. That page › Share… › Helium file…, then Import it (the button in the side bar): a second page with the same cover and pictures, in the project that is open.
8. Widgets › Games › Chess › ⤢, play a move, Esc: the same game is back in the panel.

## 3.6.0: R, portfolios, three backgrounds, smoothness

- `node --test test/rtalk.test.js`: what R prints cut into pieces anywhere, statements, half-typed lines, sheets as CSV, R Markdown.
- `cargo test --bin calendar rbox`, `rproc`, `lock`: only package names of one shape are fetched, Stop reaches the right worker once,
  the yes is for one program, too much text is cut, a real R (when there is one) runs, stops and gets its variables back, and code and
  R files survive turning the workspace lock off.
- `test/folio.test.js`: what a portfolio may hold, its order, dates and hours, and the web page (nothing marked “Only for you”, everything escaped).
- **In the app**: "Portfolio (3.6.0)" (made, filled, dragged, shown, shared, deleted and undone), "A drag ended with Esc (3.6.0)" (a drag whose end is never told) and "R (3.6.0)", five checks. The package site is a stand-in with two tiny packages (`test/fixtures/r-repo`, made by
  `make-r-repo.py`). `run.sh` uses the R of the machine if there is one, answers No the first time and Yes after that.
  "Smoother (3.6.0)" checks who takes the wheel, the tabs beside the calendar and the Private button. The in-app run needs
  `node scripts/fetch-webr.mjs` once.
- **Leaks**: open Lab › R, make a plot and a table, go to another section and back 100 times. `heliumDiagnostics.r()` must keep
  `frames: 1`, `asks: 0`, `runs: 0`, and Task Manager's memory must level off.

By hand, on Windows and on a Mac:
1. Lab › R with no internet: the dot turns green within a few seconds. + New script, Ctrl + Shift + Enter: a box plot and a t test.
2. Type `repeat {}` and press Stop: R is ready again within a second and your variables are there.
3. Packages › Allow installing, `ggplot2`, Install. Then `library(ggplot2); qplot(1:10, 1:10)`. Restart Helium without internet: it still works.
4. The button above the console › R on this PC: a window of the system asks. No: nothing runs. Start › Yes: `getwd()` answers.
5. + New report, Make the report, then each of the three buttons.
6. Desktop › Background › Firefly meadow, Norwegian snowfall, Lantern lake, Blossom garden and Rainy town, in the dark and the light theme. Scroll Settings and the Library while one moves.
7. Portfolio: make one, add an entry with a picture and a video, Share › Save as a web page, open the file in a browser. Then Share › Print or PDF.
8. Start dragging a card, a Desktop icon, a task and a Dock icon; press Esc while the button is still down. Then drag each once more.

## 3.5.0: graphs, statistics, tables, bytecode, weather, Widgets

- **Statistics against R**: `node --test test/stats.test.js` compares with `test/data/stats-r.json`. To make that file again:
  `Rscript test/data/stats-r.R > test/data/stats-r.json` (R 4.3, packages survival, multcomp, car). Two of R's own functions are
  rougher than Helium's; the tests say where and allow for it.
- `test/plot.test.js`, `analyse.test.js`, `plate.test.js`, `bytecode.test.js`, `sky.test.js`: kinds of graph, odd input, answers in
  words, four layouts of plate files, listings, the sky's colours, the moon's known dates, no more than three flashes a second.
- **In the app**: "Graphs (3.5.0)", "Statistics (3.5.0)", "Plate reader (3.5.0)", "Tables (3.5.0)", "Bytecode (3.5.0)", "Weather
  (3.5.0)", "Widgets panel (3.5.0)". Internet's test saves a program and a file from the stand-in site.
- **Sound**: `cargo test --bin calendar synth` checks that every station makes sound, does not clip and that the lo-fi ones are
  equally loud. `cargo test render_previews -- --ignored` writes them to /tmp/previews.

By hand, on Windows and on a Mac:
1. Sheets: type `Time, WT 1, WT 2, WT 3, KO 1, KO 2, KO 3` and some numbers. Pick Line: two lines, each with its shade.
2. Statistics › Suggest a test: a sentence, a table, what it assumes. Put it in a note.
3. A card's description: Table, 3 × 3, Tab through it, paste cells from Excel.
4. Library › Code: a .luau file, Bytecode. Change a line: the listing follows.
5. Internet: download a .zip (it is in Downloads) and an .exe (Helium asks). Close Helium, open it: still signed in.
6. Desktop › Background › Under the sea and Night sky, in both themes, for a minute each.
7. Widgets: pull the left side out, Edit, drag, size, remove, add. Close and open Helium: as you left it.
8. Weather: drag the hours past the end. Turn the sky off and on in Settings.

**Leaks**: open and close Widgets 100 times with the weather on, then let it rest: `heliumDiagnostics.wxSky().draws` must not rise
with the panel closed, and Task Manager must show no growth. Do the same with a sheet and its graph.

## 3.7.1: places, sharper backgrounds, Read aloud
- **Unit**: `test/places.test.js` (every place in every light painted to the end; nobody in them; how fast things move; nothing appears in view; ribbons and stars of the painted skies), `test/cities.test.js`, `test/wall.test.js` (a saved `ocean` becomes `valley`), and `cargo test` for `aloud.rs`.
- **In the app**: "Cities and places (3.7.0, 3.7.1)", "Living backgrounds and memory (3.7.0)", "Read aloud, spoken by Helium itself (3.7.1)" (with a stand-in for the voice).
- **By hand, on Windows** (the voice cannot be tested elsewhere):
  1. Open a note with some text and press 🔊. The voice is clear, without an echo.
  2. Press Pause, then Play: it goes on with the same sentence. Press Stop: it is quiet at once.
  3. Choose another voice and another speed while it reads. Both are heard from the next sentence.
  4. Open a PDF, press Read aloud, go to another section: it stops.
- **By hand, backgrounds**: Desktop › Background. Choose each one in the light and in the dark theme. The picture is sharp, moves evenly, and nobody is in it. The computer's Task Manager shows the fast graphics card at work with Moving background on Smooth.
- **Leaks**: choose all 22 backgrounds four times over. `heliumDiagnostics.city()` holds one painting at most, and memory settles after the second round.

## 3.7.2: scanned books, more collections, depth
- **Unit**: `test/pdf.test.js` (every reader hands pdf.js the same parts by full address; the decoders are in the app), `test/places.test.js` (buildings stand still, a camel keeps its load), `cargo test --bin calendar bookmore` (samples cut from real answers of 26 December 2026).
- **In the app**: "PDF reader: scanned books show their pages (3.7.2)" (one page each as JPEG 2000, JBIG2 and fax), "Books (3.7.2)", "Games (3.7.0)" (which way the arrows point).
- **By hand**:
  1. Open a scanned book you downloaded earlier: its pages show.
  2. Library › Online › Books: search for microbiology. Books come from OpenStax and NCBI Bookshelf among others. Press To read online, press one, press Read online: it opens inside Helium.
  3. Desktop › Customise: turn the Clock card on and add a city. All clocks are round, in one line, and named.
  4. Watch each painted background for a minute: no house moves.
- **Leaks**: open and close a scanned book 50 times. `heliumDiagnostics.pdf()` is null after each, and memory settles after the first few.

## 3.7.3: Office
- **Unit**: `test/cite.test.js` (names, four styles, numbers by first mention, 2020a and 2020b), `test/ooxml.test.js` (every part of a written file is sound and listed, escaping, lists, slides from a document, handouts), `test/installer.test.js` (Helium is offered for the same endings everywhere and never the default), `test/places.test.js` (a swan looks where it swims), `cargo test --bin calendar office` (saving, conflicts, originals, damaged files, zip bombs, fonts).
- **In the app**: everything named "Office (3.7.3)".
- **By hand**, on Windows and on a Mac:
  1. Office › Lab report. Type, wait two seconds, close Helium, open it again: the text is there. Open the file in Word or LibreOffice: it looks the same.
  2. Open a Word file of your own with tracked changes, comments and a header. Change a word. Right-click it in Office › Back to the file as it came.
  3. Open the same file in Word and in Helium, save it in Word, then type in Helium: Helium asks what to keep.
  4. Helium › Cite, twice, then Reference list, then Style › Vancouver. Delete the first citation and cite again: the numbers follow.
  5. Make a graph in Sheets, put it in a document, change a number, press Update graphs.
  6. ⋯ › Make slides of it. Press Present, then Presenter view with a second screen connected: the slides are there, the notes here. Esc ends it.
  7. PDF and Print from a document and from a deck.
  8. Open an Excel file of your own with formulas and a chart. Change a number: the formulas and the chart follow. Close it, open it in Excel: the same. Open an old .xls: an .xlsx opens beside it.
  9. Office › New spreadsheet › Results with mean and SD: fill in three replicates, then Helium › To Sheets, and there “Excel file”.
  10. Change Helium's look between light and dark with a document open: the Helium tab stays.
  11. After installing: right-click a .docx, a .pptx and an .xlsx in Explorer or Finder › Open with lists Helium Workspace for each, and a double-click still opens the program it opened before. Choose Helium, once with Helium closed and once with it running.
- **Leaks**: open and close a file 30 times. `heliumDiagnostics.office().frames` is 0 after each, and memory settles after the first five.
- **Compared with real files** (Linux, 26 December 2026; the test files of Apache POI, not in this repository): 104 Word files that hold Word's own count of pages: 101 have the same count here. 365 Excel files: 337 open, and after a save every value and formula is the same in all but three odd ones; most of the other 28 are broken on purpose.

## 3.7.4: Office, smoother
- **Unit**: `test/calm.test.js` (what counts as equal, when the ribbon follows, how long a layout waits, the check numbers and the packing of a workbook compared with zlib).
- **In the app**: "Office (3.7.4)" (no save between two keys, a pause saves, the page and the caret follow, the same page stays, the background rests and goes on, Helium's list is right after closing), and everything named "Office (3.7.3)".
- **Office pages**: `test/office-pages/run.py` edits documents at random in Chrome with a check build of the editors. After every change each page that was brought up to date in place is compared with the same page drawn in full: every element, and where a click in each line puts the cursor. How to run it is at its top. It needs Chrome, Python's `playwright` and some .docx files; it is not part of `npm test`. On 26 December 2026: 109 documents (the test files of Apache POI, long papers, one of 102 pages), 11,126 pages compared, none different; 29 of the documents were edited with the final build.
- **By hand**, on Windows and on a Mac:
  1. Open a paper of ten pages or more, press in the middle of a page and type fast for ten seconds: letters keep up, and the dot on the tab stays yellow until you pause.
  2. Hold Enter for two seconds near the top, then Ctrl+Z until the text is back as it was.
  3. Press Bold: the button lights up at once. Move with the arrow keys through bold and plain words: the cursor never lags, Bold follows when you stop.
  4. Double-press the header, write, press Esc: it is on every page. Print the document: the header and page numbers are right.
  5. In a presentation hold Page Down: slides go by without a stop. Drag a box in circles: it stays at the pointer.
  6. In a large workbook type numbers in twenty cells, one after another, without a stop when it saves.
  7. With Glass and a living background: open a file, the edge stands still. Press ‹ All files: it moves again.
- **Measured** (Chrome on Linux, two slow cores without a graphics card, so a normal PC is faster; milliseconds, 3.7.3 → 3.7.4):

| | 3.7.3 | 3.7.4 |
|---|---|---|
| from a key to its letter, paper of 10 pages with columns and tables | 443 | 84 |
| the same, document of 8 pages | 366 | 37 |
| the same, 102 pages | 84 | 31 |
| work for each Enter, 8 pages / 102 pages | 495 / 217 | 120 / 129 |
| from Page Down to the next slide | 110 | 14 |
| work for each step of dragging a box | 134 | 21 |
| work for each arrow key in a workbook of 100,000 cells | 29 | 23 |
| longest stop while that workbook saves, second save and later | 214 | 75 |

- **Leaks**: open and close a file 30 times. `heliumDiagnostics.office().frames` is 0 after each, and memory settles after the first five. Type for ten minutes in one document: the number of elements (developer tools › Performance monitor) goes back to the same value after undoing.

## 3.8.0: locks for one thing, iPhone screen, more Office
- **Unit**: `test/boxes.test.js` (nothing of a locked thing is left behind, it comes back the same), `test/phone.test.js`, `test/games2.test.js` (the thinking each Sudoku level needs, known puzzles); in Rust `boxes::`, `phone::` (among others 60,000 packets of rubbish, and a whole session with a script as the program), `lockfiles::`, `storage::version_10_adds_locks_and_keeps_the_rest`.
- **In the app**: "Locks (3.8)" (four: hidden and searched for in every file of the data folder and the backups; used while open, undo, assistants, taken off; a name with a padlock, a page in a project, a lost password; with the workspace lock, the split view and a backup), "iPhone screen (3.8)" (with `test/e2e-harness/uxplay`, which sends a test picture through ffmpeg the way the real program does), "Office (3.8)", "Clock card (3.8)", "More games".
- **Games**: `test/arcade.test.js` plays the four new ones (among others ten minutes of random keys in Rocks), `test/games4.test.js` checks the known numbers of positions of Draughts and Reversi, and 1,500 lines of Picture logic against trying everything. In the app: "Games (3.8)". By hand: play Snake and Blocks large in Glass with a living background; nothing jumps, and `heliumDiagnostics.arcade().ms` stays below 3.
- **The narrator**: `test/narrator.test.js` (quiet times, quiet hours over midnight and over the change of the clocks, no line twice before all were said, every sound belongs to its words), `narrator::` in Rust (each of the 1,020 sounds is decoded). In the app: "Narrator (3.8)". By hand: Settings › Narrator, turn it on, choose each voice. Then Often, tick a task, wait: a remark within two seconds. Press Esc in the middle: silent at once. Play music: it goes down and comes back. Join a call and tick a task after three minutes: nothing.
- **The long memory test** (2,700 changes of section) did not pass on the build machine used for 3.8.0, a slow one without a graphics card: 918 to 1,057 MB, a trend of +5.7 MB for every 300 changes, with a steady number of elements. The released 3.7.4 on the same machine: 705 to 926 MB, a trend of +20.9 MB. So 3.8.0 does not grow faster than the release before it, but starts higher; repeat it on a PC with a graphics card: use Helium for an hour and compare its memory in the Task Manager after 10 and after 60 minutes.
- **Known to fail now and then on a slow machine**: "the character: switch on" (the hair that trails behind while it is dragged is measured at one moment), "Widgets: fidget toys" (the ball comes to rest too late), "Smooth (3.4.1)", "Weather (3.5.0)" when run alone. The last three do so with 3.7.4 too.
- **By hand, locks**:
  1. Make a category “Test”, put an event in it, right-click › Lock with a password, hidden. It is gone from the calendar, the search and Ctrl + K.
  2. Close Helium. Open `calendar-data.json` and the newest file in `backups` with Notepad, search for the event's name: not there.
  3. Start Helium, Ctrl + K › Open something locked, a wrong password: nothing opens. The right one: it is back.
  4. Lock a PDF with its name shown. In the data folder, `library`: its file has a number for a name and no PDF program opens it. Open it in Helium, read a page, press Ctrl + Shift + L: the page closes.
  5. Leave it open and do nothing for ten minutes: it locks.
- **By hand, iPhone** (never tried with a real one while it was made): follow the steps of the panel; turn the phone; play a video; close the panel, and look in the Task Manager that uxplay-windows is gone; open it by itself: your own options are back.
- **By hand, Office**: in the dark look the cursor in a document is black. 🔊 reads from the cursor. Alt + ` and a sentence: it is written there. Focus, and back.
- **Leaks**: open and close the iPhone panel 20 times: no `uxplay` process stays, `heliumDiagnostics.phone().open` is false, the handle count of Helium goes back. Lock and open a project 30 times: memory settles, `heliumDiagnostics.boxes().open` is as long as what is open.

## 3.8.1: Office, smoother again
- **Unit**: `test/shape.test.js` (when a letter is no new layout, in the text and in a table; when it is one; that the pages before are not changed; a footer that took more room) and two more in `test/calm.test.js`.
- **In the app**: "Office (3.8.1)" (the frame made ready, used and put away; the Motion setting reaches the caret; letters show in the text and in a table), and everything named "Office".
- **Office pages**: the check build now also lays out in full after every change. On 28 December 2026: 120 documents, 30 to 100 random edits each, 10,590 pages brought up to date in place and 2,622 layouts by shape. Two differences came up, both in the editor's own layout, and both are mended (decision 081).
- **Measured** (Chrome on Linux, two slow cores without a graphics card; milliseconds of work on the page's thread, 3.8.0 → 3.8.1, one after the other):

| | 3.8.0 | 3.8.1 |
|---|---|---|
| each step of scrolling, three papers | 17 to 20 | 8 to 9 |
| each letter, paper of ten pages, in a table | 71 | 49 |
| each letter, long document / short document | 37 / 43 | 32 / 32 |
| each Enter, long document | 88 | 72 |
| each arrow key | 17 to 21 | 14 to 15 |
| each step of dragging a box on a slide | 19 | 13 |
| opening a small document / presentation / workbook, frame ready | 1,200 / 1,377 / 1,098 | 674 / 955 / 646 |

  The next slide, typing on a slide and workbooks are as they were.
- **By hand**:
  1. Type fast in the middle of a long document and inside a table: the cursor glides along and letters keep up. Settings › Motion › Less motion: the cursor jumps.
  2. Write a word, press Ctrl+Enter inside a paragraph, then delete paragraphs after it: no paragraph stands there twice.
  3. Press Office, point at a file for a second, open it. Then press Notes and come back: nothing is left open.
- **Leaks**: `heliumDiagnostics.office().spare` is `null` two minutes after the list was last pointed at, and at once after leaving the section.

## 3.8.2: games
- **Unit**: "snake: a turn that comes just after a step still counts for it" in `test/games.test.js`.
- **In the app**: "Games (3.8.2)" (a running game takes the blur away and gives it back; boxes for text are no pills in Water and Glass), and everything named "Games".
- **Measured** (Chrome on Linux, two slow cores without a graphics card, Glass look, living background; 3.8.1 → 3.8.2):

| | 3.8.1 | 3.8.2 |
|---|---|---|
| frames a second in the panel (of 60) | 40 to 45 | 60 |
| graphics work for a frame, panel | 25 to 27 ms | about 3 ms |
| graphics work for a frame, large window | 13 to 16 ms | 8 to 10 ms |
| Snake, from a key to the turn, average | 100 ms | about 30 ms |
| Blocks, from a key to nine tenths of the way | 75 ms | about 10 ms |

- **By hand**: start a game in the panel in Glass: the background stands still and the panel turns solid; P brings both back. Turn in Snake a moment too late: it still turns. Move the mouse off the board in Bricks: the paddle stays at the side of the mouse.

