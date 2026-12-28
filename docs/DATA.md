# Data format

One JSON file, `calendar-data.json`, holds everything the user makes. Files (library, media,
music) live beside it and are referenced by file name.

## Schema versions

| Version | Written by | Change |
|---|---|---|
| 1 to 3 | 1.x (Electron) to 2.2 | No migration code existed; later builds added sections without raising the number |
| 4 | 2.3.0 | First version with explicit migration. `alarms`, `online`, `weather`, `library` are guaranteed present |
| 5 | 2.4.0 | Adds `reminders` (standalone reminders). Migration from 4 creates an empty list; nothing else changes |
| 6 | 2.5.0-alpha.1 | Adds `strokes` (drawing on the notes space). Migration from 5 creates an empty list. Items in `events` may now carry `attach` |
| 7 | 2.5.0-alpha.2 | Adds `library.cases` (bookcases); library items may be documents written in the app (`written`, `html`); Life Notes posts may carry `attach`; `settings.calc`, `settings.focus`; new top-level `flash` and `focusLog`; tasks may carry `focusMin`. Migration from 6 creates empty `cases`, `flash` and `focusLog` |
| 8 | 2.5.0-alpha.4 | Nothing new is required. Optional additions: `tz` on an item in `events`, `notes` on a Library item, `library.templates`, `play` and `titles` on an `online` item, `settings.prefs.onlineEmail` and `quickCapture`. The number is raised so that an older build opens the file read-only instead of showing zoned events at the wrong time |
| 9 | 3.1.0-alpha.1 | Adds `pages` (project documentation). Migration from 8 creates an empty list; nothing else changes. Optional: `docColumns` and `about` on a workspace, `roadmap` and `reached` on an event, `milestone` on a card, `settings.projectId` and `settings.projTab`. The number is raised because an older build would drop `pages` when it saved |
| 10 | 3.8.0 | Adds `boxes` (things with a lock of their own, decision 077). Migration from 9 creates an empty list; nothing else changes. The number is raised because an older build would drop `boxes`, and with it what is locked, when it saved |

Migration (`storage::migrate`) is idempotent: it creates missing sections, repairs sections of the
wrong type, and sets `version`. `categories` and `life` are deliberately left absent when missing;
the page then creates its starting set. Before the first migration of a file, the original is
copied to `calendar-data.v<N>.backup.json`. A file with a version above 10 is opened read-only.

Going back: an older build treats a newer file as "from a newer version" and opens it read-only;
restore the matching `calendar-data.v<N>.backup.json` to return to it. For example, 2.3.0 treats a version 5 file as "from a newer version" and opens it read-only. To
return to 2.3.0, restore `calendar-data.v4.backup.json` (written once, when 2.4.0 first opened
the file); reminders are the only thing that copy lacks.

## Top-level keys (version 10)

2.8.0-alpha.3 to alpha.5 add only optional fields (and documents may now hold tables and `<mark>`), so the schema stays 8 (the plan said 9; nothing in an older file needs changing, and a new number would stop 2.7 opening the file).

| Key | Type | Notes |
|---|---|---|
| `version` | number | schema version |
| `boxes` | array | 3.8.0: one for each lock: `{ id (16 hex digits), show: "hidden"\|"name", kind, name, parent, color (only with "name"), ring, rings (times of its reminders in ms, only while `ring` is on; no words), head (the key, wrapped by the password and by the recovery key: Argon2id settings, salts, sealed keys), enc (the contents: AES-256-GCM, base64) }`. Inside `enc`: `{ data: { kind, id, lists, … }, was: [[folder, name now, name before], …] }`. What is in a box is in no other key of the file. A box that cannot be read is kept as it is |
| `events` | array | events and tasks; a task has `type: "task"`; a card is a task with `board` and `list`. Optional `attach: [{ file, kind "image"\|"video"\|"audio", name }]`, at most 20, naming files in `media/` |
| `categories` | array | `{ id, name, color, hidden }` |
| `workspaces` | array | projects: `{ id, name, about? (1,000 characters), boards: [{ id, name, lists: [{ id, name, limit? }] }], docColumns?: [{ id, name }] (at most 30) }` |
| `pages` | array | project documentation; see "Project pages" below |
| `notes` | array | notes-space items; `kind` absent = note, else `image`, `video`, `audio`, `youtube` |
| `links` | array | `{ id, from, to }` connections between notes-space items |
| `alarms` | array | `{ id, time "HH:MM", label, days [0-6], on, snooze, last }` |
| `reminders` | array | `{ id, text, at "YYYY-MM-DDTHH:MM" (local), repeat, done, last, snoozeUntil, created }`; see below |
| `strokes` | array | `{ id, tool, color "#rrggbb", w, pts }`; see below. At most 4,000 |
| `flash` | object | `{ decks: [{ id, name }], cards: [{ id, deck, front, back, ease, interval, reps, lapses, due "YYYY-MM-DD", created }] }`. At most 100 decks and 10,000 cards; text up to 2,000 characters. `interval` is in days; `due` is a local calendar day; a card whose deck is missing is dropped on load |
| `focusLog` | array | finished focus sessions `{ day "YYYY-MM-DD", minutes, task (event id or null) }`, newest last, at most 2,000 |
| `online` | array | `{ id, kind "youtube"|"spotify", ref, video?, name }` |
| `weather` | object | `{ places, current, cache }`; cache holds the last forecast per place |
| `library` | object | `{ items: [{ id, file, title, ext, size, shelf, tags, added, pos }], shelves, trash, cases }`. An item saved from the online library also has `origin: { key, source, authors, year, venue, doi, url }` (where it came from; `key` is `source|id`). A document written in the app is an item with `file: ""`, `written: true`, `html` (cleaned rich text, pictures inline) and `updated`. `cases: [{ id, name, shelves: [shelf names] }]` are bookcases; a shelf belongs to at most one |
| `desktop` | object | `{ items: [{ id, kind "app"\|"folder", name, path (app only), icon (app only: a `data:image/png` picture or ""), parent (a folder id or null) }], seeded }`. At most 300 items; folders do not nest; an item whose folder is gone goes back on the Desktop. `seeded` is true once the usual programs were looked for. Added in 2.5.0-alpha.10. `offered` (2.8.0-alpha.1): the names of the usual programs already looked for (`Roblox Studio`, `VS Code`, `Claude`, `ChatGPT`, `Minecraft`, `Steam`, `Epic Games`, `GitHub Desktop`, `Discord`, `Opera GX`); each is put on the Desktop at most once, so a removed one stays removed. A Desktop saved before 2.8 has no `offered` and counts the first nine as offered, so it is offered Opera GX once. Unknown names are dropped. `cards: { hidden: [card id] }` (2.6.0-alpha.1): dashboard cards switched off with Customise: `today`, `tasks`, `focus`, `boards`, `reading`, `flash`, `notes`, `life`, `status` |
| `sheets` | array | `[{ id, name, cells: { "A1": text }, updated, charts: [{ type "bar"\|"line"\|"scatter"\|"growth", from, to, title }], chartAt, chart }]`. Up to 12 charts per sheet (6 until 3.5.0; more fields below); `chart` is the one shown (`charts[chartAt]`). A sheet from an earlier build has only `chart`, which becomes the first of `charts` when loaded. At most 100 sheets and 20,000 cells each; a cell holds up to 2,000 characters, and a formula is kept as typed (starting with =) and worked out when shown. Added in 2.5.0-alpha.10 |
| `seqRuns` | array | Sequence ID runs (2.6.0-alpha.1), at most 50: `{ id, name, created, kind "dna"\|"rna", fastaName, seqName, seq (cleaned, up to 10,000 bases), database, lca, methods { geno, pheno, morpho, sero, bio, resisto }, ticks { option: value }, notes, status "draft"\|"submitting"\|"waiting"\|"fetching"\|"done"\|"failed", rid, rtoe, submitted, lastPoll, error, result { queryLen, hits (up to 100), lineages { taxid: [{ taxid, name, rank }] }, at } }`. See docs/SEQUENCE-ID.md |
| `life` | object | `{ topics: [{ id, name, color }], posts: [{ id, topic, title, html, tags, pinned, created, updated, attach? }] }`; `attach` holds up to 20 voice clips, same shape as on events |
| `settings` | object | `view`, `tab`, `mode`, `boardId`, `hideUncat`, `notesView`, `stopwatch`, `prefs`, `lit` (`{ topics: { name: { at (epoch ms), items, notes } } }`: the last fetch for each followed hot topic, kept so the page shows offline; items have the search-result shape below), `focus` (`{ phase "idle"\|"work"\|"break", running, endsAt (epoch ms), left (ms when paused), task }`), `calc` (`{ degrees, sci, pinned, history: [{ text, value }] (50 at most), vars: { name: number } (30 at most) }`) |

Dates in `events` and `reminders` are wall-clock strings (`YYYY-MM-DDTHH:MM`). Without `tz` they
are local ("floating"): 09:00 means 09:00 wherever the computer is. An item in `events` may carry
`tz`, an IANA zone name such as `"America/New_York"`; `start`, `end`, `repeat.until` and
`exceptions` are then clock times and dates **in that zone**. `tz` is ignored on all-day items and
when the name is not a zone the system knows (the item then floats).

`desktop` and `sheets` were added in 2.5.0-alpha.10 without a schema change, because both are optional and a missing one means empty. Going back to an older build is safe to open, but that build does not write these two keys, so the Desktop and your sheets are dropped the next time it saves. Keep a backup (Settings → Backup) before trying an older build.

Added in version 8 (all optional):

| Where | Field | Notes |
|---|---|---|
| `events[]` | `tz` | see above |
| `library.items[]` | `highlights: [{ id, page, text, color, note, rects: [[x, y, w, h]], at }]` | added in 2.6.0-alpha.1: PDF highlights, at most 2,000 per item; `page` from 1; `rects` 1 to 200 rectangles, each a fraction (0..1) of the page's width and height; `color` a CSS colour; `text` up to 2,000 characters, `note` up to 1,000; `at` an ISO date. A highlight of any other shape is dropped when the PDF is opened |
| `library.items[]` | `pos.at` | added in 2.6.0-alpha.1: when the reading place was last saved (ms since 1970), for Continue reading on the Desktop |
| `library.items[]` | `textAt` | added in 2.6.0-alpha.1: when the PDF reader last saved the PDF's text for search (ms since 1970); the text itself is in `library/.text/<file>.txt` |
| `library.items[]` | `notes: [{ id, where, text, at }]` | notes on the item; at most 500, text up to 2,000 characters, `where` up to 40 |
| `library` | `templates: [{ id, name, html }]` | the user's document templates, at most 50; `html` is cleaned rich text |
| `library.items[].html` | `<a href="#lib:ITEM-ID">` | a link to another Library item; the only non-web link the cleaner keeps |
| `online[]` | `play: { loop "off"\|"all"\|"one", shuffle, auto }`, `titles: { videoId: title }` | YouTube playlist choices and up to 400 remembered song titles |
| `settings.prefs` | `pet: { on, kind "bear"\|"panda"\|"own", img (data: picture, own only) }`, `games: { board (16 numbers), score, best }` | added in 2.5.0-alpha.7: the character and the 2048 game. A board that is not 16 powers of two is replaced with a new game |
| `settings.prefs.watch` | object | 2.8.0-alpha.2: Watch's list of sites, `{ sites: [{ id (1 to 24 lowercase letters and digits), name (40 characters), url (https only), added (ISO time) }], cap }`, at most 24 sites; `cap` is how many tabs stay open at once (1 to 12, 6 when missing). Only the list is here: cookies, sign-ins and site storage are in the `watch-profile` folder (see Storage layout), never in the data file. A site that is not https or has a bad id is dropped when read. No schema change: a missing key means no sites. |
| `settings.prefs.watch.groups` | array | 2.9.0-alpha.1: collections, `[{ id (1 to 24 lowercase letters and digits), name (40 characters), siteIds: [site id], safeToShow (boolean, Stream privacy) }]`, at most 12. A site is in exactly one collection (a site listed twice stays in the first; one in none goes to the first). Missing: one collection, `Sites`, holding every site in order. `sites` stays the flat list of every site, written in collection order, at most 48 (was 24), so 2.8 still reads them. Decision 030. **Going back to 2.8** keeps the first 24 sites and drops `groups`, `last`, `sleepAfter` and `private` the next time 2.8 saves. |
| `settings.prefs.watch.last` | object | 2.9.0-alpha.1: `{ group, site }`, what Watch opens on. A site no longer in that collection means its first site. |
| `settings.prefs.watch.sleepAfter` | number | 2.9.0-alpha.1: minutes a hidden tab waits before it sleeps: 0 (never), 5, 10 or 30. Missing means 10. The address a sleeping tab wakes at is kept in memory only, never in the data file. |
| `settings.prefs.watch.sites[].private` | boolean | 2.9: whether the site is covered while Stream privacy is on (2.9.0-alpha.2). Missing means covered unless its collection is `safeToShow`. |
| `events[].sensitive`, `notes[].sensitive`, `library.items[].sensitive`, `life.posts[].sensitive`, `workspaces[].boards[].sensitive` | boolean | 2.9.0-alpha.2: hidden while Stream privacy is on (`true` only; missing means not). A card on a Sensitive board is hidden too; a locked note always is. |
| `settings.prefs.stageVolume` | number | 2.8.0-alpha.2: the volume (0 to 1) your own videos and sounds in the Library start at; kept when you change it. Missing means 1. |
| `events[].project` (tasks) | string | 2.8.0-alpha.3: the id of the project the task belongs to (`p` and 12 hex digits, from `projects.json`), or null. Optional; a missing key means no project. An id that is not on this computer's project list is kept and shown as “(a project not on this computer)”. |
| `focusLog[].project` | string | 2.8.0-alpha.3: the project a finished focus session counted towards (the task's project, or the one picked in the Focus panel). Only present when there was one. |
| `settings.focus.project` | string | 2.8.0-alpha.3: the project picked in the Focus panel, or null. |
| `settings.prefs.meetingHours` | object | 2.8.0-alpha.5: the meeting planner's working hours, `{ start: 6–12, end: 14–22 }` (whole hours). Optional; 9 to 17 when missing |
| `settings.prefs.readRate` | number | 2.8.0-alpha.5: read-aloud speed, one of 0.75, 1, 1.25, 1.5, 2. Optional |
| `settings.prefs.readVoice` | string | 2.8.0-alpha.5: the chosen read-aloud voice (its system identifier). Optional; the system's default local voice when missing or not installed |
| `settings.prefs.ambient` | object | 2.8.0-alpha.5: the ambient mix, `{ master: 0–1, sounds: { rain|wind|waves|fire|white|pink|brown: { on, vol: 0–1 } }, timer: 0|15|30|60|90 }`. Optional; cleaned on read (unknown sounds dropped). Whether it was playing is not kept |
| `events[].tz` from an import | string | 2.8.0-alpha.5: an `.ics` event written with `TZID` gets that zone (as if chosen in the editor); one the computer does not know is not stored, and the time stays as written |
| `settings.prefs.projectBuild` | object | 2.8.0-alpha.4: build status per project, `{ "<project id>": { repo: "owner/name", workflow: "build.yml", branch: "" } }`. Optional; no entry means off. Removed with its project. The GitHub token is **not** here: it is in Windows Credential Manager under `Helium Workspace/GitHub Actions` |
| `settings.prefs` | `newsOn`, `news: { feeds: [{ name, url }], cache: { url: { at, items: [{ title, link, date }] } } }` | added in 2.5.0-alpha.8: at most 12 feeds, 30 headlines each; the cache of a removed feed is dropped. `pet.kind` may also be `"girl"` (Mika) or `"rin"` |
| `settings.prefs` | `games: { sudokuBest: { easy, medium, hard }, sudokuLevel, blocksBest, four: { w, l, d }, fourFirst, words: { played, won, streak, best }, spotBest }` | added in 2.6.0-alpha.1, beside the others: best Sudoku times in seconds per level and the level last chosen, best Blocks score, Four in a row wins/losses/draws and who started last (1 you, 2 the computer), Words results, highest Spot it level. `tab` may also be `sudoku`, `blocks`, `four`, `words` or `spot` |
| `settings.prefs` | `games: { tab, minesBest, snakeBest, pairsBest }` | added in 2.5.0-alpha.10, beside the 2048 fields: the open game tab (`2048`, `mines`, `snake`, `pairs`), best Minesweeper time in seconds, best Snake score, fewest Pairs moves |
| `settings.prefs` | `litPreset`, `searchScopes`, `searchSites` | added in 2.5.0-alpha.10: the chosen subject chip (`physics`, `programming`, `luau`, `forensics`, `forensicmicro` or ""), the web searches shown in Ctrl+K, and your own extra sites (bare host names, at most 10) |
| `settings.prefs` | `startOn` (`"desktop"` or `"last"`), `privatePlayer`, `webSearchShown`, `soundOut`, `micId`, `micName`, `gmailOn`, `gmailEmail`, `gmailLast` | added in 2.5.0-rc.1: the section the app opens on; whether YouTube plays in the separate player window; that web searches were turned on once by the update; the chosen speakers (a name, "" for the default) and microphone (the web view's device id and its name); Gmail alerts on, the address, and the newest message number already told about. The Gmail app password is **not** here: it is in Windows Credential Manager under "Helium Workspace/Gmail". Mail subjects are not saved |
| `settings.prefs` | `vaultIdle` | added in 2.6.0-alpha.1: minutes before the vault locks itself (1, 5, 10, 30, 60, 240; 0 never; 10 when missing) |
| `settings.prefs` | `pdfColor` | added in 2.6.0-alpha.1: the last highlight colour picked in the PDF reader |
| `settings.prefs` | `seqConsent` | added in 2.6.0-alpha.1: the user agreed that Sequence ID sends sequences to NCBI |
| `settings.prefs` | `fidgetSound` | added in 2.5.0-alpha.9: `false` turns the pop sound off |
| `settings.prefs` | `ytVolume` (0 to 100), `dockPos` (`{ x, y }` or null) | added in 2.5.0-alpha.5: YouTube volume and where the online player was dragged to |
| `settings.prefs` | `onlineEmail`, `quickCapture` | the address sent to Unpaywall; whether the Ctrl + Alt + H hotkey is on |

Added in 3.3.1 (all optional; schema stays 9):

| Where | Field | Notes |
|---|---|---|
| `settings.downloads` | `[{ id, title, url, others, ext, state "done"\|"failed"\|"stopped", error, at, item, shelf, origin, page }]` | the last 40 downloads. One that was running when Helium closed is read as stopped. Not part of undo |
| `settings.prefs.popupSites` | `["example.org"]` | sites that may open pop-ups in new tabs; at most 100. Everything else is blocked |
| `settings.prefs.splits` | `[{ id, name, layout, cols, rows, panes: [{ mode, tab?, open? } or null] }]` | saved layouts, at most 12. `layout`: `halves`, `wide-left`, `wide-right`, `stack`, `thirds`, `left-two`, `two-left`, `quarters`. `cols` and `rows` add up to 1; shares under 0.18 fall back to the layout's own |
| `settings.prefs.splitLast` | as one of `splits`, without `id` and `name` | what "Back to the last split" opens |
| `settings.prefs.pdfNotes` | boolean | whether notes are open beside a PDF |
| `library.items[].noteId` | string | the Life Note beside this PDF; one that has gone is ignored |
| `library.items[]` | unchanged | a PDF saved from a tab is an ordinary item |
| `desktop.items[].face` | `{ icon?, colour?, glyph? }` | an icon you chose: a PNG data address up to 200 KB, `#rrggbb`, up to 3 characters |
| `desktop.items[].dock` | `true` | kept in the Dock; used once `desktop.look.dockSet` is true |
| `desktop.look` | `dock`, `dockSections`, `dockGrow`, `dockSet` (booleans), `v` (2), `style` may be `"frost"` | a look without `v` whose style is `solid` (the old default) becomes `frost` once |

An older version opens a file with these and ignores them; what it does not know in `desktop` and `settings` is left out when it saves.

Added in 3.3.2 (all optional; schema stays 9):

| Where | Field | Notes |
|---|---|---|
| `settings.prefs.look` | `"current"`, `"glass"` or `"water"` | anything else counts as `current` |
| `settings.prefs.lookClear` | `"clear"`, `"balanced"` or `"frosted"` | how much shows through Glass and Water |
| `settings.prefs.scrollBars` | `"fade"` or `"always"` | |
| `settings.prefs.deskBg` | `kind` may be `"live"`; `live`: `aurora`, `tide`, `drift` or `stars`; `day`: boolean | `day`: the colours follow the clock (true unless it is false) |
| `settings.prefs.deskBgWas` | a `deskBg.kind` | the background the Control Centre goes back to when the living one is turned off |
| `desktop.iconsV` | 2 | which way the programs' pictures were read; a lower number or none means they are read again at the next start |
| `desktop.items[].fan` | `"grid"` | a folder that opens as a grid from the Dock |
| `desktop.look` | `free` (boolean), `place` (`{ card id: { x, y, w, h } }`) | cards placed by hand, on 12 columns; `w` 2 to 12, `h` 2 to 16. Overlaps in a file are pulled apart when it is read |
| `desktop.look` | `dockAll`, `dockHide`, `dockBadges` (booleans), `dockSecs` (section names, in order), `dockOrder` (item ids, in order) | a section not in `dockSecs` is off the Dock |

3.3.1 opens a file with these: a living wallpaper shows as the default background, and the cards lie as they did before.

Added in 3.4.0 (all optional; schema stays 9):

| Where | Field | Notes |
|---|---|---|
| `settings.prefs.look` | unchanged | `"current"` is shown as Helium |
| `settings.prefs.grabScroll` | boolean | `false` turns dragging the background off |
| `settings.prefs.fsBar` | `"keep"` or `"hide"` | the bar in full screen; anything but `hide` keeps it |
| `settings.prefs.widgets` | `["clock", "day", …]` | which widgets show, in order; missing means all. Unknown names are left out |
| `settings.prefs.clockFace` | `white`, `black`, `numbers`, `lines`, `clear` or `digital` | |
| `desktop.look.quote` | boolean | the line under the greeting (true unless it is false) |
| `desktop.cards.v` | 1 | set once the new cards (`clock`, `controls`, `mixer`) have been added to `hidden`, so they start off |

Added in 3.4.2 (all optional; schema stays 9):

| Where | Field | Notes |
|---|---|---|
| `sheets[].charts[]` | `x`: `"first"` or `"count"`; `by`: `"rows"`; `yName`: up to 60 characters | the bottom axis (not there: worked out), whether rows are the series, the name of the side axis. An empty `from` and `to` now means all the numbers |
| `settings.prefs` | `sheetChart`: boolean, true | whether the chart is shown under the sheet |

Added in 3.4.1 (all optional; schema stays 9):

| Where | Field | Notes |
|---|---|---|
| `settings.prefs.deskBg` | `kind` may be `"video"`; `live` may be `"twinkle"`; `blur`: 0 to 60 (px); `anim`: boolean | `file` is in `media/`. `anim`: a picture that moves (a GIF always does) |
| `settings.prefs.glassBlur` | 0 to 100, or missing | missing: as How clear has it |
| `settings.prefs.widgetsV` | 2 | `widgets` has been given the new widget and the weather's new place once |

### Added in 3.5.0 (all optional; schema stays 9)

| Key | Value | Notes |
|---|---|---|
| `sheets[].charts[]` | `type` is one of 29 (`Plot.TYPES` in `web/plot.js`); every other field is optional: `sub`, `xName`, `yName`, `rep` (`avg`, `sep`), `err` (`none`, `sd`, `sem`, `ci95`, `range`), `errAs` (`bar`, `band`), `pts`, `logX`, `logY`, `x0`, `x1`, `y0`, `y1`, `pal`, `scale`, `leg`, `panels`, `grid`, `fit`, `band`, `eq`, `sig`, `sigAs`, `sigAll`, `ctl`, `over`, `bins`, `nums`, `tell`, `ref`, `italic` | read by `Plot.clean`: unknown names and values are dropped. A 3.4 chart is a valid 3.5 one. An older Helium shows a kind it does not know as a line |
| `sheets[].stat` | `{ test, from, to, a, b, ctl, y, mu, share, win, d, target, post, model, kind, by }` | the last test chosen in Statistics (`Analyse.clean`). The answer itself is never stored: it is worked out from the cells |
| `settings.plateMap` | `{ "A1": "WT", … }` | which well was what on the last plate |
| `settings.downloads[].folder` | `true` | the file is in the Downloads folder, not in the Library |
| `settings.prefs.deskBg.live` | may be `"sea"` | an older Helium shows Aurora |
| `settings.prefs.weatherSky` | `"live"`, `"still"` or `"off"` | missing means live |
| `weather.cache[].data` | 10 days instead of 7; `current` may have `wind_gusts_10m`, `pressure_msl`, `dew_point_2m`, `visibility`; `daily` may have `precipitation_sum`, `uv_index_max` | a tile whose number is missing is not shown |
| `settings.prefs.widgetsW` | 320 to 1000 (px) | width of the Widgets panel; missing means 440 |
| `settings.prefs.widgetSizes` | `{ clock: { w: 2, h: 2 }, weather: { w: 2, h: 600 } }` | `w` in columns; `h` in columns for the square widgets, in px for the others (missing: as high as what is in it) |

### Added in 3.7.0 (all optional; schema stays 9)

| Key or place | Value | Notes |
|---|---|---|
| `settings.prefs.deskBg.live` | may be `"blossom"`, `"rain"`, `"pnight"`, `"psun"`, `"priver"`, `"plavender"`, `"oasis"`, `"drammen"`, `"newyork"` or (3.7.1) `"damascus"`, `"valley"`, `"pmill"`, `"pwheat"` | an older Helium shows Aurora. `"snow"` is another picture since 3.7.0, with the same name in the file. `"ocean"` (3.7.0 only) is read as `"valley"` since 3.7.1 (`WAS` in `wall.js`); the file is changed when you next choose a background |
| `desktop.look.dockHas` | the sections there were when `dockSecs` was saved | missing: all but Portfolio. A section not in it is added to `dockSecs` once |
| `pages[]`, `library.items[]` | `cover`: a name from `web/paper.js` or `"none"`; `icon`: an emoji or two letters; `marks`: at most 24 `{ id, n, words, cover, at, ch? }` | `cover` missing: Helium chooses one from the id. A mark's place is the block whose first words are `words`, nearest to number `n`; `ch` is the chapter of a book. A page's `banner` (a picture) is shown before its `cover` |
| `settings.prefs.docLook` | `{ font: "sans"\|"serif"\|"round"\|"mono", size, width: "narrow"\|"normal"\|"wide", space: "tight"\|"normal"\|"airy", paper: "auto"\|"white"\|"cream"\|"grey"\|"black", side }` | missing: as at first |
| `settings.prefs.docsView` | `"gallery"` | missing: columns |
| `<blockquote data-kind>` in written HTML | `tip`, `note`, `idea`, `warn` or `danger` | a coloured box; an older Helium shows a quote. Exported to Markdown as `> [!TIP]` and so on |
| `settings.prefs.onlineView` | `"books"` | missing: papers |
| `settings.prefs.bookSources` | `{ gutenberg, archive, openlibrary, oapen, wikisource }`, and from 3.7.2 `openstax, wellcome, loc, bookshelf, wikibooks, norway` | `false`: that collection is off. `norway` is off unless it is `true` |
| `library.items[].origin.source` | may be `"archive"`, `"oapen"`, `"wikisource"` or one of the six of 3.7.2 | a book from there |
| `library.items[]` with `ext` `docx`, `dotx`, `docm`, `pptx`, `potx`, `pptm`, `xlsx`, `xltx`, `xlsm`, `xls` | (3.7.3) `made: true` when Helium made the file; `kept: true` when the original of a foreign file is beside it; `opened`: when it was last open in Office | all optional; an older Helium opens the files as plain text or in their usual program |
| `library.items[].modern` | (3.7.3) on an `.xls`: the id of the .xlsx made of it, which opens instead | missing: none was made yet; when that item is gone another is made |
| `library.items[].ref` | (3.7.3) details of a source filled in by hand: `{ type, title, authors: [{ family, given }], year, venue, volume, issue, pages, publisher, edition, doi, url, accessed }` | missing: only what the online library knew |
| `sheets[].charts[].id` | (3.7.3) given when a document shows the graph | missing: the graph is in no document |
| `settings.prefs.officeName`, `officeStyle` | (3.7.3) the name on comments and changes; the last style of references: `harvard`, `apa`, `vancouver` or `raised` | missing: “You”, Harvard |
| `library/original-<file>` | (3.7.3) a foreign file as it was before Helium changed it. An ordinary file of the folder: sealed by the lock, in the backups, deleted with its item | |
| `settings.games` | `xoLevel` and `fourLevel` may be `"two"`; `xo2` and `four2` hold the score of two people | |
| music station | may be `"lofi-hiphop"` or `"night-forest"` | an older Helium cannot play it |

### Added in 3.6.0 (all optional; schema stays 9)

| Key or place | Value | Notes |
|---|---|---|
| `settings.prefs.deskBg.live` | may be `"meadow"`, `"snow"` or `"lanterns"` | an older Helium shows Aurora |
| `folios` | portfolios, at most 60: `[{ id, name, line, html, kind: "work"\|"evidence"\|"blank", layout: "grid"\|"list"\|"time", colour, cover, links: [{ label, url }], parts: [{ id, name }], items, made, updated, hide? }]`. An entry in `items` (at most 400): `{ id, part, title, sub, from: "YYYY-MM", to: "YYYY-MM"\|"now"\|"", html, tags, media: [{ file, kind, name, note? }], links, files: [{ id, name }], hours?, star?, own? }`. `media.file` and `cover` are names in `media/`; `files.id` is a Library item. `hide`: not shown while Private is on. `own`: left out of what is shared. `web/folio.js` cleans it on loading | an older Helium drops it at its next save: make a backup before going back |
| `settings.prefs.wallPace` | `"auto"` or `"calm"` | missing means auto |
| `settings.prefs.rKind` | `"pc"` | missing means the built-in R |
| `settings.prefs.rOnline` | `true` | packages may be fetched |
| `settings.prefs.rPackages` | `["ggplot2_4.0.1", …]` | what the built-in R has at its start |
| `settings.prefs.rLayout` | `{ across, left, right }` in percent | sizes of the parts of Lab › R |
| `sheets[].fromR` | `true` | made by `write_sheet`; only such a sheet is written over |
| `<data>/code/R/*.R`, `*.Rmd` | text | scripts and reports, ordinary files of Library › Code |
| `<data>/r/files/` | your files | the folder of the built-in R. Sealed while the workspace lock is on |
| `<data>/r/packages/4.6/` | `PACKAGES…`, `name_version.tgz` | packages as they were fetched |
| `<data>/r/allowed.json` | `{ program, picked, folder }` | which R on this PC may run, and where it works |

Variables of R are never stored. The R on the PC keeps a copy in a temporary folder while it runs, for Stop, and deletes it at its end.

Tables in rich text are plain `<table><tbody><tr><th|td>` in the same HTML fields as before.

3.4.0 shows a video background as the default one, and leaves out `blur` and `anim` when it saves.

3.3.2 opens a file with these and leaves out what it does not know when it saves. The computer's switches are never stored.

### Project pages (version 9)

`{ id, ws, parent, pos, column, order, title, summary, banner, html, cards, sensitive?, created, updated }`

| Field | Meaning |
|---|---|
| `ws` | the project (a `workspaces` id) |
| `parent`, `pos` | the page it is inside (or null) and its place among its siblings in the tree |
| `column`, `order` | the `docColumns` id it is in and its place there. Separate from the tree on purpose |
| `title`, `summary` | up to 200 and 500 characters |
| `banner` | a file name in `doc-media/`, or null |
| `html` | cleaned rich text. A picture is `<img data-file="1797882030602.png" data-size="s\|m" alt="…">`: only the file's name, never an address or the picture itself. A link to a page is `<a href="#page:ID">`; a checklist line is `<li data-check="0\|1">` |
| `cards` | ids of linked cards (`events`), at most 200 |

Read with repairs (`web/pages.js` `cleanPages`): a page of a missing project or column goes to the first
one; a missing parent, one in another project, or a loop of parents is let go, so the page rises to the
top. No page is dropped for a bad link, and fields this version does not know are kept.

A **milestone** is an all-day item in `events` with `roadmap: <project id>` (and `reached: true` once ticked).
A card belongs to one through `milestone: <event id>`; an id that no longer exists counts as none.

```json
{ "id": "p1", "ws": "w1", "parent": null, "pos": 0, "column": "c1", "order": 0, "title": "Combat design",
  "summary": "How posture works", "banner": "1797882030602.png", "html": "<h2>Parry</h2><p>Six frames</p>",
  "cards": ["k1"], "created": "2026-12-21T20:00:00.000Z", "updated": "2026-12-21T20:05:00.000Z" }
```

### Reminders

| Field | Meaning |
|---|---|
| `at` | first time it is due, local wall clock |
| `repeat` | `none`, `daily`, `weekdays`, `weekly`, `monthly`, `yearly`. Month ends clamp (the 31st fires on the last day of a shorter month; 29 February fires on the 28th in other years) |
| `last` | epoch ms of the latest occurrence already fired; set to "now" when the reminder is made or edited |
| `done` | a one-off that has fired. The newest 100 finished reminders are kept |
| `snoozeUntil` | epoch ms when a snoozed card comes back, else `null` |

```json
{ "id": "9f0c…", "text": "stretch", "at": "2026-12-17T11:00", "repeat": "weekdays",
  "done": false, "last": 1797438780000, "snoozeUntil": null, "created": "2026-12-16T16:33:00.000Z" }
```

A repeating reminder keeps its wall-clock time when the clocks change. A time that does not
exist that night (clocks go forward over it) fires at the first moment after the gap; a time
that happens twice fires on the first.

### Strokes (drawing)

| Field | Meaning |
|---|---|
| `tool` | `pen`, `marker`, `pencil` (freehand) or `line`, `arrow`, `rect`, `ellipse` (shapes) |
| `w` | line width in notes-space units |
| `pts` | flat list of numbers `x, y, x, y, …` in the same coordinates as notes, one decimal place. Freehand: every sampled point, at most 3,000. Shapes: exactly two points, the start and end of the drag |

```json
{ "id": "4be1…", "tool": "pen", "color": "#7c9cff", "w": 3, "pts": [120, 80.5, 131.2, 84, 150, 96.3] }
```

On load, a stroke that is not this shape (odd number of coordinates, a non-number, a colour that
is not `#rrggbb`) is dropped. Marker opacity and arrow heads are drawing rules, not stored.

Rich text (`notes[].html`, `life.posts[].html`, `library.items[].html`, `events[].desc`) may hold
`<a href>` with an `http` or `https` address (any other link is reduced to its words), `h1` to `h4`, and
`<font size="1..7">` / `<font face="hw-default|hw-serif|hw-mono|hw-casual|hw-hand">`. Every other
attribute and every other `font` value is removed whenever the text is read or saved.

Settings added in 2.5.0-alpha.3: `onlineLibrary` (off by default), `onlineSources` (`{ europepmc, arxiv, gutenberg }`, each true or false), `onlineTopics` (up to 12 followed topics), `onlineSearch` (off by default). These and `settings.lit` are optional additions: the schema number stays 7, and a build without them ignores them.

A search result (never stored except inside `settings.lit`):

```json
{ "source": "europepmc", "id": "MED:111", "title": "…", "authors": "Ada L, Bo K.", "year": "2026", "venue": "Journal of Tests",
  "summary": "…", "access": "download", "fileUrl": "https://…", "fileExt": "pdf", "pageUrl": "https://…", "doi": "10.1/a" }
```

`access` is `download` (a free file exists), `online` (free on the web, no file), `paid` (publisher's page only) or `listing` (a record with no link).

Settings added in 2.5.0-alpha.2: `focusWork` and `focusBreak` (minutes).

Settings added in 2.5.0-alpha.1: `notesBg` (`#rrggbb`, or empty for the theme's own background).

Settings added in 2.4.0, inside `settings.prefs`: `backupEvery` (`daily`, `weekly`, `off`),
`backupKeep` (7, 14, 30 or 60), `autostartAsked` (the first-run question was answered), `updates` (3.2.0: `"ask"`, `"on"` once a day, `"off"` only when
asked), `updateSkip` (a version not to mention again), `updateLooked` (when Helium last looked, ms).

### Lab (`lab`, 2.7)
`{ timers: [{ id, name, ms, endsAt|null, left|null, done, doneAt }], plates: [{ id, label, colonies|null, exp (0–12, the plated tube is 10^-exp), volUl }], notebook: [{ id, title, date "YYYY-MM-DD", tags, body, updated, locked, enc? }] }`. At most 20 timers, 40 plates, 2,000 entries. A locked entry has an empty `body` and its text sealed in `enc` (base64, workspace key).

### Habits (`habits`, 2.7)
`[{ id, name, emoji, days: [0–6] (none = every day), created "YYYY-MM-DD", log: ["YYYY-MM-DD", …] }]`, at most 50; rules in `web/habits.js`.

### Desktop web apps and background (2.7)
A Desktop item may be `{ kind: "web", name, url }` (http or https only). `settings.prefs.deskBg` is `{ kind: "default"|"gradient"|"image", a, b (#rrggbb), angle, file (a media file), dim 0–80 }`.

### Code blocks (2.7)
Inside rich text (`html`, `desc`), `<pre data-lang="luau">text</pre>` is a code block. The sanitiser keeps only `data-lang` (one of 22 names in `web/src/51-code.js`) and the plain text.

### Locked Life Notes (2.7)
A Life Note post with `locked: true` has an empty `html` and its text sealed in `enc`.

### Added in 2.7.0-alpha.2 (all optional; schema stays 8)
- `templates`: `[{ id, kind: "event"|"card"|"life", name, data }]`, at most 100 (the built-in ones are not stored). For events and cards `data` is `{ title, type: "event"|"task", allDay, desc (sanitised HTML), checklist: [text], minutes?, reminder? (minutes before, or null), priority? 0–3, color? #rrggbb, category?, repeat? { freq, interval } }`; for Life Notes `{ title, html, tags }`. Missing in older files: added as `[]` by the migration.
- `lab.api`: `[{ id, strip: "api20e"|"api20ne"|"apistaph"|"api20strep"|"api50ch", name, results: { CODE: true|false }, created, notes }]`, at most 200. Unknown test codes are dropped; profiles are worked out, never stored.
- Flashcards: a card may have `frontImg` and `backImg`, each a file in `media/`.
- `desktop.look`: `{ order: [card ids], size: { id: "s"|"m"|"l"|"full" }, style: "solid"|"glass"|"outline", density: "cozy"|"compact", clock: "big"|"small"|"off", greet, name (40 characters), acts, web }`; `desktop.pins`: `[{ kind: "board"|"deck"|"life"|"lib", ref }]`, at most 12.
- `settings.prefs`: `pet.vrm` (a `.vrm` file in `media/`, with `pet.kind: "vrm"`), `ytReroute: "off"|"mute"|"keep"`, `codeAutoSave`, `focusChartBy: "day"|"week"`.
- The media folder keeps flashcard pictures and the VRM file when it is tidied at start-up (`mediaInUse` in `web/src/00-core.js` lists every file still used).

## Files beside the data file

| Path | Format | Notes |
|---|---|---|
| `backups/helium-auto-<YYYYMMDD-HHMMSS>Z.json` | same as the data file | scheduled copy; the oldest beyond `backupKeep` are deleted |
| `backups/helium-manual-….json` | same | made with Back up now; never deleted by the app |
| `backups/helium-safety-….json` | same | what was there just before a restore; never deleted by the app |
| `index.sqlite` | SQLite, FTS5 | search index, derived. Index schema `3` (in its `meta` table); any other value, or a failed `quick_check`, makes the app delete and rebuild it. Safe to delete while the app is closed |
| `watch-profile/` | the web view's own profile folder | 2.8: Watch tabs' cookies, sign-ins, caches and site storage (WebView2's `EBWebView` on Windows). Not the app's data and not encrypted by the workspace lock. Settings › Privacy › Clear Watch browsing data closes every Watch tab and deletes it; deleting it by hand while the app is closed does the same |
| `lock.json` `hello`, `helloChallenge` | object, base64 | 2.9.0-alpha.3: a third sealed copy of the workspace key (Argon2id from the SHA-256 of a Windows Hello signature, like `pass`), and the 32-byte challenge that is signed. Present only while Unlock with Windows Hello is on; removed by a new password, a recovery, or turning it off (decision 032). |
| `library/*`, `media/*`, `music/*` while the lock is on | `HWENC2\n`, 8-byte prefix, pieces | 2.9.0-alpha.3: each file sealed with the workspace key in the vault's 1 MiB pieces (AES-256-GCM, piece number and last-piece flag in the additional data; decision 033). A file without the header is plain (sealing runs in the background, so a mix is normal for a while). `HWENC1` (sealed whole, as 2.7 wrote media from share files) still reads. Temporary `*.sealing` files are a sealing in progress and are removed if it fails. |
| `library/*`, `media/*`, `doc-media/*` of something with its own lock | `HWBOX1\n`, the lock's id, 8-byte prefix, pieces | 3.8.0: the same pieces as `HWENC2`, sealed with the key of that lock, under a name of 20 digits. Stays like that also while the workspace lock goes on or off, in a full export, and when nothing seems to use it |
| `phone-program.txt` | one line | 3.8.0: where `uxplay-windows.exe` is, if you showed it. Only a file with that program's name is ever started |
| `updates/update.bin` | the downloaded setup or app | 3.2.0: a new version waiting to be installed, already checked, and checked again when it goes in. Removed at the next start |
| `update-started.json` | JSON object | 3.2.0: `{ from, to }`, written just before an update goes in; the next start reads it once, says whether it worked, and deletes it |
| `doc-media/` | folder | 3.1.0-alpha.1: pictures of project pages, `<number>.<png\|jpg\|gif\|webp>`, at most 25 MB each, sealed while the workspace lock is on. `doc-media/.unused/` holds pictures no page uses; they come back if a page needs them again and are deleted after 60 days. In "Export everything", but not in the backups of the data file. Decision 043 |
| `privacy.json` | JSON object | 2.9.0-alpha.2, Stream privacy: `{ on, level: "standard"\|"strict", notices: "generic"\|"hold", hotkey (as typed, e.g. "Ctrl+Shift+H"), hideFromCapture }`. Only the switch and its settings, never content. Beside the data file (not inside it) so it holds before the data loads and on the lock screen, and is written atomically by Rust. Missing: off. There but unreadable or the wrong shape: **on** (fail closed). Held notifications are kept in memory only. |
| `projects.json` | JSON array | 2.8.0-alpha.3: project folders, `[{ id ("p" + 12 hex digits), name (60 characters), root (the folder, canonical when added), added (seconds since 1970) }]`, at most 50. Written only by Rust (`projects.rs`), atomically (temp file, flush, rename); the page cannot add a folder except through the system folder picker (decision 026). Not inside the data file, so **a data backup does not include it**: on another computer, add the folders again; tasks and focus sessions keep their project ids. A damaged file reads as an empty list; entries with a bad id are dropped |

| `seqid-cache/<rid>.json` | JSON array | 3.0.1-alpha.4: the alignment text of a finished BLAST search, for Sequence ID's Alignments view: one array per hit (in the result's order) of up to 10 HSPs `{ qseq, hseq, midline, cut, qf, qt, hf, ht, qs, hs, bits, score, evalue, identity, positive, gaps, alignLen }`, each text at most 20,000 letters (`cut` true when NCBI's was longer). **Derived**: the newest 40 are kept and the rest deleted; deleting the folder only loses the Alignments view of those searches. Sealed like `library/*` while the workspace lock is on. |
| `library/.incoming/<token>.part` | raw bytes | 3.0.1-alpha.4: a big dropped file arriving in parts. Copied into `library/` (and removed) when its last part is in; any left by a crash are removed when Helium starts. Plain on disk while it arrives, even with the lock on: it is a copy of a file that was already plain on this computer. |

Stamps in backup names are UTC, so they sort by time and do not repeat when clocks go back.

## Settings and items added in 3.8.0
- `settings.prefs`: `boxIdle` (minutes until open locks close, 0 = never, 10 when missing), `cityFaces` (`{ "Oslo|Europe/Oslo": "digital" }`, the face of each place's clock), `phone` (`{ x, y, size }` of the iPhone panel), `games.sudokuLevel` may be `expert`, `master` or `extreme`, and `games.sudokuBest` has them too. `games` also: `bricksBest`, `rocksBest`, `climbBest`, `rally` (`{ w, l }`), `rallyLevel`, `draughts` and `reversi` (`{ w, l, d }`), `draughtsLevel`, `reversiLevel`, `pictureSize`, `picture` (best seconds by size).
- `settings.prefs.narrator`: `{ on, voice, often, volume, words, night, from, to, said, last, day, version }`. `voice` is one of `grace`, `ruby`, `willow`, `florence`, `ivy`, `violet`, `fable`, `george`, `lewis`, `daniel`; `often` is `rarely`, `sometimes` or `often`; `said` holds the ids of lines already used (`done-3`), `last` the time of the last remark (ms), `day` the day it said hello. Missing or odd values become the first ones (off, grace, rarely).
- A Library item may have `template: true` (Office › Your templates) and `place` (where you were: `{ p, y }` in a document, `{ s }` for a slide or a sheet).

## Added in 3.0.1-alpha.5 (nothing added: schema still 8)

Nothing in 3.0.1-alpha.5 is written to the data file, so there is no migration.

- **Gene forensics** (the Lab's new section) holds its sequence, chosen enzymes and each pane's
  inputs in memory for the session only, on purpose: the sequence is normally a file in the Library
  or a run in Sequence ID, and a second saved copy would be a copy nobody asked for (decision 038).
- **The trait table's "Enable editing" switch** is in memory too, so it is off again next launch
  (decision 039). What the switch guards — the user's own trait entries — is unchanged:
  `settings.traitTable` as added in 3.0.1-alpha.1.
- **The NCBI connection check** keeps its report in memory until it is put away.

## Added in 3.0.1-alpha.4 (no schema change: still 8)
- `seqRuns[].result.hits[]` may also hold `hitLen` (the subject's length), `totalBits` (all its HSPs' bit scores added), `coverAll` (% of the query covered by all its HSPs, NCBI's "Query cover") and `hsps` (up to 10 `{ qf, qt, hf, ht, bits, evalue }`, best first). A result saved before has none of them: its Descriptions view leaves those columns empty and the Graphic summary asks for a new search.
- `seqRuns[].untrimmed` / `trimmedBy` are also set by Trim low-quality ends (`trimmedBy` "low-quality ends (under Q20)").
- `desktop.items[]` may be `{ kind: "file", libFile, ext }`: a file dropped on the Desktop. `libFile` is the stored name of its Library file (a plain name, as in `library.items[].file`); removing the icon leaves the Library file. An item whose `libFile` is not a plain name is dropped when the data is read.
- Library file names never hold two dots in a row or start with a dot (a name like `report..final.pdf` is stored as `report.final.pdf`). Before, such a file was stored but could not be opened.

## Added in 2.7.0-alpha.3
- `lab.api[].idents`: `[{ name, pid (0–100 or ""), t (0–1 or "") }]`, apiweb's identification as typed, at most 3; checked when used (a name must be a genus and species).
- `seqRuns[].apiStrip`: the id of the API strip used for Biotyping, or "".
- `settings.prefs.pet`: `kind: "l2d"` with `l2d: "<model folder>/<file>.model3.json"`; `vrmZoom` (0.6–1.6) and `vrmY` (−0.3–0.3) for both 3D and Live2D characters.
- `live2d/`: `live2dcubismcore.min.js` (the core the user added) and `models/<name>/…` (decision 019).

## Added in 2.7.0-alpha.6
- `settings.prefs.pet.size`: the character's size, 0.6 to 3 (1 = as before). Missing means 1.
- `seqRuns[].apiNarrow`: true when a run keeps only the genera apiweb named on its API strip.
- `seqRuns[].ticks.colonyElevation`: the colony's elevation. A `colonyForm` saved before 2.7.0-alpha.6 holding an elevation (convex, flat, raised, umbonate) moves here when the data is read; `colonyForm` now holds the colony's form (punctiform, circular, filamentous, irregular, rhizoid, spindle). No schema change (still 8).
- `settings.prefs.desktop.cards`: the Desktop's card list gained `news`; a saved layout gets it added at the end when it is read.

## Added in 2.7.0-alpha.4
- `reroute.log` (and `reroute.old.log` once it passes 64 KB): the YouTube re-route helper's steps and how each run ended. No sound and no personal data, only steps, process ids and exit codes.
- `reroute.starting`: present only while a re-route runs (it holds Helium's process id). Found at start-up, Helium switches `settings.ytReroute` to `off` and deletes it. No schema change (still 8).

## The code folder (`code/`, 2.7.0-alpha.2)
Library › Code's files, as ordinary files and folders (decision 016); sealed like `library/.text` when the workspace lock is on. `code/.trash/<ms>-<name>` holds deleted ones until the next start.

3.0.0-alpha.2: `settings.prefs.assistants`: `{ on: boolean, areas: { calendar, tasks, boards, notes, library: "off" | "read" | "write" } }` (`write` only for calendar, tasks and notes; anything else reads as off). 3.3.0: also the areas `pages`, `study`, `lab` and `app`; the level `edit`; `write` in every area; and `full: { <area>: true }`, set when a level is picked in 3.3 or later (without it only the tools from before 3.3 work in that area). Optional; the schema stays 9. `mcp.json` beside the data file exists only while Assistants is on: `{ port, token (64 hex characters), version: 1 }`, rewritten with a new token each time it is turned on and deleted when it is turned off or Helium closes; never in backups or exports.

3.0.0-alpha.1: `settings.prefs.streamHide`: `{ ids: [item or container id] (at most 2,000), shelves: [Library shelf name] (at most 100), words: [lower-case word] (at most 50, 40 characters each) }`, the streaming hide-list (decision 035). It is in the data file, so the workspace lock seals it; it is never written to `privacy.json`. An id whose thing is gone is harmless. Missing means empty.

2.9.0-alpha.4: `settings.prefs.watchSideClosed` (optional array of collection ids): collections folded in Watch's side panel; ids of collections that no longer exist are ignored.

2.9.0-alpha.4: `settings.prefs.codeLspOff` (optional array of `"luau"`, `"rust"`, `"python"`): languages whose server is turned off in Library › Code; absent or empty means all on. Nothing else is stored for language servers: their sessions live only while Helium runs.

2.8.0-alpha.5: `settings.codeFolder` (optional string) is the project id Library › Code shows, or `""`/absent for this folder. A project's files are never copied here; when one is deleted in Library › Code it moves to `code-trash/<project id>/<ms>-<name>` beside the data file (copied and then removed when the project is on another drive), and both trashes are emptied at start. A missing or removed project falls back to this folder.

## Workspace lock files (2.7)
- `lock.json`: `{ format: "helium-workspace-lock", version: 1, kdf, pass, recovery }`, the workspace key sealed with the password and with the recovery key. Its presence means the lock is on.
- With the lock on, `calendar-data.json`, `.bak`, `calendar-data.v*.backup.json`, damaged copies and `backups/*.json` are `{ "heliumLocked": 1, nonce, sealed }`; `library/.text/*.txt` start with `HWENC1\n`, then the nonce and sealed bytes. `index.sqlite` is not written.
- `lock-reminders.json`: `[{ at (ms), title, body }]`, the next 14 days of reminders, readable so the lock screen can ring them.

## Share files (2.7)
`.helium` (JSON `{ format: "helium-share", version: 1 or 2, kind: "event"|"board"|"deck"|"life"|"notebook"|"folio"|"page", items, files? }`) and `.helium-enc` (`{ format: "helium-share-enc", version: 1, kdf, salt, nonce, sealed }`, the same JSON sealed). See decision 014.

Kind `folio` (3.7.0): `items` is `{ folio }`, one portfolio in the shape of `folios` above, without the entries marked `own`, without `files` (Library items) and `hide`. On import every id is new, its words are cleaned as always, and pictures that did not come along are dropped. An older Helium says that it does not know the kind.

Kind `page` (3.7.0): `items` is `{ pages }`, the page first and then those inside it, in the shape of `pages` above, without `ws`, `column`, `cards` and `marks`. Their pictures are in `files`. On import every id is new, `parent` is kept only when that page came along, the pages go into the project that is open, HTML is cleaned as always, and every picture is looked at (`docmedia.rs`) and gets a new name.

Version 2 (2.7.0-alpha.2) adds attachments: an event, card or Life Note in `items` may have `attach: [{ file, kind, name }]` and a flashcard `frontImg` / `backImg`; `files` is `{ "<file name>": { data (base64), size } }`, 30 MB in all before base64. On import each file is copied into `media/` under a new name; an attachment whose file is not in `files`, or is not a picture, video or sound, is dropped. A file with no attachments is written as version 1, which older Helium builds can open. Example:

```json
{ "format": "helium-share", "version": 2, "kind": "deck", "items": { "deck": { "name": "Cells" }, "cards": [{ "front": "What is this?", "back": "A cell", "frontImg": "1797529306837-cell.png" }] },
  "files": { "1797529306837-cell.png": { "data": "iVBORw0KGgo…", "size": 812 } } }
```

## Import and export

| Format | Import | Export |
|---|---|---|
| ICS (`.ics`) | events and tasks, into a "Shared: …" category | one event, or a category |
| JSON backup | Settings → Restore → From a file. Any version up to the current one; migrated on the way in; replaces all data after a safety copy | Settings → Save a backup file (the complete data document) |
| Zip | not imported by the app: unzip it into an empty data folder while the app is closed | Settings → Export everything: `calendar-data.json`, `library/`, `media/`, `music/`, `vault/` (encrypted as on disk; see docs/VAULT.md). File dates inside the zip are not set (they read 1980-01-01) |
| Markdown (`.md`) | Library reads `.md` files | Life Notes by topic, sticky notes, tasks with checklists, reminders, in one file. A written document: Export .md from its own page |
| HTML (`.html`) | Library reads `.html` as text | A written document: Export .html, one standalone page with its pictures inside |
| Voice notes | recorded in the app | saved in `media/` as WebM sound (`.weba`), or `.m4a` on macOS; any player that reads WebM/Opus opens them |
| CSV (`.csv`) | Library shows `.csv` as a table. Flashcards: Import .csv in a deck takes two columns (front, back), comma, semicolon or tab separated; a first line starting with Front, Question or Term is skipped | events, tasks, cards and reminders, one per row (below). Flashcards: Export .csv writes `Front,Back` |
| Any file | into the Library | "Open in its usual program", or copy from `library/` |

CSV export: UTF-8 with a byte-order mark, CRLF line ends, RFC 4180 quoting. Columns: `Type, Title,
Start, End, All day, Repeat, Category, Board, List, Done, Notes`. A cell that starts with `=`,
`+`, `-`, `@`, tab or return gets a leading apostrophe so a spreadsheet shows it as text
instead of running it as a formula.

```
Type,Title,Start,End,All day,Repeat,Category,Board,List,Done,Notes
event,Mitochondria seminar,2026-12-18T14:00,2026-12-18T15:00,no,,Work,,,,Room 4
task,"Buy milk, eggs",2026-12-17T00:00,2026-12-17T23:59,yes,,,,,no,
reminder,stretch,2026-12-17T11:00,,no,weekdays,,,,no,
```

## Citation export
Library → Citations writes RIS (`TY`/`TI`/`AU`/`PY`/`JO` or `PB`/`DO`/`UR`/`N1`/`ER`, CRLF line ends)
or BibTeX (`@article`, `@book`, `@misc`). Authors, year, journal, DOI and link come from an
item's `origin`; an item without one exports with its title only. Notes on the item go out as
`N1` lines or a `note` field. CSV export of events has a final `Time zone` column.

## The speech folder (`speech/`, 2.6.0-alpha.1)

Not part of `calendar-data.json` or backups. Holds the speech model (`ggml-base.en.bin`, or a
whisper.cpp `.bin` the user chose); a `.part` file is a download in progress and is removed if it
fails. Delete the folder to remove the model; Settings › Speech to text can get it again.

## The vault (`vault/` and the *Helium Vault* folder)

Not part of `calendar-data.json`, and not in the daily backups; Export everything includes both.

| What | Holds |
|---|---|
| `vault/vault.json`, version 2 (3.4.0) | Argon2id settings, the vault key sealed with the password and with the recovery key, where the folder is, whether names are hidden |
| *Helium Vault* folder: `*.hwvault` | one encrypted file each, with its own key and name sealed at the front |
| the same folder: `Helium vault key - keep this.json` | a copy of the header |
| `vault/before-3.4/` | the vault as it was in version 1 (2.6.0 to 3.3.2): `<id>.hwv` files and the old `vault.json`. Kept until the user deletes it |
| `*.hwlock`, anywhere | one file with its own password; unchanged since 2.6.0 |

Migration from version 1 runs at the first unlock, can be stopped at any point and carries on at the next. Byte layouts and how
to go back are in docs/VAULT.md. Nothing here is readable without the password or the recovery key; the search never sees it.

## Inside a document or a deck (3.7.3)
What Helium puts in a .docx or .pptx, so that it stays whole anywhere else:

| Where | What |
|---|---|
| Word field `ADDIN HELIUM_CITE {"v":1,"style":"harvard","items":[source…],"pages":"12","bare":true}` | a citation. The text beside it is what is read. `items` hold everything about the sources |
| Word field `ADDIN HELIUM_REFERENCES {"v":1,"style":"harvard"}` | the list of references, over as many paragraphs as it has entries |
| title of a picture (Word), name of a picture (PowerPoint): `helium-graph:sheet:<sheet id>:<graph id>` or `helium-graph:r:<script>#<which plot>` | a graph “Update graphs” can draw again |
| name of a picture: `helium-painting:<background>` | a painting behind a slide |
